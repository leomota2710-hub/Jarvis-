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
    const r = await f(TOKEN_URL, { method: 'POST', signal: AbortSignal.timeout(12000),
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
  // name, because Garmin describes them beside the rows. When it does and the name
  // is not there, there is nothing to read: another column is another measure.
  function readings(rows, descriptors, indexKey, nameKey, wanted, range) {
    if (!Array.isArray(rows)) return [];
    const named = Array.isArray(descriptors) && descriptors.length > 0;
    const at = (re, usual) => { if (!named) return usual; const d = descriptors.find(x => x && re.test(String(x[nameKey] || ''))); return d && Number.isInteger(d[indexKey]) ? d[indexKey] : -1; };
    const ti = at(/^timestamp/i, 0), vi = at(wanted, 1);
    if (ti < 0 || vi < 0) return [];
    const stamp = v => typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(v) ? v : v + 'Z') : NaN;
    return rows.filter(Array.isArray).map(r => ({ t: stamp(r[ti]), v: num(r[vi]) }))
      .filter(p => Number.isFinite(p.t) && p.v !== null && p.v >= range[0] && p.v <= range[1]).sort((a, b) => a.t - b.t);
  }
  const heartReadings = d => readings(d && d.heartRateValues, d && d.heartRateValueDescriptors, 'index', 'key', /heart/i, [25, 240]);
  const batteryReadings = d => readings(d && d.bodyBatteryValuesArray, d && d.bodyBatteryValueDescriptorDTOList,
    'bodyBatteryValueDescriptorIndex', 'bodyBatteryValueDescriptorKey', /level/i, [0, 100]);
  // Lower limits of zones 1 to 5: his running zones, else the general ones, never those of another sport.
  function zoneFloors(list, running) {
    const rows = unwrapList(list).filter(z => z && typeof z === 'object');
    const z = (running && rows.find(r => r.sport === 'RUNNING')) || rows.find(r => r.sport === 'DEFAULT') || rows.find(r => !r.sport);
    const f = z ? [1,2,3,4,5].map(n => pick(z, ['zone' + n + 'Floor'], [30, 240])) : [];
    return f.length === 5 && f.every((v, i) => v !== null && (!i || v > f[i - 1])) ? f : null;
  }
  // Seconds in each zone between two instants. Garmin has no zone times in
  // this API, so they come from the readings of the day: an approximation.
  function zoneSeconds(points, floors, from, to) {
    if (!floors) return null;
    const inside = points.filter(p => p.t >= from && p.t <= to), out = [0, 0, 0, 0, 0];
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
    const from = Date.parse(start), secs = latestActivity?.duration;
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
  // A time as Garmin writes it, without its zone mark, or '' when no calendar or clock has it.
  function clockTime(v) {
    const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(:\d\d)?(?:\.\d+)?(?:Z|\+00:?00)?$/.exec(typeof v === 'string' ? v : ''); if (!m) return '';
    const full = m[1] + 'T' + m[2] + (m[3] || ':00'), d = new Date(full + 'Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 19) === full ? m[1] + 'T' + m[2] + (m[3] || '') : '';
  }
  const localDay = a => { const day = typeof a?.startTimeLocal === 'string' ? a.startTimeLocal.slice(0, 10) : ''; return clockTime(day + 'T00:00') ? day : ''; };
  // Is there an activity whose local day is not known and may fall between two dates?
  // Local clocks run from 12 hours behind GMT to 14 ahead.
  function undated(rows, kind, from, to) {
    return rows.some(a => {
      if (!a || a.isParent || localDay(a) || !kind.test(String(a.activityType?.typeKey || '').toLowerCase())) return false;
      const gmt = clockTime(a.startTimeGMT); if (!gmt) return true;
      const t = Date.parse(gmt + 'Z'), day = hours => new Date(t + hours * 3600000).toISOString().slice(0, 10);
      return day(-12) <= to && day(14) >= from;
    });
  }
  const RUN = /running|^run$/, STRENGTH = /strength_training|^strength$/;
  function performanceData(activities, vo2, now) {
    const date=monday(now), end=isoDate(now||Date.now());
    const rows=Array.isArray(activities)?activities.filter(a=>a&&localDay(a)&&!a.isParent):null;
    const lost=kind=>rows!==null&&undated(activities,kind,date,end);
    const valid=rows?.filter(a=>a.startTimeLocal.slice(0,10)>=date&&a.startTimeLocal.slice(0,10)<=end)||[];
    const type=a=>String(a.activityType?.typeKey||'').toLowerCase();
    const running=valid.filter(a=>/running|^run$/.test(type(a)));
    const strength=valid.filter(a=>/strength_training|^strength$/.test(type(a)));
    const complete=rows!==null&&!lost(RUN)&&running.every(a=>num(a.distance)!==null&&a.distance>=0);
    const latest=rows?.filter(a=>clockTime(a.startTimeLocal)).sort((a,b)=>b.startTimeLocal.localeCompare(a.startTimeLocal))[0]||null;
    // One that may be newer, on a day nobody knows: then none is called the latest.
    // The same when the day is known but its hour is not one a clock has.
    const since=latest?localDay(latest):'',hourless=rows?.some(a=>!clockTime(a.startTimeLocal)&&localDay(a)>=since);
    const newest=rows&&(hourless||undated(activities,/./,since,end))?null:latest,gym=rows&&!lost(STRENGTH);
    const history=unwrapList(vo2).map(a=>a?.generic).filter(a=>a&&typeof a.calendarDate==='string').map(a=>({date:a.calendarDate,vo2:pick(a,['vo2MaxPreciseValue','vo2MaxValue'],[5,100])})).filter(a=>a.vo2!==null).sort((a,b)=>a.date.localeCompare(b.date));
    const days=[];for(let i=0;i<7;i++){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+i);const k=isoDate(d);if(k>end)break;days.push({date:k,km:complete?running.filter(a=>a.startTimeLocal.slice(0,10)===k).reduce((s,a)=>s+a.distance/1000,0):null});}
    return {weekStart:date,runKm:complete?running.reduce((s,a)=>s+a.distance/1000,0):null,strengthDays:gym?new Set(strength.map(a=>a.startTimeLocal.slice(0,10))).size:null,strengthSessions:gym?strength.length:null,latest:newest,incomplete:lost(RUN)||lost(STRENGTH),history,days};
  }
  // His running and strength between two dates, both included. A figure Garmin did
  // not send for every run is null: a total with a gap in it is not a total.
  function trainingBetween(rows, from, to) {
    const type = a => String(a.activityType?.typeKey || '').toLowerCase(), on = a => a.startTimeLocal.slice(0, 10);
    const all = rows.filter(a => a && localDay(a) && !a.isParent && on(a) >= from && on(a) <= to);
    const runs = all.filter(a => /running|^run$/.test(type(a)));
    const lost = undated(rows, RUN, from, to), total = (key, least) => !lost && runs.every(a => num(a[key]) !== null && a[key] >= least) ? runs.reduce((s, a) => s + a[key], 0) : null;
    const metres = total('distance', 0), seconds = total('duration', 1), beats = runs.length && seconds && total('averageHR', 30) !== null
      ? runs.reduce((s, a) => s + a.averageHR * a.duration, 0) / seconds : null;
    return { from, to, runs: lost ? null : runs.length, km: metres === null ? null : metres / 1000, seconds,
      pace: metres > 0 && seconds ? seconds / (metres / 1000) : null, heart: beats, longestKm: metres === null ? null : Math.max(0, ...runs.map(a => a.distance)) / 1000,
      strengthDays: undated(rows, STRENGTH, from, to) ? null : new Set(all.filter(a => /strength_training|^strength$/.test(type(a))).map(on)).size };
  }
  // This week so far against the same days of last week, and all of last week.
  function compareWeeks(rows, now) {
    if (!Array.isArray(rows)) return null;
    const start = monday(now), day = (from, n) => { const d = new Date(from + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
    const today = isoDate(now || Date.now()), before = day(start, -7);
    return { thisWeek: trainingBetween(rows, start, today), sameDays: trainingBetween(rows, before, day(today, -7)), lastWeek: trainingBetween(rows, before, day(start, -1)) };
  }
  const paceText = s => { const n = Math.round(s); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
  function weekWords(w) {
    const one = n => Math.round(n * 10) / 10;
    return { from: w.from, to: w.to, runs: w.runs === null ? 'unknown' : w.runs, km: w.km === null ? 'unknown' : one(w.km), minutes: w.seconds === null ? 'unknown' : Math.round(w.seconds / 60),
      pace_per_km: w.pace ? paceText(w.pace) : 'unknown', average_heart_rate: w.heart ? Math.round(w.heart) : 'unknown',
      longest_run_km: w.longestKm === null ? 'unknown' : one(w.longestKm), strength_days: w.strengthDays === null ? 'unknown' : w.strengthDays };
  }
  function weeksForVoice(weeks, connected) {
    if (!weeks) return { ok: false, opened: 'health panel', error: connected ? 'Garmin did not return his activities, so there is no comparison.' : 'Garmin is not connected.' };
    return { ok: true, opened: 'health panel, with the comparison at the top', this_week_so_far: weekWords(weeks.thisWeek),
      same_days_last_week: weekWords(weeks.sameDays), all_of_last_week: weekWords(weeks.lastWeek),
      note: 'Compare this week so far with the same days of last week; mention all of last week only as context. A lower pace is faster. Never state a figure marked unknown.' };
  }
  function weeksLine(weeks, lang) {
    const pt = lang === 'pt', n = v => v.toLocaleString(pt ? 'pt-BR' : 'en-GB', { maximumFractionDigits: 1 });
    if (!weeks || weeks.thisWeek.km === null || weeks.sameDays.km === null) return pt ? 'O Garmin não devolveu todas as suas corridas, então não há comparação.' : 'Garmin did not return all your runs, so there is no comparison.';
    const a = weeks.thisWeek, b = weeks.sameDays, pace = w => w.pace ? (pt ? ', ritmo ' : ', pace ') + paceText(w.pace) + ' /km' : '';
    return pt ? 'Esta semana: ' + n(a.km) + ' km em ' + a.runs + (a.runs === 1 ? ' corrida' : ' corridas') + pace(a) + '. Nos mesmos dias da semana passada: ' + n(b.km) + ' km' + pace(b) + '.'
      : 'This week: ' + n(a.km) + ' km in ' + a.runs + (a.runs === 1 ? ' run' : ' runs') + pace(a) + '. The same days last week: ' + n(b.km) + ' km' + pace(b) + '.';
  }
  // His runs of the last months, newest first. What Garmin did not send is null.
  // gmt: only the GMT time came. It is kept as it is: the hour on his watch is not known.
  // unsure: a local time without its zone and an instant in GMT stand so close that nobody
  // can tell which came first. They are listed by what is written, and the screen says so.
  function readRuns(rows) {
    const local = a => clockTime(a.startTimeLocal), gmt = a => clockTime(a.startTimeGMT), instant = a => gmt(a) || local(a), at = a => Date.parse(instant(a) + 'Z');
    return (Array.isArray(rows) ? rows : []).filter(a => a && instant(a) && !a.isParent && /^\d{1,20}$/.test(String(a.activityId)) && /running|^run$/.test(String(a.activityType?.typeKey || '').toLowerCase()))
      .sort((a, b) => instant(b).localeCompare(instant(a))).map((a, _i, all) => {
        const metres = pick(a, ['distance'], [1, 1000000]), seconds = pick(a, ['duration'], [1, 1000000]);
        return { id: String(a.activityId), start: local(a) || instant(a), gmt: !local(a), unsure: all.some(b => !gmt(a) !== !gmt(b) && Math.abs(at(a) - at(b)) <= 14 * 3600000), km: metres === null ? null : metres / 1000, seconds, pace: metres && seconds ? seconds / (metres / 1000) : null,
          heart: pick(a, ['averageHR'], [30, 240]), climb: pick(a, ['elevationGain'], [0, 20000]) };
      });
  }
  // Opened once for the run scene: the list, and the file of one run on demand.
  // The file stays in memory and holds where he ran, so it is never saved.
  async function openRuns(apiKey, opts) {
    const o = opts || {}, token = await obtainToken(apiKey, o.fetchFn), f = o.fetchFn ? o.fetchFn.bind(global) : global.fetch.bind(global);
    const answer = await getJson('/activitylist-service/activities/search/activities?start=0&limit=60&startDate=' + daysAgo(120, o.now) + '&endDate=' + isoDate(o.now || Date.now()), token, o.fetchFn);
    return { list: readRuns(Array.isArray(answer) ? answer : answer?.data), async file(id) {
      if (!/^\d{1,20}$/.test(String(id))) throw new Error('Unknown activity.');
      const r = await f(BASE + '/download-service/files/activity/' + id, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(25000) });
      if (!r.ok) { const e = new Error('Garmin did not send the activity file (HTTP ' + r.status + ')'); e.status = r.status; throw e; }
      return r.arrayBuffer();
    } };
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
    return {...performanceData(normalized,result[1].status==='fulfilled'?result[1].value:null,now),weeks:compareWeeks(normalized,now)};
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
    obtainToken, getJson, summarise, healthLines, fetchHealth, unwrapList, series, performanceData, readRuns, openRuns, compareWeeks, weeksForVoice, weeksLine, paceText, monday, readings, zoneFloors, zoneSeconds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisGarmin = api;
})(typeof window !== 'undefined' ? window : globalThis);
