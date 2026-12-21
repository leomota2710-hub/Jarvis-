// Jarvis realtime voice: OpenAI Realtime API over WebRTC (speech-to-speech,
// barge-in). Leo brings his own OpenAI key; we mint a short-lived client
// secret (ek_...) with it, then the browser/Electron renderer talks to
// OpenAI directly over a peer connection. No server of ours involved.
//
// Verified against OpenAI docs 21 Dec 2026:
//  - POST https://api.openai.com/v1/realtime/client_secrets  {session:{...}}
//    -> {value:"ek_...", expires_at, session:{...}}
//  - POST https://api.openai.com/v1/realtime/calls  (Bearer ek_...,
//    Content-Type: application/sdp, body = SDP offer) -> SDP answer text.
//  - Data channel label "oai-events" carries JSON events both ways.
//  - Session config is nested: session.audio.input.{turn_detection,
//    noise_reduction,transcription}, session.audio.output.voice.
//  - Models: gpt-realtime-2.1-mini (default here), gpt-realtime-2.1.
//  - Voices: alloy ash ballad coral echo sage shimmer verse marin cedar.
//    OpenAI recommends marin/cedar; cedar is the masculine one, marin the
//    feminine one. No voice is British-accented, so we steer accent in
//    instructions. Voice locks once the model has spoken in a session.
//  - Transcription models include gpt-transcribe (committed audio; the
//    legacy whisper-1/gpt-4o-*-transcribe shut down 26 Feb 2027).
//    gpt-live-transcribe must NOT be used here: it disables VAD.
//  - turn_detection interrupt_response:true makes the server cancel the
//    current response on speech start; we additionally send
//    response.cancel + conversation.item.truncate and mute the remote
//    audio element so buffered speech stops immediately.
//
// Coordinator wiring lives in app.js (Talk prefers realtime, classic
// record/transcribe loop is the fallback). CSP in index.html allows
// connect-src https://api.openai.com (both POSTs) and blob: media for
// classic TTS; the remote WebRTC track plays via srcObject.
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

  const CLIENT_SECRETS_URL = 'https://api.openai.com/v1/realtime/client_secrets';
  const CALLS_URL = 'https://api.openai.com/v1/realtime/calls';
  const MODELS = ['gpt-realtime-2.1-mini', 'gpt-realtime-2.1'];
  const DEFAULT_VOICE = 'cedar'; // masculine, OpenAI-recommended quality
  const VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage',
    'shimmer', 'verse', 'marin', 'cedar'];
  const DEFAULT_TRANSCRIPTION_MODEL = 'gpt-transcribe';
  const ACCENT_STEER = 'Speak in a calm, clear British English accent. ' +
    'If Leo speaks Portuguese, reply in Portuguese.';
  const HISTORY_MAX_ITEMS = 20;
  const HISTORY_MAX_CHARS = 2000;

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
      // No language pin: Leo switches English/Portuguese; auto-detect.
      // Whitelisted: an arbitrary string here is a paid-model footgun.
      input.transcription = { model: ['gpt-transcribe', 'gpt-4o-mini-transcribe', 'gpt-4o-transcribe', 'whisper-1']
        .includes(o.transcriptionModel) ? o.transcriptionModel : DEFAULT_TRANSCRIPTION_MODEL };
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
    if (o.sessionExtra && typeof o.sessionExtra === 'object') {
      // sessionExtra may add harmless fields, never replace the model,
      // instructions (personality/approval gates), audio or modalities.
      for (const [k, v] of Object.entries(o.sessionExtra))
        if (!['type', 'model', 'instructions', 'audio', 'output_modalities'].includes(k))
          session[k] = v;
    }
    return session;
  }

  function buildClientSecretBody(opts) {
    return { session: buildSessionConfig(opts) };
  }

  // [{role, content|text}] -> conversation.item.create client events.
  // Assistant history uses output_text, user/system use input_text (GA).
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
                 error: (r.status_details && r.status_details.error) || null };
      }
      case 'error': return { kind: 'error', error: ev.error || {} };
      default: return { kind: 'other', type: ev.type };
    }
  }

  // Benign: we cancelled a response the server had already cancelled
  // (interrupt_response:true races our explicit response.cancel).
  function isBenignCancelError(error) {
    const s = String((error && (error.code || error.message)) || '');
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
  //   onEvent(rawEvent),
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
      this._closed = true; this._connecting = false; this._fallbackSent = false;
      this._activeResponseId = null; this._assistantItemId = null;
      this._speakingSince = null; this._userPartial = ''; this._asstPartial = '';
      this._attempt = 0;
      this._seenUserDone = new Set(); this._seenAsstDone = new Set();
      this._connectedAt = 0; this._flaps = 0; this._disconnectTimer = null;
      this._ownsAudio = false;
    }

    get connected() { return !!this._dc && this._dc.readyState === 'open'; }

    // UI callbacks must never break the voice state machine.
    _call(fn, ...args) { try { if (fn) fn(...args); } catch {} }
    _setState(next) {
      if (this.state === next) return;
      const prev = this.state; this.state = next;
      this._call(this.opts.onState, next, prev);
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
        const e = new Error('Realtime voice needs your ChatGPT (OpenAI) key, Leo. Add it in Settings — typing works without it.');
        e.fatal = true; this._setState('error'); this._fail(e, true);
        this._fallback(e, 'no-api-key', 0); throw e;
      }
      this._closed = false; this._fallbackSent = false; this._connecting = true;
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
          // Closed mid-connect (Leo tapped stop): release the mic too.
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
            transcriptionModel: o.transcriptionModel, accentSteer: o.accentSteer }))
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
      if (!this._PC) { const e = new Error('WebRTC is not available here, Leo.'); e.fatal = true; throw e; }
      if (!this._gum) { const e = new Error('No microphone access here, Leo.'); e.fatal = true; throw e; }
      const ephemeral = await this._mintClientSecret();
      if (this._closed) throw new Error('Realtime voice stopped.');

      const pc = new this._PC();
      this._pc = pc;
      this._audio = this.opts.audioElement || this._audio || this._makeAudioElement();
      pc.ontrack = (ev) => {
        const stream = (ev.streams && ev.streams[0]) || null;
        if (this._audio) {
          this._audio.srcObject = stream;
          if (this._audio.play) this._audio.play().catch(() => {});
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
            ? 'Microphone is blocked for Jarvis, Leo. Allow it in System Settings > Privacy & Security > Microphone.'
            : 'Could not open the microphone, Leo: ' + ((err && err.message) || err));
          e.fatal = true; e.cause = err; throw e;
        }
      }
      if (this._closed) throw new Error('Realtime voice stopped.');
      for (const track of this._mic.getTracks()) pc.addTrack(track, this._mic);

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
      dc.onmessage = (ev) => this._onMessage(ev.data);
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
      if (this.opts.greet) this._send({ type: 'response.create' });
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

    // Barge-in: stop generation, cut the assistant item to what Leo
    // actually heard, and silence buffered remote audio until next reply.
    interrupt() {
      if (!this._activeResponseId && this.state !== 'speaking') return false;
      if (this.state === 'speaking' && this._assistantItemId && this._speakingSince != null) {
        this._send({ type: 'conversation.item.truncate',
          item_id: this._assistantItemId, content_index: 0,
          audio_end_ms: Math.max(0, this._now() - this._speakingSince) });
      }
      this._send(this._activeResponseId
        ? { type: 'response.cancel', response_id: this._activeResponseId }
        : { type: 'response.cancel' });
      if (this._audio) this._audio.muted = true; // clear buffered speech
      this._activeResponseId = null; this._speakingSince = null;
      this._asstPartial = '';
      this._setState('listening');
      return true;
    }

    sendText(text, opts) {
      const clean = String(text || '').trim().slice(0, 4000);
      if (!clean || !this.connected) return false;
      this._send({ type: 'conversation.item.create', item: {
        type: 'message', role: 'user',
        content: [{ type: 'input_text', text: clean }] } });
      this._pushHistory({ role: 'user', content: clean });
      if (!opts || opts.respond !== false) {
        this._setState('thinking');
        this._send({ type: 'response.create' });
      }
      return true;
    }

    injectContext(text) {
      const clean = String(text || '').trim();
      if (!clean) return false;
      this._pushHistory({ role: 'system', content: clean.slice(0, HISTORY_MAX_CHARS) });
      if (this.connected) this._send(buildHistoryItems(
        [{ role: 'system', content: clean }])[0]);
      return true;
    }

    setMuted(muted) {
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
        case 'speech_started':
          this.interrupt(); // no-op unless Jarvis was speaking
          this._userPartial = '';
          this._setState('listening');
          break;
        case 'speech_stopped':
        case 'committed':
          this._setState('thinking');
          break;
        case 'user_transcript': {
          if (p.done) {
            // Dedup: a repeated 'completed' for the same item (reconnect
            // replay / server retry) must not duplicate chat + journal.
            if (p.itemId && this._seenUserDone.has(p.itemId)) break;
            if (p.itemId) this._seenUserDone.add(p.itemId);
            const text = (p.text || this._userPartial).trim();
            this._userPartial = '';
            if (text) {
              this._pushHistory({ role: 'user', content: text });
              this._call(this.opts.onUserTranscript, text,
                { delta: '', done: true, itemId: p.itemId });
            }
          } else {
            if (p.itemId && this._seenUserDone.has(p.itemId)) break;
            this._userPartial += p.delta;
            this._call(this.opts.onUserTranscript, this._userPartial,
              { delta: p.delta, done: false, itemId: p.itemId });
          }
          break;
        }
        case 'response_created':
          this._activeResponseId = p.responseId;
          this._assistantItemId = null;
          this._asstPartial = ''; this._speakingSince = null;
          if (this._audio) this._audio.muted = false;
          if (this.state !== 'speaking') this._setState('thinking');
          break;
        case 'assistant_transcript': {
          if (p.itemId) this._assistantItemId = p.itemId;
          if (p.responseId) this._activeResponseId = p.responseId;
          if (p.done) {
            const dedupKey = p.itemId || p.responseId;
            if (dedupKey && this._seenAsstDone.has(dedupKey)) break;
            if (dedupKey) this._seenAsstDone.add(dedupKey);
            const text = (p.text || this._asstPartial).trim();
            this._asstPartial = '';
            if (text) {
              this._pushHistory({ role: 'assistant', content: text });
              this._call(this.opts.onAssistantTranscript, text,
                { delta: '', done: true, itemId: p.itemId, responseId: p.responseId });
            }
          } else {
            if (this._speakingSince == null) this._speakingSince = this._now();
            this._asstPartial += p.delta;
            this._setState('speaking');
            this._call(this.opts.onAssistantTranscript, this._asstPartial,
              { delta: p.delta, done: false, itemId: p.itemId, responseId: p.responseId });
          }
          break;
        }
        case 'response_done':
          this._activeResponseId = null; this._speakingSince = null;
          if (p.error) {
            const e = new Error(p.error.message || 'Realtime response failed.');
            e.code = p.error.code; this._fail(e, false);
          }
          if (!this._closed) this._setState('listening');
          break;
        case 'error': {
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
      if (this._disconnectTimer) { clearTimeout(this._disconnectTimer); this._disconnectTimer = null; }
      try { if (this._dc) this._dc.close(); } catch {}
      try { if (this._pc) this._pc.close(); } catch {}
      this._dc = null; this._pc = null;
      this._activeResponseId = null; this._speakingSince = null;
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
    withAccentSteer, RealtimeVoiceClient };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisRealtime = api;
})(typeof window !== 'undefined' ? window : globalThis);
