// Garmin Connect Personal API (official, personal use, Leo
// 2026-12-22). Leo creates his own key at
// connect.garmin.com/app/settings/personalApiToken and pastes it
// into Jarvis Settings himself — never in chat. Key stays local
// (settings storage on his Mac). Exchange: POST token endpoint
// with Authorization: ApiKey <key> -> 24h JWT (plain text).
// Data: Bearer token to personal.connectapi.garmin.com.
// Read-only pull: daily summaries (steps/resting HR/stress/Body
// Battery), sleep, HRV, activities. NOT in Personal API:
// training readiness, training status, VO2 max — Jarvis must say
// so honestly and fall back to vault briefing / Apple Health
// notes. No key is ever logged or included in errors.
(function (global) {
  'use strict';
  const BASE = 'https://personal.connectapi.garmin.com';
  const TOKEN_URL = BASE + '/personalapitoken-service/personal-api/personal-api-key/token';
  const KEY_PAGE = 'https://connect.garmin.com/app/settings/personalApiToken';
  const UNAVAILABLE = ['training readiness', 'training status', 'VO2 max'];

  function isoDate(d) {
    const x = d instanceof Date ? d : new Date(d);
    return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');
  }
  function daysAgo(n, now) {
    const d = new Date(now || Date.now());
    d.setDate(d.getDate() - n);
    return isoDate(d);
  }
  // Endpoint paths (Garmin Personal API, verified Dec 2026).
  function endpoints(now) {
    const today = isoDate(now || Date.now());
    const weekAgo = daysAgo(7, now);
    return {
      daily: '/usersummary-service/v2/dailysummaries?startDate=' + weekAgo + '&endDate=' + today,
      sleep: '/sleep-service/sleep/dailySleepSummariesByDate?startDate=' + weekAgo + '&endDate=' + today,
      hrv: '/hrv-service/hrv/daily/' + weekAgo + '/' + today,
      bodyBattery: '/wellness-service/wellness/bodyBattery/reports/daily?startDate=' + weekAgo + '&endDate=' + today
    };
  }
  async function obtainToken(apiKey, fetchFn) {
    if (!apiKey) throw new Error('No Garmin Personal API key saved in Settings.');
    const f = fetchFn ? fetchFn.bind(global) : global.fetch.bind(global);
    const r = await f(TOKEN_URL, { method: 'POST',
      headers: { Authorization: 'ApiKey ' + apiKey } });
    if (!r.ok) throw new Error('Garmin token exchange failed (HTTP ' + r.status +
      '). Check the key in Settings — it may have expired (Garmin keys last 30–365 days).');
    const text = (await r.text()).trim();
    // Response is JWT plain text; tolerate JSON {access_token} too.
    if (text.startsWith('{')) {
      try { const j = JSON.parse(text); if (j.access_token) return j.access_token; throw new Error('Garmin token exchange returned no access token. Check the key in Settings.'); } catch (e) { if (e.message.includes('no access token')) throw e; throw new Error('Garmin token exchange returned an unreadable response.'); }
    }
    if (!text) throw new Error('Garmin returned an empty access token.');
    return text;
  }
  async function getJson(path, token, fetchFn) {
    const f = fetchFn ? fetchFn.bind(global) : global.fetch.bind(global);
    const r = await f(BASE + path, { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) { const e = new Error('Garmin request failed (HTTP ' + r.status + ') for ' + path.split('?')[0]); e.status = r.status; throw e; }
    if (r.status === 204) return null; // empty range: no body
    const text = await r.text();
    if (!text) return null;
    try { return JSON.parse(text); }
    catch (e) { throw new Error('Garmin returned an unreadable response for ' + path.split('?')[0]); }
  }
  // Defensive extraction: shapes vary; never invent numbers.
  function num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
  // Range-validated pick: Garmin sentinels (-1/-2 = no data) and
  // zeros for HR/HRV must never display as real values (Senior
  // Dev v0.21 H1). Out-of-range -> try next path/fallback.
  function pick(obj, paths, range) {
    for (const p of paths) {
      let cur = obj;
      for (const k of p.split('.')) cur = cur && typeof cur === 'object' ? cur[k] : undefined;
      const n = num(cur);
      if (n === null) continue;
      if (range && (n < range[0] || n > range[1])) continue;
      return n;
    }
    return null;
  }
  const R = { pct: [0, 100], pos: [1, 100000], steps: [0, 1000000], secs: [1, 172800] };
  // Latest row that actually carries the metric (empty today row
  // must not shadow yesterday, M1).
  function latestWith(payload, paths, range) {
    const rows = sortedRows(payload);
    for (let i = rows.length - 1; i >= 0; i--) {
      const v = pick(rows[i], paths, range);
      if (v !== null) return v;
    }
    return null;
  }
  // Real envelopes (live-verified shapes, Dec 2026): daily
  // summaries {data:[...]}, HRV {hrvSummaries:[...]}, sleep/BB
  // arrays or {data:[...]}. Unwrap any of them.
  function unwrapList(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && typeof payload === 'object') {
      for (const k of ['data','hrvSummaries','sleepSummaries','dailySummaries','items','results','summaries'])
        if (Array.isArray(payload[k])) return payload[k];
      if (payload.hrvSummary) return [payload.hrvSummary];
      return [payload];
    }
    return [];
  }
  function latest(payload) {
    const list = unwrapList(payload).filter(v => v && typeof v === 'object');
    if (!list.length) return null;
    const dated = list.filter(v => typeof (v.calendarDate || v.date) === 'string');
    if (dated.length) return dated.slice().sort((a,b) =>
      String(a.calendarDate || a.date).localeCompare(String(b.calendarDate || b.date))).pop();
    return list[list.length - 1];
  }
  function bodyBatteryLatest(bb) {
    // bodyBatteryValuesArray: [[timestamp, level], ...]
    const arr = bb && bb.bodyBatteryValuesArray;
    if (Array.isArray(arr)) for (let i = arr.length - 1; i >= 0; i--) {
      const row = arr[i];
      if (Array.isArray(row) && typeof row[1] === 'number' && row[1] >= 0 && row[1] <= 100) return row[1];
      if (row && typeof row === 'object' && typeof row.value === 'number' && row.value >= 0 && row.value <= 100) return row.value;
    }
    return null;
  }
  function summarise(data) {
    const d = data || {};
    const bbRows = sortedRows(d.bodyBattery);
    const dailyRows = sortedRows(d.daily);
    const bbPaths = ['bodyBattery.latestValue','bodyBattery.endOfDayValue','bodyBattery.currentValue'];
    // Recency-aware: today's daily value, else BB endpoint's
    // latest valid level, else historical daily (Senior Dev).
    let bb = dailyRows.length ? pick(dailyRows[dailyRows.length - 1], bbPaths, R.pct) : null;
    if (bb === null) for (let i = bbRows.length - 1; i >= 0 && bb === null; i--)
      bb = bodyBatteryLatest(bbRows[i]);
    if (bb === null) bb = latestWith(d.daily, bbPaths, R.pct);
    return {
      steps: latestWith(d.daily, ['movement.steps.value','movement.totalSteps','totalSteps','steps'], R.steps),
      restingHr: latestWith(d.daily, ['heartRate.restingValue','heartRate.restingHeartRate','restingHeartRate'], [20, 220]),
      stress: latestWith(d.daily, ['stress.avgLevel','stress.averageStressLevel','averageStressLevel'], R.pct),
      bodyBattery: bb,
      sleepScore: latestWith(d.sleep, ['sleepScores.overall.value','sleepScore','overallScore'], R.pct),
      sleepSeconds: latestWith(d.sleep, ['sleepTimeSeconds','totalSleepSeconds','durationSeconds'], R.secs),
      hrvMs: latestWith(d.hrv, ['lastNightAvg'], [1, 500])
    };
  }
  function sortedRows(payload) {
    return unwrapList(payload).filter(v => v && typeof v === 'object')
      .slice().sort((a,b) => String(a.calendarDate || a.date || '')
        .localeCompare(String(b.calendarDate || b.date || '')));
  }
  function series(data) {
    const d = data || {};
    return {
      daily: sortedRows(d.daily).map(r => ({
        date: r.calendarDate || r.date || '',
        steps: pick(r, ['movement.steps.value','movement.totalSteps','totalSteps','steps'], R.steps),
        restingHr: pick(r, ['heartRate.restingValue','heartRate.restingHeartRate','restingHeartRate'], [20,220]),
        stress: pick(r, ['stress.avgLevel','stress.averageStressLevel','averageStressLevel'], R.pct),
        bodyBattery: pick(r, ['bodyBattery.latestValue','bodyBattery.endOfDayValue','bodyBattery.currentValue'], R.pct) })),
      sleep: sortedRows(d.sleep).map(r => ({
        date: r.calendarDate || r.date || '',
        score: pick(r, ['sleepScores.overall.value','sleepScore','overallScore'], R.pct),
        seconds: pick(r, ['sleepTimeSeconds','totalSleepSeconds','durationSeconds'], R.secs),
        deep: pick(r, ['deepSleepSeconds'], [0,172800]), light: pick(r, ['lightSleepSeconds'], [0,172800]),
        rem: pick(r, ['remSleepSeconds'], [0,172800]), awake: pick(r, ['awakeSleepSeconds'], [0,172800]) })),
      hrv: sortedRows(d.hrv).map(r => ({
        date: r.calendarDate || r.date || '',
        hrv: pick(r, ['lastNightAvg'], [1,500]) }))
    };
  }
  function healthLines(summary, lang) {
    const pt = lang === 'pt';
    const lines = [];
    const add = (label, value, unit) => {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0)
        lines.push(label + ': ' + Math.round(value) + (unit || ''));
    };
    add('Body Battery', summary.bodyBattery);
    add(pt ? 'Pontuação do sono' : 'Sleep score', summary.sleepScore);
    if (summary.sleepSeconds > 0)
      lines.push((pt ? 'Sono' : 'Sleep') + ': ' +
        Math.floor(summary.sleepSeconds / 3600) + 'h' +
        String(Math.floor((summary.sleepSeconds % 3600) / 60)).padStart(2, '0'));
    add('HRV', summary.hrvMs, ' ms');
    add(pt ? 'FC em repouso' : 'Resting HR', summary.restingHr, ' bpm');
    add(pt ? 'Passos (último dia)' : 'Steps (latest day)', summary.steps);
    add(pt ? 'Stress médio' : 'Average stress', summary.stress);
    lines.push(pt
      ? 'Training readiness, training status e VO2 max não estão na Personal API da Garmin — esses vêm do briefing/cofre.'
      : 'Training readiness, training status and VO2 max are not in Garmin\'s Personal API — those come from the briefing/vault.');
    return lines;
  }
  async function fetchHealth(apiKey, opts) {
    const o = opts || {};
    const token = await obtainToken(apiKey, o.fetchFn);
    const eps = endpoints(o.now);
    const data = {}; const diagnostics = [];
    await Promise.all(Object.entries(eps).map(async ([name, path]) => {
      try {
        data[name] = await getJson(path, token, o.fetchFn);
        const rows = unwrapList(data[name]).filter(v => v && typeof v === 'object');
        diagnostics.push(name + ': HTTP 200, ' + rows.length + ' row' + (rows.length === 1 ? '' : 's') +
          (rows.length ? ' [' + Object.keys(rows[rows.length-1]).slice(0,8).join(',') + ']' : ''));
      } catch (err) {
        data[name] = null; data[name + 'Error'] = err.message;
        diagnostics.push(name + ': ' + err.message);
      }
    }));
    diagnostics.sort();
    return { summary: summarise(data), series: series(data), data, diagnostics };
  }
  const api = { BASE, TOKEN_URL, KEY_PAGE, UNAVAILABLE, isoDate, endpoints,
    obtainToken, getJson, summarise, healthLines, fetchHealth, unwrapList, series };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisGarmin = api;
})(typeof window !== 'undefined' ? window : globalThis);
