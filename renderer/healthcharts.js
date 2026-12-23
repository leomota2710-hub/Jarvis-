(function (global) {
  'use strict';
  const C = { bb: '#38bdf8', bbMax: 'rgba(56,189,248,.35)', sleep: '#818cf8',
    deep: '#4338ca', light: '#38bdf8', rem: '#c084fc', awake: '#f59e0b',
    hrv: '#34d399', stress: '#f59e0b', steps: '#22d3ee', hr: '#fb7185',
    grid: 'rgba(148,197,255,.14)', text: '#9db8d6', value: '#eaf6ff' };
  function esc(s) { return String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function pts(series, key) {
    return (series || []).filter(d => d && typeof d[key] === 'number' && Number.isFinite(d[key]));
  }
  function frame(title, sub, inner, w, h) {
    return '<div class="healthCard"><div class="healthCardHead"><span>' + esc(title) +
      '</span><strong>' + esc(sub || '') + '</strong></div>' + inner + '</div>';
  }
  function empty(title) {
    return frame(title, '', '<p class="hudNote">No data from Garmin for this chart yet.</p>');
  }
  function lineChart(title, series, key, color, unit, opts) {
    const o = opts || {}; const data = pts(series, key);
    if (!data.length) return empty(title);
    const w = 320, h = 110, pad = 8;
    let min = Math.min(...data.map(d => d[key])), max = Math.max(...data.map(d => d[key]));
    if (o.min != null) min = Math.min(min, o.min);
    if (o.max != null) max = Math.max(max, o.max);
    if (max === min) { max += 1; min -= 1; }
    const X = i => pad + (data.length === 1 ? (w - 2 * pad) / 2 : i * (w - 2 * pad) / (data.length - 1));
    const Y = v => h - 18 - (v - min) / (max - min) * (h - 34);
    const line = data.map((d, i) => X(i).toFixed(1) + ',' + Y(d[key]).toFixed(1)).join(' ');
    const area = pad + ',' + (h - 18) + ' ' + line + ' ' + X(data.length - 1).toFixed(1) + ',' + (h - 18);
    const last = data[data.length - 1][key];
    const dots = data.map((d, i) => '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(d[key]).toFixed(1) +
      '" r="2.4" fill="' + color + '"/>').join('');
    const labels = '<text x="' + pad + '" y="' + (h - 4) + '" fill="' + C.text + '" font-size="9">' +
      esc(String(data[0].date || '').slice(5)) + '</text><text x="' + (w - pad) + '" y="' + (h - 4) +
      '" fill="' + C.text + '" font-size="9" text-anchor="end">' + esc(String(data[data.length - 1].date || '').slice(5)) + '</text>';
    return frame(title, Math.round(last) + (unit || ''),
      '<svg viewBox="0 0 ' + w + ' ' + h + '" class="healthSvg" role="img" aria-label="' + esc(title) + '">' +
      '<polygon points="' + area + '" fill="' + color + '" opacity="0.14"/>' +
      '<polyline points="' + line + '" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      dots + labels + '</svg>');
  }
  function barChart(title, series, key, color, unit, colorFn) {
    const data = pts(series, key);
    if (!data.length) return empty(title);
    const w = 320, h = 110, pad = 8;
    const max = Math.max(...data.map(d => d[key]), 1);
    const bw = (w - 2 * pad) / data.length;
    const bars = data.map((d, i) => {
      const bh = Math.max(2, d[key] / max * (h - 34));
      return '<rect x="' + (pad + i * bw + 2).toFixed(1) + '" y="' + (h - 18 - bh).toFixed(1) +
        '" width="' + Math.max(3, bw - 4).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2" fill="' +
        (colorFn ? colorFn(d[key]) : color) + '"/>';
    }).join('');
    const last = data[data.length - 1][key];
    return frame(title, Math.round(last).toLocaleString('en-IE') + (unit || ''),
      '<svg viewBox="0 0 ' + w + ' ' + h + '" class="healthSvg" role="img" aria-label="' + esc(title) + '">' + bars +
      '<text x="' + pad + '" y="' + (h - 4) + '" fill="' + C.text + '" font-size="9">' + esc(String(data[0].date || '').slice(5)) +
      '</text><text x="' + (w - pad) + '" y="' + (h - 4) + '" fill="' + C.text + '" font-size="9" text-anchor="end">' +
      esc(String(data[data.length - 1].date || '').slice(5)) + '</text></svg>');
  }
  function gauge(title, value) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) return empty(title);
    const v = value;
    const r = 52, cx = 80, cy = 78, a0 = Math.PI, a1 = Math.PI + v / 100 * Math.PI;
    const arc = (a, rad) => (cx + rad * Math.cos(a)).toFixed(1) + ' ' + (cy + rad * Math.sin(a)).toFixed(1);
    return frame(title, Math.round(v) + '',
      '<svg viewBox="0 0 160 96" class="healthSvg gauge" role="img" aria-label="' + esc(title) + '">' +
      '<path d="M ' + arc(a0, r) + ' A ' + r + ' ' + r + ' 0 0 1 ' + arc(2 * Math.PI, r) +
      '" fill="none" stroke="' + C.grid + '" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="M ' + arc(a0, r) + ' A ' + r + ' ' + r + ' 0 0 1 ' + arc(a1, r) +
      '" fill="none" stroke="' + C.bb + '" stroke-width="11" stroke-linecap="round"/>' +
      '<text x="' + cx + '" y="' + (cy - 4) + '" fill="' + C.value + '" font-size="30" font-weight="700" text-anchor="middle">' +
      Math.round(v) + '</text><text x="' + cx + '" y="' + (cy + 14) + '" fill="' + C.text +
      '" font-size="9" text-anchor="middle">BODY BATTERY</text></svg>');
  }
  function sleepChart(series) {
    const data = (series || []).filter(d => d && (d.deep || d.light || d.rem || d.awake));
    if (!data.length) return empty('Sleep stages');
    const w = 320, h = 118, pad = 8;
    const totals = data.map(d => (d.deep || 0) + (d.light || 0) + (d.rem || 0) + (d.awake || 0));
    const max = Math.max(...totals, 1);
    const bw = (w - 2 * pad) / data.length;
    const parts = [['deep', C.deep], ['light', C.light], ['rem', C.rem], ['awake', C.awake]];
    const bars = data.map((d, i) => {
      let y = h - 18; let out = '';
      for (const [k, col] of parts) {
        const bh = (d[k] || 0) / max * (h - 36);
        if (bh > 0) { y -= bh; out += '<rect x="' + (pad + i * bw + 2).toFixed(1) + '" y="' + y.toFixed(1) +
          '" width="' + Math.max(3, bw - 4).toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + col + '"/>'; }
      }
      if (typeof d.score === 'number') out += '<text x="' + (pad + i * bw + bw / 2).toFixed(1) + '" y="' +
        (y - 3).toFixed(1) + '" fill="' + C.value + '" font-size="9" text-anchor="middle">' + Math.round(d.score) + '</text>';
      return out;
    }).join('');
    const last = data[data.length - 1];
    const hrs = Math.floor((last.seconds || totals[totals.length - 1]) / 3600) + 'h' +
      String(Math.floor(((last.seconds || totals[totals.length - 1]) % 3600) / 60)).padStart(2, '0');
    return frame('Sleep stages', hrs + (typeof last.score === 'number' ? ' · ' + Math.round(last.score) : ''),
      '<svg viewBox="0 0 ' + w + ' ' + h + '" class="healthSvg" role="img" aria-label="Sleep stages">' + bars + '</svg>' +
      '<p class="healthLegend"><i style="background:' + C.deep + '"></i>Deep <i style="background:' + C.light +
      '"></i>Light <i style="background:' + C.rem + '"></i>REM <i style="background:' + C.awake + '"></i>Awake</p>');
  }
  function stressColor(v) { return v < 26 ? '#38bdf8' : v < 51 ? '#f59e0b' : v < 76 ? '#fb923c' : '#ef4444'; }
  // series: {daily:[{date,steps,restingHr,stress,bodyBattery}], sleep:[...], hrv:[{date,hrv}]}
  function performanceCards(p,lang) {
    if(!p)return ''; const pt=lang==='pt', l=(a,b)=>pt?a:b, f=n=>typeof n==='number'&&Number.isFinite(n)?String(Math.round(n*10)/10):'—';
    const stat=(label,value,detail,color)=>'<div class="obsStat" style="--metric:'+color+'"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><span>'+esc(detail)+'</span></div>';
    const a=p.latest, dist=typeof a?.distance==='number'&&a.distance>0?a.distance/1000:null, dur=typeof a?.duration==='number'&&a.duration>0?a.duration:null;
    const pace=dist&&dur&&/running/.test(a.activityType?.typeKey||'')?Math.round(dur/dist):null;
    const latest=a?'<section class="obsLatest"><small>'+esc(l('ÚLTIMA ATIVIDADE','LATEST ACTIVITY'))+' · '+esc(a.startTimeLocal.slice(0,10))+'</small><h3>'+esc(a.activityName||a.activityType?.typeKey||'Activity')+'</h3><div class="observatoryStats">'+stat(l('Distância','Distance'),dist?f(dist)+' km':'—','','#59c9f9')+stat(l('Duração','Duration'),dur?Math.round(dur/60)+' min':'—','','#e5c38b')+stat(l('Pace','Pace'),pace?Math.floor(pace/60)+':'+String(pace%60).padStart(2,'0')+' /km':'—','','#79dfad')+stat(l('FC média','Average HR'),a.averageHR>0?f(a.averageHR)+' bpm':'—','','#fb7185')+stat(l('Calorias','Calories'),a.calories>=0&&typeof a.calories==='number'?f(a.calories)+' kcal':'—','','#e7ab68')+'</div></section>':'<p class="hudNote">'+esc(l('Última atividade indisponível.','Latest activity unavailable.'))+'</p>';
    const vo=p.history.at(-1)?.vo2;
    return '<div class="observatoryStats">'+stat(l('Corrida esta semana','Running this week'),p.runKm===null?'—':f(p.runKm)+' km',l('Desde segunda-feira','Since Monday'),'#59c9f9')+stat(l('Dias de musculação','Strength training days'),f(p.strengthDays),p.strengthSessions===null?l('Sem dados','Unavailable'):p.strengthSessions+l(' sessões registradas',' recorded sessions'),'#c4a4ff')+stat('VO₂ max',vo==null?'—':f(vo),'ml/kg/min','#79dfad')+'</div>'+latest+'<div class="healthGrid">'+lineChart(l('Evolução VO₂ max · 90 dias','VO₂ max trend · 90 days'),p.history,'vo2','#79dfad',' ml/kg/min')+barChart(l('Volume de corrida semanal','Weekly running volume'),p.days,'km','#59c9f9',' km')+'</div>';
  }
  function healthGraphics(series, summary, performance, lang) {
    const s = series || {};
    return performanceCards(performance,lang)+'<div class="healthGrid">' +
      gauge('Body Battery', summary && summary.bodyBattery) +
      lineChart('Body Battery trend', s.daily, 'bodyBattery', C.bb, '', { min: 0, max: 100 }) +
      sleepChart(s.sleep) +
      lineChart('HRV (ms)', s.hrv, 'hrv', C.hrv, ' ms') +
      barChart('Stress', s.daily, 'stress', C.stress, '', stressColor) +
      barChart('Steps', s.daily, 'steps', C.steps, '') +
      lineChart('Resting HR (bpm)', s.daily, 'restingHr', C.hr, ' bpm') +
      '</div>';
  }
  const api = { healthGraphics, lineChart, barChart, gauge, sleepChart, esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisHealthCharts = api;
})(typeof window !== 'undefined' ? window : globalThis);
