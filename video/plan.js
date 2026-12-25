'use strict';
// Decides the edit from what was heard: which words stay, where the pauses go,
// how the script's marks land on the new timeline, and when the framing moves.
// Pure logic, times in seconds, cuts on whole frames. Nothing here touches a file.
const Script = require('./script');
const { key, fold, wordsOf, align, like } = Script;
const FPS = 30, HOP = 0.01;
const RULES = { pause: 0.16, sentencePause: 0.28, lead: 0.07, tail: 0.1, shotMax: 2.9, shotMin: 1, tailEnd: 0.9, tailMusic: 1.3 };

// ---- From sound and transcript to words ----
// Loudness in 10 ms steps, and the level that separates voice from the room.
function levels(samples, rate) {
  const step = Math.round(rate * HOP), out = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < out.length; i++) { let sum = 0; for (let j = i * step; j < (i + 1) * step; j++) sum += samples[j] * samples[j]; out[i] = 10 * Math.log10(sum / step + 1e-10); }
  const sorted = Float32Array.from(out).sort(), at = p => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? -100;
  const floor = at(0.1), voice = at(0.9);
  return { db: out, line: floor + Math.max(6, (voice - floor) * 0.4) };
}
// The recogniser gives the start of each piece of a word. The end comes from the sound.
function wordsFrom(chunks, sound) {
  const words = [];
  for (const c of chunks) {
    let word = null;
    c.tokens.forEach((raw, i) => {
      const start = /^[\s▁]/.test(raw), text = raw.replace(/▁/g, ' ').trim(), t = c.at + (c.times[i] || 0);
      if (start || !word) { word = { t: '', s: t, last: t }; words.push(word); }
      word.t += text; if (key(text)) word.last = t;
    });
  }
  const kept = [];
  for (const w of words) { if (key(w.t)) kept.push(w); else if (kept.length) kept.at(-1).t += w.t; }
  const { db, line } = sound, loud = t => (db[Math.max(0, Math.min(db.length - 1, Math.round(t / HOP)))] ?? -100) > line;
  kept.forEach((w, i) => {
    const next = kept[i + 1] ? kept[i + 1].s : db.length * HOP, before = i ? kept[i - 1].e : 0;
    let s = w.s; // the start may be late: walk back while there is voice
    while (s > before + 0.01 && w.s - s < 0.14 && loud(s - HOP)) s -= HOP;
    let e = Math.min(next, w.last + 0.1), quiet = 0;
    for (let t = e; t < Math.min(next, w.last + 0.55); t += HOP) { if (loud(t)) { e = t + HOP; quiet = 0; } else if ((quiet += HOP) >= 0.07) break; }
    w.s = +Math.max(before, s).toFixed(3); w.e = +Math.max(w.s + 0.06, Math.min(e, next)).toFixed(3); delete w.last;
  });
  return kept;
}

// ---- What to leave out ----
const FILLER = /^(?:h+u+m+|h+m+|u{2,}m+|um{2,}|u+h+|a+h+n*m*|e+h+|e{2,}|a{2,}|a+h+m+|u{2,})$/, SHORT = /^(?:e|a|um)$/; // "é" folds to "e"
function dropFillers(words, hasScript) {
  words.forEach((w, i) => {
    if (w.cut) return;
    const before = i ? w.s - words[i - 1].e : 1, after = words[i + 1] ? words[i + 1].s - w.e : 1, k = key(w.t);
    const alone = before > 0.12 && after > 0.12, comma = /[,.…?]$/.test(w.t) && (!i || /[,.…?!]$/.test(words[i - 1].t));
    if (FILLER.test(k)) w.cut = 'filler';
    // "é", "a" and "um" are words too: only when the script lacks them and they stand alone.
    else if (SHORT.test(k) && w.w === undefined && (hasScript ? alone || comma : alone && comma)) w.cut = 'filler';
  });
}
// "The desire is, the desire is a sign": the first try goes, unless the script repeats too.
function dropStutters(words, script) {
  const live = words.filter(w => !w.cut), written = ' ' + wordsOf(script).map(key).join(' ') + ' ';
  for (let n = 14; n >= 1; n--) for (let i = 0; i + 2 * n <= live.length; i++) {
    const a = live.slice(i, i + n), b = live.slice(i + n, i + 2 * n), run = a.map(w => key(w.t)).join(' ');
    if (a.some(w => w.cut) || run !== b.map(w => key(w.t)).join(' ') || written.includes(' ' + run + ' ' + run + ' ')) continue;
    if (n < 3 && b[0].s - a.at(-1).e < (n === 1 ? 0.25 : 0.15)) continue; // "muito, muito" said on purpose
    a.forEach(w => { w.cut = 'repeat'; });
  }
}

function sentencesOf(words) {
  const out = []; let now = null;
  words.forEach((w, i) => {
    if (!now || (i && w.s - words[i - 1].e > 1.6)) out.push(now = { words: [] });
    now.words.push(w);
    if (/[.!?…]["”']?$/.test(w.t) && now.words.length > 1) now = null;
  });
  return out.map((s, i) => ({ id: i + 1, words: s.words, keep: true, note: '' }));
}
// Two takes of one line: the last complete one stays.
function dropTakes(sentences) {
  const text = s => s.words.filter(w => !w.cut).map(w => key(w.t));
  sentences.forEach((s, i) => {
    const a = text(s); if (a.length < 3) return;
    for (const later of sentences.slice(i + 1, i + 4)) {
      const b = text(later), head = b.slice(0, a.length).join(''), whole = like(a.join(''), b.join(''));
      const falseStart = a.length < b.length && like(a.slice(0, -1).join(''), b.slice(0, a.length - 1).join('')) > 0.85;
      if (whole > 0.72 || like(a.join(''), head) > 0.85 || falseStart) { s.keep = false; s.note = 'take'; return; }
    }
  });
}

const NUMBER = /^\d+$/;
// Puts the spelling of the script on the words he said. Returns, for every
// written word, the heard word that says it.
function applyScript(words, written) {
  const pairs = align(words.map(w => w.t), written), at = new Array(written.length).fill(null);
  for (const [i, j] of pairs) { words[i].t = written[j]; words[i].w = j; at[j] = words[i]; }
  // Between two sure words, one or two words heard wrongly: "Get" for "Goethe".
  for (let p = 0; p <= pairs.length; p++) {
    const [i0, j0] = pairs[p - 1] || [-1, -1], [i1, j1] = pairs[p] || [words.length, written.length], a = words.slice(i0 + 1, i1).filter(w => !w.cut), b = written.slice(j0 + 1, j1);
    if (!a.length || !b.length || a.length > 4 || b.length > 4) continue;
    if (a.at(-1).e - a[0].s > 3) continue;
    const same = like(a.map(w => key(w.t)).join(''), b.map(key).join(''));
    const number = a.length === 1 && (NUMBER.test(key(a[0].t)) || b.some(x => NUMBER.test(key(x))));
    if (same < 0.45 && !number && !(a.length === 1 && b.length === 1 && /^\p{Lu}/u.test(b[0]) && same >= 0.2)) continue;
    const s = a[0].s, e = a.at(-1).e, total = b.reduce((n, x) => n + key(x).length + 1, 0); let t = s;
    const made = b.map((x, k) => { const w = { t: x, s: +t.toFixed(3), e: 0, w: j0 + 1 + k }; t += (e - s) * (key(x).length + 1) / total; w.e = +t.toFixed(3); at[w.w] = w; return w; });
    const from = words.indexOf(a[0]), size = words.indexOf(a.at(-1)) - from + 1;
    words.splice(from, size, ...made);
    for (const q of pairs.slice(p)) q[0] += made.length - size;
  }
  // "não o precisa": a letter the recogniser invented between two words that
  // are together in the script, also when the line was started twice.
  const side = new Set(written.slice(1).map((x, j) => key(written[j]) + ' ' + key(x)));
  for (let i = words.length - 2; i > 0; i--) {
    const [a, w, b] = [words[i - 1], words[i], words[i + 1]];
    if (w.w === undefined && key(w.t).length <= 2 && key(a.t) !== key(w.t) && key(w.t) !== key(b.t) && side.has(key(a.t) + ' ' + key(b.t)) && w.s - a.e < 0.1 && b.s - w.e < 0.1) { a.e = w.e; words.splice(i, 1); }
  }
  return at;
}

// ---- Keywords ----
const COMMON = new Set(('a o os as um uma uns umas de do da dos das em no na nos nas por pelo pela para pra pro com sem sob sobre entre ate que quem qual quais quando onde como porque pois se mas e ou nem ja nao sim so mais menos muito muita muitos muitas pouco tao tanto isso isto aquilo esse essa este esta aquele aquela eu tu voce voces ele ela eles elas nos meu minha seu sua teu tua dele dela me te lhe foi era e sao ser estar esta estao estava ter tem tinha tenho vai vou ir fazer faz fez pode podem dizer disse diz dizia ha tudo todo toda todos cada outro outra mesmo mesma ainda agora aqui ali la entao depois antes hoje ontem sempre nunca coisa gente pessoa pessoas quer quero ' +
  'the of to in on and or is are was be it that this you your i he she we they for with not what how as at by from').split(' '));
function pickKeyword(words) {
  const live = words.filter(w => !w.cut); let best = null, top = 0;
  live.forEach((w, i) => {
    const k = key(w.t); if (k.length < 4 || COMMON.has(k)) return;
    const score = Math.min(k.length, 11) + (/^\p{Lu}/u.test(w.t) && i ? 2 : 0) + (NUMBER.test(k) ? 3 : 0) + (i / live.length) * 3 + (/(?:ando|endo|indo|mente)$/.test(k) ? -3 : 0);
    if (score > top) { top = score; best = w; }
  });
  if (best) best.key = true;
}

// ---- The whole reading ----
function read({ chunks, sound, script }) {
  const parsed = script ? Script.parseScript(script) : null;
  const written = parsed ? parsed.parts.filter(p => p.type === 'say').flatMap(p => wordsOf(p.text)) : [];
  let words = wordsFrom(chunks, sound), at = [];
  const heard = words.length;
  if (written.length) at = applyScript(words, written);
  dropStutters(words, written.join(' '));
  dropFillers(words, written.length > 0);
  const sentences = sentencesOf(words);
  dropTakes(sentences);
  const said = at.filter(Boolean).length;
  if (written.length && said / written.length > 0.5) for (const s of sentences) if (s.keep && s.words.length > 2 && !s.words.some(w => w.w !== undefined)) s.note = 'extra';
  for (const s of sentences) pickKeyword(s.words);
  return { title: parsed?.title || '', music: parsed?.music || '', notes: parsed?.notes || [], sentences, cues: parsed ? cuesFrom(parsed, written, at, sentences) : [], script: parsed ? { words: written.length, found: said } : null, heard };
}

// Where each mark of the script falls among the words he said.
function cuesFrom(parsed, written, at, sentences) {
  const blocks = []; let n = 0, last = null;
  parsed.parts.forEach((p, i) => {
    if (p.type !== 'say') return;
    const size = wordsOf(p.text).length, k = p.at ? p.at.from + '-' + p.at.to : '';
    if (last && k && last.k === k) { last.to = n + size; last.parts.push({ i, from: n, to: n + size }); }
    else blocks.push(last = { k, at: p.at, from: n, to: n + size, parts: [{ i, from: n, to: n + size }] });
    n += size;
  });
  const timed = blocks.filter(b => b.at);
  const place = new Map(); for (const s of sentences) s.words.forEach((w, i) => place.set(w, { s: s.id, i }));
  const wordAt = j => { for (let d = 0; d < written.length; d++) for (const k of [j + d, j - d]) if (at[k] && place.has(at[k])) return place.get(at[k]); return null; };
  const cues = [];
  parsed.parts.forEach((p, i) => {
    if (p.type === 'say') return;
    const next = parsed.parts.findIndex((x, k) => k > i && x.type === 'say'), prev = parsed.parts.findLastIndex((x, k) => k < i && x.type === 'say');
    const of = k => blocks.flatMap(b => b.parts).find(x => x.i === k), sameBlock = k => k >= 0 && p.at && parsed.parts[k].at && parsed.parts[k].at.from === p.at.from;
    let j = 0, dur = null;
    if (p.timed) {
      dur = p.at.to - p.at.from;
      const b = timed.find(x => p.at.from >= x.at.from && p.at.from < x.at.to);
      j = b ? b.from + Math.floor((p.at.from - b.at.from) / (b.at.to - b.at.from) * (b.to - b.from)) : of(prev)?.from ?? 0;
    } else {
      // In the middle of a line or before the next one of the same time: with what follows. At the end: with the line it closes.
      const follows = next >= 0 && (sameBlock(next) || (!p.at && prev < 0));
      const host = of(follows ? next : prev >= 0 ? prev : next);
      if (!host) return;
      // Several marks for one line share it.
      const twins = parsed.parts.map((x, k) => ({ x, k })).filter(({ x, k }) => x.type === p.type && !x.timed && x.at?.from === p.at?.from && k > prev && k < (next < 0 ? Infinity : next));
      const turn = twins.findIndex(t => t.k === i);
      // A picture that closes a line comes in its second half, so his face opens it.
      const late = p.type === 'broll' && !follows ? 1 : 0;
      j = host.from + Math.floor((host.to - host.from) * (Math.max(0, turn) + late) / (Math.max(1, twins.length) + late));
    }
    const where = wordAt(j); if (!where) return;
    const quote = p.type === 'text' ? Script.quoteOf(p.text, p.quote) : null;
    // Words between quotation marks may be his own: he decides when no source came.
    const ask = !!quote && !Script.sourced(quote) && (p.quote || !!quote.source || wordsOf(quote.words).length >= 5);
    const cue = { id: cues.length + 1, type: p.type, at: where, dur: dur ? Math.max(1, Math.min(dur, p.type === 'broll' ? 6 : 8)) : null };
    if (p.type === 'broll') Object.assign(cue, { text: p.text, asset: null });
    else Object.assign(cue, quote ? { text: quote.words, source: quote.source, quote: Script.sourced(quote), ask } : { text: p.text });
    cues.push(cue);
  });
  return cues;
}

// ---- The new timeline ----
const frame = t => Math.round(t * FPS);
function timeline(sentences, { duration, music = false, cutPauses = true } = {}) {
  const words = sentences.filter(s => s.keep).flatMap(s => s.words.filter(w => !w.cut).map(w => ({ w, sentence: s }))).sort((a, b) => a.w.s - b.w.s);
  const all = sentences.flatMap(s => s.words).sort((a, b) => a.s - b.s), end = frame(duration), segments = [];
  if (!words.length) return { segments, words: [], frames: 0, seconds: 0, cuts: 0 };
  // Room before and after a word, never reaching into a word that was left out.
  const room = new Map(); all.forEach((w, i) => room.set(w, { from: i ? all[i - 1].e : 0, to: all[i + 1] ? all[i + 1].s : duration }));
  let from = null;
  words.forEach(({ w }, i) => {
    const r = room.get(w), next = words[i + 1]?.w;
    if (from === null) from = Math.max(r.from, w.s - RULES.lead, 0);
    const pause = /[.!?…:]["”']?$/.test(w.t) ? RULES.sentencePause : RULES.pause;
    const joined = next && all[all.indexOf(w) + 1] === next, gap = next ? next.s - w.e : 0;
    if (joined && (!cutPauses || gap <= pause + 0.08)) return;
    const tail = next ? Math.max(0.03, Math.min(pause - RULES.lead, RULES.tail + (pause > 0.2 ? 0.1 : 0))) : music ? RULES.tailMusic : RULES.tailEnd;
    const to = Math.min(r.to, w.e + tail, duration);
    segments.push({ from: Math.max(segments.at(-1)?.to ?? 0, Math.floor(from * FPS + 0.01)), to: Math.min(end, Math.max(Math.ceil(to * FPS), frame(from) + 1)) });
    from = null;
  });
  // Segments that touch are one take.
  const joinedUp = [];
  for (const s of segments) { const p = joinedUp.at(-1); if (p && s.from <= p.to) p.to = Math.max(p.to, s.to); else if (s.to > s.from) joinedUp.push({ ...s }); }
  let out = 0; for (const s of joinedUp) { s.out = out; out += s.to - s.from; }
  const map = t => { const f = t * FPS; for (const s of joinedUp) if (f < s.to) return Math.max(0, (Math.max(f, s.from) - s.from + s.out) / FPS); return out / FPS; };
  return { segments: joinedUp, words: words.map(({ w, sentence }) => ({ t: w.t, key: !!w.key, s: map(w.s), e: Math.max(map(w.s) + 0.05, map(w.e)), sentence: sentence.id, from: w })), frames: out, seconds: out / FPS, cuts: joinedUp.length - 1 };
}

// Marks on the new timeline. One picture and one text at a time.
function placeCues(cues, sentences, line) {
  const placed = [];
  for (const c of cues) {
    const s = sentences.find(x => x.id === c.at.s); if (!s) continue;
    const words = line.words.filter(w => w.sentence === s.id), target = s.words[c.at.i];
    let w = line.words.find(x => x.from === target) || words.find(x => x.from.s >= (target?.s ?? 0)) || words[0];
    if (!s.keep) continue;
    if (!w) continue;
    const start = Math.max(0, w.s - 0.05);
    let dur = c.dur;
    if (!dur) dur = c.type === 'broll' ? 2.4 : Math.max(2, Math.min(4, 1 + wordsOf(c.text).length * 0.32 + (c.source ? 0.8 : 0)));
    placed.push({ cue: c, type: c.type, start, end: Math.min(line.seconds, start + dur) });
  }
  for (const type of ['broll', 'text']) {
    const list = placed.filter(p => p.type === type).sort((a, b) => a.start - b.start);
    list.forEach((p, i) => { const n = list[i + 1]; if (n && p.end > n.start) p.end = Math.max(p.start, n.start); });
  }
  return placed.filter(p => p.end - p.start >= 0.4).map(p => ({ ...p, start: Math.round(p.start * FPS) / FPS, end: Math.round(p.end * FPS) / FPS })).sort((a, b) => a.start - b.start);
}

// The question or step that closes the video is also written on screen.
function closing(line, placed) {
  const lastId = line.words.at(-1)?.sentence, ids = [...new Set(line.words.map(w => w.sentence))].slice(-3).reverse();
  if (lastId === undefined || placed.some(p => p.type === 'text' && p.end > line.seconds - 7)) return null;
  for (const id of ids) {
    const words = line.words.filter(w => w.sentence === id);
    if (/\?["”']?$/.test(words.at(-1).t)) return { type: 'text', auto: true, cue: { type: 'text', text: words.map(w => w.t).join(' ') }, start: words[0].s, end: Math.min(line.seconds, Math.max(words.at(-1).e + 0.8, words[0].s + 2.2)) };
  }
  return null;
}

// Two framings, close and closer, so that something changes every one to three
// seconds: on a cut when there is one, otherwise at the start of a word.
function shots(line, placed) {
  const covered = placed.filter(p => p.type === 'broll' && p.cue.asset), changes = new Set([0]);
  for (const p of covered) { changes.add(p.start); changes.add(p.end); }
  const zooms = []; let near = false, last = 0;
  const jumps = line.segments.slice(1).map(s => s.out / FPS), hidden = t => covered.some(p => t > p.start && t < p.end);
  const fixed = [...jumps.map(t => ({ t, cut: true })), ...covered.flatMap(p => [{ t: p.start }, { t: p.end }]), { t: line.seconds, end: true }].sort((a, b) => a.t - b.t);
  const turn = t => { zooms.push(t); near = !near; last = t; changes.add(t); };
  for (const f of fixed) {
    while (f.t - last > RULES.shotMax) {
      const from = last + 1.5, to = Math.min(last + RULES.shotMax, f.t - (f.end ? 1 : 0.5));
      if (hidden(last + 0.01)) break;
      const options = line.words.filter(w => w.s >= from && w.s <= to), after = options.filter(w => { const p = line.words[line.words.indexOf(w) - 1]; return p && /[,.;:!?…]$/.test(p.t); });
      const at = (after.at(-1) || options.at(-1))?.s ?? (to > from ? to : null);
      if (at === null || at <= last) break;
      turn(Math.round(at * FPS) / FPS);
    }
    if (f.end) break;
    if (f.cut) { if (!hidden(f.t) && f.t - last >= RULES.shotMin) turn(f.t); } else last = f.t;
  }
  const close = []; for (let i = 0; i < zooms.length; i += 2) close.push({ start: zooms[i], end: zooms[i + 1] ?? line.seconds });
  const times = [...changes, ...jumps, line.seconds].sort((a, b) => a - b);
  return { close, longest: Math.max(0, ...times.slice(1).map((t, i) => t - times[i])) };
}

module.exports = { FPS, HOP, RULES, levels, wordsFrom, read, timeline, placeCues, closing, shots, sentencesOf, pickKeyword, fold };
