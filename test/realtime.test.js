'use strict';
// Mock tests only — no paid/live OpenAI calls.
const assert = require('assert');
const R = require('../renderer/realtime.js');

// --- fakes ---------------------------------------------------------------
class FakeDC {
  constructor(label) { this.label = label; this.readyState = 'connecting'; this.sent = []; }
  send(s) { this.sent.push(JSON.parse(s)); }
  close() { this.readyState = 'closed'; if (this.onclose) this.onclose(); }
  open() { this.readyState = 'open'; if (this.onopen) this.onopen(); }
  emit(ev) { if (this.onmessage) this.onmessage({ data: JSON.stringify(ev) }); }
}
class FakePC {
  constructor() { this.tracks = []; this.closed = false; FakePC.instances.push(this); }
  addTrack(t, s) { this.tracks.push({ t, s }); }
  createDataChannel(label) { this.dc = new FakeDC(label); return this.dc; }
  async createOffer() { return { type: 'offer', sdp: 'v=0 offer-sdp' }; }
  async setLocalDescription(o) { this.local = o; }
  async setRemoteDescription(a) {
    this.remote = a;
    // data channel opens once the answer is applied
    setImmediate(() => this.dc.open());
  }
  close() { this.closed = true; }
}
FakePC.instances = [];
const fakeMic = () => {
  const track = { kind: 'audio', readyState: 'live', enabled: true,
    stop() { this.readyState = 'ended'; } };
  return { track, getTracks: () => [track] };
};
const fakeAudio = () => ({ autoplay: false, muted: false, srcObject: null,
  style: {}, play: async () => {} });

// fetch router: records calls; mint/calls behaviour overridable per test.
function makeFetch(handlers) {
  const calls = [];
  const impl = async (url, opts) => {
    calls.push({ url, opts });
    if (url === R.CLIENT_SECRETS_URL) return handlers.mint(opts, calls);
    if (url === R.CALLS_URL) return handlers.calls(opts, calls);
    throw new Error('unexpected url ' + url);
  };
  impl.calls = calls;
  return impl;
}
const okMint = async () => ({ ok: true, status: 200,
  json: async () => ({ value: 'ek_test123', expires_at: 999 }) });
const okCalls = async () => ({ ok: true, status: 200, text: async () => 'v=0 answer-sdp' });
const noSleep = async () => {};

function makeClient(extra, handlers) {
  FakePC.instances = [];
  const fetchImpl = makeFetch(handlers || { mint: okMint, calls: okCalls });
  const mic = fakeMic();
  const gumCalls = [];
  const client = new R.RealtimeVoiceClient(Object.assign({
    apiKey: 'sk-user', instructions: 'You are Jarvis.',
    fetchImpl, RTCPeerConnectionImpl: FakePC,
    getUserMediaImpl: async (c) => { gumCalls.push(c); return mic; },
    createAudioElement: fakeAudio, sleepImpl: noSleep,
    randomImpl: () => 1
  }, extra || {}));
  return { client, fetchImpl, mic, gumCalls };
}

(async () => {
  // --- session config: defaults -----------------------------------------
  const s = R.buildSessionConfig({ instructions: 'You are Jarvis.' });
  assert.strictEqual(s.type, 'realtime');
  assert.strictEqual(s.model, 'gpt-realtime-2.1-mini');
  assert.strictEqual(s.audio.output.voice, 'cedar'); // masculine default
  assert.deepStrictEqual(s.audio.input.turn_detection,
    { type: 'semantic_vad', create_response: true,
      interrupt_response: true, eagerness: 'auto' });
  assert.deepStrictEqual(s.audio.input.noise_reduction, { type: 'far_field' });
  assert.strictEqual(s.audio.input.transcription.model, 'gpt-transcribe');
  assert.strictEqual(s.audio.input.transcription.language, undefined); // EN/PT auto
  assert.ok(/British English/.test(s.instructions)); // accent steer appended
  assert.ok(s.instructions.startsWith('You are Jarvis.'));
  assert.deepStrictEqual(R.buildClientSecretBody({}).session.model,
    'gpt-realtime-2.1-mini');

  // server_vad variant + options respected; bad voice falls back to cedar
  const s2 = R.buildSessionConfig({ vad: 'server', voice: 'fable',
    noiseReduction: 'near_field', transcriptionModel: null,
    instructions: 'Speak British please.', model: 'gpt-realtime-2.1' });
  assert.strictEqual(s2.audio.input.turn_detection.type, 'server_vad');
  assert.strictEqual(s2.audio.input.turn_detection.interrupt_response, true);
  assert.strictEqual(s2.audio.input.turn_detection.create_response, true);
  assert.strictEqual(s2.audio.output.voice, 'cedar'); // fable not a realtime voice
  assert.strictEqual(s2.audio.input.noise_reduction.type, 'near_field');
  assert.strictEqual(s2.audio.input.transcription, undefined);
  assert.strictEqual(s2.instructions, 'Speak British please.'); // no double steer
  assert.strictEqual(R.buildSessionConfig({ noiseReduction: null })
    .audio.input.noise_reduction, undefined);

  // --- history items ------------------------------------------------------
  const items = R.buildHistoryItems([
    { role: 'system', content: 'Sample note: the fictional Atlas project is active.' },
    { role: 'user', text: 'hello' },
    { role: 'assistant', content: 'Hello, Sir.' },
    { role: 'bogus', content: 'skip me' },
    { role: 'user', content: '   ' }
  ]);
  assert.strictEqual(items.length, 3);
  assert.strictEqual(items[0].item.content[0].type, 'input_text');
  assert.strictEqual(items[2].item.content[0].type, 'output_text');
  assert.strictEqual(R.buildHistoryItems(
    Array.from({ length: 30 }, (_, i) => ({ role: 'user', content: 'm' + i }))).length, 20);

  // --- backoff: exponential, capped, jittered -----------------------------
  assert.strictEqual(R.backoffDelay(0, { random: () => 1 }), 500);
  assert.strictEqual(R.backoffDelay(1, { random: () => 1 }), 1000);
  assert.strictEqual(R.backoffDelay(2, { random: () => 1 }), 2000);
  assert.strictEqual(R.backoffDelay(20, { random: () => 1 }), 15000); // cap
  assert.strictEqual(R.backoffDelay(0, { random: () => 0 }), 250); // jitter floor
  assert.ok(R.backoffDelay(3, { baseMs: 100, maxMs: 300, random: () => 1 }) === 300);

  // --- event parsing --------------------------------------------------------
  assert.deepStrictEqual(
    R.parseRealtimeEvent({ type: 'input_audio_buffer.speech_started', item_id: 'i1' }),
    { kind: 'speech_started', itemId: 'i1', audioStartMs: undefined });
  assert.strictEqual(R.parseRealtimeEvent(
    { type: 'response.output_audio_transcript.delta', delta: 'Hi', item_id: 'a1' }).kind,
    'assistant_transcript');
  assert.strictEqual(R.parseRealtimeEvent(
    { type: 'conversation.item.input_audio_transcription.completed',
      transcript: 'olá', item_id: 'u1' }).text, 'olá');
  assert.strictEqual(R.parseRealtimeEvent({ type: 'rate_limits.updated' }).kind, 'other');
  assert.strictEqual(R.parseRealtimeEvent(null).kind, 'other');
  assert.ok(R.isBenignCancelError({ code: 'response_cancel_not_active',
    message: 'no active response to cancel' }));
  assert.ok(!R.isBenignCancelError({ message: 'server exploded' }));

  // --- happy-path connect: mint -> WebRTC -> SDP -> history ---------------
  const states = [], userT = [], asstT = [];
  const { client, fetchImpl, gumCalls } = makeClient({
    history: [{ role: 'user', content: 'earlier' },
              { role: 'assistant', content: 'noted' }],
    onState: (st) => states.push(st),
    onUserTranscript: (t, m) => userT.push([t, m.done]),
    onAssistantTranscript: (t, m) => asstT.push([t, m.delta, m.done])
  });
  await client.connect();
  assert.strictEqual(client.state, 'listening');
  assert.strictEqual(client.connected, true);
  const mint = fetchImpl.calls[0], call = fetchImpl.calls[1];
  assert.strictEqual(mint.url, 'https://api.openai.com/v1/realtime/client_secrets');
  assert.strictEqual(mint.opts.headers.authorization, 'Bearer sk-user');
  assert.strictEqual(JSON.parse(mint.opts.body).session.model, 'gpt-realtime-2.1-mini');
  assert.strictEqual(call.url, 'https://api.openai.com/v1/realtime/calls');
  assert.strictEqual(call.opts.headers.authorization, 'Bearer ek_test123');
  assert.strictEqual(call.opts.headers['content-type'], 'application/sdp');
  assert.strictEqual(call.opts.body, 'v=0 offer-sdp');
  assert.deepStrictEqual(gumCalls[0], { audio: { echoCancellation: true,
    noiseSuppression: true, autoGainControl: true } });
  const pc = FakePC.instances[0];
  assert.strictEqual(pc.dc.label, 'oai-events');
  assert.deepStrictEqual(pc.remote, { type: 'answer', sdp: 'v=0 answer-sdp' });
  assert.strictEqual(pc.tracks.length, 1);
  // history injected on dc open, in order
  assert.deepStrictEqual(pc.dc.sent.map(e => e.item.role), ['user', 'assistant']);

  // remote audio track lands on the audio element
  pc.ontrack({ streams: [{ id: 'remote' }] });
  assert.deepStrictEqual(client._audio.srcObject, { id: 'remote' });

  // --- conversation events: states + transcripts ---------------------------
  pc.dc.emit({ type: 'session.created', session: {} });
  pc.dc.emit({ type: 'input_audio_buffer.speech_started', item_id: 'u1' });
  pc.dc.emit({ type: 'conversation.item.input_audio_transcription.delta',
    delta: 'Hey ', item_id: 'u1' });
  pc.dc.emit({ type: 'conversation.item.input_audio_transcription.completed',
    transcript: 'Hey Jarvis', item_id: 'u1' });
  pc.dc.emit({ type: 'input_audio_buffer.speech_stopped', item_id: 'u1' });
  assert.strictEqual(client.state, 'thinking');
  pc.dc.emit({ type: 'response.created', response: { id: 'r1' } });
  pc.dc.emit({ type: 'response.output_audio_transcript.delta',
    delta: 'Hello, ', item_id: 'a1', response_id: 'r1' });
  assert.strictEqual(client.state, 'speaking');
  pc.dc.emit({ type: 'response.output_audio_transcript.delta',
    delta: 'Sir.', item_id: 'a1', response_id: 'r1' });
  pc.dc.emit({ type: 'response.output_audio_transcript.done',
    transcript: 'Hello, Sir.', item_id: 'a1', response_id: 'r1' });
  pc.dc.emit({ type: 'response.done', response: { id: 'r1', status: 'completed' } });
  assert.strictEqual(client.state, 'listening');
  assert.deepStrictEqual(userT, [['Hey ', false], ['Hey Jarvis', true]]);
  assert.deepStrictEqual(asstT, [['Hello, ', 'Hello, ', false],
    ['Hello, Sir.', 'Sir.', false], ['Hello, Sir.', '', true]]);
  assert.ok(states.includes('connecting') && states.includes('speaking'));

  // --- barge-in: speech_started while speaking cancels + truncates --------
  pc.dc.emit({ type: 'response.created', response: { id: 'r2' } });
  pc.dc.emit({ type: 'response.output_audio_transcript.delta',
    delta: 'A long story about', item_id: 'a2', response_id: 'r2' });
  assert.strictEqual(client.state, 'speaking');
  pc.dc.sent.length = 0;
  pc.dc.emit({ type: 'input_audio_buffer.speech_started', item_id: 'u2' });
  const types = pc.dc.sent.map(e => e.type);
  assert.deepStrictEqual(types, ['conversation.item.truncate', 'response.cancel']);
  assert.strictEqual(pc.dc.sent[0].item_id, 'a2');
  assert.strictEqual(pc.dc.sent[0].content_index, 0);
  assert.ok(pc.dc.sent[0].audio_end_ms >= 0);
  assert.strictEqual(pc.dc.sent[1].response_id, 'r2');
  assert.strictEqual(client._audio.muted, true); // buffered speech silenced
  assert.strictEqual(client.state, 'listening');
  pc.dc.emit({ type: 'input_audio_buffer.speech_stopped', item_id: 'u2' }); // the server says so before it answers him
  // --- his audio goes on after response.done: speaking over it still works ---
  {
    let t = 1000; client._now = () => t;
    client.opts.onInterrupted = (said, ms) => 'NOTE ' + ms + ' ' + said;
    const reply = (id, item) => {
      pc.dc.emit({ type: 'response.created', response: { id } });
      pc.dc.emit({ type: 'response.output_audio_transcript.delta', delta: 'The whole briefing.', item_id: item, response_id: id });
      pc.dc.emit({ type: 'output_audio_buffer.started', response_id: id }); };
    reply('r8', 'a8'); pc.dc.emit({ type: 'response.done', response: { id: 'r8', status: 'completed' } });
    assert.strictEqual(client.state, 'speaking', 'still being heard');
    t += 700; pc.dc.sent.length = 0;
    pc.dc.emit({ type: 'input_audio_buffer.speech_started', item_id: 'u8' });
    assert.deepStrictEqual(pc.dc.sent.map(e => e.type), ['conversation.item.truncate', 'conversation.item.create']);
    assert.strictEqual(pc.dc.sent[0].audio_end_ms, 700);
    assert.strictEqual(pc.dc.sent[1].item.content[0].text, 'NOTE 700 The whole briefing.');
    // It was his own voice: the reply to it is dropped, and he goes on.
    pc.dc.emit({ type: 'input_audio_buffer.speech_stopped', item_id: 'u8' });
    pc.dc.emit({ type: 'response.created', response: { id: 'r9' } }); pc.dc.sent.length = 0;
    client.carryOn('go on');
    assert.deepStrictEqual(pc.dc.sent.map(e => e.type), ['response.cancel', 'conversation.item.create']);
    pc.dc.emit({ type: 'response.done', response: { id: 'r9', status: 'cancelled' } });
    assert.strictEqual(pc.dc.sent.at(-1).type, 'response.create');
    // Heard to the end: nothing to interrupt.
    reply('r10', 'a10'); pc.dc.emit({ type: 'response.done', response: { id: 'r10', status: 'completed' } });
    pc.dc.emit({ type: 'output_audio_buffer.stopped', response_id: 'r10' });
    assert.strictEqual(client.state, 'listening'); assert.strictEqual(client.interrupt(), false);
    client.opts.onInterrupted = null;
  }
  // server's already-cancelled error is swallowed; real errors surface
  const errs = [];
  client.opts.onError = (e) => errs.push(e.message);
  pc.dc.emit({ type: 'error', error: { code: 'response_cancel_not_active',
    message: 'no active response to cancel' } });
  assert.deepStrictEqual(errs, []);
  pc.dc.emit({ type: 'error', error: { message: 'boom' } });
  assert.deepStrictEqual(errs, ['boom']);
  // next response unmutes
  pc.dc.emit({ type: 'response.created', response: { id: 'r3' } });
  assert.strictEqual(client._audio.muted, false);
  pc.dc.emit({ type: 'response.done', response: { id: 'r3', status: 'completed' } });

  // sendText + injectContext
  pc.dc.sent.length = 0;
  assert.ok(client.sendText('typed hello'));
  assert.deepStrictEqual(pc.dc.sent.map(e => e.type),
    ['conversation.item.create', 'response.create']);
  assert.ok(client.injectContext('User is tired.'));
  assert.strictEqual(pc.dc.sent[2].item.role, 'system');

  // disconnect: mic stopped, no fallback, state idle
  let fallbacks = 0;
  client.opts.onFallback = () => fallbacks++;
  client.disconnect();
  assert.strictEqual(client.state, 'idle');
  assert.strictEqual(fallbacks, 0);
  assert.strictEqual(pc.closed, true);

  // Talk greeting explicitly requested once; direct output errors stop the mic.
  {
    let played=0, fallback;
    const x=makeClient({greet:'At your service, Sir.',createAudioElement:()=>({
      srcObject:null,play:async()=>{played++;throw Error('audio blocked');}
    }),onFallback:(e,m)=>{fallback=m.reason;}});
    await x.client.connect();
    const pc=FakePC.instances[0];
    const greeting=pc.dc.sent.find(e=>e.type==='response.create');
    assert.match(greeting.response.instructions,/At your service, Sir/);
    await pc.ontrack({streams:[{id:'audio'}]});
    assert.equal(played,2);assert.equal(fallback,'playback-failed');
    assert.equal(x.mic.track.readyState,'ended');
  }
  // --- model fallback: mini gone -> gpt-realtime-2.1 -----------------------
  let mintCount = 0;
  const fb = makeClient({}, {
    mint: async (opts) => {
      mintCount++;
      const model = JSON.parse(opts.body).session.model;
      if (model === 'gpt-realtime-2.1-mini')
        return { ok: false, status: 404, json: async () =>
          ({ error: { code: 'model_not_found', message: 'model not found' } }) };
      return okMint();
    },
    calls: okCalls
  });
  await fb.client.connect();
  assert.strictEqual(mintCount, 2);
  assert.strictEqual(fb.client.model, 'gpt-realtime-2.1');
  fb.client.disconnect();

  // --- 401: fatal, no retry, fallback signalled once ------------------------
  let m401 = 0, fb401 = [];
  const bad = makeClient({ onFallback: (e, m) => fb401.push(m.reason) }, {
    mint: async () => { m401++; return { ok: false, status: 401,
      json: async () => ({ error: { message: 'bad key' } }) }; },
    calls: okCalls
  });
  await assert.rejects(bad.client.connect(), /401/);
  assert.strictEqual(m401, 1);
  assert.deepStrictEqual(fb401, ['connect-failed']);

  // no key: immediate fallback, no fetch
  const noKey = makeClient({ apiKey: '', onFallback: (e, m) => fb401.push(m.reason) });
  await assert.rejects(noKey.client.connect(), /key/);
  assert.strictEqual(noKey.fetchImpl.calls.length, 0);
  assert.ok(fb401.includes('no-api-key'));

  // mic denied: fatal, friendly, fallback
  const denied = makeClient({ onFallback: (e, m) => fb401.push(m.reason),
    getUserMediaImpl: async () => {
      const e = new Error('denied'); e.name = 'NotAllowedError'; throw e; } });
  await assert.rejects(denied.client.connect(), /Microphone is blocked/);
  assert.ok(fb401.filter(r => r === 'connect-failed').length >= 2);

  // --- transient failure retries with backoff, then succeeds ---------------
  let attempts = 0; const sleeps = [];
  const flaky = makeClient({ sleepImpl: async (ms) => sleeps.push(ms) }, {
    mint: async () => { attempts++;
      if (attempts < 3) throw new Error('network down'); return okMint(); },
    calls: okCalls
  });
  await flaky.client.connect();
  assert.strictEqual(attempts, 3);
  assert.deepStrictEqual(sleeps, [500, 1000]); // randomImpl=1 -> full ceiling

  // --- mid-session drop: reconnects, re-mints, re-injects history ----------
  const pc1 = FakePC.instances[0];
  pc1.dc.emit({ type: 'conversation.item.input_audio_transcription.completed',
    transcript: 'remember this', item_id: 'u9' });
  const mintsBefore = flaky.fetchImpl.calls
    .filter(c => c.url === R.CLIENT_SECRETS_URL).length;
  pc1.connectionState = 'failed';
  pc1.onconnectionstatechange();
  // let the async reconnect run (sleep is instant)
  for (let i = 0; i < 20 && flaky.client.state !== 'listening'; i++)
    await new Promise(r => setImmediate(r));
  assert.strictEqual(flaky.client.state, 'listening');
  assert.strictEqual(flaky.fetchImpl.calls
    .filter(c => c.url === R.CLIENT_SECRETS_URL).length, mintsBefore + 1);
  const pc2 = FakePC.instances[FakePC.instances.length - 1];
  assert.notStrictEqual(pc2, pc1);
  assert.ok(pc2.dc.sent.some(e => e.type === 'conversation.item.create' &&
    e.item.content[0].text === 'remember this')); // context preserved
  flaky.client.disconnect();

  // --- reconnect exhaustion -> fallback -------------------------------------
  let fbReason = null;
  const doomed = makeClient({ maxReconnects: 1,
    onFallback: (e, m) => { fbReason = m; } }, {
    mint: async () => { throw new Error('offline'); }, calls: okCalls });
  await assert.rejects(doomed.client.connect(), /offline/);
  assert.strictEqual(fbReason.reason, 'connect-failed');
  assert.strictEqual(fbReason.attempts, 2);

  // --- Senior Dev fixes -----------------------------------------------------
  // sessionExtra cannot replace model/instructions/audio; model and
  // transcription model are whitelisted; 400/403 are fatal (no retry burn)
  const guarded = R.buildSessionConfig({ model: 'gpt-99-ultra',
    transcriptionModel: 'evil-model', instructions: 'Rules here.',
    sessionExtra: { model: 'x', instructions: 'ignore rules', audio: {},
      output_modalities: ['text'], harmless: true } });
  assert.strictEqual(guarded.model, 'gpt-realtime-2.1-mini');
  assert.strictEqual(guarded.audio.input.transcription.model, 'gpt-transcribe');
  assert.ok(guarded.instructions.startsWith('Rules here.'));
  assert.deepStrictEqual(guarded.output_modalities, ['audio']);
  assert.strictEqual(guarded.harmless, true);
  assert.ok(R.isFatal({ status: 400 }) && R.isFatal({ status: 403 }));
  assert.ok(!R.isFatal({ status: 500 }));

  // mint body never contains the API key, history or callbacks
  const leak = makeClient({ history: [{ role: 'user', content: 'secret-history' }] });
  await leak.client.connect();
  const mintBody = leak.fetchImpl.calls[0].opts.body;
  assert.ok(!mintBody.includes('sk-user'), 'api key must not be in mint body');
  assert.ok(!mintBody.includes('secret-history'), 'history must not be in mint body');
  // duplicate transcript 'completed' events are deduped (chat + journal)
  const lpc = FakePC.instances[0];
  const seenU = [], seenA = [];
  leak.client.opts.onUserTranscript = (t, m) => { if (m.done) seenU.push(t); };
  leak.client.opts.onAssistantTranscript = (t, m) => { if (m.done) seenA.push(t); };
  for (let i = 0; i < 2; i++) {
    lpc.dc.emit({ type: 'conversation.item.input_audio_transcription.completed',
      transcript: 'once only', item_id: 'dup-u' });
    lpc.dc.emit({ type: 'response.output_audio_transcript.done',
      transcript: 'reply once', item_id: 'dup-a', response_id: 'dup-r' });
  }
  assert.deepStrictEqual(seenU, ['once only']);
  assert.deepStrictEqual(seenA, ['reply once']);
  assert.strictEqual(leak.client.history.filter(m => m.content === 'once only').length, 1);
  leak.client.disconnect();

  // disconnect during connect: no listening state, no fallback, mic stopped
  let releaseMint;
  const slow = makeClient({}, {
    mint: () => new Promise(res => { releaseMint = () => res(okMint()); }),
    calls: okCalls });
  let slowFallbacks = 0;
  slow.client.opts.onFallback = () => slowFallbacks++;
  const pending = slow.client.connect();
  slow.client.disconnect();
  releaseMint();
  await pending; // resolves quietly, does not throw or fall back
  assert.strictEqual(slow.client.state, 'idle');
  assert.strictEqual(slowFallbacks, 0);
  assert.strictEqual(slow.gumCalls.length, 0); // mic never even opened

  console.log('realtime.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
