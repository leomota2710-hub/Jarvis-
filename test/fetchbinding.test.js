'use strict';
const assert = require('assert');
const B = require('../renderer/brain.js');
const V = require('../renderer/voice.js');
const { fakeVoice } = require('./helpers/fake-voice');
const LV = require('../renderer/localvoice.js');
const R = require('../renderer/realtime.js');

// A fetch that, like window.fetch, demands the global receiver.
// `handler(url, opts)` supplies the fake response; calls recorded.
function strictFetch(handler) {
  const calls = [];
  function impl(url, opts) {
    if (this !== globalThis)
      throw new TypeError("Failed to execute 'fetch' on 'Window': " +
        'Illegal invocation');
    calls.push({ url, opts });
    return handler(url, opts);
  }
  impl.calls = calls;
  return impl;
}

class FakeFormData {
  constructor() { this.fields = {}; }
  append(k, v, filename) { this.fields[k] = filename ? { v, filename } : v; }
}
const audioRes = () => ({ ok: true, status: 200,
  headers: { get: () => 'audio/mpeg' },
  arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer });

// Minimal realtime fakes (same shape as realtime.test.js).
class FakeDC {
  constructor(label) { this.label = label; this.readyState = 'connecting'; this.sent = []; }
  send(s) { this.sent.push(JSON.parse(s)); }
  close() { this.readyState = 'closed'; }
  open() { this.readyState = 'open'; if (this.onopen) this.onopen(); }
}
class FakePC {
  constructor() { this.tracks = []; FakePC.instances.push(this); }
  addTrack(t, s) { this.tracks.push({ t, s }); }
  createDataChannel(label) { this.dc = new FakeDC(label); return this.dc; }
  async createOffer() { return { type: 'offer', sdp: 'v=0 offer-sdp' }; }
  async setLocalDescription() {}
  async setRemoteDescription(a) {
    this.remote = a;
    setImmediate(() => this.dc.open());
  }
  close() {}
}
FakePC.instances = [];
const fakeMic = () => ({ getTracks: () => [{ kind: 'audio' }] });
const fakeAudio = () => ({ autoplay: false, muted: false, srcObject: null,
  style: {}, play: async () => {} });

function realtimeClient(fetchImpl) {
  FakePC.instances = [];
  const extra = fetchImpl ? { fetchImpl } : {};
  return new R.RealtimeVoiceClient(Object.assign({
    apiKey: 'sk-test', RTCPeerConnectionImpl: FakePC,
    getUserMediaImpl: async () => fakeMic(),
    createAudioElement: fakeAudio, sleepImpl: async () => {},
    randomImpl: () => 1
  }, extra));
}
const realtimeHandler = async (url) => {
  if (url === R.CLIENT_SECRETS_URL)
    return { ok: true, status: 200,
      json: async () => ({ value: 'ek_test123', expires_at: 999 }) };
  if (url === R.CALLS_URL)
    return { ok: true, status: 200, text: async () => 'v=0 answer-sdp' };
  throw new Error('unexpected url ' + url);
};

(async () => {
  // Sanity: the strict fetch really does reject a wrong receiver,
  // exactly like the v0.9 bug (extracted, called as a method).
  const probe = { _fetch: strictFetch(async () => ({})) };
  assert.throws(() => probe._fetch('https://example.com'), /Illegal invocation/);

  // --- brain.js: injected strict fetch ---
  const brainFetch = strictFetch(async () => ({ ok: true, status: 200,
    json: async () => ({ choices: [{ message: { content: 'Bound, Sir.' } }] }) }));
  const br = await B.callBrain({ provider: 'openai', apiKey: 'k',
    model: 'gpt-5-mini', history: [{ role: 'user', content: 'hi' }],
    fetchImpl: brainFetch });
  assert.strictEqual(br.text, 'Bound, Sir.');
  assert.strictEqual(brainFetch.calls.length, 1);

  // --- voice.js: transcribe + synthesize, injected strict fetch ---
  const sttFetch = strictFetch(async () => ({ ok: true, status: 200,
    json: async () => ({ text: 'Hey Jarvis' }) }));
  const stt = await V.transcribeAudio({ blob: { size: 1234, type: 'audio/webm' },
    apiKey: 'sk-test', fetchImpl: sttFetch, FormDataImpl: FakeFormData });
  assert.strictEqual(stt.text, 'Hey Jarvis');

  const voiceEnd = fakeVoice();
  const ttsFetch = strictFetch(voiceEnd.fetchImpl);
  const tts = await V.synthesizeSpeech({ text: 'Hello User',
    apiKey: 'sk-test', fetchImpl: ttsFetch, WebSocketImpl: voiceEnd.WebSocketImpl });
  assert.strictEqual(tts.audio.byteLength, 50); // 44-byte WAV header + 6

  // --- localvoice.js: synthesize + probe, injected strict fetch ---
  const localFetch = strictFetch(async (url) =>
    url.endsWith('/models') ? { ok: true, status: 200 } : audioRes());
  const local = await LV.synthesizeLocalSpeech({ text: 'Hello Sir',
    baseUrl: 'http://127.0.0.1:3900/v1', fetchImpl: localFetch });
  assert.strictEqual(local.audio.byteLength, 3);
  const probeRes = await LV.probeLocalVoice({
    baseUrl: 'http://127.0.0.1:3900/v1', fetchImpl: localFetch });
  assert.deepStrictEqual([probeRes.reachable, probeRes.status], [true, 200]);

  // --- realtime.js: injected strict fetch, full connect ---
  const rtFetch = strictFetch(realtimeHandler);
  const client = realtimeClient(rtFetch);
  await client.connect();
  assert.strictEqual(client.state, 'listening');
  assert.deepStrictEqual(rtFetch.calls.map(c => c.url),
    [R.CLIENT_SECRETS_URL, R.CALLS_URL]);
  client.disconnect && client.disconnect();

  const realFetch = globalThis.fetch, realSocket = globalThis.WebSocket;
  try {
    globalThis.fetch = strictFetch(async (url) => {
      if (url.includes('/chat/completions'))
        return { ok: true, status: 200, json: async () =>
          ({ choices: [{ message: { content: 'Global bound.' } }] }) };
      if (url.includes('/audio/transcriptions'))
        return { ok: true, status: 200, json: async () => ({ text: 'global stt' }) };
      if (url.endsWith('/audio/speech')) return audioRes(); // local voice
      if (url.endsWith('/models')) return { ok: true, status: 200 };
      return realtimeHandler(url);
    });

    const gBrain = await B.callBrain({ provider: 'openai', apiKey: 'k',
      model: 'gpt-5-mini', history: [{ role: 'user', content: 'hi' }] });
    assert.strictEqual(gBrain.text, 'Global bound.');

    const gStt = await V.transcribeAudio({ blob: { size: 1234, type: 'audio/webm' },
      apiKey: 'sk-test', FormDataImpl: FakeFormData });
    assert.strictEqual(gStt.text, 'global stt');

    globalThis.WebSocket = fakeVoice().WebSocketImpl;
    const gTts = await V.synthesizeSpeech({ text: 'Hello User', apiKey: 'sk-test' });
    assert.strictEqual(gTts.audio.byteLength, 50);

    const gLocal = await LV.synthesizeLocalSpeech({ text: 'Hello Sir',
      baseUrl: 'http://127.0.0.1:3900/v1' });
    assert.strictEqual(gLocal.audio.byteLength, 3);
    const gProbe = await LV.probeLocalVoice({ baseUrl: 'http://127.0.0.1:3900/v1' });
    assert.strictEqual(gProbe.reachable, true);

    const gClient = realtimeClient(null); // no fetchImpl: global.fetch
    await gClient.connect();
    assert.strictEqual(gClient.state, 'listening');
    gClient.disconnect && gClient.disconnect();
  } finally {
    globalThis.fetch = realFetch; globalThis.WebSocket = realSocket;
  }

  console.log('fetchbinding.test.js PASS');
})().catch((err) => { console.error(err); process.exit(1); });
