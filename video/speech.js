'use strict';
// Runs in a process of its own: listens to the recording and answers with the
// pieces of words and their times. The sound never leaves this computer.
const fs = require('node:fs'), path = require('node:path');
const RATE = 16000, LONGEST = 18;
// Stretches of voice, joined into pieces short enough for the model.
function group(spans, total) {
  const out = [];
  for (const [from, to] of spans) {
    const a = Math.max(0, from - 0.25), b = Math.min(total, to + 0.25), last = out.at(-1);
    if (last && b - last.from <= LONGEST && a - last.to < 1.2) last.to = b; else out.push({ from: last ? Math.max(last.to, a) : a, to: b });
  }
  return out.filter(c => c.to > c.from);
}
function run({ pcm, vad: vadModel, model }, say) {
  const sherpa = require('sherpa-onnx-node');
  const raw = fs.readFileSync(pcm), samples = new Float32Array(raw.length >> 1);
  for (let i = 0; i < samples.length; i++) samples[i] = raw.readInt16LE(i * 2) / 32768;
  const vad = new sherpa.Vad({ sileroVad: { model: vadModel, threshold: 0.35, minSilenceDuration: 0.3, minSpeechDuration: 0.12, windowSize: 512, maxSpeechDuration: 15 }, sampleRate: RATE, numThreads: 1 }, 30);
  const spans = [], take = () => { while (!vad.isEmpty()) { const s = vad.front(false); spans.push([s.start / RATE, (s.start + s.samples.length) / RATE]); vad.pop(); } };
  for (let i = 0; i + 512 <= samples.length; i += 512) { vad.acceptWaveform(samples.slice(i, i + 512)); take(); }
  vad.flush(); take();
  const at = f => path.join(model, f);
  const threads = Math.max(1, Math.min(4, require('node:os').cpus().length >> 1));
  const asr = new sherpa.OfflineRecognizer({ featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: at('encoder.int8.onnx'), decoder: at('decoder.int8.onnx'), joiner: at('joiner.int8.onnx') }, tokens: at('tokens.txt'), numThreads: threads, modelType: 'nemo_transducer' } });
  const list = group(spans, samples.length / RATE), chunks = [];
  list.forEach((c, i) => {
    const stream = asr.createStream(); stream.acceptWaveform({ sampleRate: RATE, samples: samples.slice(Math.round(c.from * RATE), Math.round(c.to * RATE)) });
    asr.decode(stream); const r = asr.getResult(stream);
    chunks.push({ at: c.from, tokens: r.tokens, times: r.timestamps }); say({ type: 'progress', value: (i + 1) / list.length });
  });
  return chunks;
}
if (process.send) process.once('message', job => {
  try { process.send({ type: 'done', chunks: run(job, m => process.send(m)) }, () => process.exit(0)); }
  catch (err) { process.send({ type: 'failed', error: String(err && err.message || err).slice(0, 400) }, () => process.exit(1)); }
});
module.exports = { group };
