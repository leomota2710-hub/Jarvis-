// The real figures of the company, counted from the saved missions and tasks.
// Nothing here is estimated or filled in: no records, no figures.
(function (global) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Company = node ? require('./company') : global.JarvisCompany;
  const num = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  const person = a => ({ id: a.id, name: a.name, builtin: a.builtin !== false });
  // What stays when he deletes a record: who, when, how much. None of the text.
  function ofMission(m) {
    const started = m.started || (m.tasks || []).map(t => t.started).filter(Boolean).sort()[0] || (m.status === 'queued' ? '' : m.created);
    return { id: m.id, to: m.to || '', status: m.status, created: m.created, started, finished: m.finished || '', delivered: !!m.report, verdict: m.verdict || '',
      spent: num(m.spent), held: num(m.held), command: num(m.commandCost),
      tasks: (m.tasks || []).map(t => ({ agent: person(t.agent), status: t.status, delivered: !!t.result, cost: num(t.cost), started: t.started || '', finished: t.finished || '' })) };
  }
  function ofJob(j) {
    const status = { review: 'done', accepted: 'done', rejected: 'done' }[j.status] || j.status, cost = num(j.cost);
    return { id: j.id, to: j.agent.id, single: true, status, created: j.created, started: j.started || '', finished: j.finished || '', delivered: !!j.result, verdict: ['accepted', 'rejected'].includes(j.status) ? j.status : '',
      spent: cost, held: num(j.unconfirmedCost), command: 0, tasks: [{ agent: person(j.agent), status, delivered: !!j.result, cost, started: j.started || '', finished: j.finished || '' }] };
  }
  const minutes = (list) => {
    const all = list.map(x => (Date.parse(x.finished) - Date.parse(x.started)) / 60000).filter(n => Number.isFinite(n) && n >= 0);
    return all.length ? all.reduce((a, b) => a + b, 0) / all.length : null;
  };
  // since: ISO date, or '' for everything.
  function summary(rows, since) {
    const list = rows.filter(r => !since || r.created >= since);
    // A mission still open, or waiting for his answer, has not ended.
    const ended = list.filter(r => r.finished && !['queued', 'running', 'question'].includes(r.status)), delivered = ended.filter(r => r.delivered);
    const seats = new Map();
    const seat = a => { const key = (a.builtin ? '' : 'own:') + a.id; if (!seats.has(key)) seats.set(key, { id: a.id, name: a.name, team: (Company.teamOf(a) || {}).id || 'custom', tasks: [], accepted: 0, rejected: 0 }); return seats.get(key); };
    for (const r of list) {
      for (const t of r.tasks) if (t.started) seat(t.agent).tasks.push(t);
      // His verdict belongs to an agent only when that agent did the whole delivery.
      if (r.verdict && r.tasks.length === 1) seat(r.tasks[0].agent)[r.verdict]++;
    }
    const row = (o, tasks) => { const done = tasks.filter(t => t.finished && t.status !== 'running'); return { ...o, tasks: tasks.length, ended: done.length, delivered: done.filter(t => t.delivered).length, cost: tasks.reduce((n, t) => n + t.cost, 0), minutes: minutes(done.filter(t => t.delivered)) }; };
    const agents = [...seats.values()].map(({ tasks, ...o }) => row(o, tasks)).filter(a => a.tasks).sort((a, b) => b.tasks - a.tasks || b.cost - a.cost);
    const teams = [...Company.TEAMS.map(t => t.id), 'custom'].map(id => { const of = [...seats.values()].filter(s => s.team === id); return row({ id, accepted: of.reduce((n, s) => n + s.accepted, 0), rejected: of.reduce((n, s) => n + s.rejected, 0) }, of.flatMap(s => s.tasks)); }).filter(t => t.tasks);
    const spent = list.reduce((n, r) => n + r.spent, 0), charged = ended.filter(r => r.spent > 0);
    return { missions: list.length, open: list.length - ended.length, ended: ended.length, delivered: delivered.length, spent, held: list.reduce((n, r) => n + r.held, 0), command: list.reduce((n, r) => n + r.command, 0),
      average: charged.length ? charged.reduce((n, r) => n + r.spent, 0) / charged.length : null, minutes: minutes(delivered),
      accepted: list.filter(r => r.verdict === 'accepted').length, rejected: list.filter(r => r.verdict === 'rejected').length, unjudged: delivered.filter(r => !r.verdict).length, agents, teams };
  }
  const api = { ofMission, ofJob, summary };
  if (node) module.exports = api;
  global.JarvisFigures = api;
})(typeof window !== 'undefined' ? window : globalThis);
