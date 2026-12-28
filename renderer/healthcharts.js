// Health · Garmin charts. HTML and SVG strings, no library, no animation.
// Read the way Garmin Connect is read: rings against a goal, the day hour by
// hour, heart rate in its zones. Every colour also has its name beside it.
(function (global) {
  'use strict';
  const STAGES = [['deep', '#3360cd', 'Deep', 'Profundo'], ['light', '#48a4e6', 'Light', 'Leve'],
    ['rem', '#a03fc4', 'REM', 'REM'], ['awake', '#e8709f', 'Awake', 'Acordado']];
  const STRESS = [['stressRest', '#3a86e8', 'Rest', 'Descanso'], ['stressLow', '#f0b070', 'Low', 'Baixo'],
    ['stressMedium', '#d9802f', 'Medium', 'Médio'], ['stressHigh', '#a85a1c', 'High', 'Alto']];
  const ZONES = [['#8a98ae', 'Warm up', 'Aquecimento'], ['#3a86e8', 'Easy', 'Leve'], ['#2aa88a', 'Aerobic', 'Aeróbico'],
    ['#d9822b', 'Threshold', 'Limiar'], ['#d13a5e', 'Maximum', 'Máximo']];
  const GOOD = '#2aa88a', FAIR = '#d9822b', POOR = '#d13a5e', BLUE = '#48a4e6';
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
  // Colour, name and value: the key of every chart with more than one colour.
  const legend = items => '<div class="hcLegend">' + items.map(([c, name, value]) => '<span><i style="background:' + c + '"></i>' + esc(name) + (value ? ' <b>' + esc(value) + '</b>' : '') + '</span>').join('') + '</div>';
  // parts: [[share 0–1, colour]]; they follow each other around the ring.
  function ring(parts, centre, label) {
    const R = 50, C = 2 * Math.PI * R, gap = parts.length > 1 ? 3 : 0;
    let at = 0;
    const arcs = parts.map(([share, colour]) => {
      const len = Math.max(0, Math.min(1 - at, share)) * C, from = at * C; at += share;
      return len > gap ? '<circle r="50" cx="60" cy="60" stroke="' + colour + '" stroke-dasharray="' + (len - gap).toFixed(1) + ' ' + C.toFixed(1) + '" stroke-dashoffset="' + (-from).toFixed(1) + '"' + (parts.length === 1 ? ' stroke-linecap="round"' : '') + '/>' : '';
    }).join('');
    return '<div class="hcRing" role="img" aria-label="' + esc(label) + '"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" r="50" cx="60" cy="60"/>' + arcs + '</svg><strong>' + centre + '</strong></div>';
  }
  function ringCard(title, parts, centre, note, extra) {
    return '<article class="hc hcRound">' + ring(parts, esc(centre), title + ': ' + centre + (note ? ', ' + note : '')) + '<div><h4>' + esc(title) + '</h4>' + (note ? '<p>' + esc(note) + '</p>' : '') + (extra || '') + '</div></article>';
  }
  function rings(s, lang) {
    const pt = lang === 'pt', l = (en, br) => pt ? br : en, out = [], last = (list, key) => { const d = pts(list, key); return d[d.length - 1]; };
    const sleep = last(s.sleep, 'score');
    if (sleep) {
      const n = Math.round(sleep.score), [c, word] = n >= 90 ? [GOOD, l('Excellent', 'Excelente')] : n >= 80 ? [GOOD, l('Good', 'Bom')] : n >= 60 ? [FAIR, l('Fair', 'Razoável')] : [POOR, l('Poor', 'Ruim')];
      out.push(ringCard(l('Sleep score', 'Nota do sono'), [[n / 100, c]], String(n), word));
    }
    const steps = last(s.daily, 'steps');
    if (steps) {
      const goal = steps.stepsGoal, reached = goal && steps.steps >= goal;
      out.push(ringCard(l('Steps', 'Passos'), goal ? [[steps.steps / goal, reached ? GOOD : BLUE]] : [], fmt(steps.steps, lang),
        goal ? reached ? l('Goal reached', 'Meta atingida') : l('Goal ', 'Meta ') + fmt(goal, lang) : l('No goal from Garmin', 'Sem meta no Garmin')));
    }
    // Garmin counts a vigorous minute twice towards the weekly goal.
    const week = pts(s.daily, 'moderate').filter(d => d.date >= monday(s.daily[s.daily.length - 1].date));
    if (week.length) {
      const n = week.reduce((t, d) => t + d.moderate + 2 * (d.vigorous || 0), 0), goal = week[week.length - 1].minutesGoal || 150;
      out.push(ringCard(l('Intensity minutes', 'Minutos intensos'), [[n / goal, n >= goal ? GOOD : BLUE]], fmt(n, lang), n >= goal ? l('Weekly goal reached', 'Meta da semana atingida') : l('Weekly goal ', 'Meta da semana ') + goal));
    }
    const stress = last(s.daily, 'stress');
    if (stress) {
      const total = STRESS.reduce((t, [k]) => t + (stress[k] || 0), 0);
      out.push(ringCard(l('Stress', 'Estresse'), total ? STRESS.map(([k, c]) => [(stress[k] || 0) / total, c]) : [[stress.stress / 100, FAIR]], String(Math.round(stress.stress)),
        l('Average of the day', 'Média do dia')));
    }
    return out.length ? '<div class="hcGrid rings">' + out.join('') + '</div>' : '';
  }
  function monday(date) {
    const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  // One day from midnight to midnight. A pause without readings stays empty.
  function dayPlot(points, date, lang, o) {
    const from = new Date(date + 'T00:00:00').getTime(), X = t => (t - from) / 864000, Y = v => 100 - (v - o.min) / (o.max - o.min) * 100;
    const runs = [];
    for (const p of points) { const run = runs[runs.length - 1]; if (run && p.t - run[run.length - 1].t <= (o.gap || 1800000)) run.push(p); else runs.push([p]); }
    const xy = p => X(p.t).toFixed(2) + ',' + Y(p.v).toFixed(2), now = points[points.length - 1];
    const hours = Array.from({ length: 24 }, (_, h) => {
      const list = points.filter(p => X(p.t) >= h * 100 / 24 && X(p.t) < (h + 1) * 100 / 24);
      if (!list.length) return '';
      const v = Math.round(list.reduce((t, p) => t + p.v, 0) / list.length);
      return '<i class="hcZone' + (h > 19 ? ' end' : '') + '" style="left:' + (h * 100 / 24).toFixed(2) + '%;width:4.17%;--y:' + Y(v).toFixed(1) + '%;--x:50%" data-tip="' + esc(String(h).padStart(2, '0') + ':00: ' + v + (o.unit || '')) + '"></i>';
    }).join('');
    const ticks = [o.max, Math.round((o.max + o.min) / 2), o.min];
    return '<div class="hcDay"><div class="hcPlot" role="img" aria-label="' + esc(o.label) + '">' + ticks.map((v, i) => '<span class="hcTick" style="top:' + i * 50 + '%">' + v + '</span>').join('') +
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + (o.defs || '') +
      runs.map(run => (o.fill ? '<polygon style="fill:' + o.fill + ';opacity:.28" points="' + X(run[0].t).toFixed(2) + ',100 ' + run.map(xy).join(' ') + ' ' + X(run[run.length - 1].t).toFixed(2) + ',100"/>' : '') +
        '<polyline style="stroke:' + o.stroke + '" points="' + run.map(xy).join(' ') + '"/>').join('') + '</svg>' +
      '<i class="hcNow" style="left:' + X(now.t).toFixed(2) + '%;top:' + Y(now.v).toFixed(1) + '%"></i>' + hours + '</div><div class="hcAxis"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div></div>';
  }
  function batteryDay(day, s, lang) {
    const l = (en, br) => lang === 'pt' ? br : en, points = day ? day.battery : [], today = (s.daily || []).find(d => day && d.date === day.date);
    if (points.length < 2) return lineChart('Body Battery', s.daily, 'bodyBattery', { lang, min: 0, max: 100, cls: 'half' });
    const values = points.map(p => p.v), last = values[values.length - 1];
    return card('Body Battery', big(last), l('Today', 'Hoje'),
      dayPlot(points, day.date, lang, { min: 0, max: 100, stroke: BLUE, fill: BLUE, gap: 5400000, label: 'Body Battery: ' + l('from ', 'de ') + values[0] + l(' to ', ' a ') + last }) +
      legend([[GOOD, l('Charged', 'Carregou'), today && ok(today.charged) ? '+' + today.charged : '—'], [FAIR, l('Drained', 'Gastou'), today && ok(today.drained) ? '−' + today.drained : '—'],
        [BLUE, l('Highest', 'Mais alta'), String(Math.max(...values))]]), 'half');
  }
  function heartDay(day, s, lang) {
    const l = (en, br) => lang === 'pt' ? br : en, title = l('Heart rate', 'Frequência cardíaca'), points = day ? day.heart : [];
    if (points.length < 2) return lineChart(title + l(', resting', ' em repouso'), s.daily, 'restingHr', { lang, unit: ' bpm', cls: 'half' });
    const values = points.map(p => p.v), low = Math.min(...values), high = Math.max(...values), min = Math.max(0, Math.floor(low / 10) * 10 - 10), max = Math.ceil(high / 10) * 10 + 10;
    const y = v => Math.max(0, Math.min(100, 100 - (v - min) / (max - min) * 100)), rest = pts(s.daily, 'restingHr').pop();
    // Hard stops: the line takes the colour of the zone it is in.
    const edges = day.floors ? [max + 1, ...day.floors.slice().reverse(), min] : null;
    const defs = edges ? '<defs><linearGradient id="hcHeart" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">' +
      edges.slice(0, -1).map((top, i) => { const c = i < 5 ? ZONES[4 - i][0] : ZONES[0][0]; return '<stop offset="' + y(top).toFixed(1) + '%" stop-color="' + c + '"/><stop offset="' + y(edges[i + 1]).toFixed(1) + '%" stop-color="' + c + '"/>'; }).join('') + '</linearGradient></defs>' : '';
    return card(title, big(values[values.length - 1], ' bpm'), l('Today, last reading', 'Hoje, última leitura'),
      dayPlot(points, day.date, lang, { min, max, unit: ' bpm', defs, stroke: edges ? 'url(#hcHeart)' : POOR, label: title + ': ' + low + '–' + high + ' bpm' }) +
      '<div class="hcTrio"><span>' + l('Resting', 'Repouso') + ' <b>' + (rest ? Math.round(rest.restingHr) : '—') + '</b></span><span>' + l('Lowest', 'Mínima') + ' <b>' + low + '</b></span><span>' + l('Highest', 'Máxima') + ' <b>' + high + '</b></span></div>' +
      (edges ? legend(ZONES.map(([c, en, br], i) => [c, 'Z' + (i + 1), day.floors[i] + '+'])) : ''), 'half');
  }
  function columns(title, data, value, note, lang, column, foot) {
    return card(title, value, note, '<div class="hcBars" role="img" aria-label="' + esc(title + ': ' + data.map(d => day(d.date, lang) + ' ' + column(d).tip).join(', ')) + '">' + data.map((d, i) => {
      const c = column(d);
      return '<span class="hcCol part' + (i === data.length - 1 ? ' now' : '') + '" data-tip="' + esc(day(d.date, lang, true) + ': ' + c.tip) + '">' + c.html + '<b>' + esc(day(d.date, lang)) + '</b></span>';
    }).join('') + '</div>' + (foot || ''));
  }
  // The span between the lowest and the highest charge of each day.
  function batteryWeek(daily, lang) {
    const l = (en, br) => lang === 'pt' ? br : en, data = pts(daily, 'batteryHigh').filter(d => ok(d.batteryLow)), title = l('Body Battery, 7 days', 'Body Battery, 7 dias');
    if (!data.length) return lineChart(title, daily, 'bodyBattery', { lang, min: 0, max: 100 });
    const last = data[data.length - 1];
    return columns(title, data, big(last.batteryLow + '–' + last.batteryHigh), l('Lowest and highest of each day', 'Mínima e máxima de cada dia'), lang, d => ({ tip: d.batteryLow + '–' + d.batteryHigh,
      html: '<u class="span"><i style="bottom:' + d.batteryLow + '%;height:' + Math.max(3, d.batteryHigh - d.batteryLow) + '%"></i></u>' }));
  }
  function stressWeek(daily, lang) {
    const pt = lang === 'pt', title = pt ? 'Estresse, 7 dias' : 'Stress, 7 days', total = d => STRESS.reduce((t, [k]) => t + (d[k] || 0), 0), data = pts(daily, 'stress').filter(total);
    if (!data.length) return barChart(title, daily, 'stress', { lang, max: 100, high: 51 });
    return columns(title, data, big(Math.round(data[data.length - 1].stress)), versus(data, 'stress', lang), lang, d => ({ tip: Math.round(d.stress) + '. ' + STRESS.map(([k, , en, br]) => (pt ? br : en) + ' ' + Math.round((d[k] || 0) / total(d) * 100) + '%').join(', '),
      html: '<u class="stack">' + STRESS.slice().reverse().filter(([k]) => d[k] > 0).map(([k, c]) => '<i style="flex:' + d[k] + ';background:' + c + '"></i>').join('') + '</u>' }), legend(STRESS.map(([, c, en, br]) => [c, pt ? br : en])));
  }
  function stepsWeek(daily, lang) {
    const l = (en, br) => lang === 'pt' ? br : en, data = pts(daily, 'steps'), title = l('Steps, 7 days', 'Passos, 7 dias');
    if (!data.some(d => d.stepsGoal)) return barChart(title, daily, 'steps', { lang });
    const max = Math.max(...data.map(d => Math.max(d.steps, d.stepsGoal || 0))) * 1.05, last = data[data.length - 1];
    return columns(title, data, big(fmt(last.steps, lang)), versus(data, 'steps', lang), lang, d => ({ tip: fmt(d.steps, lang) + (d.stepsGoal ? l(' of ', ' de ') + fmt(d.stepsGoal, lang) : ''),
      html: '<u class="goal"><i style="height:' + (d.steps / max * 100).toFixed(1) + '%;background:' + (d.stepsGoal && d.steps >= d.stepsGoal ? GOOD : BLUE) + '"></i>' + (d.stepsGoal ? '<s style="bottom:' + (d.stepsGoal / max * 100).toFixed(1) + '%"></s>' : '') + '</u>' }),
      legend([[GOOD, l('Goal reached', 'Meta atingida')], [BLUE, l('Below the goal', 'Abaixo da meta')]]));
  }
  // Weekly average on its scale, and the last nights over the balanced band.
  function hrvCard(series, lang) {
    const pt = lang === 'pt', l = (en, br) => pt ? br : en, title = l('HRV (ms)', 'Variabilidade cardíaca, HRV (ms)'), data = pts(series, 'hrv'), base = data[data.length - 1];
    if (!base || !ok(base.lowUpper) || !ok(base.balancedLow) || !ok(base.balancedUpper) || !ok(base.weekly) || !(base.lowUpper < base.balancedUpper))
      return lineChart(title, series, 'hrv', { lang, unit: ' ms' });
    const span = base.balancedUpper - base.lowUpper, lo = base.lowUpper - span * .6, hi = base.balancedUpper + span * .45, A = v => Math.PI * (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo));
    const P = a => (60 + 50 * Math.cos(a)).toFixed(1) + ',' + (60 - 50 * Math.sin(a)).toFixed(1);
    const arc = (from, to, c) => to > from ? '<path d="M' + P(A(from) - .03) + ' A50,50 0 0 1 ' + P(A(to) + .03) + '" stroke="' + c + '"/>' : '', [mx, my] = P(A(base.weekly)).split(',');
    const word = { BALANCED: l('Balanced', 'Equilibrada'), UNBALANCED: l('Unbalanced', 'Desequilibrada'), LOW: l('Low', 'Baixa'), POOR: l('Poor', 'Ruim') }[base.status] || l('No status yet', 'Sem estado ainda');
    const values = data.map(d => d.hrv), min = Math.min(...values, base.lowUpper) - 4, max = Math.max(...values, base.balancedUpper) + 4, y = v => 100 - (v - min) / (max - min) * 100, X = i => data.length === 1 ? 50 : 4 + i * 92 / (data.length - 1);
    return card(title, '', l('Average of 7 nights', 'Média de 7 noites'),
      '<div class="hcArc" role="img" aria-label="' + esc(word + ', ' + base.weekly + ' ms') + '"><svg viewBox="0 0 120 68" aria-hidden="true">' + arc(lo, base.lowUpper, POOR) + arc(base.lowUpper, base.balancedLow, FAIR) + arc(base.balancedLow, base.balancedUpper, GOOD) + arc(base.balancedUpper, hi, FAIR) +
      '<circle cx="' + mx + '" cy="' + my + '" r="6"/></svg><strong>' + base.weekly + '<small> ms</small></strong><span>' + esc(word) + '</span></div>' +
      '<div class="hcPlot nightsPlot"><i class="hcBalanced" style="top:' + y(base.balancedUpper).toFixed(1) + '%;height:' + (y(base.balancedLow) - y(base.balancedUpper)).toFixed(1) + '%"></i>' +
      data.map((d, i) => '<i class="hcNight' + (d === base ? ' now' : '') + '" style="left:' + X(i).toFixed(1) + '%;top:' + y(d.hrv).toFixed(1) + '%" data-tip="' + esc(day(d.date, lang, true) + ': ' + d.hrv + ' ms') + '"></i>').join('') + '</div>' +
      '<div class="hcAxis"><span>' + esc(day(data[0].date, lang, true)) + '</span><span>' + esc(day(base.date, lang, true)) + '</span></div>' + legend([[GOOD, l('Your balanced range', 'Sua faixa equilibrada'), base.balancedLow + '–' + base.balancedUpper]]), 'hrv');
  }
  function sleepChart(series, lang) {
    const pt = lang === 'pt', title = pt ? 'Fases do sono' : 'Sleep stages';
    const data = (series || []).filter(d => d && (d.deep || d.light || d.rem || d.awake));
    if (!data.length) return empty(title, lang);
    const total = d => STAGES.reduce((s, [k]) => s + (d[k] || 0), 0), last = data[data.length - 1], max = Math.max(...data.map(total)), scale = Math.max(...STAGES.map(([k]) => Math.max(last[k] || 0, (last.ideal && last.ideal[k] || [0, 0])[1])));
    const band = STAGES.filter(([k]) => last[k] > 0).map(([k, c]) => '<div style="flex:' + last[k] + '"><i style="background:' + c + '"></i></div>').join('');
    const rows = STAGES.map(([k, c, en, br]) => { const ideal = last.ideal && last.ideal[k]; return '<div><i style="background:' + c + '"></i><span>' + esc(pt ? br : en) + '</span><u><i style="width:' + ((last[k] || 0) / scale * 100).toFixed(1) + '%;background:' + c + '"></i>' +
      (ideal ? '<s style="left:' + (ideal[0] / scale * 100).toFixed(1) + '%;width:' + ((ideal[1] - ideal[0]) / scale * 100).toFixed(1) + '%"></s>' : '') + '</u><b>' + (last[k] ? hm(last[k]) : '—') + '</b></div>'; }).join('');
    const nights = data.map(d => '<span class="hcCol night' + (d === last ? ' now' : '') + '" data-tip="' + esc(day(d.date, lang, true) + ': ' + STAGES.map(([k, c, en, br]) => (pt ? br : en) + ' ' + hm(d[k] || 0)).join(', ')) + '"><em>' + (ok(d.score) ? Math.round(d.score) : '') +
      '</em><i style="height:' + (total(d) / max * 100).toFixed(1) + '%">' + STAGES.slice().reverse().filter(([k]) => d[k] > 0).map(([k, c]) => '<u style="flex:' + d[k] + ';background:' + c + '"></u>').join('') + '</i><b>' + esc(day(d.date, lang)) + '</b></span>').join('');
    return card(title, big(hm(last.seconds || total(last))), last.start && last.end ? last.start + (pt ? ' às ' : ' to ') + last.end : pt ? 'Última noite' : 'Last night',
      '<div class="hcBand">' + band + '</div><div class="hcStages">' + rows + '</div>' + (last.ideal && Object.keys(last.ideal).length ? '<p class="hcFoot mark">' + (pt ? 'Contorno: faixa ideal da Garmin para você' : 'Outline: Garmin’s ideal range for you') + '</p>' : '') +
      '<div class="hcBars nights" role="img" aria-label="' + esc(title + ': ' + data.map(d => day(d.date, lang) + ' ' + hm(d.seconds || total(d))).join(', ')) + '">' + nights + '</div>' +
      '<p class="hcFoot">' + (pt ? 'Nota de cada noite acima da coluna' : 'Each night’s score above its column') + '</p>', 'sleep');
  }
  // Time in heart rate zones, as Garmin lists it after an activity.
  function zoneRows(zones, lang) {
    if (!zones) return '';
    const pt = lang === 'pt', max = Math.max(...zones), total = zones.reduce((a, b) => a + b, 0), min = s => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
    return '<div class="hcZones"><h5>' + (pt ? 'Tempo nas zonas de FC' : 'Time in heart rate zones') + '</h5>' + zones.map((s, i) => '<div><span>Z' + (i + 1) + ' ' + esc(ZONES[i][pt ? 2 : 1]) + '</span><u><i style="width:' + (s / max * 100).toFixed(1) + '%;background:' + ZONES[i][0] + '"></i></u><b>' + min(s) + '</b><em>' + Math.round(s / total * 100) + '%</em></div>').reverse().join('') +
      '<p class="hcFoot">' + (pt ? 'Aproximado, pelas leituras do dia' : 'Approximate, from the readings of the day') + '</p></div>';
  }
  function activity(p, lang, zones) {
    const pt = lang === 'pt', l = (en, br) => pt ? br : en, a = p.latest, title = l('Latest activity', 'Última atividade');
    if (!a) return card(title, '', '', '<p class="hcEmpty">' + l('Latest activity unavailable.', 'Última atividade indisponível.') + '</p>');
    const dist = a.distance > 0 ? a.distance / 1000 : null, dur = a.duration > 0 ? a.duration : null, f = n => fmt(n, lang, 1);
    const pace = dist && dur && /running/.test(a.activityType?.typeKey || '') ? Math.round(dur / dist) : null;
    const facts = [[l('Distance', 'Distância'), dist && f(dist) + ' km'], [l('Duration', 'Duração'), dur && Math.round(dur / 60) + ' min'],
      [l('Pace', 'Ritmo'), pace && Math.floor(pace / 60) + ':' + String(pace % 60).padStart(2, '0') + ' /km'],
      [l('Average HR', 'FC média'), a.averageHR > 0 && f(a.averageHR) + ' bpm'], [l('Calories', 'Calorias'), ok(a.calories) && a.calories >= 0 && fmt(a.calories, lang) + ' kcal']];
    return card(title, '<span class="hcName">' + esc(a.activityName || a.activityType?.typeKey || l('Activity', 'Atividade')) + '</span>', day(a.startTimeLocal.slice(0, 10), lang, true),
      '<dl class="hcFacts">' + facts.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v || '—') + '</dd></div>').join('') + '</dl>' + zoneRows(zones, lang), 'activity');
  }
  function training(p, lang, zones) {
    if (!p) return '';
    const pt = lang === 'pt', l = (en, br) => pt ? br : en, week = [], start = new Date(p.weekStart + 'T12:00:00');
    for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(d.getDate() + i); week.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
    const sessions = p.strengthSessions;
    return '<div class="hcGrid train">' +
      barChart(l('Running this week', 'Corrida esta semana'), p.days, 'km', { lang, digits: 1, unit: ' km', slots: 7, days: week, value: ok(p.runKm) ? big(fmt(p.runKm, lang, 1), ' km') : '—', note: p.incomplete ? l('Incomplete: a session came without its local date', 'Incompleto: um treino veio sem a data local') : l('Since Monday', 'Desde segunda-feira'), cls: 'wide' }) +
      activity(p, lang, zones) +
      lineChart('VO₂ max', p.history, 'vo2', { lang, digits: 1, unit: ' ml/kg/min', note: l('Last 90 days', 'Últimos 90 dias'), cls: 'wide' }) +
      card(l('Strength training', 'Musculação'), ok(p.strengthDays) ? big(p.strengthDays, p.strengthDays === 1 ? l(' day', ' dia') : l(' days', ' dias')) : '—',
        ok(sessions) ? sessions + (sessions === 1 ? l(' session this week', ' sessão esta semana') : l(' sessions this week', ' sessões esta semana')) : l('Unavailable', 'Sem dados'), '', 'strength') + '</div>';
  }
  // series: from JarvisGarmin.series; day: from fetchHealth with { day: true }.
  function healthGraphics(series, summary, performance, lang, day) {
    const s = series || {}, l = (en, br) => lang === 'pt' ? br : en, h = t => '<h3 class="hcTitle">' + t + '</h3>';
    return rings(s, lang) +
      h(l('Through the day', 'Ao longo do dia')) + '<div class="hcGrid day">' + batteryDay(day, s, lang) + heartDay(day, s, lang) + '</div>' +
      h(l('Recovery', 'Recuperação')) + '<div class="hcGrid recovery">' + sleepChart(s.sleep, lang) + hrvCard(s.hrv, lang) +
      lineChart(l('Resting HR', 'FC em repouso'), s.daily, 'restingHr', { lang, unit: ' bpm' }) + '</div>' +
      (performance ? h(l('Training', 'Treino')) + training(performance, lang, day && day.zones) : '') +
      h(l('The week', 'A semana')) + '<div class="hcGrid">' + batteryWeek(s.daily, lang) + stressWeek(s.daily, lang) + stepsWeek(s.daily, lang) + '</div>';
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
