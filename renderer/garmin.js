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
    if (!r.ok) throw new Error('Garmin request failed (HTTP ' + r.status + ') for ' + path.split('?')[0]);
    return r.json();
  }
  // Defensive extraction: shapes vary; never invent numbers.
  function num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
  function pick(obj, paths) {
    for (const p of paths) {
      let cur = obj;
      for (const k of p.split('.')) cur = cur && typeof cur === 'object' ? cur[k] : undefined;
      const n = num(cur);
      if (n !== null) return n;
    }
    return null;
  }
  function latest(list) {
    if (Array.isArray(list)) return list.length ? list[list.length - 1] : null;
    if (list && typeof list === 'object') {
      const vals = Object.values(list).filter(v => v && typeof v === 'object');
      return vals.length ? vals[vals.length - 1] : list;
    }
    return null;
  }
  function summarise(data) {
    const daily = latest(data && data.daily);
    const sleep = latest(data && data.sleep);
    const hrv = latest(data && data.hrv);
    const bb = latest(data && data.bodyBattery);
    const out = {
      steps: daily && pick(daily, ['movement.totalSteps', 'totalSteps', 'steps']),
      restingHr: daily && pick(daily, ['heartRate.restingHeartRate', 'restingHeartRate']),
      stress: daily && pick(daily, ['stress.averageStressLevel', 'averageStressLevel']),
      bodyBattery: (bb && pick(bb, ['charged', 'bodyBatteryChargedValue', 'currentValue'])) ??
        (daily && pick(daily, ['bodyBattery.currentValue', 'bodyBatteryChargedValue'])),
      sleepScore: sleep && pick(sleep, ['sleepScores.overall.value', 'sleepScore', 'overallScore']),
      sleepSeconds: sleep && pick(sleep, ['sleepTimeSeconds', 'totalSleepSeconds', 'durationSeconds']),
      hrvMs: hrv && pick(hrv, ['lastNightAvg', 'weeklyAvg', 'hrvValue', 'averageHrv'])
    };
    return out;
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
    if (summary.sleepSeconds)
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
    const data = {};
    await Promise.all(Object.entries(eps).map(async ([name, path]) => {
      try { data[name] = await getJson(path, token, o.fetchFn); }
      catch (err) { data[name] = null; data[name + 'Error'] = err.message; }
    }));
    return { summary: summarise(data), data };
  }
  const api = { BASE, TOKEN_URL, KEY_PAGE, UNAVAILABLE, isoDate, endpoints,
    obtainToken, getJson, summarise, healthLines, fetchHealth };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisGarmin = api;
})(typeof window !== 'undefined' ? window : globalThis);
