'use strict';
const assert = require('assert');
const LV = require('../renderer/localvoice.js');
const V = require('../renderer/voice.js');
const R = require('../renderer/rituals.js');

const audioRes = (bytes) => ({ ok: true, status: 200,
  headers: { get: () => 'audio/mpeg' },
  arrayBuffer: async () => new Uint8Array(bytes).buffer });

(async () => {
  // --- defaults: OFF, VoiceStudio-shaped default URL ---
  assert.deepStrictEqual(LV.DEFAULT_LOCAL_VOICE,
    { enabled: false, baseUrl: 'http://127.0.0.1:3900/v1', voice: '' });
  assert.deepStrictEqual(LV.normalizeLocalVoice(undefined), LV.DEFAULT_LOCAL_VOICE);
  assert.deepStrictEqual(LV.normalizeLocalVoice('junk'), LV.DEFAULT_LOCAL_VOICE);
  assert.strictEqual(LV.normalizeLocalVoice({ enabled: 'yes' }).enabled, false);
  assert.strictEqual(LV.normalizeLocalVoice({ enabled: 1 }).enabled, false);
  assert.strictEqual(LV.normalizeLocalVoice({ enabled: true }).enabled, true);
  // invalid URL disables but is preserved for fixing in Settings
  const bad = LV.normalizeLocalVoice({ enabled: true, baseUrl: 'https://example.com/v1', voice: '  Jarvis  ' });
  assert.strictEqual(bad.enabled, false);
  assert.strictEqual(bad.baseUrl, 'https://example.com/v1');
  assert.strictEqual(bad.voice, 'Jarvis');

  // --- URL validation: localhost/private only ---
  const okUrls = [
    'http://127.0.0.1:3900/v1', 'http://localhost:3900/v1',
    'http://sub.localhost:3900/v1', 'http://127.5.0.9:3900/v1',
    'http://10.0.0.5:3900/v1', 'http://172.16.0.5:3900/v1',
    'http://172.31.255.5:3900/v1', 'http://192.168.1.20:3900/v1',
    'http://169.254.1.5:3900/v1', 'http://[::1]:3900/v1',
    'http://[fd00::5]:3900/v1', 'http://[fe80::5]:3900/v1',
    'https://192.168.1.20:3900/v1', 'http://192.168.1.20:3900',
    'http://192.168.1.20:3900/custom/prefix/'
  ];
  for (const u of okUrls) assert.strictEqual(LV.validateLocalVoiceUrl(u).ok, true, u);
  const badUrls = [
    '', 'not a url', 'ftp://127.0.0.1:3900/v1',
    'https://example.com/v1', 'http://8.8.8.8:3900/v1',
    'http://172.32.0.5:3900/v1', 'http://172.15.0.5:3900/v1',
    'http://192.169.1.5:3900/v1', 'http://11.0.0.5:3900/v1',
    'http://0.0.0.0:3900/v1', 'http://[::]:3900/v1',
    'http://[2606:4700::5]:3900/v1', 'http://[::ffff:8.8.8.8]:3900/v1',
    'http://my-pc.local:3900/v1', 'http://jarvis-pc:3900/v1',
    'http://user:pass@127.0.0.1:3900/v1',
    'http://127.0.0.1:3900/v1?x=1', 'http://127.0.0.1:3900/v1#frag',
    'http://127.0.0.1.evil.com:3900/v1'
  ];
  for (const u of badUrls) assert.strictEqual(LV.validateLocalVoiceUrl(u).ok, false, u);
  // URL-parser-normalised loopback tricks stay loopback, still fine;
  // public tricks are judged on the normalised host.
  assert.strictEqual(LV.validateLocalVoiceUrl('http://0x7f.0.0.1:3900/v1').ok, true);
  assert.strictEqual(LV.validateLocalVoiceUrl('http://2130706433:3900/v1').ok, true);
  assert.strictEqual(LV.validateLocalVoiceUrl('http://134744072:3900/v1').ok, false); // 8.8.8.8
  // normalisation: trailing slash + pasted full endpoint trimmed
  assert.strictEqual(LV.validateLocalVoiceUrl('http://127.0.0.1:3900/v1/').baseUrl,
    'http://127.0.0.1:3900/v1');
  assert.strictEqual(LV.validateLocalVoiceUrl('http://127.0.0.1:3900/v1/audio/speech').baseUrl,
    'http://127.0.0.1:3900/v1');

  // --- local synthesis: OpenAI-compatible body, NO auth header ---
  let seen;
  const localOk = async (url, opts) => {
    seen = { url, headers: opts.headers, body: JSON.parse(opts.body) };
    return audioRes([1, 2, 3]);
  };
  const sp = await LV.synthesizeLocalSpeech({ text: 'Hello Sir', voice: 'Jarvis',
    baseUrl: 'http://192.168.1.20:3900/v1', fetchImpl: localOk });
  assert.strictEqual(seen.url, 'http://192.168.1.20:3900/v1/audio/speech');
  assert.strictEqual(seen.body.input, 'Hello Sir');
  assert.strictEqual(seen.body.voice, 'Jarvis');
  assert.strictEqual(seen.body.model, 'tts-1');
  assert.strictEqual(seen.headers.authorization, undefined);
  assert.strictEqual(sp.provider, 'local');
  assert.strictEqual(sp.audio.byteLength, 3);
  // blank voice omitted (server default), never invented
  await LV.synthesizeLocalSpeech({ text: 'Hi', voice: '  ',
    baseUrl: 'http://127.0.0.1:3900/v1', fetchImpl: localOk });
  assert.strictEqual(seen.body.voice, undefined);
  // public URL refused before any fetch
  let fetched = 0;
  await assert.rejects(LV.synthesizeLocalSpeech({ text: 'Hi',
    baseUrl: 'https://example.com/v1',
    fetchImpl: async () => { fetched++; return audioRes([1]); } }), /not private/);
  assert.strictEqual(fetched, 0);
  // HTTP error + network error are named, not swallowed
  await assert.rejects(LV.synthesizeLocalSpeech({ text: 'Hi',
    baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async () => ({ ok: false, status: 500,
      json: async () => ({ error: { message: 'engine loading' } }) }) }),
    /local voice error 500: engine loading/);
  await assert.rejects(LV.synthesizeLocalSpeech({ text: 'Hi',
    baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async () => { throw new Error('ECONNREFUSED'); } }),
    /local voice unreachable.*ECONNREFUSED/);
  await assert.rejects(LV.synthesizeLocalSpeech({ text: 'Hi',
    baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async () => audioRes([]) }), /empty audio/);

  // --- probe: any HTTP answer = reachable; network fail = not ---
  let probeUrl;
  const probe = await LV.probeLocalVoice({ baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async (url) => { probeUrl = url; return { ok: true, status: 200 }; } });
  assert.strictEqual(probeUrl, 'http://127.0.0.1:3900/v1/models');
  assert.deepStrictEqual([probe.reachable, probe.status], [true, 200]);
  const probe404 = await LV.probeLocalVoice({ baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async () => ({ ok: false, status: 404 }) });
  assert.deepStrictEqual([probe404.reachable, probe404.status], [true, 404]);
  const probeDown = await LV.probeLocalVoice({ baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async () => { throw new Error('ECONNREFUSED'); } });
  assert.strictEqual(probeDown.reachable, false);
  const probeBad = await LV.probeLocalVoice({ baseUrl: 'https://example.com/v1',
    fetchImpl: async () => { throw new Error('must not fetch'); } });
  assert.deepStrictEqual([probeBad.reachable, probeBad.invalidUrl], [false, true]);

  // --- system-check row: off = info, enabled+down = warn ---
  assert.strictEqual(LV.localVoiceSystemCheck({ settings: {} }).status, 'info');
  assert.strictEqual(LV.localVoiceSystemCheck(
    { settings: { enabled: true, baseUrl: 'https://example.com/v1' } }).status, 'warn');
  assert.strictEqual(LV.localVoiceSystemCheck(
    { settings: { enabled: true }, probe: { reachable: true, status: 200 } }).status, 'pass');
  const down = LV.localVoiceSystemCheck(
    { settings: { enabled: true }, probe: { reachable: false, detail: 'ECONNREFUSED' } });
  assert.strictEqual(down.status, 'warn');
  assert.ok(/falling back/.test(down.detail));
  assert.ok(/desligada/.test(LV.localVoiceSystemCheck({ settings: {}, lang: 'pt' }).detail));
  // showcase redaction: private IP never in the detail
  const redacted = LV.localVoiceSystemCheck({ settings: { enabled: true,
    baseUrl: 'http://192.168.1.20:3900/v1' }, probe: { reachable: true, status: 200 },
    redactBaseUrl: true });
  assert.ok(!redacted.detail.includes('192.168') && /local server/.test(redacted.detail));
  // info rows never break all-clear nor inflate the total
  const agg = R.aggregateSystemCheck([
    { label: 'Mic', status: 'pass' },
    LV.localVoiceSystemCheck({ settings: {} })
  ], { lang: 'en' });
  assert.strictEqual(agg.allClear, true);
  assert.deepStrictEqual([agg.passed, agg.total], [1, 1]);
  assert.ok(/All clear/.test(agg.summary));

  // --- fallback orchestration (voice.js), mocked fetch only ---
  const openAiOk = async (url, opts) => {
    assert.strictEqual(url, 'https://api.openai.com/v1/audio/speech');
    assert.strictEqual(opts.headers.authorization, 'Bearer sk-test');
    return audioRes([9]);
  };
  // disabled: straight to OpenAI, no local attempt, no note
  let localCalls = 0;
  const off = await V.synthesizeSpeechWithLocalFallback({ text: 'Hi', apiKey: 'sk-test',
    localVoice: { enabled: false }, fetchImpl: openAiOk,
    localSynthesize: async () => { localCalls++; return audioRes([1]); } });
  assert.deepStrictEqual([off.provider, off.fallbackNote, localCalls], ['openai', null, 0]);
  // enabled + local works: local audio, OpenAI never called, no key needed
  const on = await V.synthesizeSpeechWithLocalFallback({ text: 'Hi', apiKey: '',
    localVoice: { enabled: true, baseUrl: 'http://127.0.0.1:3900/v1', voice: 'Jarvis' },
    fetchImpl: async () => { throw new Error('OpenAI must not be called'); },
    localSynthesize: async ({ text, baseUrl, voice }) => {
      assert.deepStrictEqual([text, baseUrl, voice],
        ['Hi', 'http://127.0.0.1:3900/v1', 'Jarvis']);
      return { audio: new Uint8Array([7]).buffer, contentType: 'audio/mpeg' };
    } });
  assert.deepStrictEqual([on.provider, on.fallbackNote], ['local', null]);
  // enabled + local fails + key: OpenAI audio + honest note
  const fell = await V.synthesizeSpeechWithLocalFallback({ text: 'Hi', apiKey: 'sk-test',
    localVoice: { enabled: true, baseUrl: 'http://127.0.0.1:3900/v1' },
    fetchImpl: openAiOk,
    localSynthesize: async () => { throw new Error('local voice unreachable (ECONNREFUSED)'); } });
  assert.strictEqual(fell.provider, 'openai');
  assert.ok(/Local voice failed.*ECONNREFUSED.*OpenAI voice instead/.test(fell.fallbackNote));
  // enabled + local fails + no key: throws with note (system voice next in app)
  await assert.rejects(V.synthesizeSpeechWithLocalFallback({ text: 'Hi', apiKey: '',
    localVoice: { enabled: true, baseUrl: 'http://127.0.0.1:3900/v1' },
    fetchImpl: openAiOk,
    localSynthesize: async () => { throw new Error('down'); } }),
    (err) => /system voice instead/.test(err.fallbackNote) && /No ChatGPT/.test(err.message));
  // local fails, then OpenAI 429: error keeps status + fallback note
  await assert.rejects(V.synthesizeSpeechWithLocalFallback({ text: 'Hi', apiKey: 'sk-test',
    localVoice: { enabled: true, baseUrl: 'http://127.0.0.1:3900/v1' },
    fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'x' } }) }),
    localSynthesize: async () => { throw new Error('down'); } }),
    (err) => err.status === 429 && /Local voice failed/.test(err.fallbackNote));
  // direct-fetch path (no IPC callback) also works and sends no key
  const direct = await V.synthesizeSpeechWithLocalFallback({ text: 'Hi', apiKey: 'sk-test',
    localVoice: { enabled: true, baseUrl: 'http://127.0.0.1:3900/v1' },
    fetchImpl: async (url, opts) => {
      assert.strictEqual(url, 'http://127.0.0.1:3900/v1/audio/speech');
      assert.strictEqual(opts.headers.authorization, undefined);
      return audioRes([5]);
    } });
  assert.strictEqual(direct.provider, 'local');
  // corrupt enabled+public settings never attempt local at all
  const corrupt = await V.synthesizeSpeechWithLocalFallback({ text: 'Hi', apiKey: 'sk-test',
    localVoice: { enabled: true, baseUrl: 'https://example.com/v1' },
    fetchImpl: openAiOk,
    localSynthesize: async () => { throw new Error('must not be called'); } });
  assert.deepStrictEqual([corrupt.provider, corrupt.fallbackNote], ['openai', null]);

  // --- Senior Dev hardening: redirects, bounded body, corrupt URL ---
  assert.strictEqual(LV.normalizeLocalVoice({ enabled: true, baseUrl: '' }).enabled, false);
  assert.strictEqual(LV.normalizeLocalVoice({ enabled: true, baseUrl: 123 }).enabled, false);
  let redirectOpt;
  await LV.synthesizeLocalSpeech({ text: 'Hi', baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async (url, opts) => { redirectOpt = opts.redirect; return audioRes([1]); } });
  assert.strictEqual(redirectOpt, 'error', 'TTS must never follow redirects');
  await LV.probeLocalVoice({ baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async (url, opts) => { redirectOpt = opts.redirect; return { ok: true, status: 200 }; } });
  assert.strictEqual(redirectOpt, 'error', 'probe must never follow redirects');
  // declared-oversize audio rejected before download
  await assert.rejects(LV.synthesizeLocalSpeech({ text: 'Hi',
    baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async () => ({ ok: true, status: 200,
      headers: { get: (n) => n === 'content-length' ? String(21 * 1024 * 1024) : 'audio/mpeg' },
      arrayBuffer: async () => { throw new Error('must not download'); } }) }),
    /implausibly large audio/);
  // streamed audio capped mid-flight, reader cancelled
  let cancelled = false;
  await assert.rejects(LV.synthesizeLocalSpeech({ text: 'Hi',
    baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async () => ({ ok: true, status: 200,
      headers: { get: () => 'audio/mpeg' },
      body: { getReader: () => ({
        read: async () => ({ done: false, value: new Uint8Array(11 * 1024 * 1024) }),
        cancel: async () => { cancelled = true; } }) } }) }),
    /implausibly large audio/);
  assert.strictEqual(cancelled, true);
  // body stall hits the same timeout as headers (timer covers body)
  await assert.rejects(LV.synthesizeLocalSpeech({ text: 'Hi', timeoutMs: 20,
    baseUrl: 'http://127.0.0.1:3900/v1',
    fetchImpl: async (url, opts) => ({ ok: true, status: 200,
      headers: { get: () => 'audio/mpeg' },
      body: { getReader: () => ({ read: () => new Promise((_, rej) =>
        opts.signal.addEventListener('abort', () => {
          const e = new Error('aborted'); e.name = 'AbortError'; rej(e); })),
        cancel: async () => {} }) } }) }),
    /local voice timed out/);
  // HTTP 5xx probe = warn, not pass; voice name redacted in showcase
  assert.strictEqual(LV.localVoiceSystemCheck({ settings: { enabled: true },
    probe: { reachable: true, status: 503 } }).status, 'warn');
  const redactedVoice = LV.localVoiceSystemCheck({ settings: { enabled: true,
    baseUrl: 'http://192.168.1.20:3900/v1', voice: 'MyClone' },
    probe: { reachable: true, status: 200 }, redactBaseUrl: true });
  assert.ok(!redactedVoice.detail.includes('MyClone'));

  console.log('localvoice.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
