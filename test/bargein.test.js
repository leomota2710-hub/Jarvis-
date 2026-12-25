'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const B = require('../renderer/bargein.js');
const frame = level => new Float32Array(B.FRAME).fill(level);
const feed = (ear, level, n) => { for (let i = 0; i < n; i++) ear.push(frame(level)); };

test('speech over the reply is heard fast, recorded from its start and ends with silence', async () => {
  const ear = new B.Ear(); let started = 0;
  const heard = ear.listen({ playing: true, onStart: () => started++ });
  feed(ear, 0.004, 12); assert.equal(started, 0);
  feed(ear, 0.12, 3); assert.equal(started, 1, 'within about a quarter of a second');
  feed(ear, 0.12, 10); feed(ear, 0.001, 20);
  const clip = await heard;
  assert.ok(clip.length > 13 + 3, 'keeps the moment before the trigger'); assert.equal(clip[0].length, B.FRAME * 2);
});
test('what leaks from the speakers does not interrupt', () => {
  const ear = new B.Ear(); let started = 0;
  ear.listen({ playing: true, onStart: () => started++ });
  feed(ear, 0.03, 60); assert.equal(started, 0, 'steady echo');
  ear.push(frame(0.4)); feed(ear, 0.03, 10); assert.equal(started, 0, 'one click');
  feed(ear, 0.3, 3); assert.equal(started, 1, 'a voice above the echo');
});
test('a false alarm asks for a clearer voice next time', () => {
  const ear = new B.Ear(); let started = 0; for (let i = 0; i < 3; i++) ear.stricter();
  ear.listen({ playing: true, onStart: () => started++ }); feed(ear, 0.002, 8); feed(ear, 0.06, 6);
  assert.equal(started, 0);
});
test('waiting for more ends by itself, and cancelling never hangs', async () => {
  const ear = new B.Ear(), owner = {};
  const wait = ear.listen({ timeoutMs: 1000 }); feed(ear, 0.001, 13); assert.equal(await wait, null);
  const mine = ear.listen({ owner }); ear.cancel({}); assert.ok(ear.job); ear.cancel(owner); assert.equal(await mine, null);
  const last = ear.listen(); ear.close(); assert.equal(await last, null); assert.equal(await ear.listen(), null);
});
test('the words decide what the interruption was', () => {
  const spoken = 'Good morning, Sir. The markets fell two percent overnight and your training is an easy run today.';
  const is = (want, list, o) => { for (const t of list) assert.equal(B.judge(t, { spoken, ...o }), want, t); };
  is('echo', ['the markets fell two percent', 'Your training is an easy run today.']);
  is('empty', ['', ' ... ']);
  is('stop', ['para', 'Para, Jarvis.', 'tá bom, chega', 'stop', 'não precisa continuar', 'para de falar por favor']);
  is('continue', ['aham', 'ok', 'tá, entendi', 'pode continuar', 'yes go on']);
  is('request', ['por que o mercado caiu?', 'para o Scout pesquisar isso', 'e amanhã?', 'Jarvis', 'the markets again?', 'não']);
  is('request', ['sim', 'ok', 'não', 'cancela'], { asking: true }); is('stop', ['chega'], { asking: true });
  assert.ok(B.dropsRest('não precisa terminar, me diz a hora')); assert.ok(!B.dropsRest('me diz a hora'));
});
test('the live voice is told only what was probably not heard', () => {
  const text = 'one two three four five six seven eight nine ten';
  assert.equal(B.unheard(text, 0), text); assert.equal(B.unheard(text, 1000), 'four five six seven eight nine ten'); assert.equal(B.unheard(text, 60000), '');
  assert.match(B.resumeNote('the rest'), /"the rest"/);
});
