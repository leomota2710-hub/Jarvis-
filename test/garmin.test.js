'use strict';
const assert = require('assert');
const G = require('../renderer/garmin.js');
assert.ok(G.TOKEN_URL.startsWith('https://personal.connectapi.garmin.com/'));
assert.ok(G.KEY_PAGE.includes('personalApiToken'));
assert.ok(G.UNAVAILABLE.includes('training readiness'));
const eps = G.endpoints(new Date('2026-12-22T12:00:00Z'));
assert.ok(eps.daily.includes('2026-12-15') && eps.daily.includes('2026-12-22'));
assert.ok(eps.hrv.includes('/hrv-service/hrv/daily/'));
(async () => {
  const calls = [];
  const fakeFetch = async (url, opts) => {
    calls.push([url, opts && opts.headers]);
    if (url === G.TOKEN_URL) return { ok: true, text: async () => 'jwt-token-xyz' };
    // Real documented shapes: daily {data:[...]} nested .value fields,
    // HRV {hrvSummaries:[...]}, BB values array, sleep array.
    const J = v => ({ ok: true, status: 200, text: async () => JSON.stringify(v) });
    if (url.includes('dailysummaries')) return J({ data: [
      { calendarDate: '2026-12-21', movement: { steps: { value: 6079 } }, heartRate: { restingValue: 57 }, stress: { avgLevel: 28 }, bodyBattery: { latestValue: 41, maxValue: 82 } },
      { calendarDate: '2026-12-22', movement: { steps: { value: 12069 } }, heartRate: { restingValue: 53 }, stress: { avgLevel: 31 }, bodyBattery: { latestValue: 84, maxValue: 90, chargedValue: 55 } }] });
    if (url.includes('dailySleep')) return J([{ calendarDate: '2026-12-22', sleepScores: { overall: { value: 46 } }, sleepTimeSeconds: 15180 }]);
    if (url.includes('/hrv/')) return J({ hrvSummaries: [{ calendarDate: '2026-12-22', lastNightAvg: 62, weeklyAvg: 58 }] });
    if (url.includes('bodyBattery')) return J([{ date: '2026-12-22', charged: 55, drained: 30, highestValue: 90, bodyBatteryValuesArray: [[1, 70], [2, 84]] }]);
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const { summary, diagnostics } = await G.fetchHealth('secret-key', { fetchFn: fakeFetch, now: new Date('2026-12-22T12:00:00Z') });
  assert.strictEqual(calls[0][1].Authorization, 'ApiKey secret-key');
  assert.ok(calls.slice(1).every(c => c[1].Authorization === 'Bearer jwt-token-xyz'));
  assert.strictEqual(summary.steps, 12069);
  assert.strictEqual(summary.restingHr, 53);
  assert.strictEqual(summary.sleepScore, 46);
  assert.strictEqual(summary.hrvMs, 62);
  assert.strictEqual(summary.bodyBattery, 84);
  const lines = G.healthLines(summary, 'en').join('\n');
  assert.ok(lines.includes('Body Battery: 84'));
  assert.ok(lines.includes('Sleep: 4h13'));
  assert.ok(/not in Garmin's Personal API/.test(lines), 'honest unavailable note');
  assert.ok(!lines.includes('secret-key'), 'key never in output');
  assert.strictEqual(summary.stress, 31);
  assert.ok(diagnostics.join(' ').includes('daily: HTTP 200, 2 rows'), 'diagnostics rows: '+diagnostics);
  assert.ok(!diagnostics.join(' ').includes('secret-key'), 'key never in diagnostics');
  // 204 empty range + envelope variants
  assert.strictEqual(G.summarise({daily:null,sleep:{data:[{sleepTimeSeconds:3600}]},hrv:{hrvSummary:{lastNightAvg:50}},bodyBattery:null}).hrvMs, 50);
  await assert.rejects(() => G.obtainToken('', fakeFetch), /No Garmin/);
  await assert.rejects(() => G.obtainToken('k', async () => ({ ok: false, status: 401, text: async () => '' })), /expired/);
  console.log('garmin.test.js PASS');
})();

// Wiring regression (Senior Dev v0.20 H1/H2): Save must persist the
// Garmin key (so Remove-all + Save removes it) and CSP must allow it.
const fs2 = require('fs'); const path2 = require('path');
const appSrc = fs2.readFileSync(path2.join(__dirname,'..','renderer','app.js'),'utf8');
const htmlSrc = fs2.readFileSync(path2.join(__dirname,'..','renderer','index.html'),'utf8');
assert.ok(appSrc.includes("const nextGarmin = ($('#key-garmin')?.value || '').trim();") && appSrc.includes("await saveCredentials(nextKeys, nextGarmin, nextGoogle)") && appSrc.includes("settings.garminKey = nextGarmin;"),
  'saveSettings persists Garmin key');
assert.ok((appSrc.match(/settings\.garminKey =/g)||[]).length >= 2, 'garmin key read on save and sync');
assert.ok(htmlSrc.includes('https://personal.connectapi.garmin.com'), 'CSP allows Garmin host');
// Sentinel honesty
assert.ok(!G.healthLines({stress:-1,restingHr:0,hrvMs:0,sleepSeconds:17980},'en').join(' ').match(/-1|0 bpm|0 ms|4h60/),
  'no sentinel/rounding nonsense in health lines');
console.log('garmin wiring ok');

const HC = require('../renderer/healthcharts.js');
const fixtureSeries = {
  daily: [{date:'2026-12-21',steps:6079,restingHr:57,stress:28,bodyBattery:41},
          {date:'2026-12-22',steps:12069,restingHr:53,stress:31,bodyBattery:84}],
  sleep: [{date:'2026-12-22',score:46,seconds:15180,deep:3600,light:7200,rem:3000,awake:1380}],
  hrv: [{date:'2026-12-22',hrv:62}] };
const gfx = HC.healthGraphics(fixtureSeries, {bodyBattery:84});
for (const t of ['Body Battery','Sleep stages','HRV (ms)','Stress','Steps','Resting HR','Deep','REM'])
  assert.ok(gfx.includes(t), 'chart present: '+t);
assert.ok(gfx.includes('<svg') && gfx.includes('12,069'), 'steps formatted');
assert.ok(HC.healthGraphics({}, {}).includes('No data from Garmin'), 'honest empty state');
assert.ok(!HC.healthGraphics(fixtureSeries,{bodyBattery:84}).includes('<script'), 'no script injection');
console.log('health charts ok');

// Senior Dev v0.21 H1/H2/M1: sentinels, peak-not-current, empty latest row
const sent = G.summarise({
  daily: { data: [{ calendarDate:'2026-12-22', movement:{steps:{value:-1}}, heartRate:{restingValue:0},
    stress:{avgLevel:-1}, bodyBattery:{latestValue:-1, maxValue:90, chargedValue:55} }] },
  sleep: [{ calendarDate:'2026-12-21', sleepScores:{overall:{value:70}}, sleepTimeSeconds:25200 },
          { calendarDate:'2026-12-22' }],
  hrv: { hrvSummaries: [{ calendarDate:'2026-12-22', lastNightAvg:-1, weeklyAvg:58 }] },
  bodyBattery: [{ date:'2026-12-22', charged:55, highestValue:90, bodyBatteryValuesArray:[[1,84]] }] });
assert.strictEqual(sent.stress, null); assert.strictEqual(sent.restingHr, null);
assert.strictEqual(sent.steps, null); assert.strictEqual(sent.hrvMs, null);
assert.strictEqual(sent.bodyBattery, 84, 'BB falls back to values array, not peak/charged/sentinel');
assert.strictEqual(sent.sleepScore, 70, 'empty today sleep row does not shadow yesterday');
assert.ok(!G.healthLines({sleepSeconds:-1},'en').join(' ').includes('-1h'));
assert.ok(HC.gauge('Body Battery', -1).includes('No data'), 'gauge rejects sentinel');
const ser = G.series({ daily:{data:[{calendarDate:'2026-12-22',stress:{avgLevel:-2},bodyBattery:{maxValue:90}}]},
  sleep:[{calendarDate:'2026-12-22',deepSleepSeconds:3600,lightSleepSeconds:7200,remSleepSeconds:3000,awakeSleepSeconds:600}],
  hrv:{hrvSummaries:[{calendarDate:'2026-12-22',lastNightAvg:62}]} });
assert.strictEqual(ser.daily[0].stress, null); assert.strictEqual(ser.daily[0].bodyBattery, null);
assert.strictEqual(ser.sleep[0].deep, 3600); assert.strictEqual(ser.hrv[0].hrv, 62);
console.log('sentinel/peak/empty-row ok');

// Recency: sentinel today must not let yesterday beat endpoint current
const rec = G.summarise({
  daily: { data: [{calendarDate:'2026-12-21',bodyBattery:{latestValue:41}},
                  {calendarDate:'2026-12-22',bodyBattery:{latestValue:-1,maxValue:90}}] },
  bodyBattery: [{date:'2026-12-22',bodyBatteryValuesArray:[[1,70],[2,84],[3,-1]]}] });
assert.strictEqual(rec.bodyBattery, 84, 'endpoint current wins, sentinel tail skipped');
const appSrc2 = require('fs').readFileSync(require('path').join(__dirname,'..','renderer','app.js'),'utf8');
const healthPanel = appSrc2.slice(appSrc2.indexOf('async function renderHealthPanel'), appSrc2.indexOf('async function renderMemoryPanel'));
assert.ok(healthPanel.indexOf("const wait = hudEl('p'") > 0 && healthPanel.indexOf("const wait = hudEl('p'") < healthPanel.indexOf('try {') && healthPanel.indexOf('wait.remove()') > healthPanel.indexOf('catch (err)'),
  'the waiting note is made before the try and removed on success and on failure');
console.log('bb recency ok');
