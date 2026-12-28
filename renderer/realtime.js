(function (global) {
  'use strict';
  // Optional like the other helpers: the placeholder survives a load failure.
  const you = () => (global.JarvisUser || (typeof require === 'function' ? require('./username.js') : null))?.you() ?? '';

  function bindFetch(fetchImpl) {
    return typeof fetchImpl === 'function' ? fetchImpl.bind(global) : fetchImpl;
  }

  const CLIENT_SECRETS_URL = 'https://api.openai.com/v1/realtime/client_secrets';
  const CALLS_URL = 'https://api.openai.com/v1/realtime/calls';
  const MODELS = ['gpt-realtime-2.1-mini', 'gpt-realtime-2.1'];
  const DEFAULT_VOICE = 'cedar'; // masculine, OpenAI-recommended quality
  const VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage',
    'shimmer', 'verse', 'marin', 'cedar'];
  const DEFAULT_TRANSCRIPTION_MODEL = 'gpt-transcribe';
  const ACCENT_STEER = 'Speak in a calm, clear British English accent. ' +
    'Reply in English even if User speaks Portuguese, until he asks for Portuguese.';
  const HISTORY_MAX_ITEMS = 20;
  const HISTORY_MAX_CHARS = 2000;
  const TOOL_OUTPUT_MAX_CHARS = 6000;
  // One request may chain a few tools (headlines, then one story). Past
  // this, the model must answer with what it has: no endless paid loop.
  const MAX_TOOL_ROUNDS = 5;
  // USD per 1M tokens, OpenAI list prices checked 2026-12-24.
  const PRICES = {
    'gpt-realtime-2.1-mini': { textIn: 0.60, textCached: 0.06, textOut: 2.40, audioIn: 10, audioCached: 0.30, audioOut: 20 },
    'gpt-realtime-2.1': { textIn: 4, textCached: 0.40, textOut: 24, audioIn: 32, audioCached: 0.40, audioOut: 64 }
  };

  // Cost of one response from its usage report; null when it cannot be
  // worked out (unknown model or no breakdown), never a guess.
  function costForUsage(model, usage) {
    const p = PRICES[model], i = usage && usage.input_token_details, o = usage && usage.output_token_details;
    if (!p || !i || !o) return null;
    const n = v => (Number.isFinite(v) && v > 0 ? v : 0);
    const c = i.cached_tokens_details || {};
    // Without a breakdown of cached tokens, charge them at full price.
    const cachedText = Math.min(n(c.text_tokens), n(i.text_tokens));
    const cachedAudio = Math.min(n(c.audio_tokens), n(i.audio_tokens));
    return ((n(i.text_tokens) - cachedText) * p.textIn + cachedText * p.textCached +
      (n(i.audio_tokens) - cachedAudio) * p.audioIn + cachedAudio * p.audioCached +
      n(o.text_tokens) * p.textOut + n(o.audio_tokens) * p.audioOut) / 1e6;
  }

  // For the ceiling only: when the exact cost is unknown, the highest it could be.
  function highestCost(usage) {
    const n = v => (Number.isFinite(v) && v > 0 ? v : 0), p = PRICES['gpt-realtime-2.1'];
    return (n(usage && usage.input_tokens) * p.audioIn + n(usage && usage.output_tokens) * p.audioOut) / 1e6;
  }

  // --- pure helpers -------------------------------------------------------

  function isModelGone(err) {
    return !!err && (err.status === 404 || err.code === 'model_not_found' ||
      /deprecated|model_not_found|does not exist|not found.*model|model.*not found/i
        .test(String(err.message || '')));
  }
  // 400/401/403/429 (bad request/key/no credits) will not fix
  // themselves by retrying; retrying only burns mint calls.
  function isFatal(err) {
    return !!err && (err.fatal === true || [400, 401, 403, 429].includes(err.status));
  }

  // A voice that stopped coming out: silence allowed in the middle of a reply, the wait for a tool
  // still being written after it, and the least energy in a second that counts as sound.
  const SILENT_MS = 6000, TOOL_WAIT_MS = 20000, SOUND_ENERGY = 1e-5;
  // His last words can still come back from the speakers for this long after they end.
  const LATE_OUTPUT = JSON.stringify({ late: true, note: 'This ended after User went on to something else. Do not mention it; if he asks, call the tool again.' });
  const ECHO_TAIL_MS = 1200;

  // Append the British-accent steer unless instructions already cover it.
  function withAccentSteer(instructions, steer) {
    const base = String(instructions || '').trim();
    const line = steer === undefined ? ACCENT_STEER : steer;
    if (!line || /british/i.test(base)) return base;
    return base ? base + '\n' + line : line;
  }

  // opts: {model, voice, instructions, vad:'semantic'|'server',
  //        eagerness, noiseReduction:'far_field'|'near_field'|null,
  //        transcriptionModel|null, accentSteer, sessionExtra}
  function buildSessionConfig(opts) {
    const o = opts || {};
    const vad = o.vad === 'server'
      ? { type: 'server_vad', create_response: true, interrupt_response: true,
          threshold: 0.5, prefix_padding_ms: 300, silence_duration_ms: 500 }
      : { type: 'semantic_vad', create_response: true, interrupt_response: true,
          eagerness: ['low', 'medium', 'high', 'auto'].includes(o.eagerness) ? o.eagerness : 'auto' };
    const input = { turn_detection: vad };
    if (o.noiseReduction !== null)
      input.noise_reduction = { type: o.noiseReduction === 'near_field' ? 'near_field' : 'far_field' }; // laptop mic
    if (o.transcriptionModel !== null)
      input.transcription = { model: DEFAULT_TRANSCRIPTION_MODEL };
    const session = {
      type: 'realtime',
      model: MODELS.includes(o.model) ? o.model : MODELS[0],
      instructions: withAccentSteer(o.instructions, o.accentSteer),
      output_modalities: ['audio'], // transcript still arrives as events
      audio: {
        input,
        output: { voice: VOICES.includes(o.voice) ? o.voice : DEFAULT_VOICE }
      }
    };
    // Every reply sends the whole conversation again. Past this size the oldest
    // turns are dropped, a good piece at a time so the rest stays cached, and
    // an hour of talking stays at a steady price.
    session.truncation = { type: 'retention_ratio', retention_ratio: 0.7,
      token_limits: { post_instructions: 12000 } };
    if (o.sessionExtra && typeof o.sessionExtra === 'object') {
      // sessionExtra may add harmless fields, never replace the model,
      // instructions (personality/approval gates), audio or modalities.
      for (const [k, v] of Object.entries(o.sessionExtra))
        if (!['type', 'model', 'instructions', 'audio', 'output_modalities', 'tools', 'tool_choice'].includes(k))
          session[k] = v;
    }
    if (Array.isArray(o.tools) && o.tools.length) {
      session.tools = o.tools;
      session.tool_choice = 'auto';
    }
    return session;
  }

  function buildClientSecretBody(opts) {
    return { session: buildSessionConfig(opts) };
  }

  function buildHistoryItems(history, maxItems) {
    const cap = maxItems || HISTORY_MAX_ITEMS;
    const items = [];
    for (const m of (Array.isArray(history) ? history : [])) {
      if (!m) continue;
      const role = ['user', 'assistant', 'system'].includes(m.role) ? m.role : null;
      const text = String(m.content != null ? m.content : (m.text || '')).trim()
        .slice(0, HISTORY_MAX_CHARS);
      if (!role || !text) continue;
      items.push({
        type: 'conversation.item.create',
        item: {
          type: 'message', role,
          content: [{ type: role === 'assistant' ? 'output_text' : 'input_text', text }]
        }
      });
    }
    return items.slice(-cap);
  }

  // Exponential backoff with full jitter. attempt is 0-based.
  function backoffDelay(attempt, opts) {
    const o = opts || {};
    const base = o.baseMs || 500, max = o.maxMs || 15000;
    const rand = typeof o.random === 'function' ? o.random : Math.random;
    const ceil = Math.min(max, base * Math.pow(2, Math.max(0, attempt)));
    return Math.round(ceil * (0.5 + rand() * 0.5)); // 50-100% of ceiling
  }

  // Normalize a raw server event into something the UI/coordinator uses.
  // Returns {kind, ...}; kind 'other' for anything unhandled.
  function parseRealtimeEvent(ev) {
    if (!ev || typeof ev.type !== 'string') return { kind: 'other' };
    switch (ev.type) {
      case 'session.created': return { kind: 'session', phase: 'created', session: ev.session };
      case 'session.updated': return { kind: 'session', phase: 'updated', session: ev.session };
      case 'input_audio_buffer.speech_started':
        return { kind: 'speech_started', itemId: ev.item_id, audioStartMs: ev.audio_start_ms };
      case 'input_audio_buffer.speech_stopped':
        return { kind: 'speech_stopped', itemId: ev.item_id, audioEndMs: ev.audio_end_ms };
      case 'input_audio_buffer.committed':
        return { kind: 'committed', itemId: ev.item_id };
      case 'conversation.item.input_audio_transcription.delta':
        return { kind: 'user_transcript', delta: ev.delta || '', done: false, itemId: ev.item_id };
      case 'conversation.item.input_audio_transcription.completed':
        return { kind: 'user_transcript', text: ev.transcript || '', done: true, itemId: ev.item_id };
      case 'conversation.item.input_audio_transcription.failed':
        return { kind: 'error', error: ev.error || {}, itemId: ev.item_id, nonFatal: true };
      case 'response.created':
        return { kind: 'response_created', responseId: ev.response && ev.response.id };
      case 'response.output_audio_transcript.delta':
      case 'response.output_text.delta':
        return { kind: 'assistant_transcript', delta: ev.delta || '', done: false,
                 itemId: ev.item_id, responseId: ev.response_id };
      case 'response.output_audio_transcript.done':
      case 'response.output_text.done':
        return { kind: 'assistant_transcript',
                 text: ev.transcript != null ? ev.transcript : (ev.text || ''),
                 done: true, itemId: ev.item_id, responseId: ev.response_id };
      case 'response.done': {
        const r = ev.response || {};
        return { kind: 'response_done', responseId: r.id, status: r.status,
                 usage: r.usage || null,
                 // A cancelled reply may hold a half-written call: never run it.
                 calls: r.status === 'completed' && Array.isArray(r.output)
                   ? r.output.filter(i => i && i.type === 'function_call' && i.call_id && i.name)
                       .map(i => ({ callId: i.call_id, name: i.name, args: i.arguments || '{}' }))
                   : [],
                 error: (r.status_details && r.status_details.error) || null };
      }
      // Sent over WebRTC only: when his audio is really playing, which goes on
      // after response.done because it is made faster than it is spoken.
      case 'output_audio_buffer.started': return { kind: 'audio_started', responseId: ev.response_id };
      case 'output_audio_buffer.stopped':
      case 'output_audio_buffer.cleared': return { kind: 'audio_ended', responseId: ev.response_id };
      case 'error': return { kind: 'error', error: ev.error || {} };
      default: return { kind: 'other', type: ev.type };
    }
  }

  // Benign: we cancelled a response the server had already cancelled
  // (interrupt_response:true races our explicit response.cancel).
  function isBenignCancelError(error) {
    const s = String((error && (error.code || error.message)) || '');
    if (/already shorter than/i.test(s + ' ' + String((error && error.message) || ''))) return true; // cut where nothing was left to cut
    return /cancel/i.test(s) && /not.?active|no active|already|not found/i.test(s);
  }

  function friendlyError(status, message, what) {
    const e = new Error(
      status === 401 ? 'OpenAI rejected that key (401) for realtime voice. Check the ChatGPT key in Settings.' :
      status === 429 ? 'OpenAI says no credits / rate limit (429) for realtime voice. Add credits at platform.openai.com.' :
      'Realtime voice ' + what + ' error ' + status + ': ' + (message || 'check key/model'));
    e.status = status;
    return e;
  }

  // --- client -------------------------------------------------------------

  // opts: {apiKey, instructions, history, model, voice, vad, eagerness,
  //   noiseReduction, transcriptionModel, greet, maxReconnects (5),
  //   baseDelayMs, maxDelayMs,
  //   onState(state, prev), onUserTranscript(text, {delta, done, itemId}),
  //   onAssistantTranscript(text, {delta, done, itemId, responseId}),
  //   onError(err, {fatal}), onFallback(err, {reason, attempts}),
  //   onEvent(rawEvent), onUsage(usage, model, costUsd|null),
  //   tools: [function definitions], onToolCall(name, args) -> result,
  //   // injectable for tests:
  //   fetchImpl, RTCPeerConnectionImpl, getUserMediaImpl, audioElement,
  //   createAudioElement, sleepImpl, nowImpl, randomImpl}
  // States: idle, connecting, listening, thinking, speaking,
  //         reconnecting, error.
  class RealtimeVoiceClient {
    constructor(opts) {
      const o = opts || {};
      this.opts = o;
      this.state = 'idle';
      this.model = o.model || MODELS[0];
      this.history = Array.isArray(o.history) ? o.history.slice() : [];
      this.maxReconnects = o.maxReconnects == null ? 5 : o.maxReconnects;
      this._fetch = bindFetch(o.fetchImpl || global.fetch);
      this._PC = o.RTCPeerConnectionImpl || global.RTCPeerConnection;
      this._gum = o.getUserMediaImpl ||
        (global.navigator && global.navigator.mediaDevices &&
         global.navigator.mediaDevices.getUserMedia &&
         global.navigator.mediaDevices.getUserMedia.bind(global.navigator.mediaDevices));
      this._sleep = o.sleepImpl || ((ms) => new Promise(r => setTimeout(r, ms)));
      this._now = o.nowImpl || (() => Date.now());
      this._pc = null; this._dc = null; this._mic = null; this._audio = null;
      this._closed = true; this._connecting = false; this._fallbackSent = false; this._greetSent = false;
      this._activeResponseId = null; this._assistantItemId = null;
      this._speakingSince = null; this._playing = null; this._said = ''; this._speakingOver = false; this._over = null; this._lastSaid = ''; this._quietAt = -Infinity; this._cutAt = -Infinity; this._partials = new Map(); this._asstPartial = '';
      this._attempt = 0;
      this._seenUserDone = new Set(); this._seenAsstDone = new Set();
      // By reply, for as long as this client lives: a late event may come at any time,
      // and an id is a few bytes in a conversation of at most an hour or so.
      this._ended = new Map();        // ended -> was its cost counted
      this._interrupted = new Set();  // he spoke over it: its tools never run
      this._open = new Set();         // created and not ended
      this._refused = new Set();      // made for what was not his to ask: not even its words are kept
      this._refuse = false;           // what was just heard was not him: a reply to it may still be on its way
      this._session = 0;              // counted up each time the connection goes: what an old one asked for is never told to a new one
      this._turn = 0;                 // his turns, counted when they are known to be his
      this._counted = null; this._lastSpeech = null;
      this._turnOpen = false;         // he is speaking right now
      this._connectedAt = 0; this._flaps = 0; this._disconnectTimer = null;
      this._userSpeaking = false; this._toolRounds = 0; this._replyQueued = false;
      this._muted = o.startMuted === true;
      this._ownsAudio = false; this._voiceEffect = null; this._trackGeneration=0;
      this._watch = null; this._silentRuns = 0;
    }

    get muted() { return this._muted; }
    // Nobody is talking and nothing is on its way: he may be told something now.
    get free() { return this.connected && this.state === 'listening' && !this.userBusy && !this._userSpeaking && !this._activeResponseId && !this._playing; }
    // He is speaking right now.
    get userBusy() { return this._turnOpen || !!this._over; }
    get turn() { return this._turn; }
    // Counted up each time a connection goes: what one asked for is not wanted by the next.
    get session() { return this._session; }
    get connected() { return !!this._dc && this._dc.readyState === 'open'; }

    // UI callbacks must never break the voice state machine.
    _call(fn, ...args) { try { if (fn) fn(...args); } catch {} }
    _setState(next) {
      if (this.state === next) return;
      const prev = this.state; this.state = next;
      if (next === 'speaking') this._watchVoice(); else this._stopWatch();
      this._call(this.opts.onState, next, prev);
    }

    // ---- Never left in "speaking" ----
    // The service says when its sound begins and ends. That end may never come, or no sound may
    // reach him at all. So while he speaks, what really comes out is measured every second, and
    // where it cannot be measured the length of the text is the limit.
    _watchVoice() {
      this._stopWatch();
      const start = this._now(), v = this._watch = { start, sound: start, heard: false, ended: false, energy: null, timer: null };
      void this._soundSoFar().then(e => { if (v.energy == null) v.energy = e; });
      v.timer = setInterval(() => { void this._checkVoice(); }, this.opts.watchMs || 1000);
      if (v.timer.unref) v.timer.unref();
    }
    _stopWatch() { if (this._watch) clearInterval(this._watch.timer); this._watch = null; }
    // Sound received so far, as energy; null when the browser does not tell.
    async _soundSoFar() {
      let timer;
      try {
        let sum = null;
        const stats = await Promise.race([this._pc.getStats(),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),this.opts.statsTimeoutMs||750);})]);
        if(!stats)return null;
        stats.forEach(r => { if (r.type === 'inbound-rtp' && (r.kind || r.mediaType) === 'audio' && Number.isFinite(r.totalAudioEnergy)) sum = (sum || 0) + r.totalAudioEnergy; });
        return sum;
      } catch { return null; } finally {clearTimeout(timer);}
    }
    async _checkVoice() {
      const v = this._watch; if (!v || v.checking) return;
      v.checking=true;
      const energy = await this._soundSoFar();
      v.checking=false;
      if (this._watch !== v) return;
      const now = this._now(), out = this._audio, off = !!out && (out.paused === true || out.muted === true);
      if (off && out.paused === true && out.play) { try { Promise.resolve(out.play()).catch(() => {}); } catch {} }
      if (energy != null && v.energy != null && energy - v.energy > SOUND_ENERGY && !off) { v.sound = now; v.heard = true; this._silentRuns = 0; }
      if (energy != null) v.energy = energy;
      const measured = energy != null || off, length = this._said.length;
      // After its sound ended, a reply may still be writing the order for a tool.
      const late = v.ended ? now - v.sound > TOOL_WAIT_MS
        : measured && now - v.sound > SILENT_MS || now - v.start > (measured ? 15000 + length * 200 : 8000 + length * 110);
      if (late) this._endVoice(measured && !v.heard && !v.ended, measured ? v.sound : now);
    }
    // silent: nobody heard any of it, so the app reads it with another voice.
    // quietAt: when his voice was last heard. After six seconds of silence nothing of it can come back as echo.
    _endVoice(silent, quietAt) {
      const said = this._said.trim(), session = this._session, queued = this._replyQueued;
      for (const id of [this._activeResponseId, this._playing]) if (typeof id === 'string') this._interrupted.add(id);
      if (this._activeResponseId) this._send({ type: 'response.cancel', response_id: this._activeResponseId });
      this._send({ type: 'output_audio_buffer.clear' });
      if (this._audio) this._audio.muted = true; // until the next reply: nothing old comes out late
      this._activeResponseId = null; this._speakingSince = null; this._playing = null;
      this._asstPartial = ''; this._said = ''; this._replyQueued = false;
      this._quietAt = quietAt; this._lastSaid = said;
      this._setState('listening');
      let reading = null;
      if (silent && said) { this._silentRuns++; try { reading = this.opts.onSilent ? this.opts.onSilent(said, this._silentRuns) : null; } catch {} }
      if (queued) Promise.resolve(reading).catch(() => {}).then(() => { if (session === this._session && this.connected) this._replyAfterTools(); });
    }
    _fail(err, fatal) { this._call(this.opts.onError, err, { fatal: !!fatal }); }
    _fallback(err, reason, attempts) {
      if (this._fallbackSent) return;
      this._fallbackSent = true;
      this._call(this.opts.onFallback, err, { reason, attempts: attempts || 0 });
    }
    _pushHistory(entry) {
      this.history.push(entry);
      if (this.history.length > 60) this.history = this.history.slice(-60);
    }
    async _fetchTimed(url, opts) {
      const timeoutMs = this.opts.fetchTimeoutMs || 15000;
      if (typeof AbortController === 'undefined') return this._fetch(url, opts);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      if (timer.unref) timer.unref();
      try { return await this._fetch(url, Object.assign({}, opts, { signal: ctrl.signal })); }
      catch (err) {
        if (err && err.name === 'AbortError')
          throw new Error('Realtime voice request timed out.');
        throw err;
      } finally { clearTimeout(timer); }
    }

    async connect() {
      if (this._connecting || this.connected) return;
      if (!String(this.opts.apiKey || '').trim()) {
        const e = new Error('Realtime voice needs your ChatGPT (OpenAI) key' + you() + '. Add it in Settings — typing works without it.');
        e.fatal = true; this._setState('error'); this._fail(e, true);
        this._fallback(e, 'no-api-key', 0); throw e;
      }
      this._closed = false; this._fallbackSent = false; this._greetSent = false; this._connecting = true;
      try {
        await this._connectWithRetry('connect');
      } finally { this._connecting = false; }
    }

    async _connectWithRetry(reason) {
      let lastErr;
      for (let attempt = 0; attempt <= this.maxReconnects; attempt++) {
        if (this._closed) return;
        this._attempt = attempt;
        this._setState(attempt === 0 && reason === 'connect' ? 'connecting' : 'reconnecting');
        try {
          await this._connectOnce();
          if (this._closed) { this._teardownTransport(true); return; }
          this._attempt = 0;
          this._connectedAt = this._now();
          this._setState('listening');
          return;
        } catch (err) {
          lastErr = err;
          this._teardownTransport(this._closed);
          if (this._closed) return;
          if (isFatal(err) || attempt === this.maxReconnects) break;
          this._fail(err, false);
          await this._sleep(backoffDelay(attempt, {
            baseMs: this.opts.baseDelayMs, maxMs: this.opts.maxDelayMs,
            random: this.opts.randomImpl }));
        }
      }
      if (this._closed) return;
      this._setState('error');
      this._fail(lastErr, true);
      // Signal coordinator to drop back to the record/transcribe loop.
      this._fallback(lastErr, reason + '-failed', this.maxReconnects + 1);
      if (reason === 'connect') throw lastErr;
    }

    async _mintClientSecret() {
      // Preferred model first; fall back once if that model is gone.
      const start = MODELS.includes(this.model) ? this.model : MODELS[0];
      const models = [start, ...MODELS.filter(m => m !== start)];
      let lastErr;
      for (let i = 0; i < models.length; i++) {
        // Explicit fields only: the API key, history and callbacks in
        // this.opts must never be anywhere near a serialised body.
        const o = this.opts;
        const res = await this._fetchTimed(CLIENT_SECRETS_URL, {
          method: 'POST',
          headers: { 'authorization': 'Bearer ' + String(o.apiKey).trim(),
                     'content-type': 'application/json' },
          body: JSON.stringify(buildClientSecretBody({
            model: models[i], voice: o.voice, instructions: o.instructions,
            vad: o.vad, eagerness: o.eagerness, noiseReduction: o.noiseReduction,
            transcriptionModel: o.transcriptionModel, accentSteer: o.accentSteer,
            tools: o.tools }))
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.value) { this.model = models[i]; return data.value; }
        const e = friendlyError(res.status,
          data.error && data.error.message, 'client-secret');
        e.code = data.error && data.error.code;
        lastErr = e;
        if (!isModelGone(e) || i === models.length - 1) throw e;
      }
      throw lastErr;
    }

    async _connectOnce() {
      if (!this._PC) { const e = new Error('WebRTC is not available here' + you() + '.'); e.fatal = true; throw e; }
      if (!this._gum) { const e = new Error('No microphone access here' + you() + '.'); e.fatal = true; throw e; }
      const ephemeral = await this._mintClientSecret();
      if (this._closed) throw new Error('Realtime voice stopped.');

      const pc = new this._PC();
      this._pc = pc;
      this._audio = this.opts.audioElement || this._audio || this._makeAudioElement();
      pc.ontrack = async (ev) => {
        const stream = (ev.streams && ev.streams[0]) || (ev.track && global.MediaStream ? new global.MediaStream([ev.track]) : null);
        const gen=++this._trackGeneration;
        this._voiceEffect?.dispose(); this._voiceEffect=null;
        if(!this._audio||this._closed||pc!==this._pc)return;
        // Default transport remains intact; an optional local processor
        // returns a MediaStream routed through the same mute/barge-in element.
        if (this.opts.transformRemoteAudio && stream) {
          this._audio.srcObject=null;
          let processed=null;
          try{processed=await this.opts.transformRemoteAudio(stream);}catch{}
          if(gen!==this._trackGeneration||this._closed||pc!==this._pc){processed?.dispose();return;}
          if(processed?.stream){this._voiceEffect=processed;this._audio.srcObject=processed.stream;}
          else this._audio.srcObject=stream;
        }else this._audio.srcObject=stream;
        // Never swallow a playback failure: retry with the direct track,
        // then release the mic and switch to classic voice if needed.
        try {
          if (!stream || !this._audio.play) throw new Error('Remote audio unavailable');
          this._audio.volume = 1; this._audio.muted = false;
          await this._audio.play();
        } catch {
          if (gen!==this._trackGeneration||this._closed||pc!==this._pc) return;
          try {
            this._voiceEffect?.dispose(); this._voiceEffect=null;
            this._audio.srcObject=stream; this._audio.muted=false;
            if(!stream)throw new Error('Missing stream');
            await this._audio.play();
          } catch {
            if (gen!==this._trackGeneration||this._closed||pc!==this._pc) return;
            const err=new Error('Realtime audio output failed. Switching voice engine.');
            this.disconnect(); this._fail(err,true); this._fallback(err,'playback-failed',0);
          }
        }
      };
      pc.onconnectionstatechange = () => {
        if (this._closed || pc !== this._pc) return;
        if (pc.connectionState === 'connected' && this._disconnectTimer) {
          clearTimeout(this._disconnectTimer); this._disconnectTimer = null;
        } else if (pc.connectionState === 'failed') {
          this._scheduleReconnect(new Error('Realtime connection failed.'));
        } else if (pc.connectionState === 'disconnected' && !this._disconnectTimer) {
          // 'disconnected' is often transient (Wi-Fi blip): grace period
          // before tearing the session down and re-minting.
          this._disconnectTimer = setTimeout(() => {
            this._disconnectTimer = null;
            if (!this._closed && pc === this._pc && pc.connectionState !== 'connected')
              this._scheduleReconnect(new Error('Realtime connection disconnected.'));
          }, this.opts.disconnectGraceMs == null ? 5000 : this.opts.disconnectGraceMs);
          if (this._disconnectTimer.unref) this._disconnectTimer.unref();
        }
      };

      if (!this._mic || !this._mic.getTracks().some(t => t.readyState !== 'ended')) {
        try {
          this._mic = await this._gum({ audio: {
            echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        } catch (err) {
          const e = new Error(err && err.name === 'NotAllowedError'
            ? 'Microphone is blocked for Jarvis' + you() + '. Allow it in System Settings > Privacy & Security > Microphone.'
            : 'Could not open the microphone' + you() + ': ' + ((err && err.message) || err));
          e.fatal = true; e.cause = err; throw e;
        }
      }
      if (this._closed) throw new Error('Realtime voice stopped.');
      for (const track of this._mic.getTracks()) { track.enabled = !this._muted; pc.addTrack(track, this._mic); }

      const dc = pc.createDataChannel('oai-events');
      this._dc = dc;
      const dcOpen = new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('Realtime data channel did not open.')), 15000);
        if (timer.unref) timer.unref();
        dc.onopen = () => { clearTimeout(timer); resolve(); };
        dc.onerror = () => { clearTimeout(timer); reject(new Error('Realtime data channel error.')); };
      });
      dcOpen.catch(() => {}); // SDP may fail before we await it; no unhandled rejection
      dc.onmessage = (ev) => { if (dc === this._dc) this._onMessage(ev.data); }; // never from a connection already replaced
      dc.onclose = () => {
        if (!this._closed && dc === this._dc && this.state !== 'connecting' &&
            this.state !== 'reconnecting')
          this._scheduleReconnect(new Error('Realtime data channel closed.'));
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const res = await this._fetchTimed(CALLS_URL, {
        method: 'POST',
        headers: { 'authorization': 'Bearer ' + ephemeral,
                   'content-type': 'application/sdp' },
        body: offer.sdp
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const e = friendlyError(res.status, data.error && data.error.message, 'call');
        e.code = data.error && data.error.code; throw e;
      }
      await pc.setRemoteDescription({ type: 'answer', sdp: await res.text() });
      await dcOpen;
      if (this._closed) throw new Error('Realtime voice stopped.');

      // Seed context, then optionally let Jarvis speak first.
      for (const item of buildHistoryItems(this.history)) this._send(item);
      if (this.opts.greet && !this._greetSent) {
        this._greetSent = true;
        const line = typeof this.opts.greet === 'string' ? this.opts.greet.slice(0,200) : 'At your service, Sir.';
        this._send({type:'response.create',response:{instructions:'Speak only this brief activation greeting, naturally: '+line}});
      }
    }

    _makeAudioElement() {
      if (this.opts.createAudioElement) return this.opts.createAudioElement();
      if (typeof document !== 'undefined') {
        const a = document.createElement('audio');
        a.autoplay = true; a.style.display = 'none';
        if (document.body) document.body.appendChild(a);
        this._ownsAudio = true; // removed again on disconnect, no DOM leak
        return a;
      }
      return null;
    }

    _scheduleReconnect(err) {
      if (this._closed || this._connecting) return;
      // Flap guard: a connection that drops again within a minute of
      // (re)connecting counts as a flap; after 5, stop re-minting
      // secrets forever and fall back instead. A stable minute resets.
      if (this._now() - this._connectedAt < 60000) this._flaps++;
      else this._flaps = 0;
      if (this._flaps > 5) {
        this._teardownTransport(true);
        this._setState('error');
        this._fail(err, true);
        this._fallback(err, 'reconnect-flapping', this._flaps);
        return;
      }
      this._connecting = true;
      this._teardownTransport(false);
      this._fail(err, false);
      // History (initial + finals heard so far) is re-injected on reconnect.
      this._connectWithRetry('reconnect')
        .catch(() => {})
        .finally(() => { this._connecting = false; });
    }

    _send(obj) {
      if (this._dc && this._dc.readyState === 'open')
        this._dc.send(JSON.stringify(obj));
    }

    interrupt() {
      // Every reply still open, not only the one taken for the current one.
      for (const id of this._open) this._interrupted.add(id);
      const said = this._said, playing = this._playing;
      if (!this._activeResponseId && this.state !== 'speaking' && !playing) return false;
      const played = this._speakingSince == null ? 0 : Math.max(0, this._now() - this._speakingSince);
      if (this.state === 'speaking' && this._assistantItemId && this._speakingSince != null) {
        this._send({ type: 'conversation.item.truncate',
          item_id: this._assistantItemId, content_index: 0,
          audio_end_ms: played });
      }
      for (const id of [this._activeResponseId, playing]) if (typeof id === 'string') this._interrupted.add(id);
      if (this._activeResponseId) this._send({ type: 'response.cancel', response_id: this._activeResponseId });
      else if (!playing) this._send({ type: 'response.cancel' });
      if (this._audio) this._audio.muted = true; // clear buffered speech
      this._activeResponseId = null; this._speakingSince = null; this._playing = null;
      this._asstPartial = ''; this._said = '';
      if (said && this._speakingOver) {
        let note = '';
        try { note = this.opts.onInterrupted ? this.opts.onInterrupted(said, played) : ''; } catch {}
        if (note) this._send(buildHistoryItems([{ role: 'system', content: note }])[0]);
      }
      this._setState('listening');
      return true;
    }

    // Something was heard while he was speaking, or just after: it may be his own voice. The
    // service stops answering by itself until the words are known and the app says who it was.
    // near: it began while he was heard, or just after, so it may be his own voice.
    _holdReply(itemId, near) {
      if (typeof this.opts.onSpokenOver !== 'function') return;
      const first = !this._over;
      if (first) this._over = { items: new Map(), his: false, owed: false };
      this._over.items.set(itemId || '', { near, timer: null });
      if (first) this._autoReply(false);
    }
    _autoReply(on) {
      const input = buildSessionConfig(this.opts).audio.input;
      this._send({ type: 'session.update', session: { type: 'realtime', audio: { input: { ...input, turn_detection: { ...input.turn_detection, create_response: on } } } } });
    }
    // Ends the wait. What was still being judged is refused for good.
    _freeReply() {
      const over = this._over; if (!over) return;
      this._over = null;
      for (const [id, item] of over.items) { clearTimeout(item.timer); this._forget(id); }
      this._autoReply(true);
    }
    _forget(id) {
      if (!id) return;
      this._seenUserDone.add(id); this._partials.delete(id);
      this._send({ type: 'conversation.item.delete', item_id: id });
    }
    // True when it was a person and the words go on as usual. No words in time count as none.
    // Each thing heard is judged once: whatever comes later about it is dropped by its id.
    _judgeOver(id, text) {
      const over = this._over, item = over.items.get(id); let was = 'empty';
      clearTimeout(item.timer); over.items.delete(id); if (id) this._seenUserDone.add(id);
      const last = !over.items.size;
      if (last) { this._over = null; this._autoReply(true); if (!this._turnOpen) this._setState('listening'); }
      try { was = this.opts.onSpokenOver(text, { near: item.near, last }) || 'empty'; } catch {}
      const his = was === 'request' || was === 'continue';
      if (his) { over.his = true; this._turn++; }
      else if (was === 'stop') { over.his = over.owed = false; this._turn++; }
      else this._forget(id); // his own voice does not stay in the conversation as something he was asked
      if (last) {
        this._userSpeaking = this._turnOpen;
        if (over.his || over.owed) this._replyAfterTools(); else this._refuse = true;
      }
      return his;
    }
    // A reply nobody asked for: to his own voice, or to something he has left behind.
    _unwanted(id) {
      if (!id) return false;
      if (this._refused.has(id)) return true;
      if (this._open.has(id) || this._ended.has(id) || this._interrupted.has(id) || !(this._turnOpen || this._over || this._refuse)) return false;
      this._refused.add(id); this._interrupted.add(id); this._open.add(id);
      this._send({ type: 'response.cancel', response_id: id });
      return true;
    }

    sendText(text, opts) {
      const clean = String(text || '').trim().slice(0, 4000);
      if (!clean || !this.connected) return false;
      this._freeReply();
      this._send({ type: 'conversation.item.create', item: {
        type: 'message', role: 'user',
        content: [{ type: 'input_text', text: clean }] } });
      this._pushHistory({ role: 'user', content: clean });
      if (!opts || opts.respond !== false) {
        this._toolRounds = 0; this._turnOpen = false; this._refuse = false; this._turn++;
        this._setState('thinking');
        this._send({ type: 'response.create' });
      }
      return true;
    }

    // For this session only: a result is never kept to be told to the next one.
    // keep: the few words of it that a later session may have, like the title open on the screen.
    injectContext(text, { keep } = {}) {
      const clean = String(text || '').trim();
      if (!clean || (!keep && !this.connected)) return false;
      if (keep) this._pushHistory({ role: 'system', content: String(keep).slice(0, HISTORY_MAX_CHARS) });
      if (this.connected) this._send(buildHistoryItems(
        [{ role: 'system', content: clean }])[0]);
      return true;
    }

    // New instructions (for example after a language request) apply to the
    // open session and to any later reconnect.
    updateInstructions(instructions) {
      this.opts.instructions = instructions;
      if (!this.connected) return false;
      this._send({ type: 'session.update', session: { type: 'realtime',
        instructions: withAccentSteer(instructions, this.opts.accentSteer) } });
      return true;
    }

    // Something finished outside a tool call (a confirmed action): tell the
    // model and let it say so, in turn.
    reportResult(text) {
      if (!this.injectContext(text) || !this.connected) return false;
      this._replyAfterTools();
      return true;
    }

    // Runs the requested tools, hands the results back, then lets the model
    // speak from them. The model never speaks a result it was not given.
    async _runTools(calls) {
      const session = this._session, dc = this._dc, turn = this._turn;
      // The app says whether what was asked is still wanted: not stopped, and no recording begun since.
      let wanted = null; try { wanted = this.opts.onToolsStart ? this.opts.onToolsStart() : null; } catch {}
      this._toolRounds++;
      this._setState('thinking');
      const results = await Promise.all(calls.map(async call => {
        let result;
        try {
          let args;
          try { args = JSON.parse(call.args); } catch { throw new Error('The arguments were not valid JSON.'); }
          if (typeof this.opts.onToolCall !== 'function') throw new Error('No tools are available.');
          result = await this.opts.onToolCall(call.name, args && typeof args === 'object' ? args : {});
        } catch (err) {
          result = { ok: false, error: String((err && err.message) || err) };
        }
        return { call, output: JSON.stringify(result === undefined ? { ok: false, error: 'No result.' } : result)
          .slice(0, TOOL_OUTPUT_MAX_CHARS) };
      }));
      if (this._closed) return;
      // The session was replaced meanwhile. It never asked for these, so it hears nothing of them.
      if (session !== this._session || dc !== this._dc || !this.connected) return;
      let still = turn === this._turn; try { if (wanted && !wanted()) still = false; } catch { still = false; }
      for (const { call, output } of results)
        this._send({ type: 'conversation.item.create',
          item: { type: 'function_call_output', call_id: call.callId, output: still ? output : LATE_OUTPUT } });
      // He has gone on: nothing is said about what he had asked before.
      if (still) this._replyAfterTools();
      else if (this.state === 'thinking' && !this._activeResponseId && !this._userSpeaking) this._setState('listening');
    }
    _replyAfterTools() {
      if (this._over) { this._over.owed = true; return; }
      // His turn is open: the server's reply to it will include these results.
      if (this._userSpeaking) return;
      if (this._activeResponseId) { this._replyQueued = true; return; }
      this._refuse = false;
      this._setState('thinking');
      this._send(this._toolRounds >= MAX_TOOL_ROUNDS
        ? { type: 'response.create', response: { tool_choice: 'none' } }
        : { type: 'response.create' });
    }

    // His words when they were heard outside this session: the sentence he
    // called him with. They count exactly like something said into it.
    hear(text) {
      const clean = String(text || '').trim();
      if (!clean || !this.connected) return false;
      this._call(this.opts.onUserTranscript, clean, { delta: '', done: true });
      return this.sendText(clean);
    }

    setMuted(muted) {
      this._muted = !!muted;
      if (!this._mic) return false;
      for (const t of this._mic.getTracks()) t.enabled = !muted;
      return true;
    }

    _onMessage(data) {
      let ev;
      try { ev = JSON.parse(data); } catch { return; }
      this._call(this.opts.onEvent, ev);
      const p = parseRealtimeEvent(ev);
      switch (p.kind) {
        case 'session':
          if (p.phase === 'created') this._setState('listening');
          break;
        case 'speech_started': {
          const audible = this.state === 'speaking' || !!this._playing, justNow = !audible && this._now() - this._quietAt < ECHO_TAIL_MS;
          this._speakingOver = true; this.interrupt(); this._speakingOver = false; // no-op unless Jarvis was speaking
          if (justNow) this._call(this.opts.onInterrupted, this._lastSaid, 600000);
          if (audible || justNow) this._cutAt = this._now();
          if (audible || justNow || this._over) this._holdReply(p.itemId, audible || justNow || this._now() - this._cutAt < ECHO_TAIL_MS);
          this._refuse = false; this._lastSpeech = p.itemId || null;
          this._turnOpen = true;
          this._userSpeaking = true; this._toolRounds = 0; this._replyQueued = false;
          this._setState('listening');
          break;
        }
        case 'speech_stopped':
        case 'committed':
          this._turnOpen = false;
          {
            const over = this._over, id = over && !over.items.has(p.itemId || '') ? [...over.items.keys()].pop() : p.itemId || '', item = over && over.items.get(id);
            if (item && !item.timer) item.timer = setTimeout(() => { if (this._over === over && over.items.has(id)) this._judgeOver(id, ''); }, this.opts.overMs || 8000);
            // Not over his voice: it is his turn, counted once.
            if (!over && (!p.itemId || this._counted !== p.itemId)) { this._counted = p.itemId || null; if (p.itemId || p.kind === 'speech_stopped') this._turn++; }
          }
          this._setState('thinking');
          break;
        case 'user_transcript': {
          if (p.done) {
            // Dedup: a repeated 'completed' for the same item (reconnect
            // replay / server retry) must not duplicate chat + journal.
            if (p.itemId && this._seenUserDone.has(p.itemId)) break;
            if (p.itemId) this._seenUserDone.add(p.itemId);
            const text = (p.text || this._partials.get(p.itemId || '') || '').trim();
            this._partials.delete(p.itemId || '');
            const held = this._over && (this._over.items.has(p.itemId || '') ? p.itemId || '' : !p.itemId || this._over.items.has('') ? [...this._over.items.keys()][0] : null);
            if (held != null && held !== false && !this._judgeOver(held, text)) break;
            if (text) {
              this._pushHistory({ role: 'user', content: text });
              this._call(this.opts.onUserTranscript, text,
                { delta: '', done: true, itemId: p.itemId, late: !!p.itemId && !!this._lastSpeech && p.itemId !== this._lastSpeech });
            }
          } else {
            if (p.itemId && this._seenUserDone.has(p.itemId)) break;
            const words = (this._partials.get(p.itemId || '') || '') + p.delta;
            this._partials.set(p.itemId || '', words);
            // Not shown before it is known whose words they are.
            if (this._over && this._over.items.has(p.itemId || '')) break;
            this._call(this.opts.onUserTranscript, words,
              { delta: p.delta, done: false, itemId: p.itemId });
          }
          break;
        }
        case 'response_created':
          if (p.responseId && (this._interrupted.has(p.responseId) || this._ended.has(p.responseId) || this._open.has(p.responseId))) break;
          // Asked for before he started to speak, or before it is known who spoke, or for nobody.
          if (this._unwanted(p.responseId)) break;
          if (p.responseId) this._open.add(p.responseId);
          this._userSpeaking = false; // the server answers his turn itself
          this._activeResponseId = p.responseId;
          this._assistantItemId = null;
          this._asstPartial = ''; this._said = ''; this._speakingSince = null; this._playing = null;
          if (this._audio) this._audio.muted = false;
          if (this.state !== 'speaking') this._setState('thinking'); else this._watchVoice();
          break;
        case 'assistant_transcript': {
          if (this._unwanted(p.responseId)) break;
          // Late words of another reply: kept as said, but they never make it the current one.
          const late = !!p.responseId && (this._interrupted.has(p.responseId) || this._ended.has(p.responseId) ||
            (!!this._activeResponseId && this._activeResponseId !== p.responseId));
          if (late && !p.done) break;
          if (!late && p.itemId) this._assistantItemId = p.itemId;
          if (!late && p.responseId) { this._activeResponseId = p.responseId; this._open.add(p.responseId); }
          if (p.done) {
            const dedupKey = p.itemId || p.responseId;
            if (dedupKey && this._seenAsstDone.has(dedupKey)) break;
            if (dedupKey) this._seenAsstDone.add(dedupKey);
            const text = (p.text || (late ? '' : this._asstPartial)).trim();
            if (!late) this._asstPartial = '';
            if (!late && this._speakingSince != null) this._said = text;
            // Interrupted, or another one is running: shown apart, and not part of what goes on.
            const apart = !!p.responseId && (this._interrupted.has(p.responseId) || (!!this._activeResponseId && this._activeResponseId !== p.responseId));
            if (text) {
              if (!apart) this._pushHistory({ role: 'assistant', content: text });
              this._call(this.opts.onAssistantTranscript, text,
                { delta: '', done: true, itemId: p.itemId, responseId: p.responseId, late: apart });
            }
          } else {
            if (this._speakingSince == null) this._speakingSince = this._now();
            this._asstPartial += p.delta; this._said = this._asstPartial;
            this._setState('speaking');
            this._call(this.opts.onAssistantTranscript, this._asstPartial,
              { delta: p.delta, done: false, itemId: p.itemId, responseId: p.responseId });
          }
          break;
        }
        case 'response_done': {
          this._unwanted(p.responseId); // its end may come before its start
          const again = !!p.responseId && this._ended.has(p.responseId);
          if (p.usage && !(again && this._ended.get(p.responseId))) this._call(this.opts.onUsage, p.usage, this.model, costForUsage(this.model, p.usage));
          this._open.delete(p.responseId);
          if (p.responseId) this._ended.set(p.responseId, !!p.usage || !!this._ended.get(p.responseId));
          // The same end twice: its tools already ran.
          if (again) break;
          const dropped = !!p.responseId && this._interrupted.has(p.responseId);
          if (dropped) for (const call of p.calls) this._send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: call.callId,
            output: JSON.stringify({ ok: false, error: 'Not run: User interrupted. Call it again only if he still wants it.' }) } });
          // Late end of a reply he already interrupted: a newer one is running.
          if (p.responseId && this._activeResponseId && p.responseId !== this._activeResponseId) break;
          this._activeResponseId = null;
          if (!this._playing) { this._speakingSince = null; this._said = ''; }
          if (p.error) {
            const e = new Error(p.error.message || 'Realtime response failed.');
            e.code = p.error.code; this._fail(e, false);
          }
          if (this._closed) break;
          if (p.calls.length && !dropped) { this._runTools(p.calls); break; }
          if (!this._playing) this._setState('listening'); // otherwise he is still being heard
          if (this._replyQueued) { this._replyQueued = false; this._replyAfterTools(); }
          break;
        }
        case 'audio_started':
          if (this._unwanted(p.responseId) || (p.responseId && this._interrupted.has(p.responseId))) break;
          this._playing = p.responseId || true; this._speakingSince = this._now();
          if (!this._userSpeaking) this._setState('speaking');
          break;
        case 'audio_ended':
          if (p.responseId && this._playing && this._playing !== true && this._playing !== p.responseId) break;
          if (!this._playing) break;
          this._playing = null; this._quietAt = this._now(); this._lastSaid = this._said;
          if (this._watch) { this._watch.ended = true; this._watch.sound = this._now(); }
          if (!this._activeResponseId) { this._speakingSince = null; this._said = ''; if (this.state === 'speaking') this._setState('listening'); }
          break;
        case 'error': {
          // The words could not be had: nobody is answered, and he may say it again.
          if (p.nonFatal && this._over && this._over.items.has(p.itemId || '')) this._judgeOver(p.itemId || '', '');
          if (p.nonFatal && p.itemId) this._seenUserDone.add(p.itemId); // final, even if words come later
          if (isBenignCancelError(p.error)) break;
          const e = new Error((p.error && p.error.message) || 'Realtime error.');
          e.code = p.error && p.error.code;
          this._fail(e, false);
          break;
        }
        default: break;
      }
    }

    _teardownTransport(stopMic) {
      this._stopWatch();
      this._session++; this._trackGeneration++; this._voiceEffect?.dispose(); this._voiceEffect=null;
      if (this._disconnectTimer) { clearTimeout(this._disconnectTimer); this._disconnectTimer = null; }
      try { if (this._dc) this._dc.close(); } catch {}
      try { if (this._pc) this._pc.close(); } catch {}
      this._dc = null; this._pc = null;
      this._activeResponseId = null; this._speakingSince = null; this._playing = null; this._said = '';
      this._userSpeaking = false; this._replyQueued = false; this._turnOpen = false;
      if (this._over) for (const [id, item] of this._over.items) { clearTimeout(item.timer); if (id) this._seenUserDone.add(id); }
      this._over = null; this._refuse = false; this._lastSpeech = null; this._partials.clear(); this._quietAt = -Infinity;
      for (const id of this._open) this._interrupted.add(id);
      this._open.clear();
      if (this._audio) {
        this._audio.srcObject = null; this._audio.muted = false;
        if (stopMic && this._ownsAudio && this._audio.remove) this._audio.remove();
        if (stopMic) { this._audio = null; this._ownsAudio = false; }
      }
      if (stopMic && this._mic) {
        for (const t of this._mic.getTracks()) { try { t.stop(); } catch {} }
        this._mic = null;
      }
    }

    disconnect() {
      this._closed = true;
      this._teardownTransport(true);
      this._setState('idle');
    }
  }

  const api = { CLIENT_SECRETS_URL, CALLS_URL, MODELS, VOICES, DEFAULT_VOICE,
    DEFAULT_TRANSCRIPTION_MODEL, ACCENT_STEER, buildSessionConfig,
    buildClientSecretBody, buildHistoryItems, backoffDelay,
    parseRealtimeEvent, isModelGone, isFatal, isBenignCancelError,
    withAccentSteer, costForUsage, highestCost, PRICES, MAX_TOOL_ROUNDS, RealtimeVoiceClient };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisRealtime = api;
})(typeof window !== 'undefined' ? window : globalThis);
