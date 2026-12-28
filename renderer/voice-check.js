// Did a finished text come out as it was written? The only check for every reading aloud:
// renderer/readaloud.js uses it today, and any other reader must use it too, not a copy.
//   check(script, transcript, {lang}) -> { ok, reason }
// Both texts become the same kind of list (words, numbers, dates, money, units, signs), in
// order, and the lists must be equal. "10 km" and "dez quilômetros" are equal; what cannot
// be compared is refused. It never sends, stores or logs a text, and reasons carry no words.
(function (global) {
  'use strict';
  const list = s => s.split(' ');
  const table = (...rows) => { const t = Object.create(null); for (const [value, words] of rows) for (const w of list(words)) t[w] = value; return t; };

  // ---------- Vocabulary, Portuguese and English ----------
  const UNITS = table([0, 'zero'], [1, 'um uma one'], [2, 'dois duas two'], [3, 'três three'], [4, 'quatro four'], [5, 'cinco five'],
    [6, 'seis six'], [7, 'sete seven'], [8, 'oito eight'], [9, 'nove nine']);
  const TEENS = table([10, 'dez ten'], [11, 'onze eleven'], [12, 'doze twelve'], [13, 'treze thirteen'], [14, 'catorze quatorze fourteen'], [15, 'quinze fifteen'],
    [16, 'dezesseis dezasseis sixteen'], [17, 'dezessete dezassete seventeen'], [18, 'dezoito eighteen'], [19, 'dezenove dezanove nineteen']);
  const TENS = table([20, 'vinte twenty'], [30, 'trinta thirty'], [40, 'quarenta forty'], [50, 'cinquenta fifty'], [60, 'sessenta sixty'],
    [70, 'setenta seventy'], [80, 'oitenta eighty'], [90, 'noventa ninety']);
  const HUNDREDS = table([100, 'cento'], [200, 'duzentos duzentas'], [300, 'trezentos trezentas'], [400, 'quatrocentos quatrocentas'], [500, 'quinhentos quinhentas'],
    [600, 'seiscentos seiscentas'], [700, 'setecentos setecentas'], [800, 'oitocentos oitocentas'], [900, 'novecentos novecentas']);
  const SCALES = table([1e3, 'mil thousand'], [1e6, 'milhão milhões million'], [1e9, 'bilhão bilhões bilião biliões billion'], [1e12, 'trilhão trilhões trillion']);
  const ORDINALS = table([1, 'primeiro primeira first'], [2, 'segundo segunda second'], [3, 'terceiro terceira third'], [4, 'quarto quarta fourth'], [5, 'quinto quinta fifth'],
    [6, 'sexto sexta sixth'], [7, 'sétimo sétima seventh'], [8, 'oitavo oitava eighth'], [9, 'nono nona ninth'], [10, 'décimo décima tenth'], [11, 'eleventh'],
    [12, 'twelfth'], [13, 'thirteenth'], [14, 'fourteenth'], [15, 'fifteenth'], [16, 'sixteenth'], [17, 'seventeenth'], [18, 'eighteenth'], [19, 'nineteenth'],
    [20, 'twentieth'], [30, 'thirtieth']);
  const MONTHS = table([1, 'janeiro january'], [2, 'fevereiro february'], [3, 'março march'], [4, 'abril april'], [5, 'maio may'], [6, 'junho june'],
    [7, 'julho july'], [8, 'agosto august'], [9, 'setembro september'], [10, 'outubro october'], [11, 'novembro november'], [12, 'dezembro december']);
  const SHORT_MONTHS = { pt: table([1, 'jan'], [2, 'fev'], [3, 'mar'], [4, 'abr'], [5, 'mai'], [6, 'jun'], [7, 'jul'], [8, 'ago'], [9, 'set'], [10, 'out'], [11, 'nov'], [12, 'dez']),
    en: table([1, 'jan'], [2, 'feb'], [3, 'mar'], [4, 'apr'], [6, 'jun'], [7, 'jul'], [8, 'aug'], [9, 'sep sept'], [10, 'oct'], [11, 'nov'], [12, 'dec']) };
  const CURRENCIES = table(['eur', '€ eur euro euros'], ['usd', '$ us$ usd dólar dólares dollar dollars'], ['brl', 'r$ brl real reais'], ['gbp', '£ gbp libra libras pound pounds']);
  const CENTS = table(['cêntimo', 'cêntimo cêntimos'], ['centavo', 'centavo centavos'], ['cent', 'cent cents'], ['penny', 'penny pence']);
  // The small coin says which money it is. Alone it must be the one of that currency; after
  // "um euro e…" the currency was already said.
  const COIN = { eur: ['cêntimo'], usd: ['cent'], brl: ['centavo'], gbp: ['penny'] };
  const COIN_AFTER = { eur: ['cêntimo', 'centavo', 'cent'], usd: ['cent', 'centavo'], brl: ['centavo'], gbp: ['penny'] };
  // Units count only after a number, or after "per".
  const MEASURES = table(['h', 'h hora horas hour hours hr hrs'], ['min', 'min mins minuto minutos minute minutes'], ['s', 's seg sec secs segundo segundos second seconds'],
    ['ms', 'ms milissegundo milissegundos millisecond milliseconds'], ['km', 'km kms quilômetro quilômetros quilómetro quilómetros kilometre kilometres kilometer kilometers'],
    ['metre', 'metro metros metre metres meter meters'], ['cm', 'cm centímetro centímetros centimetre centimetres centimeter centimeters'],
    ['mm', 'mm milímetro milímetros millimetre millimetres millimeter millimeters'], ['kg', 'kg quilo quilos quilograma quilogramas kilo kilos kilogram kilograms'],
    ['g', 'g grama gramas gram grams'], ['mg', 'mg miligrama miligramas milligram milligrams'], ['l', 'l litro litros litre litres liter liters'],
    ['ml', 'ml mililitro mililitros millilitre millilitres milliliter milliliters'], ['kcal', 'kcal quilocaloria quilocalorias kilocalorie kilocalories'],
    ['beat', 'batimento batimentos batida batidas beat beats'], ['degree', '° grau graus degree degrees'], ['gb', 'gb gigabyte gigabytes'], ['mb', 'mb megabyte megabytes'],
    ['w', 'w watt watts'], ['kwh', 'kwh'], ['day', 'dia dias day days']);
  // Two words of different languages are not the same reading, even with the same meaning.
  const ENGLISH = new Set(list('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety '
    + 'hundred thousand million billion trillion percent dollar dollars pound pounds cent cents pence hour hours hr hrs minute minutes sec secs second seconds millisecond milliseconds kilometre kilometres kilometer kilometers '
    + 'metre metres meter meters centimetre centimetres centimeter centimeters millimetre millimetres millimeter millimeters kilo kilos kilogram kilograms gram grams milligram milligrams litre litres liter liters '
    + 'millilitre millilitres milliliter milliliters kilocalorie kilocalories beat beats degree degrees day days january february march april may june july august september october november december'));
  const NEUTRAL = new Set(list('zero h min mins s ms km kms cm mm kg g mg l ml kcal ° gb mb w kwh watt watts gigabyte gigabytes megabyte megabytes euro euros a $ us$ r$ € £ eur usd brl gbp'));
  const tongue = w => NEUTRAL.has(w) ? undefined : ENGLISH.has(w) ? 'en' : 'pt';
  const CAPITALS = new Set(['us', 'it', 'who']); // other words in small letters
  const CLOCK = new Set(list('às as à das até at from by until till since desde before after antes'));
  const DATED = new Set(list('dia em até desde no on by since until segunda terça quarta quinta sexta sábado domingo monday tuesday wednesday thursday friday saturday sunday feira'));
  const PER = new Set(['/', 'por', 'per', 'a', 'an']);
  const AND = new Set(['e', 'and']);
  const NEGATIONS = new Set(['não', 'nao', 'no', 'not', 'never', 'nunca', 'nem']);
  // What a sign or a short form may sound like. A sign that is not here must come back as the same sign.
  const SPOKEN = Object.assign(Object.create(null), {
    '&': ['e', 'and'], '+': ['mais', 'plus'], '=': ['igual a', 'é igual a', 'equals', 'is equal to'], '>': ['maior que', 'maior do que', 'mais de', 'acima de', 'greater than', 'more than', 'over'],
    '<': ['menor que', 'menor do que', 'menos de', 'abaixo de', 'less than', 'under', 'below'], '≥': ['maior ou igual a', 'pelo menos', 'greater than or equal to', 'at least'],
    '≤': ['menor ou igual a', 'no máximo', 'less than or equal to', 'at most'], '~': ['cerca de', 'aproximadamente', 'about', 'approximately', 'around'], '×': ['vezes', 'times', 'por', 'by'],
    '@': ['arroba', 'at'], '#': ['número', 'number'], '♯': ['sharp', 'sustenido'], '²': ['quadrado', 'quadrados', 'squared'], '/': ['barra', 'slash'], '.': ['ponto', 'dot', 'point'], 'range': ['a', 'às', 'até', 'to', 'through'],
    'sr': ['senhor'], 'sra': ['senhora'], 'dr': ['doutor', 'doctor'], 'dra': ['doutora'], 'mr': ['mister'], 'mrs': ['missus'], 'etc': ['et cetera', 'etcétera', 'etcetera'], 'vs': ['versus'], 'prof': ['professor'], 'máx': ['máximo'], 'mín': ['mínimo'], 'max': ['maximum'], 'x': ['vezes', 'times'],
    'nº': ['número', 'number'], 'ok': ['okay'], 'v#': ['v', 'versão', 'version']
  });
  const PT_HINTS = new Set(list('de da dos das não que é uma os para com em na às ao pelo pela está foi são você senhor hoje seu sua mais e'));
  const EN_HINTS = new Set(list('the of and is are to in you your for with at was has today sir it this that not on'));
  // "10-12" is read as "10 a 12" only where the text shows a range: a unit, a month or one of
  // these words beside it, going up, and nothing in the text that speaks of a calculation.
  const COUNTED = new Set(list('semana semanas mês meses ano anos pessoa pessoas página páginas repetição repetições reps week weeks month months year years people page pages'));
  const RANGED = new Set(list('página páginas capítulo capítulos linha linhas semana semanas page pages chapter chapters line lines week weeks'));
  const ARITHMETIC = new Set(list('conta contas cálculo cálculos calcule calcular calcula calculando resultado resultados soma somas somar some subtração subtrai subtrair subtraia subtraindo diferença saldo balanço equação expressão fórmula operação '
    + 'menos vezes dividido multiplicado igual equivale result results sum sums calculate calculates calculated calculation compute computes computed subtract subtracts subtraction difference balance equation expression formula operation minus plus equals equal multiplied divided math matemática quanto qual valor what much value'));
  // Words that say the part of the day of an hour.
  const PERIOD = new Set(list('manhã tarde noite madrugada morning afternoon evening night tonight'));
  const MEANS = /[©®™↔↕↖↗↘↙↩↪➡⬅⬆⬇✔✖✅❌❎☑⚠⛔🚫🔴🟢🟡🟠🔵👍👎📈📉🔺🔻➕➖❗❓⭕]/u;
  const SILENT = /^[.,;:!()[\]{}"“”„«»‘’'•·…*_`|–—-]$/; // written, not said

  function languageOf(text, fallback) {
    let pt = 0, en = 0;
    for (const w of String(text || '').replace(/https?:\/\/\S+/g, ' ').toLowerCase().match(/\p{L}+/gu) || []) { if (PT_HINTS.has(w)) pt++; if (EN_HINTS.has(w)) en++; }
    if (pt === en && /[ãõç]/i.test(text)) pt++;
    if (pt !== en) return pt > en ? 'pt' : 'en';
    return /^pt/i.test(fallback || '') ? 'pt' : /^en/i.test(fallback || '') ? 'en' : '';
  }

  // ---------- 1. Pieces ----------
  const PIECE = new RegExp([
    '(?<iso>\\d{4}-\\d{2}-\\d{2})(?![\\d-])', '(?<slash>\\d{1,2}/\\d{1,2}(?:/(?:\\d{4}|\\d{2}))?)(?![\\d/])',
    '(?<time>\\d{1,2}(?::\\d{2}){1,2})(?![\\d:])', '(?<hour>\\d{1,2}h\\d{2})(?![\\d\\p{L}])',
    '(?<exp>\\d+(?:[.,]\\d+)?e[+-]?\\d+)(?!\\p{L})', '(?<ord>\\d+(?:[ºª]|(?:st|nd|rd|th)(?!\\p{L})))', '(?<num>\\d+(?:[.,]\\d+)*)', '(?<cur>us\\$|r\\$|[€$£])', '(?<abbr>n[º°])',
    "(?<word>[\\p{L}\\p{M}]+(?:'[\\p{L}\\p{M}]+)*)", '(?<space>\\s+)', '(?<sign>.)'].join('|'), 'gisu');
  function pieces(text) {
    const s = String(text || '').normalize('NFC')
      .replace(/[\u200b-\u200d\u2060\ufeff\ufe0e\ufe0f]/g, '').replace(/’/g, "'").replace(/−/g, '-').replace(/[₀-₉]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x2080 + 48))
      .replace(/(\d(?:\p{L}+|%)?)[–—](?=\d|[€$£]|r\$|us\$)/giu, '$1-').replace(/(?<![\d\p{L}])([.,])(?=\d)/gu, '0$1').replace(/\be-mail/gi, 'email')
      .replace(/(\p{L})#/gu, '$1♯')
      // Letters said or written one by one: "H R V" and "H.R.V." are "HRV".
      .replace(/(?<![\p{L}\d])\p{Lu}(?:(?:\.\s?|[ -])\p{Lu})+(?![\p{L}\d])\.?/gu, m => m.replace(/[.\s-]/g, ''))
      .replace(/(?<=[\d\s])([ap])\.\s?m\.?(?!\p{L})/giu, '$1m')
      .replace(/(?<!\d)(\p{L})[-\u2010\u2011](?=\p{L})/gu, '$1 ').replace(/(?<!\d\p{L}*)(\p{L}{2}|(?<!\p{L})\p{Lu})[-\u2010\u2011](?=\d)/gu, '$1 '); // "segunda-feira", "twenty-seven"
    const out = []; let gap = true;
    for (const m of s.matchAll(PIECE)) {
      const type = Object.keys(m.groups).find(k => m.groups[k] !== undefined), v = m[0].toLowerCase(), written = m[0];
      if (type === 'space') { gap = true; continue; }
      out.push({ type, v, gap, written, next: s[m.index + m[0].length] || '' }); gap = false;
    }
    return out;
  }

  // ---------- 2. Numbers ----------
  const whole = s => s.replace(/^0+(?=\d)/, '');
  const decimal = (a, b, keep) => { const f = keep ? b : b.replace(/0+$/, ''); return whole(a) + (f ? '.' + f : ''); };
  // "1.200" is 1200 in Portuguese and 1.2 in English. Without a language it stays as written.
  function written(v, lang, keep) {
    const seps = v.match(/[.,]/g) || [], parts = v.split(/[.,]/), groups = p => p.length > 1 && /^[1-9]\d{0,2}$/.test(p[0]) && p.slice(1).every(x => x.length === 3);
    if (!seps.length) return v.length > 1 && v[0] === '0' ? { digits: v } : { n: v };
    if (seps.length === 1) {
      if (!keep && groups(parts)) {
        if (!lang) return { raw: v };
        if ((seps[0] === '.') === (lang === 'pt')) return { n: parts.join('') };
      }
      return { n: decimal(parts[0], parts[1], keep) };
    }
    if (seps.every(x => x === seps[0])) return groups(parts) ? { n: parts.join('') } : seps[0] === '.' ? { version: parts.map(whole).join('.') } : { raw: v };
    const last = seps.pop();
    if (!seps.includes(last) && seps.every(x => x === seps[0]) && groups(parts.slice(0, -1))) return { n: decimal(parts.slice(0, -1).join(''), parts.at(-1), keep) };
    return { raw: v };
  }
  const isWord = t => !!t && t.type === 'word';
  const isInt = t => !!t && t.type === 'num' && /^(0|[1-9]\d*)$/.test(t.v);
  function below100(ts, i) {
    const w = isWord(ts[i]) ? ts[i].v : '';
    if (w in TENS) {
      const link = isWord(ts[i + 1]) && AND.has(ts[i + 1].v) ? 1 : 0, u = ts[i + 1 + link];
      // "vinte e sete", "twenty seven": Portuguese needs the "e", English does not take it.
      const pt = w.endsWith('nta') || w === 'vinte';
      if (isWord(u) && UNITS[u.v] > 0 && !!link === pt) return { v: TENS[w] + UNITS[u.v], i: i + 2 + link };
      return { v: TENS[w], i: i + 1 };
    }
    if (w in TEENS) return { v: TEENS[w], i: i + 1 };
    if (w in UNITS) return { v: UNITS[w], i: i + 1 };
    return null;
  }
  function below1000(ts, i) {
    const w = isWord(ts[i]) ? ts[i].v : '';
    if (w === 'cem') return { v: 100, i: i + 1 };
    let h = null;
    if (w in HUNDREDS) h = { v: HUNDREDS[w], i: i + 1 };
    else {
      const first = w === 'a' ? { v: 1, i: i + 1 } : below100(ts, i);
      if (!first || !isWord(ts[first.i]) || ts[first.i].v !== 'hundred') return w === 'a' ? null : first;
      h = { v: first.v * 100, i: first.i + 1 };
    }
    const link = isWord(ts[h.i]) && AND.has(ts[h.i].v) ? 1 : 0, rest = below100(ts, h.i + link);
    return rest && rest.v > 0 && !(isWord(ts[rest.i]) && ts[rest.i].v === 'hundred') ? { v: h.v + rest.v, i: rest.i } : h;
  }
  const scaleAt = (ts, i) => isWord(ts[i]) && ts[i].v in SCALES ? SCALES[ts[i].v] : 0;
  // Numbers in words, and digits followed by a scale: "duzentos e dez mil", "5 milhões".
  function cardinal(ts, i, lang) {
    let total = 0, last = Infinity, at = i;
    for (;;) {
      let j = at;
      if (last !== Infinity) {
        if (lang === 'en' && ts[j]?.v === ',') j++; // "one thousand, two hundred"
        if (isWord(ts[j]) && AND.has(ts[j].v)) j++;
      }
      let part = null;
      if (isInt(ts[j]) && (scaleAt(ts, j + 1) || last !== Infinity)) part = { v: Number(ts[j].v), i: j + 1 };
      else if (isWord(ts[j]) && ts[j].v === 'a' && scaleAt(ts, j + 1)) part = { v: 1, i: j + 1 };
      else if (isWord(ts[j]) && ts[j].v === 'mil') part = { v: 1, i: j };
      else part = below1000(ts, j);
      if (!part) break;
      const scale = scaleAt(ts, part.i);
      if (scale) { if (scale >= last || part.v * scale >= last && last !== Infinity) break; total += part.v * scale; last = scale; at = part.i + 1; continue; }
      if (last === Infinity) return { v: part.v, i: part.i, plain: true };
      if (part.v > 0 && part.v < Math.min(last, 1000)) { total += part.v; at = part.i; }
      break;
    }
    return last === Infinity || total > 1e15 ? null : { v: total, i: at };
  }
  // After "ponto" or "vírgula": "zero cinco" is 05 and "catorze" is 14.
  function fraction(ts, i) {
    let s = '', at = i;
    for (;;) {
      const digits = ts[at]?.type === 'num' && /^\d+$/.test(ts[at].v), p = digits ? { v: ts[at].v, i: at + 1 } : below1000(ts, at);
      if (!p || (s && !/^\d$/.test(String(p.v)) && !/^0+$/.test(s))) break;
      s += p.v; at = p.i;
      if (!/^\d$/.test(String(p.v))) break;
    }
    return s ? { s, i: at } : null;
  }
  function number(ts, i, lang, keep) {
    const t = ts[i];
    const start = isInt(t) && !scaleAt(ts, i + 1) ? { v: t.v, i: i + 1, plain: true } : cardinal(ts, i, lang);
    if (!start) return null;
    const parts = [String(start.v)]; let at = start.i;
    while (isWord(ts[at]) && /^(ponto|vírgula|point|dot)$/.test(ts[at].v)) { const f = fraction(ts, at + 1); if (!f) break; parts.push(f.s); at = f.i; }
    if (parts.length > 2) return { version: parts.map(whole).join('.'), i: at };
    const n = parts.length === 2 ? decimal(parts[0], parts[1], keep) : parts[0], scale = start.plain && parts.length === 2 ? scaleAt(ts, at) : 0;
    return scale ? { n: times(n, scale), i: at + 1 } : { n, i: at };
  }
  // "$1.2M", "R$ 5 mi": only money, where the letter cannot be anything else.
  const shortScale = (ts, i, before) => before?.k.startsWith('cur:') && isWord(ts[i]) ? { k: 1e3, m: 1e6, mi: 1e6, bn: 1e9, b: 1e9, bi: 1e9 }[ts[i].v] || 0 : 0;
  // Moves the decimal point; it never rounds.
  const times = (n, scale) => {
    const [a, b = ''] = n.split('.'), zeros = String(scale).length - 1;
    return decimal(a + b.slice(0, zeros).padEnd(zeros, '0'), b.slice(zeros));
  };

  // ---------- 3. The list to compare ----------
  // Each item has a key and, where a form can be said in other ways, those ways in "also".
  const item = (k, more) => ({ k, also: [], ...more });
  const isNum = x => !!x && x.k.startsWith('n:'), num = x => Number(x.k.slice(2));
  const isWordItem = (x, set) => !!x && x.k.startsWith('w:') && (typeof set === 'string' ? x.k === 'w:' + set : set.has(x.k.slice(2)));
  const say = phrase => phrase.split(' ').map(w => 'w:' + w);

  function numbered(value, lang, spoken) {
    const x = item('n:' + value, { spoken }), half = /^(\d+)\.5$/.exec(value);
    if (half) for (const w of ['and a half', 'e meio', 'e meia']) x.also.push({ seq: ['n:' + half[1], ...say(w)] });
    if (!/^\d+$/.test(value)) return x;
    if (value.length === 4 && value >= '1100' && value <= '2099' && value.slice(2) >= '10') x.also.push({ seq: ['n:' + value.slice(0, 2), 'n:' + value.slice(2)], spoken: true });
    if (value.length >= 4) x.also.push({ seq: [...value].map(d => 'n:' + d), spoken: true });
    return x;
  }
  // "5:30" is an hour only where the text says so: after "às", before "pm", or with an "h".
  function timed([h, m, s], { clock, bare, zero, lang }) {
    const x = item('t:' + [h, m, s].filter(v => v !== undefined).join(':')), add = (...seq) => x.also.push({ seq });
    const H = 'n:' + h, M = 'n:' + m, w = v => 'w:' + v, u = v => 'u:' + v;
    if (s !== undefined) {
      if (s) add(H, u('h'), M, u('min'), 'n:' + s, u('s'));
      if (m > 9 && s > 9) add(H, M, 'n:' + s);
      return x;
    }
    const late = h >= 13 ? 'n:' + (h - 12) : '', part = (h >= 19 ? ['da noite', 'in the evening', 'at night'] : h === 18 ? ['da tarde', 'da noite', 'in the evening'] : h >= 12 ? ['da tarde', 'in the afternoon'] : h >= 6 ? ['da manhã', 'in the morning'] : ['da madrugada', 'da manhã', 'in the morning']).map(say);
    const twelve = 'n:' + (h % 12 || 12), minutes = m > 9 ? [[M]] : [['n:0', M], [w('oh'), M]];
    // The part of the day is added only where the figures already say it: 14:00, 08:00. "8:00"
    // may be the evening. "daytime" marks those ways, so that they go when the text says its own.
    const known = h >= 13 || zero, noon = h === 12 && (zero || lang === 'pt');
    const day = (...seq) => { if (known || noon) x.also.push({ seq, daytime: true }); };
    const day0 = (...seq) => x.also.push({ seq, daytime: true });
    x.hour = h;
    if (!clock) { if (m > 9) { add(H, M); add(H, w('e'), M); } else add(H, 'n:0', M); }
    else if (!m) {
      if (bare) add(H);
      add(H, u('h')); add(H, w('em'), w('ponto')); add(H, w("o'clock"));
      if (h === 0) { day0(w('meia'), w('noite')); day0(w('midnight')); } if (h === 12) { day(w('meio'), w('dia')); day(w('noon')); day(w('midday')); }
      if (h > 9) add('n:' + h * 100);
      if (late) day(late, w('pm'));
      if (h) for (const p of part) { day(twelve, ...p); day(twelve, u('h'), ...p); }
      if (h && h < 13) x.also.push({ seq: [H], before: ['w:am', 'w:pm'] });
    } else {
    add(H, u('h'), M, u('min')); add(H, u('h'), M); add(H, u('h'), w('e'), M); add(H, w('e'), M);
    if (m > 9) add(H, M); else { add(H, 'n:0', M); add(H, w('oh'), M); }
    if (m === 30) { add(H, w('e'), w('meia')); add(H, u('h'), w('e'), w('meia')); if (h && h < 13) add(w('half'), w('past'), H); }
    if (late) for (const q of minutes) day(late, ...q, w('pm'));
    if (h) for (const p of part) { for (const q of minutes) day(twelve, ...q, ...p); day(twelve, w('e'), M, ...p); if (m === 30) day(twelve, w('e'), w('meia'), ...p); }
    }
    // Minutes and seconds only where that is what it is: a pace.
    x.also.push({ seq: ['n:' + h, u('min'), M, u('s')], before: ['per'] }); x.also.push({ seq: ['n:' + h, u('min'), M], before: ['per'] });
    return x;
  }

  // Is the dash at "at" (a sign between two figures) that of a range? In doubt, no.
  const plainNumber = t => t?.type === 'num' && /^\d+(?:[.,]\d+)?$/.test(t.v) ? Number(t.v.replace(',', '.')) : NaN;
  function isRange(ts, at) {
    if (ts.some((t, i) => t.gap && /^[-–]$/.test(t.v) && ts[i + 1]?.type === 'num')) return false; // a negative number
    if (ts.some(t => t.type === 'word' ? ARITHMETIC.has(t.v) : t.type === 'sign' && /[=+×÷*^±≈≠<>≤≥]/.test(t.v))) return false;
    const unit = i => isWord(ts[i]) && ts[i].v in MEASURES || /^[%°]$/.test(ts[i]?.v || '');
    let a = at - 1, b = at + 1, sure = false;
    if (/^(time|hour)$/.test(ts[a]?.type || '') && /^(time|hour)$/.test(ts[b]?.type || '')) {
      const [x, y] = [ts[a], ts[b]].map(t => t.v.split(/[:h]/).reduce((n, v) => n * 60 + Number(v), 0));
      return ts[a].v.split(/[:h]/).length === ts[b].v.split(/[:h]/).length && x < y;
    }
    const left = unit(a) ? ts[a--].v : '', money = ts[b]?.type === 'cur' ? ts[b++].v : '';
    if (!(plainNumber(ts[a]) < plainNumber(ts[b]))) return false;
    if (money) return !left && ts[a - 1]?.type === 'cur' && CURRENCIES[ts[a - 1].v] === CURRENCIES[money] && !/^[-–]$/.test(ts[a - 2]?.v || '') && ts[b + 1]?.v !== '-';
    const before = ts[a - 1], after = ts[b + 1], right = unit(b + 1) ? after.v : '';
    if (/^(x|-|–)$/.test(before?.v || '') || /^(x|-|–)$/.test(right ? ts[b + 2]?.v : after?.v || '')) return false; // "10-12-15", "3x5-7"
    if (left) sure = right && (left === right || MEASURES[left] !== undefined && MEASURES[left] === MEASURES[right]);
    else sure = !!right || isWord(after) && COUNTED.has(after.v) || isWord(before) && (RANGED.has(before.v) || before.v in MONTHS && /^\p{Lu}/u.test(before.written))
      || after?.v === 'de' && isWord(ts[b + 2]) && ts[b + 2].v in MONTHS || isWord(after) && after.v in MONTHS && /^\p{Lu}/u.test(after.written);
    return sure;
  }
  // "14:00 pm", "8 h da noite": the text says the part of the day, so none is added to it. A
  // part said elsewhere ("hoje à noite") also counts for an hour that could be of either half.
  function dayparts(a) {
    const says = x => !!x && x.k.startsWith('w:') && (/^w:[ap]m$/.test(x.k) || PERIOD.has(x.k.slice(2)));
    a.forEach((x, i) => {
      if (x.hour === undefined) return;
      const own = says(a[i + 1]) || /^w:(da|à|na|de|pela|at|this|in|of)$/.test(a[i + 1]?.k || '') && (says(a[i + 2]) || a[i + 2]?.k === 'w:the' && says(a[i + 3]));
      if (own || x.hour < 13 && a.some(says)) x.also = x.also.filter(w => !w.daytime);
    });
    return a;
  }

  function items(text, lang) {
    const ts = pieces(text), out = [];
    let broken = true; // punctuation since the last item
    const push = x => { x.adj = !broken; broken = false; out.push(x); };
    // First pass: numbers, words, signs.
    for (let i = 0; i < ts.length;) {
      const t = ts[i], before = out.at(-1), keep = isWordItem(before, 'v') || isWordItem(before, 'versão') || isWordItem(before, 'version') || before?.k === 's:v#';
      const day = isNum(before) && num(before) >= 1 && num(before) <= 31 && !before.spoken;
      if (t.type === 'word' && t.v === 'dez' && lang !== 'en' && (day || isWordItem(before, 'de') && isNum(out.at(-2)) && !out.at(-2).spoken && num(out.at(-2)) <= 31)) { push(item('w:dez')); i++; continue; }
      if (t.type === 'word' && t.v in TENS && isWord(ts[i + 1]) && ORDINALS[ts[i + 1].v] < 10 && !/nta$|^vinte$/.test(t.v)) { push(item('o:' + (TENS[t.v] + ORDINALS[ts[i + 1].v]))); i += 2; continue; }
      if (t.type === 'word' && /^(menos|minus|negative)$/.test(t.v) && (ts[i + 1]?.type === 'num' || number(ts, i + 1, lang))) { push(item('neg')); i++; continue; }
      const percent = t.v === 'cento' && isWordItem(before, 'por'); // not a hundred
      if (t.type === 'num' && /^\d\d?$/.test(t.v) && Number(t.v) < 25 && ts[i + 1]?.v === 'h' && !ts[i + 1].gap && (/^0\d$/.test(t.v) || before?.k.startsWith('w:') && CLOCK.has(before.k.slice(2)))) { push(timed([Number(t.v), 0], { clock: true, lang, zero: /^0/.test(t.v), bare: before?.k.startsWith('w:') && CLOCK.has(before.k.slice(2)) })); i += 2; continue; }
      const n = !percent && (t.type === 'word' || t.type === 'num') && number(ts, i, lang, keep);
      if (n) { if (!n.version && shortScale(ts, n.i, before)) { n.n = times(n.n, shortScale(ts, n.i, before)); n.i++; }
        const said = t.type === 'word', x = n.version ? item('v:' + n.version) : numbered(n.n, lang, said); if (said) { x.tongue = tongue(t.v === 'a' ? 'one' : t.v); if (/^(um|uma|dois|duas)$/.test(t.v) && n.i === i + 1) x.word = t.v; } push(x); i = n.i; continue; }
      i++;
      if (t.type === 'exp') push(item('raw:' + t.v));
      else if (t.type === 'num') {
        const r = written(t.v, lang, keep), scale = r.n && (scaleAt(ts, i) || shortScale(ts, i, before));
        if (scale) { push(numbered(times(r.n, scale), lang)); i++; }
        else if (r.n) push(numbered(r.n, lang));
        else if (r.version) push(item('v:' + r.version));
        else if (r.digits) push(item('z:' + r.digits, { also: [{ seq: [...r.digits].map(d => 'n:' + d) }, ...(r.digits.length === 2 ? [{ seq: ['n:' + whole(r.digits)] }] : [])] }));
        else push(item('raw:' + r.raw));
      } else if (t.type === 'word') {
        const short = /^(.+)n't$/.exec(t.v), end = /^(.+)'(re|ll|ve|m)$/.exec(t.v);
        if (t.v === 'cannot') { push(item('w:can')); push(item('w:not')); }
        else if (short) { push(item('w:' + ({ ca: 'can', wo: 'will', sha: 'shall' }[short[1]] || short[1]))); push(item('w:not')); }
        else if (end) { push(item('w:' + end[1])); push(item('w:' + { re: 'are', ll: 'will', ve: 'have', m: 'am' }[end[2]])); }
        else if (t.v === 'v' && ts[i]?.type === 'num' && !ts[i].gap) push(item('s:v#', { also: SPOKEN['v#'].map(p => ({ seq: say(p) })) }));
        else if (t.v in ORDINALS) push(item('o:' + ORDINALS[t.v], { word: t.v }));
        else push(item('w:' + t.v, { capital: /^\p{Lu}/u.test(t.written), caps: CAPITALS.has(t.v) ? /^\p{Lu}+$/u.test(t.written) : undefined, also: (t.v !== 'x' || isNum(before) ? SPOKEN[t.v] || [] : []).map(p => ({ seq: say(p) })) }));
      } else if (t.type === 'abbr') push(item('w:nº', { also: SPOKEN['nº'].map(p => ({ seq: say(p) })) }));
      else if (t.type === 'ord') push(item('o:' + parseInt(t.v, 10)));
      else if (t.type === 'cur') push(item('cur:' + CURRENCIES[t.v]));
      else if (t.type === 'time' || t.type === 'hour') {
        const p = t.v.split(/[:h]/).map(Number);
        const pace = ts[i]?.v === '/' || ts[i]?.v === 'por' || ts[i]?.v === 'per', at = before?.k.startsWith('w:') && CLOCK.has(before.k.slice(2));
        push(p[0] < 25 && p[1] < 60 && !(p[2] > 59) ? timed(p, { lang, zero: /^0/.test(t.v), clock: t.type === 'hour' || !pace && (at || /^0\d/.test(t.v) || /^[ap]m$/.test(ts[i]?.v || '')) }) : item('raw:' + t.v));
      } else if (t.type === 'iso' || t.type === 'slash') {
        let [d, m, y] = t.type === 'iso' ? t.v.split('-').reverse().map(Number) : t.v.split('/').map(Number), clear = true;
        if (t.type === 'slash') { if (lang !== 'pt' && d <= 12 && m <= 12) clear = d === m; else if (lang !== 'pt' && m > 12) [d, m] = [m, d]; }
        // "2/3", "8/10" and "24/7" are not days. Without a year, only what can hardly be anything else.
        if (t.type === 'slash' && y === undefined && !(before?.k === 'w:dia' || (d > 12 && !(d === 24 && m === 7) && (m !== 10 || before && DATED.has(before.k.slice(2)))))) {
          const [a, b] = t.v.split('/').map(v => 'n:' + whole(v)); clear = false;
          push(item('raw:' + t.v, { also: [[a, 'w:de', b], [a, 'w:em', b], [a, 'w:out', 'w:of', b], [a, 'w:barra', b], [a, 'w:slash', b], [a, 'w:por', b]].map(seq => ({ seq })) }));
        } else if (!clear || d < 1 || d > 31 || m < 1 || m > 12) push(item('raw:' + t.v));
        else { push(item('d:' + d + '-' + m, { also: lang === 'en' ? [] : [{ seq: ['n:' + d, 'w:do', 'n:' + m] }] })); if (y !== undefined) push(numbered(String(y), lang)); }
      } else if (t.type === 'sign') {
        const next = ts[i], last = ts[i - 2], tight = next && !next.gap, digit = next?.type === 'num' || next?.type === 'cur' || next?.type === 'time';
        const sign = (k, how) => push(item('s:' + k, { also: (SPOKEN[how || k] || []).map(p => ({ seq: say(p) })) }));
        if (t.v === '-' && digit && tight && !t.gap && (/^(num|time|hour|word)$/.test(last?.type || '') || last?.v === '%')) {
          // A sum and a range are written alike: unless it is surely a range, only the same sign is equal.
          if (isRange(ts, i - 1)) sign('-', 'range'); else push(item('s:-'));
        } else if (/^[-–]$/.test(t.v) && digit && !tight) push(item('s:-')); // "é - 5": a minus or a dash? Not known, so not dropped
        else if (/^[-–]$/.test(t.v) && digit) push(item('neg'));
        else if (t.v === '/' && /^(e|and)$/.test(last?.v || '') && /^(ou|or)$/.test(next?.v || '')) push(item('s:/', { also: [{ seq: [] }] }));
        else if (t.v === '.' && tight && !t.gap && next.type !== 'sign') sign('.');
        else if (SILENT.test(t.v)) {
          const x = out.at(-1);
          // "Não, confirmo" and "Não confirmo" are opposites.
          if (/[.,;:!—–()[\]"“”«»-]/.test(t.v) && i < ts.length && x?.k.startsWith('w:') && NEGATIONS.has(x.k.slice(2))) out.push(item('pause'));
          broken = true;
        } else if (t.v === '?') { if (out.at(-1)?.k !== 's:?') sign('?'); broken = true; }
        else if (/\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}/u.test(t.v) && !MEANS.test(t.v)) broken = true; // an emoji is not read, unless it says something
        else if (t.v === '*' || t.v === '⁓') broken = true;
        else sign(t.v);
      }
    }
    return dayparts(units(dates(money(out), lang)));
  }

  // Second pass: what several items mean together.
  const isCur = x => !!x && (x.k.startsWith('cur:') || (x.k.startsWith('w:') && x.k.slice(2) in CURRENCIES));
  const curOf = x => x.k.startsWith('cur:') ? x.k.slice(4) : CURRENCIES[x.k.slice(2)];
  function priced(value, cur, from) {
    const x = item('m:' + value + ':' + cur, { adj: from.adj, spoken: from.spoken, tongue: from.tongue }), [a, b = ''] = value.split('.');
    const cents = b.length === 1 ? Number(b) * 10 : b.length === 2 ? Number(b) : 0;
    if (cents && a !== '0') for (const link of [[], ['w:e'], ['w:and']]) { for (const coin of COIN_AFTER[cur]) x.also.push({ seq: ['m:' + a + ':' + cur, ...link, 'c:' + cents + ':' + coin] }); if (link.length) x.also.push({ seq: ['m:' + a + ':' + cur, ...link, 'n:' + cents] }); }
    if (cents && a === '0') { for (const coin of COIN[cur]) x.also.push({ seq: ['c:' + cents + ':' + coin] }); for (const coin of COIN_AFTER[cur]) x.also.push({ seq: ['c:' + cents + ':' + coin, 'w:de', 'one:' + cur] }); }
    return x;
  }
  function money(a) {
    const out = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x.k.startsWith('cur:') && isNum(a[i + 1])) { out.push(priced(a[i + 1].k.slice(2), x.k.slice(4), { adj: x.adj, spoken: a[i + 1].spoken })); i++; if (isCur(a[i + 1]) && curOf(a[i + 1]) === x.k.slice(4)) i++; continue; }
      if (isNum(x)) {
        let j = i + 1;
        if (num(x) >= 1e6 && isWordItem(a[j], 'de')) j++;
        if (isWordItem(a[j], 'us') && isCur(a[j + 1]) && curOf(a[j + 1]) === 'usd') j++;
        if (isCur(a[j]) && a[j].adj) { out.push(priced(x.k.slice(2), curOf(a[j]), { ...x, tongue: a[j].k.startsWith('w:') ? tongue(a[j].k.slice(2)) : x.tongue })); i = j; if (isWordItem(a[i + 1], 'americanos')) i++; continue; }
        if (isWordItem(a[i + 1], new Set(Object.keys(CENTS)))) { out.push(item('c:' + x.k.slice(2) + ':' + CENTS[a[i + 1].k.slice(2)], { adj: x.adj })); i++; continue; }
      }
      if (isWordItem(x, 'de') && out.at(-1)?.k.startsWith('c:') && isCur(a[i + 1])) { out.push(x, item('one:' + curOf(a[i + 1]), { adj: true })); i++; continue; }
      if (isWordItem(x, 'por') && isWordItem(a[i + 1], 'cento')) { out.push(item('s:%', { adj: x.adj })); i++; continue; }
      if (isWordItem(x, 'per') && isWordItem(a[i + 1], 'cent')) { out.push(item('s:%', { adj: x.adj })); i++; continue; }
      if (isWordItem(x, 'percent') || isWordItem(x, 'porcento')) { out.push(item('s:%', { adj: x.adj, tongue: x.k === 'w:percent' ? 'en' : 'pt' })); continue; }
      out.push(x);
    }
    return out;
  }
  function dates(a, lang) {
    const out = [];
    const full = x => x?.k.startsWith('w:') && !(/^w:(may|march)$/.test(x.k) && !x.capital) && MONTHS[x.k.slice(2)] || 0;
    const month = x => full(x) || (x?.k.startsWith('w:') ? (lang !== 'en' && SHORT_MONTHS.pt[x.k.slice(2)]) || (lang !== 'pt' && SHORT_MONTHS.en[x.k.slice(2)]) || 0 : 0);
    const dayOf = x => { const v = isNum(x) ? num(x) : /^(o:|z:\d\d$)/.test(x?.k || '') ? Number(x.k.slice(2)) : 0; return Number.isInteger(v) && v >= 1 && v <= 31 ? v : 0; };
    for (let i = 0; i < a.length; i++) {
      let j = i, d = 0, m = 0, name = null;
      if (isWordItem(a[j], 'the') && a[j + 1]?.k.startsWith('o:')) j++;
      if ((d = dayOf(a[j]))) { const link = isWordItem(a[j + 1], 'de') || isWordItem(a[j + 1], 'of') ? 1 : 0; name = a[j + 1 + link]; m = month(name); j += 2 + link; }
      else if (lang !== 'pt' && (m = month(name = a[i]))) { j = i + 1; if (isWordItem(a[j], 'the')) j++; d = a[j]?.adj ? dayOf(a[j]) : 0; j++; }
      if (d && m) {
        out.push(item('d:' + d + '-' + m, { adj: a[i].adj, tongue: full(name) ? tongue(name.k.slice(2)) : undefined }));
        const link = isWordItem(a[j], 'de') || isWordItem(a[j], 'of') ? 1 : 0;
        if (link && isNum(a[j + 1]) && /^n:\d{4}$/.test(a[j + 1].k)) j++;
        i = j - 1; continue;
      }
      out.push(a[i]);
    }
    return out;
  }
  function units(a) {
    const out = [], measure = x => !x ? '' : x.k === 's:°' ? 'degree' : x.word ? MEASURES[x.word] || '' : x.k.startsWith('w:') ? MEASURES[x.k.slice(2)] || '' : '';
    const amount = x => !!x && /^(n|z|t|neg|s:%)/.test(x.k) && !x.k.startsWith('neg');
    for (let i = 0; i < a.length; i++) {
      const x = a[i], last = out.at(-1);
      if (amount(last)) {
        if (isWordItem(x, 'bpm')) { out.push(item('u:beat', { adj: true }), item('per'), item('u:min')); continue; }
        if (isWordItem(x, 'm')) {
          // "7h 34m" are minutes, "400 m" are metres. "45 m" alone could be either: only the same letter is equal.
          const v = last.k.startsWith('n:') ? num(last) : NaN, before = out.at(-2);
          out.push(item(before?.k === 'u:h' ? 'u:min' : v >= 100 || v % 1 ? 'u:metre' : 'u:m', { adj: true })); continue;
        }
        const u = x.adj !== false || x.k === 's:°' ? measure(x) : '';
        if (u) { // "7,5 horas": "sete horas e meia"
          const half = /^n:(\d+)\.5$/.exec(last.k); if (half) for (const e of ['e meia', 'e meio', 'and a half']) last.also.push({ seq: ['n:' + half[1], 'u:' + u, ...say(e)], take: 2 });
          const w = x.word || x.k.slice(2); out.push(item('u:' + u, { adj: true, tongue: w === '°' ? undefined : tongue(w) })); if (u === 'degree' && (isWordItem(a[i + 1], 'c') || isWordItem(a[i + 1], 'celsius'))) { out.push(item('w:celsius')); i++; } continue; }
      }
      if ((last?.k.startsWith('u:') || last?.k.startsWith('t:') || isNum(last) && /^(s:\/|w:por|w:per)$/.test(x.k)) && (x.k === 's:/' || PER.has(x.k.slice(2))) && (measure(a[i + 1]) || isWordItem(a[i + 1], 'm') && last.k === 'u:beat')) {
        out.push(item('per'), item('u:' + (measure(a[i + 1]) || 'min'))); i++; continue;
      }
      // "7 horas e 34 minutos" and "7h 34min"
      if (isWordItem(x, AND) && /^u:(h|min)$/.test(last?.k || '') && isNum(a[i + 1]) && (last.k === 'u:h' ? /^(m|min)$/ : /^s$/).test(isWordItem(a[i + 2], 'm') ? 'm' : measure(a[i + 2]))) continue;
      out.push(x);
    }
    return out;
  }

  // ---------- 4. The comparison ----------
  const equal = (x, y) => x.k === y.k && !(x.tongue && y.tongue && x.tongue !== y.tongue) && !(x.word && y.word && x.word !== y.word) && x.caps === y.caps;
  function same(a, b) {
    const dead = new Set();
    const follow = (way, other, j) => {
      const { seq } = way;
      for (let k = 0; k < seq.length; k++) {
        const x = other[j + k];
        if (!x || x.k !== seq[k] || (way.spoken && !x.spoken)) return false;
        if (k && seq[k].startsWith('n:') && seq[k - 1].startsWith('n:') && x.adj === false) return false; // "20, 26" is not 2026
      }
      return !way.before || way.before.includes(other[j + seq.length]?.k);
    };
    const go = (i, j) => {
      while (i < a.length && j < b.length && equal(a[i], b[j]) && !a[i].also.length && !b[j].also.length) { i++; j++; }
      if (i === a.length && j === b.length) return true;
      if (i === a.length || j === b.length) return false;
      const id = i * (b.length + 1) + j; if (dead.has(id)) return false;
      if (equal(a[i], b[j]) && go(i + 1, j + 1)) return true;
      for (const way of a[i].also) if (follow(way, b, j) && go(i + (way.take || 1), j + way.seq.length)) return true;
      for (const way of b[j].also) if (follow(way, a, i) && go(i + way.seq.length, j + (way.take || 1))) return true;
      dead.add(id); return false;
    };
    return go(0, 0);
  }
  function check(script, transcript, options) {
    if (!String(transcript ?? '').trim()) return { ok: false, reason: 'no-transcript' };
    const lang = languageOf(script, options?.lang), wanted = items(script, lang);
    if (!wanted.length) return { ok: false, reason: 'nothing-to-compare' };
    return same(wanted, items(transcript, lang)) ? { ok: true, reason: '' } : { ok: false, reason: 'different' };
  }

  const api = { check, languageOf, items };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisVoiceCheck = api;
})(typeof window !== 'undefined' ? window : globalThis);
