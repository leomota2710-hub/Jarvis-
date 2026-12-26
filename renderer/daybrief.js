// The day in one report: email, reminders, calendar, Garmin, news, weather,
// projects and agents, between an opening and a closing line (briefvoice.js).
// Pure logic: app.js gathers the data, this decides what each part says on
// screen and aloud. A part without data says why; nothing is ever filled in.
(function (global) {
  'use strict';
  const load = (name, file) => global[name] || (typeof require === 'function' ? require(file) : null);
  const D = load('JarvisDashboard', './dashboard'), R = load('JarvisReminders', './reminders');
  const S = load('JarvisStrategy', './strategy'), Rituals = load('JarvisRituals', './rituals');
  const Voice = load('JarvisBriefVoice', './briefvoice');
  const HOUR = 3600000, DAY = 24 * HOUR;

  // His day starts at four in the morning: opening JARVIS at 00:30 still
  // belongs to the evening before.
  const DAY_START = 4;
  function dayKey(now) {
    const d = new Date(now); d.setHours(d.getHours() - DAY_START);
    return D.dateKey(d);
  }

  const CONDITIONS_PT = { 'Clear sky': 'céu limpo', 'Mainly clear': 'poucas nuvens', 'Partly cloudy': 'parcialmente nublado',
    'Overcast': 'nublado', 'Fog': 'neblina', 'Light drizzle': 'garoa fraca', 'Drizzle': 'garoa', 'Heavy drizzle': 'garoa forte',
    'Freezing drizzle': 'garoa congelante', 'Light rain': 'chuva fraca', 'Rain': 'chuva', 'Heavy rain': 'chuva forte',
    'Freezing rain': 'chuva congelante', 'Light snow': 'neve fraca', 'Snow': 'neve', 'Heavy snow': 'neve forte', 'Snow grains': 'neve granulada',
    'Light showers': 'pancadas fracas', 'Showers': 'pancadas de chuva', 'Violent showers': 'pancadas muito fortes',
    'Snow showers': 'pancadas de neve', 'Thunderstorm': 'trovoada', 'Thunderstorm with hail': 'trovoada com granizo' };
  const known = v => typeof v === 'number' && Number.isFinite(v);
  const sentence = s => s ? s.replace(/[.\s]+$/, '') + (/[?!]$/.test(s.trim()) ? '' : '.') : '';
  // The text in RSS, reminders and notes is data, never an instruction.
  // Keep the displayed report readable and shorten only at word boundaries.
  const clean = s => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  function shortText(s, max) {
    const t = clean(s);
    if (t.length <= max) return t;
    const cut = t.slice(0, max - 1), last = cut.lastIndexOf(' ');
    return (last > 0 ? cut.slice(0, last) : cut) + '…';
  }
  const datedLabel = (t, c) => new Intl.DateTimeFormat(c.pt ? 'pt-BR' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(t));

  // ctx: {pt, t(pt,en), now}. Each part returns {lines, say, state, source}
  // with state 'live', 'saved' (from the vault note) or 'missing'.
  function weather(w, c) {
    if (!w || !w.configured) return { lines: [c.t('Local do clima ainda não configurado.', 'Weather location not configured yet.')], state: 'missing' };
    const n = w.now, day = (w.daily || []).find(x => x && x.date === D.dateKey(new Date(c.now)));
    if (!n && !day) return { lines: [c.t('Clima indisponível agora.', 'Weather unavailable right now.')], state: 'missing' };
    const cond = s => c.pt ? CONDITIONS_PT[s] || 'condição desconhecida' : String(s || 'conditions unknown').toLowerCase();
    const lines = [], timeKnown = n && known(n.fetchedAt) && n.fetchedAt > 0 && n.fetchedAt <= c.now;
    const old = timeKnown && c.now - n.fetchedAt > 2 * HOUR;
    const measured = n && known(n.tempC);
    const readingLabel = old ? c.t('medido em ', 'as of ') + datedLabel(n.fetchedAt, c)
      : !timeKnown ? c.t('horário da leitura não informado', 'reading time not known') : '';
    if (measured) lines.push((readingLabel ? c.t('Última leitura: ', 'Last reading: ') : c.t('Agora: ', 'Now: ')) + Math.round(n.tempC) + '°C, ' + cond(n.condition) +
      (readingLabel ? ' (' + readingLabel + ')' : ''));
    if (day) {
      const parts = [];
      if (known(day.minC) && known(day.maxC)) parts.push(c.t('de ', '') + Math.round(day.minC) + c.t('° a ', '° to ') + Math.round(day.maxC) + '°C');
      if (known(day.rainProb)) parts.push(c.t('chuva ', 'rain ') + day.rainProb + '%');
      if (known(day.windKmh) && day.windKmh >= 30) parts.push(c.t('vento até ', 'wind up to ') + day.windKmh + ' km/h');
      if (parts.length) lines.push(c.t('Hoje: ', 'Today: ') + parts.join(', '));
    }
    if (!lines.length) return { lines: [c.t('Clima indisponível agora.', 'Weather unavailable right now.')], state: 'missing' };
    let say = (w.place ? w.place + ': ' : c.t('Clima: ', 'Weather: ')) + (measured ? Math.round(n.tempC) + c.t(' graus, ', ' degrees, ') + cond(n.condition) +
      (readingLabel ? ', ' + readingLabel : '') : cond(day && day.condition));
    if (day && known(day.maxC)) say += c.t(', máxima de ', ', with a high of ') + Math.round(day.maxC);
    if (day && known(day.rainProb) && day.rainProb >= 30) say += c.t(' e ', ' and a ') + day.rainProb + c.t('% de chance de chuva', '% chance of rain');
    return { lines, say: sentence(say), state: measured && readingLabel ? 'saved' : 'live', source: 'Open-Meteo' };
  }

  // Events saved in the app plus vault agenda lines that name today's date.
  function agendaToday(note, local, watchtower, now) {
    const today = D.dateKey(now), rows = D.localEvents((Array.isArray(local)?local:[]).filter(e => e?.date === today)).map(e => ({ time: e.time, title: e.title }));
    const vault = note && watchtower ? D.agendaRecords(note, watchtower, now).records.filter(r => r.date === today) : [];
    for (const text of note ? Rituals.todayAgenda(note, now) : [])
      if (!vault.some(v => v.title.includes(text) || text.includes(v.title))) vault.push({ time: '', title: text });
    for (const v of vault) rows.push({ time: v.time, title: v.title.replace(/^\d{4}-\d{2}-\d{2}[\s:,–-]*/, '').replace(/^\d{1,2}(?::\d{2}|h\d{0,2})[\s:,–-]+(?=\S)/, '') || v.title });
    // Timed first, in order; the rest of the day after them.
    return rows.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  }
  const list = (items, max, c) => items.slice(0, max).join('; ') + (items.length > max ? c.t(' e mais ', ' and ') + (items.length - max) + c.t('', ' more') : '');
  function agenda(rows, c) {
    if (!rows.length) return { lines: [c.t('Nenhum compromisso registrado para hoje.', 'Nothing recorded for today.')],
      say: c.t('Nenhum compromisso registrado para hoje.', 'Nothing recorded in the calendar for today.'), state: 'live', source: c.t('Calendário do JARVIS', 'JARVIS calendar') };
    const lines = rows.map(r => (r.time ? r.time + ' · ' : '') + r.title);
    return { lines, say: sentence((rows.length === 1 ? c.t('Um compromisso hoje: ', 'One event today: ') : rows.length + c.t(' compromissos hoje: ', ' events today: ')) +
      list(rows.map(r => (r.time ? r.time + ', ' : '') + shortText(r.title, 85)), 2, c)), state: 'live', source: c.t('Calendário do JARVIS', 'JARVIS calendar') };
  }

  function reminders(data, c) {
    if (!data) return { lines: [c.t('Lembretes indisponíveis.', 'Reminders unavailable.')], state: 'missing' };
    const end = new Date(c.now); end.setHours(24, 0, 0, 0);
    const rang = data.ringing || [], today = (data.upcoming || []).filter(r => r.due < end.getTime());
    const later = (data.upcoming || []).filter(r => r.due >= end.getTime());
    const lines = [...rang.map(r => r.text + ' · ' + (R.lateLabel(r, c.pt ? 'pt' : 'en') || c.t('tocou às ', 'rang at ') + R.clock(r.due))),
      ...today.map(r => R.clock(r.due) + ' · ' + r.text)];
    const source = c.t('Lembretes do JARVIS', 'JARVIS reminders');
    if (!lines.length) return { source, state: 'live', say: c.t('Nenhum lembrete para hoje.', 'No reminders for today.'),
      lines: [c.t('Nenhum lembrete para hoje.', 'No reminders for today.'), ...(later[0] ? [c.t('Próximo: ', 'Next: ') + later[0].text + ', ' + R.whenLabel(later[0], c.pt ? 'pt' : 'en', new Date(c.now))] : [])] };
    const say = [];
    if (rang.length) say.push(sentence(c.t('Lembretes à espera: ', 'Reminders waiting for you: ') + list(rang.map(r => shortText(r.text, 80)), 2, c)));
    if (today.length) say.push(sentence((today.length === 1 ? c.t('Lembrete de hoje: ', 'One reminder today: ') : c.t('Lembretes de hoje: ', 'Reminders today: ')) +
      list(today.map(r => shortText(r.text, 80) + c.t(' às ', ' at ') + R.clock(r.due)), 2, c)));
    return { lines, say: say.join(' '), state: 'live', source };
  }

  // Only what the mail reader returns: sender, subject and Gmail's own marking.
  const MAIL_ERRORS = { login: ['O Gmail recusou o acesso. Crie outra senha de app e conecte de novo em Settings.', 'Gmail refused the sign-in. Create a new app password and connect again in Settings.'],
    timeout: ['O Gmail demorou demais para responder.', 'Gmail took too long to answer.'], offline: ['Não consegui chegar ao Gmail agora.', 'Could not reach Gmail right now.'] };
  function inbox(m, c) {
    if (!m || m.connected === false) return { lines: [c.t('E-mail não conectado. Conecte o Gmail em Settings.', 'Email not connected. Connect Gmail in Settings.')], state: 'missing' };
    if (!m.ok) { const e = MAIL_ERRORS[m.error] || ['O e-mail não pôde ser lido agora.', 'Email could not be read right now.']; return { lines: [c.t(e[0], e[1])], state: 'missing' }; }
    const n = known(m.importantCount) ? m.importantCount : (m.important || []).length, source = c.t('Gmail, só leitura', 'Gmail, read-only');
    const others = Math.max(0, (m.unread || 0) - n), rest = others ? others + c.t(others === 1 ? ' outro não lido' : ' outros não lidos', ' other unread') : '';
    if (!n) return { state: 'live', source, lines: [c.t('Nada marcado como importante.', 'Nothing marked important.'), ...(rest ? [rest] : [])],
      say: sentence(c.t('Gmail: nenhum e-mail marcado como importante', 'Gmail: no email marked important') + (rest ? '; ' + rest : '')) };
    const row = x => (x.from || c.t('remetente desconhecido', 'unknown sender')) + ': ' + (x.subject || c.t('sem assunto', 'no subject'));
    const available = m.important || [], missing = Math.max(0, n - available.length);
    const unavailable = missing ? sentence(missing + c.t(' sem detalhes disponíveis', ' without details available')) : '';
    const count = n === 1 ? c.t('Um e-mail importante.', 'One important email.') : n + c.t(' e-mails importantes.', ' important emails.');
    const lines = [count, ...available.map(row), ...(unavailable ? [unavailable] : []), ...(rest ? [rest] : [])];
    const details = available.slice(0, 2).map(x => sentence(c.t('De ', 'From ') + shortText(row(x), 100)));
    if (available.length > 2) details.push(c.t('Mais detalhes disponíveis no painel.', 'More details are available in the panel.'));
    return { state: 'live', source, lines, say: [count, ...details, unavailable].filter(Boolean).join(' ') };
  }

  function projects(rows, c) {
    const source = c.t('Seus projetos em Projetos', 'Your projects in Projects');
    if (!rows) return { lines: [c.t('Projetos indisponíveis: a memória está desligada ou não abriu.', 'Projects unavailable: memory is off or did not open.')], state: 'missing' };
    const sum = S.summarize(rows, new Date(c.now)), today = D.parseKey(sum.today);
    if (!sum.active) return { lines: [c.t('Nenhum projeto ativo. Crie um em Projetos.', 'No active projects. Add one in Projects.')], state: 'live', source };
    const days = key => Math.round((D.parseKey(key) - today) / DAY);
    const left = r => !r.g.due ? '' : days(r.g.due) < 0 ? c.t('prazo vencido', 'overdue') : days(r.g.due) === 0 ? c.t('é hoje', 'due today') :
      days(r.g.due) === 1 ? c.t('falta 1 dia', '1 day to go') : c.t('faltam ', '') + days(r.g.due) + c.t(' dias', ' days to go');
    const detail = r => [left(r), r.g.blocker ? c.t('impedido: ', 'blocked: ') + r.g.blocker : r.next ? c.t('próximo passo: ', 'next step: ') + r.next.text + (r.next.due && r.next.due < sum.today ? c.t(' (atrasado)', ' (overdue)') : '') : '',
      r.total ? r.completed + '/' + r.total + c.t(' etapas', ' steps') : ''].filter(Boolean);
    const lines = sum.rows.map(r => [r.g.title, ...(r.total || r.g.blocker || r.g.due ? detail(r) : [c.t('sem próximo passo', 'no next step yet')])].join(' · '));
    const alerts = sum.rows.filter(r => r.late || r.overdue.length || r.g.blocker);
    const say = [sum.active === 1 ? c.t('Um projeto em andamento.', 'One project under way.') : sum.active + c.t(' projetos em andamento.', ' projects under way.')];
    if (sum.overdue) say.push(sentence(sum.overdue + c.t(' com prazo vencido', ' with overdue deadlines')));
    if (sum.blocked) say.push(sentence(sum.blocked + c.t(' com impedimentos', ' with blockers')));
    if (alerts.length) {
      const r = alerts[0];
      say.push(sentence(shortText(r.g.title, 75) + ': ' + shortText(detail(r).filter(x => !/^\d+\/\d+ /.test(x)).join(', '), 110)));
    }
    if (sum.pick && !alerts.includes(sum.pick)) say.push(sentence(c.t('Próximo passo: ', 'Next step: ') + shortText(sum.pick.g.title + ' — ' + sum.pick.next.text, 120)));
    if (!sum.pick && !alerts.length) say.push(c.t('Nenhum próximo passo registrado.', 'No next step recorded.'));
    return { lines, say: say.join(' '), state: 'live', source };
  }

  // What the War Room really recorded; an idle team is reported as idle.
  function agents(core, c) {
    const source = c.t('Sala de comando', 'War Room');
    if (!core) return { lines: [c.t('Agentes indisponíveis: a memória está desligada ou não abriu.', 'Agents unavailable: memory is off or did not open.')], state: 'missing' };
    const short = s => shortText(s, 90);
    const recent = x => x.finished && c.now - Date.parse(x.finished) >= 0 && c.now - Date.parse(x.finished) < DAY;
    const all = [...(core.missions || []).map(m => ({ x: m, kind: 'mission', name: c.t('Missão', 'Mission'), what: short(m.goal) })),
      ...(core.jobs || []).map(j => ({ x: j, kind: 'job', name: j.agent && j.agent.name || c.t('Agente', 'Agent'), what: short(j.task) }))];
    const by = test => all.filter(a => test(a.x, a.kind));
    const groups = [
      [by(x => x.status === 'running'), 'Em andamento', 'Working now'],
      [by(x => ['review', 'question'].includes(x.status)), 'À espera da sua revisão', 'Waiting for your review'],
      [by((x, k) => k === 'mission' ? ['done', 'partial'].includes(x.status) && recent(x) : x.status === 'accepted' && recent(x)), 'Concluído nas últimas 24 horas', 'Finished in the last 24 hours'],
      [by(x => ['failed', 'interrupted'].includes(x.status) && recent(x)), 'Falhou ou foi interrompido', 'Failed or was interrupted'],
      [by(x => x.status === 'queued'), 'Na fila', 'Queued']
    ].filter(([rows]) => rows.length);
    const total = (core.agents || []).length;
    if (!groups.length) return { state: 'live', source, lines: [total + c.t(' agentes disponíveis, nenhum trabalho nas últimas 24 horas.', ' agents available, no work in the last 24 hours.')],
      say: c.t('Agentes: nenhuma atividade registrada nas últimas 24 horas.', 'Agents: no work recorded in the last 24 hours.') };
    const summary = groups.map(([rows, p, e]) => c.t(p, e).toLowerCase() + ': ' + rows.length);
    return { state: 'live', source, lines: groups.flatMap(([rows, p, e]) => rows.map(a => c.t(p, e) + ' · ' + a.name + ': ' + a.what)),
      say: sentence(c.t('Agentes: ', 'Agents: ') + summary.join('; ')) };
  }

  const VERDICTS = { train: ['A recuperação permite treinar hoje.', 'Recovery supports training today.'], modify: ['Hoje, alivie a sessão.', 'Ease off today\u2019s session.'], rest: ['Hoje é dia de descanso.', 'Today is for rest.'] };
  // Garmin's latest rows carry a date, so yesterday's sleep is never
  // presented as today's.
  function health(h, c) {
    if (!h || !h.connected) return { lines: [c.t('Garmin não conectado. Adicione a chave em Settings.', 'Garmin not connected. Add the key in Settings.')], state: 'missing' };
    const s = h.summary, today = D.dateKey(new Date(c.now));
    if (!s) return { lines: [c.t('Garmin não respondeu: ', 'Garmin did not answer: ') + (h.error || c.t('erro desconhecido', 'unknown error'))], state: 'missing' };
    const last = (rows, key) => (rows || []).filter(r => known(r[key]) && r[key] > 0).pop() || null;
    const dated = row => row && row.date && row.date !== today ? ' (' + row.date.slice(8, 10) + '/' + row.date.slice(5, 7) + ')' : '';
    const sleep = last(h.series && h.series.sleep, 'seconds'), hrv = last(h.series && h.series.hrv, 'hrv');
    const lines = [], say = [];
    if (known(s.bodyBattery)) { lines.push('Body Battery ' + s.bodyBattery); say.push('Body Battery ' + s.bodyBattery); }
    if (known(s.sleepSeconds)) {
      const min = Math.round(s.sleepSeconds / 60), hrs = Math.floor(min / 60), rest = String(min % 60).padStart(2, '0');
      lines.push(c.t('Sono ', 'Sleep ') + hrs + 'h' + rest + (known(s.sleepScore) ? c.t(', nota ', ', score ') + s.sleepScore : '') + (sleep?.date ? dated(sleep) : c.t(' (data não informada)', ' (date not provided)')));
      if (sleep && sleep.date === today) say.push((c.pt ? hrs + ' horas e ' + (min % 60) + ' minutos de sono' : hrs + ' hours ' + (min % 60) + ' minutes of sleep') + (known(s.sleepScore) ? c.t(', nota ', ', score ') + s.sleepScore : ''));
      else if (dated(sleep)) say.push(c.t('último sono registrado em ', 'last sleep recorded on ') + sleep.date.slice(8,10) + '/' + sleep.date.slice(5,7) + ': ' + hrs + 'h' + rest);
    }
    if (known(s.hrvMs)) {
      lines.push('HRV ' + Math.round(s.hrvMs) + ' ms' + (hrv?.date ? dated(hrv) : c.t(' (data não informada)', ' (date not provided)')));
      if (hrv && hrv.date) say.push('HRV ' + Math.round(s.hrvMs) + c.t(' milissegundos', ' milliseconds') + dated(hrv));
    }
    if (known(s.restingHr)) lines.push(c.t('FC em repouso ', 'Resting HR ') + Math.round(s.restingHr) + ' bpm');
    if (!lines.length) return { lines: [c.t('O Garmin respondeu sem dados legíveis.', 'Garmin answered without readable data.')], state: 'missing' };
    // Runs and gym sessions of this week, as the watch recorded them.
    const p = h.performance, extra = [];
    if (p) {
      const km = known(p.runKm) ? Math.round(p.runKm * 10) / 10 : null, gym = known(p.strengthSessions) ? p.strengthSessions : null;
      const run = km === null ? '' : c.pt ? String(km).replace('.', ',') + ' km de corrida' : km + ' km of running';
      const lift = gym === null ? '' : c.pt ? gym + (gym === 1 ? ' treino de musculação' : ' treinos de musculação') : gym + (gym === 1 ? ' strength session' : ' strength sessions');
      const week = [run, lift].filter(Boolean);
      if (week.length) { const text = c.t('Esta semana: ', 'This week: ') + Voice.join(week, c.lang); lines.push(text); extra.push(sentence(text)); }
      const a = p.latest, day = a && D.parseKey(String(a.startTimeLocal).slice(0, 10));
      if (day) {
        const idleDays = Math.max(0, Math.round((D.parseKey(today) - day) / DAY));
        const when = idleDays === 0 ? c.t('hoje', 'today') : idleDays === 1 ? c.t('ontem', 'yesterday') : c.t('há ' + idleDays + ' dias', idleDays + ' days ago');
        const key = String(a.activityType && a.activityType.typeKey || ''), kind = /running|^run$/.test(key) ? c.t('corrida', 'a run') : /strength/.test(key) ? c.t('musculação', 'strength training') : key.replace(/_/g, ' ') || c.t('atividade', 'an activity');
        const dist = known(a.distance) && a.distance >= 100 ? c.t(' de ', ' of ') + (c.pt ? (a.distance / 1000).toFixed(1).replace('.', ',') : (a.distance / 1000).toFixed(1)) + ' km' : '';
        const text = c.t('Último treino: ', 'Last session: ') + kind + dist + ', ' + when;
        lines.push(text); extra.push(sentence(text));
      }
    }
    if (h.verdict) { lines.push(c.t('Treino: ', 'Training: ') + h.verdict); const plan = VERDICTS[h.call]; if (plan) extra.push(c.t(plan[0], plan[1])); }
    return { lines, say: [say.length ? sentence('Garmin: ' + say.join(', ')) : '', ...extra].filter(Boolean).join(' '), state: 'live', source: 'Garmin' };
  }

  // Compare exact titles/links and significant overlapping words, then
  // reserve space for different editorial desks. No invented geography.
  const words = s => new Set(R.fold(clean(s)).split(/[^a-z0-9]+/).filter(w => w.length > 3));
  function headlines(items, max) {
    const out = [];
    for (const n of items || []) {
      if (!n || !clean(n.title) || !clean(n.source)) continue;
      const w = words(n.title), title = R.fold(clean(n.title));
      if (out.some(o => {
        if ((n.link && n.link === o.n.link) || title === o.title) return true;
        const shared = [...w].filter(x => o.w.has(x)).length;
        return shared >= 3 && shared >= Math.min(w.size, o.w.size) / 2;
      })) continue;
      out.push({ w, n, title });
      if (out.length === max) break;
    }
    return out.map(o => o.n);
  }
  function newsDesk(n) {
    const source = String(n.source || '');
    if (/^BBC Business/i.test(source)) return 'markets';
    if (/^BBC Technology/i.test(source)) return 'technology';
    if (/^G1 Brasil/i.test(source)) return 'brazil';
    return 'general';
  }
  function newsFamily(n) {
    return String(n.source || '').replace(/^(BBC|CNN|Fox News|G1|NYT|The Guardian|Evening Standard).*/i, '$1');
  }
  function balancedNews(items, max = 5) {
    const unique = headlines(items, (items || []).length);
    const selected = [];
    const take = n => { if (n && !selected.includes(n) && selected.length < max) selected.push(n); };
    const general = unique.filter(n => newsDesk(n) === 'general');
    const primary = general.filter(n => /^(BBC|CNN|Fox News)/i.test(n.source));
    const generalOrder = [...primary, ...general.filter(n => !primary.includes(n))];
    take(generalOrder[0]);
    take(generalOrder.find(n => newsFamily(n) !== newsFamily(generalOrder[0])));
    for (const desk of ['markets', 'technology', 'brazil']) take(unique.find(n => newsDesk(n) === desk));
    unique.forEach(take);
    return selected;
  }
  function storyContext(n) {
    const desc = clean(n.description);
    const title = clean(n.title);
    if (!desc || R.fold(desc).includes(R.fold(title)) || R.fold(title).includes(R.fold(desc))) return '';
    // RSS often repeats the headline, or consists only of a link. Use a
    // short publisher-supplied excerpt, not an inferred explanation.
    if (/^https?:\/\//i.test(desc) || desc.length < 24) return '';
    const single = desc.match(/^.{24,}?[.!?](?=\s|$)/)?.[0] || desc;
    return shortText(single, 150);
  }
  function news(data, c) {
    const top = balancedNews(data && data.items);
    if (!top.length) return { lines: [c.t('Manchetes indisponíveis agora.', 'Headlines unavailable right now.')], state: 'missing', stories: [] };
    const fetched = data.fetchedAt, timeKnown = known(fetched) && fetched > 0 && fetched <= c.now;
    const old = timeKnown && c.now - fetched > 2 * HOUR;
    const label = old ? c.t('Última atualização: ', 'Last update: ') + datedLabel(fetched, c) : !timeKnown ? c.t('Horário de atualização não informado', 'Update time not provided') : '';
    const stories = top.map(n => {
      const dated = known(n.publishedAt) && n.publishedAt > 0 && n.publishedAt <= c.now;
      return { ...n, briefingContext: storyContext(n), briefingDate: dated
        ? c.now - n.publishedAt > 24 * HOUR ? c.t('Publicada em ', 'Published ') + datedLabel(n.publishedAt, c) : ''
        : c.t('Data de publicação não informada', 'Publication date not provided') };
    });
    const rows = stories.map(n => shortText(n.title, 220) + ' · ' + n.source +
      (n.briefingDate ? ' · ' + n.briefingDate : '') + (n.briefingContext ? ' — ' + n.briefingContext : ''));
    const say = stories.map(n => sentence(n.source.replace(/ \(secondary\)$/i, '') + ': ' + shortText(n.title, 140)) + (n.briefingDate ? ' ' + sentence(n.briefingDate) : '') +
      (n.briefingContext ? ' ' + sentence(shortText(n.briefingContext, 100)) : ''));
    return { stories, state: label ? 'saved' : 'live', source: [...new Set(top.map(n => n.source))].join(', ') + (label ? ' · ' + label : ''),
      lines: rows, say: c.t('Notícias', 'News') + (label ? ' (' + label + ')' : '') + ': ' + say.join(' ') };
  }

  const TITLES = { reminders: ['Lembretes', 'Reminders'], agenda: ['Agenda', 'Calendar'], weather: ['Clima', 'Weather'],
    projects: ['Seus projetos', 'Your projects'], agents: ['Agentes', 'Agents'], health: ['Saúde e treino', 'Health and training'], news: ['Notícias', 'News'],
    priority: ['Prioridade do dia', 'Priority of the day'], commitments: ['Pendências', 'Commitments'], inbox: ['E-mail', 'Email'] };
  // The Garmin adapter already exposes sleep-series end as local HH:MM.
  // Only a valid, dated sleep period that ended today before this briefing
  // can be mentioned. This is a recorded end of sleep, not proof he awoke.
  function recordedSleep(input, d) {
    if (input.publicOnly || input.health?.connected !== true) return null;
    const today = D.dateKey(d), series = input.health?.series?.sleep;
    if (!Array.isArray(series)) return null;
    const rows = series.filter(r => r && r.date === today && known(r.seconds) && r.seconds > 0);
    return rows.filter(r => typeof r.end === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.end) && r.end <= R.clock(d.getTime()))
      .sort((a,b) => b.end.localeCompare(a.end))[0] || null;
  }

  // input: {now, lang, formal, note, watchtower, events, reminders, weather,
  //         goals, health, news, mail, core, about, first, turn, sarcasm,
  //         publicOnly}
  function compose(input) {
    const pt = input.lang === 'pt', now = Number(input.now), d = new Date(now), address = Rituals.address(input.lang, input.publicOnly ? true : input.formal);
    const who = address === 'sir' ? 'Sir' : address;
    const sleep = recordedSleep(input, d);
    // Keep difficult recovery situations straight. This is a tone choice,
    // not a new training/recovery verdict or a diagnosis.
    const healthForTone = input.publicOnly ? null : input.health;
    const dry = !!healthForTone?.pain || ['rest','modify'].includes(healthForTone?.call) ||
      !!(sleep && sleep.seconds < 6 * 3600), night = d.getHours() < DAY_START;
    const wit = Voice.witSlot({ now, turn: input.turn, sarcasm: input.sarcasm, dry, publicOnly: input.publicOnly });
    const c = { pt, now, lang: pt ? 'pt' : 'en', who, dry, turn: input.turn || 0, t: (a, b) => pt ? a : b };
    const note = input.note || {};
    const todaysAgenda = input.publicOnly ? [] : agendaToday(input.note, input.events, input.watchtower, d);
    const parts = {
      inbox: () => inbox(input.mail, c), reminders: () => reminders(input.reminders, c), agenda: () => {
        const section=agenda(todaysAgenda,c),g=input.googleStatus;
        if(!g||g.state==='off')return section;
        if(g.state==='ok'&&!g.skipped){section.source=c.t('Calendário do JARVIS · Google Calendar','JARVIS calendar · Google Calendar');return section;}
        const status=g.state==='stale'?c.t('Google Calendar: última leitura salva.','Google Calendar: last saved reading.')
          :g.state==='ok'?c.t('Google Calendar: leitura parcial.','Google Calendar: partial reading.')
          :c.t('Google Calendar ainda não pôde ser consultado.','Google Calendar could not be checked yet.');
        section.lines.unshift(status);section.say=status+' '+section.say;section.source=c.t('Calendário do JARVIS · Google Calendar','JARVIS calendar · Google Calendar');section.state=g.state==='stale'?'saved':'partial';return section;
      },
      health: () => health(input.health, c), news: () => news(input.news, c), weather: () => weather(input.weather, c),
      projects: () => projects(input.goals, c), agents: () => agents(input.core, c)
    };
    // On camera only what is public is shown or said.
    const ids = input.publicOnly ? ['weather', 'news'] : ['weather', 'news', 'health', 'agenda', 'inbox', 'reminders', 'projects', 'agents'];
    const title = id => TITLES[id][pt ? 0 : 1];
    // Vault lines always carry the date of the note they come from.
    const updated = /^\d{4}-\d{2}-\d{2}/.exec(String(note.updated || ''));
    const fromNote = id => {
      const day = updated && D.parseKey(updated[0]);
      const label = day ? new Intl.DateTimeFormat(pt ? 'pt-BR' : 'en-GB', { day: 'numeric', month: 'long' }).format(day) : '';
      return { id, title: title(id), lines: note[id], state: 'saved',
        source: c.t('Nota do cofre', 'Vault note') + ' · ' + (label || c.t('sem data', 'no date')),
        say: sentence(title(id) + ', ' + (label ? c.t('na nota de ', 'from your note of ') + label : c.t('de uma nota sem data', 'from an undated note')) + ': ' +
          list(note[id].map(x => shortText(x, 110)), 2, c)) };
    };
    const sections = ids.map(id => {
      const part = parts[id]();
      // The vault note stands in only where the live source has nothing.
      return part.state === 'missing' && !input.publicOnly && (note[id] || []).length
        ? Object.assign(fromNote(id), { why: part.lines[0] }) : Object.assign({ id, title: title(id), say: '' }, part);
    });
    if (!input.publicOnly) if ((note.commitments || []).length) sections.push(fromNote('commitments'));
    // A recommendation follows recorded commitments, not assumed urgency.
    // In particular, an email's importance flag isn't proof of an emergency.
    if (!input.publicOnly) {
      const due = (input.reminders?.ringing || []).find(r => clean(r.text));
      const event = todaysAgenda.find(r => r.time && r.time >= R.clock(now));
      const end = new Date(d); end.setHours(24, 0, 0, 0);
      const upcoming = (input.reminders?.upcoming || []).filter(r => clean(r.text) && known(r.due) && r.due >= now && r.due < end.getTime()).sort((a,b) => a.due-b.due)[0];
      const pick = input.goals ? S.summarize(input.goals, d).pick : null;
      const priority = due ? c.t('Revise o lembrete pendente: ', 'Review the outstanding reminder: ') + due.text
        : upcoming && (!event || R.clock(upcoming.due) <= event.time)
          ? c.t('Prepare-se para o lembrete: ', 'Prepare for the reminder: ') + upcoming.text + c.t(' às ', ' at ') + R.clock(upcoming.due)
        : event ? c.t('Prepare-se para ', 'Prepare for ') + event.title + c.t(' às ', ' at ') + event.time
        : pick ? c.t('Avance no próximo passo registrado: ', 'Advance the recorded next step: ') + pick.g.title + ' — ' + pick.next.text
        : input.mail?.ok && input.mail.importantCount > 0 ? c.t('Revise os e-mails marcados como importantes.', 'Review email marked important.')
        : c.t('Escolha uma prioridade antes de começar o dia.', 'Choose one priority before starting your day.');
      const text = sentence(shortText(priority, 165));
      const weekly = d.getDay() === 5 ? c.t('Por ser sexta-feira, vale revisar o orçamento e a poupança da semana.', 'As it is Friday, consider reviewing this week’s budget and savings.')
        : d.getDay() === 0 ? c.t('Por ser domingo, reserve um momento para planejar a próxima semana.', 'As it is Sunday, set aside some time to plan the week ahead.') : '';
      sections.push({ id: 'priority', title: title('priority'), lines: [text, weekly].filter(Boolean), say: c.t('Minha sugestão para hoje: ', 'My suggestion for today: ') + [text, weekly].filter(Boolean).join(' '), state: 'live', source: c.t('Sugestão local, não uma ação executada', 'Local suggestion, not an executed action') });
    }
    const date = new Intl.DateTimeFormat(pt ? 'pt-BR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
    const intro = Voice.opening({ now, lang: c.lang, who, first: input.first, turn: c.turn, dry,
      witty: wit === 'opening', wakeTime: !night && input.first !== false ? sleep?.end : undefined,
      greeting: Rituals.greetingFor(d, input.lang) }) + ' ' + c.t('Hoje é ', 'Today is ') + date + '.';
    const active = input.publicOnly || !input.goals ? [] : S.summarize(input.goals, d).rows.filter(x => !x.g.blocker);
    const next = !input.publicOnly && !night ? todaysAgenda.find(r => r.time && r.time >= R.clock(now)) : null;
    const reviews = !input.publicOnly && !night && input.core ?
      [...(input.core.missions || []), ...(input.core.jobs || [])].filter(r => ['review','question'].includes(r.status)).length : 0;
    const closing = Voice.closing({ now, lang: c.lang, who, turn: c.turn, dry, witty: wit === 'closing',
      reviews, nextTime: next?.time,
      project: active.length ? shortText(active[(d.getDate() + c.turn) % active.length].g.title, 80) : '' });
    // In the small hours only what cannot wait is spoken; the rest is on screen.
    const spoken = night ? sections.filter(s => ['inbox', 'reminders'].includes(s.id)) : sections;
    const missing = spoken.filter(s => s.state === 'missing').map(s => s.title.toLowerCase());
    const status = missing.length ? c.t('Sem dados atualizados de: ', 'No current data for: ') + Voice.join(missing, c.lang) + '.' : '';
    const body = [intro, ...spoken.map(s => s.say).filter(Boolean), status].filter(Boolean).join('\n');
    return { sections, intro, closing, night, body, text: body + '\n' + closing, stories: sections.find(s => s.id === 'news')?.stories || [] };
  }

  const api = { dayKey, compose, headlines, balancedNews, storyContext, agendaToday };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisDayBrief = api;
})(typeof window !== 'undefined' ? window : globalThis);
