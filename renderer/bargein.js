// Being spoken over. The Ear decides, from the microphone's level alone, when
// someone starts and stops talking; judge() then decides, from the words, what it
// was: JARVIS's own voice from the speakers, "aham", "stop", or something to answer.
// Pure logic: app.js owns the microphone and the playback.
(function (global) {
  'use strict';
  const RATE = 24000, FRAME = 2048, MS = FRAME / RATE * 1000; // about 85 ms a frame
  const START = 3, SILENCE = Math.round(1300 / MS), LONGEST = Math.round(30000 / MS), KEEP = 8;

  const loudness = f => { let s = 0; for (const v of f) s += v * v; return Math.sqrt(s / (f.length || 1)); };
  function toPcm(frame) {
    const out = new Uint8Array(frame.length * 2), view = new DataView(out.buffer);
    frame.forEach((v, i) => view.setInt16(i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
    return out;
  }

  // push(frame) for every microphone frame. listen() resolves with the recorded
  // speech (16-bit chunks) or null when nobody spoke, or it was cancelled.
  // Frames count the time. A clock stands behind them, because a microphone that
  // stops sending frames would otherwise leave the wait open for ever.
  class Ear {
    constructor({ stallMs = 5000 } = {}) { this.stallMs = stallMs; this.job = null; this.recent = []; this.strict = 1; this.closed = false; }
    // playing: JARVIS is audible, so what the echo canceller lets through is
    // measured first and speech must stand clearly above it.
    listen({ playing = false, timeoutMs = 0, onStart, owner } = {}) {
      this.cancel();
      if (this.closed) return Promise.resolve(null);
      return new Promise(resolve => {
        const job = this.job = { playing, onStart, owner, clock: null, done: clip => { clearTimeout(job.clock); resolve(clip); }, limit: timeoutMs ? Math.max(1, Math.round(timeoutMs / MS)) : 0, seen: 0, base: null, hot: 0, frames: null, quiet: 0, peak: 0 };
        if (timeoutMs) this.watch(job, timeoutMs + MS);
      });
    }
    // Ends the wait if nothing moves it on: with what was recorded, or null.
    watch(job, ms) {
      clearTimeout(job.clock);
      job.clock = setTimeout(() => { if (this.job === job) { this.job = null; job.done(job.frames); } }, ms);
    }
    cancel(owner) {
      if (!this.job || (owner && this.job.owner !== owner)) return;
      const j = this.job; this.job = null; j.done(null);
    }
    close() { this.closed = true; this.cancel(); }
    // After a false alarm, ask for a clearer voice.
    stricter() { this.strict *= 1.6; }
    push(frame) {
      const level = loudness(frame), j = this.job;
      this.recent.push(toPcm(frame)); if (this.recent.length > KEEP) this.recent.shift();
      if (!j) return;
      if (j.frames) {
        j.frames.push(this.recent.at(-1)); j.peak = Math.max(j.peak, level);
        this.watch(j, this.stallMs);
        j.quiet = level < Math.max(0.006, j.peak * 0.15) ? j.quiet + 1 : 0;
        if (j.quiet >= SILENCE || j.frames.length >= LONGEST) { this.job = null; j.done(j.frames); }
        return;
      }
      j.seen++;
      const need = Math.max(j.playing ? 0.02 : 0.01, (j.base || 0) * 3) * this.strict;
      if (j.base === null) j.base = level;
      else if (level < need) j.base += (level - j.base) * (level < j.base ? 0.3 : 0.1);
      const settled = j.seen > (j.playing ? 5 : 1);
      j.hot = settled && level >= need ? j.hot + 1 : Math.max(0, j.hot - 1);
      if (j.hot >= START) { j.frames = this.recent.slice(); j.peak = level; this.watch(j, this.stallMs); if (j.onStart) j.onStart(); }
      // Someone may be starting to speak: the limit waits for the next frames.
      else if (j.limit && j.hot) this.watch(j, this.stallMs);
      else if (j.limit && !j.hot && j.seen >= j.limit) { this.job = null; j.done(null); }
    }
  }

  const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const only = words => new RegExp('^(?:(?:' + words + ')(?: |$))+$');
  const NAME = 'jarvis|por favor|please|ei|hey|agora|now|ai|cara|ta|ok|obrigado|obrigada|thanks';
  const STOP = 'para|pare|parar|pode parar|para de falar|pare de falar|chega|ja chega|ta bom chega|silencio|quieto|fica quieto|cala a boca|calado|cancela|nao precisa continuar|nao continua|deixa pra la|esquece|stop|stop it|stop talking|enough|that s enough|be quiet|quiet|shut up|never mind|cancel';
  const GO_ON = 'aham|ahan|uhum|uhu|hum|hm|hmm|mhm|ah|oh|sim|isso|certo|ok|okay|ta|ta bom|ta certo|entendi|sei|legal|beleza|boa|continua|continue|pode continuar|segue|pode seguir|vai|go on|carry on|keep going|yes|yeah|right|sure|i see|got it|haha|kk|kkk|kkkk';
  const ONLY_NAME = only(NAME), ONLY_STOP = only(STOP + '|' + NAME), ONLY_GO = only(GO_ON + '|' + NAME);
  // Said together with something else, these still mean: do not come back to it.
  const DROP = /\b(?:nao precisa (?:continuar|terminar|voltar)|nao (?:continua|continue|quero ouvir)|para (?:com )?(?:o|esse) (?:briefing|assunto)|muda(?:r)? de assunto|deixa (?:isso|esse|o briefing) (?:pra la|de lado)|don t (?:continue|go on)|change (?:the )?subject|forget (?:that|it|the briefing))\b/;

  // spoken: what JARVIS was saying. asking: he is waiting for an answer, so
  // "sim" and "não" are answers. Returns echo | empty | continue | stop | request.
  function judge(text, { spoken = '', asking = false } = {}) {
    const t = plain(text);
    if (!t) return 'empty';
    if (!ONLY_NAME.test(t) && ONLY_STOP.test(t)) return asking && /^(?:nao|cancela|cancel|esquece|deixa pra la|never mind)$/.test(t) ? 'request' : 'stop';
    const said = ' ' + plain(spoken) + ' ', words = t.split(' ');
    if (words.length >= 3 && said.length > 2) {
      let pairs = 0;
      for (let i = 1; i < words.length; i++) if (said.includes(' ' + words[i - 1] + ' ' + words[i] + ' ')) pairs++;
      if (pairs / (words.length - 1) >= 0.6) return 'echo';
    }
    if (/^(?:ei |hey |oi )?jarvis$/.test(t)) return 'request';
    if (!asking && ONLY_GO.test(t)) return 'continue';
    return 'request';
  }
  const dropsRest = text => DROP.test(plain(text));

  const bridge = lang => lang === 'pt' ? 'Voltando ao que eu dizia:' : 'As I was saying:';

  // Live voice: what was probably not heard, from the time it was playing.
  const CHARS_PER_SECOND = 15;
  function unheard(text, playedMs) {
    const all = String(text || '').trim(), at = Math.floor(Math.max(0, playedMs) / 1000 * CHARS_PER_SECOND);
    if (at >= all.length) return '';
    const cut = all.lastIndexOf(' ', at);
    return all.slice(cut > 0 ? cut + 1 : 0).trim();
  }
  function resumeNote(rest) {
    return 'User spoke over you, and you stopped. What you had not finished saying: "' + rest.slice(0, 1200) + '". ' +
      'Deal with what he says first. Then, if it still makes sense, go back to it in the same reply with a short bridge such as "' + bridge('en') + '", without repeating what he already heard. ' +
      'Do not go back if he told you to stop, changed the subject or is waiting for something else. If he only made a sound of agreement or noise, simply carry on from there.';
  }
  const ECHO_NOTE = 'That last input was your own voice picked up by the microphone, not User. Ignore it and carry on exactly from where you were, without mentioning it.';

  const api = { RATE, FRAME, MS, Ear, judge, dropsRest, bridge, unheard, resumeNote, ECHO_NOTE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisBargeIn = api;
})(typeof window !== 'undefined' ? window : globalThis);
