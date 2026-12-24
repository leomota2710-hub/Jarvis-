// Health · Garmin charts. HTML and SVG strings, no library, no animation.
// One hue for data, gold for the latest reading; only sleep stages use four.
(function (global) {
  'use strict';
  const STAGES = [['deep', '#3f78e0', 'Deep', 'Profundo'], ['light', '#2aa88a', 'Light', 'Leve'],
    ['rem', '#c065c8', 'REM', 'REM'], ['awake', '#c98a2a', 'Awake', 'Acordado']];
  function esc(s) { return String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  const ok = n => typeof n === 'number' && Number.isFinite(n);
  const pts = (series, key) => (series || []).filter(d => d && ok(d[key]));
  const hm = s => Math.floor(s / 3600) + 'h' + String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const fmt = (n, lang, digits) => n.toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-IE', { maximumFractionDigits: digits || 0 });
  function day(date, lang, long) {
    const d = new Date(String(date || '') + 'T12:00:00');
    return isNaN(d) ? '' : d.toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en-GB', long ? { day: 'numeric', month: 'short' } : { weekday: 'short' }).replace('.', '');
  }
  function card(title, value, note, inner, cls) {
    return '<article class="hc ' + (cls || '') + '"><div class="hcHead"><h4>' + esc(title) + '</h4>' +
      (value ? '<strong>' + value + '</strong>' : '') + (note ? '<p>' + esc(note) + '</p>' : '') + '</div>' + inner + '</article>';
  }
  const big = (n, unit) => esc(n) + (unit ? '<small>' + esc(unit) + '</small>' : '');
  function empty(title, lang) {
    return card(title, '', '', '<p class="hcEmpty">' + (lang === 'pt' ? 'O Garmin ainda não enviou dados para este gráfico.' : 'No data from Garmin for this chart yet.') + '</p>');
  }
  // The latest reading against the average of the days before it, in words.
  function versus(data, key, lang, unit) {
    const before = data.slice(0, -1);
    if (before.length < 3) return '';
    const avg = before.reduce((s, d) => s + d[key], 0) / before.length, diff = Math.round(data[data.length - 1][key] - avg), pt = lang === 'pt';
    if (!diff) return pt ? 'Igual à sua média recente' : 'Same as your recent average';
    const n = fmt(Math.abs(diff), lang) + (unit || '');
    return pt ? n + (diff > 0 ? ' acima' : ' abaixo') + ' da sua média recente' : n + (diff > 0 ? ' above' : ' below') + ' your recent average';
  }
  function lineChart(title, series, key, opts) {
    const o = opts || {}, lang = o.lang, data = pts(series, key);
    if (!data.length) return empty(title, lang);
    const digits = o.digits || 0, unit = o.unit || '';
    let min = Math.min(...data.map(d => d[key])), max = Math.max(...data.map(d => d[key]));
    if (o.min != null) min = Math.min(min, o.min);
    if (o.max != null) max = Math.max(max, o.max);
    if (max === min) { max += 1; min -= 1; }
    const X = i => data.length === 1 ? 50 : i * 100 / (data.length - 1), Y = v => 92 - (v - min) / (max - min) * 80;
    const line = data.map((d, i) => X(i).toFixed(2) + ',' + Y(d[key]).toFixed(2)).join(' ');
    const last = data[data.length - 1], step = 100 / Math.max(1, data.length - 1);
    const zones = data.map((d, i) => '<i class="hcZone" style="left:' + Math.max(0, X(i) - step / 2).toFixed(2) + '%;width:' + (i && i < data.length - 1 ? step : step / 2).toFixed(2) +
      '%;--y:' + Y(d[key]).toFixed(1) + '%;--x:' + (i === 0 ? 0 : i === data.length - 1 ? 100 : 50) + '%" data-tip="' + esc(day(d.date, lang, true) + ': ' + fmt(d[key], lang, digits) + unit) + '"></i>').join('');
    return card(title, big(fmt(last[key], lang, digits), unit), o.note === undefined ? versus(data, key, lang, unit) : o.note,
      '<div class="hcPlot" role="img" aria-label="' + esc(title + ': ' + data.map(d => day(d.date, lang, true) + ' ' + fmt(d[key], lang, digits)).join(', ')) + '">' +
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,100 ' + line + ' ' + X(data.length - 1) + ',100"/><polyline points="' + line + '"/></svg>' +
      '<i class="hcNow" style="left:' + X(data.length - 1) + '%;top:' + Y(last[key]).toFixed(1) + '%"></i>' + zones + '</div>' +
      '<div class="hcAxis"><span>' + esc(day(data[0].date, lang, true)) + '</span><span>' + esc(day(last.date, lang, true)) + '</span></div>', o.cls);
  }
  function barChart(title, series, key, opts) {
    const o = opts || {}, lang = o.lang, data = pts(series, key), digits = o.digits || 0, unit = o.unit || '';
    if (!data.length) return empty(title, lang);
    const max = Math.max(...data.map(d => d[key]), o.max || 0.001), last = data[data.length - 1];
    const slots = data.concat(Array.from({ length: Math.max(0, (o.slots || 0) - data.length) }, () => null));
    const cols = slots.map((d, i) => d ? '<span class="hcCol' + (d === last ? ' now' : '') + (o.high && d[key] >= o.high ? ' high' : '') + '" data-tip="' + esc(day(d.date, lang, true) + ': ' + fmt(d[key], lang, digits) + unit) + '"><i style="height:' +
      (d[key] / max * 100).toFixed(1) + '%"></i><b>' + esc(day(d.date, lang)) + '</b></span>' : '<span class="hcCol none"><i></i><b>' + esc(day(o.days && o.days[i], lang)) + '</b></span>').join('');
    return card(title, o.value || big(fmt(last[key], lang, digits), unit), o.note === undefined ? versus(data, key, lang, unit) : o.note,
      '<div class="hcBars" role="img" aria-label="' + esc(title + ': ' + data.map(d => day(d.date, lang) + ' ' + fmt(d[key], lang, digits) + unit).join(', ')) + '">' + cols + '</div>', o.cls);
  }
  // Kept for callers that want only the number: anything outside 0–100 is no data.
  function gauge(title, value, lang) {
    if (!ok(value) || value < 0 || value > 100) return empty(title, lang);
    return card(title, big(Math.round(value)), '', '<div class="hcMeter"><i style="width:' + Math.round(value) + '%"></i></div>');
  }
  function sleepChart(series, lang) {
    const pt = lang === 'pt', title = pt ? 'Fases do sono' : 'Sleep stages';
    const data = (series || []).filter(d => d && (d.deep || d.light || d.rem || d.awake));
    if (!data.length) return empty(title, lang);
    const total = d => STAGES.reduce((s, [k]) => s + (d[k] || 0), 0), last = data[data.length - 1], max = Math.max(...data.map(total));
    const band = STAGES.filter(([k]) => last[k] > 0).map(([k, c, en, br]) => '<div style="flex:' + last[k] + '"><i style="background:' + c + '"></i></div>').join('');
    const key = STAGES.map(([k, c, en, br]) => '<span><i style="background:' + c + '"></i>' + esc(pt ? br : en) + '<b>' + (last[k] ? hm(last[k]) : '—') + '</b></span>').join('');
    const nights = data.map(d => '<span class="hcCol night' + (d === last ? ' now' : '') + '" data-tip="' + esc(day(d.date, lang, true) + ': ' + STAGES.map(([k, c, en, br]) => (pt ? br : en) + ' ' + hm(d[k] || 0)).join(', ')) + '"><em>' + (ok(d.score) ? Math.round(d.score) : '') +
      '</em><i style="height:' + (total(d) / max * 100).toFixed(1) + '%">' + STAGES.slice().reverse().filter(([k]) => d[k] > 0).map(([k, c]) => '<u style="flex:' + d[k] + ';background:' + c + '"></u>').join('') + '</i><b>' + esc(day(d.date, lang)) + '</b></span>').join('');
    return card(title, big(hm(last.seconds || total(last))), ok(last.score) ? (pt ? 'Nota do sono: ' : 'Sleep score: ') + Math.round(last.score) : '',
      '<div class="hcBand">' + band + '</div><div class="hcKey">' + key + '</div><div class="hcBars nights" role="img" aria-label="' +
      esc(title + ': ' + data.map(d => day(d.date, lang) + ' ' + hm(d.seconds || total(d))).join(', ')) + '">' + nights + '</div>' +
      '<p class="hcFoot">' + (pt ? 'Nota de cada noite acima da coluna' : 'Each night’s score above its column') + '</p>', 'sleep');
  }
  function activity(p, lang) {
    const pt = lang === 'pt', l = (en, br) => pt ? br : en, a = p.latest, title = l('Latest activity', 'Última atividade');
    if (!a) return card(title, '', '', '<p class="hcEmpty">' + l('Latest activity unavailable.', 'Última atividade indisponível.') + '</p>');
    const dist = a.distance > 0 ? a.distance / 1000 : null, dur = a.duration > 0 ? a.duration : null, f = n => fmt(n, lang, 1);
    const pace = dist && dur && /running/.test(a.activityType?.typeKey || '') ? Math.round(dur / dist) : null;
    const facts = [[l('Distance', 'Distância'), dist && f(dist) + ' km'], [l('Duration', 'Duração'), dur && Math.round(dur / 60) + ' min'],
      [l('Pace', 'Ritmo'), pace && Math.floor(pace / 60) + ':' + String(pace % 60).padStart(2, '0') + ' /km'],
      [l('Average HR', 'FC média'), a.averageHR > 0 && f(a.averageHR) + ' bpm'], [l('Calories', 'Calorias'), ok(a.calories) && a.calories >= 0 && fmt(a.calories, lang) + ' kcal']];
    return card(title, '<span class="hcName">' + esc(a.activityName || a.activityType?.typeKey || l('Activity', 'Atividade')) + '</span>', day(a.startTimeLocal.slice(0, 10), lang, true),
      '<dl class="hcFacts">' + facts.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v || '—') + '</dd></div>').join('') + '</dl>', 'activity');
  }
  function training(p, lang) {
    if (!p) return '';
    const pt = lang === 'pt', l = (en, br) => pt ? br : en, week = [], start = new Date(p.weekStart + 'T12:00:00');
    for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(d.getDate() + i); week.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
    const sessions = p.strengthSessions;
    return '<div class="hcGrid train">' +
      barChart(l('Running this week', 'Corrida esta semana'), p.days, 'km', { lang, digits: 1, unit: ' km', slots: 7, days: week, value: ok(p.runKm) ? big(fmt(p.runKm, lang, 1), ' km') : '—', note: l('Since Monday', 'Desde segunda-feira'), cls: 'wide' }) +
      activity(p, lang) +
      lineChart('VO₂ max', p.history, 'vo2', { lang, digits: 1, unit: ' ml/kg/min', note: l('Last 90 days', 'Últimos 90 dias'), cls: 'wide' }) +
      card(l('Strength training', 'Musculação'), ok(p.strengthDays) ? big(p.strengthDays, p.strengthDays === 1 ? l(' day', ' dia') : l(' days', ' dias')) : '—',
        ok(sessions) ? sessions + (sessions === 1 ? l(' session this week', ' sessão esta semana') : l(' sessions this week', ' sessões esta semana')) : l('Unavailable', 'Sem dados'), '', 'strength') + '</div>';
  }
  // series: {daily:[{date,steps,restingHr,stress,bodyBattery}], sleep:[...], hrv:[{date,hrv}]}
  function healthGraphics(series, summary, performance, lang) {
    const s = series || {}, l = (en, br) => lang === 'pt' ? br : en, h = t => '<h3 class="hcTitle">' + t + '</h3>';
    return h(l('Recovery', 'Recuperação')) + '<div class="hcGrid recovery">' + sleepChart(s.sleep, lang) +
      lineChart(l('HRV (ms)', 'Variabilidade cardíaca, HRV (ms)'), s.hrv, 'hrv', { lang, unit: ' ms' }) +
      lineChart(l('Resting HR', 'FC em repouso'), s.daily, 'restingHr', { lang, unit: ' bpm' }) + '</div>' +
      (performance ? h(l('Training', 'Treino')) + training(performance, lang) : '') +
      h(l('Energy through the week', 'Energia na semana')) + '<div class="hcGrid">' +
      lineChart('Body Battery', s.daily, 'bodyBattery', { lang, min: 0, max: 100 }) +
      barChart(l('Stress', 'Estresse'), s.daily, 'stress', { lang, max: 100, high: 51 }) +
      barChart(l('Steps', 'Passos'), s.daily, 'steps', { lang }) + '</div>';
  }
  // The same numbers as a table, for reading and for screen readers.
  function healthTable(series, lang) {
    const s = series || {}, pt = lang === 'pt', rows = new Map();
    for (const list of [s.daily, s.sleep, s.hrv]) for (const d of list || []) if (d && d.date) rows.set(d.date, { ...rows.get(d.date), ...d });
    if (!rows.size) return '';
    const v = n => ok(n) ? fmt(n, lang) : '—';
    return '<table class="hcTable"><thead><tr>' + (pt ? ['Dia', 'Body Battery', 'Sono', 'Nota', 'HRV', 'FC repouso', 'Estresse', 'Passos'] : ['Day', 'Body Battery', 'Sleep', 'Score', 'HRV', 'Resting HR', 'Stress', 'Steps']).map(t => '<th scope="col">' + t + '</th>').join('') + '</tr></thead><tbody>' +
      [...rows].sort((a, b) => b[0].localeCompare(a[0])).map(([date, d]) => '<tr><th scope="row">' + esc(day(date, lang, true)) + '</th>' + [v(d.bodyBattery), ok(d.seconds) ? hm(d.seconds) : '—', v(d.score), v(d.hrv), v(d.restingHr), v(d.stress), v(d.steps)].map(x => '<td>' + x + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  }
  const api = { healthGraphics, healthTable, lineChart, barChart, gauge, sleepChart, esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisHealthCharts = api;
})(typeof window !== 'undefined' ? window : globalThis);
