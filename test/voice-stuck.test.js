'use strict';
// A voice that never says it ended, or that nobody can hear: JARVIS leaves "Speaking" by himself,
// the Mac reads what was not heard, and the conversation goes on. Invented data, no network.
const { test } = require('node:test'), assert = require('node:assert/strict'), { EventEmitter } = require('node:events');
const R = require('../renderer/realtime'), { createSystemVoice } = require('../system-voice');

// A live conversation with a clock of its own. energy: what reached the speakers so far; null when the browser cannot tell.
function live(opts = {}) {
  const t = { now: 1000, energy: 0, states: [], silent: [], sent: [] };
  const c = new R.RealtimeVoiceClient({ apiKey: 'x', fetchImpl: async () => {}, nowImpl: () => t.now, watchMs: 1e9,
    onState: s => t.states.push(s), onSilent: (said, runs) => { t.silent.push(said); t.runs = runs; return opts.reading; }, ...opts });
  c._closed = false; c.state = 'listening';
  c._dc = { readyState: 'open', send: s => t.sent.push(JSON.parse(s)), close() {} };
  c._audio = { muted: false, paused: false, play: async () => { t.plays = (t.plays || 0) + 1; } };
  c._pc = { close() {}, getStats: async () => new Map(t.energy == null ? [] : [['a', { type: 'inbound-rtp', kind: 'audio', totalAudioEnergy: t.energy }]]) };
  t.ev = ev => c._onMessage(JSON.stringify(ev));
  t.reply = (id, words, { started = true, done = true } = {}) => {
    t.ev({ type: 'response.created', response: { id } });
    if (started) t.ev({ type: 'output_audio_buffer.started', response_id: id });
    t.ev({ type: 'response.output_audio_transcript.delta', response_id: id, item_id: 'i' + id, delta: words });
    if (done) { t.ev({ type: 'response.output_audio_transcript.done', response_id: id, item_id: 'i' + id, transcript: words }); t.ev({ type: 'response.done', response: { id, status: 'completed', output: [] } }); }
  };
  // seconds pass, with or without sound
  t.pass = async (seconds, sound) => { for (let i = 0; i < seconds; i++) { t.now += 1000; if (sound) t.energy += 0.002; await c._checkVoice(); } };
  t.types = () => t.sent.map(x => x.type);
  return { c, t };
}

test('live: the end of the sound never comes, and he is not left in Speaking', async () => {
  const { c, t } = live(); t.reply('r1', 'O Scout já está trabalhando.');
  assert.equal(c.state, 'speaking');
  await t.pass(4, true); assert.equal(c.state, 'speaking', 'still being heard');
  await t.pass(8); assert.equal(c.state, 'listening');
  assert.deepEqual(t.silent, [], 'it was heard: nobody reads it again');
  assert.ok(t.types().includes('output_audio_buffer.clear'));
  // the conversation goes on
  t.reply('r2', 'Claro.'); assert.equal(c.state, 'speaking'); assert.equal(c._audio.muted, false);
  t.ev({ type: 'output_audio_buffer.stopped', response_id: 'r2' }); assert.equal(c.state, 'listening');
});
test('live: no sound at all, and the Mac voice gets the words, once', async () => {
  const { c, t } = live(); t.reply('r1', 'O Scout já está trabalhando.');
  await t.pass(8); assert.equal(c.state, 'listening'); assert.deepEqual(t.silent, ['O Scout já está trabalhando.']); assert.equal(t.runs, 1);
  t.ev({ type: 'output_audio_buffer.stopped', response_id: 'r1' }); await t.pass(8); assert.equal(t.silent.length, 1);
  t.reply('r2', 'De novo.'); await t.pass(8); assert.equal(t.runs, 2, 'two in a row are told apart from one');
  t.reply('r3', 'Agora sim.'); await t.pass(3, true); t.ev({ type: 'output_audio_buffer.stopped', response_id: 'r3' });
  t.reply('r4', 'Muda.'); await t.pass(8); assert.equal(t.runs, 1);
});
test('live: a reply that is heard is never cut, however long, nor by a pause', async () => {
  const { c, t } = live(); t.reply('r1', 'palavra '.repeat(150));
  await t.pass(40, true); await t.pass(4); await t.pass(30, true);
  assert.equal(c.state, 'speaking'); assert.deepEqual(t.silent, []); assert.ok(!t.types().includes('output_audio_buffer.clear'));
});
test('live: an output that is paused counts as silence, and is started again first', async () => {
  const { c, t } = live(); t.reply('r1', 'Ninguém ouve isto.'); c._audio.paused = true;
  await t.pass(3, true); assert.ok(t.plays > 0); c._audio.paused = false; await t.pass(5, true); assert.equal(c.state, 'speaking');
  c._audio.paused = true; await t.pass(8, true); assert.equal(c.state, 'listening');
});
test('live: where the sound cannot be measured, the length of the text is the limit', async () => {
  const { c, t } = live(); t.energy = null; t.reply('r1', 'x'.repeat(200));
  await t.pass(20); assert.equal(c.state, 'speaking'); await t.pass(20); assert.equal(c.state, 'listening');
  assert.deepEqual(t.silent, [], 'nobody knows that it was not heard, so it is not read twice');
});
test('live: sound that never ends has a limit too', async () => {
  const { c, t } = live(); t.reply('r1', 'Curta.'); await t.pass(60, true); assert.equal(c.state, 'listening');
});
test('live: after a silence that was measured, what he says at once is his, not echo', async () => {
  const { c, t } = live({ onSpokenOver: () => 'request' }); t.reply('r1', 'Uma resposta que ficou muda no fim.'); await t.pass(3, true); await t.pass(8);
  t.ev({ type: 'input_audio_buffer.speech_started', item_id: 'u1' }); assert.equal(c._over, null, 'nothing is held back'); t.ev({ type: 'input_audio_buffer.speech_stopped', item_id: 'u1' });
  t.reply('r2', 'Claro.'); assert.equal(c.state, 'speaking'); c.disconnect();
});
test('live: a watch dies with its connection, and nothing old is read over the next', async () => {
  const { c, t } = live(); t.reply('r1', 'Da conexão antiga.'); const old = c._watch; c._teardownTransport(false); assert.equal(c._watch, null);
  t.now += 60000; await c._checkVoice(); assert.deepEqual(t.silent, []); assert.ok(old); c.disconnect();
});
test('live: a result waiting behind the lost reply is told after the Mac finished reading', async () => {
  let read; const { c, t } = live({ reading: new Promise(r => { read = r; }) });
  t.reply('r1', 'Só um instante.', { done: false }); c.reportResult('A result.');
  const asked = () => t.types().filter(x => x === 'response.create').length;
  await t.pass(8); assert.equal(asked(), 0); assert.ok(t.types().includes('response.cancel'));
  read(); await new Promise(setImmediate); assert.equal(asked(), 1);
});
test('live: a tool still being written after the sound ended is not cancelled', async () => {
  const { c, t } = live(); t.reply('r1', 'Vou pedir ao Scout.', { done: false }); await t.pass(2, true);
  t.ev({ type: 'output_audio_buffer.stopped', response_id: 'r1' }); await t.pass(10);
  assert.ok(!t.types().includes('response.cancel')); await t.pass(20); assert.equal(c.state, 'listening'); assert.deepEqual(t.silent, []);
});
test('live: the watch runs by itself and stops with the state', async () => {
  const { c, t } = live({ watchMs: 5 }); t.reply('r1', 'Olá.'); t.now += 1000; await new Promise(r => setTimeout(r, 30)); t.now += 9000;
  await new Promise(r => setTimeout(r, 40)); assert.equal(c.state, 'listening'); assert.equal(c._watch, null);
});
test('live: speaking to him, stopping and closing leave no watch behind', () => {
  const { c, t } = live(); t.reply('r1', 'Olá.'); assert.ok(c._watch); t.ev({ type: 'input_audio_buffer.speech_started', item_id: 'u' }); assert.equal(c._watch, null);
  t.reply('r2', 'Olá.'); c.disconnect(); assert.equal(c._watch, null);
});
test('Mac voice: one that hangs is not tried again under every other name', async () => {
  let calls = 0;
  const voice = createSystemVoice({ platform: 'darwin', limit: () => 20, spawnImpl: () => { calls++; const c = new EventEmitter(); c.stdin = new EventEmitter(); c.stdin.end = () => {}; c.kill = () => {}; return c; } });
  const r = await voice.speak({ text: 'Olá', lang: 'en', feminine: true }); assert.equal(r.ok, false); assert.equal(r.late, true); assert.equal(calls, 1);
});

test('live: a browser getStats promise that never resolves cannot keep Speaking forever', async () => {
  const {c,t}=live({statsTimeoutMs:5});
  c._pc.getStats=()=>new Promise(()=>{});
  t.reply('r1','Olá.');
  await t.pass(12);
  assert.equal(c.state,'listening');assert.equal(c._watch,null);assert.deepEqual(t.silent,[]);
});
