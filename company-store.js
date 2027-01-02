'use strict';
// The company card, the channel manual and the monthly ceiling, kept only in
// the local database of this Mac. Nothing is sent to the agents until he turns
// the card on.
const crypto = require('node:crypto'), fs = require('node:fs');
const Brain = require('./renderer/brain'), Company = require('./renderer/company'), I = require('./renderer/intelligence');
const { dayKey } = require('./memory-backup');
const START = { enabled: false, projects: true, ceiling: 0, dailyCeiling: 0, paused: false, stepwise: false, manual: '' };
// The spending day and month are Dublin's, whatever the time zone of the Mac says.
const DUBLIN = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin', year: 'numeric', month: '2-digit', day: '2-digit' });
// A real cost this far above its reservation stops new reservations (rounding is not that).
const OVERRUN_ROOM = 0.0005;
function createCompany(db, cleanText, sources, now = () => new Date()) {
  try { db.exec('PRAGMA busy_timeout=3000'); } catch {}
  db.exec('CREATE TABLE IF NOT EXISTS company_items(id TEXT PRIMARY KEY, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS company_settings(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL); ' +
    'CREATE TABLE IF NOT EXISTS company_spend(month TEXT PRIMARY KEY, usd REAL NOT NULL); CREATE TABLE IF NOT EXISTS company_day_spend(day TEXT PRIMARY KEY, usd REAL NOT NULL); CREATE TABLE IF NOT EXISTS company_imports(hash TEXT PRIMARY KEY, imported TEXT NOT NULL); ' +
    'CREATE TABLE IF NOT EXISTS company_charge_ids(id TEXT PRIMARY KEY, usd REAL NOT NULL); CREATE TABLE IF NOT EXISTS company_reconcile(id TEXT PRIMARY KEY, usd REAL NOT NULL, reason TEXT NOT NULL, at TEXT NOT NULL); ' +
    'CREATE TABLE IF NOT EXISTS company_guard(key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const flag = key => db.prepare('SELECT value FROM company_guard WHERE key=?').get(key)?.value;
  const setFlag = (key, value) => value === null ? db.prepare('DELETE FROM company_guard WHERE key=?').run(key)
    : db.prepare('INSERT INTO company_guard VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value));
  const fail = error => ({ ok: false, error });
  const items = () => db.prepare('SELECT data FROM company_items ORDER BY rowid').all().map(r => JSON.parse(r.data));
  const settings = () => {
    const r = db.prepare('SELECT data FROM company_settings WHERE id=1').get();
    const saved = r ? JSON.parse(r.data) : {};
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw Error('Invalid company settings');
    return { ...START, ...saved, business: { ...Company.emptyBusiness(), ...saved.business } };
  };
  const validCeiling = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1000;
  const limits = () => {
    try {
      const s = settings();
      if (!validCeiling(s.ceiling) || !validCeiling(s.dailyCeiling)) return { ok: false };
      return { ok: true, ceiling: s.ceiling, dailyCeiling: s.dailyCeiling, blocked: s.ceiling === 0 || s.dailyCeiling === 0 };
    } catch { return { ok: false }; }
  };
  const write = data => db.prepare('INSERT INTO company_settings VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(JSON.stringify(data));
  // The latest day on which money was counted: a clock set back does not open an earlier, empty day.
  const today = () => DUBLIN.format(now());
  // It is the latest of: now, the latest day counted and anything already recorded. It never goes back.
  const day = () => {
    const last = db.prepare('SELECT max(day) AS d FROM company_day_spend').get()?.d, month = db.prepare('SELECT max(month) AS m FROM company_spend').get()?.m;
    return [today(), flag('day'), last, month && month + '-01'].filter(Boolean).sort().at(-1);
  };
  const month = () => day().slice(0, 7);
  const counted = () => { const d = day(); if (flag('day') !== d) setFlag('day', d); };
  const recorded = () => db.prepare('SELECT usd FROM company_spend WHERE month=?').get(month())?.usd || 0;
  const pendingLive = () => db.prepare("SELECT coalesce(sum(usd),0) AS n FROM company_reconcile WHERE reason='live'").get().n;
  const spent = () => recorded() + pendingLive();
  const dailySpent = () => (db.prepare('SELECT usd FROM company_day_spend WHERE day=?').get(day())?.usd || 0) + pendingLive();
  // Deleting an agent or mission never refunds its recorded usage. Daily
  // accounting starts with v0.38.2; the historic monthly total is retained.
  function spend(usd) {
    if (typeof usd === 'number' && Number.isFinite(usd) && usd > 0) {
      counted();
      db.prepare('INSERT INTO company_spend VALUES(?,?) ON CONFLICT(month) DO UPDATE SET usd=usd+excluded.usd').run(month(), usd);
      db.prepare('INSERT INTO company_day_spend VALUES(?,?) ON CONFLICT(day) DO UPDATE SET usd=usd+excluded.usd').run(day(), usd);
    }
  }
  // Missions already wrap spend in their own transaction. A nested BEGIN would fail.
  const tx = fn => {
    if (db.isTransaction) return fn();
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; }
    catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
  };
  const guarded = fn => { try { return fn(); } catch { return fail('unavailable'); } };
  // Records made before this version used the Mac's own date. Once, what is already spent today
  // there is counted in Dublin's today too, so that the update does not hand the day out again.
  if (flag('seeded') === undefined) try { tx(() => {
    if (flag('seeded') !== undefined) return;
    const local = dayKey(now()), dublin = today();
    const add = (table, column, from, to) => {
      const usd = db.prepare('SELECT usd FROM ' + table + ' WHERE ' + column + '=?').get(from)?.usd;
      if (usd > 0) db.prepare('INSERT INTO ' + table + ' VALUES(?,?) ON CONFLICT(' + column + ') DO UPDATE SET usd=usd+excluded.usd').run(to, usd);
    };
    if (local < dublin) add('company_day_spend', 'day', local, dublin);
    if (local.slice(0, 7) < dublin.slice(0, 7)) add('company_spend', 'month', local.slice(0, 7), dublin.slice(0, 7));
    setFlag('seeded', '1');
  }); } catch { /* another process holds the file: done at the next opening */ }
  const chargeId = id => typeof id === 'string' && /^[A-Za-z0-9._:-]{8,80}$/.test(id) ? id : null;
  function noteReconcile(id, usd, reason) {
    try { db.prepare('INSERT INTO company_reconcile VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING').run(id, usd, reason, now().toISOString()); } catch {}
  }
  // Set by the main process only (guard/egress.js): open reservations of missions and jobs count too.
  const strict = { on: false };
  const left = () => {
    try {
      const lim = limits();
      if (!lim.ok || why()) return 0;
      const open = strict.on ? Math.max(0, Number(sources.inFlight?.()) || 0) : 0;
      return Math.max(0, Math.min(Company.meter(lim.ceiling, spent()).left, Company.meter(lim.dailyCeiling, dailySpent()).left) - open);
    } catch { return 0; }
  };
  // Why nothing paid may start now. Anything that cannot be read counts as stopped.
  let stoppedHere = false; // he pressed stop and the record could not be written
  let pressed = 0; // each press counts, so that a yes asked before it is worth nothing after it
  const generation = () => { try { return (Number(flag('stops')) || 0) + ':' + pressed; } catch { return null; } };
  const overrunSeq = () => { try { return Number(flag('overrunSeq')) || 0; } catch { return null; } };
  const stopped = () => { try { return stoppedHere || flag('stopped') !== undefined; } catch { return true; } };
  const overrun = () => { try { const v = flag('overrun'); return v === undefined ? null : Number(v) || 0; } catch { return 0; } };
  const why = () => {
    if (stopped()) return 'stopped';
    if (!settled() || overrun() !== null) return 'overrun';
    try { const lim = limits(); return !lim.ok || lim.blocked ? 'blocked' : null; } catch { return 'blocked'; }
  };
  const blocked = () => why() !== null;
  const recordOverrun = usd => { setFlag('overrun', (overrun() || 0) + usd); setFlag('overrunSeq', (overrunSeq() || 0) + 1); };
  // A write about money already owed that failed is kept and tried again. While one is
  // outstanding nothing new is reserved. Each one is its own single transaction, so it lands once.
  const unwritten = [];
  const settled = () => {
    while (unwritten.length && !db.isTransaction) { try { unwritten[0](); unwritten.shift(); } catch { break; } }
    return !unwritten.length;
  };
  const owe = write => { unwritten.push(write); settled(); };
  const noteOverrun = usd => owe(() => tx(() => recordOverrun(usd)));
  const paused = () => settings().paused === true;
  // Off: the video line runs to the end and he approves once.
  const stepwise = () => settings().stepwise === true;
  // Positive daily and monthly limits are his standing approval for the AI use that fits:
  // agents, chat, research and voice all count toward them. Zero blocks paid use.
  const auto = () => { const lim = limits(); return lim.ok === true && why() === null; };
  // Every paid request outside the missions shares the ceilings. The estimate is charged
  // before the request and corrected after it; if the app dies, it stays charged.
  // use: his own conversation, which the pause of the agents does not stop.
  // usd: the estimate itself, for voice, which is not priced per text token.
  const holds = new Map();
  // One zero hold per effective mission reservation or job reservation.
  const zeroUsed = new Set();
  function zeroKey(bind) {
    if (!bind || typeof bind.token !== 'string' || !bind.token) return '';
    if (typeof bind.mission === 'string' && Number.isInteger(bind.seq) && bind.seq > 0) return 'm:' + bind.mission + ':' + bind.token + ':' + bind.seq;
    if (typeof bind.job === 'string' && bind.job) return 'j:' + bind.job + ':' + bind.token;
    return '';
  }
  const PAID_OPS = new Set(['brain-routed', 'brain', 'vision', 'claude', 'transcribe', 'speak', 'youtube']);
  function namedOps(ops) {
    if (ops === undefined) return null;
    if (!Array.isArray(ops) || !ops.length || ops.length > 4) return false;
    const left = {};
    for (const op of ops) {
      if (typeof op !== 'string' || !PAID_OPS.has(op) || left[op]) return false;
      left[op] = 1;
    }
    return left;
  }
  function taskStart(p) {
    if (p?.use !== true && paused()) return fail('paused');
    const n = v => Number.isInteger(v) && v >= 0;
    const byPrice = p?.usd !== undefined;
    if (byPrice ? !validCharge(p.usd) : !n(p?.inputTokens) || !n(p?.outputTokens)) return fail('invalid');
    const uses = namedOps(p?.ops);
    if (uses === false) return fail('invalid');
    const reserve = byPrice ? p.usd : Brain.intelligence.costFor(String(p.model || ''), { inputTokens: p.inputTokens, outputTokens: p.outputTokens });
    if (reserve === null) return fail('unpriced');
    const bind = byPrice && p.usd === 0 ? zeroBind(p) : null;
    if (byPrice && p.usd === 0 && (!bind || !uses || Object.keys(uses).length !== 1 || !uses[bind.op])) return fail('spend');
    const claim = bind ? zeroKey(bind) : '';
    if (bind && (!claim || zeroUsed.has(claim))) return fail('spend');
    return guarded(() => {
      const started = tx(() => {
        if (blocked()) return fail(why());
        const room = left();
        if (!(strict.on && bind) && (room <= 0 || reserve > room) && !(p.confirmed === true && p.over === true)) return fail('ceiling');
        if (p.confirmed !== true && (!auto() || reserve === null)) return fail('approval');
        spend(reserve);
        return { ok: true, id: crypto.randomUUID(), usd: reserve || 0, month: month(), day: day() };
      });
      if (!started.ok) return started;
      holds.set(started.id, { usd: started.usd, month: started.month, day: started.day, left: uses, bind, agent: p?.use !== true, over: p.confirmed === true && p.over === true });
      if (claim) zeroUsed.add(claim);
      return { ok: true, id: started.id, usd: started.usd };
    });
  }
  // One reservation authorizes each named operation once, and only up to the amount reserved.
  // A zero hold is only the gate of a running mission or job that already reserved the call.
  function zeroBind(p) {
    if (typeof sources.paidHold !== 'function') return null;
    const bound = sources.paidHold(p);
    return bound && typeof bound === 'object' ? bound : null;
  }
  function taskUse(p) {
    const hold = holds.get(p?.id);
    if (!hold || typeof p?.op !== 'string' || !hold.left || !hold.left[p.op]) return fail('spend');
    if (!(hold.usd > 0)) {
      const again = hold.bind && zeroBind({ ...hold.bind, runToken: hold.bind.token, ops: [p.op] });
      if (!again || again.op !== p.op || zeroKey(again) !== zeroKey(hold.bind)) return fail('spend');
    }
    if (p.usd !== undefined && (typeof p.usd !== 'number' || !Number.isFinite(p.usd) || Math.abs(p.usd - hold.usd) > 1e-9)) return fail('spend');
    hold.left[p.op] -= 1;
    return { ok: true, usd: hold.usd };
  }
  function taskFinish(p) {
    const hold = holds.get(p?.id); if (!hold) return fail('not-found');
    const priced = typeof p.cost === 'number' && Number.isFinite(p.cost) && p.cost >= 0;
    try {
      const done = tx(() => {
        if (priced) {
          const change = p.cost - hold.usd;
          if (!hold.usd) spend(p.cost);
          else {
            db.prepare('UPDATE company_spend SET usd=max(0,usd+?) WHERE month=?').run(change, hold.month);
            db.prepare('UPDATE company_day_spend SET usd=max(0,usd+?) WHERE day=?').run(change, hold.day);
          }
        }
        db.prepare("DELETE FROM company_reconcile WHERE id=? AND reason='finish'").run(String(p.id));
        if (priced && hold.usd > 0 && p.cost > hold.usd + OVERRUN_ROOM) recordOverrun(p.cost - hold.usd); // with the finish or not at all
        return { ok: true };
      });
      holds.delete(p.id);
      return done;
    } catch {
      // The reserve stays charged. The same finish can be retried; a second success cannot charge again.
      noteReconcile(String(p.id), priced ? p.cost : hold.usd, 'finish');
      return fail('unavailable');
    }
  }
  // Live voice reports its price only after each reply, so it is added then.
  const validCharge = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 20;
  function charge(p) {
    if (!validCharge(p?.usd)) return fail('invalid');
    const id = p?.id === undefined ? null : chargeId(p.id);
    if (p?.id !== undefined && !id) return fail('invalid');
    try {
      return tx(() => {
        if (id && db.prepare('SELECT id FROM company_charge_ids WHERE id=?').get(id)) return { ok: true, left: left(), repeated: true };
        spend(p.usd);
        if (id) {
          db.prepare('INSERT INTO company_charge_ids VALUES(?,?)').run(id, p.usd);
          db.prepare("DELETE FROM company_reconcile WHERE id=? AND reason='live'").run(id);
        }
        return { ok: true, left: left() };
      });
    } catch {
      if (id) noteReconcile(id, p.usd, 'live');
      return fail('unavailable');
    }
  }
  function cleanLong(value, max) {
    if (typeof value !== 'string') return null;
    const s = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
    return s.length <= max && Brain.redactSecrets(s) === s ? s : null;
  }
  const cleanManual = value => cleanLong(value, Company.LIMITS.manual);
  function saveItem(p) {
    const text = cleanText(p?.text), scope = p?.scope || 'all', all = items(), old = p?.id ? all.find(i => i.id === p.id) : null;
    if (!text || text.length > Company.LIMITS.item || !Company.KINDS.includes(p?.kind) || !Object.hasOwn(Company.SCOPES, scope) || (p.id && !old)) return fail('invalid');
    if (all.some(i => i.id !== p.id && I.fold(i.text) === I.fold(text))) return fail('duplicate');
    if (!old && all.length >= Company.LIMITS.items) return fail('limit');
    const item = { id: old ? old.id : crypto.randomUUID(), kind: p.kind, scope, text, share: p.share !== false, date: old ? old.date : dayKey(now()) };
    db.prepare('INSERT INTO company_items VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(item.id, JSON.stringify(item));
    return { ok: true, item };
  }
  // What a mission receives. His memory switch turns this off too.
  function context() {
    const s = settings();
    if (!s.enabled || !sources.allowed()) return { enabled: false };
    return { enabled: true, items: items().filter(i => i.share), business: s.business, projects: s.projects ? sources.projects() : [], manual: s.manual };
  }
  // A private file outside the code folder can fill the card in once. It only
  // adds, and it never replaces a manual or a ceiling that he already has.
  function importFile(file) {
    let raw;
    try { const st = fs.lstatSync(file); if (!st.isFile() || st.size > 65536) return fail('invalid'); raw = fs.readFileSync(file, 'utf8'); } catch { return { ok: true, skipped: 'none' }; }
    const hash = crypto.createHash('sha256').update(raw).digest('hex');
    if (db.prepare('SELECT hash FROM company_imports WHERE hash=?').get(hash)) return { ok: true, skipped: 'done' };
    let data; try { data = JSON.parse(raw); } catch { return fail('invalid'); }
    if (!data || typeof data !== 'object') return fail('invalid');
    let added = 0;
    db.exec('BEGIN');
    try {
      for (const i of (Array.isArray(data.items) ? data.items : []).slice(0, Company.LIMITS.items)) if (i && saveItem({ kind: i.kind, scope: i.scope, text: i.text }).ok) added++;
      const s = settings(), manual = cleanManual(Array.isArray(data.manual) ? data.manual.join('\n') : data.manual);
      if (!s.manual && manual) s.manual = manual;
      for (const f of Company.BUSINESS) { const text = cleanLong(data.business?.[f.id], Company.LIMITS.field); if (!s.business[f.id] && text) s.business[f.id] = text; }
      // Raising a ceiling takes his yes on this Mac (guard/egress.js), never a file alone.
      if (!strict.noImport && !s.ceiling && validCeiling(data.ceiling)) s.ceiling = data.ceiling;
      if (data.enabled === true) s.enabled = true;
      write(s);
      db.prepare('INSERT INTO company_imports VALUES(?,?)').run(hash, now().toISOString());
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    return { ok: true, added };
  }
  // Main process only. None of this is reachable through dispatch.
  const ledger = {
    strict() { strict.on = true; strict.noImport = true; },
    why,
    stopped,
    // The emergency stop. It also pauses the agents, so that nothing queued starts by itself later.
    stop() {
      stoppedHere = true;
      pressed++;
      return guarded(() => tx(() => {
        setFlag('stops', (Number(flag('stops')) || 0) + 1);
        setFlag('stopped', now().toISOString());
        try { write({ ...settings(), paused: true }); } catch { /* the stop itself holds */ }
        return { ok: true };
      }));
    },
    // Only after his yes on this Mac (guard/egress.js), and only if nothing newer happened since he was asked.
    unstop(asked) {
      return guarded(() => tx(() => {
        if (asked === null || asked !== generation()) return fail('stale');
        setFlag('stopped', null); stoppedHere = false; return { ok: true };
      }));
    },
    generation,
    overrunSeq,
    overrun: noteOverrun,
    // A reply on a direct request cost more than everything reserved for it: recorded now, not when the window finishes.
    over(id, total) {
      const h = holds.get(id);
      if (!h || !(total > h.usd + OVERRUN_ROOM)) return;
      owe(() => {
        const now = holds.get(id);
        if (!now || !(total > now.usd)) return; // finished or recorded meanwhile
        const more = total - now.usd;
        tx(() => {
          db.prepare('INSERT INTO company_spend VALUES(?,?) ON CONFLICT(month) DO UPDATE SET usd=usd+excluded.usd').run(now.month, more);
          db.prepare('INSERT INTO company_day_spend VALUES(?,?) ON CONFLICT(day) DO UPDATE SET usd=usd+excluded.usd').run(now.day, more);
          recordOverrun(more);
        });
        now.usd = total; // only once it is written
      });
    },
    owe,
    settled,
    acknowledge(asked) {
      if (!settled()) return fail('unavailable');
      return guarded(() => tx(() => {
        if (asked !== overrunSeq()) return fail('stale');
        setFlag('overrun', null); return { ok: true };
      }));
    },
    hold(id) { const h = holds.get(id); return h ? { usd: h.usd, bind: h.bind, agent: h.agent, over: h.over, ops: Object.keys(h.left || {}) } : null; },
    // The estimate made here is larger than what was reserved: the difference is reserved too, or nothing is sent.
    raise(id, to, overMax = 0) {
      const r = guarded(() => tx(() => {
        const h = holds.get(id); if (!h || !(h.usd > 0) || !validCharge(to)) return fail('spend');
        if (blocked()) return fail(why());
        const more = to - h.usd; if (more <= 1e-12) return { ok: true, usd: h.usd };
        if (more > left() + 1e-12 && !(h.over && to <= overMax + 1e-12)) return fail('ceiling');
        db.prepare('INSERT INTO company_spend VALUES(?,?) ON CONFLICT(month) DO UPDATE SET usd=usd+excluded.usd').run(h.month, more);
        db.prepare('INSERT INTO company_day_spend VALUES(?,?) ON CONFLICT(day) DO UPDATE SET usd=usd+excluded.usd').run(h.day, more);
        return { ok: true, usd: to };
      }));
      if (r.ok) holds.get(id).usd = r.usd; // only once it is written
      return r;
    },
    pending() { try { return db.prepare('SELECT count(*) AS n FROM company_reconcile').get().n; } catch { return 1; } }
  };
  return { importFile, spend, left, overrun, paused, stepwise, auto, blocked, ledger, dispatch(action, p = {}) {
    if (action === 'company-get') {
      try {
        settled(); // what is owed is written before the totals are read
        const s = settings(), usd = spent(), room = left(), lim = limits();
        const meter = Company.meter(validCeiling(s.ceiling) ? s.ceiling : 0, usd);
        return { ok: true, items: items(), settings: s, projects: sources.projects(), allowed: sources.allowed(), spent: usd, dailySpent: dailySpent(), ...meter, state: !lim.ok || room <= 0 ? 'full' : meter.state, left: room, blocked: !lim.ok || blocked(), why: why(), stopped: stopped(), overrun: overrun(), clockBack: day() > today(), limitsOk: lim.ok };
      } catch { return fail('unavailable'); }
    }
    if (action === 'company-context') return { ok: true, card: context() };
    if (action === 'company-task-start') return taskStart(p);
    if (action === 'company-task-open') return holds.has(p?.id) ? { ok: true, usd: holds.get(p.id).usd } : fail('not-found');
    if (action === 'company-task-use') return taskUse(p);
    if (action === 'company-task-finish') return taskFinish(p);
    if (action === 'company-spend') return charge(p);
    if (action === 'company-item-save') return saveItem(p);
    if (action === 'company-item-remove') return db.prepare('DELETE FROM company_items WHERE id=?').run(String(p?.id || '')).changes ? { ok: true } : fail('not-found');
    if (action === 'company-settings') {
      let s; try { s = settings(); } catch { return fail('unavailable'); }
      const next = { ...s };
      for (const k of ['enabled', 'projects', 'paused', 'stepwise']) if (p?.[k] !== undefined) { if (typeof p[k] !== 'boolean') return fail('invalid'); next[k] = p[k]; }
      for (const k of ['ceiling', 'dailyCeiling']) if (p?.[k] !== undefined) { if (!validCeiling(p[k])) return fail('invalid'); next[k] = p[k]; }
      if (p?.manual !== undefined) { const m = cleanManual(p.manual); if (m === null) return fail('invalid'); next.manual = m; }
      if (p?.business !== undefined) {
        if (!p.business || typeof p.business !== 'object') return fail('invalid');
        next.business = { ...s.business };
        for (const [id, value] of Object.entries(p.business)) {
          const text = Company.BUSINESS.some(f => f.id === id) ? cleanLong(value, Company.LIMITS.field) : null;
          if (text === null) return fail('invalid');
          next.business[id] = text;
        }
      }
      write(next); return { ok: true, settings: next };
    }
    return fail('invalid');
  } };
}
module.exports = { createCompany };
