'use strict';
// The real network with a real recording format: synthetic calls and sentences
// that were kept out of the training (see wakeword/README.md).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { Detector } = require('../wakeword/net.js');
const dir = path.join(__dirname, 'fixtures', 'wakeword');
function hears(file) {
  const b = fs.readFileSync(path.join(dir, file)), d = new Detector(), x = new Float32Array(16000 + (b.length - 44) / 2 + 16000);
  for (let i = 0; i < x.length; i++) x[i] = Math.sin(i * 12.9898) * 0.0008;
  for (let i = 0; i < (b.length - 44) / 2; i++) x[16000 + i] += b.readInt16LE(44 + 2 * i) / 32768;
  let times = 0;
  for (let i = 0; i + 1280 <= x.length; i += 1280) if (d.push(x.subarray(i, i + 1280)).heard) times++;
  return times;
}
test('hears the name once, in English and in Brazilian Portuguese', () => {
  for (const f of ['call-en.wav', 'call-pt.wav']) assert.equal(hears(f), 1, f);
});
test('is not called by words that sound close', () => {
  assert.equal(hears('other-pt.wav'), 0);
});
