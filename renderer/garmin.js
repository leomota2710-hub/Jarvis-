(function (global) {
  'use strict';
  const BASE = 'https://personal.connectapi.garmin.com';
  const TOKEN_URL = BASE + '/personalapitoken-service/personal-api/personal-api-key/token';
  const KEY_PAGE = 'https://connect.garmin.com/app/settings/personalApiToken';
  const UNAVAILABLE = ['training readiness', 'training status', 'acute/chronic load'];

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
    const r = await f(BASE + path, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(12000) });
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
  const MS = [0, 86400000];
  // "Local" timestamps carry the clock on the wall: read it as written.
  function wallClock(v) {
    if (typeof v === 'number' && Number.isFinite(v)) return new Date(v).toISOString().slice(11, 16);
    const m = /T(\d\d:\d\d)/.exec(String(v || ''));
    return m ? m[1] : '';
  }
  // Readings through one day, as [{ t: epoch ms, v }]. Columns are found by
  // name, because Garmin describes them beside the rows.
  function readings(rows, descriptors, indexKey, nameKey, wanted, range) {
    if (!Array.isArray(rows)) return [];
    const columns = Array.isArray(descriptors) && descriptors.length ? descriptors : null;
    const at = (re, fallback) => { if (!columns) return fallback; const d = columns.find(x => x && re.test(String(x[nameKey] || ''))); return d && Number.isInteger(d[indexKey]) && d[indexKey] >= 0 ? d[indexKey] : -1; };
    const ti = at(/^timestamp/i, 0), vi = at(wanted, 1);
    if (ti < 0 || vi < 0 || ti === vi) return [];
    const stamp = v => typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(v) ? v : v + 'Z') : NaN;
    return rows.filter(Array.isArray).map(r => ({ t: stamp(r[ti]), v: num(r[vi]) }))
      .filter(p => Number.isFinite(p.t) && p.v !== null && p.v >= range[0] && p.v <= range[1]).sort((a, b) => a.t - b.t);
  }
  const heartReadings = d => readings(d && d.heartRateValues, d && d.heartRateValueDescriptors, 'index', 'key', /heart/i, [25, 240]);
  const batteryReadings = d => readings(d && d.bodyBatteryValuesArray, d && d.bodyBatteryValueDescriptorDTOList,
    'bodyBatteryValueDescriptorIndex', 'bodyBatteryValueDescriptorKey', /level/i, [0, 100]);
  // Lower limits of zones 1 to 5: his running zones, else the general ones.
  function zoneFloors(list, running) {
    const rows = unwrapList(list).filter(z => z && typeof z === 'object');
    const z = (running && rows.find(r => String(r.sport).toUpperCase() === 'RUNNING')) || rows.find(r => String(r.sport).toUpperCase() === 'DEFAULT');
    const f = z ? [1,2,3,4,5].map(n => pick(z, ['zone' + n + 'Floor'], [30, 240])) : [];
    return f.length === 5 && f.every((v, i) => v !== null && (!i || v > f[i - 1])) ? f : null;
  }
  // Seconds in each zone between two instants. Garmin has no zone times in
  // this API, so they come from the readings of the day: an approximation.
  function zoneSeconds(points, floors, from, to) {
    if (!Array.isArray(floors) || floors.length !== 5 || !floors.every((v,i)=>Number.isFinite(v) && (!i || v > floors[i-1])) || !Number.isFinite(from) || !Number.isFinite(to) || to <= from) return null;
    const inside = [...new Map(points.filter(p => Number.isFinite(p.t) && Number.isFinite(p.v) && p.v >= 25 && p.v <= 240 && p.t >= from && p.t <= to).map(p=>[p.t,p])).values()].sort((a,b)=>a.t-b.t), out = [0, 0, 0, 0, 0];
    if (inside.length < 3) return null;
    inside.forEach((p, i) => {
      const next = i + 1 < inside.length ? inside[i + 1].t : to, zone = floors.filter(f => p.v >= f).length;
      if (zone) out[zone - 1] += Math.min(300000, Math.max(0, next - p.t)) / 1000;
    });
    return out.some(Boolean) ? out : null;
  }
  // Optional detail of the day. Whatever fails is only noted: the charts
  // that need it say so, and the rest of the page stays.
  async function fetchDay(token, o, latestActivity, diagnostics) {
    const now = o.now || Date.now(), today = isoDate(now), day = { date: today, heart: [], battery: [], floors: null, zones: null };
    const read = async (name, path) => {
      try { const r = await getJson(path, token, o.fetchFn); diagnostics.push(name + ': HTTP 200'); return r; }
      catch (err) { diagnostics.push(name + ': ' + err.message); return null; }
    };
    const heartOf = date => read('heart ' + date, '/wellness-service/wellness/dailyHeartRate?date=' + date);
    const start = String(latestActivity?.startTimeLocal || '').replace(' ', 'T'), on = start.slice(0, 10);
    const [heart, battery, zones, other] = await Promise.all([heartOf(today),
      read('battery today', '/wellness-service/wellness/bodyBattery/reports/daily?startDate=' + today + '&endDate=' + today + '&chunks=48'),
      read('zones', '/biometric-service/heartRateZones/v2'), on && on !== today ? heartOf(on) : null]);
    day.heart = heartReadings(heart); day.battery = batteryReadings(unwrapList(battery)[0]);
    day.floors = zoneFloors(zones);
    // Prefer the actual GMT instant when supplied: startTimeLocal is a
    // wall clock and may be from another time zone (e.g. while travelling).
    const gmt = String(latestActivity?.startTimeGMT || '').replace(' ', 'T');
    const absolute = gmt ? Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(gmt) ? gmt : gmt + 'Z') : NaN;
    const from = Number.isFinite(absolute) ? absolute : Date.parse(start), secs = latestActivity?.duration;
    if (Number.isFinite(from) && secs > 0) day.zones = zoneSeconds(on === today ? day.heart : heartReadings(other),
      zoneFloors(zones, /running/.test(latestActivity.activityType?.typeKey || '')), from, from + secs * 1000);
    return day;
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
        bodyBattery: pick(r, ['bodyBattery.latestValue','bodyBattery.endOfDayValue','bodyBattery.currentValue'], R.pct),
        batteryLow: pick(r, ['bodyBattery.minValue'], R.pct), batteryHigh: pick(r, ['bodyBattery.maxValue'], R.pct),
        charged: pick(r, ['bodyBattery.chargedValue'], R.pct), drained: pick(r, ['bodyBattery.drainedValue'], R.pct),
        stepsGoal: pick(r, ['movement.steps.goal'], [1,1000000]),
        moderate: pick(r, ['intensityMinutes.moderate'], [0,1440]), vigorous: pick(r, ['intensityMinutes.vigorous'], [0,1440]),
        minutesGoal: pick(r, ['intensityMinutes.goal'], [1,10080]),
        stressRest: pick(r, ['stress.restDurationInMillis'], MS), stressLow: pick(r, ['stress.lowStressDurationInMillis'], MS),
        stressMedium: pick(r, ['stress.mediumStressDurationInMillis'], MS), stressHigh: pick(r, ['stress.highStressDurationInMillis'], MS) })),
      sleep: sortedRows(d.sleep).map(r => ({
        date: r.calendarDate || r.date || '',
        score: pick(r, ['sleepScores.overall.value','sleepScore','overallScore'], R.pct),
        seconds: pick(r, ['sleepTimeSeconds','totalSleepSeconds','durationSeconds'], R.secs),
        deep: pick(r, ['deepSleepSeconds'], [0,172800]), light: pick(r, ['lightSleepSeconds'], [0,172800]),
        rem: pick(r, ['remSleepSeconds'], [0,172800]), awake: pick(r, ['awakeSleepSeconds'], [0,172800]),
        start: wallClock(r.sleepStartTimestampLocal), end: wallClock(r.sleepEndTimestampLocal),
        ideal: Object.fromEntries([['deep','deepPercentage'],['light','lightPercentage'],['rem','remPercentage']].map(([k, name]) =>
          [k, [pick(r, ['sleepScores.' + name + '.idealStartInSeconds'], [0,86400]), pick(r, ['sleepScores.' + name + '.idealEndInSeconds'], [1,86400])]])
          .filter(([, v]) => v[0] !== null && v[1] !== null)) })),
      hrv: sortedRows(d.hrv).map(r => ({
        date: r.calendarDate || r.date || '',
        hrv: pick(r, ['lastNightAvg'], [1,500]), weekly: pick(r, ['weeklyAvg'], [1,500]),
        status: typeof r.status === 'string' ? r.status : '', lowUpper: pick(r, ['baseline.lowUpper'], [1,500]),
        balancedLow: pick(r, ['baseline.balancedLow'], [1,500]), balancedUpper: pick(r, ['baseline.balancedUpper'], [1,500]) }))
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
      ? 'Training readiness, training status e carga aguda/crônica não estão disponíveis nesta integração Garmin.'
      : 'Training readiness, training status and acute/chronic load are not in Garmin\'s Personal API.');
    return lines;
  }
  function monday(now) {
    const d=new Date(now||Date.now()); d.setDate(d.getDate()-((d.getDay()+6)%7));return isoDate(d);
  }
  function performanceData(activities, vo2, now) {
    const date=monday(now), end=isoDate(now||Date.now());
    const rows=Array.isArray(activities)?activities.filter(a=>a&&typeof a.startTimeLocal==='string'&&!a.isParent):null;
    const valid=rows?.filter(a=>a.startTimeLocal.slice(0,10)>=date&&a.startTimeLocal.slice(0,10)<=end)||[];
    const type=a=>String(a.activityType?.typeKey||'').toLowerCase();
    const running=valid.filter(a=>/running|^run$/.test(type(a)));
    const strength=valid.filter(a=>/strength_training|^strength$/.test(type(a)));
    const complete=rows!==null&&running.every(a=>num(a.distance)!==null&&a.distance>=0);
    const latest=rows?.slice().sort((a,b)=>b.startTimeLocal.localeCompare(a.startTimeLocal))[0]||null;
    const history=unwrapList(vo2).map(a=>a?.generic).filter(a=>a&&typeof a.calendarDate==='string').map(a=>({date:a.calendarDate,vo2:pick(a,['vo2MaxPreciseValue','vo2MaxValue'],[5,100])})).filter(a=>a.vo2!==null).sort((a,b)=>a.date.localeCompare(b.date));
    const days=[];for(let i=0;i<7;i++){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+i);const k=isoDate(d);if(k>end)break;days.push({date:k,km:complete?running.filter(a=>a.startTimeLocal.slice(0,10)===k).reduce((s,a)=>s+a.distance/1000,0):null});}
    return {weekStart:date,runKm:complete?running.reduce((s,a)=>s+a.distance/1000,0):null,strengthDays:rows?new Set(strength.map(a=>a.startTimeLocal.slice(0,10))).size:null,strengthSessions:rows?strength.length:null,latest,history,days};
  }
  async function fetchPerformance(token,o) {
    const now=o.now||Date.now(),today=isoDate(now),start=daysAgo(90,now);
    const result=await Promise.allSettled([
      getJson('/activitylist-service/activities/search/activities?start=0&limit=100&startDate='+daysAgo(30,now)+'&endDate='+today,token,o.fetchFn),
      getJson('/metrics-service/metrics/maxmet/daily/'+start+'/'+today+'?sport=RUNNING',token,o.fetchFn)
    ]);
    const acts=result[0].status==='fulfilled'?result[0].value:null;
    const list=Array.isArray(acts)?acts:Array.isArray(acts?.data)?acts.data:null;
    // A full result page may truncate the week; do not report an incomplete total.
    const normalized=list&&list.length<100?list:null;
    return performanceData(normalized,result[1].status==='fulfilled'?result[1].value:null,now);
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
    const performance=o.performance?await fetchPerformance(token,o):null;
    const day=o.day?await fetchDay(token,o,performance?.latest,diagnostics):null;
    return { summary: summarise(data), series: series(data), data, diagnostics, performance, day };
  }
  const api = { BASE, TOKEN_URL, KEY_PAGE, UNAVAILABLE, isoDate, endpoints,
    obtainToken, getJson, summarise, healthLines, fetchHealth, unwrapList, series, performanceData, monday, readings, zoneFloors, zoneSeconds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisGarmin = api;
})(typeof window !== 'undefined' ? window : globalThis);
