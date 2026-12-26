'use strict';
const assert = require('assert');
const V = require('../renderer/voice.js');
const { fakeVoice } = require('./helpers/fake-voice');

class FakeFormData {
  constructor() { this.fields = {}; }
  append(k, v, filename) { this.fields[k] = filename ? { v, filename } : v; }
}
const blob = (type) => ({ size: 1234, type });

(async () => {
  // nothing that shuts down on 26 Feb 2027
  assert.deepStrictEqual(V.TRANSCRIBE_MODELS, ['gpt-transcribe']);
  assert.strictEqual(V.extensionForMime('audio/webm;codecs=opus'), 'webm');
  assert.strictEqual(V.extensionForMime('audio/mp4'), 'm4a');
  assert.strictEqual(V.pickMimeType(c => c === 'audio/mp4'), 'audio/mp4');
  assert.strictEqual(V.pickMimeType(null), '');

  // happy path: multipart upload, transcript returned
  let seen;
  const ok = async (url, opts) => {
    seen = { url, auth: opts.headers.authorization, form: opts.body.fields };
    return { ok: true, status: 200, json: async () => ({ text: '  Hey Jarvis  ' }) };
  };
  const r = await V.transcribeAudio({ blob: blob('audio/webm;codecs=opus'), apiKey: 'sk-test', fetchImpl: ok, FormDataImpl: FakeFormData });
  assert.strictEqual(r.text, 'Hey Jarvis');
  assert.strictEqual(r.modelUsed, 'gpt-transcribe');
  assert.strictEqual(seen.url, 'https://api.openai.com/v1/audio/transcriptions');
  assert.strictEqual(seen.auth, 'Bearer sk-test');
  assert.strictEqual(seen.form.model, 'gpt-transcribe');
  assert.strictEqual(seen.form.file.filename, 'jarvis-voice.webm');

  // model-gone 404 -> next model; 401/429 never retry
  const models = [];
  const gone = async (url, opts) => {
    models.push(opts.body.fields.model);
    if (models.length === 1)
      return { ok: false, status: 404, json: async () => ({ error: { code: 'model_not_found', message: 'model deprecated' } }) };
    return { ok: true, status: 200, json: async () => ({ text: 'olá' }) };
  };
  const r2 = await V.transcribeAudio({ blob: blob('audio/mp4'), apiKey: 'k', fetchImpl: gone, FormDataImpl: FakeFormData, models: ['gone-model', 'gpt-transcribe'] });
  assert.deepStrictEqual(models, ['gone-model', 'gpt-transcribe']);
  assert.strictEqual(r2.text, 'olá');

  for (const status of [401, 429]) {
    let calls = 0;
    const fail = async () => { calls++; return { ok: false, status, json: async () => ({ error: { message: 'x' } }) }; };
    await assert.rejects(
      V.transcribeAudio({ blob: blob('audio/webm'), apiKey: 'k', fetchImpl: fail, FormDataImpl: FakeFormData }),
      new RegExp(String(status)));
    assert.strictEqual(calls, 1);
  }

  // guards: no audio / no key / empty transcript
  await assert.rejects(V.transcribeAudio({ blob: { size: 0 }, apiKey: 'k' }), /did not catch/);
  await assert.rejects(V.transcribeAudio({ blob: blob('audio/webm'), apiKey: '' }), /ChatGPT \(OpenAI\) key/);
  await assert.rejects(V.transcribeAudio({
    blob: blob('audio/webm'), apiKey: 'k', FormDataImpl: FakeFormData,
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ text: ' ' }) })
  }), /no words/);

  // denied copy names the exact Settings path + app name
  const msg = V.micDeniedMessage('denied', 'Electron');
  assert.ok(msg.includes('Privacy & Security') && msg.includes('"Electron"') && msg.includes('Cmd+Q'));
  assert.ok(V.micDeniedMessage('restricted', 'Jarvis').includes('restricted'));
  // --- speech out ---
  assert.strictEqual(V.cleanForSpeech('**Hey** User [link](https://x.com) `code`'), 'Hey User link code');
  assert.deepStrictEqual(V.chunkForSpeech('One. Two.'), ['One. Two.']);
  assert.ok(V.chunkForSpeech('word '.repeat(400)).every(c => c.length <= 901));
  // Replies are read over the Realtime API; both ends are faked here.
  const T = {};
  T.ok = fakeVoice();
  const sp = await V.synthesizeSpeech({ text: 'Hello User, what time is it?', apiKey: 'sk-test', ...T.ok });
  assert.strictEqual(T.ok.seen.mintUrl, 'https://api.openai.com/v1/realtime/client_secrets');
  assert.strictEqual(T.ok.seen.auth, 'Bearer sk-test');
  assert.strictEqual(T.ok.seen.url, 'wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini');
  assert.deepStrictEqual(T.ok.seen.protocols, ['realtime', 'openai-insecure-api-key.ek_test'], 'the real key never reaches the socket');
  assert.strictEqual(T.ok.seen.session.audio.output.voice, 'cedar');
  assert.strictEqual(T.ok.seen.session.audio.input.turn_detection, null);
  assert.match(T.ok.seen.session.instructions, /word for word/);
  assert.match(T.ok.seen.session.instructions, /British/);
  assert.match(T.ok.seen.event.response.input[0].content[0].text, /<read_aloud>Hello User, what time is it\?<\/read_aloud>/);
  assert.strictEqual(sp.contentType, 'audio/wav');
  assert.strictEqual(sp.modelUsed, 'gpt-realtime-2.1-mini');
  const wav = Buffer.from(sp.audio);
  assert.strictEqual(wav.toString('ascii', 0, 4) + wav.toString('ascii', 8, 12), 'RIFFWAVE');
  assert.strictEqual(wav.readUInt32LE(24), 24000);
  assert.deepStrictEqual([...wav.subarray(44)], [0, 1, 2, 3, 4, 5]);
  assert.strictEqual(T.ok.seen.closed, 1);
  // The retired Speech API models are gone, and nothing pricier replaces them.
  assert.deepStrictEqual(V.TTS_MODELS, ['gpt-realtime-2.1-mini']);
  // Answering the text instead of reading it is rejected, so the app falls back.
  await assert.rejects(V.synthesizeSpeech({ text: 'Qual é a capital da França, senhor?', apiKey: 'k',
    ...fakeVoice({ transcript: 'Paris is lovely in spring.' }) }), e => e.code === 'unfaithful');
  const RA = require('../renderer/readaloud.js');
  assert.ok(RA.isFaithful('Você correu 10 km em 52 minutos.', 'Você correu dez quilômetros em cinquenta e dois minutos.'));
  assert.ok(!RA.isFaithful('Sim, senhor.', 'Sim, senhor. ' + 'E aproveito para acrescentar outra história longa. '.repeat(3)));
  await assert.rejects(V.synthesizeSpeech({ text: 'Hi', apiKey: 'k', timeoutMs: 30, ...fakeVoice({ silent: true }) }), /timed out/);
  await assert.rejects(V.synthesizeSpeech({ text: 'Hi', apiKey: 'k',
    ...fakeVoice({ response: { status: 'failed', status_details: { error: { code: 'insufficient_quota', message: 'x' } } } }) }), /429/);
  const stop = new AbortController(), stopped = fakeVoice({ silent: true });
  const pending = V.synthesizeSpeech({ text: 'Hi', apiKey: 'k', signal: stop.signal, ...stopped });
  setTimeout(() => stop.abort(), 10);
  await assert.rejects(pending, { name: 'AbortError' });
  assert.strictEqual(stopped.seen.closed, 1, 'stopping closes the paid request');
  const oldSettings={realtimeVoiceName:'echo',vaultPath:'/unchanged'};
  V.migrateVoiceSettings(oldSettings);
  assert.equal(oldSettings.realtimeVoiceName,'cedar');
  assert.equal(oldSettings.vaultPath,'/unchanged');
  oldSettings.realtimeVoiceName='echo'; V.migrateVoiceSettings(oldSettings);
  assert.equal(oldSettings.realtimeVoiceName,'echo');
  assert.equal(V.normalizeVoiceProfile('unknown'),'cedar');
  T.echo = fakeVoice();
  await V.synthesizeSpeech({ text: 'Hello again', apiKey: 'k', voice: 'echo', ...T.echo });
  assert.equal(T.echo.seen.session.audio.output.voice, 'echo');
  for (const status of [401, 429]) {
    const bad = fakeVoice({ status });
    await assert.rejects(V.synthesizeSpeech({ text: 'Hi', apiKey: 'k', ...bad }), new RegExp(String(status)));
    assert.deepStrictEqual([bad.seen.fetches, bad.seen.sockets], [1, 0]);
  }
  await assert.rejects(V.synthesizeSpeech({ text: 'Hi', apiKey: '' }), /key/);

  // --- hands-free loop state machine ---
  const events = [];
  const loop = V.createVoiceLoop({
    listen: () => events.push('listen'),
    stopAndSend: () => events.push('send'),
    stopAll: () => events.push('stop')
  });
  assert.strictEqual(loop.tap(), 'listen');        // start conversation
  assert.strictEqual(loop.tap(), 'send');          // tap while listening = send, stay in loop
  loop.setPhase('speaking');
  assert.strictEqual(loop.replyDone(), 'listen');  // auto-listen after reply
  assert.strictEqual(loop.tap(), 'send');
  loop.setPhase('speaking');
  assert.strictEqual(loop.tap(), 'stop');          // tap while speaking = stop all
  assert.strictEqual(loop.active, false);
  assert.strictEqual(loop.replyDone(), 'idle');    // no auto-listen after stop
  assert.deepStrictEqual(events, ['listen', 'send', 'listen', 'send', 'stop']);
  const loop2 = V.createVoiceLoop({});
  loop2.tap(); loop2.fail();
  assert.strictEqual(loop2.active, false);

  // Senior Dev fixes: size guards + TTS instructions resolved per call
  await assert.rejects(V.transcribeAudio({
    blob: { size: 26 * 1024 * 1024, type: 'audio/webm' }, apiKey: 'k',
    FormDataImpl: FakeFormData, fetchImpl: ok }), /too long/);
  await assert.rejects(V.synthesizeSpeech({
    text: 'word '.repeat(1000), apiKey: 'k', ...fakeVoice() }), /too long/);
  assert.strictEqual(typeof V.ttsInstructions, 'function');
  assert.ok(/British/.test(V.ttsInstructions()));


  // --- TTS personality wiring: sliders steer delivery, faithfully ---
  assert.match(V.ttsInstructions({ personality: { sarcasm: 0, humour: 0 } }),
    /No sarcastic or humorous inflection/);
  assert.match(V.ttsInstructions({ personality: { sarcasm: 10 } }), /Sarcasm 10\/10/);
  assert.match(V.ttsInstructions(), /refined British accent/i);
  assert.match(V.ttsInstructions(), /controlled pacing/i);
  T.traits = fakeVoice();
  await V.synthesizeSpeech({ text: 'Very good, Sir.', apiKey: 'k', personality: { sarcasm: 0, humour: 0, confidence: 3 }, ...T.traits });
  assert.match(T.traits.seen.session.instructions, /Sarcasm 0\/10/);
  assert.match(T.traits.seen.session.instructions, /Confidence 3\/10/);
  assert.match(T.traits.seen.session.instructions, /Do not add, omit or reword/);
  // Explicit instructions still win over personality-derived ones
  T.explicit = fakeVoice();
  await V.synthesizeSpeech({ text: 'Hi', apiKey: 'k', instructions: 'Whisper it.', personality: { sarcasm: 10 }, ...T.explicit });
  assert.ok(T.explicit.seen.session.instructions.endsWith('\nWhisper it.'));

  // TTS fallback is delivery-only, never the generative voice prompt
  assert.match(V.TTS_FALLBACK_INSTRUCTIONS, /do not add words/i);
  assert.ok(!/Address User|approval/i.test(V.TTS_FALLBACK_INSTRUCTIONS));

  console.log('voice.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
