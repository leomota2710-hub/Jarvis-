'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const T = require('../renderer/voicetimes.js');
const store = (all = {}) => ({ get: (k, d) => all[k] ?? d, set: (k, v) => { all[k] = v; }, all });

test('only numbers are kept, never what was said', () => {
  const s = store();
  T.add(s, { mode: 'classic', hear: 800, think: 1500, voice: 1200, total: 3500, text: 'segredo inventado', net: '4g' });
  T.add(s, { heard: 'echo', after: 170, words: 'segredo inventado' }); T.add(s, { mode: 'live', net: 'segredo inventado', total: 900 }); T.add(s, { total: NaN }); T.add(s, null);
  assert.equal(s.all.voiceTimes.length, 3); assert.doesNotMatch(JSON.stringify(s.all), /segredo/);
  for (let i = 0; i < T.LIMIT + 20; i++) T.add(s, { total: 1 }); assert.equal(s.all.voiceTimes.length, T.LIMIT);
});
test('median, slow end and sample by mode', () => {
  const list = [1, 2, 3, 4, 10].map(n => ({ mode: 'classic', hear: n * 100, think: n * 100, voice: n * 100, total: n * 1000 })).concat([{ mode: 'live', total: 700 }, { heard: 'request' }, { heard: 'echo' }]);
  const s = T.summary(list);
  assert.deepEqual(s.classic.total, { median: 3000, tail: 10000, n: 5 }); assert.equal(s.live.total.median, 700); assert.equal(s.classic.heard.echo, 1);
  const pt = T.report(list, true); assert.match(pt, /metade em até 3,0 s, quase todas em até 10,0 s \(5 respostas\)/); assert.match(pt, /minha própria voz 1/); assert.match(pt, /a espera antes disso não aparece/);
  assert.match(T.report([{ total: 900, mac: true }], true), /Em 1, a voz foi a do Mac: o tempo é uma estimativa/);
  assert.match(T.report([], false), /not measured/); assert.doesNotThrow(() => T.report('broken', true));
});
test('asked for by name, and nothing else', () => {
  for (const t of ['tempos da voz', 'Mostra os tempos da voz', 'Jarvis, voice times']) assert.ok(T.asked(t), t);
  for (const t of ['tempos difíceis', 'que voz é essa?', 'tempos da voz do Brasil', '']) assert.ok(!T.asked(t), t);
});
