// How loud the two voices are right now, for the light only. It listens to a
// copy: nothing here is connected to the speakers, so it can never mute, delay
// or change what is heard, and nothing is kept or sent.
(function (global) {
  'use strict';
  const RATE = 16000, SIZE = 256, STEP = 640; // 25 readings a second
  const window_ = Float32Array.from({ length: SIZE }, (_, i) => .42 - .5 * Math.cos(2 * Math.PI * i / SIZE) + .08 * Math.cos(4 * Math.PI * i / SIZE));
  // Loudness per frequency, 0 to 255, on the scale that browsers use.
  function spectrum(samples, at) {
    const re = new Float32Array(SIZE), im = new Float32Array(SIZE);
    for (let i = 0, j = 0; i < SIZE; i++) { re[j] = (samples[at + i] || 0) * window_[i]; let bit = SIZE >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; }
    for (let len = 2; len <= SIZE; len <<= 1) {
      const a = -2 * Math.PI / len, half = len >> 1;
      for (let k = 0; k < half; k++) { const c = Math.cos(a * k), s = Math.sin(a * k);
        for (let i = k; i < SIZE; i += len) { const q = i + half, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[i] - x; im[q] = im[i] - y; re[i] += x; im[i] += y; } }
    }
    const out = new Uint8Array(SIZE / 2);
    for (let i = 0; i < out.length; i++) { const db = 20 * Math.log10(Math.hypot(re[i], im[i]) / SIZE + 1e-9); out[i] = Math.max(0, Math.min(255, 255 * (db + 100) / 70)); }
    return out;
  }
  // A spoken reply, read once before it plays.
  function envelope(samples, bandsFrom) {
    const out = []; for (let at = 0; at < samples.length; at += STEP) out.push(bandsFrom(spectrum(samples, at), RATE, SIZE)); return out;
  }
  // The Mac's own voice cannot be read, so the light follows the rhythm of speech, not the sound.
  function rhythm(t) { return Math.max(0, .34 + .30 * Math.sin(t * 13.1) * Math.sin(t * 4.7 + 1) + .16 * Math.sin(t * 21)) * (Math.sin(t * 1.7) > -.8 ? 1 : .15); }

  function create(options) {
    const o = options, Context = o.Context, Offline = o.Offline, bandsFrom = o.bandsFrom; let clip = null, context = null;
    const taps = {}; // voice and ear: {stream, source, analyser, data}
    async function follow(el, bytes) {
      const mine = clip = { el, readings: null };
      try { const audio = await new Offline(1, 1, RATE).decodeAudioData(bytes.slice(0)); if (clip === mine) mine.readings = envelope(audio.getChannelData(0), bandsFrom); } catch { /* the light falls back to the rhythm */ }
    }
    function drop(kind) { const t = taps[kind]; if (!t) return; try { t.source.disconnect(); } catch { /* already gone */ } delete taps[kind]; if (!taps.voice && !taps.ear && context) { const c = context; context = null; c.close?.().catch(() => {}); } }
    function tap(kind, stream) {
      if (taps[kind]?.stream === stream) return taps[kind]; drop(kind); if (!stream?.getAudioTracks?.().length) return null;
      try { context = context || new Context(); const source = context.createMediaStreamSource(stream), analyser = context.createAnalyser(); analyser.fftSize = 512; analyser.smoothingTimeConstant = .5; source.connect(analyser);
        return taps[kind] = { stream, source, analyser, data: new Uint8Array(analyser.frequencyBinCount) }; } catch { return null; }
    }
    function live(kind, stream) { const t = stream && tap(kind, stream); if (!t) { drop(kind); return null; } t.analyser.getByteFrequencyData(t.data); return bandsFrom(t.data, context.sampleRate, t.analyser.fftSize); }
    // streams: {voice, ear}, the ones open at this moment, or nothing.
    function now(state, streams, t) {
      const s = streams || {}; if (state !== 'speaking') drop('voice'); if (state !== 'listening') drop('ear');
      if (state === 'listening') { const r = live('ear', s.ear); return { voice: 0, ear: r ? r.level : 0, bands: null }; }
      if (state !== 'speaking') return { voice: 0, ear: 0, bands: null };
      if (clip?.readings && !clip.el.paused && !clip.el.ended) { const r = clip.readings[Math.floor(clip.el.currentTime * RATE / STEP)]; return { voice: r ? r.level : 0, ear: 0, bands: r ? r.bands : null }; }
      if (clip && clip.el.paused && !clip.el.ended && clip.el.currentTime > 0) return { voice: 0, ear: 0, bands: null };
      const r = live('voice', s.voice); if (r) return { voice: r.level, ear: 0, bands: r.bands };
      const v = rhythm(t); return { voice: v, ear: 0, bands: [.9, .8, .7, .5, .55, .35, .3, .2].map((x, i) => v * x * (.7 + .3 * Math.sin(t * (5 + i)))) };
    }
    return { follow, now, end: el => { if (clip?.el === el) clip = null; }, close: () => { drop('voice'); drop('ear'); } };
  }
  const api = { RATE, SIZE, STEP, spectrum, envelope, rhythm, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisLoudness = api;
})(typeof window !== 'undefined' ? window : globalThis);
