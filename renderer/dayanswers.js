// Plain questions about his own day, answered from his own data: calendar, sleep, rain and
// email. No AI is called. read() only knows whole questions, so a sentence that says anything
// more is left to whoever answered it before. Every answer has three texts: show (screen),
// say (aloud, without titles, senders or subjects) and keep (what stays in the conversation,
// which goes to the AI later: never his data).
(function (global) {
  'use strict';
  const load = (name, file) => global[name] || (typeof module !== 'undefined' && typeof require === 'function' ? require(file) : null);
  const D = load('JarvisDashboard', './dashboard.js');
  const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const known = v => typeof v === 'number' && Number.isFinite(v);

  // ---------- the question ----------
  const WEEK = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const DAY = '(?:(?:para |pra |de |do |da |no |na |on |for )?(hoje|amanha|depois de amanha|(?:n?est[ae]|n?ess[ae]) semana|(?:segunda|terca|quarta|quinta|sexta)(?: feira)?|sabado|domingo|today|tomorrow|this week|the day after tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday))';
  const BOOKED = '(?: (?:marcad[oa]s?|agendad[oa]s?|(?:pra|para) fazer|na (?:minha )?agenda|no (?:meu )?calendario|de compromissos?))?';
  const THING = '(?:(?:algum |alguma |algo |alguma coisa |coisa )?(?:compromissos?|reuni(?:ao|oes)|eventos?)|algo|alguma coisa|alguma coisa marcada|algo marcado)';
  const AGENDA = [
    `(?:o )?que(?: e)?(?: que)? (?:eu )?(?:tenho|vou ter)${BOOKED} ${DAY}${BOOKED}`,
    `(?:o )?que(?: e)?(?: que)? (?:tem|ha|esta marcado|ta marcado) (?:na (?:minha )?agenda|no (?:meu )?calendario) ${DAY}`,
    `(?:eu )?tenho ${THING}${BOOKED} ${DAY}${BOOKED}`,
    `quais (?:sao |foram )?(?:os )?(?:meus )?compromissos(?: que eu tenho)? ${DAY}`,
    `(?:qual (?:e )?|como (?:esta|ta|e|fica) )(?:a )?(?:minha )?agenda ${DAY}`,
    `what do i have(?: on| planned| scheduled)? ${DAY}`, `what(?: s| is) on my (?:calendar|agenda|schedule) ${DAY}`,
    `do i have (?:anything|any meetings?|any events?|any appointments?|a meeting)(?: planned| scheduled)? ${DAY}`
  ].map(r => new RegExp('^' + r + '$'));
  const NEXT = /^(?:qual (?:e |o )?(?:o )?(?:meu )?proximo compromisso|(?:a )?que horas (?:e|sao) (?:o meu |a minha |meu |minha )?proxim[oa] (?:compromisso|reuniao|evento)|quando (?:e )?(?:o )?(?:meu )?proximo compromisso|what(?: s| is) my next (?:meeting|event|appointment)|when is my next (?:meeting|event|appointment))$/;
  const NIGHT = '(?: (hoje|ontem|yesterday|(?:n?est[ae]|n?ess[ae]|de|a) noite|(?:a )?noite passada|last night|tonight|today))?';
  const SLEEP = new RegExp(`^(?:como (?:e que )?(?:eu )?dormi|como foi (?:o )?(?:meu |a minha )?(?:sono|noite)(?: de sono)?|(?:eu )?dormi bem|quanto(?: tempo)? (?:e que )?(?:eu )?dormi|quantas horas (?:eu )?dormi|how did i sleep|how was my sleep|did i sleep well|how (?:long|much) did i sleep)${NIGHT}$`);
  const BODY = /^(?:como (?:esta|ta) (?:a )?(?:minha )?recuperacao(?: hoje)?|(?:eu )?(?:estou|to) recuperado(?: hoje)?|qual (?:e )?(?:o )?(?:meu )?(?:body battery|hrv)(?: hoje| agora)?|how is my recovery(?: today)?|am i recovered(?: today)?|what(?: s| is) my (?:body battery|hrv)(?: today)?)$/;
  const WHY_NIGHT = /^(?:e )?(?:por que|porque|pq) (?:e que )?(?:eu )?(?:dormi (?:tao )?(?:mal|pouco)|(?:estou|to) (?:tao )?cansad[oa])(?: hoje| assim)?$|^why (?:did i sleep (?:so )?(?:badly|poorly|little)|am i (?:so )?tired)(?: today)?$/;
  const WHY = /^(?:e )?(?:por que|porque|pq)(?: (?:isso|sera|foi assim|assim))?$|^(?:and )?why(?: (?:is that|so))?$/;
  // One of the two nights he was just told about, or a night by its weekday.
  const WHICH = new RegExp(`^(?:e )?(?:(?:por que|porque|pq|why)(?: foi)? ?)?(?:(?:(?:n?a|da|the) )?(?:noite )?(anterior|outra|mais recente|ultima|de ontem para hoje|de ontem pra hoje|night before|before|other(?: one| night)?|latest|last(?: one| night)?)(?: noite)?|(?:n?a|da|on|the)(?: noite)? (?:de )?(${Object.keys(WEEK).filter(w => w).join('|')})(?: night)?)$`);
  const PART = '(?:(?:de|a|na|pela|in the|this) )?(manha|tarde|noite|morning|afternoon|evening|night|tonight)';
  const TRAIN = /^(?:sera que )?(?:eu )?(?:posso|devo|da (?:para|pra)|consigo) (?:treinar|correr)(?: (?:forte|pesado|leve|intenso|mais forte))+(?: hoje)?$|^(?:sera que )?(?:eu )?(?:posso|da (?:para|pra)) (?:treinar|correr) hoje$|^can i train(?: hard)?(?: today)?$/;
  const RAIN = new RegExp(`^(?:(?:sera que )?(?:vai|deve) chover|tem chuva|(?:eu )?preciso (?:de|levar)(?: um)?(?: o)? guarda chuva|(?:is it going to|will it) rain|do i need an umbrella)(?: ${DAY})?(?: ${PART})?$`);
  const SKY = new RegExp(`^(?:como (?:vai (?:estar|ficar|ser)|fica|estara) (?:o )?(?:tempo|clima)|qual (?:e )?a previsao(?: do tempo)?|how(?: s| is) the weather(?: going to be)?|what(?: s| is) the (?:weather|forecast)(?: like)?) ${DAY}(?: ${PART})?$`);
  const MAIL = /^(?:(?:eu )?(?:tenho|tem|chegou|recebi) (?:algum |novo |novos |alguns )?e ?mails?(?: (?:novos?|importantes?|pendentes?|urgentes?|nao lidos?|pra responder|para responder))*(?: (?:hoje|agora))?|(?:tem )?(?:algum )?e ?mail (?:importante|pendente|urgente)|do i have (?:any )?(?:new |important |unread |pending )?e ?mails?(?: today)?|any (?:new |important |unread )?e ?mails?)$/;

  const PARTS = { manha: 'morning', morning: 'morning', tarde: 'afternoon', afternoon: 'afternoon', noite: 'evening', evening: 'evening', night: 'evening', tonight: 'evening' };
  const HOURS = { morning: [6, 12], afternoon: [12, 18], evening: [18, 24] };
  function dayOf(word, now) {
    const today = new Date(now); today.setHours(12, 0, 0, 0);
    const plus = n => { const d = new Date(today); d.setDate(d.getDate() + n); return D.dateKey(d); };
    const w = String(word || '').replace(/ feira$/, '');
    if (!w || w === 'hoje' || w === 'today') return { from: plus(0), to: plus(0), offset: 0 };
    if (w === 'amanha' || w === 'tomorrow') return { from: plus(1), to: plus(1), offset: 1 };
    if (w === 'depois de amanha' || w === 'the day after tomorrow') return { from: plus(2), to: plus(2), offset: 2 };
    if (/semana|week/.test(w)) return { from: plus(0), to: plus((7 - today.getDay()) % 7), week: true, offset: 0 };
    const n = (WEEK[w] - today.getDay() + 7) % 7;
    return { from: plus(n), to: plus(n), offset: n, weekday: WEEK[w] };
  }
  // after: what the last answer was about ('sleep'), for a bare "e por que isso?"; night: the one it used.
  function read(text, now, after, night) {
    const raw = String(text || ''); if (raw.length > 120) return null;
    const t = plain(raw).replace(/^(?:(?:hey|ei|oi|ola|ok) )?jarvis /, '').replace(/^(?:me (?:diz|diga|fala|fale) )/, '').replace(/^e (?=(?:o )?que |vai )/, '').replace(/ (?:jarvis|por favor|please|senhor|sir)$/, '');
    for (const r of AGENDA) { const m = r.exec(t); if (m) return { type: 'agenda', day: dayOf(m[1], now) }; }
    if (NEXT.test(t)) return { type: 'next' };
    const slept = SLEEP.exec(t);
    // "Ontem" may be the night that began yesterday or the one that ended yesterday: both are said, with their dates.
    if (slept) return { type: 'sleep', night: D.dateKey(new Date(now)), ...(/^(?:ontem|yesterday)$/.test(slept[1] || '') ? { both: true } : {}) };
    if (BODY.test(t)) return { type: 'recovery' };
    if (TRAIN.test(t)) return { type: 'train' };
    if (WHY_NIGHT.test(t)) return { type: 'why', night: D.dateKey(new Date(now)) };
    if (after === 'sleep') {
      // night: the one the last answer was about, or both of them. Without one, he is asked which.
      const both = [].concat(night || []), back = n => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return D.dateKey(d); };
      const before = k => { const d = D.parseKey(k); d.setDate(d.getDate() - 1); return D.dateKey(d); };
      const m = WHICH.exec(t), one = !m ? '' : m[2] ? [...Array(7).keys()].map(back).find(k => D.parseKey(k).getDay() === WEEK[m[2].replace(/ feira$/, '')]) : /^(?:anterior|outra|before|other)/.test(m[1]) ? both[1] || (both[0] ? before(both[0]) : '') : both[0] || '';
      if (m && (one || both.length < 2)) return { type: 'why', night: one };
      if (WHY.test(t)) return { type: 'why', night: both.length > 1 ? both : both[0] || '' };
    }
    const rain = RAIN.exec(t) || SKY.exec(t);
    if (rain) { const day = dayOf(rain[1], now); return day.week ? null : { type: 'weather', day, part: PARTS[rain[2]] || '' }; }
    return MAIL.test(t) ? { type: 'mail', about: /urgente|urgent/.test(t) ? 'urgent' : /pendente|pending|responder/.test(t) ? 'reply' : '' } : null;
  }

  // Things that change by the hour and that no AI knows by heart. JARVIS offers to look
  // them up, on a card; nothing is searched or spent before his yes.
  const CURRENT = [
    /^(?:qual (?:e )?(?:o )?(?:preco|valor)|qual (?:e )?a cotacao|quanto (?:esta|ta|custa)) (?:atual )?(?:o |a |do |da |de |d)?(?:dolar|euro|libra|bitcoin|ethereum|ibovespa|petroleo|ouro)(?: (?:hoje|agora|em reais|em euros?|em dolar(?:es)?))*$/,
    /^(?:what(?: s| is) the (?:price|value) of|how much is) (?:the )?(?:dollar|euro|pound|bitcoin|ethereum|oil|gold)(?: (?:today|now|right now|in \w+))*$/,
    /^quem (?:ganhou|venceu) (?:o jogo|a partida|a corrida|a eleicao)(?: .{2,60})?$/, /^quanto (?:foi|esta|ta|ficou) o jogo(?: .{2,60})?$/, /^who won (?:the )?(?:game|match|race|election)(?: .{2,60})?$/
  ];
  function current(text) {
    const raw = String(text || '').trim(); if (raw.length > 120) return null;
    const clean = raw.replace(/^(?:(?:hey|ei|oi|ol[aá]|ok)[, ]+)?jarvis[, ]+/i, '').replace(/[?.!\s]+$/, ''), t = plain(clean);
    return CURRENT.some(r => r.test(t)) ? { type: 'research', query: clean } : null;
  }

  // ---------- the answers ----------
  const WEEKDAYS = { pt: ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] };
  const ctx = (lang, sir) => ({ pt: lang === 'pt', t: (a, b) => lang === 'pt' ? a : b, sir: sir || '' });
  const up = s => s.charAt(0).toUpperCase() + s.slice(1);
  function dayName(day, c) {
    if (day.week) return c.t('até domingo', 'until Sunday');
    if (day.weekday !== undefined && day.offset > 1) return c.t(day.weekday === 0 || day.weekday === 6 ? 'no ' : 'na ', 'on ') + WEEKDAYS[c.pt ? 'pt' : 'en'][day.weekday];
    return [c.t('hoje', 'today'), c.t('amanhã', 'tomorrow'), c.t('depois de amanhã', 'the day after tomorrow')][day.offset];
  }
  const shortDate = (key, c) => WEEKDAYS[c.pt ? 'pt' : 'en'][D.parseKey(key).getDay()].slice(0, 3) + ' ' + key.slice(8, 10) + '/' + key.slice(5, 7);

  // A line of the vault begins with its own date and time, which are shown apart.
  const bare = s => s.replace(/^\d{4}-\d{2}-\d{2}[\s:,–-]*/, '').replace(/^\d{1,2}(?::\d{2}|h\d{0,2})[\s:,–-]+(?=\S)/, '') || s;
  // Everything dated: {date, time, title}. The same entry in two calendars counts once.
  function gather(sources) {
    const rows = [], seen = new Set();
    for (const e of [].concat(...sources.map(s => Array.isArray(s) ? s : []))) {
      if (!e || !D.parseKey(e.date) || typeof e.title !== 'string' || !e.title.trim()) continue;
      const time = /^\d\d:\d\d$/.test(e.time) ? e.time : '', title = bare(e.title.trim()), key = e.date + '|' + time + '|' + plain(title);
      if (seen.has(key)) continue;
      seen.add(key); rows.push({ date: e.date, time, title, reminder: e.reminder === true });
    }
    return rows.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99'));
  }
  const stamp = (at, c) => { const d = new Date(at), two = n => String(n).padStart(2, '0'); return c.t('de ', 'of ') + two(d.getDate()) + '/' + two(d.getMonth() + 1) + c.t(' às ', ' at ') + two(d.getHours()) + ':' + two(d.getMinutes()); };
  // google: the state of the source ('ok', 'off', 'stale' or anything else for a failure).
  function doubt(google, c) {
    const s = google && google.state;
    if (s === 'ok') return google.skipped ? c.t('O Google Calendar tem eventos repetidos que eu não consigo ler.', 'Google Calendar has repeating events I cannot read.') : '';
    if (s === 'off') return c.t('O Google Calendar não está conectado.', 'Google Calendar is not connected.');
    if (s === 'stale') return c.t('O Google Calendar é da última leitura salva', 'Google Calendar is from the last saved reading') + (known(google.at) ? ', ' + stamp(google.at, c) : '') + '.';
    return c.t('Não consegui ler o Google Calendar agora, então pode faltar algo.', 'I could not read Google Calendar just now, so something may be missing.');
  }
  // local: the calendar notes and the reminders of this Mac: 'ok', 'off' or 'error'.
  function gaps(input, c) {
    const l = input.local || {}, out = [doubt(input.google, c)];
    if (l.notes === 'error') out.push(c.t('Não consegui ler as suas notas agora.', 'I could not read your notes just now.'));
    if (l.notes === 'off') out.push(c.t('A leitura das suas notas está desligada.', 'Reading your notes is off.'));
    if (l.reminders === 'error') out.push(c.t('Não consegui ler os lembretes agora.', 'I could not read the reminders just now.'));
    return { text: out.filter(Boolean).join(' '), whole: !!(input.google && input.google.state === 'ok' && !input.google.skipped) && l.notes === 'ok' && l.reminders === 'ok' };
  }
  const KEEP = { agenda: ['Respondi sobre a agenda. Os dados ficaram só na tela.', 'I answered about the calendar. The data stayed on the screen only.'],
    sleep: ['Respondi sobre o sono e a recuperação, com os dados do Garmin. Os números ficaram só na tela.', 'I answered about sleep and recovery from Garmin. The figures stayed on the screen only.'],
    mail: ['Respondi sobre os e-mails. Os dados ficaram só na tela.', 'I answered about the email. The data stayed on the screen only.'] };
  const result = (kind, c, show, say) => ({ kind, show, say: say || show.replace(/\n[\s\S]*/, ''), keep: KEEP[kind] ? c.t(...KEEP[kind]) : show });

  function agenda(day, input) {
    const c = ctx(input.lang, input.sir), rows = gather(input.sources), now = new Date(input.now), today = D.dateKey(now), clock = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const all = rows.filter(r => r.date >= day.from && r.date <= day.to), left = all.filter(r => r.date > today || !r.time || r.time >= clock);
    const when = dayName(day, c), { text: gap, whole } = gaps(input, c), tail = gap ? ' ' + gap : '';
    // Nothing found is only "nothing recorded" when every source was read.
    if (!all.length) return result('agenda', c, (whole ? c.t('Nada registrado ', 'Nothing recorded ') + when + c.sir + '.' : c.t('Não encontrei nada ', 'I found nothing ') + when + c.sir + c.t(', mas não li todas as fontes.', ', but I did not read every source.')) + tail);
    if (!left.length) { const line = c.t('O que estava marcado para hoje já passou', 'What was booked for today is over') + c.sir + '.'; return result('agenda', c, line + '\n' + all.map(r => '• ' + r.time + ' · ' + r.title).join('\n') + (gap ? '\n' + gap : ''), line + tail); }
    const events = left.filter(r => !r.reminder).length, notes = left.length - events, count = [];
    if (events) count.push(events + c.t(events === 1 ? ' compromisso' : ' compromissos', events === 1 ? ' event' : ' events'));
    if (notes) count.push(notes + c.t(notes === 1 ? ' lembrete' : ' lembretes', notes === 1 ? ' reminder' : ' reminders'));
    const head = up(when) + c.t(left.length < all.length ? ' você ainda tem ' : ' você tem ', left.length < all.length ? ' you still have ' : ' you have ') + count.join(c.t(' e ', ' and ')) + c.sir + '.';
    const first = left.find(r => r.time), at = first ? ' ' + c.t('O primeiro é ', 'The first is ') + (day.week && first.date !== today ? c.t('em ', 'on ') + shortDate(first.date, c) + ', ' : '') + c.t('às ', 'at ') + first.time + '.' : '';
    const lines = left.slice(0, 12).map(r => '• ' + (day.week ? shortDate(r.date, c) + ' · ' : '') + (r.time ? r.time + ' · ' : '') + r.title + (r.reminder ? c.t(' (lembrete)', ' (reminder)') : ''));
    if (left.length > 12) lines.push(c.t('e mais ', 'and ') + (left.length - 12) + c.t('', ' more'));
    return result('agenda', c, head + '\n' + lines.join('\n') + (gap ? '\n' + gap : ''), head + at + c.t(' Os detalhes estão na tela.', ' The details are on the screen.') + tail);
  }
  function next(input) {
    const c = ctx(input.lang, input.sir), now = new Date(input.now), today = D.dateKey(now), clock = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const r = gather(input.sources).find(x => !x.reminder && (x.date > today || (x.date === today && x.time && x.time >= clock))), { text: gap, whole } = gaps(input, c), tail = gap ? ' ' + gap : '';
    if (!r) return result('agenda', c, (whole ? c.t('Nenhum compromisso registrado daqui para a frente', 'Nothing recorded from now on') + c.sir + '.' : c.t('Não encontrei nenhum compromisso daqui para a frente', 'I found nothing from now on') + c.sir + c.t(', mas não li todas as fontes.', ', but I did not read every source.')) + tail);
    const days = Math.round((D.parseKey(r.date) - D.parseKey(today)) / 86400000), when = days < 3 ? dayName({ offset: days }, c) : shortDate(r.date, c), hour = r.time ? c.t(' às ', ' at ') + r.time : '';
    return result('agenda', c, c.t('O próximo é ', 'The next one is ') + when + hour + ': ' + r.title + '.' + tail, c.t('O próximo é ', 'The next one is ') + when + hour + c.sir + '.' + tail);
  }

  const hours = s => { const m = Math.round(s / 60); return Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
  const aloud = (s, c) => { const m = Math.round(s / 60), h = Math.floor(m / 60), r = m % 60; return h + c.t(h === 1 ? ' hora' : ' horas', h === 1 ? ' hour' : ' hours') + (r ? c.t(' e ', ' and ') + r + c.t(r === 1 ? ' minuto' : ' minutos', r === 1 ? ' minute' : ' minutes') : ''); };
  const span = (m, c) => m >= 60 ? hours(m * 60) : m + c.t(' minutos', ' minutes');
  const mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
  function noHealth(h, c) {
    if (!h || !h.connected) return result('sleep', c, c.t('O Garmin não está conectado', 'Garmin is not connected') + c.sir + c.t('. Adicione a chave em Settings.', '. Add the key in Settings.'));
    if (!h.summary) return result('sleep', c, c.t('O Garmin não respondeu agora', 'Garmin did not answer just now') + c.sir + '.');
    return null;
  }
  const nights = h => ((h.series && h.series.sleep) || []).filter(r => r && D.parseKey(r.date) && known(r.seconds) && r.seconds > 0);
  // The nights before one of them, at most seven, and only when there are three or more.
  function usual(rows, night) { const before = rows.filter(r => r.date < night.date).slice(-7); return before.length >= 3 ? { seconds: mean(before.map(r => r.seconds)), n: before.length } : null; }
  function sleep(q, input) {
    const c = ctx(input.lang, input.sir), stop = noHealth(input.health, c); if (stop) return stop;
    const rows = nights(input.health), want = q.night;
    if (q.both) {
      const d = D.parseKey(want); d.setDate(d.getDate() - 1);
      const line = say => [[want, c.t('De ontem para hoje', 'From yesterday to today')], [D.dateKey(d), c.t('Na noite anterior', 'The night before')]].map(([key, name]) => {
        const r = rows.find(x => x.date === key), head = name + ' (' + shortDate(key, c) + '): ';
        return head + (r ? say(r.seconds) + (known(r.score) ? c.t(', nota ', ', score ') + r.score + c.t(' de 100', ' out of 100') : '') : c.t('sem registro no Garmin', 'no Garmin record')); }).join('. ') + '.';
      return { ...result('sleep', c, line(hours), line(s => aloud(s, c))), night: [want, D.dateKey(d)] };
    }
    const night = rows.filter(r => r.date <= want).pop();
    if (!night) return result('sleep', c, c.t('O Garmin ainda não tem registro de sono', 'Garmin has no sleep on record yet') + c.sir + '.');
    const old = night.date !== want, lead = old ? c.t('A última noite ainda não chegou do Garmin. A mais recente é de ', 'Last night has not arrived from Garmin yet. The latest is from ') + shortDate(night.date, c) + ': ' : c.t('Na última noite você dormiu ', 'Last night you slept ');
    const score = known(night.score) ? c.t(', nota ', ', score ') + night.score + c.t(' de 100', ' out of 100') : '', base = usual(rows, night);
    const than = say => {
    if (!base) return ''; const diff = Math.round((night.seconds - base.seconds) / 60); return ' ' + (Math.abs(diff) < 15 ? c.t('É o seu normal das últimas ', 'That is your usual over the last ') + base.n + c.t(' noites.', ' nights.')
      : say(Math.abs(diff)) + ' ' + (diff > 0 ? c.t('a mais', 'more') : c.t('a menos', 'less')) + c.t(' que a média das últimas ', ' than the average of the last ') + base.n + c.t(' noites.', ' nights.')); };
    return { ...result('sleep', c, lead + hours(night.seconds) + score + '.' + than(m => span(m, c)), lead + aloud(night.seconds, c) + score + '.' + than(m => aloud(m * 60, c))), night: night.date };
  }
  // Facts only: what in last night's record stands out. It is never a diagnosis.
  function why(q, input) {
    const c = ctx(input.lang, input.sir), stop = noHealth(input.health, c); if (stop) return stop;
    // Two nights were said: each is explained under its own date, and none is chosen for him.
    if (Array.isArray(q.night)) {
      const each = q.night.map(n => why({ ...q, night: n, dated: true }, { ...input, sir: '' }));
      return { ...result('sleep', c, each.map(a => a.show).join('\n'), each.map(a => a.say).join(' ')), night: q.night };
    }
    if (!q.night) return result('sleep', c, c.t('De qual noite', 'Which night') + c.sir + c.t('? Pergunte “como eu dormi?” ou “como eu dormi ontem?” primeiro.', '? Ask “how did I sleep?” or “how did I sleep yesterday?” first.'));
    const today = D.dateKey(new Date(input.now)), rows = nights(input.health), night = rows.find(r => r.date === q.night), kept = a => ({ ...a, night: q.night });
    // Never another night in place of the one he asks about.
    if (!night) return kept(result('sleep', c, c.t('O Garmin não tem o registro dessa noite', 'Garmin has no record of that night') + ' (' + shortDate(q.night, c) + ')' + c.sir + '.'));
    const found = [], base = usual(rows, night), short = (k, a, b) => { const ideal = night.ideal && night.ideal[k]; if (ideal && known(night[k]) && night[k] < ideal[0]) found.push(c.t(a, b) + Math.round(night[k] / 60) + c.t(' minutos, abaixo dos ', ' minutes, below the ') + Math.round(ideal[0] / 60) + c.t(' indicados', ' suggested')); };
    if (base && base.seconds - night.seconds >= 30 * 60) found.push(c.t('dormiu ', 'you slept ') + span(Math.round((base.seconds - night.seconds) / 60), c) + c.t(' a menos que o seu normal', ' less than usual'));
    short('deep', 'sono profundo de ', 'deep sleep of '); short('rem', 'sono REM de ', 'REM sleep of ');
    if (known(night.awake) && night.awake >= 30 * 60) found.push(c.t('ficou ', 'you were awake for ') + Math.round(night.awake / 60) + c.t(' minutos acordado', ' minutes'));
    const hrv = ((input.health.series && input.health.series.hrv) || []).filter(r => r && r.date === night.date && known(r.hrv) && known(r.balancedLow)).pop();
    if (hrv && hrv.hrv < hrv.balancedLow) found.push(c.t('HRV de ', 'HRV of ') + Math.round(hrv.hrv) + c.t(' ms, abaixo da sua faixa', ' ms, below your range'));
    const day = night.date === today && !q.dated ? '' : c.t(' (noite de ', ' (night of ') + shortDate(night.date, c) + ')';
    if (!found.length) return kept(result('sleep', c, c.t('Nada fora do normal nos dados do sono', 'Nothing unusual in the sleep data') + day + c.sir + c.t('. O Garmin não mostra a causa.', '. Garmin does not show the cause.')));
    return kept(result('sleep', c, c.t('O que chama a atenção no Garmin', 'What stands out in Garmin') + day + ': ' + found.join('; ') + c.t('. São medidas do relógio, não um diagnóstico.', '. These are watch readings, not a diagnosis.')));
  }
  function recovery(input) {
    const c = ctx(input.lang, input.sir), h = input.health, stop = noHealth(h, c); if (stop) return stop;
    const s = h.summary, today = D.dateKey(new Date(input.now)), parts = [], lastDaily = k => ((h.series && h.series.daily) || []).filter(r => r && known(r[k])).pop(), hrv = ((h.series && h.series.hrv) || []).filter(r => r && known(r.hrv)).pop();
    // Each figure with its own day; one whose day Garmin did not say is marked too.
    const dated = r => !r || !D.parseKey(r.date) ? c.t(' (data não informada)', ' (date not given)') : r.date !== today ? c.t(' (de ', ' (from ') + shortDate(r.date, c) + ')' : '';
    const own = (k, v) => { const r = lastDaily(k); return dated(r && r[k] === v ? r : null); };
    if (known(s.bodyBattery)) parts.push('Body Battery ' + s.bodyBattery + own('bodyBattery', s.bodyBattery));
    if (hrv) parts.push('HRV ' + Math.round(hrv.hrv) + ' ms' + (known(hrv.balancedLow) && known(hrv.balancedUpper) ? hrv.hrv < hrv.balancedLow ? c.t(', abaixo da sua faixa', ', below your range') : hrv.hrv > hrv.balancedUpper ? c.t(', acima da sua faixa', ', above your range') : c.t(', dentro da sua faixa', ', within your range') : '') + dated(hrv));
    if (known(s.restingHr)) parts.push(c.t('FC em repouso ', 'resting heart rate ') + Math.round(s.restingHr) + own('restingHr', s.restingHr));
    if (!parts.length) return result('sleep', c, c.t('O Garmin respondeu sem esses dados', 'Garmin answered without those figures') + c.sir + '.');
    return result('sleep', c, parts.join('; ') + '.');
  }
  // Only what was measured today may weigh on advice for today. null when it is not enough:
  // last night's sleep, and at least one of HRV, resting heart rate or Body Battery.
  function todayOnly(h, now) {
    const today = D.dateKey(new Date(now)), row = k => ((h && h.series && h.series[k]) || []).find(r => r && r.date === today) || {}, day = row('daily'), night = row('sleep'), hrv = row('hrv');
    const s = { bodyBattery: day.bodyBattery, restingHr: day.restingHr, hrvMs: hrv.hrv, sleepSeconds: night.seconds, sleepScore: night.score };
    for (const k in s) if (!known(s[k])) s[k] = null;
    return s.sleepSeconds && [s.hrvMs, s.restingHr, s.bodyBattery].some(known) ? s : null;
  }
  // The training agent's own verdict (verdict() over todayOnly, in input.verdict), in plain
  // words, with its reservations and the figures behind it.
  function train(input) {
    const c = ctx(input.lang, input.sir), h = input.health, stop = noHealth(h, c); if (stop) return stop;
    const s = todayOnly(h, input.now), v = input.verdict;
    if (v && v.pain) return result('sleep', c, c.t('Suas notas falam de dor ou doença, então não recomendo treinar forte', 'Your notes mention pain or illness, so I do not recommend a hard session') + c.sir + c.t('. Fale com o seu treinador antes e, se continuar, procure um profissional. Não sou médico.', '. Talk to your coach first and, if it goes on, see a professional. I am not a doctor.'));
    if (!s || !v || v.band === 'unknown' || !['train', 'modify', 'rest'].includes(v.verdict)) return result('sleep', c, c.t('Ainda não tenho dados suficientes de hoje do Garmin, então não dá para dizer', 'I do not have enough Garmin data of today yet, so I cannot say') + c.sir + '.');
    const planned = v.coach && v.coach !== 'none', line = v.coach === 'rest' ? c.t('O plano do seu treinador para hoje é descanso', 'Your coach has today as rest')
      : { train: c.t('Os dados de hoje não mostram nada contra', 'Nothing in the data of today speaks against it'), modify: c.t('Melhor aliviar o treino hoje', 'Better to ease off today'), rest: c.t('Melhor descansar hoje', 'Better to rest today') }[v.verdict];
    const parts = [c.t('sono ', 'sleep ') + hours(s.sleepSeconds) + (known(s.sleepScore) ? c.t(', nota ', ', score ') + s.sleepScore : '')];
    if (known(s.hrvMs)) parts.push('HRV ' + Math.round(s.hrvMs) + ' ms'); if (known(s.restingHr)) parts.push(c.t('FC em repouso ', 'resting heart rate ') + Math.round(s.restingHr)); if (known(s.bodyBattery)) parts.push('Body Battery ' + s.bodyBattery);
    const lacks = [[s.hrvMs, 'HRV'], [s.restingHr, c.t('FC em repouso', 'resting heart rate')], [s.bodyBattery, 'Body Battery']].filter(([x]) => !known(x)).map(x => x[1]);
    return result('sleep', c, line + c.sir + c.t('. Hoje: ', '. Today: ') + parts.join('; ') + '.' + (lacks.length ? c.t(' Sem leitura de hoje: ', ' No reading today: ') + lacks.join(', ') + '.' : '') +
      (v.conflict ? c.t(' O plano do treinador pede mais que isso: a decisão é dele.', ' The coach planned more than that: it is his call.') : planned ? '' : c.t(' Não encontrei o treino de hoje nas suas notas.', ' I did not find the session of today in your notes.')) +
      c.t(' O plano do seu treinador vem primeiro. Isto não é avaliação médica.', ' The plan of your coach comes first. This is not a medical assessment.'));
  }

  const verdictOf = (p, c) => p >= 60 ? c.t('Sim, deve chover ', 'Yes, rain is likely ') : p >= 30 ? c.t('Pode chover ', 'It may rain ') : c.t('Não deve chover ', 'Rain is unlikely ');
  const staleOf = (w, now, c) => !known(w.fetchedAt) ? c.t(' Não sei de quando é esta previsão.', ' I do not know when this forecast is from.') : now - w.fetchedAt > 3 * 3600000 ? c.t(' É uma previsão antiga, ', ' This is an older forecast, ') + stamp(w.fetchedAt, c) + '.' : '';
  // The forecast is written in the clock of its place, which may not be the one of this Mac.
  function clockAt(now, zone) {
    const d = new Date(now); if (!zone) return { key: D.dateKey(d), hour: d.getHours() };
    try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value])); return { key: p.year + '-' + p.month + '-' + p.day, hour: Number(p.hour) }; }
    catch { return { key: D.dateKey(d), hour: d.getHours() }; }
  }
  const NAMED = { morning: [' de manhã', ' in the morning'], afternoon: [' à tarde', ' in the afternoon'], evening: [' à noite', ' in the evening'] };
  function weather(q, input) {
    const c = ctx(input.lang, input.sir), w = input.weather, no = (pt, en) => result('weather', c, c.t(pt, en) + c.sir + '.');
    if (w && w.configured === false) return no('O local do clima ainda não está configurado', 'The weather location is not configured yet');
    if (!w || w.failed || !(w.daily || []).length) return no('Não consegui ler a previsão agora', 'I could not read the forecast just now');
    const here = clockAt(input.now, w.timeZone), date = D.parseKey(here.key); date.setDate(date.getDate() + q.day.offset);
    const key = D.dateKey(date), today = q.day.offset === 0, [from, to] = HOURS[q.part] || [0, 24], when = dayName(q.day, c) + (q.part ? c.t(...NAMED[q.part]) : ''), old = staleOf(w, input.now, c);
    if (today && here.hour >= to) return no('Esse período de hoje já passou', 'That part of today is over');
    // Only the hours still to come: rain that already fell does not answer "vai chover?".
    const start = today ? Math.max(from, here.hour) : from, hourOf = h => Number(String(h.time).slice(11, 13));
    const rows = (w.hourly || []).filter(h => h && String(h.time).slice(0, 10) === key && hourOf(h) >= start && hourOf(h) < to && known(h.rainProb));
    const d = w.daily.find(x => x && x.date === key), temp = !q.part && d && known(d.minC) && known(d.maxC) ? c.t(' No dia, de ', ' Over the day, from ') + Math.round(d.minC) + c.t(' a ', ' to ') + Math.round(d.maxC) + c.t(' graus.', ' degrees.') : '';
    if (rows.length) {
      const top = rows.reduce((a, b) => b.rainProb > a.rainProb ? b : a), span = today && start > from ? c.t(' daqui até ', ' from now until ') + (to === 24 ? c.t('a meia-noite', 'midnight') : to + 'h') : '', part = new Set(rows.map(hourOf)).size < to - start;
      return result('weather', c, verdictOf(top.rainProb, c) + when + (span ? ',' + span : '') + c.sir + c.t(': chance de até ', ': up to a ') + top.rainProb + c.t('%', '% chance') + (top.rainProb >= 30 ? c.t(', maior às ', ', highest at ') + top.time.slice(11, 16) : '') + '.' +
        (part ? c.t(' Só tenho a previsão de parte dessas horas.', ' I only have the forecast for some of those hours.') : '') + temp + old);
    }
    if (q.part || !d || !known(d.rainProb)) return result('weather', c, c.t('Não tenho a previsão ', 'I have no forecast ') + (q.part ? c.t('por hora ', 'by the hour ') : '') + when + c.sir + '.' + old);
    return result('weather', c, verdictOf(d.rainProb, c) + when + c.sir + c.t(': chance de ', ': a ') + d.rainProb + c.t('%', '% chance') + (today ? c.t(' no dia inteiro, contando as horas que já passaram', ' over the whole day, including the hours already gone') : '') + '.' + temp + old);
  }

  function mail(q, input) {
    const c = ctx(input.lang, input.sir), m = input.mail;
    if (!m || m.connected === false) return result('mail', c, c.t('O Gmail não está conectado', 'Gmail is not connected') + c.sir + c.t('. Conecte em Settings.', '. Connect it in Settings.'));
    if (!m.ok) return result('mail', c, c.t('Não consegui ler o Gmail agora', 'I could not read Gmail just now') + c.sir + c.t(', então não sei se há mensagens novas.', ', so I do not know whether there is anything new.'));
    const rows = m.important || [], n = known(m.importantCount) ? m.importantCount : rows.length, rest = Math.max(0, (m.unread || 0) - n);
    // Gmail's own mark is all there is: it says neither what is urgent nor what waits for a reply.
    const limit = q.about === 'urgent' ? c.t(' O Gmail não me diz o que é urgente, só o que ele marcou como importante.', ' Gmail does not tell me what is urgent, only what it marked important.')
      : q.about === 'reply' ? c.t(' Não sei quais esperam uma resposta sua, só quais não foram lidos.', ' I do not know which ones wait for your reply, only which are unread.') : '';
    const others = (rest ? ' ' + c.t('Há mais ', 'There are ') + rest + c.t(rest === 1 ? ' não lido dos últimos dois dias.' : ' não lidos dos últimos dois dias.', ' more unread from the last two days.') : '') + limit + c.t(' Promoções e redes sociais ficam de fora.', ' Promotions and social mail are left out.');
    if (!n) return result('mail', c, c.t('Nenhum não lido com a marca de importante ou estrela nos últimos três dias', 'Nothing unread marked important or starred in the last three days') + c.sir + '.' + others);
    const head = n + c.t(n === 1 ? ' e-mail não lido com a marca de importante ou estrela' : ' e-mails não lidos com a marca de importante ou estrela', n === 1 ? ' unread email marked important or starred' : ' unread emails marked important or starred') + c.t(', dos últimos três dias', ', from the last three days') + c.sir + '.';
    return result('mail', c, head + '\n' + rows.map(r => '• ' + (r.from || c.t('remetente desconhecido', 'unknown sender')) + ': ' + (r.subject || c.t('sem assunto', 'no subject'))).join('\n') + (n > rows.length ? '\n' + c.t('Mostro os ', 'Showing the ') + rows.length + c.t(' mais recentes.', ' newest.') : '') + '\n' + others.trim(),
      head + c.t(' Os detalhes estão na tela.', ' The details are on the screen.') + others);
  }

  // Where the answer came from, on the screen only.
  function origin(q, input, c) {
    if (q.type === 'agenda' || q.type === 'next') return c.t('Fonte: calendário e lembretes do JARVIS', 'Source: JARVIS calendar and reminders') + (['ok', 'stale'].includes(input.google && input.google.state) ? ', Google Calendar' : '');
    if (q.type === 'weather') return input.weather && input.weather.configured && (input.weather.daily || []).length ? c.t('Fonte: Open-Meteo', 'Source: Open-Meteo') + (input.weather.place ? ', ' + input.weather.place : '') : '';
    if (q.type === 'mail') return input.mail && input.mail.ok ? c.t('Fonte: Gmail, só leitura', 'Source: Gmail, read-only') + (known(input.mail.checkedAt) ? c.t(', lido ', ', read ') + stamp(input.mail.checkedAt, c).replace(/^(?:de|of) /, '') : '') : '';
    return input.health && input.health.summary ? c.t('Fonte: Garmin', 'Source: Garmin') : '';
  }
  function answer(q, input) {
    const a = pick(q, input), from = origin(q, input, ctx(input.lang));
    // Only the forecast is public. The rest is his.
    return { ...a, private: q.type !== 'weather', show: a.show + (from ? '\n_' + from + '_' : '') };
  }
  function pick(q, input) {
    switch (q.type) {
      case 'agenda': return agenda(q.day, input);
      case 'next': return next(input);
      case 'sleep': return sleep(q, input);
      case 'why': return why(q, input);
      case 'recovery': return recovery(input);
      case 'train': return train(input);
      case 'weather': return weather(q, input);
      case 'mail': return mail(q, input);
    }
  }
  const api = { read, current, answer, gather, todayOnly };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisDayAnswers = api;
})(typeof window !== 'undefined' ? window : globalThis);
