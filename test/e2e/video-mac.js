'use strict';
// The whole video editor on a real Mac, with the real tools: a voice of macOS
// reads a script with pauses, a hesitation and a repeated line; the picture is
// stored like an iPhone stores it (HEVC, HDR, sideways). Run by the workflow
// video-mac.yml, or by hand: node test/e2e/video-mac.js
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { execFileSync: sh, fork } = require('node:child_process');
const { createEditor } = require('../../video/editor'), { createTools } = require('../../video/tools'), Render = require('../../video/render'), Images = require('../../video/images');
const SCRIPT = `TÍTULO: COMECE PEQUENO HOJE
0-4s GANCHO: Você não precisa de coragem para começar uma coisa difícil.
[B-ROLL: estátua de Atlas]
4-10s Você precisa de um passo pequeno, repetido todos os dias.
[TEXTO NA TELA: 1. Escolha a hora]
10-16s Primeiro, escolha uma hora do dia e proteja essa hora.
16-22s Qual é o passo que você está adiando?`;
const SAID = [['Você não precisa de coragem', 1.2], ['Você não precisa de coragem para começar uma coisa difícil.', 1.6], ['Você precisa de um passo pequeno, repetido todos os dias.', 1.8], ['Primeiro, escolha uma hora do dia e proteja essa hora.', 1.4], ['Qual é o passo que você está adiando?', 1]];
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-video-')), at = f => path.join(dir, f), data = process.env.VIDEO_DATA || at('data');
  console.log('machine', os.cpus()[0].model, os.cpus().length + ' cores', process.arch, 'macOS', os.release(), process.versions.electron ? 'Electron ' + process.versions.electron : 'Node ' + process.version);
  const tools = createTools(path.join(data, 'tools')); let t0 = Date.now(); const took = () => { const s = ((Date.now() - t0) / 1000).toFixed(1) + ' s'; t0 = Date.now(); return s; };
  await tools.install({}); console.log('tools ready in', took()); const ff = tools.paths.ffmpeg, run = (...a) => sh(ff, ['-v', 'error', '-y', ...a]);
  const voice = /^(Luciana|Fernanda|Felipe)\b.*pt_BR/m.exec(sh('say', ['-v', '?']).toString())?.[1]; assert.ok(voice, 'no Brazilian voice');
  const list = [];
  SAID.forEach(([text, pause], i) => { sh('say', ['-v', voice, '-o', at(`l${i}.aiff`), text]); run('-i', at(`l${i}.aiff`), '-af', `apad=pad_dur=${pause}`, '-ar', '48000', '-ac', '1', at(`l${i}.wav`)); list.push(`file '${at(`l${i}.wav`)}'`); });
  fs.writeFileSync(at('list.txt'), list.join('\n')); run('-f', 'concat', '-safe', '0', '-i', at('list.txt'), '-af', 'adelay=1500', at('voice.wav'));
  run('-f', 'lavfi', '-i', 'color=c=0x60462e:s=1080x1920:r=30', '-i', at('voice.wav'), '-shortest', '-filter_complex', "[0:v]drawbox=x=360:y=520:w=360:h=520:color=0xcd987a:t=fill,scale=out_color_matrix=bt709:out_range=tv,format=yuv444p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,transpose=2,zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt2020:t=arib-std-b67:m=bt2020nc:r=tv:npl=203,format=yuv420p10le[v]",
    '-map', '[v]', '-map', '1:a', '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', 'log-level=error', '-tag:v', 'hvc1', '-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc', '-c:a', 'aac', at('flat.mov'));
  run('-display_rotation:v:0', '-90', '-i', at('flat.mov'), '-c', 'copy', at('phone.mov'));
  run('-f', 'lavfi', '-i', 'sine=f=196:d=12', at('music.mp3')); run('-f', 'lavfi', '-i', 'gradients=s=1600x1200:c0=0x335577:c1=0xddccaa', '-frames:v', '1', at('statue.png'));
  const before = sh('shasum', ['-a', '256', at('phone.mov')]).toString(); console.log('test footage in', took());

  const ed = createEditor({ dataDir: data, outDir: at('out'), tools }); let r = await ed.start(at('phone.mov'), SCRIPT);
  assert.ok(r.ok, JSON.stringify(r)); console.log('recording of', r.project.before.toFixed(1), 's read in', took());
  for (const s of r.project.sentences) console.log('  ' + (s.keep ? '+' : '-'), s.words.map(w => w.cut ? '~' + w.t + '~' : w.key ? '*' + w.t + '*' : w.t).join(' '));
  assert.ok(r.project.checks.find(c => c.id === 'script').ok, 'the script was not recognised'); assert.ok(r.project.seconds < r.project.before - 5, 'the pauses are still there');
  assert.ok((await ed.setAsset(r.project.cues.find(c => c.type === 'broll').id, at('statue.png'))).ok); assert.ok((await ed.setMusic(at('music.mp3'))).ok);
  assert.ok((await ed.preview(5)).ok, 'preview'); took();
  r = await ed.exportVideo(); assert.ok(r.ok, JSON.stringify({ ...r, project: 0 }));
  const o = r.project.output; console.log('exported', o.seconds, 's in', took(), '| loudness', o.loudness, 'LUFS |', (o.size / 1e6).toFixed(1), 'MB'); assert.ok(Math.abs(o.loudness + 14) < 2.5);
  const film = path.join(ed.outputDir(), 'video.mp4'), info = await Render.info(ff, film); assert.deepEqual([info.width, info.height, info.hdr, info.codec], [1080, 1920, '', 'h264']);
  // Colour: the face of the HDR recording must come out as the face it was.
  const pixel = (t, x, y) => [...sh(ff, ['-v', 'error', '-ss', String(t), '-i', film, '-frames:v', '1', '-vf', `crop=8:8:${x}:${y},scale=1:1,format=rgb24`, '-f', 'rawvideo', '-'])];
  const face = pixel(5.5, 540, 700); console.log('face colour', face, 'recorded as', [205, 152, 122]); [205, 152, 122].forEach((v, i) => assert.ok(Math.abs(face[i] - v) < 28, 'colour'));
  // The captions are really drawn: white letters where they belong.
  const band = sh(ff, ['-v', 'error', '-ss', '5.5', '-i', film, '-frames:v', '1', '-vf', 'crop=960:160:60:1340,format=gray', '-f', 'rawvideo', '-']); const white = band.filter(v => v > 235).length / band.length; console.log('caption ink', (white * 100).toFixed(1) + '%'); assert.ok(white > 0.02, 'no captions');
  // Picture and voice together: hear the finished video again and compare the times.
  run('-i', film, '-ar', '16000', '-ac', '1', '-f', 's16le', at('again.pcm'));
  const chunks = await new Promise((ok, no) => { const c = fork(path.join(__dirname, '../../video/speech.js')); c.on('message', m => m.type === 'done' ? ok(m.chunks) : m.type === 'failed' && no(new Error(m.error))); c.send({ pcm: at('again.pcm'), vad: tools.paths.vad, model: tools.paths.model }); });
  const heard = chunks.map(c => c.tokens.join('')).join(' '); console.log('heard in the finished video:', heard); for (const w of ['coragem', 'pequeno', 'proteja', 'adiando']) assert.ok(heard.toLowerCase().includes(w), w);
  const srt = fs.readFileSync(path.join(ed.outputDir(), 'material', 'legendas.srt'), 'utf8'), cap = /(\d+):(\d+):([\d,]+) -->[^\n]+\n[^\n]*Primeiro/.exec(srt), c = chunks.flatMap(x => x.tokens.map((k, i) => ({ k, t: x.at + x.times[i] }))).find(x => /^\s?Pr/.test(x.k));
  if (cap && c) { const d = Math.abs(cap[2] * 60 + parseFloat(cap[3].replace(',', '.')) - c.t); console.log('caption against voice:', d.toFixed(2), 's'); assert.ok(d < 0.3, 'captions out of time'); }
  assert.equal(sh('shasum', ['-a', '256', at('phone.mov')]).toString(), before, 'the recording changed'); assert.ok(o.original);
  console.log('files', fs.readdirSync(ed.outputDir()).join(', '));
  if (process.env.VIDEO_KEEP) fs.cpSync(ed.outputDir(), process.env.VIDEO_KEEP, { recursive: true });
  try { const lib = Images.createLibrary({ fetch: async (u, o) => { const r = await fetch(u, o); if (/api\.php/.test(u)) { const j = await r.clone().json(), p = Object.values(j.query?.pages || {}); console.log('  answered', r.status, p.length, 'files', JSON.stringify(j).slice(0, p.length ? 0 : 300), [...new Set(p.map(x => x.imageinfo?.[0]?.extmetadata?.License?.value))].slice(0, 8).join(' ')); } return r; } }); for (const q of ['statue atlas', 'mountain snow painting']) { const x = await lib.search(q); console.log('Wikimedia', q + ':', x.length, x[0] && [x[0].title, x[0].license, x[0].author].join(' | ')); assert.ok(x.length); if (q === 'statue atlas') { const b = await lib.download(x[0]); console.log('  picture of', b.length, 'bytes'); assert.ok((await lib.thumb(x[0])).startsWith('data:image/')); } } const m = await lib.search('piano classical', 'audio'); console.log('Wikimedia music:', m.length, m[0] && [m[0].title, m[0].license, m[0].seconds].join(' | ')); }
  catch (err) { console.log('::warning::Wikimedia: ' + err.message); }
  fs.rmSync(dir, { recursive: true, force: true }); console.log('video editor on this Mac: all passed');
})().catch(err => { console.error(err); process.exit(1); });
