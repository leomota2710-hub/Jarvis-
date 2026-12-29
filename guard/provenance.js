'use strict';
// Where the words for the voice come from. The main process reads aloud only what it can
// account for: replies it received itself, public headlines it fetched, what he said into
// the microphone, lines it composed, and the fixed wording of the program. Wording that
// belongs to private parts of the program carries that category without any label from
// the window. Words of no known origin are not read.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const Voice = require('../renderer/voice'), Brain = require('../renderer/brain');
const P = require('./privacy');

const ROOT = path.join(__dirname, '..');
// Fixed wording that says nothing private about him.
const OPEN = ['app', 'scenes', 'calling', 'intents', 'timers', 'bargein', 'rituals', 'identity', 'showcase', 'handsmode', 'floating',
  'council', 'company', 'commander', 'hq', 'line', 'reference', 'dispatch', 'bridge', 'power', 'lockin', 'intelligence', 'understand',
  'agent-core', 'stage', 'figure', 'video-editor', 'rail', 'brain', 'voice', 'voice-tools', 'operations'];
// Fixed wording that describes private data. The day report is composed in this process only.
const PRIVATE = {
  garmin: ['health'], training: ['health'], route: ['health'], reminders: ['reminders'], 'decisions-ui': ['decisions'], 'decision-words': ['decisions'],
  'sentinel-view': ['health', 'email', 'calendar', 'reminders', 'memories'], watchtower: ['calendar', 'memories'], strategy: ['memories'],
  office: ['memories'], secondbrain: ['memories'], panels: ['memories']
};
const BACKEND = ['main.js', 'guard/egress.js', 'vaultappend.js', 'sync.js', 'hands.js', 'provider-ops.js', 'spotify.js'];

const GLUE = new Set(('a o e os as de do da dos das em no na nos nas um uma ou com por para pra que ao se ' +
  'the an and or of to in on at for is it by with sir senhor user').split(' '));
const TIME = new Set(('segunda terca quarta quinta sexta feira sabado domingo janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro ' +
  'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december ' +
  'hoje amanha today tomorrow h min mins hr hrs am pm h m s minutos minuto minutes minute horas hora hours hour segundos segundo seconds second ' +
  'percent por cento us usd cents centavos dollars dolares').split(' '));
// One-word pieces the program joins to others.
const EXTRA = new Map([...'est replies respostas reply resposta claude chatgpt muse google voice transcription unknown denied restricted determined rejected'.split(' ').map(w => [w, []]), ['km', ['health']], ['c', ['location']]]);
const MARKS = [[/\b(important emails?|e mails? importantes?|chegou um e mail importante)\b/, 'email'], [/\b(right now|agora) \d+ c\b/, 'location'], [/\b(per kilometre|por quilometro|\d km)\b/, 'health']];

// Letters of other scripts are kept after the rest: dropping them would let them pass unseen.
const OTHER = /(?:(?![a-z0-9])[\p{L}\p{N}])+/gu;
const other = text => { const t = String(text ?? ''); return /[^\x00-\x7f]/.test(t) ? P.fold(t).match(OTHER) || [] : []; };
const norm = text => { const t = Voice.cleanForSpeech(Brain.redactSecrets(String(text ?? ''))); return P.words(t).concat(other(t).map(w => '#' + w)); };

const isNum = w => /^\$?\d+(?:h|m|s|min|st|nd|rd|th|x|k)?\d*$/.test(w);
// Fingerprints of replies the window keeps: they prove where an excerpt came from, without keeping it.
const print = g => crypto.createHash('sha256').update('spoken\n' + g).digest('base64').slice(0, 11);

// String literals of a source file. Regex and comments are skipped roughly; a missed one only refuses more.
function literals(src) {
  const out = []; let i = 0, prev = '';
  const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1, s = '';
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') { s += src[j + 1] === 'n' || src[j + 1] === 't' ? ' ' : src[j + 1]; j += 2; } else s += src[j++]; }
      out.push(s); i = j + 1; prev = c; continue;
    }
    if (c === '`') { i = template(src, i + 1, out); prev = c; continue; }
    if (c === '/' && /[(,=:;!&|?{}[+\n]|^$/.test(prev || '')) {
      let j = i + 1, cls = false;
      while (j < n && src[j] !== '\n' && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; }
      if (src[j] === '/') { i = j + 1; prev = 'r'; continue; }
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}
function template(src, i, out) {
  let s = '';
  while (i < src.length && src[i] !== '`') {
    if (src[i] === '\\') { s += src[i + 1] === 'n' ? ' ' : src[i + 1]; i += 2; continue; }
    if (src[i] === '$' && src[i + 1] === '{') {
      out.push(s); s = ''; let j = i + 2, depth = 1;
      while (j < src.length && depth) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
      out.push(...literals(src.slice(i + 2, j - 1))); i = j; continue;
    }
    s += src[i++];
  }
  out.push(s); return i + 1;
}

function table() { return { two: new Map(), three: new Map(), one: new Map(), more: new Map() }; }
function putGram(map, g, cats) {
  const had = map.get(g);
  // Shared with open wording: it proves nothing private.
  if (had === undefined) map.set(g, cats); else if (had.length && !cats.length) map.set(g, cats);
}
function learn(t, text, cats) {
  if (typeof text !== 'string' || text.length > 4000 || !/[a-zA-Z]/.test(text)) return;
  const w = norm(text);
  if (!w.length) return;
  if (cats.length) {
    for (let i = 0; i + 1 < w.length; i++) putGram(t.more, w[i] + ' ' + w[i + 1], cats);
    if (w.length === 1 && text.length < 200) putGram(t.more, w[0], cats);
  }
  if (w.length === 1 && /^[\p{L}\d][\p{L}\d]*[.!?:%]?$/u.test(text.trim()) && (!cats.length || /\s/.test(text))) putGram(t.one, w[0], cats);
  // A pair from private wording is too common alone to claim a category.
  if (!cats.length) for (let i = 0; i + 1 < w.length; i++) if (!isNum(w[i]) || !isNum(w[i + 1])) putGram(t.two, w[i] + ' ' + w[i + 1], cats);
  else if (w.length === 2) putGram(t.two, w.join(' '), cats);
  for (let i = 0; i + 2 < w.length; i++) putGram(t.three, w[i] + ' ' + w[i + 1] + ' ' + w[i + 2], cats);
}
let program = null;
function wording() {
  if (program) return program;
  const t = table();
  const read = (file, cats) => { try { for (const l of literals(fs.readFileSync(path.join(ROOT, file), 'utf8'))) learn(t, l, cats); } catch {} };
  for (const [f, cats] of Object.entries(PRIVATE)) read('renderer/' + f + '.js', cats);
  for (const f of OPEN) read('renderer/' + f + '.js', []);
  for (const f of BACKEND) read(f, []);
  return program = t;
}

function createProvenance({ dir, limit = 400 } = {}) {
  const file = dir ? path.join(dir, 'spoken-origins.json') : null;
  const lines = [];
  let kept = [];
  if (file) try { const v = JSON.parse(fs.readFileSync(file, 'utf8')); if (Array.isArray(v)) kept = v.filter(k => Array.isArray(k.g) && Array.isArray(k.c)).map(k => ({ g: new Set(k.g), c: k.c })); } catch {}
  const fixed = {};

  // kind: 'reply' (text this process carried or composed), 'said' (his spoken words), 'name' (an agent's name), 'data' (a private item).
  function know(text, cats = [], kind = 'reply', slot) {
    const w = norm(text).slice(0, 6000);
    if (!w.length) return;
    const at = new Map();
    w.forEach((x, i) => { const k = i + 1 < w.length ? x + ' ' + w[i + 1] : null; if (k) { if (!at.has(k)) at.set(k, []); if (at.get(k).length < 8) at.get(k).push(i); } });
    const line = { w, at, cats: P.uniq(cats), kind, key: w.join(' ') };
    if (slot) { (fixed[slot] ||= []).push(line); return; }
    const old = lines.findIndex(l => l.key === line.key && l.kind === kind);
    if (old >= 0) { if (P.uniq([...lines[old].cats, ...cats]).join() === lines[old].cats.join()) return; line.cats = P.uniq([...lines[old].cats, ...cats]); lines.splice(old, 1); }
    lines.push(line);
    while (lines.length > limit) lines.shift();
  }
  const clear = slot => { fixed[slot] = []; };
  // Replies the window keeps on screen across a restart, as fingerprints only.
  function keep(text, cats = []) {
    if (!file) return;
    const w = norm(text); if (w.length < 6) return;
    const g = new Set(); for (let i = 0; i + 2 < w.length && g.size < 400; i++) g.add(print(w.slice(i, i + 3).join(' ')));
    kept.push({ g, c: P.uniq(cats) }); while (kept.length > 50) kept.shift();
    try { fs.writeFileSync(file, JSON.stringify(kept.map(k => ({ g: [...k.g], c: k.c }))), { mode: 0o600 }); } catch {}
  }
  // Whole lines composed here are accepted as they are, with exactly their categories.
  const exact = new Map();
  function issue(text, cats = []) {
    const clean = Brain.redactSecrets(String(text));
    const parts = [clean, ...Voice.chunkForSpeech(clean), ...Voice.chunkForSpeech(clean, 2400)];
    for (const p of parts) { const k = norm(p).join(' '); if (k) { const was = exact.get(k) || []; exact.delete(k); exact.set(k, P.uniq([...was, ...cats])); } }
    while (exact.size > 600) exact.delete(exact.keys().next().value);
  }

  function judge(text) {
    const w = norm(text), key = w.join(' '), cats = new Set(), n = w.length;
    if (exact.has(key)) return { cats: exact.get(key), unknown: [], exact: true, outside: '' };
    const t = wording(), cover = new Array(n).fill(null); // 'known' | 'word' | 'fill'
    const pair = i => w[i] + ' ' + w[i + 1], trio = i => w[i] + ' ' + w[i + 1] + ' ' + w[i + 2];
    const openPair = i => t.two.get(pair(i))?.length === 0;
    const found = [], lone = new Map();
    for (const l of [...lines, ...Object.values(fixed).flat()]) {
      if (l.kind === 'said' || l.kind === 'name') for (const x of l.w) if (!GLUE.has(x) && !isNum(x)) lone.set(x, lone.get(x) || []);
      if (l.w.length === 1) { if (l.kind !== 'said' && l.kind !== 'name' && l.w[0].length > 2 && !GLUE.has(l.w[0]) && !isNum(l.w[0]) && !t.one.has(l.w[0])) lone.set(l.w[0], l.cats); continue; }
      for (let i = 0; i < n - 1; i++) {
        const starts = l.at.get(pair(i)); if (!starts) continue;
        let best = 0;
        for (const s of starts) { let m = 2; while (i + m < n && l.w[s + m] === w[i + m]) m++; if (m > best) best = m; }
        found.push({ i, m: best, l }); i += best - 1;
      }
    }
    // Long runs first; on a tie, what carries nothing private.
    found.sort((a, b) => b.m - a.m || a.l.cats.length - b.l.cats.length);
    let trusted = 0; const inside = new Set();
    for (const { i, m, l } of found) {
      const whole = m >= Math.min(l.w.length, n);
      let common = true; for (let k = i; k < i + m - 1; k++) common &&= openPair(k);
      if (m < 3 && !whole) continue;
      if (l.kind === 'data' && !whole && m < 4 && (common || t.three.has(trio(i)))) continue;
      if (l.kind === 'name' && !whole) continue;
      // Two everyday words that happen to equal a private item claim nothing.
      if (l.cats.length && common && m < 3) continue;
      let fresh = 0; for (let k = i; k < i + m; k++) if (!cover[k]) fresh++;
      if (!fresh || fresh * 2 < m) continue;
      for (let k = i; k < i + m; k++) cover[k] = 'known';
      if (l.kind === 'reply') { trusted += fresh; for (let k = i; k < i + m; k++) inside.add(k); }
      l.cats.forEach(c => cats.add(c));
    }
    if (kept.length && cover.includes(null)) {
      const marks = w.map((_, i) => i + 2 < n && (!cover[i] || !cover[i + 2]) ? print(trio(i)) : null);
      for (const k of kept) {
        const hits = marks.flatMap((g, i) => g && k.g.has(g) ? [i] : []);
        if (hits.length && (hits.length >= 3 || hits.length * 2 >= n - 2)) {
          for (const i of hits) for (let j = i; j < i + 3; j++) if (inside.add(j) && !cover[j]) { cover[j] = 'known'; trusted++; }
          k.c.forEach(c => cats.add(c));
        }
      }
    }
    // Fixed wording of the program.
    const claim = (i, m, c) => { for (let k = i; k < i + m; k++) cover[k] ||= 'word'; c.forEach(x => cats.add(x)); };
    for (let i = 0; i + 2 < n; i++) {
      if (cover[i + 1] === 'known' || cover[i] === 'known' || cover[i + 2] === 'known') continue;
      const c = t.three.get(trio(i)); if (c) claim(i, 3, c);
    }
    for (let i = 0; i + 1 < n; i++) {
      if (cover[i] && cover[i + 1] || cover[i] === 'known' || cover[i + 1] === 'known' || GLUE.has(w[i]) && GLUE.has(w[i + 1])) continue;
      const c = t.two.get(pair(i)); if (c) claim(i, 2, c);
    }
    for (const [re, c] of MARKS) if (re.test(key)) { cats.add(c); }
    let numbers = 0; const loose = [], unknown = [];
    for (let i = 0; i < n; i++) {
      if (cover[i]) continue;
      const x = w[i];
      if (lone.has(x)) { lone.get(x).forEach(c => cats.add(c)); cover[i] = 'known'; continue; }
      if (GLUE.has(x)) { cover[i] = 'fill'; continue; }
      if (isNum(x) || TIME.has(x)) { if (isNum(x)) numbers++; cover[i] = 'fill'; loose.push(x); continue; }
      if (t.more && cats.size) {
        const mine = c => c && c.every(k => cats.has(k));
        if (i > 0 && mine(t.more.get(pair(i - 1))) || i + 1 < n && mine(t.more.get(pair(i))) || mine(t.more.get(x))) { cover[i] = 'word'; continue; }
      }
      const stem = x.endsWith('s') ? x.slice(0, -1) : x + 's';
      const c = t.one.get(x) || (i > 0 && t.two.get(w[i - 1] + ' ' + stem)) || t.two.get(stem + ' ' + w[i + 1]) || t.one.get(stem) || EXTRA.get(x);
      if (c) { claim(i, 1, c); continue; }
      unknown.push(x);
    }
    // Figures stand only beside known wording, and only a few.
    if (loose.length && (!cover.some(c => c === 'known' || c === 'word') || numbers > 16)) unknown.push(...loose);
    // A cut word at the edge of a reply this process carried.
    const edge = trusted >= n * 0.85 && unknown.length <= 1 && !cover[n - 1] && trusted > 6 && /[a-z0-9]{4}/.test(w[n - 1]);
    return { cats: P.uniq(cats), unknown: edge ? [] : unknown, exact: false, outside: w.filter((_, i) => !inside.has(i)).join(' ') };
  }
  return { know, clear, keep, issue, judge };
}
module.exports = { createProvenance, literals, wording, norm, other };
