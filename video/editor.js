'use strict';
// One video edit from the phone's file to the finished Reel. Holds the project,
// answers the window, and calls ffmpeg and the speech process. No Electron here:
// main.js hands in the folders and the dialogs. Nothing is posted or sent.
const fs = require('node:fs'), fsp = require('node:fs/promises'), path = require('node:path'), { fork, execFile } = require('node:child_process');
const Plan = require('./plan'), Script = require('./script'), Captions = require('./captions'), Render = require('./render'), Images = require('./images'), { createTools } = require('./tools');
const { FPS } = Plan, IMAGE = /\.(?:jpe?g|png|webp|heic|heif)$/i, VIDEO = /\.(?:mp4|mov|m4v|webm|mkv)$/i, SOUND = /\.(?:mp3|m4a|wav|aac|ogg|oga|flac|opus)$/i;
const OPTIONS = { captions: true, height: 'normal', grade: true, zoom: true, clean: true };
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const line1 = (s, max) => clean(s, max).replace(/\s+/g, ' ');
const secs = t => { const m = Math.floor(t / 60), s = (t % 60).toFixed(1).padStart(4, '0'); return m + ':' + s; };

function createEditor({ dataDir, outDir, tools, tell = () => {}, library = Images.createLibrary(), forkSpeech = () => fork(path.join(__dirname, 'speech.js'), [], { stdio: 'ignore' }) }) {
  const T = tools || createTools(path.join(dataDir, 'tools')), work = path.join(dataDir, 'project'), saved = path.join(work, 'project.json');
  let p = null, job = null, results = new Map();
  const say = (step, value) => tell({ type: 'progress', step, value });
  const fail = (error, detail) => ({ ok: false, error, detail: detail ? String(detail).slice(0, 300) : undefined });

  function load() { if (p) return p; try { const x = JSON.parse(fs.readFileSync(saved, 'utf8')); if (x.version === 1 && fs.existsSync(x.source.file)) p = x; } catch { /* no edit under way */ } return p; }
  function save() { fs.mkdirSync(work, { recursive: true }); const tmp = saved + '.new'; fs.writeFileSync(tmp, JSON.stringify(p)); fs.renameSync(tmp, saved); }
  // One long task at a time, and it can be stopped.
  async function alone(run) {
    if (job) return fail('busy');
    const abort = job = new AbortController();
    try { return await run(abort.signal); }
    catch (err) { return abort.signal.aborted ? fail('cancelled') : fail(err.code === 'ENOSPC' ? 'space' : ['no-speech', 'no-sound', 'platform'].includes(err.message) ? err.message : 'failed', err.message); }
    finally { job = null; }
  }

  // ---- The edit as it stands ----
  function laid() {
    const line = Plan.timeline(p.sentences, { duration: p.info.duration, music: !!p.music });
    const placed = Plan.placeCues(p.cues, p.sentences, line);
    const end = Plan.closing(line, placed), texts = [...placed.filter(x => x.type === 'text'), ...(end ? [end] : [])];
    const broll = placed.filter(x => x.type === 'broll' && x.cue.asset && fs.existsSync(x.cue.asset.file)), shots = Plan.shots(line, broll);
    return { line, placed, texts, broll, shots: p.options.zoom ? shots : { ...shots, close: [] } };
  }
  const written = L => Captions.build({ words: L.line.words, title: p.title, seconds: L.line.seconds, captions: p.options.captions, height: p.options.height, texts: L.texts.map(t => ({ start: t.start, end: t.end, text: t.cue.text, source: t.cue.quote ? t.cue.source : '' })) });
  // What he asked to be true before a video is delivered. Only what a computer can verify.
  function checks(L) {
    const out = [], add = (id, ok, data) => out.push({ id, ok, ...data }), s = L.line.seconds, slots = p.cues.filter(c => c.type === 'broll'), first = L.line.words[0];
    add('length', s >= 35 && s <= 60, { seconds: +s.toFixed(1) });
    add('hook', !!first && first.s <= 0.4, { text: first ? L.line.words.filter(w => w.sentence === first.sentence).map(w => w.t).join(' ') : '' });
    add('title', !!p.title);
    add('captions', p.options.captions);
    add('rhythm', L.shots.longest <= 3.05, { seconds: +L.shots.longest.toFixed(1) });
    if (slots.length) add('broll', L.broll.length >= slots.length, { have: L.broll.length, want: slots.length });
    const asked = p.cues.filter(c => c.ask); add('quotes', !asked.length, { missing: asked.length, stop: asked.length > 0 });
    const rights = L.broll.filter(b => b.cue.asset.origin === 'own').length; add('rights', true, { own: rights, free: L.broll.length - rights, music: p.music ? p.music.origin : '' });
    if (p.script) add('script', p.script.found / Math.max(1, p.script.words) > 0.85, p.script);
    add('music', !!p.music);
    return out;
  }
  function view() {
    if (!load()) return null;
    const L = laid(), at = new Map(L.placed.map(x => [x.cue.id, x]));
    return {
      name: p.source.name, info: p.info, title: p.title, options: p.options, notes: p.notes, wantsMusic: p.wantsMusic, folder: p.folder ? path.basename(p.folder) : '', music: p.music && { name: p.music.name, origin: p.music.origin, license: p.music.license, author: p.music.author },
      sentences: p.sentences.map(s => ({ id: s.id, keep: s.keep, note: s.note, from: s.words[0].s, words: s.words.map((w, i) => ({ i, t: w.t, key: !!w.key, cut: w.cut || '' })) })),
      cues: p.cues.map(c => ({ id: c.id, type: c.type, sentence: c.at.s, text: c.text, source: c.source || '', ask: !!c.ask, quote: !!c.quote, own: c.type === 'broll' && Images.isOwn(c.text), query: c.type === 'broll' ? Images.queryFor(c.text) : '', start: at.get(c.id)?.start ?? null, end: at.get(c.id)?.end ?? null, asset: c.asset ? { name: c.asset.name, origin: c.asset.origin, license: c.asset.license || '', author: c.asset.author || '', whole: !!c.asset.whole, thumb: c.asset.thumb || '' } : null })),
      auto: L.texts.filter(t => t.auto).map(t => t.cue.text), seconds: L.line.seconds, before: p.info.duration, cuts: L.line.cuts, shots: L.shots.close.length, checks: checks(L), output: p.output || null
    };
  }
  const answer = extra => { save(); return { ok: true, project: view(), ...extra }; };

  // ---- Reading the recording ----
  function listen(job, signal) {
    return new Promise((ok, no) => {
      const child = forkSpeech(); let settled = false;
      const end = (fn, v) => { if (settled) return; settled = true; signal.removeEventListener('abort', stop); child.kill(); fn(v); }, stop = () => end(no, new Error('cancelled'));
      signal.addEventListener('abort', stop);
      child.on('message', m => { if (m.type === 'progress') say('listen', m.value); else if (m.type === 'done') end(ok, m.chunks); else end(no, new Error(m.error)); });
      child.on('error', e => end(no, e)); child.on('exit', () => end(no, new Error('speech process stopped')));
      child.send(job);
    });
  }
  async function start(file, script) {
    return alone(async signal => {
      if (!T.status().ready) return fail('tools');
      if (!VIDEO.test(file)) return fail('type');
      const stat = await fsp.stat(file), info = await Render.info(T.paths.ffmpeg, file);
      if (!info.ok || !info.duration) return fail('type'); if (!info.audio) return fail('no-sound'); if (info.duration > 30 * 60) return fail('long');
      // A new edit replaces the working copies of the last one, never a finished video or a recording.
      p = null; await fsp.rm(work, { recursive: true, force: true }); await fsp.mkdir(path.join(work, 'fonts'), { recursive: true });
      await fsp.copyFile(path.join(__dirname, 'fonts', 'jarvis-captions.ttf'), path.join(work, 'fonts', 'jarvis-captions.ttf'));
      say('sound', 0);
      const sound = await Render.takeSound(T.paths.ffmpeg, file, work, { signal });
      say('listen', 0);
      const chunks = await listen({ pcm: sound.listen, vad: T.paths.vad, model: T.paths.model }, signal);
      const raw = await fsp.readFile(sound.listen), samples = new Float32Array(raw.length >> 1); for (let i = 0; i < samples.length; i++) samples[i] = raw.readInt16LE(i * 2) / 32768;
      const text = clean(String(script || '').replace(/\r\n?/g, '\n').replace(/\n/g, '\u2028'), 20000).replace(/\u2028/g, '\n');
      const r = Plan.read({ chunks, sound: Plan.levels(samples, 16000), script: text });
      if (!r.sentences.length) return fail('no-speech');
      p = { version: 1, source: { file, name: path.basename(file), size: stat.size, mtime: stat.mtimeMs }, info, title: line1(r.title, 90), notes: r.notes, wantsMusic: r.music, script: r.script, sentences: r.sentences, cues: r.cues, options: { ...OPTIONS }, music: null, folder: '', output: null };
      return answer();
    });
  }

  // ---- His changes ----
  // New words for a line keep the times of the old ones.
  function retext(s, text) {
    const next = Script.wordsOf(line1(text, 600)), live = s.words.filter(w => !w.cut); if (!next.length || !live.length) return false;
    let made;
    if (next.length === live.length) made = next.map((t, i) => ({ ...live[i], t }));
    else {
      const pairs = new Map(Script.align(live.map(w => w.t), next).map(([i, j]) => [j, live[i]])); made = [];
      for (let j = 0; j < next.length;) {
        if (pairs.has(j)) { made.push({ ...pairs.get(j), t: next[j++] }); continue; }
        let k = j; while (k < next.length && !pairs.has(k)) k++;
        const from = made.at(-1)?.e ?? live[0].s, to = Math.max(from + 0.05 * (k - j), k < next.length ? pairs.get(k).s : live.at(-1).e);
        for (let n = j; n < k; n++) made.push({ t: next[n], s: from + (to - from) * (n - j) / (k - j), e: from + (to - from) * (n - j + 1) / (k - j) });
        j = k;
      }
    }
    s.words = [...s.words.filter(w => w.cut), ...made].sort((a, b) => a.s - b.s);
    if (!s.words.some(w => w.key)) Plan.pickKeyword(s.words);
    for (const c of p.cues) if (c.at.s === s.id) c.at.i = Math.min(c.at.i, s.words.length - 1);
    return true;
  }
  function edit(c) {
    if (!load()) return fail('none'); if (job) return fail('busy');
    const s = c.sentence !== undefined && p.sentences.find(x => x.id === c.sentence), cue = c.cue !== undefined && p.cues.find(x => x.id === c.cue);
    if (c.do === 'title') p.title = line1(c.text, 90);
    else if (c.do === 'option' && Object.hasOwn(OPTIONS, c.name) && c.name !== 'clean') { if (c.name === 'height' ? !Object.hasOwn(Captions.HEIGHTS, c.value) : typeof c.value !== 'boolean') return fail('invalid'); p.options[c.name] = c.value; }
    else if (c.do === 'keep' && s) { s.keep = c.value === true; }
    else if (c.do === 'text' && s) { if (!retext(s, c.text)) return fail('invalid'); }
    else if (c.do === 'key' && s && s.words[c.word]) s.words[c.word].key = !s.words[c.word].key;
    else if (c.do === 'cut' && s && s.words[c.word]) { if (s.words[c.word].cut) delete s.words[c.word].cut; else s.words[c.word].cut = 'hand'; }
    else if (c.do === 'add' && s && ['broll', 'text'].includes(c.type) && line1(c.text, 200)) p.cues.push({ id: Math.max(0, ...p.cues.map(x => x.id)) + 1, type: c.type, at: { s: s.id, i: 0 }, dur: null, text: line1(c.text, 200), ...(c.type === 'broll' ? { asset: null } : {}) });
    else if (c.do === 'remove' && cue) p.cues = p.cues.filter(x => x !== cue);
    else if (c.do === 'source' && cue && cue.type === 'text') { const q = { source: line1(c.text, 120) }; if (!Script.sourced(q)) return fail('source'); cue.source = q.source; cue.quote = true; cue.ask = false; }
    else if (c.do === 'mine' && cue && cue.type === 'text') { cue.ask = false; cue.quote = false; cue.source = ''; }
    else if (c.do === 'cue-text' && cue && line1(c.text, 300)) cue.text = line1(c.text, 300);
    else if (c.do === 'whole' && cue?.asset) cue.asset.whole = !cue.asset.whole;
    else if (c.do === 'clear' && cue) cue.asset = null;
    else if (c.do === 'no-music') p.music = null;
    else return fail('invalid');
    p.output = null; return answer();
  }

  // ---- Pictures and music ----
  const small = async (input, args, name) => { const out = path.join(work, name); await Render.run(T.paths.ffmpeg, [...args, '-i', input, '-frames:v', '1', '-vf', 'scale=160:200:force_original_aspect_ratio=increase,crop=160:200', '-q:v', '5', '-update', '1', out]); return 'data:image/jpeg;base64,' + (await fsp.readFile(out)).toString('base64'); };
  async function assetFrom(file, extra) {
    let use = file; const still = IMAGE.test(file);
    if (/\.hei[cf]$/i.test(file)) { // photos from the phone; the Mac converts a copy
      use = path.join(work, 'photo-' + Date.now() + '.jpg');
      await new Promise((ok, no) => execFile('/usr/bin/sips', ['-s', 'format', 'jpeg', file, '--out', use], e => e ? no(e) : ok()));
    }
    const info = await Render.info(T.paths.ffmpeg, use); if (!info.ok) throw new Error('type');
    return { file: use, name: path.basename(file), kind: still ? 'image' : 'video', hdr: info.hdr, whole: !still && info.width > info.height * 1.2, thumb: await small(use, [], 'thumb.jpg'), ...extra };
  }
  async function setAsset(id, file) {
    const cue = load()?.cues.find(c => c.id === id && c.type === 'broll'); if (!cue || !(IMAGE.test(file) || VIDEO.test(file))) return fail('type');
    try { cue.asset = await assetFrom(file, { origin: 'own' }); } catch (err) { return fail('type', err.message); }
    p.output = null; return answer();
  }
  // His own clips, matched by the words in the file name: "cozinha 1.mp4" for [B-ROLL: minha cozinha].
  async function setFolder(dir) {
    if (!load()) return fail('none');
    const files = (await fsp.readdir(dir, { withFileTypes: true })).filter(f => f.isFile() && (IMAGE.test(f.name) || VIDEO.test(f.name)) && !f.name.startsWith('.')).map(f => f.name), used = new Set(); let matched = 0;
    const stem = w => w.slice(0, 5), words = t => Script.fold(t).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(?:minha|meu|meus|minhas|com|para|dos|das|uma|img|mov|mp4|jpg|jpeg|png|tela)$/.test(w)).map(stem);
    for (const cue of p.cues.filter(c => c.type === 'broll' && !c.asset)) {
      const want = new Set(words(cue.text)); let best = null, top = 0;
      for (const f of files) { const n = words(f).filter(w => want.has(w)).length - (used.has(f) ? 0.5 : 0); if (n > top) { top = n; best = f; } }
      if (best) { try { cue.asset = await assetFrom(path.join(dir, best), { origin: 'own' }); used.add(best); matched++; } catch { /* unreadable file: the slot stays open */ } }
    }
    p.folder = dir; p.output = null; return answer({ matched, files: files.length });
  }
  async function search(kind, query) {
    try {
      const items = await library.search(query, kind), out = [];
      results = new Map(items.map((x, i) => [i + 1, { ...x, kind }]));
      const thumbs = kind === 'image' ? await Promise.all(items.map(x => library.thumb(x).catch(() => ''))) : [];
      items.forEach((x, i) => out.push({ n: i + 1, title: x.title, author: x.author, license: x.license, seconds: x.seconds, thumb: thumbs[i] || '' }));
      return { ok: true, items: out };
    } catch (err) { return fail('network', err.message); }
  }
  async function choose(n, cueId) {
    const item = results.get(n); if (!load() || !item) return fail('none');
    try {
      const body = await library.download(item, item.kind), ext = item.kind === 'image' ? (body[0] === 0x89 ? '.png' : body[0] === 0x52 ? '.webp' : '.jpg') : /mpeg/.test(item.mime) ? '.mp3' : '.ogg';
      const dir = path.join(work, 'assets'); await fsp.mkdir(dir, { recursive: true });
      const file = path.join(dir, item.kind + '-' + Date.now() + ext); await fsp.writeFile(file, body);
      const credit = { origin: 'commons', name: item.title, author: item.author, license: item.license, page: item.page };
      if (item.kind === 'image') { const cue = p.cues.find(c => c.id === cueId && c.type === 'broll'); if (!cue) return fail('none'); cue.asset = await assetFrom(file, credit); }
      else p.music = { file, ...credit };
      p.output = null; return answer();
    } catch (err) { return fail('network', err.message); }
  }
  async function setMusic(file) {
    if (!load()) return fail('none'); if (!SOUND.test(file)) return fail('type');
    const info = await Render.info(T.paths.ffmpeg, file); if (!info.audio) return fail('type');
    p.music = { file, name: path.basename(file), origin: 'own' }; p.output = null; return answer();
  }

  // ---- Looking and exporting ----
  const sourceAt = (line, t) => { const f = Math.floor(t * FPS), s = line.segments.find(x => f < x.out + x.to - x.from) || line.segments.at(-1); return (s.from + Math.max(0, f - s.out)) / FPS; };
  async function still(t, name, extra = {}) {
    const L = laid(), time = Math.max(0, Math.min(L.line.seconds - 0.1, Number(t) || 0)), out = path.join(work, name);
    if (!extra.ass) fs.writeFileSync(path.join(work, 'edit.ass'), written(L));
    const over = extra.plain ? null : L.broll.find(b => time >= b.start && time < b.end), close = !extra.plain && L.shots.close.some(c => time >= c.start && time < c.end);
    await Render.run(T.paths.ffmpeg, Render.stillArgs({ asset: over?.cue.asset, source: p.source.file, info: p.info, at: sourceAt(L.line, time), time: extra.ass ? 1 : time, grade: p.options.grade, close, ...extra }, out), { cwd: work });
    return out;
  }
  async function preview(t) {
    if (!load()) return fail('none'); if (job) return fail('busy');
    try { return { ok: true, image: 'data:image/jpeg;base64,' + (await fsp.readFile(await still(t, 'look.jpg', { width: 540 }))).toString('base64') }; } catch (err) { return fail('failed', err.message); }
  }
  // Each press of "another frame" looks at another moment of his face.
  async function makeCover(out, n) {
    const L = laid(), good = L.line.words.filter(w => w.key), w = good[(n * 3 + 1) % Math.max(1, good.length)] || L.line.words[0];
    fs.writeFileSync(path.join(work, 'cover.ass'), Captions.cover(p.title || L.line.words.slice(0, 5).map(x => x.t).join(' ')));
    await fsp.copyFile(await still(w.s + 0.08, 'cover.jpg', { ass: 'cover.ass', plain: true, dark: true }), out);
    return 'data:image/jpeg;base64,' + (await fsp.readFile(await still(w.s + 0.08, 'cover-small.jpg', { ass: 'cover.ass', plain: true, dark: true, width: 360 }))).toString('base64');
  }
  function freeFolder() {
    const base = (p.title || path.parse(p.source.name).name).replace(/[/\\:*?"<>|\u0000-\u001f]/g, ' ').replace(/^\.+/, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Reel';
    for (let i = 1; ; i++) { const dir = path.join(outDir, base + (i > 1 ? ' ' + i : '')); try { fs.mkdirSync(outDir, { recursive: true }); fs.mkdirSync(dir); return dir; } catch (err) { if (err.code !== 'EEXIST') throw err; } }
  }
  async function exportVideo() {
    if (!load()) return fail('none');
    return alone(async signal => {
      const L = laid(); if (!L.line.frames) return fail('empty');
      if (checks(L).some(c => c.stop)) return fail('quote');
      if (!fs.existsSync(p.source.file)) return fail('source-gone');
      if (p.music && !fs.existsSync(p.music.file)) return fail('music-gone');
      const dir = freeFolder(), video = path.join(dir, 'video.mp4'), part = path.join(work, 'video.part.mp4');
      try {
        say('render', 0);
        fs.writeFileSync(path.join(work, 'edit.ass'), written(L));
        Render.cutVoice(path.join(work, 'voice.pcm'), path.join(work, 'voice.wav'), L.line.segments);
        const plan = { source: p.source.file, info: p.info, segments: L.line.segments, frames: L.line.frames, close: L.shots.close, broll: L.broll.map(b => ({ start: b.start, end: b.end, asset: b.cue.asset })), voice: path.join(work, 'voice.wav'), music: p.music?.file || '', grade: p.options.grade };
        await Render.run(T.paths.ffmpeg, Render.videoArgs(plan, part), { cwd: work, signal, onTime: t => say('render', Math.min(1, t / L.line.seconds)) });
        say('finish', 1);
        const made = await Render.info(T.paths.ffmpeg, part), loud = await Render.loudness(T.paths.ffmpeg, part, signal);
        if (!made.ok || made.width !== Captions.W || made.height !== Captions.H || Math.abs(made.duration - L.line.seconds) > 0.25) throw new Error('the exported file does not match the edit');
        const thumb = await makeCover(path.join(dir, 'capa.jpg'), 0);
        await fsp.copyFile(part, video); await fsp.rm(part, { force: true });
        const files = await extras(dir, L);
        const now = await fsp.stat(p.source.file), same = now.size === p.source.size && now.mtimeMs === p.source.mtime;
        p.output = { dir, folder: path.basename(dir), seconds: +made.duration.toFixed(1), loudness: loud, original: same, cover: 0, thumb, size: (await fsp.stat(video)).size, files };
        return answer();
      } catch (err) { await fsp.rm(dir, { recursive: true, force: true }); await fsp.rm(part, { force: true }); throw err; } // only the folder made above
    });
  }
  async function extras(dir, L) {
    const kit = path.join(dir, 'material'); await fsp.mkdir(kit);
    await fsp.writeFile(path.join(kit, 'legendas.srt'), Captions.srt(L.line.words));
    await fsp.copyFile(path.join(work, 'voice.wav'), path.join(kit, 'voz-cortada.wav'));
    let n = 0;
    for (const b of L.broll) { b.copy = 'broll-' + String(++n).padStart(2, '0') + path.extname(b.cue.asset.file).toLowerCase(); await fsp.copyFile(b.cue.asset.file, path.join(kit, b.copy)); }
    let song = ''; if (p.music) { song = 'musica' + path.extname(p.music.file).toLowerCase(); await fsp.copyFile(p.music.file, path.join(kit, song)); }
    await fsp.writeFile(path.join(dir, 'fontes.md'), credits(L, song)); await fsp.writeFile(path.join(dir, 'capcut.md'), steps(L, song));
    return ['video.mp4', 'capa.jpg', 'fontes.md', 'capcut.md', 'material'];
  }
  const owned = a => a.origin === 'own' ? 'arquivo seu (os direitos são por sua conta)' : `${a.license}, Wikimedia Commons, autor: ${a.author}, ${a.page}`;
  function credits(L, song) {
    const open = p.cues.filter(c => c.type === 'broll' && !L.broll.some(b => b.cue === c));
    return ['# Imagens e música: ' + (p.title || p.source.name), '', ...(L.broll.length ? L.broll.map(b => `- **${secs(b.start)} a ${secs(b.end)}**: ${b.cue.text}. Arquivo \`material/${b.copy}\` (${b.cue.asset.name}). Fonte: ${owned(b.cue.asset)}`) : ['Nenhum B-roll neste vídeo.']),
      ...(open.length ? ['', '## Pedidos no roteiro e não usados', ...open.map(c => '- ' + c.text)] : []), '', '## Música', p.music ? `- \`material/${song}\` (${p.music.name}). Fonte: ${owned(p.music)}` : 'Sem música.', ''].join('\n');
  }
  function steps(L, song) {
    const key = L.line.words.filter(w => w.key).map(w => Captions.clean(w.t).replace(/[,.;:!?]+$/, ''));
    return ['# Refazer ou ajustar no CapCut', '', 'Este vídeo foi editado no JARVIS, não no CapCut. Para mudar um detalhe, importe `video.mp4` e ajuste por cima. Para refazer do zero, siga os passos.', '',
      '1. Crie um projeto 9:16, 1080x1920, 30 quadros por segundo, e importe a gravação original e a pasta `material`.',
      '2. Corte a gravação e deixe só estes trechos, nesta ordem:', ...L.line.segments.map((s, i) => `   - ${i + 1}. de ${secs(s.from / FPS)} a ${secs(s.to / FPS)}`),
      '3. Silencie a gravação e coloque `voz-cortada.wav` embaixo: é a voz sem ruído, já nos mesmos cortes. Volume final perto de -14 LUFS.',
      '4. Enquadramento: zoom de 107% nestes trechos: ' + (L.shots.close.length ? L.shots.close.map(c => `${secs(c.start)} a ${secs(c.end)}`).join('; ') : 'nenhum') + '.',
      '5. B-roll por cima, em tela cheia: ' + (L.broll.length ? L.broll.map(b => `\`${b.copy}\` de ${secs(b.start)} a ${secs(b.end)}`).join('; ') : 'nenhum') + '.',
      `6. Título fixo no topo, do início ao fim: "${p.title || 'sem título'}".`,
      '7. Legendas: Texto, Importar legendas, `legendas.srt`. Fonte grossa, branca, contorno escuro, centro inferior. Em amarelo: ' + key.join(', ') + '.',
      '8. Textos na tela: ' + (L.texts.length ? L.texts.map(t => `"${t.cue.text}"${t.cue.quote ? ' (' + t.cue.source + ')' : ''} de ${secs(t.start)} a ${secs(t.end)}`).join('; ') : 'nenhum') + '.',
      '9. Música: ' + (p.music ? `\`${song}\`, bem baixa, com redução automática quando você fala, subindo de leve no final.` : 'nenhuma.'),
      '10. Cor: ' + (p.options.grade ? 'contraste um pouco maior, sombras um pouco mais escuras e temperatura levemente mais quente.' : 'sem ajuste.'), ''].join('\n');
  }
  async function nextCover() {
    if (!load()?.output) return fail('none'); if (job) return fail('busy');
    try { p.output.cover++; p.output.thumb = await makeCover(path.join(p.output.dir, 'capa.jpg'), p.output.cover); return answer(); } catch (err) { return fail('failed', err.message); }
  }
  return {
    status: () => ({ ok: true, tools: T.status(), project: load() ? view() : null, busy: !!job }),
    install: () => alone(async signal => { await T.install({ signal, onProgress: v => say('install', v) }); return { ok: true, tools: T.status() }; }),
    start, edit, setAsset, setFolder, setMusic, search, choose, preview, exportVideo, nextCover,
    cancel: () => { job?.abort(); return { ok: true }; }, outputDir: () => load()?.output?.dir || null
  };
}
module.exports = { createEditor, VIDEO, IMAGE, SOUND };
