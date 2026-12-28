(function (global) {
  'use strict';
  // Optional like the other helpers: the placeholder survives a load failure.
  const you = () => (global.JarvisUser || (typeof require === 'function' ? require('./username.js') : null))?.you() ?? '';

  function bindFetch(fetchImpl) {
    return typeof fetchImpl === 'function' ? fetchImpl.bind(global) : fetchImpl;
  }

  // whisper-1 and the gpt-4o transcribers shut down on 26 Feb 2027. The only
  // model OpenAI keeps for recorded audio is gpt-transcribe (gpt-live-transcribe
  // is live only), so there is no second model. A later one goes after it here.
  const TRANSCRIBE_MODELS = ['gpt-transcribe'];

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
        throw new Error('OpenAI voice request timed out' + you() + '. Check your connection and tap Talk again.');
      throw err;
    } finally { clearTimeout(timer); }
  }

  // USD per minute, OpenAI list price checked 2026-12-26. An unknown model counts
  // as 0.006, so an estimate is never too low.
  const TRANSCRIBE_PRICES = { 'gpt-transcribe': 0.0045 };
  function transcribeCost(model, seconds) {
    const s = Number(seconds);
    return (TRANSCRIBE_PRICES[model] || 0.006) * (Number.isFinite(s) && s > 0 ? s : 60) / 60;
  }

  async function transcribeAudio(opts) {
    if (!opts || !opts.blob || !opts.blob.size) throw new Error('I did not catch any audio' + you() + '. Tap Talk and speak a bit longer.');
    if (opts.blob.size > 25 * 1024 * 1024) throw new Error('That recording is too long to transcribe' + you() + '. Keep each turn under a minute or so.');
    if (!opts.apiKey) throw new Error('Voice needs your ChatGPT (OpenAI) key for transcription' + you() + '. Add it in Settings — typing works without it.');
    const fetchImpl = bindFetch(opts.fetchImpl || global.fetch);
    const FormDataImpl = opts.FormDataImpl || global.FormData;
    const models = (opts.models && opts.models.length) ? opts.models : TRANSCRIBE_MODELS;
    let lastErr;
    for (let i = 0; i < models.length; i++) {
      const form = new FormDataImpl();
      form.append('file', opts.blob, 'jarvis-voice.' + extensionForMime(opts.blob.type));
      form.append('model', models[i]);
      const res = await fetchWithTimeout(fetchImpl, 'https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { 'authorization': 'Bearer ' + opts.apiKey },
        body: form
      }, opts.timeoutMs);
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const text = String((data && data.text) || '').trim();
        if (!text) throw new Error('I heard sound but no words' + you() + '. Try again a bit closer to the mic.');
        return { text, modelUsed: models[i], ...(data.usage ? {usage:data.usage} : {}) };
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
      return 'Microphone is restricted on this Mac (parental controls / device management)' + you() + ', so Jarvis cannot listen. Typing still works.';
    return 'Microphone is blocked for Jarvis' + you() + '. One-time fix:\n' +
      '1. Open System Settings (Apple menu, top-left).\n' +
      '2. Go to Privacy & Security, then Microphone.\n' +
      '3. Turn ON the switch next to "' + name + '".\n' +
      '4. Quit Jarvis completely (Cmd+Q), start it again, tap Talk.\n' +
      'I opened that Settings page for you. Typing works meanwhile.';
  }

  // Speech out. OpenAI shuts the Speech API models down on 6 Jan 2027, so
  // finished replies are read through the Realtime API (readaloud.js). Only the
  // mini model: a fallback must never move to a pricier one on its own.
  const TTS_MODELS = ['gpt-realtime-2.1-mini'];
  // Priced before it is read, so that it can count toward the monthly ceiling: OpenAI
  // audio is about 20 tokens a second at $20 a million. Rounded up; corrected afterwards.
  // Why a reply was read by the voice of the Mac, in words he can act on.
  function macVoiceReason(cause, detail, pt) {
    const more = String(detail || '').replace(/(?:sk|ek)[-_][\w-]+/g, '…').slice(0, 200);
    const [a, b] = {
      keychain: ['não consegui ler as suas chaves, porque o Mac não liberou o acesso a elas. Feche o JARVIS com Cmd+Q, abra de novo, digite a senha do Mac e clique em "Sempre Permitir". As chaves continuam guardadas.',
        'I could not read your keys, because the Mac did not allow it. Quit JARVIS with Cmd+Q, open it again, type the Mac password and click "Always Allow". The keys are still saved.'],
      nokey: ['não há uma chave da OpenAI salva. Cole a chave em Settings.', 'no OpenAI key is saved. Paste it in Settings.'],
      rejected: ['a OpenAI recusou a chave. Confira a chave em Settings.', 'OpenAI rejected the key. Check it in Settings.'],
      credits: ['a OpenAI respondeu que faltam créditos ou que o limite foi atingido. Confira em platform.openai.com.', 'OpenAI says there are no credits left or a limit was reached. Check platform.openai.com.'],
      declined: ['a voz paga não foi autorizada nesta resposta. Com um teto mensal na Ficha (Agentes), eu deixo de perguntar.', 'the paid voice was not allowed for this reply. With a monthly ceiling on the Card (Agents), I stop asking.'],
      local: ['a voz local ligada em Settings não respondeu. Abra o programa dela ou desligue essa opção para voltar à voz da OpenAI. Detalhe: ' + more, 'the local voice switched on in Settings did not answer. Open its program, or switch that option off to go back to the OpenAI voice. Detail: ' + more],
      unfaithful: ['a leitura da OpenAI não pôde ser confirmada palavra por palavra com o texto, por isso não a toquei. O texto original permanece na tela.', 'the OpenAI reading could not be confirmed word for word against the text, so I did not play it. The original text stays on screen.'],
      silent: ['a conversa ao vivo respondeu, mas não saiu som. Confira a saída de som do Mac. A conversa continua.', 'the live conversation answered, but no sound came out. Check the sound output of the Mac. The conversation goes on.'],
      failed: ['a voz da OpenAI falhou nesta resposta. Detalhe: ' + more, 'the OpenAI voice failed on this reply. Detail: ' + more]
    }[cause] || [];
    return a ? (pt ? 'Usei a voz do Mac: ' + a : 'I used the voice of the Mac: ' + b) : '';
  }
  // The longest the Mac voice may take for a text before it counts as stuck.
  const macVoiceLimit = chars => Math.max(18000, (Number(chars) || 0) * 140);
  // Worth one more try: a dropped connection, soon after it began. Not a refusal, which
  // would only be refused again, nor a reply he stopped, nor a reading that did not match
  // the text: that one was already paid for, and the Mac voice reads it free.
  function worthRetry(err, ms) {
    return !!err && err.name !== 'AbortError' && err.code !== 'unfaithful' && !(err.status >= 400 && err.status < 500) && ms < 12000;
  }
  function speechCost(chars) { return 0.001 + Math.max(0, Number(chars) || 0) * 0.00005; }
  const TTS_VOICE = 'cedar'; // Sovereign voice for classic replies
  const VOICE_PROFILES = { cedar: 'masculine', ash: 'masculine', ballad: 'masculine', echo: 'masculine', verse: 'masculine', marin: 'feminine', coral: 'feminine', sage: 'feminine', shimmer: 'feminine' };
  function normalizeVoiceProfile(value){return Object.hasOwn(VOICE_PROFILES,value)?value:'cedar';}
  function isFeminineVoice(value){return VOICE_PROFILES[normalizeVoiceProfile(value)]==='feminine';}
  function migrateVoiceSettings(settings){
    if(settings.voiceSovereignMigrated!==true){
      settings.realtimeVoiceName='cedar';
      settings.voiceSovereignMigrated=true;
    }
    settings.realtimeVoiceName=normalizeVoiceProfile(settings.realtimeVoiceName);
    return settings;
  }
  const TTS_FALLBACK_INSTRUCTIONS = 'Speak as a calm, refined British butler. Mature, weighty resonant masculine baritone, deliberate measured pace, dry wit, straight-faced, never theatrical. Read the text faithfully; do not add words.';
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

  // Make brain text speakable: the marks of the page go, and nothing it says is lost. What
  // cannot be read aloud (code, an address) is said to be on screen; signs, a crossed-out
  // passage and the state of a task are said; each block keeps its pause.
  const FIGURE = /^[*_`~(]*(?:[-+–−]\s*)?[*_`~(]*(?:[.,]?\d|[€$£½¼¾∞]|r\$|us\$)/i;
  function cleanForSpeech(text, lang) { // lang: only for a text that does not show its own
    const checker = global.JarvisVoiceCheck || (typeof require === 'function' ? require('./voice-check.js') : null);
    const raw = String(text || ''), pt = checker ? checker.languageOf(raw, lang) === 'pt' : false, word = (a, b) => pt ? a : b;
    return raw.replace(/\r\n?/g, '\n')
      .replace(/```[\s\S]*?(?:```|$)/g, '\n\n' + word('código na tela', 'code on screen') + '\n\n')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/g, '$1')
      .replace(/<?https?:\/\/[^\s<>)\]]+[^\s<>)\].,;:!?]\/?>?/g, word('link na tela', 'link on screen'))
      .replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(?:b|i|u|em|strong|p|span|div|code)>/gi, '')
      // Tables: the ruler goes, and the cells are told apart.
      .replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(?:\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/gm, '')
      .replace(/^[ \t]*\|(.+)\|[ \t]*$/gm, (_, row) => '\n' + row.split('|').map(c => c.trim()).join(', ') + '\n')
      // "- 5" may be an item of a list or a negative number, and one line does not explain
      // another: a sign before a figure always stays, and the check decides, or refuses.
      .replace(/^[ \t]*[-+*•][ \t]+/gm, (m, at, all) => { const rest = all.slice(at + m.length); return /[-+]/.test(m) && FIGURE.test(rest) ? '\n' + m.trimStart() : '\n'; })
      .replace(/^\n?\[ \][ \t]+/gm, '\n' + word('por fazer: ', 'to do: ')).replace(/^\n?\[x\][ \t]+/gim, '\n' + word('feito: ', 'done: '))
      .replace(/^[ \t]*(?:#[ \t]+(?![*_`~(]*[-+.,]?[\d€$£])|#{2,6}[ \t]+)(.*)$/gm, '\n$1\n').replace(/(?<![\p{L}\p{N}])#(?=\p{L})/gu, '')
      .replace(/>=/g, '≥').replace(/<=/g, '≤').replace(/^[ \t]*(?:>[ \t]*)+(?![\s>*_`~(]*(?:[-+.,]\s*)*[\d€$£]|[\s>-])/gm, '')
      .replace(/~~([\s\S]+?)~~/g, word('(riscado: $1)', '(crossed out: $1)')).replace(/~(?=\p{L})([^~\n]+?)~/gu, '$1')
      .replace(/`/g, '').replace(/\*{2,}/g, '')
      // *emphasis*, but not the times sign of "2 *3* 4" or "2*3*4".
      .replace(/(?<![\p{L}\d)*]|[\d)][ \t]+)\*(?=[^\s*])([^*\n]*?[^\s*]|)\*(?![\p{L}\d(*]|[ \t]+[\d(])/gu, '$1')
      .replace(/(?<=[\p{L}\d)])[ \t]*\*[ \t]*(?=[\p{L}\d(])/gu, (m, at, all) => /^\*$/.test(m) || /\d$/.test(all.slice(0, at)) && /^\d/.test(all.slice(at + m.length)) ? ' × ' : m)
      .replace(/\*/g, '')
      .replace(/(?<=\d)_(?=\d)/g, '').replace(/(?<=[\p{L}\d])_+(?=[\p{L}\d])/gu, ' ').replace(/_/g, '')
      .replace(/([^\s.,;:!?…])[ \t]*\n\s*\n\s*(?=\S)/g, '$1. ')
      .replace(/([^\s.,;:!?…])[ \t]*\n\s*(?=[\p{Lu}\d]|[-+–−#<>≥≤~]?[ \t]*[-+–−]?[.,(]?(?:\d|[€$£]|r\$|us\$))/giu, (m, end, at, all) => /\p{Ll}/u.test(all[at + m.length] || '') && !/^r\$|^us\$/i.test(all.slice(at + m.length)) ? m : end + '. ').replace(/(?<![\p{L}])(não|no|not|never|nunca|nem)[ \t]*\n\s*/giu, '$1, ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function chunkForSpeech(text, max, lang) {
    const limit = Math.max(50, max || 900), clean = cleanForSpeech(text, lang), chunks = [];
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
    if (!text) throw new Error('Nothing to say out loud' + you() + '.');
    if (!opts.apiKey) throw new Error('Voice replies need your ChatGPT (OpenAI) key' + you() + '. Add it in Settings.');
    if (text.length > 4000) throw new Error('That reply is too long to speak in one go' + you() + '.');
    const reader = global.JarvisReadAloud || (typeof require === 'function' ? require('./readaloud.js') : null);
    const fetchImpl = bindFetch(opts.fetchImpl || global.fetch);
    const instructions = opts.instructions || ttsInstructions({
      traits: opts.traits != null ? opts.traits : opts.personality,
      formalPersona: opts.formalPersona,
      replyLanguage: opts.replyLanguage,
      feminine: isFeminineVoice(opts.voice || TTS_VOICE),
      serious: opts.serious !== undefined ? opts.serious === true
        : !!((personalityModule() || {}).detectSensitiveTurn || (() => false))(text)
    });
    const models = (opts.models && opts.models.length) ? opts.models : TTS_MODELS;
    for (let i = 0; ; i++) {
      try {
        const r = await reader.readAloud({ text, apiKey: opts.apiKey, model: models[i],
          lang: opts.lang || opts.replyLanguage,
          voice: normalizeVoiceProfile(opts.voice || TTS_VOICE), instructions, signal: opts.signal,
          timeoutMs: opts.timeoutMs, WebSocketImpl: opts.WebSocketImpl,
          fetchImpl: (url, init, ms) => fetchWithTimeout(fetchImpl, url, init, ms) });
        return { ...r, modelUsed: models[i] };
      } catch (err) {
        if (isModelGone(err) && i < models.length - 1) continue;
        if (err.name === 'AbortError') throw err;
        const e = new Error(
          err.status === 401 ? 'OpenAI rejected that key (401) for voice replies. Check the ChatGPT key in Settings.' :
          err.status === 429 ? 'OpenAI says no credits / rate limit (429), so I cannot speak. Add credits at platform.openai.com.' :
          'Voice reply error' + (err.status ? ' ' + err.status : '') + ': ' + err.message);
        e.status = err.status; e.code = err.code;
        throw e;
      }
    }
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
          const e = new Error(fallbackNote);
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

  const api = { macVoiceReason, worthRetry, speechCost, transcribeCost, VOICE_PROFILES, isFeminineVoice, normalizeVoiceProfile, migrateVoiceSettings, TRANSCRIBE_MODELS, TTS_MODELS, TTS_VOICE, TTS_INSTRUCTIONS, TTS_FALLBACK_INSTRUCTIONS, ttsInstructions, extensionForMime, pickMimeType,
    transcribeAudio, synthesizeSpeech, synthesizeSpeechWithLocalFallback, cleanForSpeech, chunkForSpeech, macVoiceLimit,
    createVoiceLoop, micDeniedMessage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisVoice = api;
})(typeof window !== 'undefined' ? window : globalThis);
