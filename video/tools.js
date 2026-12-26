'use strict';
// The two free tools the video editor needs, fetched once when he asks for it:
// ffmpeg, and the speech model that writes the captions on this Mac. Each file
// has a fixed address and a fixed SHA-256; anything else is thrown away.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), zlib = require('node:zlib');
const { pipeline } = require('node:stream/promises'), { Readable } = require('node:stream'), { execFile } = require('node:child_process');
const FFMPEG = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-', SPEECH = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/';
const MODEL = 'sherpa-onnx-nemo-transducer-stt_pt_fastconformer_hybrid_large_pc-int8';
const BUILDS = {
  'darwin-x64': ['929b375c1182d956c51f7ac25e0b2b0411fb01f6f407aa15c9758efeb4242106', 25296431],
  'darwin-arm64': ['8923876afa8db5585022d7860ec7e589af192f441c56793971276d450ed3bbfa', 19246198],
  'linux-x64': ['bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa', 29354986]
};
function filesFor(platform) {
  const build = BUILDS[platform]; if (!build) return null;
  return [
    { id: 'ffmpeg', url: FFMPEG + platform + '.gz', sha: build[0], size: build[1], made: ['ffmpeg'] },
    { id: 'vad', url: SPEECH + 'silero_vad.onnx', sha: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6', size: 643854, made: ['silero_vad.onnx'] },
    { id: 'speech', url: SPEECH + MODEL + '.tar.bz2', sha: '870714949ac14c5a81a14e9f87f3e5e1bc81b127e23daff40c935de690a91bd2', size: 106541116, made: ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'].map(f => MODEL + '/' + f) }
  ];
}
const shaOf = async file => { const h = crypto.createHash('sha256'); await pipeline(fs.createReadStream(file), h); return h.digest('hex'); };

function createTools(dir, { platform = process.platform + '-' + process.arch, fetch: get = fetch } = {}) {
  const files = filesFor(platform), done = f => f.made.every(m => fs.existsSync(path.join(dir, m)));
  const paths = { ffmpeg: path.join(dir, 'ffmpeg'), vad: path.join(dir, 'silero_vad.onnx'), model: path.join(dir, MODEL) };
  const status = () => !files ? { ok: false, error: 'platform' } : { ok: true, ready: files.every(done), bytes: files.filter(f => !done(f)).reduce((n, f) => n + f.size, 0) };
  async function fetchFile(f, part, signal, onBytes) {
    for (let attempt = 0; ; attempt++) {
      try {
        const have = fs.existsSync(part) ? fs.statSync(part).size : 0;
        if (have < f.size) {
          const r = await get(f.url, { signal, headers: have ? { Range: `bytes=${have}-` } : {} });
          if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
          const append = have > 0 && r.status === 206; let n = append ? have : 0;
          await pipeline(Readable.fromWeb(r.body), async function* (src) { for await (const c of src) { n += c.length; if (n > f.size) throw new Error('size'); onBytes(n); yield c; } }, fs.createWriteStream(part, { flags: append ? 'a' : 'w' }), { signal });
        }
        if (await shaOf(part) === f.sha) return;
        fs.rmSync(part, { force: true }); throw new Error('checksum');
      } catch (err) { if (signal?.aborted || attempt >= 3) throw err; await new Promise(r => setTimeout(r, 800 * 2 ** attempt)); }
    }
  }
  async function install({ onProgress = () => {}, signal } = {}) {
    if (!files) throw new Error('platform');
    fs.mkdirSync(dir, { recursive: true });
    const todo = files.filter(f => !done(f)), total = todo.reduce((n, f) => n + f.size, 0); let before = 0;
    for (const f of todo) {
      const part = path.join(dir, f.id + '.part');
      await fetchFile(f, part, signal, n => onProgress((before + n) / total));
      if (f.id === 'speech') {
        const tmp = path.join(dir, 'unpack'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp);
        await new Promise((ok, no) => execFile('tar', ['-xjf', part, '-C', tmp], err => err ? no(err) : ok()));
        fs.rmSync(paths.model, { recursive: true, force: true }); fs.renameSync(path.join(tmp, MODEL), paths.model); fs.rmSync(tmp, { recursive: true, force: true });
      } else {
        const out = path.join(dir, f.made[0]), tmp = out + '.new';
        if (f.id === 'ffmpeg') { await pipeline(fs.createReadStream(part), zlib.createGunzip(), fs.createWriteStream(tmp)); fs.chmodSync(tmp, 0o755); } else fs.copyFileSync(part, tmp);
        fs.renameSync(tmp, out);
      }
      fs.rmSync(part, { force: true }); before += f.size;
    }
    if (!files.every(done)) throw new Error('incomplete');
    return status();
  }
  return { status, install, paths };
}
module.exports = { createTools, filesFor, MODEL };
