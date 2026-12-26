'use strict';
// Talks to ffmpeg: reads what a file is, takes the sound out, and makes the
// finished video. The original is only ever an input here.
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process');
const { FPS } = require('./plan'), { W, H } = require('./captions');
const RATE = 48000, PER_FRAME = RATE / FPS;

function run(ffmpeg, args, { cwd, signal, onTime } = {}) {
  return new Promise((ok, no) => {
    const child = spawn(ffmpeg, ['-hide_banner', '-nostdin', '-y', ...args], { cwd, signal, stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '', out = '';
    child.stderr.on('data', d => { err = (err + d).slice(-12000); });
    child.stdout.on('data', d => { out = (out + d).slice(-4000); if (onTime) { const m = [...String(d).matchAll(/out_time_us=(\d+)/g)].at(-1); if (m) onTime(Number(m[1]) / 1e6); } });
    child.on('error', no);
    child.on('close', code => code === 0 ? ok({ out, err }) : no(Object.assign(new Error('ffmpeg: ' + (err.trim().split('\n').filter(l => /error|invalid|no such|fail|unable/i.test(l)).at(-1) || err.trim().split('\n').at(-1) || code).slice(0, 300)), { log: err })));
  });
}
function readInfo(text) {
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(text), v = /Stream #\d+:\d+[^\n]*?: Video: ([^\n]+)/.exec(text), size = v && /\b(\d{2,5})x(\d{2,5})\b/.exec(v[1].replace(/\b0x[0-9a-f]+/gi, ''));
  const turn = /rotation of (-?[\d.]+) degrees/.exec(text), side = turn && Math.abs(Math.round(Number(turn[1]) / 90)) % 2 === 1;
  if (!v || !size) return { ok: false, audio: /: Audio: /.test(text), duration: d ? d[1] * 3600 + d[2] * 60 + +d[3] : 0 };
  const w = Number(size[1]), h = Number(size[2]), hdr = /arib-std-b67/.test(v[1]) ? 'hlg' : /smpte2084/.test(v[1]) ? 'pq' : '';
  return { ok: true, duration: d ? d[1] * 3600 + d[2] * 60 + +d[3] : 0, width: side ? h : w, height: side ? w : h, hdr, audio: /: Audio: /.test(text), codec: v[1].split(/[ ,]/)[0] };
}
// ffmpeg with no output always "fails"; what it knows about the file is in the log.
const info = (ffmpeg, file) => run(ffmpeg, ['-i', file]).catch(err => ({ err: err.log || '' })).then(r => readInfo(r.err));

async function takeSound(ffmpeg, file, dir, { signal, clean = true } = {}) {
  const voice = path.join(dir, 'voice.pcm'), listen = path.join(dir, 'listen.pcm');
  const filter = `[0:a:0]aresample=${RATE}:async=1:first_pts=0,aformat=channel_layouts=mono,asplit[a][b];[a]aresample=16000[l];[b]highpass=f=75${clean ? ',afftdn=nr=12:nf=-48:tn=1' : ''}[v]`;
  await run(ffmpeg, ['-i', file, '-filter_complex', filter, '-map', '[l]', '-f', 's16le', '-ac', '1', listen, '-map', '[v]', '-f', 's16le', '-ac', '1', voice], { signal });
  return { voice, listen };
}
// The voice on the new timeline. Whole frames of sound, so picture and voice stay together;
// 6 ms of fade at each join keeps the cuts silent.
function cutVoice(from, to, segments) {
  const src = fs.openSync(from, 'r'), out = fs.openSync(to, 'w'), fade = Math.round(RATE * 0.006);
  try {
    const frames = segments.reduce((n, s) => n + s.to - s.from, 0), bytes = frames * PER_FRAME * 2, head = Buffer.alloc(44);
    head.write('RIFF', 0); head.writeUInt32LE(36 + bytes, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
    head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(bytes, 40);
    fs.writeSync(out, head);
    for (const s of segments) {
      const n = (s.to - s.from) * PER_FRAME, buf = Buffer.alloc(n * 2);
      fs.readSync(src, buf, 0, buf.length, s.from * PER_FRAME * 2);
      for (let i = 0; i < Math.min(fade, n >> 1); i++) for (const k of [i, n - 1 - i]) buf.writeInt16LE(Math.round(buf.readInt16LE(k * 2) * i / fade), k * 2);
      fs.writeSync(out, buf);
    }
  } finally { fs.closeSync(src); fs.closeSync(out); }
}

// iPhones film in HDR; Reels and most screens want ordinary colour.
const flat = hdr => hdr ? `,zscale=tin=${hdr === 'hlg' ? 'arib-std-b67' : 'smpte2084'}:min=bt2020nc:pin=bt2020:rin=tv:t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:param=0.6:desat=0:peak=5,zscale=t=bt709:m=bt709:r=tv` : '';
const fill = (w = W, h = H) => `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=bicubic,crop=${w}:${h}`;
// Warm and dark with firm contrast, still natural skin.
// A table on the brightness and a small shift of the colours: quick, and enough.
const X = '((val-16)/219)', GRADE = `lutyuv=y='clip(16+219*(${X}-0.6*${X}*(1-${X})*(0.62-${X})),16,235)':u='val-3':v='val+2'`;
const n3 = t => +t.toFixed(3);

function pictureOf(asset, i, dur, name) {
  const base = `[${i}:v]fps=${FPS},setpts=PTS-STARTPTS`, long = `trim=duration=${n3(dur)}`;
  if (asset.whole) return `${base},scale=${W}:${H}:force_original_aspect_ratio=decrease:force_divisible_by=2${flat(asset.hdr)},format=yuv420p,split[${name}f][${name}g];` +
    `[${name}g]${fill(270, 480)},gblur=sigma=14,scale=${W}:${H},eq=brightness=-0.18[${name}b];[${name}b][${name}f]overlay=(W-w)/2:(H-h)/2,setsar=1,${long}[${name}]`;
  if (asset.kind === 'image') { // a slow walk across the picture
    const bw = Math.round(W * 1.1 / 2) * 2, bh = Math.round(H * 1.1 / 2) * 2, p = `min(1\\,t/${n3(dur)})`;
    return `${base},scale=${bw}:${bh}:force_original_aspect_ratio=increase:flags=bicubic,format=yuv420p,crop=${W}:${H}:x='(iw-${W})/2-60+120*${p}':y='(ih-${H})*(0.5-0.3*${p})',setsar=1,${long}[${name}]`;
  }
  return `${base},${fill()}${flat(asset.hdr)},format=yuv420p,setsar=1,${long}[${name}]`;
}
const inputOf = (asset, dur) => asset.kind === 'image' ? ['-loop', '1', '-framerate', String(FPS), '-t', String(n3(dur)), '-i', asset.file] : ['-t', String(n3(dur + 0.2)), '-i', asset.file];

// plan: {source, info, segments, frames, close:[{start,end}], broll:[{start,end,asset}], voice, music, grade}
function videoArgs(plan, out, { preset = 'veryfast' } = {}) {
  const seconds = plan.frames / FPS, args = ['-i', plan.source, '-i', plan.voice], graph = [];
  const pick = plan.segments.map(s => `between(n,${s.from},${s.to - 1})`).join('+');
  graph.push(`[0:v:0]fps=${FPS}:start_time=0,select='${pick}',setpts=N/${FPS}/TB,${fill()}${flat(plan.info.hdr)},format=yuv420p,setsar=1[base]`);
  let now = 'base', next = 2;
  if (plan.close.length) { // the closer framing: 7% in, a little above the middle, where a face is
    const w = Math.round(W / 1.07 / 2) * 2, h = Math.round(H / 1.07 / 2) * 2;
    graph.push(`[base]split[wide][c0];[c0]crop=${w}:${h}:(iw-${w})/2:(ih-${h})*0.38,scale=${W}:${H}:flags=bicubic[near]`, `[wide][near]overlay=enable='${plan.close.map(c => `between(t,${n3(c.start - 0.004)},${n3(c.end - 0.02)})`).join('+')}'[shot]`);
    now = 'shot';
  }
  plan.broll.forEach((b, i) => {
    const dur = b.end - b.start; args.push(...inputOf(b.asset, dur));
    graph.push(pictureOf(b.asset, next++, dur, 'p' + i), `[p${i}]setpts=PTS+${n3(b.start)}/TB[q${i}]`, `[${now}][q${i}]overlay=enable='between(t,${n3(b.start - 0.004)},${n3(b.end - 0.02)})':eof_action=pass[o${i}]`);
    now = 'o' + i;
  });
  graph.push(`[${now}]${plan.grade ? GRADE + ',' : ''}ass=f=edit.ass:fontsdir=fonts,format=yuv420p[v]`);
  const loud = 'acompressor=threshold=-21dB:ratio=2.5:attack=8:release=160,loudnorm=I=-13.5:TP=-1.5:LRA=7,aresample=' + RATE + ',aformat=sample_fmts=fltp:channel_layouts=stereo';
  if (plan.music) {
    args.push('-stream_loop', '-1', '-i', plan.music);
    // The voice pushes the music down; it comes back in the pauses and at the end.
    graph.push(`[1:a]${loud},asplit[va][vk]`, `[${next}:a:0]atrim=duration=${n3(seconds)},aresample=${RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-26:TP=-3:LRA=7,aresample=${RATE},afade=t=in:d=0.4,afade=t=out:st=${n3(Math.max(0, seconds - 1.1))}:d=1.1[mu]`,
      `[mu][vk]sidechaincompress=threshold=0.02:ratio=5:attack=60:release=700:knee=4[mus]`, `[va][mus]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.84:level=0[a]`);
  } else graph.push(`[1:a]${loud}[a]`);
  return [...args, '-filter_complex', graph.join(';'), '-map', '[v]', '-map', '[a]', '-t', String(n3(seconds)), '-r', String(FPS), '-c:v', 'libx264', '-preset', preset, '-crf', '19', '-maxrate', '14M', '-bufsize', '28M', '-profile:v', 'high',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '192k', '-ar', String(RATE), '-map_metadata', '-1', '-movflags', '+faststart', '-progress', 'pipe:1', out];
}
// One finished frame, to look at before exporting.
function stillArgs({ asset, source, info, at, time, grade, close, ass = 'edit.ass', dark = false, width = W }, out) {
  const one = asset || { kind: 'video', file: source, hdr: info.hdr }, graph = [pictureOf(one, 0, 1, 'p')];
  let now = '[p]';
  if (close && !asset) { const w = Math.round(W / 1.07 / 2) * 2, h = Math.round(H / 1.07 / 2) * 2; graph.push(`${now}crop=${w}:${h}:(iw-${w})/2:(ih-${h})*0.38,scale=${W}:${H}[z]`); now = '[z]'; }
  graph.push(`${now}trim=end_frame=1,${grade ? GRADE + ',' : ''}${dark ? "format=yuv444p,geq=lum='16+(lum(X,Y)-16)*(1-0.72*pow(clip((Y/H-0.42)/0.4,0,1),1.2))':cb='128+(cb(X,Y)-128)*(1-0.72*clip((Y/H-0.42)/0.4,0,1))':cr='128+(cr(X,Y)-128)*(1-0.72*clip((Y/H-0.42)/0.4,0,1))'," : ''}setpts=${n3(time)}/TB,ass=f=${ass}:fontsdir=fonts${width === W ? '' : `,scale=${width}:-2`}[v]`);
  return [...(asset ? inputOf(asset, 1) : ['-ss', String(n3(at)), '-t', '1', '-i', source]), '-filter_complex', graph.join(';'), '-map', '[v]', '-frames:v', '1', '-q:v', '2', '-update', '1', out];
}
async function loudness(ffmpeg, file, signal) {
  const r = await run(ffmpeg, ['-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { signal });
  const m = /Integrated loudness:\s+I:\s+(-?[\d.]+) LUFS/.exec(r.err); return m ? Number(m[1]) : null;
}
module.exports = { run, info, readInfo, takeSound, cutVoice, videoArgs, stillArgs, loudness };
