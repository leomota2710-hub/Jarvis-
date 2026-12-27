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
  feed(ear, 0.12, 10); feed(ear, 0.001, 24);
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
  ear.listen({ playing: true, onStart: () => started++ }); feed(ear, 0.002, 8); feed(ear, 0.045, 6);
  assert.equal(started, 0); feed(ear, 0.002, 12); feed(ear, 0.06, 6); assert.equal(started, 1, 'he can always cut in');
});
test('the stricter level is about the speakers: not in silence, and gone once he spoke', () => {
  const ear = new B.Ear(); let started = 0; const onStart = () => started++; ear.stricter(); ear.stricter();
  ear.listen({ onStart }); feed(ear, 0.002, 4); feed(ear, 0.02, 4); assert.equal(started, 1, 'in silence a quiet voice is enough');
  ear.heardHim(); ear.listen({ playing: true, onStart }); feed(ear, 0.002, 8); feed(ear, 0.03, 4); assert.equal(started, 2);
});
test('a clip says for how long the voice went on after JARVIS stopped', async () => {
  const clip = async loud => { const ear = new B.Ear(), heard = ear.listen({ playing: true }); feed(ear, 0.004, 12); feed(ear, 0.12, 3 + loud); feed(ear, 0.001, 24); return (await heard).after; };
  assert.ok(await clip(2) < 300, 'the tail of his own voice'); assert.ok(await clip(15) > B.PERSON_MS, 'someone speaking');
});
test('the same words are echo or a question by what was playing and for how long they lasted', () => {
  const text = 'The markets fell two percent overnight. ' + 'Nothing else moved in the news of the day. '.repeat(8) + 'Your training is an easy run today.';
  const at = text.indexOf('easy run');
  const heard = B.around(text, at);
  assert.match(heard, /training is an easy run/); assert.doesNotMatch(heard, /two percent/);
  assert.equal(B.judge('your training is an easy run', { spoken: heard }), 'echo', 'a short leak of what was playing');
  assert.equal(B.judge('the markets fell two percent?', { spoken: heard }), 'request', 'said long before: not echo');
  assert.equal(B.judge('is my training an easy run today?', { spoken: heard, after: 1500 }), 'request', 'he went on speaking after JARVIS stopped');
  assert.equal(B.judge('Is your training ready?', { spoken: 'Is your training ready? Tell me.' }), 'echo', 'a question of his own can leak too');
  assert.equal(B.judge('para', { spoken: heard, after: 1500 }), 'stop');
  assert.equal(B.around('', 5), ''); assert.equal(B.around('short text', 0), 'short text');
});
test('he goes back to what he was saying only when told to', () => {
  for (const t of ['continua', 'Pode continuar, Jarvis.', 'volta', 'continua de onde parou', 'go on', 'carry on please']) assert.ok(B.resumes(t), t);
  for (const t of ['ok', 'aham', 'obrigado', 'Jarvis', '', 'para', 'não continua', 'continua chovendo?', 'volta amanhã']) assert.ok(!B.resumes(t), t);
  assert.match(B.resumeNote('rest'), /Do not go back to it by yourself/);
});
test('neither the words nor the time alone prove who spoke', () => {
  const spoken = 'dentista às três da tarde', is = (t, after, want) => assert.equal(B.judge(t, { spoken, after }), want, t + ' ' + after);
  is('às três da tarde', 400, 'echo'); is('às três da tarde', 900, 'unsure'); // the same words, for longer: a leak of a long sentence or a person
  is('às três da tarde onde', 400, 'unsure'); is('às três da tarde onde', 900, 'request');
  is('da tarde', 200, 'unsure'); is('tarde', 100, 'unsure'); is('e amanhã?', 200, 'request'); is('onde?', 200, 'request'); is('para', 100, 'stop'); is('Jarvis', 100, 'request');
  assert.equal(B.judge('às três da tarde', { spoken }), 'echo'); assert.equal(B.judge('às três da tarde onde', { spoken }), 'unsure', 'live: the time is not known');
  assert.equal(B.judge('às três da tarde', {}), 'request', 'said in silence');
});
test('separate noises do not add up to a voice, and a natural pause does not cut the sentence', async () => {
  const ear = new B.Ear(), heard = ear.listen({ playing: true }); feed(ear, 0.004, 12); feed(ear, 0.12, 4);
  for (let i = 0; i < 8; i++) { feed(ear, 0.001, 5); feed(ear, 0.12, 2); } feed(ear, 0.001, 24); assert.ok((await heard).after < 300);
  for (const pause of [700, 1000, 1300, 1600]) { const e = new B.Ear(), clip = e.listen(); feed(e, 0.001, 4); feed(e, 0.1, 10); feed(e, 0.001, Math.round(pause / B.MS)); assert.ok(e.job, pause + ' ms'); feed(e, 0.1, 10); feed(e, 0.001, 24); assert.ok((await clip).length > 40); }
  const e = new B.Ear(), clip = e.listen(); feed(e, 0.001, 4); feed(e, 0.1, 10); feed(e, 0.001, Math.ceil(2000 / B.MS)); assert.equal(e.job, null, '2 s end it'); await clip;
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
