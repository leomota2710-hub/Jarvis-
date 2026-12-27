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
  // JARVIS by name and nobody at all are two different answers, and neither starts anything.
  assert.match(voice('JARVIS').error, /not taken by live voice/); assert.match(voice('jarvis:').error, /not taken by live voice/); assert.equal(voice('').error, 'Say who and what.');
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
  const list = G.readRuns([run(1, { startTimeLocal: '2026-12-23 07:00:00', startTimeGMT: '2026-12-23 06:00:00' }), run(2, { startTimeGMT: '2026-12-24 06:30:00' }), run(3, { startTimeLocal: '2026-12-25 10:00:00' }), run(4, {}), run(5, { startTimeGMT: 'soon' })]);
  assert.deepEqual(list.map(r => [r.id, r.start, r.gmt]), [['3', '2026-12-25T10:00:00', false], ['2', '2026-12-24T06:30:00', true], ['1', '2026-12-23T07:00:00', false]]);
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

// ---- After ChatGPT's review of 45ca2e7 ----
const WAITS = ['Scout: pesquisa isso, mas não agora por favor', 'Scout: pesquisa isso se der tempo', 'Scout: pesquise tênis quando puder', 'Scout: pesquise tênis, se possível', 'Scout: pesquise tênis, mas só amanhã', 'Scout: faz isso depois', 'Scout: pesquise tênis quando eu confirmar',
  'Scout: pesquise tênis, mas me pergunta antes', 'Scout: pesquise tênis, talvez', 'Scout: não agora, obrigado, pesquise depois', 'Scout: research shoes, but not now please', 'Scout: research shoes if you have time', 'Scout: research shoes later, thanks', 'Scout: research shoes but ask me first', 'pede pro Scout pesquisar tênis, mas agora não', 'Scout: pesquise tênis. Ainda estou pensando'];
const CLEAR = ['Scout: pesquise o que fazer se chover na prova', 'Scout: pesquise se talvez valha a pena', 'Scout: pesquise o clima de amanhã', 'Scout: pesquise tênis, depois resuma', 'Scout: pesquise tênis por favor', 'Roteirista: escreva sobre deixar para mais tarde o que importa', 'Roteirista: escreva um roteiro: será que a disciplina basta?', 'Scout: research what to do when it rains', 'Scout: pesquise quando abre a inscrição'];
test('an order put off or tied to a condition waits, whatever courtesy follows; a subject with the same words does not', () => {
  for (const t of WAITS) assert.notEqual(sure(t), true, t);
  for (const t of CLEAR) assert.equal(sure(t), true, t);
});
test('the doubt is read in his own words, with or without the form of an order', () => {
  for (const t of [...WAITS, 'talvez o Scout pudesse pesquisar tênis', 'o Scout podia pesquisar tênis, mas não agora por favor', 'vê com o Scout uns tênis se der tempo']) assert.equal(P.doubted(t, agents), true, t);
  for (const t of [...CLEAR, 'vê com o Scout quais criadores estão crescendo', 'o Scout podia dar uma olhada em tênis']) assert.equal(P.doubted(t, agents), false, t);
  assert.equal(P.heard('vê com o Scout tênis de corrida se der tempo', { to: 'scout', goal: 'ver tênis de corrida' }, agents), false);
});
test('a reply he interrupted never runs its tool, whenever its end arrives, and its cost counts once', async () => {
  const d = live(), start = id => d.emit({ type: 'response.created', response: { id } });
  start('a'); d.client.interrupt(); d.emit(d.done('a', 'c1', null)); await after(5); // no other reply yet
  assert.equal(d.tools.length, 0); assert.equal(d.usage.length, 0);
  const answer = d.sent.filter(x => x.item?.type === 'function_call_output'); assert.equal(answer.length, 1); assert.match(answer[0].item.output, /Not run/);
  assert.equal(d.sent.filter(x => x.type === 'response.create').length, 0, 'and nothing is said about it');
  d.emit(d.done('a', 'c1')); d.emit(d.done('a', 'c1')); await after(5); assert.equal(d.usage.length, 1, 'a late cost, once'); assert.equal(d.tools.length, 0);
  start('b'); d.client.interrupt(); start('c'); d.emit(d.done('b', 'c2')); await after(5); // another one is running
  assert.equal(d.tools.length, 0); assert.equal(d.client._activeResponseId, 'c'); assert.equal(d.usage.length, 2);
  for (let i = 0; i < 500; i++) { start('n' + i); d.emit(d.done('n' + i)); } d.emit(d.done('a', 'c1')); d.emit(d.done('b', 'c2')); await after(5); assert.equal(d.tools.length, 0, 'however late');
  d.emit(d.done('c', 'c3')); await after(5); assert.equal(d.tools.length, 1);
});
// ---- Live voice: what is heard while he speaks is judged before anything is answered ----
function over(verdict, more = {}) {
  const d = live(), heard = []; let t = 0; d.client._pc = {}; Object.defineProperty(d.client, 'connected', { value: true }); d.client._now = () => t;
  Object.assign(d.client.opts, { onSpokenOver: text => { heard.push(text); return typeof verdict === 'function' ? verdict(text) : verdict; }, onUserTranscript: text => (d.words = [...(d.words || []), text]) }, more);
  const auto = () => d.sent.filter(x => x.type === 'session.update').map(x => x.session.audio.input.turn_detection.create_response), made = () => d.sent.filter(x => x.type === 'response.create').length;
  return Object.assign(d, { heard, auto, made, at: v => { t = v; },
    speak: () => { d.emit({ type: 'response.created', response: { id: 'r' } }); d.emit({ type: 'response.output_audio_transcript.delta', delta: 'Dentista às três da tarde.', item_id: 'a', response_id: 'r' }); d.emit({ type: 'output_audio_buffer.started', response_id: 'r' }); },
    start: id => d.emit({ type: 'input_audio_buffer.speech_started', item_id: id }), stop: id => d.emit({ type: 'input_audio_buffer.speech_stopped', item_id: id }),
    text: (id, transcript) => d.emit({ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript }) });
}
test('live: his own voice from the speakers is never answered, and leaves the conversation', () => {
  for (const was of ['echo', 'unsure', 'empty']) {
    const d = over(was); d.speak(); d.start('u'); d.stop('u'); assert.deepEqual(d.auto(), [false], 'no reply by itself');
    // A reply that was already on its way is cancelled too.
    d.emit({ type: 'response.created', response: { id: 'x' } }); assert.ok(d.sent.some(s => s.type === 'response.cancel' && s.response_id === 'x'));
    d.text('u', 'às três da tarde'); assert.deepEqual(d.auto(), [false, true]); assert.equal(d.made(), 0, was); assert.equal(d.words, undefined); assert.ok(d.sent.some(s => s.type === 'conversation.item.delete' && s.item_id === 'u'));
  }
  const d = over('stop'); d.speak(); d.start('u'); d.stop('u'); d.text('u', 'para'); assert.equal(d.made(), 0, 'told to stop: silence'); assert.ok(!d.sent.some(s => s.type === 'conversation.item.delete'));
});
test('live: a person who speaks over him is answered once', () => {
  const d = over('request'); d.speak(); d.start('u'); d.stop('u'); d.text('u', 'que horas são?'); assert.equal(d.made(), 1); assert.deepEqual(d.words, ['que horas são?']); assert.deepEqual(d.auto(), [false, true]);
  const input = d.sent.find(s => s.type === 'session.update').session.audio.input; assert.ok(input.transcription && input.noise_reduction, 'the rest of the microphone settings stay');
  // Nothing was playing: the service answers by itself, as always.
  const q = over('request'); q.start('u'); q.stop('u'); q.text('u', 'oi'); assert.deepEqual([q.auto().length, q.made(), q.heard.length], [0, 0, 0]); assert.deepEqual(q.words, ['oi']);
});
test('live: the tail of his voice just after he ends is judged too, and later speech is not', () => {
  const end = d => { d.speak(); d.emit({ type: 'response.done', response: { id: 'r', status: 'completed' } }); d.emit({ type: 'output_audio_buffer.stopped', response_id: 'r' }); };
  const d = over('echo'); end(d); d.at(500); d.start('u'); d.stop('u'); d.text('u', 'da tarde'); assert.equal(d.heard.length, 1); assert.equal(d.made(), 0);
  const later = over('echo'); end(later); later.at(5000); later.start('u'); later.stop('u'); later.text('u', 'da tarde'); assert.equal(later.heard.length, 0);
});
test('live: words that never come do not leave him deaf, and what he says next is answered', async () => {
  const d = over(t => t ? 'request' : 'empty', { overMs: 30 }); d.speak(); d.start('u'); d.stop('u'); await after(60); assert.deepEqual(d.heard, ['']); assert.deepEqual(d.auto(), [false, true]); assert.equal(d.made(), 0);
  const f = over('empty'); f.speak(); f.start('u'); f.stop('u'); f.emit({ type: 'conversation.item.input_audio_transcription.failed', item_id: 'u', error: { message: 'x' } }); assert.deepEqual(f.auto(), [false, true]);
const two = over(t => t === 'da tarde' ? 'echo' : 'request'); two.speak(); two.start('u'); two.stop('u'); two.start('v'); two.stop('v'); two.text('u', 'da tarde'); assert.equal(two.made(), 0, 'the second sentence is still being heard');
  two.text('v', 'e amanhã?'); assert.deepEqual(two.words, ['e amanhã?']); assert.equal(two.made(), 1); assert.deepEqual(two.auto(), [false, true]);
  const typed = over('echo'); typed.speak(); typed.start('u'); typed.stop('u'); typed.client.sendText('oi'); assert.deepEqual(typed.auto(), [false, true]); assert.equal(typed.made(), 1);
});
// ---- After ChatGPT's review of f852650 ----
test('live: what one connection asked for is never told to the next one, nor kept for it', async () => {
  const swap = d => { const sent = []; d.client._teardownTransport(false); return () => { d.client._closed = false; d.client._dc = { readyState: 'open', send: s => sent.push(JSON.parse(s)), close() {} }; for (const i of R.buildHistoryItems(d.client.history)) d.client._send(i); return sent; }; };
  // The result comes while there is no connection, or with the new one already open.
  for (const when of ['before', 'after']) {
    let end; const d = live(); d.client.opts.onToolCall = () => new Promise(x => { end = x; }); d.client.history = [{ role: 'user', content: 'como dormi?' }];
    const old = d.client.session; d.emit({ type: 'response.created', response: { id: 'a' } }); d.emit(d.done('a', 'c1')); await after(2);
    const open = swap(d); assert.notEqual(d.client.session, old); let sent;
    if (when === 'after') sent = open(); end({ ok: true, private: 'dentista às três' }); await after(5); if (when === 'before') sent = open();
    assert.ok(!/dentista|order_agents|function_call_output/.test(JSON.stringify(sent) + JSON.stringify(d.client.history)), when); assert.deepEqual(sent.map(x => x.type), ['conversation.item.create'], 'only his own words go on'); assert.ok(!sent.some(x => x.type === 'response.create'));
  }
  // A result told outside a tool call: only to the session that is open, and never again to another.
  const d = live(); assert.equal(d.client.reportResult('dentista às três'), true); const open = swap(d); assert.equal(d.client.reportResult('dentista às quatro'), false); assert.equal(d.client.injectContext('dentista às cinco'), false); assert.ok(!/dentista/.test(JSON.stringify(open()) + JSON.stringify(d.client.history)));
  // What is on the screen may go on, in the few words chosen for it.
  d.client.injectContext('Notícia: texto inteiro da página', { keep: 'Notícia: título' }); assert.ok(!/texto inteiro/.test(JSON.stringify(swap(d)()))); assert.match(JSON.stringify(d.client.history), /título/);
});
test('live: stopped, or recording since, a tool that ends hands over nothing and is not answered', async () => {
  for (const wanted of [true, false]) {
    let end; const d = live(); d.client.opts.onToolCall = () => new Promise(x => { end = x; }); let ok = true; d.client.opts.onToolsStart = () => () => ok;
    d.emit({ type: 'response.created', response: { id: 'a' } }); d.emit(d.done('a', 'c1')); await after(2); d.sent.length = 0; ok = wanted; end({ ok: true, private: 'dentista às três' }); await after(5);
    assert.equal(/dentista/.test(JSON.stringify(d.sent)), wanted); assert.equal(d.sent.some(x => x.type === 'response.create'), wanted); assert.equal(d.sent.filter(x => x.item?.type === 'function_call_output').length, 1, 'the service is always told that it ended');
  }
});
test('live: a connection made while he records gets nothing from before, and all of it again afterwards', () => {
  const d = live(), kept = () => JSON.stringify(R.buildHistoryItems(d.client.history)); d.client.history = [{ role: 'user', content: 'dentista às três' }];
  d.client.setRecording(true, 'Recording.'); assert.ok(!/dentista/.test(kept())); assert.match(kept(), /Recording/); d.client.setRecording(true, 'Recording.'); d.client.sendText('oi, pessoal');
  d.client.setRecording(false, 'Stopped.'); assert.match(kept(), /dentista[\s\S]*oi, pessoal[\s\S]*Stopped/);
});
// ---- After ChatGPT's review of 9fd3228 ----
test('live: what was refused stays refused by its id, however late its words, its reply or its tools arrive', async () => {
  const kept = d => JSON.stringify(d.client.history);
  // Refused for lack of time, by an error, or because he typed: the late words enter nothing.
  for (const how of ['time', 'error', 'typed', 'dropped']) {
    const d = over(t => t ? 'request' : 'empty', { overMs: 15 }); d.speak(); d.start('u'); d.stop('u');
    if (how === 'time') await after(40); if (how === 'error') d.emit({ type: 'conversation.item.input_audio_transcription.failed', item_id: 'u', error: { message: 'x' } });
    if (how === 'typed') d.client.sendText('oi'); if (how === 'dropped') d.client._teardownTransport(false);
    d.emit({ type: 'conversation.item.input_audio_transcription.delta', item_id: 'u', delta: 'dentista' }); d.text('u', 'dentista às três'); d.text('u', 'dentista às três');
    assert.equal(d.words, undefined, how); assert.ok(!/dentista às três/.test(kept(d)), how); assert.ok(!d.heard.includes('dentista às três'), how);
  }
  // The reply the service had begun by itself comes after the refusal, in any order of events.
  for (const order of [['created', 'words', 'sound', 'done'], ['words', 'created', 'done', 'sound'], ['done', 'created', 'words'], ['sound', 'done', 'words', 'created']]) {
    const said = [], d = over('echo'); d.client.opts.onAssistantTranscript = t => said.push(t); d.speak(); d.start('u'); d.stop('u'); d.text('u', 'às três da tarde'); said.length = 0;
    const ev = { created: { type: 'response.created', response: { id: 'x' } }, words: { type: 'response.output_audio_transcript.done', response_id: 'x', item_id: 'ix', transcript: 'resposta ao eco' }, sound: { type: 'output_audio_buffer.started', response_id: 'x' }, done: d.done('x', 'cx') };
    for (const k of order) d.emit(ev[k]); await after(5);
    assert.deepEqual([said, d.tools.length, d.client._playing, d.client._activeResponseId], [[], 0, null, null], order.join()); assert.ok(!/resposta ao eco/.test(kept(d))); assert.ok(d.sent.some(x => x.type === 'response.cancel' && x.response_id === 'x'));
    // What he says next is answered as always.
    d.at(9000); d.start('w'); d.stop('w'); d.text('w', 'que horas são?'); d.emit({ type: 'response.created', response: { id: 'y' } }); assert.equal(d.client._activeResponseId, 'y'); assert.deepEqual(d.words, ['que horas são?']);
  }
});
test('live: two interruptions close together are judged one by one, in any order, and answered once', () => {
  for (const order of [['u', 'v'], ['v', 'u']]) {
    const words = { u: 'às três da tarde', v: 'e amanhã?' }, d = over(t => t === words.u ? 'echo' : 'request'); d.speak(); d.start('u'); d.stop('u'); d.at(300); d.start('v'); d.stop('v');
    d.text(order[0], words[order[0]]); assert.equal(d.made(), 0); assert.equal(d.auto().length, 1); d.text(order[1], words[order[1]]);
    assert.deepEqual(d.words, ['e amanhã?']); assert.equal(d.made(), 1, order.join()); assert.deepEqual(d.auto(), [false, true]);
  }
  // Only what begins next to his voice is compared with it.
  const near = [], d = over('request'); d.client.opts.onSpokenOver = (t, m) => { near.push([t, m.near, m.last]); return 'request'; }; d.speak(); d.start('u'); d.stop('u'); d.at(5000); d.start('v'); d.stop('v'); d.text('v', 'b'); d.text('u', 'a');
  assert.deepEqual(near, [['b', false, false], ['a', true, true]]);
  // Pieces of one sentence are not mixed with the other, and held words are not shown before they are judged.
  const shown = [], p = over('request'); p.client.opts.onUserTranscript = (t, m) => shown.push([t, m.done, !!m.late]); p.speak(); p.start('u'); p.stop('u'); p.start('v'); p.stop('v');
  for (const [id, delta] of [['u', 'que '], ['v', 'e '], ['u', 'horas?'], ['v', 'amanhã?']]) p.emit({ type: 'conversation.item.input_audio_transcription.delta', item_id: id, delta });
  assert.deepEqual(shown, []); p.text('u', ''); p.text('v', ''); assert.deepEqual(shown, [['que horas?', true, true], ['e amanhã?', true, false]]);
});
test('live: a tool that ends in a later turn is not spoken there, and one that ends during a false alarm still is', async () => {
  let end; const slow = () => new Promise(x => { end = () => x({ ok: true, secret: 'resultado tardio' }); });
  const begin = () => { const d = over('echo', { onToolCall: slow }); d.start('a'); d.stop('a'); d.text('a', 'notícias'); d.emit({ type: 'response.created', response: { id: 'r1' } }); d.emit(d.done('r1', 'c1')); return d; }, out = d => d.sent.filter(x => x.item?.type === 'function_call_output').map(x => x.item.output).join();
  let d = begin(); d.at(9000); d.start('b'); d.stop('b'); d.text('b', 'outra coisa'); d.emit({ type: 'response.created', response: { id: 'r2' } }); const made = d.made(); end(); await after(5); d.emit({ type: 'response.done', response: { id: 'r2', status: 'completed' } });
  assert.equal(d.made(), made); assert.match(out(d), /went on to something else/); assert.ok(!/resultado tardio/.test(JSON.stringify(d.sent)));
  d = begin(); end(); await after(5); assert.equal(d.made(), 1); assert.match(out(d), /resultado tardio/);
  d = begin(); d.client._quietAt = 0; d.start('e'); d.stop('e'); end(); await after(5); assert.equal(d.made(), 0, 'it waits to know who spoke'); d.text('e', 'da tarde'); assert.equal(d.made(), 1); assert.match(out(d), /resultado tardio/);
});
const act = (typeKey, o) => ({ activityId: 9, activityType: { typeKey }, distance: 5000, duration: 1500, averageHR: 150, ...o });
test('Garmin: a date no calendar has is unknown, and an uncertain order is said', () => {
  for (const startTimeGMT of ['2026-02-30 06:30:00', '2026-13-01 06:30:00', '2026-12-24 25:00:00', '2026-12-24 06:61:00']) assert.deepEqual(G.readRuns([act('running', { startTimeGMT })]), [], startTimeGMT);
  assert.deepEqual(G.readRuns([act('running', { startTimeLocal: '2026-02-30 06:30:00', startTimeGMT: '2026-03-01 06:30:00' })]).map(r => [r.start, r.gmt]), [['2026-03-01T06:30:00', true]]);
  const list = (local, gmt) => G.readRuns([act('running', { startTimeLocal: local }), act('running', { startTimeGMT: gmt })]).map(r => r.unsure);
  assert.deepEqual(list('2026-12-24 07:00:00', '2026-12-24 15:00:00'), [true, true]); assert.deepEqual(list('2026-12-24 07:00:00', '2026-12-26 15:00:00'), [false, false]);
});
test('Garmin: a session of unknown local day makes the totals it may belong to unknown, and no others', () => {
  const now = new Date(2026, 11, 24, 12), known = act('running', { startTimeLocal: '2026-12-22 07:00:00' }), data = (...rows) => G.performanceData([known, ...rows], [], now);
  assert.deepEqual([data().runKm, data().incomplete, data().latest], [5, false, known]);
  const run = data(act('running', { startTimeGMT: '2026-12-23 06:00:00' })); assert.deepEqual([run.runKm, run.incomplete, run.latest, run.strengthDays], [null, true, null, 0]); assert.ok(run.days.every(d => d.km === null));
  const gym = data(act('strength_training', { startTimeGMT: '2026-12-23 06:00:00' })); assert.deepEqual([gym.runKm, gym.strengthDays, gym.strengthSessions, gym.incomplete], [5, null, null, true]);
  const old = data(act('running', { startTimeGMT: '2026-12-10 06:00:00' })); assert.deepEqual([old.runKm, old.incomplete, old.latest], [5, false, known]);
  const weeks = G.compareWeeks([known, act('running', { startTimeGMT: '2026-12-15 06:00:00' })], now);
  assert.equal(weeks.thisWeek.km, 5); assert.deepEqual([weeks.lastWeek.runs, weeks.lastWeek.km, weeks.lastWeek.pace], [null, null, null]);
  const said = G.weeksForVoice(weeks, true); assert.deepEqual([said.all_of_last_week.runs, said.all_of_last_week.km], ['unknown', 'unknown']); assert.match(G.weeksLine(weeks, 'en'), /no comparison/);
});
test('part of a delivery is never handed on as the whole', () => {
  const now = Date.parse('2026-12-27T12:00:00Z'), task = (id, result, status) => ({ agent: { id, name: id }, team: 'content', result, status });
  const m = { to: '', goal: 'launch', status: 'partial', finished: '2026-12-27T10:00:00Z', report: 'ALL', checkedChars: 3, teams: [{ id: 'content' }], tasks: [task('roteirista', 'SCRIPT', 'accepted'), task('editor', 'LOOSE', 'review')] };
  const got = C.latestWork([m], 'team:content', now); assert.match(got, /Only part of that delivery[\s\S]*SCRIPT/); assert.ok(!got.includes('LOOSE'));
  assert.ok(!C.latestWork([{ ...m, tasks: [m.tasks[0]] }], 'team:content', now).includes('Only part'));
});
test('by live voice no order reaches JARVIS himself, under any of his names; an agent still gets his', async () => {
  const started = [], asked = [], o = V.createOrders({ waitMs: 5, heard: () => true, named: () => true, confirms: () => false, asking: () => false, start: async x => { started.push(x.to); return { ok: true }; }, ask: async x => { asked.push(x.to); return { ok: false }; } });
  for (const t of ['Comandante: prepare um plano', 'empresa: prepare um plano', 'Reel: a disciplina vence']) {
    const order = P.parseOrder(t, agents); assert.equal(order.to, '', t);
    const turn = o.transcript(t, t); o.replying(); assert.match((await o.spoken(turn, order)).error, /not taken by live voice/); assert.match((await o.tool(order)).error, /not taken by live voice/);
  }
  assert.deepEqual([started, asked], [[], []]);
  await o.spoken(o.transcript('z', 'Scout: tênis'), P.parseOrder('Scout: tênis', agents)); assert.deepEqual(started, ['scout']);
});

// ---- After ChatGPT's review of f4c01b3 ----
test('a refusal or a change of mind is never a sure order, nor after an AI read it; a "no" inside the subject is fine', () => {
  for (const t of ['Scout: pesquise tênis, esquece', 'Scout: bitcoin não', 'Scout: nunca pesquise tênis', 'Scout: research shoes, never mind', 'quero que o Scout não pesquise tênis', 'Scout: pesquise tênis, não sei']) {
    assert.notEqual(sure(t), true, t); assert.equal(P.doubted(t, agents), true, t);
  }
  for (const t of ['Scout: pesquise por que o bitcoin não sobe', 'Scout: pesquise como cancelar uma assinatura', 'Roteirista: escreva o roteiro, não use gírias', 'Roteirista: escreva sobre quem esquece o passado', 'Scout: find out why it does not rain'])
    assert.equal(sure(t), true, t);
  assert.equal(P.doubted('pede pro Scout pesquisar tênis no Google', agents), false, 'here "no" means "in the"');
});
test('late events of an earlier reply never pass for the current one, however often he interrupts', async () => {
  const d = live(), start = id => d.emit({ type: 'response.created', response: { id } }), speak = () => d.emit({ type: 'input_audio_buffer.speech_started', item_id: 'u' }), stop = () => d.emit({ type: 'input_audio_buffer.speech_stopped', item_id: 'u' });
  const words = (id, delta) => d.emit({ type: 'response.output_audio_transcript.delta', response_id: id, item_id: 'i' + id, delta });
  // Words, sound and a repeated start of A while B is the current one; then he interrupts B.
  start('a'); words('a', 'one'); speak(); stop(); start('b');
  words('a', 'late'); d.emit({ type: 'output_audio_buffer.started', response_id: 'a' }); start('a');
  assert.equal(d.client._activeResponseId, 'b'); assert.equal(d.client._playing, null);
  speak(); assert.deepEqual(d.sent.filter(x => x.type === 'response.cancel').map(x => x.response_id), ['a', 'b']);
  d.emit(d.done('b', 'cb')); d.emit(d.done('a', 'ca')); await after(5); assert.equal(d.tools.length, 0); assert.equal(d.usage.length, 2);
  // Late words of an interrupted one, with none running, do not revive it.
  stop(); words('b', 'late'); assert.equal(d.client._activeResponseId, null); assert.notEqual(d.client.state, 'speaking');
  // One replaced by another before it ended goes with it.
  start('c'); start('e'); speak(); d.emit(d.done('e', 'ce')); d.emit(d.done('c', 'cc')); await after(5); assert.equal(d.tools.length, 0);
  // One asked for before he spoke, that only starts while he is speaking.
  start('f'); assert.equal(d.client._activeResponseId, null); assert.equal(d.sent.at(-1).response_id, 'f'); d.emit(d.done('f', 'cf')); await after(5); assert.equal(d.tools.length, 0);
  // And the real answer to him still works.
  stop(); start('g'); words('g', 'yes'); assert.equal(d.client._activeResponseId, 'g'); d.emit(d.done('g', 'cg')); await after(5); assert.equal(d.tools.length, 1);
});
test('the last words of an interrupted reply are shown apart, once, and are no part of what goes on', () => {
  const heard = [], d = live(); d.client.opts.onAssistantTranscript = (t, m) => { if (m.done) heard.push([t, m.late]); };
  const said = (id, text, times = 1) => { for (let i = 0; i < times; i++) d.emit({ type: 'response.output_audio_transcript.done', response_id: id, item_id: 'i' + id, transcript: text }); };
  d.emit({ type: 'response.created', response: { id: 'a' } }); d.client.interrupt(); d.emit({ type: 'response.created', response: { id: 'b' } });
  d.emit({ type: 'response.output_audio_transcript.delta', response_id: 'b', item_id: 'ib', delta: 'new' });
  said('a', 'old', 2);
  assert.deepEqual(heard, [['old', true]]); assert.equal(d.client._assistantItemId, 'ib'); assert.equal(d.client._said, 'new'); assert.equal(d.client._activeResponseId, 'b'); assert.deepEqual(d.client.history, []);
  said('b', 'new'); assert.deepEqual(heard[1], ['new', false]); assert.deepEqual(d.client.history.map(m => m.content), ['new']);
  // Interrupted with none after it: the same. Ended by itself, with its words just after the end: an ordinary reply.
  d.emit(d.done('b')); d.emit({ type: 'response.created', response: { id: 'c' } }); d.client.interrupt(); said('c', 'cut'); assert.deepEqual(heard[2], ['cut', true]);
  d.emit({ type: 'response.created', response: { id: 'e' } }); d.emit(d.done('e')); said('e', 'whole'); assert.deepEqual(heard[3], ['whole', false]); assert.deepEqual(d.client.history.map(m => m.content), ['new', 'whole']);
});
test('Garmin: a known day with an impossible hour counts for the week, but is never called the latest', () => {
  const now = new Date(2026, 11, 24, 12), good = act('running', { startTimeLocal: '2026-12-22 07:00:00' }), data = (...rows) => G.performanceData(rows, [], now);
  for (const hour of ['25:00', 'garbage', '07:61:00', '']) {
    const bad = act('running', { startTimeLocal: ('2026-12-23 ' + hour).trim() }), p = data(good, bad);
    assert.equal(p.runKm, 10, hour); assert.equal(p.latest, null, hour); assert.equal(data(bad).latest, null, hour);
    assert.equal(data(good, { ...bad, startTimeLocal: '2026-12-21 ' + hour }).latest, good, 'an older day changes nothing');
  }
  assert.equal(data(good).latest, good);
});

// ---- After ChatGPT's review of 518b735 ----
test('an order for a later moment waits for his yes; a moment that belongs to the subject is fine', () => {
  for (const t of ['Scout: pesquise tênis só amanhã', 'Scout: research shoes, only on Monday', 'Scout: pesquise tênis, a partir de segunda', 'Scout: do the shoe research, not before 6', 'Scout: amanhã pesquise tênis', 'Scout: pesquise tênis amanhã às 10', 'Scout: research shoes tomorrow', 'Scout: pesquise isso, mas não faça ainda']) {
    assert.notEqual(sure(t), true, t); assert.equal(P.doubted(t, agents), true, t);
  }
  for (const t of ['Scout: pesquise o clima de amanhã', 'Scout: pesquise os jogos de amanhã às 10', 'Scout: pesquise o que só abre na segunda', 'Scout: monte um plano de treino para amanhã', 'Scout: monte um plano a partir de segunda', 'Scout: pesquise só tênis de corrida', 'Scout: research only running shoes', 'Scout: pesquise o que comer antes e depois da prova', 'Roteirista: escreva sobre o que muda depois dos 30', 'Scout: find out what opens tomorrow', 'Scout: plan my week from Monday to Friday'])
    assert.equal(sure(t), true, t);
});
