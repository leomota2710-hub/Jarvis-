// Reminders: understands "remind me tomorrow at 9 to call the bank" in English
// and Portuguese, works out the exact moment, and formats it back. Pure logic,
// shared by the interface, the main process and the tests. Nothing here
// guesses silently: a missing time is asked for, and the exact date and time
// always go into the reply.
(function (global) {
  'use strict';

  const MAX_TEXT = 200;
  const DAY = 86400000;
  const REPEATS = ['none', 'daily', 'weekdays', 'weekly'];
  const p2 = n => String(n).padStart(2, '0');
  // Same length as the input, so positions found in the folded text are valid
  // in the original one (accents and capitals survive in the reminder).
  function fold(s) {
    return String(s).split('').map(c => {
      const f = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      return f.length === 1 ? f : c;
    }).join('');
  }

  // ---------- vocabulary ----------
  const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
    eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
    um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9,
    dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };
  const HOUR_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
    'uma', 'duas', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'].join('|');
  const WEEKDAYS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
    domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
  const DAY_EN = 'sunday|monday|tuesday|wednesday|thursday|friday|saturday';
  const DAY_PT = 'domingo|segunda|terca|quarta|quinta|sexta|sabado';
  const MONTHS = { jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, abr: 4, may: 5, mai: 5, jun: 6, jul: 7,
    aug: 8, ago: 8, sep: 9, set: 9, oct: 10, out: 10, nov: 11, dec: 12, dez: 12 };
  const MONTH = '(january|february|march|april|may|june|july|august|september|october|november|december|' +
    'janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)';
  const NUM = '(?:\\d+(?:[.,]\\d+)?|' + Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|') + ')';
  const UNIT = '(?:minutes?|minutos?|mins?|hours?|horas?|hrs?|h|days?|dias?|weeks?|semanas?)';
  const PERIOD = '(?:in the morning|in the afternoon|in the evening|at night|da manha|de manha|da tarde|de tarde|da noite|de noite|da madrugada)';
  const periodOf = s => !s ? null : /morning|manha|madrugada/.test(s) ? 'am' : /afternoon|tarde/.test(s) ? 'pm' : 'night';

  const toNumber = s => /^\d/.test(s) ? Number(s.replace(',', '.')) : NUMBERS[s];
  const time = (h, m, exact, period) => h > 23 || m > 59 || (period && h > 12 && period === 'am') ? null
    : { time: { h, m, exact: exact || h > 12 || h === 0, period: period || null } };
  const day = (y, m, d) => {
    const x = new Date(y, m - 1, d, 12);
    return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d ? { y, m, d } : null;
  };
  // A date without a year is the next one still to come.
  function upcoming(m, d, now) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (const y of [now.getFullYear(), now.getFullYear() + 1]) {
      const x = day(y, m, d);
      if (x && new Date(y, m - 1, d) >= today) return { date: x };
    }
    return null;
  }

  // Each rule: [pattern, reader(match, now) => slots or null, options].
  // Patterns are tried at the start and at the end of the request only, so
  // "call about the 7pm meeting" keeps its words.
  const AT = '(?:at|by|around|as|a|pelas|ate as|para as|pras)';
  const RULES = [
    // repeat
    ['(?:on )?(?:every weekday|weekdays|(?:todos os |nos )?dias uteis|(?:de |every )?(?:segunda a sexta|monday to friday))', () => ({ repeat: 'weekdays' })],
    ['(?:every ?day|each day|daily|todos os dias|todo dia|todo o dia|diariamente)', () => ({ repeat: 'daily' })],
    ['(?:every (morning|afternoon|evening|night)|tod[ao]s? (?:as |os )?(manha|tarde|noite)s?)', m => ({ repeat: 'daily', period: periodOf(m[1] || m[2]) })],
    ['(?:every|each|toda|todo|todas as|todos os) (' + DAY_EN + '|' + DAY_PT + ')s?(?:[- ]feiras?)?', m => ({ repeat: 'weekly', weekday: WEEKDAYS[m[1]] })],
    ['(?:every week|weekly|toda semana|semanalmente)', () => ({ repeat: 'weekly' })],
    // from now
    ['(?:in|within|em|daqui a|daqui|dentro de) (?:half an hour|meia hora)', () => ({ after: 30 * 60000 })],
    ['(?:in|within|em|daqui a|daqui|dentro de) (?:an hour and a half|uma hora e meia)', () => ({ after: 90 * 60000 })],
    ['(?:in|within|em|daqui a|daqui|dentro de) (' + NUM + ' ?' + UNIT + '(?:(?: and | e |, | )?' + NUM + ' ?' + UNIT + ')?)', m => {
      let total = 0;
      for (const x of m[1].matchAll(new RegExp('(' + NUM + ') ?(' + UNIT + ')\\b', 'g'))) {
        const u = x[2];
        total += toNumber(x[1]) * (/^m/.test(u) ? 60000 : /^h/.test(u) ? 3600000 : /^d/.test(u) ? DAY : 7 * DAY);
      }
      return total >= 60000 ? { after: Math.round(total) } : null;
    }],
    // dates
    ['(?:the )?(?:day after tomorrow|depois de amanha)', () => ({ offset: 2 })],
    ['(?:tomorrow|amanha)(?: (morning|afternoon|evening|night|de manha|cedo|a tarde|de tarde|a noite|de noite))?',
      m => ({ offset: 1, period: m[1] === 'cedo' ? 'am' : periodOf(m[1]) })],
    ['(?:tonight|esta noite|hoje a noite|hoje de noite|this evening)', () => ({ offset: 0, period: 'night' })],
    ['(?:this (morning|afternoon)|hoje (de manha|a tarde|de tarde)|(esta tarde))', m => ({ offset: 0, period: periodOf(m[1] || m[2] || m[3]) })],
    ['(?:later )?(?:today|hoje)', () => ({ offset: 0 })],
    ['(?:next week|(?:na )?(?:semana que vem|proxima semana))', () => ({ offset: 7 })],
    ['(?:(?:on|this) )?(next )?(' + DAY_EN + ')(?: (morning|afternoon|evening|night))?', m => ({ weekday: WEEKDAYS[m[2]], next: !!m[1], period: periodOf(m[3]) })],
    ['(?:(?:na|no|nesta|neste|esta|este) )?(proxim[ao] )?(' + DAY_PT + ')(?:[- ]feira)?( que vem)?(?: (de manha|a tarde|de tarde|a noite|de noite))?',
      (m, now, at) => at === 'end' && /^(segunda|terca|quarta|quinta|sexta)$/.test(m[0]) ? null // "a segunda" may mean "the second"
        : { weekday: WEEKDAYS[m[2]], next: !!(m[1] || m[3]), period: periodOf(m[4]) }],
    ['(?:on |em )?(\\d{4})-(\\d{2})-(\\d{2})', m => { const d = day(+m[1], +m[2], +m[3]); return d && { date: d }; }],
    ['(?:on |em |no dia |dia )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?', (m, now) => {
      if (!m[3]) return upcoming(+m[2], +m[1], now); // day first, as in Brazil and the UK
      const d = day(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]); return d && { date: d };
    }],
    ['(?:on |on the |the |em |no dia |dia )?(\\d{1,2})(?:st|nd|rd|th|o)? (?:of |de )?' + MONTH + '(?:,? (?:de )?(\\d{4}))?', (m, now) => {
      const month = MONTHS[m[2].slice(0, 3)];
      if (!m[3]) return upcoming(month, +m[1], now);
      const d = day(+m[3], month, +m[1]); return d && { date: d };
    }],
    ['(?:on )?' + MONTH + ' (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?', (m, now) => {
      const month = MONTHS[m[1].slice(0, 3)];
      if (!m[3]) return upcoming(month, +m[2], now);
      const d = day(+m[3], month, +m[2]); return d && { date: d };
    }],
    ['(?:on the (\\d{1,2})(?:st|nd|rd|th)|(?:no )?dia (\\d{1,2}))', (m, now) => {
      const d = +(m[1] || m[2]);
      for (let i = 0; i < 12; i++) {
        const x = new Date(now.getFullYear(), now.getMonth() + i, 1), found = day(x.getFullYear(), x.getMonth() + 1, d);
        if (found && new Date(found.y, found.m - 1, found.d, 23, 59) >= now) return { date: found };
      }
      return null;
    }],
    // times
    ['(?:' + AT + ' )?(\\d{1,2})(?:[:.h](\\d{2}))? ?(a\\.?m\\.?|p\\.?m\\.?)', m => +m[1] >= 1 && +m[1] <= 12
      ? time(+m[1], +(m[2] || 0), true, m[3][0] === 'a' ? 'am' : 'pm') : null],
    ['(?:' + AT + ' )?(\\d{1,2})(?::(\\d{2})| ?h(?:oras?|rs)?(?: ?(\\d{2})(?: ?min(?:utos)?)?)?)(?: (' + PERIOD + '))?',
      m => time(+m[1], +(m[2] || m[3] || 0), !m[4] && (m[2] === undefined || m[1].length === 2), periodOf(m[4]))],
    ['(?:' + AT + ' )?half past (\\d{1,2}|' + HOUR_WORDS + ')(?: (' + PERIOD + '))?', m => time(toNumber(m[1]), 30, false, periodOf(m[2]))],
    ['(?:' + AT + ' )?(?:a )?quarter (past|to) (\\d{1,2}|' + HOUR_WORDS + ')(?: (' + PERIOD + '))?', m => {
      const h = toNumber(m[2]);
      return m[1] === 'past' ? time(h, 15, false, periodOf(m[3])) : time(h === 1 ? 12 : h - 1, 45, false, periodOf(m[3]));
    }],
    [AT + ' (\\d{1,2}|' + HOUR_WORDS + ')(?: (?:e )?(meia|quinze|thirty|fifteen))?(?: o\'?clock| em ponto)?(?: (' + PERIOD + '))?',
      m => time(toNumber(m[1]), !m[2] ? 0 : /meia|thirty/.test(m[2]) ? 30 : 15, false, periodOf(m[3]))],
    ['(?:(?:at|by|ao|as|a) )?(?:noon|midday|meio[- ]dia)( e meia)?', m => time(12, m[1] ? 30 : 0, true)],
    ['(?:(?:at|by|a|as) )?(?:midnight|meia[- ]noite)', () => ({ time: { h: 24, m: 0, exact: true, period: null } })]
  ].map(([src, read]) => ({ read,
    start: new RegExp('^(?:(?:for|para|pra|pro) )?(?:' + src + ')(?=$|[ ,;:.!?-])'),
    end: new RegExp('(?:^|[ ,;])(?:(?:for|para|pra|pro) )?(?:' + src + ')$') }));

  // What a rule adds must not contradict what is already known.
  function merge(slots, add) {
    if (!add) return null;
    const has = k => slots[k] !== undefined && slots[k] !== null;
    const dated = s => s.offset !== undefined || s.date || s.weekday !== undefined;
    if (add.time && (has('time') || has('after'))) return null;
    if (add.after && (has('after') || has('time') || dated(slots) || has('repeat'))) return null;
    if (dated(add) && (dated(slots) || has('after'))) return null;
    if (add.repeat && (has('repeat') || has('after'))) return null;
    const out = Object.assign({}, slots);
    for (const k of Object.keys(add)) if (add[k] !== null && add[k] !== undefined) out[k] = add[k];
    return out;
  }
  const tidy = s => s.replace(/^[\s,;:.\-–—]+/, '').replace(/[\s,;:.!?\-–—]+$/, '');
  const CONNECTOR = /^(?:to|that|about|of|de|do|da|que|para|pra|sobre)\s+/;
  function extract(raw, now, known) {
    let s = tidy(raw), slots = known || {};
    const peel = side => {
      for (let again = true; again && s;) {
        again = false;
        const t = fold(s);
        let best = null;
        for (const r of RULES) {
          const m = r[side].exec(t);
          if (!m || (best && m[0].length <= best.size)) continue;
          // Readers look at the wording alone, without the leading separator.
          const clean = m[0].replace(/^[ ,;]/, '').replace(/^(?:for|para|pra|pro) (?=\D)/, '');
          m[0] = clean;
          const next = merge(slots, r.read(m, now, side));
          if (next) best = { size: r[side].exec(t)[0].length, slots: next };
        }
        if (best) {
          s = tidy(side === 'start' ? s.slice(best.size) : s.slice(0, s.length - best.size));
          slots = best.slots; again = true;
        }
      }
    };
    peel('start');
    const link = CONNECTOR.exec(fold(s));
    if (link) s = tidy(s.slice(link[0].length));
    peel('end');
    return { text: s.replace(/\s+/g, ' ').slice(0, MAX_TEXT), slots };
  }

  // ---------- the exact moment ----------
  const at = (base, h, m) => new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0, 0);
  const plus = (base, days) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + days, 12);
  const DEFAULT_HOUR = { am: 9, pm: 15, night: 19 };
  function matches(repeat, d, weekday) {
    const w = d.getDay();
    return repeat === 'daily' || (repeat === 'weekdays' ? w >= 1 && w <= 5 : w === weekday);
  }
  // Next time a repeating reminder rings, always by the clock on the wall.
  function nextRepeat(r, after) {
    const [h, m] = r.at.split(':').map(Number);
    for (let i = 0; i <= 8; i++) {
      const d = at(plus(after, i), h, m);
      if (d > after && matches(r.repeat, d, r.weekday)) return d.getTime();
    }
    return null;
  }
  function resolve(slots, now) {
    if (slots.after) return { due: now.getTime() + slots.after, repeat: 'none' };
    let t = slots.time;
    if (!t && slots.period) t = { h: DEFAULT_HOUR[slots.period], m: 0, exact: true, period: null };
    if (!t) return { missing: 'time' };
    const period = t.period || slots.period || null;
    let hours;
    if (t.h === 24) hours = [24];
    else if (period && t.h <= 12) hours = [period === 'am' ? t.h % 12 : t.h === 12 ? (period === 'night' ? 24 : 12) : t.h + 12];
    else if (t.exact || t.h === 12) hours = [t.h];
    // "at 5" is usually the afternoon and "at 9" the morning.
    else hours = t.h <= 6 ? [t.h + 12, t.h] : [t.h, t.h + 12];
    const repeat = slots.repeat || 'none';
    const on = (base, h) => at(base, h, t.m).getTime();
    if (repeat !== 'none') {
      const first = slots.date ? new Date(slots.date.y, slots.date.m - 1, slots.date.d, 12)
        : slots.offset !== undefined ? plus(now, slots.offset) : null;
      const weekday = slots.weekday !== undefined ? slots.weekday : (first || now).getDay();
      const start = first ? new Date(Math.max(at(first, 0, 0).getTime() - 1, now.getTime())) : now;
      const due = nextRepeat({ at: p2(hours[0] % 24) + ':' + p2(t.m), repeat, weekday }, start);
      return due ? { due, repeat } : { missing: 'time' };
    }
    const soonest = base => hours.map(h => on(base, h)).filter(x => x > now.getTime()).sort((a, b) => a - b)[0];
    if (slots.date || slots.offset) {
      const base = slots.date ? new Date(slots.date.y, slots.date.m - 1, slots.date.d, 12) : plus(now, slots.offset);
      const today = base.toDateString() === now.toDateString();
      const due = today ? soonest(base) : on(base, hours[0]);
      return due > now.getTime() ? { due, repeat } : { missing: 'future' };
    }
    if (slots.weekday !== undefined) {
      const ahead = (slots.weekday - now.getDay() + 7) % 7;
      if (ahead === 0 && !slots.next && soonest(now)) return { due: soonest(now), repeat };
      return { due: on(plus(now, ahead || 7), hours[0]), repeat };
    }
    const today = soonest(now);
    if (slots.offset === 0) return today ? { due: today, repeat } : { missing: 'future' };
    return { due: today || on(plus(now, 1), hours[0]), repeat };
  }

  // ---------- requests ----------
  const STRONG = new RegExp('^(?:(?:i (?:need|want) you to|please|quero que (?:voce )?|preciso que (?:voce )?) ?)?(?:' + [
    'remind me(?: again)?', "don'?t let me forget", 'me lembr(?:e|a|ar)', 'lembr(?:e|a|ar)[- ]?me', 'nao me deix[ea] esquecer',
    '(?:set|create|add|make)(?: me)?(?: an?| another| the)?(?: new)? reminder',
    '(?:cri[ae]r?|coloc(?:a|ar|que)|adicion[ae]r?|poe|ponha|marc(?:a|ar)|marque|faz|faca)(?: um| outro| o)?(?: novo)? lembrete',
    '(?:new |novo )?(?:reminder|lembrete)'].join('|') + ')(?=$|[ ,:;-])');
  // These also mean "keep a note", so they ring only when a time was given.
  const WEAK = /^(?:remember|lembr(?:e|a|ar)(?:-?[st]e)?|nao (?:se )?esquec[ae]r?|don'?t forget)(?= (?:to|de) )/;
  const RECALL = /^(?:me )?(?:what|who|why|how|where|when|which|whether|if|o que|quem|por que|porque|como|onde|quando|qual|quais|se) /;
  const make = (text, slots, now, lang) => {
    if (!text) return { ask: 'text', slots };
    const r = resolve(slots, now);
    return r.missing ? { ask: r.missing, text, slots } : { text, due: r.due, repeat: r.repeat };
  };
  // null = not a reminder. {ask} = something is missing, with what is known.
  function parse(input, now) {
    const raw = String(input || '').normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!raw || raw.length > 600) return null;
    const when = now || new Date(), t = fold(raw);
    const strong = STRONG.exec(t), weak = strong ? null : WEAK.exec(t);
    const hit = strong || weak;
    if (!hit) return null;
    const rest = raw.slice(hit[0].length).trim();
    if (RECALL.test(fold(rest))) return null; // "remind me what we decided" is a question
    if (/\b(?:seconds?|segundos?)\b/.test(fold(rest)) && /^(?:in|em|daqui)/.test(fold(rest))) return null; // a timer
    const found = extract(rest, when);
    const result = make(found.text, found.slots, when);
    return weak && result.ask ? null : result;
  }
  // The answer to "What time?" or "What should I remind you of?".
  function complete(draft, reply, now) {
    const raw = String(reply || '').normalize('NFC').trim();
    if (!draft || !raw || raw.length > 300) return null;
    const when = now || new Date();
    if (draft.ask === 'text') return make(tidy(raw).slice(0, MAX_TEXT), draft.slots || {}, when);
    const words = /^\d{1,2}$/.test(tidy(raw)) ? 'at ' + tidy(raw) : raw;
    // A time that had already passed is replaced by the new answer.
    let found = extract(words, when, draft.ask === 'future' ? {} : draft.slots || {});
    if (found.text) found = extract('in ' + raw, when, {}); // "10 minutes"
    if (found.text) found = extract(words, when, {}); // a full new date and time
    if (found.text || !(found.slots.time || found.slots.after || found.slots.period)) return null;
    const result = make(draft.text, found.slots, when);
    return result.ask ? null : result;
  }

  // ---------- list, cancel, snooze ----------
  function parseManage(input) {
    const raw = String(input || '').normalize('NFC').trim().replace(/[.!?]+$/, ''), t = fold(raw);
    if (/^(?:(?:list|show|show me|open|read|what are|what'?s|mostr[ae](?:-me)?|me mostr[ae]|abr[ae]|list[ae]|quais sao|ver) )?(?:my |all |the |all my |os |meus |os meus |todos os )?(?:reminders|lembretes)(?: (?:today|for today|de hoje|hoje))?$/.test(t) ||
        /^(?:do i have|tenho)(?: any| algum)? (?:reminders|lembretes?)(?: today| hoje)?$/.test(t))
      return { type: 'list-reminders' };
    let m = t.match(/^(?:cancel|delete|remove|clear|cancel[ae]r?|apag(?:a|ue|ar)|remov[ae]r?|exclu(?:i|a|ir)) (?:all (?:my |the )?reminders|todos os (?:meus )?lembretes)$/);
    if (m) return { type: 'cancel-reminder', query: '', all: true };
    m = /^(?:cancel|delete|remove|cancel[ae]r?|apag(?:a|ue|ar)|remov[ae]r?|exclu(?:i|a|ir)) (?:the |my |o |o meu |meu )?(?:reminder|lembrete)(?: (?:number|numero))?(?: (?:to|about|for|of|de|do|da|para|sobre))? (.+)$/.exec(t);
    if (m) return { type: 'cancel-reminder', query: tidy(raw.slice(raw.length - m[1].length)).slice(0, MAX_TEXT) };
    m = t.match(/^(?:snooze|adi[ae]r?)(?: (?:it|that|this|isso|o lembrete|the reminder))?(?: (?:for|por|em))?(?: (\d{1,3})(?: ?(?:minutes?|minutos?|mins?))?)?$/);
    if (m && !(m[1] && (+m[1] < 1 || +m[1] > 720))) return { type: 'snooze-reminder', minutes: +(m[1] || 10) };
    return null;
  }
  // Finds a reminder by its number in the list or by its words.
  function find(rows, query) {
    if (/^\d{1,3}$/.test(query)) return rows[+query - 1] ? [rows[+query - 1]] : [];
    const words = fold(query).split(/[^a-z0-9]+/).filter(w => w.length > 2);
    return words.length ? rows.filter(r => { const t = fold(r.text); return words.every(w => t.includes(w)); }) : [];
  }

  // ---------- wording ----------
  const clock = ms => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  function whenLabel(r, lang, now) {
    const pt = lang === 'pt', d = new Date(r.due), today = now || new Date();
    const weekday = new Intl.DateTimeFormat(pt ? 'pt-BR' : 'en-GB', { weekday: 'long' }).format(d);
    const time = (pt ? ' às ' : ' at ') + clock(r.due);
    if (r.repeat === 'daily') return (pt ? 'todos os dias' : 'every day') + time;
    if (r.repeat === 'weekdays') return (pt ? 'de segunda a sexta' : 'Monday to Friday') + time;
    if (r.repeat === 'weekly') return (pt ? 'toda semana, ' : 'every ') + weekday + time;
    const days = Math.round((at(d, 12, 0) - at(today, 12, 0)) / DAY);
    if (days === 0) return (pt ? 'hoje' : 'today') + time;
    if (days === 1) return (pt ? 'amanhã' : 'tomorrow') + time;
    const date = new Intl.DateTimeFormat(pt ? 'pt-BR' : 'en-GB', Object.assign({ weekday: 'long', day: 'numeric', month: 'long' },
      d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {})).format(d);
    return date + time;
  }
  const LATE = 2 * 60000;
  function lateLabel(r, lang) {
    if (!(r.fired - r.due > LATE)) return '';
    const same = new Date(r.due).toDateString() === new Date(r.fired).toDateString();
    const date = same ? '' : new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en-GB', { day: 'numeric', month: 'short' }).format(new Date(r.due)) + ', ';
    return lang === 'pt' ? 'Era para ' + date + clock(r.due) : 'Was due ' + date + clock(r.due);
  }
  function spokenLine(rows, lang, formal) {
    const pt = lang === 'pt', who = formal === false ? '' : pt ? ', senhor' : ', Sir';
    const items = rows.map(r => r.text + (lateLabel(r, lang) ? ' (' + lateLabel(r, lang).toLowerCase() + ')' : '')).join('; ');
    return (pt ? (rows.length > 1 ? 'Lembretes' : 'Lembrete') : (rows.length > 1 ? 'Reminders' : 'A reminder')) + who + ': ' + items + '.';
  }

  const api = { MAX_TEXT, REPEATS, fold, parse, complete, parseManage, find, nextRepeat, whenLabel, lateLabel, spokenLine, clock };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisReminders = api;
})(typeof window !== 'undefined' ? window : globalThis);
