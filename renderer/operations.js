// Local, deterministic operations view. No API calls or external actions.
(function (global) {
  'use strict';
  function clean(s, n = 400) {
    return String(s || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, n);
  }
  // Fold append-only status events into current task states, retaining history.
  function taskSnapshot(text) {
    const events = [], latest = new Map();
    for (const line of String(text || '').split(/\r?\n/)) {
      const match = line.match(/^\s*-\s*\[(queued|working|handoff|needs-ok|done)\]\s*([^:]{2,30}):\s*(.+)$/i);
      if (!match) continue;
      const tail = match[3].match(/^(.+?)\s*\((\d{4}-\d{2}-\d{2})\)\s*(?:—\s*(.*))?$/);
      const event = { status: match[1].toLowerCase(), agent: clean(match[2], 30),
        task: clean(tail ? tail[1] : match[3]), date: tail ? tail[2] : '', note: clean(tail?.[3]) };
      if (!event.task) continue;
      const key = event.agent.toLowerCase() + '|' + event.task.toLowerCase();
      events.push(event);
      latest.delete(key); latest.set(key, event);
    }
    const tasks = [...latest.values()].reverse();
    const counts = Object.fromEntries(['queued','working','handoff','needs-ok','done'].map(s =>
      [s, tasks.filter(t => t.status === s).length]));
    return { tasks, events: events.slice(-100).reverse(), counts };
  }
  function priority(snapshot, briefing, today, lang) {
    const pt = lang === 'pt', c = snapshot.counts;
    if (c['needs-ok']) return pt ? 'Prioridade: revisar ' + c['needs-ok'] + ' tarefa(s) aguardando autorização.' : 'Priority: review ' + c['needs-ok'] + ' task(s) awaiting approval.';
    const date = String(briefing?.updated || '').match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    if (!date || date !== today) return pt ? 'Prioridade: atualizar os dados do briefing.' : 'Priority: refresh briefing data.';
    if (c.handoff || c.working) return pt ? 'Prioridade: conferir o andamento das tarefas da equipe.' : 'Priority: check team task progress.';
    if (c.queued) return pt ? 'Prioridade: revisar as tarefas na fila.' : 'Priority: review queued tasks.';
    return pt ? 'Prioridade: escolher uma ação concreta para hoje.' : 'Priority: choose one concrete action for today.';
  }
  function reviewProviders(connected) {
    return ['anthropic','openai','meta'].filter(p => connected.includes(p)).slice(0, 2);
  }
  const api = { taskSnapshot, priority, reviewProviders };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisOperations = api;
})(typeof window !== 'undefined' ? window : globalThis);
