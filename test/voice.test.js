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
  console.log('voice.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
