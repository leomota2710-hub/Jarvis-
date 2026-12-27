'use strict';
// v0.51.2.2: faults found by the review of PR 12, and by ChatGPT after it. Invented data only.
const { test } = require('node:test'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process'), path = require('node:path');
const P = require('../renderer/company'), Core = require('../renderer/agent-core'), V = require('../renderer/voice-tools'), U = require('../renderer/understand');
const C = require('../renderer/commander'), G = require('../renderer/garmin'), B = require('../renderer/bargein'), R = require('../renderer/realtime');
const agents = Core.DEFAULTS, sure = t => { const o = P.parseOrder(t, agents); return o && o.type === 'order' ? o.sure : null; };
const frame = level => new Float32Array(B.FRAME).fill(level), after = (ms, value) => new Promise(r => setTimeout(r, ms, value));

test('a remark, a doubt or an idea for later about an agent is not a sure order', () => {
  for (const t of ['Scout: será que você consegue pesquisar isso?', 'Scout: obrigado', 'Scout: muito obrigado!', 'Scout: perfeito', 'Editor: ficou ótimo', 'Editor: você fez um bom trabalho',
    'Scout: talvez pesquise mais tarde', 'Scout: maybe look into bitcoin', 'Scout: pesquisa isso depois, agora não', 'Scout: se der tempo, pesquise tênis', 'Scout: what if we looked at shoes',
    '@Editor editou o vídeo ontem', 'Scout: pesquisou muito bem', 'quero que o Editor editou o vídeo', 'Editor: melhorou bastante', 'Scout: thanks', 'Scout: good job', 'Scout: você consegue ler PDF?', 'Scout: estou pensando em mudar de tema'])
    assert.equal(sure(t), false, t);
});
test('what is clearly work still starts without another question', () => {
  for (const t of ['Scout: bitcoin', 'Scout: tênis de corrida até 500 reais', 'Scout: pesquise o que ele fez', 'Scout: pesquise se talvez valha a pena', '@Editor corta o vídeo', 'Scout: você pode pesquisar bitcoin?', 'Scout: can you find three creators?',
    'quero que o Editor edite meu vídeo', 'quero que o Scout pesquise por que chove?', 'Roteirista: escreva um roteiro: será que a disciplina basta?', 'Roteirista: um vídeo sobre museus', 'Scout: resumo da semana', 'Reel: será que a disciplina basta?',
    'Scout: por favor, pesquise tênis', 'argos analisa https://youtu.be/dQw4w9WgXcQ'])
    assert.equal(sure(t), true, t);
});
test('a Reel without an idea is not an order', () => {
  for (const t of ['Reel:', 'Reel:  ', 'reel: ?']) assert.equal(P.parseOrder(t, agents), null, t);
});
test('by live voice, a doubt he spoke never counts as the order the model wrote', () => {
  const heard = said => P.heard(said, { to: 'scout', goal: 'pesquisar tênis de corrida' }, agents);
  assert.equal(heard('Scout, pesquisa tênis de corrida'), true);
  for (const t of ['será que o Scout consegue pesquisar tênis de corrida', 'talvez o Scout pesquise tênis de corrida', 'maybe Scout could pesquisar tênis de corrida']) assert.equal(heard(t), false, t);
});
test('an order for two names, or for nobody, never picks somebody', () => {
  const voice = (to, task = 'write a draft') => V.checkArgs('order_agents', { to, task });
  for (const to of ['Scout: Editor', 'Scout:Editor', '', ':', 42, null, undefined, ['Scout'], 'Scout'.padEnd(61, 'x')]) assert.equal(voice(to).ok, false, String(to));
  assert.equal(voice('Scout', 'x'.repeat(1501)).ok, false, 'a task is never cut in half and paid for');
  assert.deepEqual(voice(' Scout: ').args, { to: 'Scout', task: 'write a draft' });
  const read = to => U.read({ actions: [{ do: 'order_agent', what: 'write a draft', when: '', ...(to === undefined ? {} : { to }) }] });
  assert.deepEqual(read('Scout:'), [{ type: 'order', to: 'Scout', task: 'write a draft' }]);
  assert.deepEqual(read('JARVIS'), [{ type: 'order', to: 'JARVIS', task: 'write a draft' }]);
  // Kept as an order for nobody: the app then asks who it is for.
  for (const to of ['Scout: Editor', '', ':', 42, null, undefined]) {
    const [o] = read(to); assert.deepEqual(o, { type: 'order', to: '', task: 'write a draft' }, String(to));
    assert.equal(P.parseOrder(o.to + ': ' + o.task, agents), null);
  }
});
test('Garmin: a column it does not name is not taken for heart rate', () => {
  const heart = descriptors => G.readings([[1000, 60]], descriptors, 'index', 'key', /heart/i, [25, 240]);
  assert.deepEqual(heart([{ index: 0, key: 'timestamp' }, { index: 1, key: 'respiration' }]), []);
  assert.deepEqual(heart([{ index: 1, key: 'heartrate' }]), [], 'nor a time it does not name');
  assert.deepEqual(heart([{ index: 0, key: 'timestamp' }, { index: 1, key: 'heartrate' }]), [{ t: 1000, v: 60 }]);
  assert.deepEqual(heart(undefined), [{ t: 1000, v: 60 }], 'without any description the documented order stands');
});
test('Garmin: the zones of another sport are not used', () => {
  const zone = sport => ({ ...(sport ? { sport } : {}), zone1Floor: 90, zone2Floor: 110, zone3Floor: 130, zone4Floor: 150, zone5Floor: 170 }), floors = [90, 110, 130, 150, 170];
  assert.equal(G.zoneFloors([zone('CYCLING')], true), null); assert.equal(G.zoneFloors([zone('CYCLING')], false), null);
  assert.deepEqual(G.zoneFloors([zone('CYCLING'), zone('DEFAULT')], true), floors); assert.deepEqual(G.zoneFloors([zone()], true), floors);
});
test('Garmin: a run with only its GMT time is listed, marked, and gets no local hour', () => {
  const run = (activityId, o) => ({ activityId, activityType: { typeKey: 'running' }, distance: 5000, duration: 1500, ...o });
  const list = G.readRuns([run(1, { startTimeLocal: '2026-12-23 07:00:00', startTimeGMT: '2026-12-23 06:00:00' }), run(2, { startTimeGMT: '2026-12-24 06:30:00' }), run(3, { startTimeLocal: '2026-12-25 07:00:00' }), run(4, {}), run(5, { startTimeGMT: 'soon' })]);
  assert.deepEqual(list.map(r => [r.id, r.start, r.gmt]), [['3', '2026-12-25T07:00:00', false], ['2', '2026-12-24T06:30:00', true], ['1', '2026-12-23T07:00:00', false]]);
  for (const text of ['2026-12-24T06:30:00Z', '2026-12-24T06:30:00.0', '2026-12-24T06:30:00+00:00']) assert.equal(G.readRuns([run(2, { startTimeGMT: text })])[0].start, '2026-12-24T06:30:00', text);
});
test('the day of the opening turns at 04:00 on the clock, also when the clock changes', () => {
  const ask = 'const A=require(' + JSON.stringify(path.resolve(__dirname, '../renderer/awaken.js')) + '),B=require(' + JSON.stringify(path.resolve(__dirname, '../renderer/daybrief.js')) + ');' +
    'const at=[[2026,2,29,3,30],[2026,2,29,4,30],[2026,9,25,3,30],[2026,9,25,4,30],[2026,0,1,3,59]].map(x=>new Date(...x));process.stdout.write(JSON.stringify([at.map(d=>A.dayKey(d)),at.map(d=>B.dayKey(d))]))';
  const [opening, briefing] = JSON.parse(execFileSync(process.execPath, ['-e', ask], { env: { ...process.env, TZ: 'Europe/Dublin' }, encoding: 'utf8' }));
  assert.deepEqual(opening, ['2026-03-28', '2026-03-29', '2026-10-24', '2026-10-25', '2025-12-31']); assert.deepEqual(briefing, opening);
});
test('a team gets only its own work out of a report made by several', () => {
  const now = Date.parse('2026-12-27T12:00:00Z'), task = (id, team, result, status = 'accepted') => ({ agent: { id, name: id }, team, result, status });
  const mixed = { to: '', goal: 'launch', status: 'done', finished: '2026-12-27T10:00:00Z', report: 'HEALTH and SCRIPT together', teams: [{ id: 'content' }, { id: 'performance' }],
    tasks: [task('training', 'performance', 'HEALTH'), task('roteirista', 'content', 'SCRIPT'), task('editor', 'content', 'CUTS')] };
  const got = C.latestWork([mixed], 'team:content', now);
  assert.match(got, /SCRIPT[\s\S]*CUTS/); assert.ok(!got.includes('HEALTH'));
  assert.match(C.latestWork([mixed], '', now), /HEALTH and SCRIPT/, 'the whole company still gets the whole report');
  assert.equal(C.latestWork([mixed], 'team:research', now), '');
  assert.match(C.latestWork([{ ...mixed, to: 'team:content', teams: [{ id: 'content' }], report: 'MINE' }], 'team:content', now), /MINE$/);
  const loose = { ...mixed, tasks: [task('roteirista', 'content', 'UNCHECKED', 'review')] };
  assert.equal(C.latestWork([loose, mixed], 'team:content', now), '', 'unchecked work does not travel, nor an older one in its place');
});

function live() {
  const d = { tools: [], usage: [], sent: [] };
  d.client = new R.RealtimeVoiceClient({ onToolCall: async (name, args) => { d.tools.push([name, args]); return { ok: true }; }, onUsage: u => d.usage.push(u) });
  d.client._closed = false; d.client._dc = { readyState: 'open', send: s => d.sent.push(JSON.parse(s)), close() {} };
  d.emit = o => d.client._onMessage(JSON.stringify(o));
  d.done = (id, call, usage = { input_tokens: 1 }) => ({ type: 'response.done', response: { id, status: 'completed', usage, output: call ? [{ type: 'function_call', name: 'order_agents', call_id: call, arguments: '{}' }] : [] } });
  return d;
}
test('the same end of a reply, sent twice, runs its tool and counts its cost once', async () => {
  const d = live(); d.emit({ type: 'response.created', response: { id: 'a' } });
  d.emit(d.done('a', 'c1')); d.emit(d.done('a', 'c1')); await after(5);
  assert.equal(d.tools.length, 1); assert.equal(d.usage.length, 1);
  assert.equal(d.sent.filter(x => x.item?.type === 'function_call_output').length, 1); assert.equal(d.sent.filter(x => x.type === 'response.create').length, 1);
  // Late, with the next reply already running: that one goes on.
  d.emit({ type: 'response.created', response: { id: 'b' } }); d.emit(d.done('a', 'c1')); await after(5);
  assert.equal(d.client._activeResponseId, 'b'); assert.equal(d.tools.length, 1);
  d.emit(d.done('b', 'c2')); await after(5); assert.equal(d.tools.length, 2, 'another reply is another request'); assert.equal(d.usage.length, 2);
});
test('a cost that only comes with the repeated end is still counted', () => {
  const d = live(); d.emit(d.done('a', null, null)); d.emit(d.done('a')); d.emit(d.done('a')); assert.equal(d.usage.length, 1);
});
test('waiting for speech ends in time even when the microphone sends nothing', async () => {
  const ear = new B.Ear();
  assert.equal(await Promise.race([ear.listen({ timeoutMs: 100 }), after(250, 'still waiting')]), null); assert.equal(ear.job, null);
  assert.equal(await Promise.race([ear.listen({ timeoutMs: 20 }), after(250, 'still waiting')]), null);
  // The clock of a wait that is over does not touch the next one.
  const old = ear.listen({ timeoutMs: 60 }); ear.cancel(); await old; const next = ear.listen(); await after(200); assert.ok(ear.job); ear.cancel(); assert.equal(await next, null);
});
test('someone who starts speaking at the last moment is not cut off, and a microphone that dies hands over what it heard', async () => {
  const ear = new B.Ear({ stallMs: 80 }); let started = 0;
  const heard = ear.listen({ timeoutMs: 300, onStart: () => started++ });
  ear.push(frame(0.001)); ear.push(frame(0.001)); await after(340); ear.push(frame(0.2));
  for (let i = 0; i < 6; i++) { await after(35); ear.push(frame(0.2)); }
  assert.equal(started, 1); assert.ok(ear.job, 'still recording past the limit');
  const clip = await Promise.race([heard, after(400, 'still waiting')]); assert.ok(Array.isArray(clip) && clip.length >= 6); assert.equal(ear.job, null);
});
