'use strict';
// Everything written on the picture, as one ASS subtitle file for ffmpeg: the
// fixed title, the captions word by word and the texts the script asks for.
const W = 1080, H = 1920, FONT = 'JARVIS Captions';
const WHITE = '&H00FFFFFF', YELLOW = '&H0033CCFF', DARK = '&H00101010';
const HEIGHTS = { high: 1300, normal: 1420, low: 1520 }; // centre of the captions
const clean = s => String(s || '').replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim();
const stamp = t => { const c = Math.max(0, Math.round(t * 100)); return Math.floor(c / 360000) + ':' + String(Math.floor(c / 6000) % 60).padStart(2, '0') + ':' + String(Math.floor(c / 100) % 60).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0'); };

// Average width of a letter against the size of the font, enough to break lines.
const wide = s => [...s].reduce((n, c) => n + (/[ilíjtfr.,:;'!|]/.test(c) ? 0.36 : /[mwMW]/.test(c) ? 0.92 : /\p{Lu}/u.test(c) ? 0.72 : /\s/.test(c) ? 0.27 : 0.59), 0);
function fit(text, { size, min, width, lines }) {
  for (let s = size; ; s -= 4) {
    const out = ['']; for (const w of text.split(' ')) { const t = (out.at(-1) + ' ' + w).trim(); if (wide(t) * s <= width || !out.at(-1)) out[out.length - 1] = t; else out.push(w); }
    if ((out.length <= lines && out.every(l => wide(l) * s <= width)) || s <= min) {
      // Two even lines read better than one full line and a leftover word.
      if (out.length === 2) { const ws = text.split(' '); let best = out, gap = Infinity; for (let i = 1; i < ws.length; i++) { const a = ws.slice(0, i).join(' '), b = ws.slice(i).join(' '), g = Math.abs(wide(a) - wide(b)); if (g < gap && Math.max(wide(a), wide(b)) * s <= width) { gap = g; best = [a, b]; } } return { size: s, lines: best }; }
      return { size: s, lines: out };
    }
  }
}

// Up to three words on screen at a time; a new sentence starts a new group.
function groups(words) {
  const out = []; let g = null;
  for (const w of words) {
    const t = clean(w.t); if (!t) continue;
    const p = g && g.at(-1), size = g ? g.reduce((n, x) => n + clean(x.t).length + 1, t.length) : 0;
    if (!g || g.length >= 3 || size > 17 || /[.!?…,;:]["”']?$/.test(p.t) || w.sentence !== p.sentence || w.s - p.e > 0.7) out.push(g = []);
    g.push(w);
  }
  return out;
}
const shown = t => clean(t).replace(/[,.;:]+(["”']?)$/, '$1');

function build({ words, title, texts, seconds, captions = true, height = 'normal', keyColor = YELLOW }) {
  const lines = [], y = HEIGHTS[height] || HEIGHTS.normal;
  const add = (style, from, to, text, layer = 1) => { if (to - from > 0.02) lines.push(`Dialogue: ${layer},${stamp(from)},${stamp(to)},${style},,0,0,0,,${text}`); };
  if (clean(title)) { const f = fit(clean(title), { size: 92, min: 48, width: 920, lines: 2 }); add('Title', 0, seconds + 1, `{\\an8\\pos(${W / 2},232)\\fs${f.size}}` + f.lines.join('\\N'), 3); }
  if (captions) {
    const list = groups(words);
    list.forEach((g, i) => {
      const next = list[i + 1], end = Math.min(next ? next[0].s : seconds, g.at(-1).e + 0.45), size = Math.min(128, Math.floor(960 / Math.max(1, wide(g.map(w => shown(w.t)).join(' '))) / 2) * 2);
      // Each word appears as he says it. The words to come hold their place, unseen, so nothing jumps.
      g.forEach((w, k) => add('Caption', k ? w.s : g[0].s, g[k + 1] ? g[k + 1].s : end, `{\\an5\\pos(${W / 2},${y})\\fs${size}}` +
        g.map((x, n) => (n > k ? '{\\alpha&HFF&}' : '{\\alpha&H00&}') + `{\\c${x.key ? keyColor : WHITE}&}` + shown(x.t)).join(' ')));
    });
  }
  for (const t of texts || []) {
    const words = clean(t.text), item = /^(\d{1,2})\s*[.)ºª:–-]+\s*(.+)$/.exec(words), base = y - 100, fade = '\\fad(120,120)';
    const body = t.source ? '“' + words.replace(/^["“”]+|["“”]+$/g, '') + '”' : item ? item[2] : words;
    const f = fit(body, { size: t.source ? 60 : 84, min: 40, width: 960, lines: 3 });
    const text = (item ? `{\\fs${f.size + 60}\\c${keyColor}&}${item[1]}{\\fs${f.size}\\c${WHITE}&}\\N` : '') + f.lines.join('\\N') + (t.source ? `\\N{\\fs40\\c${keyColor}&}${clean(t.source)}` : '');
    add('Text', t.start, t.end, `{\\an2\\pos(${W / 2},${base})\\fs${f.size}${fade}}` + text, 2);
  }
  return header() + lines.join('\n') + '\n';
}
const style = (name, size, outline, shadow, extra = '') => `Style: ${name},${FONT},${size},${WHITE},${WHITE},${DARK},&H78000000,-1,0,0,0,100,100,0,0,1,${outline},${shadow},5,60,60,0,1${extra}`;
const header = () => ['[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 2', 'ScaledBorderAndShadow: yes', 'YCbCr Matrix: TV.709', '',
  '[V4+ Styles]', 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
  style('Title', 78, 6, 3), style('Caption', 100, 7, 3), style('Text', 80, 6, 3), '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text', ''].join('\n');

function cover(title) {
  const f = fit(clean(title).toUpperCase(), { size: 168, min: 84, width: 960, lines: 4 });
  return header() + `Dialogue: 1,0:00:00.00,0:00:09.00,Title,,0,0,0,,{\\an2\\pos(${W / 2},1600)\\fs${f.size}\\bord9}` + f.lines.join('\\N') + '\n';
}
function srt(words) {
  const t = s => stamp(s).replace(/^(\d):/, '0$1:').replace('.', ',') + '0';
  return groups(words).map((g, i) => `${i + 1}\n${t(g[0].s)} --> ${t(Math.max(g.at(-1).e, g[0].s + 0.2))}\n${g.map(w => clean(w.t)).join(' ')}\n`).join('\n');
}
module.exports = { build, cover, srt, groups, fit, clean, HEIGHTS, W, H, FONT };
