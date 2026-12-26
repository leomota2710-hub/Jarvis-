// Sentinel on screen: a plain list with existing styles, and the words that open it.
// The data is the read-only snapshot of sentinel/engine.js (SENTINEL.md). ChatGPT's
// screens replace this file; nothing here decides what matters.
(function (global) {
  'use strict';
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Only the whole phrase counts, so a remark about the word is left to the chat.
  const PT = /^(?:jarvis )?(?:(?:abre|abrir|mostra|mostrar)(?: o)? sentinel|(?:o que|que) (?:e que )?(?:precisa|merece) (?:de mim|(?:d?a )?minha atencao)(?: (?:hoje|agora))?|tem (?:alguma coisa|algo) (?:que precisa|precisando) de mim(?: (?:hoje|agora))?)$/;
  const EN = /^(?:jarvis )?(?:(?:(?:open|show)(?: me)?(?: the)? )?sentinel|what needs (?:me|my attention)(?: (?:today|now|right now))?|does anything need (?:me|my attention)(?: (?:today|now|right now))?)$/;
  const detect = text => { const t = fold(text); return PT.test(t) ? { lang: 'pt' } : EN.test(t) ? { lang: 'en' } : null; };

  const NAMES = { google: ['Google Calendar', 'Google Calendar'], calendar: ['Calendário do JARVIS', 'JARVIS calendar'], reminders: ['Lembretes', 'Reminders'], goals: ['Metas', 'Goals'],
    deliveries: ['Entregas dos agentes', 'Agent deliveries'], mail: ['Gmail', 'Gmail'], health: ['Garmin', 'Garmin'], news: ['Notícias', 'News'] };
  const STATES = { ok: ['em dia', 'up to date'], stale: ['última leitura salva, a nova falhou', 'last reading kept, the new one failed'], off: ['desligado', 'off'], unavailable: ['indisponível agora', 'unavailable now'], unknown: ['ainda não lido', 'not read yet'] };
  const FIX = { login: ['conecte de novo em Settings', 'connect again in Settings'], address: ['o endereço não vale mais, cole o novo em Settings', 'the address no longer works, paste the new one in Settings'], key: ['confira a chave em Settings', 'check the key in Settings'], format: ['resposta ilegível', 'unreadable answer'] };
  const KINDS = { event: ['compromissos', 'events'], conflict: ['conflitos de horário', 'time conflicts'], reminder: ['lembretes', 'reminders'], goal: ['metas', 'goals'], delivery: ['entregas', 'deliveries'], mail: ['e-mails', 'emails'], health: ['saúde', 'health'], news: ['notícias', 'news'] };
  const waiting = s => (s.signals || []).filter(x => !x.dismissed);
  // The spoken line carries only a number: no title goes to a paid voice from here.
  function line(snapshot, lang, sir = '') {
    const pt = lang === 'pt';
    if (!snapshot?.ok) return (pt ? 'O Sentinel não abriu agora' : 'The Sentinel did not open just now') + sir + '.';
    if (!snapshot.enabled) return (pt ? 'O Sentinel está desligado em Settings' : 'The Sentinel is off in Settings') + sir + '.';
    const n = waiting(snapshot).length, blind = snapshot.sources.filter(s => s.state === 'unavailable').length;
    const said = n ? n + (pt ? (n === 1 ? ' coisa precisa de você' : ' coisas precisam de você') : (n === 1 ? ' thing needs you' : ' things need you')) + sir + (pt ? '. Está na tela.' : '. It is on screen.')
      : (pt ? 'Nada precisa de você no que consegui ler' : 'Nothing needs you in what I could read') + sir + '.';
    return said + (blind ? (pt ? ' Fontes sem resposta agora: ' : ' Sources with no answer now: ') + blind + '.' : '');
  }
  function paint(body, snapshot, opts) {
    const doc = body.ownerDocument, i = opts.lang === 'pt' ? 0 : 1, l = (a, b) => i ? b : a;
    const e = (tag, cls, text) => { const x = doc.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
    const button = (text, run, cls = 'dashButton') => { const b = e('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; };
    body.replaceChildren();
    if (!snapshot?.ok || !snapshot.enabled) { body.append(e('p', 'dashEmpty', line(snapshot, opts.lang))); return; }
    const card = s => {
      const c = e('section', 'dashCard sentinelSignal'); c.dataset.priority = s.priority; c.dataset.kind = s.kind;
      c.append(e('h3', '', opts.safe(s.title)), e('p', '', opts.safe(s.why)));
      c.append(e('p', 'dashMeta', NAMES[s.source][i] + (s.freshness.state === 'stale' ? ' · ' + STATES.stale[i] : '')));
      const row = e('div', 'dashActions');
      if (s.dismissed) row.append(button(l('Trazer de volta', 'Bring back'), () => opts.answer(s.id, 'restore')));
      else {
        if (s.destination && opts.go[s.destination]) row.append(button(l('Abrir', 'Open'), opts.go[s.destination], 'dashButton primary'));
        const useful = button(s.useful ? l('Marcado como útil', 'Marked useful') : l('Útil', 'Useful'), () => opts.answer(s.id, s.useful ? 'restore' : 'useful'), 'dashButton' + (s.useful ? ' selected' : ''));
        useful.setAttribute('aria-pressed', String(!!s.useful));
        row.append(useful, button(l('Dispensar', 'Dismiss'), () => opts.answer(s.id, 'dismiss')), button(l('Não avisar sobre ', 'Stop showing ') + KINDS[s.kind][i], () => opts.answer(s.id, 'mute')));
      }
      c.append(row); return c;
    };
    const open = waiting(snapshot), gone = snapshot.signals.filter(s => s.dismissed);
    if (open.length) open.forEach(s => body.append(card(s)));
    else body.append(e('p', 'dashEmpty', l('Nada precisa de você no que consegui ler.', 'Nothing needs you in what I could read.')));
    if (gone.length) { const d = e('details', 'dashCard dashDetails'); d.append(e('summary', '', l('Dispensados', 'Dismissed') + ' · ' + gone.length)); gone.forEach(s => d.append(card(s))); body.append(d); }
    const src = e('section', 'dashCard sentinelSources'); src.append(e('h3', '', l('O que foi lido', 'What was read')));
    const list = e('ul');
    for (const s of snapshot.sources) list.append(e('li', '', NAMES[s.id][i] + ': ' + STATES[s.state][i] + (s.error && FIX[s.error] ? ', ' + FIX[s.error][i] : '') +
      (s.at && s.state !== 'off' ? ' · ' + new Intl.DateTimeFormat(i ? 'en-GB' : 'pt-BR', { hour: '2-digit', minute: '2-digit' }).format(s.at) : '') +
      (s.skipped ? ' · ' + s.skipped + l(' com repetição que não sei ler', ' with a repetition I cannot read') : '')));
    const row = e('div', 'dashActions'), again = button(l('Ler de novo', 'Read again'), async () => { again.disabled = true; try { await opts.refresh(); } finally { again.disabled = false; } });
    row.append(again);
    for (const k of snapshot.prefs.muted) row.append(button(l('Voltar a mostrar ', 'Show again: ') + KINDS[k][i], () => opts.unmute(k)));
    src.append(list, row, e('p', 'dashMeta', l('Regras fixas neste Mac, sem IA. O Sentinel só lê: não envia, não marca, não compra e não muda nada.', 'Fixed rules on this Mac, no AI. The Sentinel only reads: it sends, marks, buys and changes nothing.')));
    body.append(src);
  }
  // Google's events as the rows the calendar and the briefing already understand.
  function calendarRows(events) {
    const out = [], two = n => String(n).padStart(2, '0'), key = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
    for (const e of events || []) {
      const d = new Date(e.start);
      if (!e.allDay) { out.push({ id: 'google:' + e.id, date: key(d), time: two(d.getHours()) + ':' + two(d.getMinutes()), title: e.title, source: 'google' }); continue; }
      for (let n = 0; n < 60 && (n === 0 || d.getTime() < e.end); n++, d.setDate(d.getDate() + 1)) out.push({ id: 'google:' + e.id + ':' + n, date: key(d), time: '', title: e.title, source: 'google' });
    }
    return out;
  }
  const newTo = (rows, known) => rows.filter(r => !known.some(k => k.date === r.date && k.time === r.time && fold(k.title) === fold(r.title)));
  // His own calendar, as moments, for the engine. No end is known, so none is invented.
  const moments = rows => rows.map(r => { const start = new Date(r.date + 'T' + (r.time || '00:00') + ':00').getTime(); return { title: r.title, start, end: start, allDay: !r.time }; }).filter(r => Number.isFinite(r.start));
  const api = { detect, line, paint, calendarRows, newTo, moments };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisSentinelView = api;
})(typeof window !== 'undefined' ? window : globalThis);
