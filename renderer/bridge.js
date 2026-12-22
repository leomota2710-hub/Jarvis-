// Jarvis -> Muse bridge (v0.26, Leo 2026-12-22: "Constrói a
// ponte Jarvis → você"). Pure logic, renderer + Node.
//
// How it really works: Leo asks Jarvis for a Muse-function job
// ("ask Muse to check my email" / "pede ao Muse para..."), the
// app queues ONE handoff line in the vault Memory/tasks.md and
// auto-syncs the private jarvis-memory repo. Muse (in chat, with
// Leo's connected accounts) checks that queue about every
// 15 minutes, executes with approval gates intact (spending /
// sending / publishing still need Leo's OK in Muse chat), and
// writes [done]/[needs-ok] results back to Memory/tasks.md.
// No API key gives this app Muse's functions; the shared vault
// queue is the bridge. Nothing here claims instant execution.
(function (global) {
  'use strict';

  const BRIDGE_AGENT = 'Muse';

  function fold(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }
  function clean(s, max) {
    return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, max || 500);
  }

  // Imperatives that make "Muse, <task>" a job, not conversation.
  // Questions/opinions ("Muse, what do you think?") stay chat.
  const IMPERATIVE = /^(check|read|book|send|publish|post|upload|research|build|fix|edit|write|draft|find|search|schedule|cancel|buy|pay|delete|remove|email|message|create|prepare|review|plan|organise|organize|update|add|handle|verifica|le|lê|reserva|envia|publica|posta|pesquisa|investiga|constroi|constrói|arranja|edita|escreve|encontra|procura|agenda|cancela|compra|paga|apaga|cria|prepara|reve|revê|planeia|organiza|atualiza|adiciona|faz|trata|ve|vê|manda|liga)\b/i;

  // Parse an explicit Muse request EN/PT. Anchored phrasing only:
  // ordinary chat mentioning Muse returns null.
  function parseBridgeRequest(text) {
    const raw = String(text || '').trim()
      .replace(/^(hey\s+|ola\s+|oi\s+)?jarvis[,:]?\s+/i, '')
      .replace(/^(please|por favor)[, ]+/i, '')
      .replace(/^(can|could|would) you\s+/i, '')
      .replace(/^(podes|consegues)\s+/i, '')
      .trim();
    if (!raw || raw.length > 600) return null;
    let m, task = null, lang = 'en';
    // "ask/tell Muse to X" / "ask Muse: X"
    if ((m = raw.match(/^(?:ask|tell)\s+muse\s*(?:to\s+|:\s*|,\s*)(.+)$/i))) {
      task = m[1];
    // "send/hand/pass (this) to Muse: X"
    } else if ((m = raw.match(/^(?:send|hand|pass|give)\s+(?:this\s+|it\s+)?(?:to\s+)?muse\s*[:,-]\s*(.+)$/i))) {
      task = m[1];
    // "pede ao Muse para X" / "pede para o Muse X" / "pede ao Muse: X"
    } else if ((m = raw.match(/^pede\s+(?:ao|para\s+o|para\s+a|a)\s+muse\s+(?:para\s+|que\s+|:\s*)?(.+)$/i))) {
      task = m[1]; lang = 'pt';
    // "manda/envia/passa para o Muse: X"
    } else if ((m = raw.match(/^(?:manda|envia|passa|da|dá)\s+(?:isto\s+)?(?:para\s+(?:o\s+|a\s+)?|ao\s+)muse\s*[:,-]\s*(.+)$/i))) {
      task = m[1]; lang = 'pt';
    // "Muse, <imperative task>" / "Muse: <imperative task>"
    } else if ((m = raw.match(/^muse\s*[:,]\s*(.+)$/i))) {
      const t = clean(m[1]);
      if (!IMPERATIVE.test(t) || /\?\s*$/.test(t)) return null;
      task = t;
      lang = /\b(verifica|reserva|envia|publica|pesquisa|edita|escreve|encontra|agenda|cancela|compra|paga|apaga|cria|prepara|faz|manda|meu|minha|para|diz|mostra|ve|vê)\b/i.test(t) &&
        !/\b(check|read|book|send|publish|research|edit|write|find|schedule|cancel|buy|pay|delete|create|prepare|my)\b/i.test(t)
        ? 'pt' : 'en';
    } else return null;
    task = clean(task, 380).replace(/[.!]+$/, '');
    if (task.length < 3) return null;
    return { type: 'agent-task', agent: BRIDGE_AGENT, task,
      heavy: true, needsOk: false, bridge: true, lang };
  }

  // Split a queue line's tail into task / date / note. taskEntry
  // writes "task (YYYY-MM-DD) — note"; Muse's watcher writes the
  // same shape. A task containing " — " keeps its text: only a
  // trailing date-anchored note is split off.
  function splitTail(tail) {
    const s = String(tail || '').trim();
    const m = s.match(/^(.+?)\s*\((\d{4}-\d{2}-\d{2})\)\s*(?:—\s*(.+))?$/);
    if (m) return { task: m[1].trim(), date: m[2], note: (m[3] || '').trim() };
    const n = s.match(/^(.+?)\s+—\s+(.+)$/);
    if (n) return { task: n[1].trim(), date: '', note: n[2].trim() };
    return { task: s, date: '', note: '' };
  }

  // Bridge-relevant queue lines from Memory/tasks.md: anything
  // addressed to Muse, any [handoff] (heavy execution always goes
  // to Muse), and result lines whose note names Muse. Plain
  // in-app [done]/[needs-ok] lines are not bridge traffic.
  function bridgeTasks(tasksText) {
    const out = [];
    for (const line of String(tasksText || '').split('\n')) {
      const m = line.match(/^-\s*\[(queued|working|done|handoff|needs-ok)\]\s*([^:]{2,30}):\s*(.+)$/i);
      if (!m) continue;
      const status = m[1].toLowerCase();
      const agent = m[2].trim();
      const parts = splitTail(m[3]);
      const relevant = fold(agent) === 'muse' || status === 'handoff' ||
        /\bmuse (executes|executed|result|on it|to do it)\b|via jarvis bridge|execution with muse/i
          .test(parts.note);
      if (!relevant) continue;
      if (status === 'queued') continue; // in-app stage, not sent yet
      out.push({ status, agent, task: parts.task.slice(0, 400),
        date: parts.date, note: parts.note.slice(0, 300) });
    }
    return out.slice(-100);
  }

  function resultKey(t) {
    return t.status + '|' + fold(t.agent) + '|' + fold(t.task) +
      '|' + (t.date || '') + '|' + fold(t.note) + '|' + (t.occ || 0);
  }
  // Tag identical result lines with an occurrence index so the
  // same task finished again (same day, same note) still counts
  // as a new result instead of being deduped forever.
  function withOccurrence(list) {
    const counts = new Map();
    return list.map(t => {
      const base = t.status + '|' + fold(t.agent) + '|' + fold(t.task) +
        '|' + (t.date || '') + '|' + fold(t.note);
      const occ = counts.get(base) || 0;
      counts.set(base, occ + 1);
      return Object.assign({}, t, { occ });
    });
  }
  // Decide which finished bridge results Leo has not been told
  // about. seen === null means first run ever: seed silently so
  // old results do not spam chat on upgrade. Returns the lines to
  // announce (done/needs-ok only) and the new seen list to persist.
  function planResultNotice(tasksText, seen) {
    const results = withOccurrence(bridgeTasks(tasksText)
      .filter(t => t.status === 'done' || t.status === 'needs-ok'));
    const keys = results.map(resultKey);
    if (!Array.isArray(seen))
      return { notice: [], seen: [...new Set(keys)].slice(-100), seeded: true };
    const known = new Set(seen);
    const fresh = results.filter(t => !known.has(resultKey(t)));
    // Announce at most 10 per load; the rest stay unseen and are
    // announced on the next load — never silently dropped.
    const notice = fresh.slice(0, 10);
    return { notice, more: fresh.length - notice.length,
      seen: [...seen, ...notice.map(resultKey)]
        .filter((k, i, a) => a.indexOf(k) === i).slice(-100),
      seeded: false };
  }

  // Honest delivery line. "Sent to Muse" ONLY when the vault sync
  // actually succeeded; otherwise the task is queued locally and
  // Leo is told to click Sync memory. Never fake delivery.
  function deliveryLine(sync, lang) {
    const pt = lang === 'pt';
    if (sync && sync.ok)
      return pt
        ? 'Enviado para o Muse — ele verifica a fila mais ou menos a cada 15 minutos. Se precisar de aprovação (gastar, enviar, publicar), isso acontece no chat do Muse. O resultado volta para a tela Agents depois de sincronizar.'
        : 'Sent to Muse — he checks the queue about every 15 minutes. If approval is needed (spending, sending, publishing), that happens in Muse chat. The result comes back to the Agents screen after a sync.';
    if (!sync || !sync.configured)
      return pt
        ? 'Ficou na fila do cofre (Memory/tasks.md), mas a sincronização não está configurada aqui — clica em Sync memory para enviar ao Muse. Ainda não chegou lá.'
        : 'Queued in the vault (Memory/tasks.md), but sync is not configured here — click Sync memory to send it to Muse. It has not reached him yet.';
    const why = clean(sync.error, 140);
    return pt
      ? 'Ficou na fila do cofre (Memory/tasks.md), mas a sincronização automática falhou' +
        (why ? ' (' + why + ')' : '') +
        ' — ainda não chegou ao Muse. Clica em Sync memory quando estiveres online.'
      : 'Queued in the vault (Memory/tasks.md), but auto-sync failed' +
        (why ? ' (' + why + ')' : '') +
        ' — it has not reached Muse yet. Click Sync memory when you are back online.';
  }

  function findTasksNote(notes) {
    const all = (notes || []).filter(n => n && typeof n.path === 'string');
    const byShortest = (re) => all.filter(n => re.test(n.path))
      .sort((a, b) => a.path.length - b.path.length)[0] || null;
    return byShortest(/(^|\/)Memory\/tasks\.md$/i) ||
      byShortest(/(^|\/)tasks\.md$/i);
  }

  const api = { BRIDGE_AGENT, parseBridgeRequest, bridgeTasks,
    planResultNotice, deliveryLine, findTasksNote, resultKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisBridge = api;
})(typeof window !== 'undefined' ? window : globalThis);
