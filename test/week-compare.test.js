'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const G = require('../renderer/garmin.js'), T = require('../renderer/training.js'), V = require('../renderer/voice-tools.js');
const now = new Date('2026-12-23T18:00:00'); // a Wednesday
const run = (day, km, minutes, hr = 150, more) => ({ startTimeLocal: day + ' 07:00:00', distance: km * 1000, duration: minutes * 60, averageHR: hr, activityType: { typeKey: 'running' }, ...more });
const rows = [run('2026-12-21', 10, 50, 140), run('2026-12-23', 6, 30, 160), run('2026-12-14', 8, 44), run('2026-12-19', 20, 120), run('2026-12-13', 99, 500), { startTimeLocal: '2026-12-22 18:00:00', activityType: { typeKey: 'strength_training' } }];

test('this week so far is set against the same days of last week', () => {
  const w = G.compareWeeks(rows, now);
  assert.deepEqual([w.thisWeek.runs, w.thisWeek.km, w.thisWeek.seconds, w.thisWeek.strengthDays, w.thisWeek.longestKm], [2, 16, 4800, 1, 10]);
  assert.equal(w.thisWeek.pace, 300); assert.equal(w.thisWeek.heart, 147.5, 'weighted by time');
  assert.deepEqual([w.sameDays.from, w.sameDays.to, w.sameDays.km], ['2026-12-14', '2026-12-16', 8]);
  assert.deepEqual([w.lastWeek.runs, w.lastWeek.km], [2, 28]);
  assert.equal(G.weeksForVoice(w, true).this_week_so_far.pace_per_km, '5:00');
  assert.match(G.weeksLine(w, 'pt'), /16 km em 2 corridas, ritmo 5:00 \/km.*8 km, ritmo 5:30/);
});
test('missing figures are never filled in', () => {
  const w = G.compareWeeks([run('2026-12-21', 10, 50, null), { ...run('2026-12-22', 5, 25), distance: undefined }], now);
  assert.equal(w.thisWeek.km, null); assert.equal(w.thisWeek.pace, null); assert.equal(w.thisWeek.heart, null);
  assert.equal(G.weeksForVoice(w, true).this_week_so_far.km, 'unknown'); assert.match(G.weeksLine(w, 'en'), /no comparison/);
  assert.equal(G.compareWeeks(null, now), null); assert.equal(G.weeksForVoice(null, false).ok, false);
  const none = G.compareWeeks([], now); assert.equal(none.thisWeek.km, 0); assert.equal(none.thisWeek.pace, null);
});
test('asking in his own words, and by the voice tool', () => {
  for (const t of ['Jarvis, como foi meu desempenho na corrida esta semana?', 'como foram minhas corridas essa semana', 'compare minhas corridas com a semana passada']) assert.deepEqual(T.detectCommand(t), { type: 'compare', lang: 'pt' }, t);
  for (const t of ['How was my running this week?', 'compare my running with last week']) assert.deepEqual(T.detectCommand(t), { type: 'compare', lang: 'en' }, t);
  for (const t of ['compare com a semana passada', 'como foi a corrida do ouro']) assert.equal(T.detectCommand(t), null, t);
  assert.deepEqual(V.checkArgs('get_health', { compare: 'week' }).args, { compare: 'week' }); assert.deepEqual(V.checkArgs('get_health', { compare: 'x' }).args, { compare: '' });
  assert.ok(V.checkArgs('change_voice', { voice: 'male' }).ok); assert.ok(!V.checkArgs('change_voice', { voice: 'constructor' }).ok);
  const voices = V.DEFINITIONS.find(d => d.name === 'change_voice').parameters.properties.voice.enum.slice(2), known = Object.keys(require('../renderer/voice.js').VOICE_PROFILES);
  assert.deepEqual([...voices].sort(), known.sort());
});
