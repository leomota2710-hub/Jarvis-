'use strict';
const assert = require('node:assert/strict');
const G = require('../renderer/garmin'), Charts = require('../renderer/healthcharts');
// Columns are found by name, impossible values are dropped, order is by time.
assert.deepEqual(G.readings([[70, 2000], [500, 3000], [60, 1000], null], [{ index: 1, key: 'timestamp' }, { index: 0, key: 'heartrate' }], 'index', 'key', /heart/i, [25, 240]), [{ t: 1000, v: 60 }, { t: 2000, v: 70 }]);
assert.deepEqual(G.readings(undefined), []);
// Zones: running limits for a run, the general ones otherwise, none if broken.
const zone = (sport, first) => Object.fromEntries([['sport', sport], ...[0, 1, 2, 3, 4].map(i => ['zone' + (i + 1) + 'Floor', first + i * 20])]);
const list = [zone('DEFAULT', 90), zone('RUNNING', 100)];
assert.deepEqual(G.zoneFloors(list, true), [100, 120, 140, 160, 180]);
assert.deepEqual(G.zoneFloors(list, false), [90, 110, 130, 150, 170]);
assert.equal(G.zoneFloors([{ sport: 'DEFAULT', zone1Floor: 90 }], false), null);
// Time in zones only counts the activity, and a gap never counts whole.
const minute = 60000, points = [[0, 95], [1, 115], [2, 115], [3, 80], [30, 175]].map(([m, v]) => ({ t: m * minute, v }));
assert.deepEqual(G.zoneSeconds(points, [90, 110, 130, 150, 170], 0, 31 * minute), [60, 120, 0, 0, 60]);
assert.deepEqual(G.zoneSeconds([0, 1, 60].map(m => ({ t: m * minute, v: 100 })), [90, 110, 130, 150, 170], 0, 61 * minute), [420, 0, 0, 0, 0]);
assert.equal(G.zoneSeconds(points.slice(0, 2), [90, 110, 130, 150, 170], 0, minute), null);
(async () => {
  const now = new Date('2026-12-22T12:00:00Z'), J = v => ({ ok: true, status: 200, text: async () => JSON.stringify(v) });
  const base = Date.parse('2026-12-22T08:00:00Z');
  const run = extra => G.fetchHealth('k', { now, day: true, fetchFn: async url => {
    if (url === G.TOKEN_URL) return { ok: true, text: async () => 'jwt' };
    if (url.includes('dailysummaries')) return J({ data: [{ calendarDate: '2026-12-22', bodyBattery: { latestValue: 84 } }] });
    return (extra && extra(url)) || { ok: false, status: 404, json: async () => ({}) };
  } });
  const full = await run(url => url.includes('dailyHeartRate') ? J({ heartRateValues: [[base, 60], [base + minute, 72]] })
    : url.includes('chunks=') ? J([{ bodyBatteryValuesArray: [[base, 'MEASURED', 80]], bodyBatteryValueDescriptorDTOList: [{ bodyBatteryValueDescriptorIndex: 0, bodyBatteryValueDescriptorKey: 'timestamp' }, { bodyBatteryValueDescriptorIndex: 2, bodyBatteryValueDescriptorKey: 'bodyBatteryLevel' }] }])
    : url.includes('heartRateZones') ? J(list) : null);
  assert.deepEqual(full.day.heart.map(p => p.v), [60, 72]);
  assert.deepEqual(full.day.battery, [{ t: base, v: 80 }]);
  assert.deepEqual(full.day.floors, [90, 110, 130, 150, 170]);
  // A key without these permissions still gets the rest of the page.
  const poor = await run();
  assert.equal(poor.summary.bodyBattery, 84);
  assert.deepEqual([poor.day.heart, poor.day.battery, poor.day.floors, poor.day.zones], [[], [], null, null]);
  for (const lang of ['pt', 'en']) for (const r of [full, poor]) {
    const html = Charts.healthGraphics(r.series, r.summary, null, lang, r.day);
    assert.ok(html.includes('Body Battery') && !/NaN|undefined|Infinity/.test(html));
  }
  assert.ok(!/NaN|undefined/.test(Charts.healthGraphics(null, null, null, 'en', null)));
  console.log('garmin day: all passed');
})();
