'use strict';
// What private data may leave this Mac, decided in the main process. Money and sharing
// are separate questions: a spending limit grants nothing here. Every permission is one
// category for one purpose, off until he grants it in a question of the Mac itself.
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');

const CATEGORIES = {
  health: ['Saúde e treino', 'Health and training'],
  location: ['Localização e clima local', 'Location and local weather'],
  profile: ['Perfil, nome e ficha', 'Profile, name and card'],
  memories: ['Memórias pessoais e notas', 'Personal memories and notes'],
  decisions: ['Decisões', 'Decisions'],
  reminders: ['Lembretes', 'Reminders'],
  email: ['E-mail', 'Email'],
  calendar: ['Agenda', 'Calendar'],
  history: ['Histórico da conversa', 'Conversation history'],
  audio: ['Áudio para transcrição', 'Audio for transcription']
};
const PURPOSES = {
  conversation: ['Conversa', 'Conversation'],
  research: ['Pesquisa', 'Research'],
  agents: ['Agentes', 'Agents'],
  voice: ['Voz Cedar', 'Cedar voice'],
  search: ['Busca na web', 'Web search'],
  interruption: ['Interromper a fala', 'Interrupting speech'],
  weather: ['Previsão do tempo (Open-Meteo)', 'Weather forecast (Open-Meteo)']
};
const purposesFor = c => c === 'audio' ? ['conversation', 'interruption', 'agents']
  : c === 'history' ? ['conversation', 'research', 'agents'] : ['conversation', 'research', 'agents', 'voice', 'search', ...(c === 'location' ? ['weather'] : [])];
const valid = (c, p) => typeof c === 'string' && typeof p === 'string' && Object.hasOwn(CATEGORIES, c) && purposesFor(c).includes(p);

const fold = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const words = s => fold(String(s || '').replace(/https?:\/\/\S+/g, ' ')).match(/[a-z0-9]+/g) || [];
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 24);
const turnKey = (role, text) => hash(role + '\n' + words(text).join(' '));
const uniq = list => [...new Set(list)].sort();
const grams = (w, n) => { const out = []; for (let i = 0; i + n <= w.length; i++) out.push(w.slice(i, i + n).join(' ')); return out; };

function load(file, empty) {
  try { const v = JSON.parse(fs.readFileSync(file, 'utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : empty; }
  catch { return empty; }
}
function save(file, value) {
  const temp = file + '.' + process.pid + '.partial';
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const fd = fs.openSync(temp, 'w', 0o600);
    try { fs.writeFileSync(fd, JSON.stringify(value)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(temp, file); return true;
  } catch { try { fs.rmSync(temp, { force: true }); } catch {} return false; }
}

// Supplementary only: adds health to something already known to be private.
const HEALTH = /\b(saude|health|treino|training|medico|medical|sono|sleep|garmin|remedio|medicament\w*|medication|disease|doenca|diagnos\w*|symptom\w*|sintoma\w*|injury|lesao|anxiety|ansiedade|terapia|therapy|heart rate|body battery|hrv|bpm)\b/;
// For local replies the window put together: figures about his body.
const METRICS = /\b(garmin|body battery|hrv|bpm|readiness|recovery score|sleep score|pontuacao de sono|nota do sono|prontidao|frequencia cardiaca|resting heart|heart rate|\d+\s*(passos|steps))/;

function noteCategories(n) {
  const p = String(n.path || ''), k = n.kind || '', out = new Set();
  const mem = name => new RegExp('(^|/)Memory/' + name + '(\\.md)?(/|$)', 'i').test(p) || k === name;
  if (k === 'decision' || k === 'decisions' || mem('decisions') || k === 'technical') out.add('decisions');
  else if (mem('profile') || p === 'About User (local)') out.add('profile');
  else out.add('memories');
  if (mem('briefing')) out.add('calendar');
  const t = fold(p + '\n' + (n.text || ''));
  if (n.bodily === true || mem('training') || /(^|\/)(training|health)(\/|\.md)/i.test(p) || /treino|saude|fitness|health|training|medical/.test(fold(p)) && k !== 'decision' || /Training:|Regular training:/.test(n.text || '') || HEALTH.test(t)) out.add('health');
  if (k === 'recent' || /(^|\/)(journal|conversations|daily)\//i.test(p)) out.add('history');
  return uniq(out);
}
// Wording that is in the program itself says nothing about him.
let common = null;
function boilerplate() {
  if (common) return common;
  common = new Set();
  const dir = path.join(__dirname, '..', 'renderer');
  for (const f of ['brain.js', 'personality.js', 'intelligence.js', 'commander.js', 'power.js', 'dispatch.js', 'rituals.js', 'council.js', 'understand.js', 'company.js', 'line.js', 'news-story.js', 'cinema.js', 'reference.js', 'agent-core.js']) {
    try { for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) for (const g of grams(words(line), 5)) common.add(g); } catch {}
  }
  return common;
}
// A reply carries what went into it. `history` is the permission to send earlier turns.
const derived = cats => uniq([...cats].filter(c => c !== 'history' && c !== 'audio'));

const KEEP_TURNS = 600, KEEP_WORK = 400;

function createPrivacy({ dir, confirm = async () => false, sources = async () => [], now = () => Date.now(), cacheMs = 30000 }) {
  const file = path.join(dir, 'sharing-permissions.json'), ledgerFile = path.join(dir, 'sharing-ledger.json');
  let grants = {};
  const saved = load(file, {}).grants;
  if (saved && typeof saved === 'object') for (const [c, ps] of Object.entries(saved)) if (Array.isArray(ps)) {
    const ok = uniq(ps.filter(p => valid(c, p))); if (ok.length) grants[c] = ok;
  }
  const stored = load(ledgerFile, {});
  const readMap = v => new Map(Array.isArray(v) ? v.filter(e => Array.isArray(e) && typeof e[0] === 'string' && Array.isArray(e[1])) : []);
  const turns = readMap(stored.turns), work = readMap(stored.work);
  const persist = () => save(ledgerFile, { turns: [...turns], work: [...work] });

  const allowed = (c, p) => valid(c, p) && (grants[c] || []).includes(p);
  const missing = (cats, p) => uniq(cats).filter(c => !allowed(c, p));
  const can = (cats, p) => missing(cats, p).length === 0;
  const list = () => ({ ok: true, grants: JSON.parse(JSON.stringify(grants)),
    categories: Object.entries(CATEGORIES).map(([id, [pt, en]]) => ({ id, pt, en, purposes: purposesFor(id) })),
    purposes: Object.entries(PURPOSES).map(([id, [pt, en]]) => ({ id, pt, en })) });

  let asking = false;
  async function grant(c, purposes) {
    const want = uniq(Array.isArray(purposes) ? purposes : [purposes]);
    if (!want.length || !want.every(p => valid(c, p))) return { ok: false, error: 'invalid' };
    const fresh = want.filter(p => !allowed(c, p));
    if (!fresh.length) return list();
    if (asking) return { ok: false, error: 'busy' };
    asking = true;
    try {
      const yes = await confirm({ category: c, label: CATEGORIES[c], purposes: fresh.map(p => PURPOSES[p]), ids: fresh });
      if (yes !== true) return { ok: false, error: 'declined' };
      const next = { ...grants, [c]: uniq([...(grants[c] || []), ...fresh]) };
      if (!save(file, { grants: next, at: new Date(now()).toISOString() })) return { ok: false, error: 'unavailable' };
      grants = next; return list();
    } finally { asking = false; }
  }
  // Taking back needs nobody's yes and holds at once, even if the disk refuses.
  function revoke(c, p) {
    if (c !== '*' && !Object.hasOwn(CATEGORIES, c || '')) return { ok: false, error: 'invalid' };
    const next = c === '*' ? {} : { ...grants };
    if (c !== '*') { const left = p ? (next[c] || []).filter(x => x !== p) : []; if (left.length) next[c] = left; else delete next[c]; }
    grants = next;
    if (save(file, { grants: next, at: new Date(now()).toISOString() })) return list();
    try { fs.rmSync(file, { force: true }); return list(); } catch { return { ok: false, error: 'unavailable' }; }
  }

  // ---- Provenance: only hashes of turns this process itself carried ----
  function put(map, key, cats, keep, merge) {
    const old = map.get(key);
    map.delete(key); map.set(key, uniq(merge && old ? [...old, ...cats] : cats));
    while (map.size > keep) map.delete(map.keys().next().value);
  }
  function record(role, text, cats = []) {
    if (!words(text).length) return;
    put(turns, turnKey(role, text), uniq(cats), KEEP_TURNS, true); persist();
  }
  const origin = (role, text) => turns.get(turnKey(role, text)) || null;
  // Each kind of work has its own record. Work from before this record has no known origin.
  function markWork(id, cats = []) { if (id) { put(work, String(id), derived(cats), KEEP_WORK, true); persist(); } }
  const workOf = (id, unknown = ['memories']) => work.get(String(id)) || unknown;

  // Pieces of replies made here in this session, to recognise an excerpt or a reworded edge.
  const recent = [];
  function remember(text, cats, trusted = true) {
    const w = words(text); if (!w.length) return;
    recent.push({ grams: new Set(grams(w, 3)), whole: w.join(' '), cats: uniq(cats), trusted, at: now() });
    if (recent.length > 300) recent.shift();
  }
  function trace(text) {
    const w = words(text), g = grams(w, 3), whole = ' ' + w.join(' ') + ' ', cats = new Set();
    let covered = 0;
    for (const r of recent) {
      if (w.length < 3 || r.grams.size === 0) {
        if (r.whole && (r.whole === w.join(' ') || r.cats.length && r.whole.split(' ').length >= 2 && whole.includes(' ' + r.whole + ' '))) r.cats.forEach(c => cats.add(c));
        continue;
      }
      const hits = g.filter(x => r.grams.has(x)).length;
      const share = hits / g.length;
      if (r.cats.length && (hits >= 4 || hits >= 1 && share >= 0.4 && (hits >= 2 || g.length <= 2))) r.cats.forEach(c => cats.add(c));
      if (r.trusted) covered = Math.max(covered, share);
    }
    return { cats: uniq(cats), covered };
  }

  // ---- Fingerprints of the private sources this process can read itself ----
  const seen = new Map(); // source name -> [{category, text, short}]
  let fixed = [], fixedAt = -Infinity, index = null, loading = null;
  function observe(name, category, texts, short = true) {
    seen.set(name, (texts || []).filter(t => typeof t === 'string' && t.trim()).slice(0, 2000).map(text => ({ category, text, short })));
    index = null;
  }
  function build() {
    const long = new Map(), brief = [];
    for (const s of [...fixed, ...[...seen.values()].flat()]) {
      const cats = [].concat(s.category), w = words(String(s.text).slice(0, 400000));
      if (!w.length) continue;
      if (s.exact || s.short && w.length < 8) {
        if (w.length >= 2 || s.exact) brief.push({ phrase: ' ' + w.join(' ') + ' ', cats, exact: !!s.exact });
        if (s.exact) continue;
      }
      const n = 5;
      for (const g of grams(w, n)) { if (boilerplate().has(g)) continue; let set = long.get(g); if (!set) long.set(g, set = new Set()); for (const c of cats) set.add(c); }
    }
    return index = { long, brief };
  }
  async function refresh(force) {
    if (!force && now() - fixedAt < cacheMs) return;
    loading ||= Promise.resolve().then(sources).then(v => { fixed = v || []; }, () => {}).finally(() => { fixedAt = now(); index = null; loading = null; });
    await loading;
  }
  const stale = () => { fixedAt = -Infinity; };
  // `own`: his message being sent now. One chance overlap there is not proof.
  // `except`: words he gave himself, which do not count against the text.
  function scan(text, { own = false, except = '', ignoreExact = false } = {}) {
    const { long, brief } = index || build(), w = words(text), whole = ' ' + w.join(' ') + ' ', cats = new Set();
    const mine = ' ' + words(except).join(' ') + ' ';
    for (const b of brief) if (!(ignoreExact && b.exact) && whole.includes(b.phrase) && !mine.includes(b.phrase)) b.cats.forEach(c => cats.add(c));
    const count = {}, skip = new Set(grams(words(except), 5));
    for (const g of new Set(grams(w, 5))) {
      if (skip.has(g)) continue;
      for (const c of long.get(g) || []) count[c] = (count[c] || 0) + 1;
    }
    for (const [c, n] of Object.entries(count)) if (n >= (own ? 6 : 3)) cats.add(c);
    return uniq(cats);
  }
  return { allowed, missing, can, list, grant, revoke, record, origin, markWork, workOf, remember, trace, observe, refresh, stale, scan };
}

module.exports = { createPrivacy, noteCategories, derived, words, uniq, purposesFor, CATEGORIES, PURPOSES, METRICS, HEALTH, fold, hash };
