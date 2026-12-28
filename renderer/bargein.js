// Being spoken over. The Ear decides, from the microphone's level alone, when
// someone starts and stops talking; judge() then decides, from the words, what it
// was: JARVIS's own voice from the speakers, "aham", "stop", or something to answer.
// Pure logic: app.js owns the microphone and the playback.
(function (global) {
  'use strict';
  const RATE = 24000, FRAME = 2048, MS = FRAME / RATE * 1000; // about 85 ms a frame
  // 1.8 s of silence end his sentence: a natural pause must not cut it in half.
  const START = 3, SILENCE_MS = 1800, SILENCE = Math.round(SILENCE_MS / MS), LONGEST = Math.round(30000 / MS), KEEP = 8;
  // The reply is paused the moment a voice is noticed, so what leaks from the speakers ends
  // with it. A voice that goes on longer than this is probably a person. It is a hint, never
  // the proof: the words have to say so too, and otherwise he is asked to say it again.
  // First value, to be checked against the times measured on his Mac (voicetimes.js).
  const PERSON_MS = 800, STRICTEST = 1.6 * 1.6;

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
        const job = this.job = { playing, onStart, owner, clock: null, done: clip => { clearTimeout(job.clock); resolve(clip); }, limit: timeoutMs ? Math.max(1, Math.round(timeoutMs / MS)) : 0, seen: 0, base: null, hot: 0, frames: null, quiet: 0, peak: 0, run: 0, still: 0, after: 0 };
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
    // After a false alarm, ask for a clearer voice, up to a point: he must always be able to
    // cut in. It is about the speakers, so it does not apply in silence, and it ends when he speaks.
    stricter() { this.strict = Math.min(STRICTEST, this.strict * 1.6); }
    heardHim() { this.strict = 1; }
    push(frame) {
      const level = loudness(frame), j = this.job;
      this.recent.push(toPcm(frame)); if (this.recent.length > KEEP) this.recent.shift();
      if (!j) return;
      if (j.frames) {
        j.frames.push(this.recent.at(-1)); j.peak = Math.max(j.peak, level);
        this.watch(j, this.stallMs);
        // The longest stretch of voice, not the sum of separate noises. Three quiet frames end it.
        if (level >= Math.max(0.01, j.peak * 0.15)) { j.run++; j.still = 0; } else if (++j.still > 3) j.run = 0;
        j.after = Math.max(j.after, j.run); j.frames.after = Math.round(j.after * MS);
        j.quiet = level < Math.max(0.006, j.peak * 0.15) ? j.quiet + 1 : 0;
        if (j.quiet >= SILENCE || j.frames.length >= LONGEST) { this.job = null; j.done(j.frames); }
        return;
      }
      j.seen++;
      const need = Math.max(j.playing ? 0.02 : 0.01, (j.base || 0) * 3) * (j.playing ? this.strict : 1);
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

  // After an interruption JARVIS goes back to what he was saying only when told to.
  const RESUME = only('(?:pode |por favor )?(?:continua|continue|continuar|segue|seguir|prossiga|prosseguir|retoma|retome|retomar|termina|termine|terminar)|(?:pode )?volta(?:r)?|(?:volta|continua|continue|retoma) (?:de )?onde (?:voce )?(?:parou|estava)|(?:o )?que (?:voce )?(?:estava|tava) (?:dizendo|falando)|go on|carry on|keep going|resume|go back|continue where you (?:left off|stopped)|' + NAME);
  const resumes = text => { const t = plain(text); return !ONLY_NAME.test(t) && RESUME.test(t); };

  // The part of a text that was audible around one moment: only that can come back as echo.
  function around(text, at, { before = 120, after = 45 } = {}) {
    const all = String(text || ''), end = Math.min(all.length, Math.max(0, Math.round(at) + after)), from = Math.max(0, Math.round(at) - before);
    if (from >= end) return '';
    return all.slice(from && all.indexOf(' ', from) >= 0 ? Math.min(end, all.indexOf(' ', from)) : from, end).trim();
  }

  // spoken: what was audible. after: for how long the voice went on once JARVIS was
  // silent, in ms, when that is known. asking: he is waiting for an answer, so
  // "sim" and "não" are answers. Returns echo | unsure | empty | continue | stop | request.
  // unsure: it may be his own voice or a person using the same words. Nothing is answered
  // and nothing is thrown away as certain: he is asked, on the screen, to say it again.
  function judge(text, { spoken = '', asking = false, after = 0 } = {}) {
    const t = plain(text);
    if (!t) return 'empty';
    if (!ONLY_NAME.test(t) && ONLY_STOP.test(t)) return asking && /^(?:nao|cancela|cancel|esquece|deixa pra la|never mind)$/.test(t) ? 'request' : 'stop';
    const said = ' ' + plain(spoken) + ' ', words = t.split(' ');
    if (/^(?:ei |hey |oi )?jarvis$/.test(t)) return 'request';
    if (!asking && ONLY_GO.test(t)) return 'continue';
    if (said.length <= 2) return 'request';
    const long = after >= PERSON_MS;
    // Nothing but what was playing. Short: a leak. One or two words, or a long voice: no way to know.
    if (said.includes(' ' + t + ' ')) return words.length >= 3 && !long ? 'echo' : 'unsure';
    let pairs = 0;
    for (let i = 1; i < words.length; i++) if (said.includes(' ' + words[i - 1] + ' ' + words[i] + ' ')) pairs++;
    // Mostly what was playing, with something of its own: a leak heard badly, or his question.
    // Only the two signs together, new words and a voice that went on, make it a person.
    if (words.length >= 3 && pairs / (words.length - 1) >= 0.6) return long ? 'request' : 'unsure';
    return 'request';
  }
  const dropsRest = text => DROP.test(plain(text));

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
      'Answer what he says now, and stop there. Do not go back to it by yourself, and never after he told you to stop. ' +
      'If he asks you to continue, go on from there without repeating what he already heard. If he only made a sound of agreement or noise, simply carry on from there.';
  }

  const api = { RATE, FRAME, MS, SILENCE_MS, PERSON_MS, STRICTEST, Ear, judge, dropsRest, resumes, around, unheard, resumeNote };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisBargeIn = api;
})(typeof window !== 'undefined' ? window : globalThis);
