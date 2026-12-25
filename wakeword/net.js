'use strict';
// Hears the name "Jarvis" on this Mac, with no network and no dependency.
//   sound -> mel spectrogram -> speech embedding (Google, Apache 2.0) -> a small
//   classifier trained for this app (jarvis.json).
// Everything is streamed: 80 ms of sound costs one step, whatever came before.
// Where the files come from, and how they were made: README.md in this folder.
const fs = require('fs'), path = require('path');
const RATE = 16000, STEP = 1280, HOP = 160, WIN = 512, MELS = 32;

// Layers of the embedding, in order. conv: in, out, time size, frequency size.
const LAYERS = [
  ['conv', 1, 24, 3, 3], ['conv', 24, 24, 1, 3], ['conv', 24, 24, 3, 1], ['pool', 2],
  ['conv', 24, 48, 1, 3], ['conv', 48, 48, 3, 1], ['conv', 48, 48, 1, 3], ['conv', 48, 48, 3, 1], ['pool', 1],
  ['conv', 48, 72, 1, 3], ['conv', 72, 72, 3, 1], ['conv', 72, 72, 1, 3], ['conv', 72, 72, 3, 1], ['pool', 2],
  ['conv', 72, 96, 1, 3], ['conv', 96, 96, 3, 1], ['conv', 96, 96, 1, 3], ['conv', 96, 96, 3, 1], ['pool', 1],
  ['conv', 96, 96, 1, 3], ['conv', 96, 96, 3, 1], ['conv', 96, 96, 1, 3], ['conv', 96, 96, 3, 1], ['pool', 2],
  ['conv', 96, 96, 3, 1]
];
const FLOOR = -0.4, LEAK = 0.2;

// Each layer takes one row of time (bands x channels) and returns the row it can
// finish, or null while it still needs more sound.
class Conv {
  constructor([, cin, cout, kt, kf], weights, bias, last) {
    Object.assign(this, { cin, cout, kt, kf, weights, bias, last, rows: [] });
  }
  reset() { this.rows = []; }
  push(row) {
    const { cin, cout, kt, kf, weights, bias, last } = this, half = kf >> 1, span = kf * cin;
    const padded = new Float32Array(row.length + 2 * half * cin); // silence beyond the lowest and highest band
    padded.set(row, half * cin);
    this.rows.push(padded); if (this.rows.length > kt) this.rows.shift();
    if (this.rows.length < kt) return null;
    const bands = row.length / cin, out = new Float32Array(bands * cout), whole = span - span % 4;
    for (let f = 0; f < bands; f++) for (let o = 0, w = 0; o < cout; o++) {
      let sum = bias[o];
      for (let t = 0; t < kt; t++) {
        const r = this.rows[t]; let at = f * cin, a = 0, b = 0, c = 0, d = 0, i = 0;
        for (; i < whole; i += 4, at += 4, w += 4) {
          a += r[at] * weights[w]; b += r[at + 1] * weights[w + 1];
          c += r[at + 2] * weights[w + 2]; d += r[at + 3] * weights[w + 3];
        }
        for (; i < span; i++, at++, w++) a += r[at] * weights[w];
        sum += a + b + c + d;
      }
      out[f * cout + o] = last ? sum : Math.max(FLOOR, sum < 0 ? sum * LEAK : sum);
    }
    return out;
  }
}
class Pool {
  constructor(kt) { this.kt = kt; this.held = null; }
  reset() { this.held = null; }
  push(row, channels) {
    if (this.kt === 2 && !this.held) { this.held = row; return null; }
    const other = this.held || row; this.held = null;
    const bands = Math.floor(row.length / channels / 2), out = new Float32Array(bands * channels);
    for (let f = 0; f < bands; f++) for (let c = 0; c < channels; c++) {
      const a = 2 * f * channels + c, b = a + channels;
      out[f * channels + c] = Math.max(row[a], row[b], other[a], other[b]);
    }
    return out;
  }
}

// Power spectrum of a 512-sample window (radix-2 FFT).
const cos = new Float64Array(WIN / 2), sin = new Float64Array(WIN / 2), flip = new Uint16Array(WIN);
for (let i = 0; i < WIN / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / WIN); sin[i] = Math.sin(2 * Math.PI * i / WIN); }
for (let i = 0; i < WIN; i++) for (let b = 0, v = i; b < 9; b++, v >>= 1) flip[i] = flip[i] << 1 | v & 1;
const re = new Float64Array(WIN), im = new Float64Array(WIN);
function spectrum(samples, at, window) {
  for (let i = 0; i < WIN; i++) { re[flip[i]] = samples[at + i] * window[i]; im[i] = 0; }
  for (let size = 2; size <= WIN; size *= 2) {
    const half = size / 2, jump = WIN / size;
    for (let start = 0; start < WIN; start += size) for (let k = 0; k < half; k++) {
      const a = start + k, b = a + half, c = cos[k * jump], s = -sin[k * jump];
      const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}

class Embedder {
  constructor(file = path.join(__dirname, 'speech-embedding.bin')) {
    const raw = fs.readFileSync(file), all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    let at = 0; const take = n => all.subarray(at, at += n);
    this.layers = LAYERS.map((l, i) => l[0] === 'pool' ? new Pool(l[1])
      : new Conv(l, take(l[1] * l[2] * l[3] * l[4]), take(l[2]), i === LAYERS.length - 1));
    this.window = take(WIN); this.filters = take(MELS * (WIN / 2 + 1));
    if (at !== all.length) throw new Error('speech-embedding.bin has an unexpected size');
    this.reset();
  }
  reset() { this.tail = new Float32Array(0); for (const l of this.layers) l.reset(); }
  // samples: 16 kHz, -1 to 1. Returns the 96-number embeddings that became ready.
  push(samples) {
    const sound = new Float32Array(this.tail.length + samples.length), out = [];
    sound.set(this.tail); for (let i = 0; i < samples.length; i++) sound[this.tail.length + i] = samples[i] * 32767;
    let at = 0;
    for (; at + WIN <= sound.length; at += HOP) {
      spectrum(sound, at, this.window);
      const mel = new Float32Array(MELS), bins = WIN / 2 + 1;
      for (let m = 0; m < MELS; m++) {
        let e = 0; const f = m * bins;
        for (let b = 0; b < bins; b++) { const w = this.filters[f + b]; if (w) e += w * (re[b] * re[b] + im[b] * im[b]); }
        mel[m] = Math.log10(Math.max(1e-10, e)) + 2; // 10 log10(e) / 10 + 2
      }
      let row = mel, channels = 1;
      for (const layer of this.layers) {
        row = layer instanceof Pool ? layer.push(row, channels) : layer.push(row);
        if (!row) break;
        channels = layer.cout || channels;
      }
      if (row) out.push(row);
    }
    this.tail = sound.slice(at);
    return out;
  }
}

// The classifier: the last few embeddings in, the chance that the name was just said out.
class Classifier {
  constructor(model = JSON.parse(fs.readFileSync(path.join(__dirname, 'jarvis.json'), 'utf8'))) {
    const floats = s => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
    this.steps = model.steps; this.thresholds = model.thresholds;
    this.mean = floats(model.mean); this.scale = floats(model.scale);
    this.layers = model.layers.map(l => ({ out: l.out, weights: floats(l.weights), bias: floats(l.bias) }));
    this.reset();
  }
  reset() { this.seen = []; }
  push(embedding) {
    this.seen.push(embedding.map((v, i) => (v - this.mean[i]) * this.scale[i]));
    if (this.seen.length > this.steps) this.seen.shift();
    if (this.seen.length < this.steps) return 0;
    let x = new Float32Array(this.steps * embedding.length);
    this.seen.forEach((e, i) => x.set(e, i * embedding.length));
    this.layers.forEach((l, n) => {
      const y = new Float32Array(l.out);
      for (let o = 0; o < l.out; o++) {
        let sum = l.bias[o]; const at = o * x.length;
        for (let i = 0; i < x.length; i++) sum += x[i] * l.weights[at + i];
        y[o] = n < this.layers.length - 1 ? Math.max(0, sum) : sum;
      }
      x = y;
    });
    return 1 / (1 + Math.exp(-x[0]));
  }
}

// push(samples) returns { heard, score } for the sound given. One "Jarvis" is
// reported once: the next one counts after a second and a half.
class Detector {
  constructor(sensitivity = 'normal') {
    this.embedder = new Embedder(); this.classifier = new Classifier(); this.setSensitivity(sensitivity); this.reset();
  }
  setSensitivity(name) { const t = this.classifier.thresholds; this.threshold = Object.hasOwn(t, name) ? t[name] : t.normal; }
  reset() { this.embedder.reset(); this.classifier.reset(); this.before = 0; this.rest = 0; }
  push(samples) {
    let heard = false, score = 0;
    for (const e of this.embedder.push(samples)) {
      const now = this.classifier.push(e), both = Math.min(now, this.before); // two steps in a row, so one spike is not a name
      this.before = now; score = Math.max(score, both);
      if (this.rest) this.rest--;
      else if (both >= this.threshold) { heard = true; this.rest = 18; }
    }
    return { heard, score };
  }
}

module.exports = { RATE, STEP, Embedder, Classifier, Detector };
