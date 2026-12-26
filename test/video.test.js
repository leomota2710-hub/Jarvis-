'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const Script = require('../video/script'), Plan = require('../video/plan'), Captions = require('../video/captions'), Render = require('../video/render'), Images = require('../video/images'), { createTools, filesFor } = require('../video/tools'), { createEditor } = require('../video/editor'), Desk = require('../renderer/video-editor');
const SCRIPT = ['TÍTULO: COMECE PEQUENO', '0-4s GANCHO: Você não precisa de coragem para começar.', '[B-ROLL: estátua de Atlas]', '4-9s Goethe escreveu sobre isso.', '[TEXTO NA TELA: "A ousadia tem gênio, poder e magia" — Autor, Obra]', '9-14s [TEXTO NA TELA: 1. Escolha a hora] Primeiro, escolha a hora. (pausa) Qual é a sua hora?', 'Legenda do post: não falar isto'].join('\n');
// Speech for the tests: each word 0.3 s long. A number is a silence in seconds.
function speech(...items) {
  const tokens = [], times = [], loud = []; let t = 0.5;
  for (const x of items) { if (typeof x === 'number') { t += x; continue; } for (const w of x.split(' ')) { tokens.push(' ' + w); times.push(t); loud.push([t, t + 0.28]); t += 0.3; } }
  const seconds = t + 0.6, db = new Float32Array(Math.ceil(seconds / Plan.HOP)).fill(-70); for (const [a, b] of loud) for (let i = Math.round(a / Plan.HOP); i < b / Plan.HOP; i++) db[i] = -20;
  return { chunks: [{ at: 0, tokens, times }], sound: { db, line: -45 }, seconds };
}
const text = (r, all) => r.sentences.filter(s => s.keep || all).map(s => s.words.filter(w => !w.cut).map(w => w.t).join(' ')).join(' ');

test('a script becomes spoken lines, marks and a title', () => {
  const p = Script.parseScript(SCRIPT);
  assert.equal(p.title, 'COMECE PEQUENO');
  assert.deepEqual(p.parts.map(x => x.type), ['say', 'broll', 'say', 'text', 'text', 'say']);
  assert.equal(p.parts.filter(x => x.type === 'say').map(x => x.text).join(' '), 'Você não precisa de coragem para começar. Goethe escreveu sobre isso. Primeiro, escolha a hora. Qual é a sua hora?');
  assert.deepEqual(Script.parseScript('[B-ROLL 0:05-0:08: minha cozinha]').parts[0].at, { from: 5, to: 8 });
  assert.equal(Script.parseScript('Em 1990 a 2000 pessoas falaram.').parts[0].text, 'Em 1990 a 2000 pessoas falaram.');
  assert.equal(Script.parseScript('**[B-ROLL]** estátua de Rodin').parts[0].text, 'estátua de Rodin');
});
test('a quotation needs author and work', () => {
  const q = t => Script.quoteOf(t);
  assert.ok(Script.sourced(q('“Torna-te quem tu és” — Nietzsche, A Gaia Ciência')));
  assert.ok(!Script.sourced(q('“Torna-te quem tu és” — Nietzsche')));
  assert.ok(!Script.sourced(q('“Torna-te quem tu és hoje”')));
  assert.equal(q('1. Escolha a hora'), null);
});
test('pauses, hesitations and first tries go; the script spells the words', () => {
  const s = speech('Você não precisa de,', 1.2, 'Você não precisa de coragem para começar.', 0.9, 'ééé', 0.8, 'Gete escreveu sobre isso.', 2, 'Primeiro, escolha a hora.', 0.5, 'Qual é a sua hora?');
  const r = Plan.read({ ...s, script: SCRIPT }), line = Plan.timeline(r.sentences, { duration: s.seconds });
  assert.equal(text(r), 'Você não precisa de coragem para começar. Goethe escreveu sobre isso. Primeiro, escolha a hora. Qual é a sua hora?');
  assert.equal(text(Plan.read({ ...speech('Você não o precisa de coragem para começar.'), script: SCRIPT })), 'Você não precisa de coragem para começar.');
  assert.equal(text(Plan.read({ ...speech('Você não o precisa de coragem', 1, 'Você não precisa de coragem para começar.'), script: SCRIPT })), 'Você não precisa de coragem para começar.');
  assert.ok(line.words[0].s < 0.2 && line.seconds < s.seconds - 4);
  for (let i = 1; i < line.words.length; i++) assert.ok(line.words[i].s - line.words[i - 1].e < 0.45, 'a long pause is left');
  // Every cut is a whole frame, in order, and no word is clipped.
  line.segments.forEach((x, i) => { assert.ok(Number.isInteger(x.from) && x.to > x.from && (!i || x.from >= line.segments[i - 1].to)); });
  for (const w of line.words) assert.ok(line.segments.some(x => x.from <= w.from.s * 30 && x.to >= w.from.e * 30 - 1), w.t);
});
test('without a script: the last take stays, and real words are not taken for hesitations', () => {
  const s = speech('Hoje eu quero falar de tempo.', 1, 'Hoje eu quero falar de tempo.', 1, 'O tempo é um recurso. Muito, muito raro.');
  const r = Plan.read(s);
  assert.equal(text(r).trim(), 'Hoje eu quero falar de tempo. O tempo é um recurso. Muito, muito raro.');
  const t = Plan.read(speech('Hoje eu quero falar de tempo.', 1, 'Hoje eu vou falar de tempo.'));
  assert.deepEqual(t.sentences.map(x => x.keep), [false, true]);
});
test('marks land on the words they belong to, and the closing question is written', () => {
  const s = speech('Você não precisa de coragem para começar.', 0.5, 'Goethe escreveu sobre isso.', 0.5, 'Primeiro, escolha a hora.', 0.5, 'Qual é a sua hora?');
  const r = Plan.read({ ...s, script: SCRIPT }), line = Plan.timeline(r.sentences, { duration: s.seconds }), placed = Plan.placeCues(r.cues, r.sentences, line);
  const at = t => line.words.find(w => w.t === t).s, near = (a, b) => assert.ok(Math.abs(a - b) < 0.12, a + ' ' + b);
  near(placed.find(p => p.cue.source).start, at('Goethe')); near(placed.find(p => p.cue.text === '1. Escolha a hora').start, at('Primeiro,'));
  assert.ok(placed.find(p => p.type === 'broll').start > 0.5, 'his face opens the video');
  const plain = Plan.timeline(r.sentences, { duration: s.seconds });
  assert.equal(Plan.closing(plain, []).cue.text, 'Qual é a sua hora?');
  // A line he turns off takes its marks with it.
  r.sentences[1].keep = false; assert.ok(!Plan.placeCues(r.cues, r.sentences, Plan.timeline(r.sentences, { duration: s.seconds })).some(p => p.cue.source));
});
test('something changes on screen at least every three seconds', () => {
  const s = speech(...Array.from({ length: 12 }, () => 'uma frase longa que segue sem nenhuma pausa até aqui')), r = Plan.read(s), line = Plan.timeline(r.sentences, { duration: s.seconds });
  const shots = Plan.shots(line, []); assert.ok(shots.longest <= 3.05, String(shots.longest)); assert.ok(shots.close.every(c => c.end - c.start >= 0.95));
});
test('captions: a few words at a time, inside the frame, and typed text cannot add commands', () => {
  const words = 'Você não precisa de coragem, extraordinariamente falando'.split(' ').map((t, i) => ({ t, s: i * 0.4, e: i * 0.4 + 0.3, sentence: 1, key: i === 4 }));
  const ass = Captions.build({ words, title: 'Título {\\pos(0,0)} aqui', seconds: 3, texts: [{ start: 0, end: 2, text: '1. Escolha' }] });
  assert.ok(Captions.groups(words).every(g => g.length <= 3)); assert.ok(!ass.includes('{\\pos(0,0)}')); assert.ok(ass.includes('coragem') && ass.includes('&H0033CCFF'));
  const f = Captions.fit('uma palavra extraordinariamente comprida aqui', { size: 92, min: 48, width: 920, lines: 2 }); assert.ok(f.lines.length <= 2);
  assert.match(Captions.srt(words), /^1\n00:00:00,000 --> /);
});
test('reading what the phone recorded', () => {
  const i = Render.readInfo("  Duration: 00:01:02.50, start: 0\n  Stream #0:0[0x1](und): Video: hevc (Main 10) (hvc1 / 0x31637668), yuv420p10le(tv, bt2020nc/bt2020/arib-std-b67), 1920x1080, 30 fps\n      displaymatrix: rotation of -90.00 degrees\n  Stream #0:1: Audio: aac");
  assert.deepEqual(i, { ok: true, duration: 62.5, width: 1080, height: 1920, hdr: 'hlg', audio: true, codec: 'hevc' });
  const args = Render.videoArgs({ source: '/x/original.mov', info: { hdr: '' }, voice: 'v.wav', segments: [{ from: 0, to: 30 }], frames: 30, close: [], broll: [], music: '' }, 'out.mp4');
  assert.equal(args.filter(a => a === '/x/original.mov').length, 1); assert.equal(args[args.indexOf('/x/original.mov') - 1], '-i'); assert.equal(args.at(-1), 'out.mp4');
});
test('the cut voice is exactly as long as the picture', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jv-')), pcm = path.join(dir, 'a.pcm'), wav = path.join(dir, 'a.wav');
  fs.writeFileSync(pcm, Buffer.alloc(48000 * 2 * 2, 1)); Render.cutVoice(pcm, wav, [{ from: 3, to: 13 }, { from: 20, to: 40 }]);
  assert.equal(fs.statSync(wav).size, 44 + 30 * 1600 * 2); fs.rmSync(dir, { recursive: true });
});
test('only public domain and CC0 pictures are offered', () => {
  const page = (License, short, more) => ({ title: 'File:X.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/x.jpg', mime: 'image/jpeg', width: 2000, height: 2000, extmetadata: { License: { value: License }, LicenseShortName: { value: short }, ...more } }] });
  const free = p => Images.readPages({ query: { pages: { 1: p } } }, 'image').length;
  assert.equal(free(page('pd', 'Public domain')), 1); assert.equal(free(page('cc0', 'CC0')), 1);
  for (const [a, b] of [['cc-by-sa-4.0', 'CC BY-SA 4.0'], ['cc-by-4.0', 'CC BY 4.0'], ['', 'Fair use'], ['', '']]) assert.equal(free(page(a, b)), 0, a);
  assert.equal(free(page('pd', 'Public domain', { Restrictions: { value: 'personality' } })), 0);
  assert.equal(Images.queryFor('Estátua de Atlas'), 'statue atlas'); assert.ok(Images.isOwn('minha cozinha')); assert.ok(!Images.isOwn('estátua de Atlas'));
});
test('a tool that is not the expected file is refused', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jv-')), t = createTools(dir, { platform: 'darwin-x64', fetch: async () => { throw new Error('offline'); } });
  assert.equal(t.status().ready, false); assert.ok(t.status().bytes > 1e8);
  const c = new AbortController(); setTimeout(() => c.abort(), 50); await assert.rejects(t.install({ signal: c.signal })); assert.equal(t.status().ready, false);
  assert.equal(filesFor('plan9'), null); for (const p of ['darwin-x64', 'darwin-arm64', 'linux-x64']) for (const f of filesFor(p)) { assert.match(f.sha, /^[0-9a-f]{64}$/); assert.match(f.url, /^https:\/\/github\.com\//); }
  fs.rmSync(dir, { recursive: true });
});
test('a quotation without a source stops the export until he answers', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jv-')), film = path.join(dir, 'a.mov'); fs.writeFileSync(film, 'x'); fs.mkdirSync(path.join(dir, 'project'));
  const s = speech('Você não precisa de coragem para começar.', 0.5, 'Goethe escreveu sobre isso.'), r = Plan.read({ ...s, script: 'Você não precisa de coragem para começar.\nGoethe escreveu sobre isso.\n[CITAÇÃO: "Quem ousa sempre pode muito mais"]' });
  fs.writeFileSync(path.join(dir, 'project', 'project.json'), JSON.stringify({ version: 1, source: { file: film, name: 'a.mov' }, info: { duration: s.seconds, hdr: '' }, title: 'T', notes: [], sentences: r.sentences, cues: r.cues, options: { captions: true, height: 'normal', grade: true, zoom: true }, music: null, output: null }));
  const e = createEditor({ dataDir: dir, outDir: path.join(dir, 'out'), tools: { status: () => ({ ok: true, ready: true }), paths: { ffmpeg: '/nonexistent' } } });
  assert.equal((await e.exportVideo()).error, 'quote'); assert.ok(!fs.existsSync(path.join(dir, 'out')));
  const id = e.status().project.cues[0].id; assert.equal(e.edit({ do: 'source', cue: id, text: 'Goethe' }).error, 'source');
  assert.ok(e.edit({ do: 'source', cue: id, text: 'Goethe, Fausto' }).project.checks.find(c => c.id === 'quotes').ok);
  // Correcting a line keeps its place in time.
  const first = e.status().project.sentences[0]; assert.ok(e.edit({ do: 'text', sentence: first.id, text: 'Você só precisa mesmo de coragem para começar.' }).ok);
  assert.equal(e.edit({ do: 'option', name: 'height', value: 'x' }).ok, false);
  // An export that fails leaves nothing behind and does not touch the recording.
  assert.equal((await e.exportVideo()).ok, false); assert.deepEqual(fs.existsSync(path.join(dir, 'out')) ? fs.readdirSync(path.join(dir, 'out')) : [], []); assert.equal(fs.readFileSync(film, 'utf8'), 'x');
  fs.rmSync(dir, { recursive: true });
});
test('which requests open the editor', () => {
  for (const t of ['edita meu vídeo', 'Editor: edite o vídeo que eu gravei', 'Jarvis, corta os silêncios do vídeo', 'can you edit my video?', 'abre o editor de vídeo', 'video editor', 'quero editar um reel', 'põe legenda']) assert.equal(!!Desk.detect(t), t !== 'põe legenda', t);
  for (const t of ['como editar vídeo no CapCut?', 'Editor: faz um plano de edição do vídeo', 'edita o texto do vídeo', 'quais vídeos eu devo gravar?', 'abre o vídeo', 'corta o email']) assert.equal(Desk.detect(t), null, t);
  const d = Desk.detect('Edita meu vídeo com este roteiro:\n0-3s: Oi\n[B-ROLL: mar]'); assert.equal(d.script, '0-3s: Oi\n[B-ROLL: mar]');
});

test('a busy picture library is asked again, and is never taken for an empty one', async () => {
  const { createLibrary } = require('../video/images'); let asked = 0;
  const busy = { ok: true, status: 200, json: async () => ({ error: { code: 'cirrussearch-too-busy-error' } }) };
  const page = { title: 'File:Atlas.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/a.jpg', thumburl: 'https://upload.wikimedia.org/t.jpg', mime: 'image/jpeg', width: 2000, height: 3000, extmetadata: { License: { value: 'pd' }, LicenseShortName: { value: 'Public domain' } } }] };
  const lib = createLibrary({ waits: [1, 1], fetch: async () => ++asked === 1 ? busy : { ok: true, status: 200, json: async () => ({ query: { pages: { 1: page } } }) } });
  assert.equal((await lib.search('atlas')).length, 1);
  asked = 0; await assert.rejects(createLibrary({ waits: [1, 1], fetch: async () => { asked++; return busy; } }).search('atlas'), /busy/);
  assert.equal(asked, 3);
});
