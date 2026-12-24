// The day in one report: reminders, calendar, weather, goals, Garmin and news.
// Pure logic: app.js gathers the data, this decides what each part says on
// screen and aloud. A part without data says why; nothing is ever filled in.
(function (global) {
  'use strict';
  const load = (name, file) => global[name] || (typeof require === 'function' ? require(file) : null);
  const D = load('JarvisDashboard', './dashboard'), R = load('JarvisReminders', './reminders');
  const S = load('JarvisStrategy', './strategy'), Rituals = load('JarvisRituals', './rituals');
  const HOUR = 3600000;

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
  const sentence = s => s ? s.replace(/[.\s]+$/, '') + '.' : '';

  // ctx: {pt, t(pt,en), now}. Each part returns {lines, say, state, source}
  // with state 'live', 'saved' (from the vault note) or 'missing'.
  function weather(w, c) {
    if (!w || !w.configured) return { lines: [c.t('Local do clima ainda não configurado.', 'Weather location not configured yet.')], state: 'missing' };
    const n = w.now, day = (w.daily || []).find(x => x && x.date === D.dateKey(new Date(c.now)));
    if (!n && !day) return { lines: [c.t('Clima indisponível agora.', 'Weather unavailable right now.')], state: 'missing' };
    const cond = s => c.pt ? CONDITIONS_PT[s] || 'condição desconhecida' : String(s || 'conditions unknown').toLowerCase();
    const lines = [], old = n && c.now - n.fetchedAt > 2 * HOUR;
    if (n) lines.push(c.t('Agora ', 'Now ') + Math.round(n.tempC) + '°C, ' + cond(n.condition) +
      (old ? c.t(' (medido às ', ' (as of ') + R.clock(n.fetchedAt) + ')' : ''));
    if (day) {
      const parts = [];
      if (known(day.minC) && known(day.maxC)) parts.push(c.t('de ', '') + Math.round(day.minC) + c.t('° a ', '° to ') + Math.round(day.maxC) + '°C');
      if (known(day.rainProb)) parts.push(c.t('chuva ', 'rain ') + day.rainProb + '%');
      if (known(day.windKmh) && day.windKmh >= 30) parts.push(c.t('vento até ', 'wind up to ') + day.windKmh + ' km/h');
      if (parts.length) lines.push(c.t('Hoje: ', 'Today: ') + parts.join(', '));
    }
    let say = (w.place ? w.place + ': ' : c.t('Clima: ', 'Weather: ')) + (n ? Math.round(n.tempC) + c.t(' graus, ', ' degrees, ') + cond(n.condition) +
      (old ? c.t(', medido às ', ', as of ') + R.clock(n.fetchedAt) : '') : cond(day.condition));
    if (day && known(day.maxC)) say += c.t(', máxima de ', ', with a high of ') + Math.round(day.maxC);
    if (day && known(day.rainProb) && day.rainProb >= 30) say += c.t(' e ', ' and a ') + day.rainProb + c.t('% de chance de chuva', '% chance of rain');
    return { lines, say: sentence(say), state: 'live', source: 'Open-Meteo' };
  }

  // Events saved in the app plus vault agenda lines that name today's date.
  function agendaToday(note, local, watchtower, now) {
    const today = D.dateKey(now), rows = D.localEvents(local).filter(e => e.date === today).map(e => ({ time: e.time, title: e.title }));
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
      list(rows.map(r => (r.time ? r.time + ', ' : '') + r.title), 4, c)), state: 'live', source: c.t('Calendário do JARVIS', 'JARVIS calendar') };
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
    if (rang.length) say.push(sentence(c.t('Lembretes à espera: ', 'Reminders waiting for you: ') + list(rang.map(r => r.text), 4, c)));
    if (today.length) say.push(sentence((today.length === 1 ? c.t('Lembrete de hoje: ', 'One reminder today: ') : c.t('Lembretes de hoje: ', 'Reminders today: ')) +
      list(today.map(r => r.text + c.t(' às ', ' at ') + R.clock(r.due)), 4, c)));
    return { lines, say: say.join(' '), state: 'live', source };
  }

  function goals(rows, c) {
    const source = c.t('Suas metas em Projetos', 'Your goals in Projects');
    if (!rows) return { lines: [c.t('Metas indisponíveis: a memória está desligada ou não abriu.', 'Goals unavailable: memory is off or did not open.')], state: 'missing' };
    const sum = S.summarize(rows, new Date(c.now));
    if (!sum.active) return { lines: [c.t('Nenhuma meta ativa. Crie uma em Projetos.', 'No active goals. Add one in Projects.')], state: 'live', source };
    const lines = sum.rows.slice(0, 4).map(r => r.g.title +
      (r.g.blocker ? c.t(' · impedida: ', ' · blocked: ') + r.g.blocker : r.next ? c.t(' · próximo passo: ', ' · next step: ') + r.next.text : '') +
      (r.late || r.overdue.length ? c.t(' · prazo vencido', ' · overdue') : ''));
    return { lines, say: S.briefing(rows, c.pt ? 'pt' : 'en', new Date(c.now)), state: 'live', source };
  }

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
      lines.push(c.t('Sono ', 'Sleep ') + hrs + 'h' + rest + (known(s.sleepScore) ? c.t(', nota ', ', score ') + s.sleepScore : '') + dated(sleep));
      if (!dated(sleep)) say.push(c.pt ? hrs + ' horas e ' + (min % 60) + ' minutos de sono' : hrs + ' hours ' + (min % 60) + ' minutes of sleep');
    }
    if (known(s.hrvMs)) lines.push('HRV ' + Math.round(s.hrvMs) + ' ms' + dated(hrv));
    if (known(s.restingHr)) lines.push(c.t('FC em repouso ', 'Resting HR ') + Math.round(s.restingHr) + ' bpm');
    if (!lines.length) return { lines: [c.t('O Garmin respondeu sem dados legíveis.', 'Garmin answered without readable data.')], state: 'missing' };
    if (h.verdict) { lines.push(c.t('Treino: ', 'Training: ') + h.verdict); say.push(c.t('treino: ', 'training: ') + h.verdict); }
    return { lines, say: say.length ? sentence('Garmin: ' + say.join(', ')) : '', state: 'live', source: 'Garmin' };
  }

  // Repeats of one event across outlets are left for the News panel.
  function headlines(items, max) {
    const words = s => new Set(R.fold(s).split(/[^a-z0-9]+/).filter(w => w.length > 3));
    const out = [];
    for (const n of items || []) {
      const w = words(n.title);
      if (out.some(o => { const shared = [...w].filter(x => o.w.has(x)).length; return shared >= 3 && shared >= Math.min(w.size, o.w.size) / 2; })) continue;
      out.push({ w, n });
      if (out.length === max) break;
    }
    return out.map(o => o.n);
  }
  function news(data, c) {
    const top = headlines(data && data.items, 5);
    if (!top.length) return { lines: [c.t('Manchetes indisponíveis agora.', 'Headlines unavailable right now.')], state: 'missing', stories: [] };
    const old = data.fetchedAt && c.now - data.fetchedAt > 2 * HOUR;
    return { stories: top, state: 'live', source: [...new Set(top.map(n => n.source))].join(', ') + (old ? c.t(' · de ', ' · from ') + R.clock(data.fetchedAt) : ''),
      lines: top.map(n => n.title + ' · ' + n.source),
      say: c.t('Nas notícias', 'In the news') + (old ? c.t(', na última atualização', ', at the last update') : '') + ': ' + top.slice(0, 3).map(n => sentence(n.title).replace(/([?!])\.$/, '$1')).join(' ') };
  }

  const TITLES = { reminders: ['Lembretes', 'Reminders'], agenda: ['Agenda', 'Calendar'], weather: ['Clima', 'Weather'],
    goals: ['Metas', 'Goals'], health: ['Saúde e treino', 'Health and training'], news: ['Notícias', 'News'],
    commitments: ['Pendências', 'Commitments'], inbox: ['E-mails', 'Inbox'] };
  // input: {now, lang, formal, note, watchtower, events, reminders, weather,
  //         goals, health, news, publicOnly}
  function compose(input) {
    const pt = input.lang === 'pt', now = Number(input.now), c = { pt, now, t: (a, b) => pt ? a : b };
    const note = input.note || {};
    const parts = {
      reminders: () => reminders(input.reminders, c), agenda: () => agenda(agendaToday(input.note, input.events, input.watchtower, new Date(now)), c),
      weather: () => weather(input.weather, c), goals: () => goals(input.goals, c), health: () => health(input.health, c), news: () => news(input.news, c)
    };
    // On camera only what is public is shown or said.
    const ids = input.publicOnly ? ['weather', 'news'] : Object.keys(parts);
    const title = id => TITLES[id][pt ? 0 : 1];
    // Vault lines always carry the date of the note they come from.
    const updated = /^\d{4}-\d{2}-\d{2}/.exec(String(note.updated || ''));
    const fromNote = id => {
      const day = updated && D.parseKey(updated[0]);
      const label = day ? new Intl.DateTimeFormat(pt ? 'pt-BR' : 'en-GB', { day: 'numeric', month: 'long' }).format(day) : '';
      return { id, title: title(id), lines: note[id], state: 'saved',
        source: c.t('Nota do cofre', 'Vault note') + ' · ' + (label || c.t('sem data', 'no date')),
        say: sentence(title(id) + ', ' + (label ? c.t('na nota de ', 'from your note of ') + label : c.t('de uma nota sem data', 'from an undated note')) + ': ' +
          list(note[id].map(x => x.length > 200 ? x.slice(0, 199) + '…' : x), 2, c)) };
    };
    const sections = ids.map(id => {
      const part = parts[id]();
      // The vault note stands in only where the live source has nothing.
      return part.state === 'missing' && !input.publicOnly && (note[id] || []).length
        ? Object.assign(fromNote(id), { why: part.lines[0] }) : Object.assign({ id, title: title(id), say: '' }, part);
    });
    if (!input.publicOnly) for (const id of ['commitments', 'inbox']) if ((note[id] || []).length) sections.push(fromNote(id));
    const d = new Date(now), who = Rituals.address(input.lang, input.formal);
    const date = new Intl.DateTimeFormat(pt ? 'pt-BR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
    const intro = Rituals.greetingFor(d, input.lang) + ', ' + (who === 'sir' ? 'Sir' : who) + '. ' + c.t('Hoje é ', 'It is ') + date + '.';
    return { sections, intro, text: [intro, ...sections.map(s => s.say).filter(Boolean)].join('\n'), stories: sections.find(s => s.id === 'news')?.stories || [] };
  }

  const api = { dayKey, compose, headlines, agendaToday };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisDayBrief = api;
})(typeof window !== 'undefined' ? window : globalThis);
