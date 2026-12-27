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
  const NIGHT = '(?: (?:hoje|ontem|(?:n?est[ae]|n?ess[ae]|de|a) noite|(?:a )?noite passada|last night|tonight|today))?';
  const SLEEP = new RegExp(`^(?:como (?:e que )?(?:eu )?dormi|como foi (?:o )?(?:meu |a minha )?(?:sono|noite)(?: de sono)?|(?:eu )?dormi bem|quanto(?: tempo)? (?:e que )?(?:eu )?dormi|quantas horas (?:eu )?dormi|how did i sleep|how was my sleep|did i sleep well|how (?:long|much) did i sleep)${NIGHT}$`);
  const BODY = /^(?:como (?:esta|ta) (?:a )?(?:minha )?recuperacao(?: hoje)?|(?:eu )?(?:estou|to) recuperado(?: hoje)?|qual (?:e )?(?:o )?(?:meu )?(?:body battery|hrv)(?: hoje| agora)?|how is my recovery(?: today)?|am i recovered(?: today)?|what(?: s| is) my (?:body battery|hrv)(?: today)?)$/;
  const WHY_NIGHT = /^(?:e )?(?:por que|porque|pq) (?:e que )?(?:eu )?(?:dormi (?:tao )?(?:mal|pouco)|(?:estou|to) (?:tao )?cansad[oa])(?: hoje| assim)?$|^why (?:did i sleep (?:so )?(?:badly|poorly|little)|am i (?:so )?tired)(?: today)?$/;
  const WHY = /^(?:e )?(?:por que|porque|pq)(?: (?:isso|sera|foi assim|assim))?$|^(?:and )?why(?: (?:is that|so))?$/;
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
  // after: what the last answer was about ('sleep'), for a bare "e por que isso?".
  function read(text, now, after) {
    const raw = String(text || ''); if (raw.length > 120) return null;
    const t = plain(raw).replace(/^(?:(?:hey|ei|oi|ola|ok) )?jarvis /, '').replace(/^(?:me (?:diz|diga|fala|fale) )/, '').replace(/^e (?=(?:o )?que |vai )/, '').replace(/ (?:jarvis|por favor|please|senhor|sir)$/, '');
    for (const r of AGENDA) { const m = r.exec(t); if (m) return { type: 'agenda', day: dayOf(m[1], now) }; }
    if (NEXT.test(t)) return { type: 'next' };
    if (SLEEP.test(t)) return { type: 'sleep' };
    if (BODY.test(t)) return { type: 'recovery' };
    if (TRAIN.test(t)) return { type: 'train' };
    if (WHY_NIGHT.test(t) || (after === 'sleep' && WHY.test(t))) return { type: 'why' };
    const rain = RAIN.exec(t) || SKY.exec(t);
    if (rain) { const day = dayOf(rain[1], now); return day.week ? null : { type: 'weather', day, part: PARTS[rain[2]] || '' }; }
    return MAIL.test(t) ? { type: 'mail' } : null;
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
    return CURRENT.some(r => r.test(t)) ? { type: 'research', query: clean, web: true } : null;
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
  const KEEP = { agenda: ['Respondi sobre a agenda. Os dados ficaram só na tela.', 'I answered about the calendar. The data stayed on the screen only.'],
    sleep: ['Respondi sobre o sono e a recuperação, com os dados do Garmin. Os números ficaram só na tela.', 'I answered about sleep and recovery from Garmin. The figures stayed on the screen only.'],
    mail: ['Respondi sobre os e-mails. Os dados ficaram só na tela.', 'I answered about the email. The data stayed on the screen only.'] };
  const result = (kind, c, show, say) => ({ kind, show, say: say || show.replace(/\n[\s\S]*/, ''), keep: KEEP[kind] ? c.t(...KEEP[kind]) : show });

  function agenda(day, input) {
    const c = ctx(input.lang, input.sir), rows = gather(input.sources), now = new Date(input.now), today = D.dateKey(now), clock = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const all = rows.filter(r => r.date >= day.from && r.date <= day.to), left = all.filter(r => r.date > today || !r.time || r.time >= clock);
    const when = dayName(day, c), gap = doubt(input.google, c), tail = gap ? ' ' + gap : '';
    if (!all.length) return result('agenda', c, c.t('Nada registrado ', 'Nothing recorded ') + when + c.sir + '.' + tail);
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
    const r = gather(input.sources).find(x => !x.reminder && (x.date > today || (x.date === today && x.time && x.time >= clock))), gap = doubt(input.google, c), tail = gap ? ' ' + gap : '';
    if (!r) return result('agenda', c, c.t('Nenhum compromisso registrado daqui para a frente', 'Nothing recorded from now on') + c.sir + '.' + tail);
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
  function sleep(input) {
    const c = ctx(input.lang, input.sir), stop = noHealth(input.health, c); if (stop) return stop;
    const rows = nights(input.health), want = D.dateKey(new Date(input.now)), night = rows.filter(r => r.date <= want).pop();
    if (!night) return result('sleep', c, c.t('O Garmin ainda não tem registro de sono', 'Garmin has no sleep on record yet') + c.sir + '.');
    const old = night.date !== want, lead = old ? c.t('A última noite ainda não chegou do Garmin. A mais recente é de ', 'Last night has not arrived from Garmin yet. The latest is from ') + shortDate(night.date, c) + ': ' : c.t('Na última noite você dormiu ', 'Last night you slept ');
    const score = known(night.score) ? c.t(', nota ', ', score ') + night.score + c.t(' de 100', ' out of 100') : '', base = usual(rows, night);
    const than = say => {
    if (!base) return ''; const diff = Math.round((night.seconds - base.seconds) / 60); return ' ' + (Math.abs(diff) < 15 ? c.t('É o seu normal das últimas ', 'That is your usual over the last ') + base.n + c.t(' noites.', ' nights.')
      : say(Math.abs(diff)) + ' ' + (diff > 0 ? c.t('a mais', 'more') : c.t('a menos', 'less')) + c.t(' que a média das últimas ', ' than the average of the last ') + base.n + c.t(' noites.', ' nights.')); };
    return result('sleep', c, lead + hours(night.seconds) + score + '.' + than(m => span(m, c)), lead + aloud(night.seconds, c) + score + '.' + than(m => aloud(m * 60, c)));
  }
  // Facts only: what in last night's record stands out. It is never a diagnosis.
  function why(input) {
    const c = ctx(input.lang, input.sir), stop = noHealth(input.health, c); if (stop) return stop;
    const today = D.dateKey(new Date(input.now)), rows = nights(input.health), night = rows.filter(r => r.date <= today).pop();
    if (!night) return result('sleep', c, c.t('O Garmin ainda não tem registro de sono', 'Garmin has no sleep on record yet') + c.sir + '.');
    const found = [], base = usual(rows, night), short = (k, a, b) => { const ideal = night.ideal && night.ideal[k]; if (ideal && known(night[k]) && night[k] < ideal[0]) found.push(c.t(a, b) + Math.round(night[k] / 60) + c.t(' minutos, abaixo dos ', ' minutes, below the ') + Math.round(ideal[0] / 60) + c.t(' indicados', ' suggested')); };
    if (base && base.seconds - night.seconds >= 30 * 60) found.push(c.t('dormiu ', 'you slept ') + span(Math.round((base.seconds - night.seconds) / 60), c) + c.t(' a menos que o seu normal', ' less than usual'));
    short('deep', 'sono profundo de ', 'deep sleep of '); short('rem', 'sono REM de ', 'REM sleep of ');
    if (known(night.awake) && night.awake >= 30 * 60) found.push(c.t('ficou ', 'you were awake for ') + Math.round(night.awake / 60) + c.t(' minutos acordado', ' minutes'));
    const hrv = ((input.health.series && input.health.series.hrv) || []).filter(r => r && r.date === night.date && known(r.hrv) && known(r.balancedLow)).pop();
    if (hrv && hrv.hrv < hrv.balancedLow) found.push(c.t('HRV de ', 'HRV of ') + Math.round(hrv.hrv) + c.t(' ms, abaixo da sua faixa', ' ms, below your range'));
    const day = night.date === today ? '' : c.t(' (noite de ', ' (night of ') + shortDate(night.date, c) + ')';
    if (!found.length) return result('sleep', c, c.t('Nada fora do normal nos dados do sono', 'Nothing unusual in the sleep data') + day + c.sir + c.t('. O Garmin não mostra a causa.', '. Garmin does not show the cause.'));
    return result('sleep', c, c.t('O que chama a atenção no Garmin', 'What stands out in Garmin') + day + ': ' + found.join('; ') + c.t('. São medidas do relógio, não um diagnóstico.', '. These are watch readings, not a diagnosis.'));
  }
  function recovery(input) {
    const c = ctx(input.lang, input.sir), h = input.health, stop = noHealth(h, c); if (stop) return stop;
    const s = h.summary, today = D.dateKey(new Date(input.now)), parts = [], hrv = ((h.series && h.series.hrv) || []).filter(r => r && known(r.hrv)).pop();
    const dated = r => r && r.date && r.date !== today ? c.t(' (de ', ' (from ') + shortDate(r.date, c) + ')' : '';
    if (known(s.bodyBattery)) parts.push('Body Battery ' + s.bodyBattery);
    if (hrv) parts.push('HRV ' + Math.round(hrv.hrv) + ' ms' + (known(hrv.balancedLow) && known(hrv.balancedUpper) ? hrv.hrv < hrv.balancedLow ? c.t(', abaixo da sua faixa', ', below your range') : hrv.hrv > hrv.balancedUpper ? c.t(', acima da sua faixa', ', above your range') : c.t(', dentro da sua faixa', ', within your range') : '') + dated(hrv));
    if (known(s.restingHr)) parts.push(c.t('FC em repouso ', 'resting heart rate ') + Math.round(s.restingHr));
    if (!parts.length) return result('sleep', c, c.t('O Garmin respondeu sem esses dados', 'Garmin answered without those figures') + c.sir + '.');
    return result('sleep', c, parts.join('; ') + '.');
  }
  // The training agent's own verdict, in plain words and with the figures behind it. Without
  // a reading of today there is no advice.
  function train(input) {
    const c = ctx(input.lang, input.sir), h = input.health, stop = noHealth(h, c); if (stop) return stop;
    const today = D.dateKey(new Date(input.now)), fresh = nights(h).some(r => r.date === today) || ((h.series && h.series.hrv) || []).some(r => r && r.date === today && known(r.hrv));
    if (!fresh || !['train', 'modify', 'rest'].includes(h.call)) return result('sleep', c, c.t('Ainda não tenho os dados de hoje do Garmin, então não dá para dizer', 'I do not have the Garmin data of today yet, so I cannot say') + c.sir + '.');
    const line = { train: c.t('Os dados de hoje não mostram nada contra', 'Nothing in the data of today speaks against it'), modify: c.t('Melhor aliviar o treino hoje', 'Better to ease off today'), rest: c.t('Melhor descansar hoje', 'Better to rest today') }[h.call];
    return result('sleep', c, line + c.sir + '. ' + recovery(input).show + c.t(' O plano do seu treinador vem primeiro.', ' The plan of your coach comes first.'));
  }

  const verdictOf = (p, c) => p >= 60 ? c.t('Sim, deve chover ', 'Yes, rain is likely ') : p >= 30 ? c.t('Pode chover ', 'It may rain ') : c.t('Não deve chover ', 'Rain is unlikely ');
  const staleOf = (w, now, c) => known(w.fetchedAt) && now - w.fetchedAt > 3 * 3600000 ? c.t(' É uma previsão antiga, salva antes.', ' This is an older, saved forecast.') : '';
  // A part of the day needs its own hours: the figure of the whole day would answer another question.
  function window(day, w, [from, to], when, c, now) {
    const today = D.dateKey(new Date(now)) === day.from;
    if (today && new Date(now).getHours() >= to) return result('weather', c, c.t('Esse período de hoje já passou', 'That part of today is over') + c.sir + '.');
    const rows = (w.hourly || []).filter(h => { const n = Number(String(h && h.time).slice(11, 13)); return h && String(h.time).slice(0, 10) === day.from && n >= from && n < to && known(h.rainProb); });
    if (!rows.length) return result('weather', c, c.t('Não tenho a previsão por hora ', 'I have no hourly forecast ') + when + c.sir + '.');
    const top = rows.reduce((a, b) => b.rainProb > a.rainProb ? b : a);
    return result('weather', c, verdictOf(top.rainProb, c) + when + c.sir + c.t(': chance de até ', ': up to a ') + top.rainProb + c.t('%', '% chance') + (top.rainProb >= 30 ? c.t(', maior às ', ', highest at ') + top.time.slice(11, 16) : '') + '.' + staleOf(w, now, c));
  }
  function weather(day, input, part) {
    const c = ctx(input.lang, input.sir), w = input.weather;
    if (!w || !w.configured) return result('weather', c, c.t('O local do clima ainda não está configurado', 'The weather location is not configured yet') + c.sir + '.');
    const d = (w.daily || []).find(x => x && x.date === day.from), at = part ? { morning: c.t(' de manhã', ' in the morning'), afternoon: c.t(' à tarde', ' in the afternoon'), evening: c.t(' à noite', ' in the evening') }[part] : '', when = dayName(day, c) + at;
    if (part) return window(day, w, HOURS[part], when, c, input.now);
    if (!d || !known(d.rainProb)) return result('weather', c, c.t('Não tenho a previsão ', 'I have no forecast ') + when + c.t(' agora', ' right now') + c.sir + '.');
    const p = d.rainProb, verdict = verdictOf(p, c);
    // The hours only when they were forecast for that day and are still to come.
    const wet = p >= 30 ? (w.hourly || []).filter(h => h && String(h.time).slice(0, 10) === day.from && known(h.rainProb) && h.rainProb >= 50)[0] : null;
    return result('weather', c, verdict + when + c.sir + c.t(': chance de ', ': a ') + p + c.t('%', '% chance') + (wet ? c.t(', mais provável a partir das ', ', most likely from ') + wet.time.slice(11, 16) : '') + '.' +
      (known(d.minC) && known(d.maxC) ? c.t(' De ', ' From ') + Math.round(d.minC) + c.t(' a ', ' to ') + Math.round(d.maxC) + c.t(' graus.', ' degrees.') : '') + staleOf(w, input.now, c));
  }

  function mail(input) {
    const c = ctx(input.lang, input.sir), m = input.mail;
    if (!m || m.connected === false) return result('mail', c, c.t('O Gmail não está conectado', 'Gmail is not connected') + c.sir + c.t('. Conecte em Settings.', '. Connect it in Settings.'));
    if (!m.ok) return result('mail', c, c.t('Não consegui ler o Gmail agora', 'I could not read Gmail just now') + c.sir + c.t(', então não sei se há mensagens novas.', ', so I do not know whether there is anything new.'));
    const rows = m.important || [], n = known(m.importantCount) ? m.importantCount : rows.length, rest = Math.max(0, (m.unread || 0) - n);
    const others = rest ? ' ' + c.t('Há mais ', 'There are ') + rest + c.t(rest === 1 ? ' não lido dos últimos dois dias.' : ' não lidos dos últimos dois dias.', ' more unread from the last two days.') : '';
    if (!n) return result('mail', c, c.t('Nenhum e-mail marcado como importante', 'No email marked important') + c.sir + '.' + others);
    const head = n + c.t(n === 1 ? ' e-mail importante não lido' : ' e-mails importantes não lidos', n === 1 ? ' important unread email' : ' important unread emails') + c.sir + '.';
    return result('mail', c, head + '\n' + rows.map(r => '• ' + (r.from || c.t('remetente desconhecido', 'unknown sender')) + ': ' + (r.subject || c.t('sem assunto', 'no subject'))).join('\n') + (others ? '\n' + others.trim() : ''),
      head + c.t(' Os detalhes estão na tela.', ' The details are on the screen.') + others);
  }

  // Where the answer came from, on the screen only.
  function origin(q, input, c) {
    if (q.type === 'agenda' || q.type === 'next') return c.t('Fonte: calendário e lembretes do JARVIS', 'Source: JARVIS calendar and reminders') + (['ok', 'stale'].includes(input.google && input.google.state) ? ', Google Calendar' : '');
    if (q.type === 'weather') return input.weather && input.weather.configured && (input.weather.daily || []).length ? c.t('Fonte: Open-Meteo', 'Source: Open-Meteo') + (input.weather.place ? ', ' + input.weather.place : '') : '';
    if (q.type === 'mail') return input.mail && input.mail.ok ? c.t('Fonte: Gmail, só leitura', 'Source: Gmail, read-only') : '';
    return input.health && input.health.summary ? c.t('Fonte: Garmin', 'Source: Garmin') : '';
  }
  function answer(q, input) {
    const a = pick(q, input), from = origin(q, input, ctx(input.lang));
    return { ...a, show: a.show + (from ? '\n_' + from + '_' : '') };
  }
  function pick(q, input) {
    switch (q.type) {
      case 'agenda': return agenda(q.day, input);
      case 'next': return next(input);
      case 'sleep': return sleep(input);
      case 'why': return why(input);
      case 'recovery': return recovery(input);
      case 'train': return train(input);
      case 'weather': return weather(q.day, input, q.part);
      case 'mail': return mail(input);
    }
  }
  const api = { read, current, answer, gather };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisDayAnswers = api;
})(typeof window !== 'undefined' ? window : globalThis);
