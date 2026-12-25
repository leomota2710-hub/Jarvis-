'use strict';
// Reads his ready script: the lines he says, the [B-ROLL] and [TEXTO NA TELA]
// marks between them, and the fixed title. Then it matches what he really said
// with what was written, so names and accents on screen come from the script.
// Pure text work: no files, no network.
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const key = w => fold(w).replace(/[^a-z0-9]/g, '');
const wordsOf = text => String(text || '').split(/\s+/).filter(w => key(w));

const CLOCK = '(?:\\d{1,2}:\\d{2}(?::\\d{2})?|\\d{1,3}(?:[.,]\\d+)?)';
const RANGE = new RegExp('^[\\[(]?\\s*(' + CLOCK + ')\\s*(?:s|seg)?\\s*(?:-|–|—|a|até|to)\\s*(' + CLOCK + ')\\s*(?:segundos|seg|s)?\\s*[\\])]?(?=$|[\\s:|.)\\]-–—])[\\s:|.–—-]*', 'i');
const seconds = t => String(t).replace(',', '.').split(':').reduce((sum, n) => sum * 60 + Number(n), 0);
// [B-ROLL: a statue], [TEXTO NA TELA] "words", CITAÇÃO: ... Order matters: the longer name first.
const KINDS = [
  ['broll', /^b[\s-]*roll?s?\b/], ['text', /^(?:textos? (?:na|no|em) (?:tela|ecra)|on[\s-]?screen text|texto|tela)\b/],
  ['quote', /^(?:citacao|quote)\b/], ['title', /^(?:titulo(?: fixo)?(?: (?:no|do) topo)?|(?:fixed )?title)\b/], ['music', /^(?:musica|trilha|music)\b/]
];
const LABEL = /^(?:gancho|hook|fonte|ideia|aplicacao|exemplo|virada|desenvolvimento|introducao|abertura|contexto|pergunta(?: final)?|passo(?: concreto)?|cta|convite|final|encerramento|fechamento|conclusao|fala|narracao|voz|leo|eu|roteiro(?: completo)?|cena \d+|parte \d+|bloco \d+)\b[^:.!?]{0,40}:\s*/;
// What agents write around the script itself. Nothing after these is spoken.
const AFTER = /^(?:legenda do post|legenda (?:para|do) (?:o )?(?:instagram|post|reel)|hashtags?|instrucoes de edicao|lista de b[\s-]*rolls?|passo a passo|caption for|edicao no capcut|frase honesta|checklist)\b/;

function kindOf(label) {
  const f = fold(label).trim();
  for (const [kind, re] of KINDS) { const m = re.exec(f); if (m) return { kind, rest: label.trim().slice(m[0].length) }; }
  return null;
}
const unquote = s => s.trim().replace(/^[:\-–—\s]+/, '').trim();

function parseScript(raw) {
  const parts = [], out = { title: '', parts, notes: [], music: '' };
  let at = null, stop = false;
  const say = text => {
    // Stage directions such as (pausa) or (olha para a câmera) are not spoken.
    const t = text.replace(/\((?:[^()]{0,120})\)/g, m => (/^\((?:pausa|olh|sorri|respira|mostr|segur|apont|tom|corte|close|zoom|pause|look|smile|show|hold|em off|off)/.test(fold(m)) ? ' ' : m)).replace(/\s+/g, ' ').trim();
    if (key(t)) parts.push({ type: 'say', text: t, at });
  };
  function mark(kind, body) {
    body = unquote(body);
    let time = at; const r = RANGE.exec(body);
    if (r && seconds(r[2]) > seconds(r[1])) { time = { from: seconds(r[1]), to: seconds(r[2]) }; body = unquote(body.slice(r[0].length)); }
    if (!key(body)) return false;
    if (kind === 'title') { if (!out.title) out.title = body.replace(/^["“”']+|["“”']+$/g, '').trim(); }
    else if (kind === 'music') out.music = body;
    else parts.push({ type: kind === 'broll' ? 'broll' : 'text', quote: kind === 'quote', text: body, at: time, timed: time !== at });
    return true;
  }
  for (let line of String(raw || '').replace(/\r\n?/g, '\n').split('\n')) {
    line = line.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*•]\s+)+/, '').replace(/\*\*|__|`/g, '').replace(/^\s*\|(.*)\|\s*$/, (_, c) => c.replace(/\|/g, ' ')).trim();
    if (!line || /^[-=_|: ]+$/.test(line)) continue;
    if (AFTER.test(fold(line))) { stop = true; continue; }
    if (stop) { if (/^(?:roteiro|script)\b/.test(fold(line))) stop = false; else continue; }
    const range = RANGE.exec(line);
    if (range && seconds(range[2]) > seconds(range[1])) { at = { from: seconds(range[1]), to: seconds(range[2]) }; line = line.slice(range[0].length).trim(); if (!line) continue; }
    // "B-ROLL: ..." and "TÍTULO: ..." on a line of their own, without brackets.
    const bare = kindOf(line);
    if (bare && !line.startsWith('[') && /^\s*(?:\([^)]*\)\s*)?[:–—]/.test(bare.rest)) { mark(bare.kind, bare.rest.replace(/^\s*(?:\([^)]*\)\s*)?/, '')); continue; }
    let rest = line, open = null;
    const strip = t => { let s = t.trim(), f = fold(s), m; while ((m = LABEL.exec(f)) && f.length === s.length) { s = s.slice(m[0].length); f = fold(s); } return s; };
    while (rest) {
      const m = /\[([^\[\]]*)\]/.exec(rest), before = m ? rest.slice(0, m.index) : rest;
      // "[B-ROLL] a statue": the description comes after the bracket.
      if (open && key(before)) { mark(open, before); open = null; }
      else { const t = strip(before); if (key(t) && !/^[^.!?]{2,40}:$/.test(t)) say(t); }
      if (!m) break;
      const k = kindOf(m[1]);
      if (k) { if (!mark(k.kind, k.rest)) open = k.kind; }
      else { const r = RANGE.exec(m[1] + ' '); if (r && seconds(r[2]) > seconds(r[1])) at = { from: seconds(r[1]), to: seconds(r[2]) }; else if (key(m[1])) out.notes.push(m[1].trim()); }
      rest = rest.slice(m.index + m[0].length);
    }
  }
  return out;
}

// A quotation must carry its source: “words” — Author, Work.
function quoteOf(text, forced) {
  const m = /["“«]([^"”»]{12,})["”»]\s*[.,]?\s*(?:[-–—(|]+\s*)?([^)]*)\)?\s*$/.exec(text);
  const loose = !m && /^(.{12,}?)\s+[—–]\s+(\p{Lu}[^—–]{2,})$/u.exec(text);
  if (m) return { words: m[1].trim(), source: m[2].trim().replace(/^[-–—:\s]+/, '') };
  if (loose) return { words: loose[1].trim(), source: loose[2].trim() };
  return forced ? { words: text.replace(/^["“]|["”]$/g, ''), source: '' } : null;
}
// "Goethe, Poesia e Verdade": author and work, not only a name.
const sourced = q => !!q && /\p{L}{2,}/u.test(q.source) && /[,(:–—-]\s*\S|\bem\b/.test(q.source);

function distance(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
    prev = row;
  }
  return prev[b.length];
}
const like = (a, b) => (a && b ? 1 - distance(a, b) / Math.max(a.length, b.length) : 0);

// Pairs of [spoken index, written index]. When he said a line twice, the last
// time wins: that is the take he was happy with.
function align(spoken, written) {
  const a = spoken.map(key), b = written.map(key), n = a.length, m = b.length, w = m + 1, GAP = -0.6;
  const score = new Float32Array((n + 1) * w), move = new Uint8Array((n + 1) * w);
  for (let i = 1; i <= n; i++) { score[i * w] = 0; move[i * w] = 1; } // extra speech before the script costs nothing
  for (let j = 1; j <= m; j++) { score[j] = j * GAP; move[j] = 2; }
  const memo = new Map(), sim = (x, y) => { if (x === y) return 1; const k = x + ' ' + y; let v = memo.get(k); if (v === undefined) memo.set(k, v = like(x, y)); return v; };
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const s = sim(a[i - 1], b[j - 1]), pair = score[(i - 1) * w + j - 1] + (s === 1 ? 2 : s >= 0.6 ? 1 : -1.2);
    const skipSpoken = score[(i - 1) * w + j] + (j === m ? 0 : -0.25), skipWritten = score[i * w + j - 1] + GAP;
    const best = Math.max(pair, skipSpoken, skipWritten);
    score[i * w + j] = best; move[i * w + j] = best === pair ? 0 : best === skipSpoken ? 1 : 2;
  }
  const pairs = [];
  for (let i = n, j = m; i > 0 || j > 0;) {
    const step = move[i * w + j];
    if (step === 0) { if (sim(a[i - 1], b[j - 1]) >= 0.6) pairs.push([i - 1, j - 1]); i--; j--; } else if (step === 1) i--; else j--;
  }
  return pairs.reverse();
}

module.exports = { parseScript, quoteOf, sourced, align, like, wordsOf, key, fold };
