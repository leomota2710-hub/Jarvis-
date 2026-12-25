// "JARVIS": called by name. While it waits, the microphone is read on this Mac
// only (wakeword/): nothing is recorded, sent or paid for until the name is heard.
// Gate, Request, spokenOnly and saysGoodbye are pure; createListener owns the
// microphone while it waits, and app.js decides when it should.
(function (global) {
  'use strict';
  const RATE = 16000, STEP = 1280, MS = STEP / RATE * 1000; // 80 ms a frame
  const frames = ms => Math.round(ms / MS);
  const loudness = f => { let s = 0; for (const v of f) s += v * v; return Math.sqrt(s / (f.length || 1)); };

  // Lets sound through only while there is some, so a quiet room costs almost
  // nothing. The moment before it opened goes along: the name starts softly.
  class Gate {
    constructor() { this.floor = 0.002; this.before = []; this.open = 0; }
    push(frame) {
      const level = loudness(frame);
      this.floor += (level - this.floor) * (level < this.floor ? 0.2 : 0.004);
      const loud = level > Math.max(0.0015, this.floor * 2);
      if (loud) this.open = frames(1100);
      else if (this.open) this.open--;
      if (loud || this.open) { const out = [...this.before, frame]; this.before = []; return out; }
      this.before.push(frame); if (this.before.length > frames(650)) this.before.shift();
      return [];
    }
  }

  // What is said right after the name, in the same breath: "Jarvis, how was my run?"
  // push() returns undefined while it goes on, null when only the name was said,
  // or the frames of the whole sentence, name included.
  class Request {
    constructor(recent = [], floor = 0.002) {
      this.frames = recent.slice(-frames(1300)); this.floor = floor; this.seen = 0; this.voiced = 0; this.quiet = 0;
      this.peak = Math.max(0, ...this.frames.map(loudness));
    }
    push(frame) {
      const level = loudness(frame); this.frames.push(frame); this.seen++; this.peak = Math.max(this.peak, level);
      const loud = level > Math.max(0.003, this.floor * 2.5, this.peak * 0.12);
      if (this.seen > 2 && loud) this.voiced++; // the first two may be the end of the name
      this.quiet = loud ? 0 : this.quiet + 1;
      if (this.voiced < 3) return this.seen >= frames(1200) && this.quiet >= 2 || this.seen >= frames(2400) ? null : undefined;
      return this.quiet >= frames(900) || this.seen >= frames(20000) ? this.frames : undefined;
    }
  }

  // 16 kHz frames to one 24 kHz 16-bit chunk, the format the transcription uses.
  function toPcm24(list) {
    const all = new Float32Array(list.reduce((n, f) => n + f.length, 0)); let at = 0;
    for (const f of list) { all.set(f, at); at += f.length; }
    const out = new Uint8Array(Math.floor(all.length * 1.5) * 2), view = new DataView(out.buffer);
    for (let i = 0; i < out.length / 2; i++) {
      const p = i / 1.5, a = Math.floor(p), v = all[a] + ((all[a + 1] ?? all[a]) - all[a]) * (p - a);
      view.setInt16(i * 2, Math.max(-1, Math.min(1, v)) * 32767, true);
    }
    return out;
  }

  const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const NAME = '(?:jarvis|jarves|javis|djarvis|charvis|jarvi)';
  const CALL = new RegExp('^(?:(?:hey|ei|oi|ola|ok|okay|hello|e ai|fala|ah|o) )?' + NAME + '$');
  // True when the words are only a call, with no request in them.
  const spokenOnly = text => { const t = plain(text); return !t || CALL.test(t); };

  // The transcription is a second opinion on whether he was called at all. It
  // writes the name in many ways, so anything near it will do.
  const named = text => plain(text).split(' ').some(w => /^(?:d?j|ch|sh|x|g|z|tch)[aeiou]h?[rl]?[vbf]\w{0,4}$|^(?:jar|char|djar|xar|shar)\w{0,5}$|arv[ie]s$/.test(w));

  // "That's all, thank you": the conversation is over. Whole phrases only, so
  // "thank you, and what about tomorrow?" goes on.
  const POLITE = '(?:' + NAME + '|sir|please|por favor|por hoje|por agora|por enquanto|for now|for today|obrigado|obrigada|valeu|thanks|thank you|very much|muito|ok|okay|ta|ta bom|beleza|certo|great|perfeito|perfect|good|entao|then)';
  const BYE = '(?:(?:e |era )?(?:so|somente) isso|isso e tudo|e tudo|mais nada|nada mais|that s all|that is all|that ll be all|that will be all|nothing else|we re done|pode descansar|pode ir|ate logo|ate mais|ate depois|ate amanha|tchau|tchau tchau|bye|bye bye|goodbye|see you later|you can go|dismissed|encerra(?:r)? a conversa|end the conversation|stop listening|para de ouvir|pare de ouvir)';
  const OVER = new RegExp('^(?:' + POLITE + ' )*' + BYE + '(?: (?:' + POLITE + '|' + BYE + '))*$');
  const saysGoodbye = text => OVER.test(plain(text));

  // Prefer the Mac's own microphone: opening the one in Bluetooth headphones
  // makes macOS drop their sound quality for as long as it is open.
  function builtIn(devices) {
    const mics = (devices || []).filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default');
    return mics.find(d => /built-?in|macbook|imac|interno|integrado/i.test(d.label))?.deviceId || '';
  }

  // o: api {start, sound, stop, onEvent}, media, Context, allowed() -> bool,
  //    onState(state), onHeard(score) -> true to take the request that follows,
  //    onRequest(frames | null).
  // States: off, starting, waiting, hearing, unavailable.
  function createListener(o) {
    let state = 'off', wanted = false, turn = 0, stream = null, ctx = null, node = null, gate = null, request = null, recent = [], sensitivity = 'normal', retryAt = 0;
    const now = o.now || (() => Date.now());
    const set = s => { if (s !== state) { state = s; o.onState?.(s); } };
    function release() {
      turn++;
      if (node) node.onaudioprocess = null;
      stream?.getTracks().forEach(t => t.stop()); ctx?.close().catch(() => {});
      stream = ctx = node = gate = request = null; recent = [];
      o.api.stop();
    }
    async function start() {
      const mine = ++turn; set('starting');
      const gone = () => mine !== turn;
      let s = null;
      try {
        if (!await o.allowed()) throw new Error('The microphone is not allowed');
        const ready = await o.api.start({ sensitivity });
        if (gone()) return;
        if (!ready?.ok) throw new Error('The listener did not start');
        const id = builtIn(await o.media.enumerateDevices().catch(() => []));
        if (gone()) return;
        s = await o.media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: true, ...(id ? { deviceId: { ideal: id } } : {}) } });
        if (gone()) { s.getTracks().forEach(t => t.stop()); return; }
        stream = s; gate = new Gate();
        ctx = new o.Context({ sampleRate: RATE }); node = ctx.createScriptProcessor(1024, 1, 1);
        let part = new Float32Array(STEP), filled = 0;
        node.onaudioprocess = e => {
          const sound = e.inputBuffer.getChannelData(0);
          for (let i = 0; i < sound.length;) {
            const n = Math.min(STEP - filled, sound.length - i);
            part.set(sound.subarray(i, i + n), filled); filled += n; i += n;
            if (filled === STEP) { const frame = part; part = new Float32Array(STEP); filled = 0; hear(frame); if (gone()) return; }
          }
        };
        // Unplugged, or taken away by the system: try again by itself.
        s.getAudioTracks()[0]?.addEventListener?.('ended', () => { if (!gone()) { release(); set('off'); } });
        ctx.createMediaStreamSource(s).connect(node); node.connect(ctx.destination);
        set('waiting');
      } catch (err) {
        if (gone()) return;
        release(); retryAt = now() + 15000; set('unavailable');
        console.warn('Cannot wait for the name:', err && err.message);
      }
    }
    function hear(frame) {
      if (request) {
        const said = request.push(frame);
        if (said !== undefined) { release(); set('off'); o.onRequest(said); }
        return;
      }
      recent.push(frame); if (recent.length > frames(1500)) recent.shift();
      const out = gate.push(frame);
      if (!out.length) return;
      const all = new Float32Array(out.length * STEP); out.forEach((f, i) => all.set(f, i * STEP));
      o.api.sound(all);
    }
    o.api.onEvent(ev => {
      if (ev?.type === 'stopped' && (state === 'waiting' || state === 'hearing')) { release(); retryAt = now() + 5000; set('off'); return; }
      if (ev?.type !== 'heard' || state !== 'waiting' || !wanted) return;
      if (o.onHeard(ev.score) !== true) return;
      request = new Request(recent, gate.floor); set('hearing');
    });
    return {
      get state() { return state; },
      // Called often with what should be true now; does something only on a change.
      want(on, options = {}) {
        const changed = options.sensitivity && options.sensitivity !== sensitivity;
        if (changed) sensitivity = options.sensitivity;
        wanted = !!on;
        if (state === 'hearing') return; // the request is being heard: let it end
        if (!wanted || changed) { if (state !== 'off') { release(); set('off'); } retryAt = 0; if (!wanted) return; }
        if ((state === 'off' || state === 'unavailable') && now() >= retryAt) void start();
      },
      // He tapped a button instead: forget the request that was being heard.
      cancel() { if (state !== 'off') { release(); set('off'); } }
    };
  }

  const api = { RATE, STEP, MS, Gate, Request, toPcm24, spokenOnly, named, saysGoodbye, builtIn, createListener };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisWakeWord = api;
})(typeof window !== 'undefined' ? window : globalThis);
