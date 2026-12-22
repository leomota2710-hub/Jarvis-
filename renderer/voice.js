// Jarvis voice input: record -> transcribe (OpenAI) -> chat.
// Web Speech recognition does NOT work in Electron (it needs Google
// Chrome's cloud backend), so Talk records with MediaRecorder and
// transcribes via the OpenAI audio API with Leo's existing key.
// Works in renderer and Node (tests, mocked fetch/FormData).
(function (global) {
  'use strict';

  // window.fetch throws "Illegal invocation" when extracted and
  // called with the wrong receiver (Leo live on v0.9 realtime:
  // this._fetch = global.fetch, then this._fetch() ran with the
  // client as `this`, not Window). Bind fetch — injected or
  // global — to the global object before it is ever called.
  function bindFetch(fetchImpl) {
    return typeof fetchImpl === 'function' ? fetchImpl.bind(global) : fetchImpl;
  }

  // Dec 2026: whisper-1 / gpt-4o-(mini-)transcribe deprecated, shutdown
  // 26 Feb 2027; OpenAI's replacement for recorded audio is gpt-transcribe.
  // Cheap/current first, fall back on model-gone errors only.
  const TRANSCRIBE_MODELS = ['gpt-transcribe', 'gpt-4o-mini-transcribe', 'whisper-1'];

  // MediaRecorder mime -> upload filename extension the API accepts.
  function extensionForMime(mime) {
    const m = String(mime || '').toLowerCase();
    if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'm4a';
    if (m.includes('ogg')) return 'ogg';
    if (m.includes('wav')) return 'wav';
    if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
    return 'webm'; // Chromium default: audio/webm;codecs=opus
  }
  function pickMimeType(isSupported) {
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    if (typeof isSupported !== 'function') return '';
    return candidates.find(c => { try { return isSupported(c); } catch { return false; } }) || '';
  }

  function isModelGone(err) {
    return !!err && (err.status === 404 || err.code === 'model_not_found' ||
      /deprecated|model_not_found|does not exist|not found.*model|model.*not found/i.test(String(err.message || '')));
  }

  // opts: {blob, apiKey, fetchImpl, FormDataImpl, models}
  // Returns {text, modelUsed}. Throws friendly Errors (401/429 named).
  // Bounded fetch: a hung request must not wedge the voice loop forever.
  async function fetchWithTimeout(fetchImpl, url, opts, timeoutMs) {
    if (typeof AbortController === 'undefined') return fetchImpl(url, opts);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 60000);
    if (timer.unref) timer.unref();
    try { return await fetchImpl(url, Object.assign({}, opts, { signal: ctrl.signal })); }
    catch (err) {
      if (err && err.name === 'AbortError')
        throw new Error('OpenAI voice request timed out, Leo. Check your connection and tap Talk again.');
      throw err;
    } finally { clearTimeout(timer); }
  }

  async function transcribeAudio(opts) {
    if (!opts || !opts.blob || !opts.blob.size) throw new Error('I did not catch any audio, Leo. Tap Talk and speak a bit longer.');
    if (opts.blob.size > 25 * 1024 * 1024) throw new Error('That recording is too long to transcribe, Leo. Keep each turn under a minute or so.');
    if (!opts.apiKey) throw new Error('Voice needs your ChatGPT (OpenAI) key for transcription, Leo. Add it in Settings — typing works without it.');
    const fetchImpl = bindFetch(opts.fetchImpl || global.fetch);
    const FormDataImpl = opts.FormDataImpl || global.FormData;
    const models = (opts.models && opts.models.length) ? opts.models : TRANSCRIBE_MODELS;
    let lastErr;
    for (let i = 0; i < models.length; i++) {
      const form = new FormDataImpl();
      form.append('file', opts.blob, 'jarvis-voice.' + extensionForMime(opts.blob.type));
      form.append('model', models[i]);
      // No language pin: Leo switches English/Portuguese; auto-detect.
      const res = await fetchWithTimeout(fetchImpl, 'https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { 'authorization': 'Bearer ' + opts.apiKey },
        body: form
      }, opts.timeoutMs);
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const text = String((data && data.text) || '').trim();
        if (!text) throw new Error('I heard sound but no words, Leo. Try again a bit closer to the mic.');
        return { text, modelUsed: models[i] };
      }
      const msg = (data.error && data.error.message) || 'check key/model';
      const e = new Error(
        res.status === 401 ? 'OpenAI rejected that key (401) for transcription. Check the ChatGPT key in Settings.' :
        res.status === 429 ? 'OpenAI says no credits / rate limit (429). Add credits at platform.openai.com, then tap Talk again.' :
        'Transcription error ' + res.status + ': ' + msg);
      e.status = res.status; e.code = data.error && data.error.code;
      lastErr = e;
      if (!isModelGone(e) || i === models.length - 1) throw e;
    }
    throw lastErr;
  }

  // Exact recovery steps when macOS has the mic blocked. `appName` is
  // "Electron" when running via npm start, "Jarvis" when packaged.
  function micDeniedMessage(status, appName) {
    const name = appName || 'Electron';
    if (status === 'restricted')
      return 'Microphone is restricted on this Mac (parental controls / device management), Leo, so Jarvis cannot listen. Typing still works.';
    return 'Microphone is blocked for Jarvis, Leo. One-time fix:\n' +
      '1. Open System Settings (Apple menu, top-left).\n' +
      '2. Go to Privacy & Security, then Microphone.\n' +
      '3. Turn ON the switch next to "' + name + '".\n' +
      '4. Quit Jarvis completely (Cmd+Q), start it again, tap Talk.\n' +
      'I opened that Settings page for you. Typing works meanwhile.';
  }

  // Speech out. Dec 2026: OpenAI Speech API models (gpt-4o-mini-tts,
  // tts-1) are deprecated, shutdown 6 Jan 2027, replacement is Realtime.
  // They still answer today; app falls back to speechSynthesis after.
  const TTS_MODELS = ['gpt-4o-mini-tts', 'tts-1'];
  const TTS_VOICE = 'onyx'; // deeper masculine preset for classic TTS
  const TTS_FALLBACK_INSTRUCTIONS = 'Speak as a calm, refined British butler. Deep resonant masculine baritone, deliberate measured pace, dry wit, straight-faced, never theatrical. Read the text faithfully; do not add words.';
  // Centralised personality (renderer/personality.js), resolved like
  // brain.js: window.JarvisPersonality in the renderer (loaded before
  // voice.js), require() in Node tests. Evaluated per call, not only
  // at load: load order must never freeze a stale/generic personality
  // into TTS, and Leo's slider changes apply to the next reply.
  function personalityModule() {
    if (global.JarvisPersonality) return global.JarvisPersonality;
    if (typeof module !== 'undefined' && typeof require === 'function') {
      try { return require('./personality.js'); } catch { return null; }
    }
    return null;
  }
  // options: {traits|personality, formalPersona, replyLanguage,
  // serious} or app settings.
  // Delivery-only instructions: traits steer voice/intonation, the
  // written reply is read faithfully (no added Sir/jokes/words).
  function ttsInstructions(options) {
    const personality = personalityModule();
    if (personality && typeof personality.buildTtsInstructions === 'function')
      return personality.buildTtsInstructions(options);
    // Never fall back to VOICE_INSTRUCTIONS here: that is the
    // generative realtime prompt (address Sir, be witty...) and as
    // TTS instructions it could add words to the written reply.
    return TTS_FALLBACK_INSTRUCTIONS;
  }
  const TTS_INSTRUCTIONS = ttsInstructions();

  // Make brain text speakable: drop markdown, links, code, emoji noise.
  function cleanForSpeech(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[*_#>`~]/g, '')
      .replace(/^\s*[-+]\s+/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function chunkForSpeech(text, max) {
    const limit = Math.max(50, max || 900), clean = cleanForSpeech(text), chunks = [];
    let rest = clean;
    while (rest.length > limit) {
      let cut = rest.lastIndexOf('. ', limit);
      if (cut < limit * 0.4) cut = rest.lastIndexOf(' ', limit);
      if (cut <= 0) cut = limit;
      chunks.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) chunks.push(rest);
    return chunks;
  }

  // opts: {text, apiKey, fetchImpl, voice, models, instructions,
  //        personality|traits, formalPersona, replyLanguage,
  //        serious} — personality traits steer TTS delivery via
  //        personality.js unless explicit instructions are given.
  //        Without an explicit serious flag, the spoken text itself
  //        is checked by the sensitive-turn detector.
  // Returns {audio: ArrayBuffer, contentType, modelUsed}.
  async function synthesizeSpeech(opts) {
    const text = cleanForSpeech(opts && opts.text);
    if (!text) throw new Error('Nothing to say out loud, Leo.');
    if (!opts.apiKey) throw new Error('Voice replies need your ChatGPT (OpenAI) key, Leo. Add it in Settings.');
    if (text.length > 4000) throw new Error('That reply is too long to speak in one go, Leo.');
    const fetchImpl = bindFetch(opts.fetchImpl || global.fetch);
    const models = (opts.models && opts.models.length) ? opts.models : TTS_MODELS;
    let lastErr;
    for (let i = 0; i < models.length; i++) {
      const body = { model: models[i], voice: opts.voice || TTS_VOICE, input: text, response_format: 'mp3' };
      if (models[i].includes('gpt-')) body.instructions = opts.instructions || ttsInstructions({
        traits: opts.traits != null ? opts.traits : opts.personality,
        formalPersona: opts.formalPersona,
        replyLanguage: opts.replyLanguage,
        serious: opts.serious !== undefined ? opts.serious === true
          : !!((personalityModule() || {}).detectSensitiveTurn || (() => false))(text)
      });
      const res = await fetchWithTimeout(fetchImpl, 'https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { 'authorization': 'Bearer ' + opts.apiKey, 'content-type': 'application/json' },
        body: JSON.stringify(body)
      }, opts.timeoutMs || 30000);
      if (res.ok) {
        const audio = await res.arrayBuffer();
        if (!audio || !audio.byteLength) throw new Error('OpenAI sent back empty audio, Leo.');
        const ct = (res.headers && res.headers.get) ? res.headers.get('content-type') : null;
        return { audio, contentType: ct || 'audio/mpeg', modelUsed: models[i] };
      }
      const data = await res.json().catch(() => ({}));
      const msg = (data.error && data.error.message) || 'check key/model';
      const e = new Error(
        res.status === 401 ? 'OpenAI rejected that key (401) for voice replies. Check the ChatGPT key in Settings.' :
        res.status === 429 ? 'OpenAI says no credits / rate limit (429), so I cannot speak. Add credits at platform.openai.com.' :
        'Voice reply error ' + res.status + ': ' + msg);
      e.status = res.status; e.code = data.error && data.error.code;
      lastErr = e;
      if (!isModelGone(e) || i === models.length - 1) throw e;
    }
    throw lastErr;
  }

  // Optional local voice provider (renderer/localvoice.js, e.g.
  // VoiceStudio): classic TTS tries it FIRST when enabled, then
  // falls back to OpenAI TTS with an honest note — never a silent
  // fake. Resolved per call like personality (load order / slider
  // changes); require() in Node tests, window global in renderer.
  function localVoiceModule() {
    if (global.JarvisLocalVoice) return global.JarvisLocalVoice;
    if (typeof module !== 'undefined' && typeof require === 'function') {
      try { return require('./localvoice.js'); } catch { return null; }
    }
    return null;
  }

  // opts: synthesizeSpeech opts + {localVoice:{enabled,baseUrl,voice},
  // localSynthesize?: async({text,baseUrl,voice}) => {audio,...}}
  // localSynthesize lets app.js route via Electron main (CSP/CORS
  // safe, URL re-validated there); without it, direct fetch is used.
  // Returns synthesizeSpeech result + {provider:'local'|'openai',
  // fallbackNote:null|string}. Throws only when every enabled path
  // failed; the error carries fallbackNote when local failed first.
  async function synthesizeSpeechWithLocalFallback(opts) {
    const o = opts || {};
    const mod = localVoiceModule();
    const local = mod ? mod.normalizeLocalVoice(o.localVoice)
      : { enabled: false, baseUrl: '', voice: '' };
    let fallbackNote = null;
    if (local.enabled) {
      try {
        const r = typeof o.localSynthesize === 'function'
          ? await o.localSynthesize({ text: cleanForSpeech(o.text), baseUrl: local.baseUrl, voice: local.voice })
          : await mod.synthesizeLocalSpeech({ text: cleanForSpeech(o.text),
              baseUrl: local.baseUrl, voice: local.voice,
              fetchImpl: o.localFetchImpl || o.fetchImpl, timeoutMs: o.localTimeoutMs });
        if (!r || !r.audio || !r.audio.byteLength) throw new Error('local voice sent back empty audio');
        return Object.assign({}, r, { provider: 'local', fallbackNote: null });
      } catch (err) {
        fallbackNote = 'Local voice failed (' + String((err && err.message) || err) + '), so I used ' +
          (o.apiKey ? 'the OpenAI voice instead.' : 'the system voice instead.');
        if (!o.apiKey) {
          const e = new Error(fallbackNote + ' No ChatGPT (OpenAI) key is saved for voice replies.');
          e.code = 'local-voice-fallback'; e.fallbackNote = fallbackNote; throw e;
        }
      }
    }
    try {
      const r = await synthesizeSpeech(o);
      return Object.assign({}, r, { provider: 'openai', fallbackNote });
    } catch (err) {
      if (fallbackNote && err && !err.fallbackNote) err.fallbackNote = fallbackNote;
      throw err;
    }
  }

  // Hands-free conversation state machine (pure, tested).
  // tap: idle -> listen; listening -> stop-and-send (stay in loop);
  // thinking/speaking -> stop everything. replyDone -> listen again.
  function createVoiceLoop(hooks) {
    let active = false, phase = 'idle';
    const h = hooks || {};
    return {
      get active() { return active; },
      get phase() { return phase; },
      tap() {
        if (!active) { active = true; phase = 'listening'; if (h.listen) h.listen(); return 'listen'; }
        if (phase === 'listening') { phase = 'thinking'; if (h.stopAndSend) h.stopAndSend(); return 'send'; }
        active = false; phase = 'idle'; if (h.stopAll) h.stopAll(); return 'stop';
      },
      setPhase(p) { phase = p; },
      replyDone() {
        if (!active) { phase = 'idle'; return 'idle'; }
        phase = 'listening'; if (h.listen) h.listen(); return 'listen';
      },
      fail() { active = false; phase = 'idle'; return 'idle'; }
    };
  }

  const api = { TRANSCRIBE_MODELS, TTS_MODELS, TTS_VOICE, TTS_INSTRUCTIONS, TTS_FALLBACK_INSTRUCTIONS, ttsInstructions, extensionForMime, pickMimeType,
    transcribeAudio, synthesizeSpeech, synthesizeSpeechWithLocalFallback, cleanForSpeech, chunkForSpeech,
    createVoiceLoop, micDeniedMessage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisVoice = api;
})(typeof window !== 'undefined' ? window : globalThis);
