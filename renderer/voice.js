// Jarvis voice input: record -> transcribe (OpenAI) -> chat.
// Web Speech recognition does NOT work in Electron (it needs Google
// Chrome's cloud backend), so Talk records with MediaRecorder and
// transcribes via the OpenAI audio API with Leo's existing key.
// Works in renderer and Node (tests, mocked fetch/FormData).
(function (global) {
  'use strict';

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
  async function transcribeAudio(opts) {
    if (!opts || !opts.blob || !opts.blob.size) throw new Error('I did not catch any audio, Leo. Tap Talk and speak a bit longer.');
    if (!opts.apiKey) throw new Error('Voice needs your ChatGPT (OpenAI) key for transcription, Leo. Add it in Settings — typing works without it.');
    const fetchImpl = opts.fetchImpl || global.fetch;
    const FormDataImpl = opts.FormDataImpl || global.FormData;
    const models = (opts.models && opts.models.length) ? opts.models : TRANSCRIBE_MODELS;
    let lastErr;
    for (let i = 0; i < models.length; i++) {
      const form = new FormDataImpl();
      form.append('file', opts.blob, 'jarvis-voice.' + extensionForMime(opts.blob.type));
      form.append('model', models[i]);
      // No language pin: Leo switches English/Portuguese; auto-detect.
      const res = await fetchImpl('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { 'authorization': 'Bearer ' + opts.apiKey },
        body: form
      });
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

  const api = { TRANSCRIBE_MODELS, extensionForMime, pickMimeType, transcribeAudio, micDeniedMessage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisVoice = api;
})(typeof window !== 'undefined' ? window : globalThis);
