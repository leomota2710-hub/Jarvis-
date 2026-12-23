'use strict';
const assert = require('assert');
const V = require('../renderer/voice.js');

class FakeFormData {
  constructor() { this.fields = {}; }
  append(k, v, filename) { this.fields[k] = filename ? { v, filename } : v; }
}
const blob = (type) => ({ size: 1234, type });

(async () => {
  // current model first, deprecated only as fallbacks
  assert.strictEqual(V.TRANSCRIBE_MODELS[0], 'gpt-transcribe');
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
  const r2 = await V.transcribeAudio({ blob: blob('audio/mp4'), apiKey: 'k', fetchImpl: gone, FormDataImpl: FakeFormData });
  assert.deepStrictEqual(models, ['gpt-transcribe', 'gpt-4o-mini-transcribe']);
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
  let ttsSeen;
  const ttsOk = async (url, opts) => {
    ttsSeen = { url, auth: opts.headers.authorization, body: JSON.parse(opts.body) };
    return { ok: true, status: 200, headers: { get: () => 'audio/mpeg' },
             arrayBuffer: async () => new Uint8Array([1,2,3]).buffer };
  };
  const sp = await V.synthesizeSpeech({ text: 'Hello User', apiKey: 'sk-test', fetchImpl: ttsOk });
  assert.strictEqual(ttsSeen.url, 'https://api.openai.com/v1/audio/speech');
  assert.strictEqual(ttsSeen.body.model, 'gpt-4o-mini-tts');
  assert.strictEqual(ttsSeen.body.voice, 'cedar');
  assert.ok(/British/.test(ttsSeen.body.instructions));
  assert.strictEqual(sp.audio.byteLength, 3);
  // model gone -> tts-1 fallback (no instructions field); 429 no retry
  const ttsModels = [];
  const ttsGone = async (url, opts) => {
    const b = JSON.parse(opts.body); ttsModels.push(b);
    if (ttsModels.length === 1)
      return { ok: false, status: 404, json: async () => ({ error: { code: 'model_not_found', message: 'deprecated' } }) };
    return { ok: true, status: 200, headers: { get: () => 'audio/mpeg' },
             arrayBuffer: async () => new Uint8Array([9]).buffer };
  };
  await V.synthesizeSpeech({ text: 'Hi', apiKey: 'k', fetchImpl: ttsGone });
  assert.deepStrictEqual(ttsModels.map(b => b.model), ['gpt-4o-mini-tts', 'tts-1']);
  assert.strictEqual(ttsModels[1].instructions, undefined);
  assert.strictEqual(ttsModels[1].voice, 'onyx');
  const oldSettings={realtimeVoiceName:'echo',vaultPath:'/unchanged'};
  V.migrateVoiceSettings(oldSettings);
  assert.equal(oldSettings.realtimeVoiceName,'cedar');
  assert.equal(oldSettings.vaultPath,'/unchanged');
  oldSettings.realtimeVoiceName='echo'; V.migrateVoiceSettings(oldSettings);
  assert.equal(oldSettings.realtimeVoiceName,'echo');
  assert.equal(V.normalizeVoiceProfile('unknown'),'cedar');
  assert.equal(V.voiceForModel('gpt-4o-mini-tts','echo'),'echo');
  await V.synthesizeSpeech({text:'Hello again',apiKey:'k',voice:'echo',fetchImpl:ttsOk});
  assert.equal(ttsSeen.body.voice,'echo');
  let ttsCalls = 0;
  await assert.rejects(V.synthesizeSpeech({ text: 'Hi', apiKey: 'k',
    fetchImpl: async () => { ttsCalls++; return { ok: false, status: 429, json: async () => ({ error: { message: 'x' } }) }; } }), /429/);
  assert.strictEqual(ttsCalls, 1);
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
    text: 'word '.repeat(1000), apiKey: 'k', fetchImpl: ttsOk }), /too long/);
  assert.strictEqual(typeof V.ttsInstructions, 'function');
  assert.ok(/British/.test(V.ttsInstructions()));


  // --- TTS personality wiring: sliders steer delivery, faithfully ---
  assert.match(V.ttsInstructions({ personality: { sarcasm: 0, humour: 0 } }),
    /No sarcastic or humorous inflection/);
  assert.match(V.ttsInstructions({ personality: { sarcasm: 10 } }), /Sarcasm 10\/10/);
  assert.match(V.ttsInstructions(), /refined British accent/i);
  assert.match(V.ttsInstructions(), /controlled pacing/i);
  let ttsPersonality;
  await V.synthesizeSpeech({ text: 'Very good, Sir.', apiKey: 'k',
    personality: { sarcasm: 0, humour: 0, confidence: 3 },
    fetchImpl: async (url, opts) => { ttsPersonality = JSON.parse(opts.body);
      return { ok: true, status: 200, headers: { get: () => 'audio/mpeg' },
               arrayBuffer: async () => new Uint8Array([1]).buffer }; } });
  assert.match(ttsPersonality.instructions, /Sarcasm 0\/10/);
  assert.match(ttsPersonality.instructions, /Confidence 3\/10/);
  assert.match(ttsPersonality.instructions, /Do not add, omit or reword/);
  // Explicit instructions still win over personality-derived ones
  let ttsExplicit;
  await V.synthesizeSpeech({ text: 'Hi', apiKey: 'k', instructions: 'Whisper it.',
    personality: { sarcasm: 10 },
    fetchImpl: async (url, opts) => { ttsExplicit = JSON.parse(opts.body);
      return { ok: true, status: 200, headers: { get: () => 'audio/mpeg' },
               arrayBuffer: async () => new Uint8Array([1]).buffer }; } });
  assert.strictEqual(ttsExplicit.instructions, 'Whisper it.');

  // TTS fallback is delivery-only, never the generative voice prompt
  assert.match(V.TTS_FALLBACK_INSTRUCTIONS, /do not add words/i);
  assert.ok(!/Address User|approval/i.test(V.TTS_FALLBACK_INSTRUCTIONS));

  console.log('voice.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
