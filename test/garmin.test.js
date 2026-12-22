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
    if (url.includes('dailysummaries')) return { ok: true, json: async () => [{ movement: { totalSteps: 12069 }, heartRate: { restingHeartRate: 53 }, stress: { averageStressLevel: 31 } }] };
    if (url.includes('dailySleep')) return { ok: true, json: async () => [{ sleepScores: { overall: { value: 46 } }, sleepTimeSeconds: 15180 }] };
    if (url.includes('/hrv/')) return { ok: true, json: async () => [{ lastNightAvg: 62 }] };
    if (url.includes('bodyBattery')) return { ok: true, json: async () => [{ charged: 84 }] };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const { summary } = await G.fetchHealth('secret-key', { fetchFn: fakeFetch, now: new Date('2026-12-22T12:00:00Z') });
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
  await assert.rejects(() => G.obtainToken('', fakeFetch), /No Garmin/);
  await assert.rejects(() => G.obtainToken('k', async () => ({ ok: false, status: 401, text: async () => '' })), /expired/);
  console.log('garmin.test.js PASS');
})();

// Wiring regression (Senior Dev v0.20 H1/H2): Save must persist the
// Garmin key (so Remove-all + Save removes it) and CSP must allow it.
const fs2 = require('fs'); const path2 = require('path');
const appSrc = fs2.readFileSync(path2.join(__dirname,'..','renderer','app.js'),'utf8');
const htmlSrc = fs2.readFileSync(path2.join(__dirname,'..','renderer','index.html'),'utf8');
assert.ok(appSrc.includes("settings.garminKey = ($('#key-garmin')?.value || '').trim();"),
  'saveSettings persists Garmin key');
assert.ok((appSrc.match(/settings\.garminKey =/g)||[]).length >= 2, 'garmin key read on save and sync');
assert.ok(htmlSrc.includes('https://personal.connectapi.garmin.com'), 'CSP allows Garmin host');
// Sentinel honesty
assert.ok(!G.healthLines({stress:-1,restingHr:0,hrvMs:0,sleepSeconds:17980},'en').join(' ').match(/-1|0 bpm|0 ms|4h60/),
  'no sentinel/rounding nonsense in health lines');
console.log('garmin wiring ok');
