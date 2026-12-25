'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const W = require('../renderer/wakeword.js');
const { createWakeHost } = require('../wakeword/host.js');
const frame = level => new Float32Array(W.STEP).fill(level);
const flush = () => new Promise(r => setTimeout(r, 0));

test('a quiet room sends nothing, and a voice goes with the moment before it', () => {
  const g = new W.Gate(); let sent = 0;
  for (let i = 0; i < 100; i++) sent += g.push(frame(0.001)).length;
  assert.equal(sent, 0);
  assert.ok(g.push(frame(0.05)).length > 5, 'the start of the word is kept');
  for (let i = 0; i < 40; i++) sent += g.push(frame(0.001)).length;
  assert.ok(sent > 5 && sent < 20, 'closes again after about a second');
});
test('steady noise becomes the floor', () => {
  const g = new W.Gate(); let late = 0;
  for (let i = 0; i < 1500; i++) { const n = g.push(frame(0.01)).length; if (i > 1200) late += n; }
  assert.equal(late, 0); assert.ok(g.push(frame(0.06)).length);
});
test('the sentence after the name is kept whole; only the name ends quickly', () => {
  const recent = Array.from({ length: 8 }, () => frame(0.1)), run = levels => { const r = new W.Request(recent, 0.001); for (const [i, l] of levels.entries()) { const out = r.push(frame(l)); if (out !== undefined) return { out, at: i + 1 }; } };
  const said = run([0.1, 0.1, ...Array(20).fill(0.1), ...Array(30).fill(0.001)]);
  assert.ok(said.out.length >= 8 + 22, 'with the name'); assert.ok(said.at < 36, 'ends within a second of silence');
  const name = run([0.1, 0.1, ...Array(60).fill(0.001)]); assert.equal(name.out, null); assert.ok(name.at * W.MS < 1500);
  assert.equal(run(Array(400).fill(0.1)).at * W.MS, 20000, 'never records without end');
  const pcm = W.toPcm24([frame(0.5), frame(0.5)]); assert.equal(pcm.length, W.STEP * 2 * 1.5 * 2);
  assert.ok(Math.abs(new DataView(pcm.buffer).getInt16(200, true) / 32767 - 0.5) < 0.001);
});
test('a call without a request, and the end of a conversation', () => {
  for (const t of ['Jarvis', 'Hey, Jarvis!', 'Ei Jarvis.', '']) assert.ok(W.spokenOnly(t), t);
  for (const t of ['Jarvis, news', 'e aí, Jarvis, como foi a corrida?']) assert.ok(!W.spokenOnly(t), t);
  for (const t of ['É só isso, obrigado.', "That's all, Jarvis.", 'Obrigado, Jarvis, por hoje é só isso', 'tchau', 'Bye, Jarvis']) assert.ok(W.saysGoodbye(t), t);
  for (const t of ['thank you, and what about tomorrow?', 'só isso que você fez?', 'obrigado', 'é tudo culpa do trânsito?', 'nada mais importa']) assert.ok(!W.saysGoodbye(t), t);
});
test('the transcription confirms that the name was said', () => {
  for (const t of ['Jarvis, news', 'Ei Djarvis, abre o painel', 'Javis what time is it', 'Charvis, volta', 'Jarves.', 'Jarvez, para']) assert.ok(W.named(t), t);
  for (const t of ['Ele já viu isso ontem', 'O serviço vai começar', 'I will see you there', 'que horas são', 'the service was slow']) assert.ok(!W.named(t), t);
});
test('the Mac microphone is preferred to the one in the headphones', () => {
  const mic = (deviceId, label) => ({ kind: 'audioinput', deviceId, label });
  assert.equal(W.builtIn([mic('default', 'Default - AirPods'), mic('a', 'AirPods'), mic('b', 'MacBook Pro Microphone (Built-in)')]), 'b');
  assert.equal(W.builtIn([mic('a', 'AirPods')]), '');
});

function rig(o = {}) {
  const log = [], tracks = []; let emit, node;
  const api = { start: async () => ({ ok: o.ok !== false }), sound: s => log.push(['sound', s.length]), stop: () => log.push(['stop']), onEvent: f => { emit = f; } };
  class Context { createScriptProcessor() { return node = { connect() {}, onaudioprocess: null }; } createMediaStreamSource() { return { connect() {} }; } async close() { log.push(['closed']); } }
  const media = { enumerateDevices: async () => [], getUserMedia: async () => { const t = { stop: () => log.push(['mic off']) }; tracks.push(t); return { getTracks: () => [t], getAudioTracks: () => [t] }; } };
  const l = W.createListener({ api, media, Context, now: () => o.at || 0, allowed: async () => o.allowed !== false, onState: s => log.push(s), onHeard: () => o.take !== false, onRequest: r => log.push(['request', r && r.length]) });
  const hear = level => node.onaudioprocess({ inputBuffer: { getChannelData: () => frame(level) } });
  return { l, log, tracks, hear, heard: () => emit({ type: 'heard', score: 1 }), died: () => emit({ type: 'stopped' }), opts: o };
}
test('listening: opens once, hands over the request, and frees the microphone', async () => {
  const r = rig(); r.l.want(true); r.l.want(true); await flush();
  assert.equal(r.l.state, 'waiting'); assert.equal(r.tracks.length, 1);
  for (let i = 0; i < 6; i++) r.hear(0.1); assert.ok(r.log.some(x => x[0] === 'sound'));
  r.heard(); assert.equal(r.l.state, 'hearing'); r.l.want(false); assert.equal(r.l.state, 'hearing', 'the sentence is not cut');
  for (let i = 0; i < 15; i++) r.hear(0.1); for (let i = 0; i < 20 && r.l.state === 'hearing'; i++) r.hear(0.0005);
  assert.equal(r.l.state, 'off'); assert.ok(r.log.findLast(x => x[0] === 'request')[1] > 15); assert.ok(r.log.some(x => x[0] === 'mic off'));
});
test('turned off while it opens, refused, or without permission: the microphone stays closed', async () => {
  const off = rig(); off.l.want(true); off.l.want(false); await flush(); assert.equal(off.l.state, 'off'); assert.equal(off.tracks.length, 0);
  const no = rig({ allowed: false }); no.l.want(true); await flush(); assert.equal(no.l.state, 'unavailable'); assert.equal(no.tracks.length, 0);
  no.opts.allowed = true; no.l.want(true); await flush(); assert.equal(no.l.state, 'unavailable', 'waits before trying again');
  no.opts.at = 16000; no.l.want(true); await flush(); assert.equal(no.l.state, 'waiting');
  no.died(); assert.equal(no.l.state, 'off'); assert.ok(no.log.some(x => x[0] === 'mic off'));
  const free = rig({ take: false }); free.l.want(true); await flush(); free.heard(); assert.equal(free.l.state, 'waiting', 'a test call opens nothing');
});

test('the host passes sound on in memory and reports only the name', async () => {
  const told = [], sent = [], children = [];
  const fork = () => { const c = new EventEmitter(); c.postMessage = m => { sent.push(m); if (m.type === 'start') setTimeout(() => c.emit('message', { type: 'ready' }), 0); }; c.kill = () => { c.killed = true; c.emit('exit', 0); }; children.push(c); return c; };
  const h = createWakeHost({ fork, tell: e => told.push(e) });
  h.sound(new Float32Array(10)); assert.equal(sent.length, 0, 'nothing before it starts');
  assert.deepEqual(await h.start({ sensitivity: 'loud' }), { ok: true }); assert.equal(sent[0].sensitivity, 'normal');
  await h.start({ sensitivity: 'high' }); assert.equal(children.length, 1);
  h.sound(new Float32Array(1280)); h.sound('text'); h.sound(new Float32Array(1e6)); assert.equal(sent.filter(m => m.type === 'sound').length, 1);
  children[0].emit('message', { type: 'heard', score: 0.9, extra: 'x' }); assert.deepEqual(told, [{ type: 'heard', score: 0.9 }], 'once, after two starts');
  h.stop(); assert.ok(children[0].killed); assert.equal(told.length, 1, 'stopping on purpose is not a failure');
  await h.start(); children[1].emit('exit', 1); assert.deepEqual(told.at(-1), { type: 'stopped' });
});
