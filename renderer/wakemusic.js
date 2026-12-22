// Jarvis wake music: an original ambient piece generated live with
// WebAudio oscillators — no audio file, no sampled or copyrighted
// track, nothing to license for Leo's recordings. A slow mystic
// swell (low drone + minor-add9 pad + sparse bell arpeggio) under
// the "Rise, Jarvis" ritual, ducked beneath speech, fading out on
// its own or on good-night / showcase exit. Pure schedule/settings
// logic is testable in Node; the player only touches WebAudio.
(function (global) {
  'use strict';

  const DEFAULT_VOLUME = 35; // percent; present, never over the voice
  const DURATION_SECONDS = 16;
  const DUCK_FACTOR = 0.22; // music level while Jarvis speaks

  // Settings normalisation: only an explicit false turns music off
  // (same rule as formalPersona/greatMen); volume clamps to 0-100,
  // corrupt values fall back to the default rather than blasting.
  function normalizeWakeMusic(raw) {
    const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    let volume = (src.volume === null || src.volume === undefined ||
      src.volume === '' || typeof src.volume === 'boolean') ? NaN : Number(src.volume);
    if (!Number.isFinite(volume)) volume = DEFAULT_VOLUME;
    volume = Math.min(100, Math.max(0, Math.round(volume)));
    return { enabled: src.enabled !== false, volume };
  }

  // Percent -> master gain. Capped well below 1: this is a bed
  // under a voice, and 100% must still be recording-safe.
  function gainForVolume(volume) {
    const v = normalizeWakeMusic({ volume }).volume / 100;
    return Math.round(v * 0.5 * 1000) / 1000;
  }

  // The composition, as data: frequencies in Hz, start/duration in
  // seconds from the first note. Original voicing in D minor add9:
  // drone D2/A2, pad D3-F3-A3-E4, bells D5-A4-F4-E4-A4-D5 rising
  // like something waking on a mountain. Every note ends by
  // DURATION_SECONDS so the piece can never drone on forever.
  const NOTES = [
    // drone
    { freq: 73.42, start: 0, dur: 15, type: 'sine', gain: 0.50, attack: 2.5 },
    { freq: 110.00, start: 0.4, dur: 14.4, type: 'sine', gain: 0.28, attack: 3 },
    // pad
    { freq: 146.83, start: 0.8, dur: 13.5, type: 'triangle', gain: 0.20, attack: 3.5 },
    { freq: 174.61, start: 1.6, dur: 12.5, type: 'triangle', gain: 0.16, attack: 3.5 },
    { freq: 220.00, start: 2.4, dur: 11.5, type: 'triangle', gain: 0.15, attack: 3.5 },
    { freq: 329.63, start: 3.6, dur: 10.2, type: 'sine', gain: 0.10, attack: 4 },
    // bells (sparse, quiet, long decay via envelope)
    { freq: 587.33, start: 1.2, dur: 4.5, type: 'sine', gain: 0.14, attack: 0.02 },
    { freq: 440.00, start: 3.0, dur: 4.5, type: 'sine', gain: 0.12, attack: 0.02 },
    { freq: 349.23, start: 4.8, dur: 4.5, type: 'sine', gain: 0.11, attack: 0.02 },
    { freq: 329.63, start: 6.6, dur: 4.5, type: 'sine', gain: 0.11, attack: 0.02 },
    { freq: 440.00, start: 8.6, dur: 5, type: 'sine', gain: 0.12, attack: 0.02 },
    { freq: 587.33, start: 10.8, dur: 5, type: 'sine', gain: 0.13, attack: 0.02 }
  ];

  function schedule() {
    // Defensive copy: callers must not mutate the composition.
    return NOTES.map(n => ({ ...n }));
  }

  // Should the wake ritual start music? Only the wake command,
  // only when enabled and audible. Good-night/exit stop it instead.
  function shouldPlay(cmdType, settings) {
    const s = normalizeWakeMusic(settings);
    return cmdType === 'wake' && s.enabled && s.volume > 0;
  }
  function shouldStop(cmdType) {
    return cmdType === 'goodnight' || cmdType === 'exit';
  }

  // ---------- player (browser only; inert in Node) ----------
  function createPlayer(env) {
    const host = env || global;
    let ctx = null, master = null, nodes = [], playing = false, fading = false;
    let baseGain = gainForVolume(DEFAULT_VOLUME), duckCount = 0;
    let stopTimer = null, generation = 0;

    function targetGain() { return duckCount > 0 ? baseGain * DUCK_FACTOR : baseGain; }
    function applyGain(rampSeconds) {
      if (!ctx || !master || (!playing && !fading)) return;
      const t = ctx.currentTime;
      try {
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(master.gain.value, t);
        master.gain.linearRampToValueAtTime(targetGain(), t + (rampSeconds || 0.4));
      } catch { /* a closing context must never break the ritual */ }
    }
    function teardown() {
      if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
      for (const n of nodes) {
        try { n.osc.stop(); } catch {}
        try { n.osc.disconnect(); } catch {}
        try { n.gain.disconnect(); } catch {}
      }
      nodes = []; playing = false; fading = false;
      // duckCount survives: speech/mic may still own a duck when
      // the piece ends or restarts; owners release it themselves.
    }
    // Returns true only if music actually started; autoplay-policy
    // or missing WebAudio failures are silent here and honest in
    // the return value — callers never claim music they did not hear.
    async function play(settings) {
      const s = normalizeWakeMusic(settings);
      const gen = ++generation; // any play() call invalidates pending ones
      if (!s.enabled || s.volume <= 0) {
        // Disabled/silent play is an instruction to be quiet:
        // cancel a pending start and fade anything playing.
        if (playing) stop(0.4);
        return false;
      }
      const AC = host.AudioContext || host.webkitAudioContext;
      if (!AC) return false;
      try {
        if (!ctx || !master || ctx.state === 'closed') {
          ctx = new AC();
          if (ctx.state === 'closed') ctx = new AC(); // born-closed: retry once
          master = ctx.createGain();
          // Gentle low-pass keeps it warm and mystic, not fizzy,
          // and keeps laptop speakers from rattling on camera.
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass'; filter.frequency.value = 2400;
          master.connect(filter); filter.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') {
          // Bounded wait: a hung resume must not start music
          // minutes later on Leo's next unrelated click.
          await Promise.race([ctx.resume(),
            new Promise(r => setTimeout(r, 3000))]);
        }
        if (gen !== generation) return false; // stopped while resuming
        if (ctx.state !== 'running') return false;
        teardown(); // restart cleanly if Rise is said twice
        baseGain = gainForVolume(s.volume);
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(0, ctx.currentTime);
        // Ramp to the (possibly ducked) target: if Jarvis is
        // already speaking, the greeting keeps its quiet bed.
        master.gain.linearRampToValueAtTime(targetGain(), ctx.currentTime + 1.2);
        const t0 = ctx.currentTime + 0.05;
        for (const note of NOTES) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = note.type; osc.frequency.value = note.freq;
          const start = t0 + note.start, end = start + note.dur;
          g.gain.setValueAtTime(0, start);
          g.gain.linearRampToValueAtTime(note.gain, start + note.attack);
          // Long release to silence: the last seconds are a fade,
          // not a cut — important on a recording.
          g.gain.setValueAtTime(note.gain, Math.max(start + note.attack, end - 3.5));
          g.gain.linearRampToValueAtTime(0, end);
          osc.connect(g); g.connect(master);
          osc.start(start); osc.stop(end + 0.1);
          nodes.push({ osc, gain: g });
        }
        playing = true;
        stopTimer = setTimeout(teardown, (DURATION_SECONDS + 1) * 1000);
        return true;
      } catch { if (gen === generation) teardown(); return false; }
    }
    function stop(fadeSeconds) {
      generation++; // cancel any pending play() still resuming
      if (fading) return; // second stop must not chop the fade
      if (!playing || !ctx || !master) { teardown(); return; }
      const fade = Math.min(4, Math.max(0.1, Number(fadeSeconds) || 1.5));
      playing = false; fading = true;
      try {
        const t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(master.gain.value, t);
        master.gain.linearRampToValueAtTime(0, t + fade);
      } catch {}
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = setTimeout(teardown, fade * 1000 + 150);
    }
    function setVolume(volume) {
      if (volume === null || volume === undefined || volume === '' ||
          typeof volume === 'boolean' ||
          !Number.isFinite(Number(volume))) return; // no-op, not reset
      baseGain = gainForVolume(volume);
      if (playing) applyGain(0.25);
    }
    // Refcounted: speech, classic recording and a realtime session
    // can each hold a duck; music rises only when all release.
    function duck(on) {
      duckCount = Math.max(0, duckCount + (on ? 1 : -1));
      if (playing) applyGain(on ? 0.25 : 0.8);
    }
    return { play, stop, setVolume, duck,
      isPlaying: () => playing, isFading: () => fading };
  }

  // Opening is independent of the wake ritual. Do not retry on unrelated
  // gestures; show a dedicated retry button when the environment blocks audio.
  function createOpeningStarter(player,getSettings) {
    let started=false;
    return async function start(){
      if(started)return 'already';
      started=true;
      const settings=normalizeWakeMusic(getSettings());
      if(!settings.enabled||!settings.volume)return 'disabled';
      try{return player && await player.play(settings)?'playing':'blocked';}
      catch{return 'blocked';}
    };
  }

  const api = {
    DEFAULT_VOLUME, DURATION_SECONDS, DUCK_FACTOR,
    normalizeWakeMusic, gainForVolume, schedule, shouldPlay, shouldStop,
    createPlayer, createOpeningStarter
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisWakeMusic = api;
})(typeof window !== 'undefined' ? window : globalThis);
