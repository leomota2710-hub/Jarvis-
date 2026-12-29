'use strict';
// The lines the window draws from data this process handed over. They are worked out here
// as well when speech is asked for, so the voice knows where each came from and what it carries.
const load = n => require('../renderer/' + n);
const Brain = load('brain'), P = require('./privacy');

const ALL = ['health', 'email', 'calendar', 'reminders', 'memories'];
function each(name, fn) {
  const U = load('username'), was = U.name();
  try {
    U.setName(name);
    for (const lang of ['en', 'pt']) for (const formal of [true, false]) {
      const pt = lang === 'pt';
      try { fn({ lang, formal, pt, sir: formal ? (pt ? ', senhor' : ', Sir') : '' }); } catch { /* stays unregistered */ }
    }
  } finally { U.setName(was === 'User' ? '' : was); }
}
const bodily = (cats, text) => P.HEALTH.test(P.fold(text)) ? P.uniq([...cats, 'health']) : cats;

function observe({ origins, get, userName = () => '', workCats = () => ['memories'], views }) {
  let live = null, sentinel = null, recalled = { ok: true, notes: [], ambiguous: false, total: 0, query: '' }, found = null, handed = '', built = 0;
  const gone = [];
  const say = (t, c, slot) => { if (typeof t === 'string' && t.trim()) origins.know(t, c, 'reply', slot); };
  const issue = (t, c) => { if (typeof t === 'string' && t.trim()) origins.issue(t, c); };
  const read = a => { try { const r = get(a); return r?.ok ? r : null; } catch { return null; } };

  function reminders(r) {
    const R = load('reminders'), ring = r?.ringing || [], up = r?.upcoming || [];
    const now = new Set([...ring, ...up].map(x => x.text));
    for (const t of lastReminders) if (!now.has(t)) gone.push(t);
    gone.splice(0, Math.max(0, gone.length - 30)); lastReminders = now;
    for (const t of [...now, ...gone]) origins.know(t, ['reminders'], 'data', 'now');
    each(userName(), ({ lang, formal, pt }) => {
      if (ring.length) issue(R.spokenLine(ring, lang, formal), ['reminders']);
      say([...(pt ? ['Seus lembretes, senhor:'] : ['Your reminders, Sir:']), ...ring.map(x => x.text + ' (' + (R.lateLabel(x, lang) || (pt ? 'tocou às ' : 'rang at ') + R.clock(x.due)) + ')'),
        ...up.slice(0, 20).map((x, i) => (i + 1) + '. ' + x.text + ', ' + R.whenLabel(x, lang))].join('; '), ['reminders'], 'now');
    });
  }
  let lastReminders = new Set();

  function health() {
    const T = load('training'), G = load('garmin'), plans = [T.coachPlan('', '', new Date())];
    if (views.training?.plan) plans.push(views.training.plan);
    each(userName(), ({ lang }) => {
      for (const l of live ? [null, live] : [null]) for (const plan of plans) {
        const v = T.verdict({ summary: l && l.summary, series: l && l.series, plan, now: new Date(), lang });
        const line = v.headline + '. ' + (v.lines[0] || '');
        issue(line, ['health']); say(line, ['health'], 'now');
      }
      if (live?.performance?.weeks) { const w = G.weeksLine(live.performance.weeks, lang); issue(w, ['health']); say(w, ['health'], 'now'); }
    });
  }
  function recall() {
    const I = load('intelligence'), r = found?.r, query = found?.query || recalled.query;
    const local = I.profileRecall(query) ? { ok: true, notes: [], ambiguous: false, total: 0 } : recalled;
    const any = (r?.rows || []).length + local.notes.length;
    const cats = any ? P.derived([...load('sharing').forRecall(r, local, I.profileRecall(query)),
      ...(r?.rows || []).flatMap(n => P.noteCategories({ path: (n.folder ? n.folder + '/' : '') + n.title + '.md', text: n.excerpt || n.snippet || '' })),
      ...local.notes.flatMap(n => P.noteCategories(n))]) : [];
    each(userName(), ({ lang, formal, pt }) => {
      if (!formal) return;
      let text = I.recallAssemble(r, local, query, lang, true);
      if (r?.error === 'person') text = (local.notes.length ? text + '\n\n' : '') + (pt ? 'Para eu procurar nas suas notas, clique na janela ou aperte uma tecla e pergunte outra vez.' : 'For me to look in your notes, click the window or press a key, and ask again.');
      issue(text, cats); if (any) say(text, cats, 'now');
    });
  }
  function work(r) {
    const C = load('company'), ms = r?.missions || [], agents = r?.agents || [];
    const run = ms.find(m => m.status === 'running'), wait = ms.filter(m => m.status === 'queued').length, last = ms.find(m => m.finished);
    const cats = m => P.uniq(['memories', ...workCats(m)]);
    for (const m of ms.slice(0, 40)) origins.know(String(m.goal || '').slice(0, 140), cats(m), 'data', 'now');
    for (const a of agents) origins.know(a.name, [], 'name', 'now');
    each('', ({ lang, pt, sir }) => {
      const now = run && run.tasks.find(t => t.status === 'running');
      issue((run ? C.label(run.to, agents, lang) + (pt ? ' em missão: ' : ' on a mission: ') + run.goal.slice(0, 140) + (now ? (pt ? '. Agora com ' : '. Now with ') + now.agent.name : '') + '. ' + run.tasks.filter(t => t.finished).length + (pt ? ' de ' : ' of ') + run.tasks.length + (pt ? ' tarefas prontas.' : ' tasks finished.')
        : (pt ? 'Ninguém trabalhando agora' + sir + '.' : 'Nobody is working right now' + sir + '.') + (last ? (pt ? ' A última missão foi: ' : ' The last mission was: ') + last.goal.slice(0, 120) + '.' : '')) + (wait ? ' ' + wait + (pt ? ' na fila.' : ' queued.') : ''), run ? cats(run) : last ? cats(last) : []);
    });
  }
  function tower() {
    const W = load('watchtower'), empty = load('rituals').parseBriefingNote(''), b = views.briefing, a = views.agents;
    each(userName(), ({ lang, formal }) => {
      for (const hasVault of [true, false]) {
        say(W.composeWatchtower({ now: new Date(), lang, formal, hasVault, showcase: true, decisions: {}, vault: { note: b?.note || empty, hasBriefing: !!b?.found, reports: a?.reports || {}, hasAgents: !!a?.filled } }).summary, [], 'now');
        say(W.composeWatchtower({ now: new Date(), lang, formal, hasVault, showcase: false, decisions: {}, vault: hasVault ? { note: b?.note || empty, hasBriefing: !!b?.found, reports: a?.reports || {}, hasAgents: !!a?.filled } : { note: empty, hasBriefing: false, reports: {}, hasAgents: false } }).summary, ['calendar', 'memories'], 'now');
      }
    });
  }
  function attempt(fn) { try { fn(); } catch { /* what could not be built stays unknown */ } }

  return {
    // Called before speech is judged. Rebuilding at most every few seconds keeps it cheap.
    prepare(force) {
      if (!force && Date.now() - built < 5000) return;
      built = Date.now();
      origins.clear('now');
      attempt(() => reminders(read('reminder-list')));
      attempt(health); if (found || recalled.notes.length) attempt(recall);
      attempt(() => work(read('core-list')));
      attempt(() => { const goals = read('strategy-list')?.goals; if (goals?.length) each(userName(), ({ lang, formal }) => { if (!formal) return; const t = Brain.redactSecrets(load('strategy').briefing(goals, lang)); issue(t, bodily(['memories'], t)); say(t, bodily(['memories'], t), 'now'); }); });
      if (sentinel) attempt(() => each(userName(), ({ lang, sir }) => { const t = load('sentinel-view').line(sentinel, lang, sir); issue(t, ALL); say(t, ALL, 'now'); }));
      if (handed) origins.know(handed, ['decisions'], 'data', 'now');
      attempt(tower);
    },
    changed() { built = 0; },
    verdict(lang, withLive) { const T = load('training'), l = withLive ? live : null, v = T.verdict({ summary: l && l.summary, series: l && l.series, plan: views.training?.plan || T.coachPlan('', '', new Date()), now: new Date(), lang }); return v.headline + '. ' + v.lines.join(' '); },
    listed(r) { if (r?.ok) lastReminders = new Set([...lastReminders, ...[...(r.ringing || []), ...(r.upcoming || [])].map(x => x.text)]); built = 0; },
    health(d) { if (d) live = d; built = 0; },
    recalledHere(q, r) {
      const notes = r?.ok && Array.isArray(r.notes) ? r.notes : [];
      recalled = r?.ok && Array.isArray(r.notes) ? { ok: true, notes, ambiguous: r.ambiguous === true, total: Number(r.total) || notes.length, query: String(q || '') } : { ok: false, notes: [], ambiguous: false, total: 0, query: String(q || '') };
      found = null; built = 0;
    },
    recalledThere(q, r) { found = { query: String(q || ''), r }; built = 0; },
    sentinel(s) { sentinel = s; built = 0; },
    handoff(id) { handed = String(id || ''); built = 0; },
    rang(rows) { attempt(() => each(userName(), ({ lang, formal }) => issue(load('reminders').spokenLine(rows, lang, formal), ['reminders']))); built = 0; },
    decided(action, p, r) {
      attempt(() => {
        const D = load('decisions-ui'), voice = p?.voice === true, q = typeof p?.query === 'string' ? p.query : '';
        each(userName(), ({ pt, formal }) => {
          if (!formal) return;
          let t = '';
          if (action === 'say') t = D.said(r, pt, voice);
          else if (action === 'settle') t = r?.error === 'conflict' && r.question ? D.said(r, pt, voice) : D.settled(r, pt, voice);
          else if (action === 'list') t = r?.ok ? D.listed(r.rows, q, pt) : D.error(r, pt);
          if (t) { const c = bodily(['decisions'], t); issue(t, c); origins.know(t, c, 'reply'); }
        });
      });
    }
  };
}
module.exports = { observe, each };
