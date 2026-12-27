'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const SB = require('../renderer/secondbrain.js');
const root = path.join(__dirname, '..');

// --- command parsing EN/PT ---
for (const [text, lang] of [
  ['second brain', 'en'], ['Jarvis, second brain', 'en'],
  ['show me my second brain', 'en'], ['open my second brain please', 'en'],
  ['my second brain.', 'en'], ['second-brain', 'en'],
  ['segundo cérebro', 'pt'], ['segundo cerebro', 'pt'],
  ['mostra o meu segundo cérebro', 'pt'],
  ['Jarvis, abre o segundo cérebro!', 'pt'],
  ['o meu segundo cérebro, por favor.', 'pt']
]) assert.deepStrictEqual(SB.detectCommand(text),
  { type: 'second-brain', lang }, text);

for (const [text, lang, thought] of [
  ['capture: buy trail shoes before the long run', 'en',
    'buy trail shoes before the long run'],
  ['Jarvis, capture this: video idea about compound habits', 'en',
    'video idea about compound habits'],
  ['note this: call the coach about Sunday', 'en',
    'call the coach about Sunday'],
  ['add to inbox: renew the library book', 'en', 'renew the library book'],
  ['captura: ideia para o canal sobre juros compostos', 'pt',
    'ideia para o canal sobre juros compostos'],
  ['anota isto: falar com o coach no domingo', 'pt',
    'falar com o coach no domingo'],
  ['guarda isto: rever a decisão da poupança', 'pt',
    'rever a decisão da poupança']
]) assert.deepStrictEqual(SB.detectCommand(text),
  { type: 'capture', lang, thought, truncated: false }, text);

// No thought: ask, never invent one.
assert.deepStrictEqual(SB.detectCommand('capture:'),
  { type: 'capture', lang: 'en', thought: null, truncated: false });
assert.deepStrictEqual(SB.detectCommand('captura: depois'),
  { type: 'capture', lang: 'pt', thought: null, truncated: false });
// Exact words: trailing please/Jarvis belong to the thought.
assert.strictEqual(SB.detectCommand('capture: ring Jarvis please').thought,
  'ring Jarvis please');
// Over-long thought: trimmed to the bound and flagged, never silent.
const longCap = SB.detectCommand('capture: ' + 'x'.repeat(2500));
assert.strictEqual(longCap.thought.length, SB.MAX_THOUGHT_CHARS);
assert.strictEqual(longCap.truncated, true);
assert.ok(/trimmed to 2000/.test(
  SB.captureSavedLine('en', true, 'Inbox/2026-12-21.md', false, true)));
assert.ok(/what is the thought/i.test(SB.askThoughtLine('en', true)));
assert.ok(/qual é o pensamento/i.test(SB.askThoughtLine('pt', true)));

// --- hijack guards: ordinary chat passes through ---
for (const text of [
  'my second brain is full of ideas today',
  'the second brain concept is interesting',
  'second brain apps are everywhere now',
  'o segundo cérebro é uma boa ideia',
  'capture the moment on camera',
  'capture this feeling in the video',
  'note this down in your diary later',
  'captura de ecrã do gráfico, por favor',
  'anota isto na agenda de amanhã',
  '', '   ', 'hello Jarvis'
]) assert.strictEqual(SB.detectCommand(text), null, text);

// Partial-transcript caption suppression is broader than parsing.
assert.strictEqual(SB.captureCaptionLang('capture: my private'), 'en');
assert.strictEqual(SB.captureCaptionLang('Jarvis, captura isto'), 'pt');
assert.strictEqual(SB.captureCaptionLang('anotar isto: segredo'), 'pt');
assert.strictEqual(SB.captureCaptionLang('second brain'), null);
assert.ok(/off camera/.test(SB.showcaseUserCaption('en')));
assert.ok(/fora de câmara/.test(SB.showcaseAckCaption('pt')));

// --- counting: real files only, paths + wikilinks, no text out ---
const notes = [
  { path: 'Home.md', text: '# Home [[Wiki/index]] [[Inbox/README|Inbox]]' },
  { path: 'Inbox/README.md', text: 'capture guidance [[Home]]' },
  { path: 'Inbox/2026-12-21.md', text: '- 09:00 secret personal thought' },
  { path: 'Inbox/2026-12-20.md', text: '- 22:00 another secret' },
  { path: 'Wiki/index.md', text: '[[Wiki/idea-one]] [[Templates/zettel-note]]' },
  { path: 'Wiki/idea-one.md', text: 'private claim [[Home]]' },
  { path: 'Templates/daily-note.md', text: '---\ntype: daily\n---' },
  { path: 'Templates/zettel-note.md', text: '---\ntype: zettel\n---' },
  { path: 'Memory/profile.md', text: 'private profile' },
  { path: 'Memory/journal/2026-12-21.md', text: 'private journal' },
  { path: 'Memory/journal/README.md', text: 'journal guidance' },
  { path: 'Channel/Channel.md', text: 'private channel [[Home]]' },
  { path: '', text: 'malformed' }, null, { text: 'no path' }
];
const counts = SB.countVault(notes);
assert.strictEqual(counts.total, 12);
assert.strictEqual(counts.capped, false);
assert.strictEqual(counts.inbox, 3);
assert.strictEqual(counts.inboxCaptures, 2); // README is not a capture day
assert.strictEqual(counts.wiki, 2);
assert.strictEqual(counts.templatesPresent, 2);
assert.strictEqual(counts.templatesTotal, 5);
assert.strictEqual(counts.memory, 1);
assert.strictEqual(counts.journal, 1); // journal README excluded
assert.strictEqual(counts.links, 7);
assert.ok(!JSON.stringify(counts).includes('secret'));

const states = SB.templateStates(notes);
assert.strictEqual(states.find(t => t.id === 'daily-note').present, true);
assert.strictEqual(states.find(t => t.id === 'project').present, false);
assert.ok(Object.isFrozen(SB.TEMPLATES) && SB.TEMPLATES.every(Object.isFrozen));

// The vault:read cap is labelled, never silently truncated.
const many = Array.from({ length: 200 }, (_, i) =>
  ({ path: 'Wiki/note-' + i + '.md', text: '' }));
assert.strictEqual(SB.countVault(many).capped, false); // 200 notes is no longer a limit
assert.strictEqual(SB.countVault(many, 7).capped, true);
// Wiki README is guidance (not a wiki note); Templates/ links are
// boilerplate and never inflate the link count.
const honest = SB.countVault([
  { path: 'Wiki/README.md', text: '[[Home]] [[Wiki/index]]' },
  { path: 'Wiki/index.md', text: '[[Home]]' },
  { path: 'Templates/zettel-note.md', text: '[[Home]] [[Wiki/index]]' }
]);
assert.strictEqual(honest.wiki, 1);
assert.strictEqual(honest.links, 3); // wiki readme+index count, template does not
// Capped read: an unseen template is "not seen", never "missing".
const cappedView = SB.composeSecondBrain({
  notes: many, skipped: 7, vaultState: 'connected', captureReady: true,
  lang: 'en', formal: true });
assert.ok(/not seen in the 200 notes read/.test(
  cappedView.sections.flatMap(x => x.lines).join('\n')));
assert.ok(!/missing from vault/.test(
  cappedView.sections.flatMap(x => x.lines).join('\n')));

// --- compose: connected HUD, counts + templates + capture guidance ---
const view = SB.composeSecondBrain({
  notes, vaultState: 'connected', captureReady: true, lang: 'en', formal: true
});
assert.strictEqual(view.connected, true);
assert.ok(/Second brain connected, sir: 12 notes read/.test(view.summary));
assert.ok(/capture: <thought>/.test(view.summary));
const allLines = view.sections.flatMap(s => [s.title, ...s.lines]).join('\n');
assert.ok(/Daily note/.test(allLines) && /present in vault/.test(allLines));
assert.ok(/Project/.test(allLines) && /missing from vault/.test(allLines));
assert.ok(/AI proposes; you approve/.test(allLines));
assert.ok(!/secret personal|private claim|private profile/.test(
  JSON.stringify(view)), 'note text never renders in the HUD');

// Capture off is stated, not hidden.
const off = SB.composeSecondBrain({
  notes, vaultState: 'connected', captureReady: false, lang: 'en', formal: true
});
assert.ok(/Capture is off/.test(off.summary));

// --- compose: not connected = honest, no invented counts ---
for (const vaultState of ['none', 'missing', 'unreadable']) {
  const v = SB.composeSecondBrain({ notes: [], vaultState, lang: 'en', formal: true });
  assert.strictEqual(v.connected, false, vaultState);
  assert.strictEqual(v.counts, null, vaultState);
  assert.ok(/not connected yet/.test(v.summary), vaultState);
  assert.ok(/not invented any counts/.test(v.summary), vaultState);
  assert.ok(v.templates.every(t => t.present === null), vaultState);
  assert.ok(/ready in vault-template/.test(
    v.sections.flatMap(s => s.lines).join('\n')), vaultState);
}
const ptNone = SB.composeSecondBrain({ notes: [], vaultState: 'none', lang: 'pt', formal: true });
assert.ok(/ainda não ligado, senhor/.test(ptNone.summary));

// --- showcase: counts only, no paths/titles/text on camera ---
const cam = SB.composeSecondBrain({
  notes, vaultState: 'connected', captureReady: true,
  lang: 'en', formal: true, showcase: true
});
assert.deepStrictEqual(cam.templates, []);
assert.ok(/12 notes/.test(cam.summary) && /Details off camera/.test(cam.summary));
const camText = JSON.stringify(cam.sections);
assert.ok(!/secret|private|Templates\/|Inbox\/2026|Daily note/.test(camText),
  'showcase sections are counts only');
const camOff = SB.composeSecondBrain({
  notes: [], vaultState: 'none', lang: 'pt', formal: true, showcase: true
});
assert.ok(/sem contagens inventadas/.test(JSON.stringify(camOff.sections)));

// PT connected summary.
const ptView = SB.composeSecondBrain({
  notes, vaultState: 'connected', captureReady: true, lang: 'pt', formal: true
});
assert.ok(/Segundo cérebro ligado, senhor: 12 notas lidas/.test(ptView.summary));
assert.ok(/captura: <pensamento>/.test(ptView.summary));

// --- capture entry + saved/refused lines ---
assert.strictEqual(
  SB.captureEntry({ time: '09:41', thought: '  one\n  thought  ' }),
  '\n- 09:41 one thought\n');
assert.strictEqual(SB.captureEntry({ thought: '# not a heading' }),
  '\n- # not a heading\n');
assert.strictEqual(SB.captureEntry({ time: '99:99', thought: 'x' }),
  '\n- x\n'); // impossible clock never filed
assert.ok(/saved to Inbox\/2026-12-21\.md/.test(
  SB.captureSavedLine('en', true, 'Inbox/2026-12-21.md', false)));
const camSaved = SB.captureSavedLine('en', true, 'Inbox/2026-12-21.md', true);
assert.ok(/off camera/.test(camSaved) && !camSaved.includes('Inbox/'));
for (const reason of ['no-vault', 'write-off', 'no-bridge', 'failed']) {
  assert.ok(/nothing was saved/i.test(SB.captureRefusedLine('en', true, reason)), reason);
  assert.ok(/nada foi guardado/i.test(SB.captureRefusedLine('pt', true, reason)), reason);
}

// --- vault-template upgrade: original shapes, frontmatter, links ---
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
for (const t of SB.TEMPLATES) {
  const text = read(path.join('vault-template', t.path));
  assert.ok(text.startsWith('---\n'), t.path + ' has YAML frontmatter');
  assert.ok(/\ntype: /.test(text) && /\ntags: /.test(text) &&
    /\nstatus: /.test(text), t.path + ' frontmatter fields');
  assert.ok(text.includes('[[Home]]'), t.path + ' links Home');
}
assert.ok(/book \/ article \/ video/.test(read('vault-template/Templates/source-note.md')));
assert.ok(/One idea per note/.test(read('vault-template/Templates/zettel-note.md')));
const inbox = read('vault-template/Inbox/README.md');
assert.ok(/capture: <thought>/.test(inbox) && /captura: <pensamento>/.test(inbox));
assert.ok(/without your approval/.test(inbox));
const wiki = read('vault-template/Wiki/README.md');
assert.ok(/without your approval/.test(wiki) && /never|Nothing is/.test(wiki));
assert.ok(/\[\[Wiki\/README\]\]/.test(read('vault-template/Wiki/index.md')));
const home = read('vault-template/Home.md');
for (const link of ['[[Inbox/README|Inbox]]', '[[Wiki/index|Wiki index]]',
  '[[Templates/README|Templates]]', '[[Templates/daily-note|daily note]]',
  '[[Memory/profile|Profile]]', '[[Channel]]'])
  assert.ok(home.includes(link), 'Home links ' + link);
// Generic placeholders only: no personal facts in the template.
const templateText = ['vault-template/Home.md', 'vault-template/Inbox/README.md',
  'vault-template/Wiki/README.md', 'vault-template/Wiki/index.md',
  ...SB.TEMPLATES.map(t => path.join('vault-template', t.path))]
  .map(read).join('\n');
assert.ok(!/Example City|Example Company|Example Mountain|snus|Garmin/i.test(templateText),
  'vault template stays generic');

// Templates are boilerplate, not memory: brain context excludes
// Templates/ but keeps real Inbox/Wiki notes eligible.
const Brain = require('../renderer/brain.js');
const ctx = Brain.memoryContext([
  { path: 'Templates/zettel-note.md', text: 'compound habits placeholder' },
  { path: 'Wiki/compound-habits.md', text: 'compound habits claim' },
  { path: 'Inbox/2026-12-21.md', text: 'compound habits capture' }
], 'compound habits');
assert.ok(!ctx.some(n => n.path.startsWith('Templates/')));
assert.ok(ctx.some(n => n.path.startsWith('Wiki/')));

// --- wiring: chip, script order, typed + realtime routing ---
const html = read('renderer/index.html');
assert.ok(html.includes('data-chip="secondbrain"') && html.includes('secondbrain.js'));
assert.ok(html.indexOf('src="rituals.js"') < html.indexOf('src="secondbrain.js"') &&
  html.indexOf('src="secondbrain.js"') < html.indexOf('src="app.js"'),
  'secondbrain.js must load after rituals, before app.js');
const app = read('renderer/app.js');
assert.ok(app.includes('JarvisSecondBrain.detectCommand') && app.includes('runSecondBrain'));
assert.ok(app.includes('runSecondBrain(sb, { quiet: true })'),
  'realtime voice renders the second-brain HUD quietly');
assert.ok(app.includes('JarvisSecondBrain.captureCaptionLang'),
  'partial capture transcripts stay off camera');
assert.ok(app.includes('showcase: showcaseState.active'),
  'second brain composes counts-only while showcase is active');
assert.ok(app.includes("settings.writeMemory === false") &&
  app.includes('appendInbox'),
  'capture respects the vault-writing toggle');
assert.ok(app.includes('redactSecrets(cmd.thought)'),
  'secrets are redacted before capture is filed');

// Bridge: append-only Inbox write via the hardened shared writer.
const main = read('main.js');
assert.ok(main.includes("ipcMain.handle('vault:appendInbox'"));
assert.ok(main.includes("subdirParts: ['Inbox']"));
assert.ok(main.includes('isOurSender(e)'),
  'only our own window may write to the vault');
assert.ok(main.includes('redactSecrets(entry)'),
  'main redacts again before filing (defence in depth)');
assert.ok(read('preload.js').includes('appendInbox'));
assert.ok(app.includes('localDateISO(now)'),
  'capture/journal filed by local date, not UTC');
assert.ok(app.includes("content: (pt ? 'Captura: ' : 'Capture: ') + thought"),
  'persisted history carries the redacted thought, never the raw one');

// vaultappend.js: real-filesystem safety (symlinks, dates, shapes).
const os = require('os');
const { appendDailyNote, appendBriefingTask, isRealDateISO } = require('../vaultappend.js');
assert.strictEqual(isRealDateISO('2026-12-21'), true);
assert.strictEqual(isRealDateISO('2026-02-30'), false);
assert.strictEqual(isRealDateISO('2026-13-01'), false);
assert.strictEqual(isRealDateISO('../../etc'), false);
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-vault-'));
  const vault = path.join(tmp, 'vault'); fs.mkdirSync(vault);
  const outside = path.join(tmp, 'outside'); fs.mkdirSync(outside);
  const entry = '\n- 09:41 buy trail shoes\n';
  const pattern = /^\n- (?:\d{2}:\d{2} )?[^\n\r\0]{1,2100}\n$/;
  const cap = (over) => appendDailyNote(Object.assign(
    { vaultPath: vault, subdirParts: ['Inbox'], dateISO: '2026-12-21',
      entry, header: '# Inbox 2026-12-21\n', entryPattern: pattern }, over));
  let r = await cap({});
  assert.deepStrictEqual(r, { ok: true, file: 'Inbox/2026-12-21.md' });
  r = await cap({ entry: '\n- 10:00 second thought\n' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(fs.readFileSync(path.join(vault, r.file), 'utf8'),
    '# Inbox 2026-12-21\n' + entry + '\n- 10:00 second thought\n');
  // Missing vault is refused, never silently recreated.
  r = await cap({ vaultPath: path.join(tmp, 'no-such-vault') });
  assert.strictEqual(r.ok, false);
  assert.ok(!fs.existsSync(path.join(tmp, 'no-such-vault')));
  // Relative path, impossible date, multi-line entry, huge entry.
  assert.strictEqual((await cap({ vaultPath: 'relative/vault' })).ok, false);
  assert.strictEqual((await cap({ dateISO: '2026-02-30' })).ok, false);
  assert.strictEqual((await cap({ entry: '\n- ok\n# injected heading\n' })).ok, false);
  assert.strictEqual((await cap({ entry: '\n- ' + 'x'.repeat(6000) + '\n' })).ok, false);
  // Symlinked Inbox folder cannot redirect the append outside.
  const vault2 = path.join(tmp, 'vault2'); fs.mkdirSync(vault2);
  fs.symlinkSync(outside, path.join(vault2, 'Inbox'));
  r = await cap({ vaultPath: vault2 });
  assert.strictEqual(r.ok, false);
  assert.ok(!fs.existsSync(path.join(outside, '2026-12-21.md')));
  // Symlinked daily file cannot redirect the append either.
  const vault3 = path.join(tmp, 'vault3');
  fs.mkdirSync(path.join(vault3, 'Inbox'), { recursive: true });
  const target = path.join(outside, 'target.md');
  fs.writeFileSync(target, 'original\n');
  fs.symlinkSync(target, path.join(vault3, 'Inbox', '2026-12-21.md'));
  r = await cap({ vaultPath: vault3 });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(fs.readFileSync(target, 'utf8'), 'original\n');
  // Errors never carry absolute paths back to the renderer.
  assert.ok(!String(r.error).includes(tmp));
  // v0.24 remember/remind: fixed Memory/briefing.md, one
  // checkbox line only, symlink refusal, path-free errors.
  const vault4 = path.join(tmp, 'vault4'); fs.mkdirSync(vault4);
  r = await appendBriefingTask({ vaultPath: vault4,
    entry: '\n- [ ] Call Alex (due: 2026-12-23)\n' });
  assert.deepStrictEqual(r, { ok: true, file: 'Memory/briefing.md' });
  assert.strictEqual(
    fs.readFileSync(path.join(vault4, 'Memory', 'briefing.md'), 'utf8'),
    '# Briefing\n\n- [ ] Call Alex (due: 2026-12-23)\n');
  for (const bad of [
    '\n- [ ] ok\n# injected heading\n',
    '- [ ] no leading newline\n',
    '\n- [ ] ' + 'x'.repeat(700) + '\n',
    '\n- not a checkbox\n', '', null
  ]) assert.strictEqual((await appendBriefingTask(
    { vaultPath: vault4, entry: bad })).ok, false, 'refused task shape');
  const vault5 = path.join(tmp, 'vault5'); fs.mkdirSync(vault5);
  fs.symlinkSync(outside, path.join(vault5, 'Memory'));
  r = await appendBriefingTask({ vaultPath: vault5,
    entry: '\n- [ ] escape\n' });
  assert.strictEqual(r.ok, false);
  assert.ok(!fs.existsSync(path.join(outside, 'briefing.md')));
  assert.ok(!String(r.error).includes(tmp));
  fs.rmSync(tmp, { recursive: true, force: true });
})().then(() => {
  // Redaction: password/card phrases never filed verbatim.
  const red = Brain.redactSecrets(
    'pass' + 'word is hunter2, sen' + 'ha: abc123, ' +
    'card 4242 4242 4242 4242, meet 2026-12-21 14:00');
  assert.ok(!red.includes('hunter2') && !red.includes('abc123'));
  assert.ok(!red.includes('4242'));
  assert.ok(red.includes('2026-12-21')); // ordinary dates survive
  console.log('secondbrain.test.js PASS');
}).catch((err) => { console.error(err); process.exit(1); });

// Personality honesty lines for brain + realtime voice.
const personality = read('renderer/personality.js');
assert.ok(personality.includes('Second brain ("second brain" / "segundo cérebro")'));
assert.ok(personality.includes('never claim a thought was captured'));
assert.ok(personality.includes('without repeating the captured thought'));

// Version, test chain, README, changelog.
const pkg = JSON.parse(read('package.json'));
assert.strictEqual(pkg.version, '0.51.2.1');
assert.ok(pkg.scripts.test.includes('test/*.test.js'));
const readme = read('README.md');
assert.ok(/Second brain — Obsidian vault upgrade \(v0\.10\.0\)/.test(readme));
assert.ok(/no third-party code, skills or template text is\s+installed or copied/.test(readme));
assert.ok(/previous local v0\.32 installation/.test(readme),
  'rollback must name the previous local v0.32 installation');
const changelog = require('../renderer/changelog.js').CHANGELOG;
assert.ok(/v0\.51\.2\.1/.test(changelog[0].title));
assert.ok(/v0\.51\.2/.test(changelog[1].title));
assert.ok(/v0\.51\.1/.test(changelog[2].title));
assert.ok(/v0\.50\.1/.test(changelog[3].title));
assert.ok(/v0\.50\.0/.test(changelog[4].title));
assert.ok(/v0\.49\.6/.test(changelog[5].title));
assert.ok(/v0\.49\.5/.test(changelog[6].title));
assert.ok(/v0\.49\.4/.test(changelog[7].title));
assert.ok(/v0\.49\.3/.test(changelog[8].title));
assert.ok(/v0\.49\.2/.test(changelog[9].title));
assert.ok(/v0\.49\.1/.test(changelog[10].title));
assert.ok(/v0\.49\.0/.test(changelog[11].title));
assert.ok(/v0\.48\.2/.test(changelog[12].title));
assert.ok(/v0\.48\.1/.test(changelog[13].title));
assert.ok(/v0\.48\.0/.test(changelog[14].title));
assert.ok(/v0\.47\.0/.test(changelog[15].title));
assert.ok(/v0\.46\.0/.test(changelog[16].title));
assert.ok(/v0\.45\.0/.test(changelog[17].title));
assert.ok(/v0\.43\.0/.test(changelog[18].title));
assert.ok(/v0\.42\.1/.test(changelog[19].title));
assert.ok(/v0\.42\.0/.test(changelog[20].title));
assert.ok(/v0\.41\.0/.test(changelog[21].title));
assert.ok(/v0\.40\.1/.test(changelog[22].title));
assert.ok(/v0\.38\.2/.test(changelog[23].title));
assert.ok(/v0\.39\.0/.test(changelog[24].title));
assert.ok(/v0\.38\.1/.test(changelog[25].title));
assert.ok(/v0\.38\.0/.test(changelog[26].title));
assert.ok(/v0\.37\.0/.test(changelog[27].title));
assert.ok(/v0\.36\.0/.test(changelog[28].title));
assert.ok(/v0\.35\.0/.test(changelog[29].title));
assert.ok(/v0\.34\.0/.test(changelog[30].title));
assert.ok(/v0\.33\.1/.test(changelog[31].title));
assert.ok(/v0\.33\.0/.test(changelog[32].title));
assert.ok(/v0\.32\.0/.test(changelog[33].title));
assert.ok(/v0\.31\.0/.test(changelog[34].title));
assert.ok(/v0\.30\.0/.test(changelog[35].title));
assert.ok(/v0\.29\.2/.test(changelog[36].title));
assert.ok(/v0\.29\.1/.test(changelog[37].title));
assert.ok(/v0\.29\.0/.test(changelog[38].title));
assert.ok(/v0\.28\.5/.test(changelog[39].title));
assert.ok(/v0\.28\.4/.test(changelog[40].title));
assert.ok(/v0\.28\.3/.test(changelog[41].title));
assert.ok(/v0\.28\.2/.test(changelog[42].title));
assert.ok(/v0\.28\.1/.test(changelog[43].title));
assert.ok(/v0\.28\.0/.test(changelog[44].title));
assert.ok(/v0\.27\.0/.test(changelog[45].title));
assert.ok(/Jarvis → Muse bridge \(v0\.26\.0/.test(changelog[46].title));
assert.ok(/Agent dispatch/.test(changelog[47].title) && /BBC\/CNN\/Fox/.test(changelog[47].title));
assert.ok(/Answer like Jarvis \(v0\.24\.2/.test(changelog[48].title));
assert.ok(/Boot hotfix \(v0\.24\.1/.test(changelog[49].title) && /scoutTask/.test(changelog[49].title));
assert.ok(/Eyes \+ research \+ power/.test(changelog[50].title) && /v0\.24\.0/.test(changelog[50].title));
assert.ok(/v0\.21\.0 Garmin live graphics/.test(changelog[53].title));
assert.ok(/Gargantua reference black hole \(v0\.20\.0/.test(changelog[54].title));
assert.ok(/Event Horizon black hole \(v0\.19\.0/.test(changelog[55].title));
assert.ok(/Actually smart \+ ancient black hole \(v0\.18\.0/.test(changelog[56].title));
assert.ok(/Black hole \+ clean shot \+ real charts \(v0\.17\.0/.test(changelog[57].title));
assert.ok(/Living orb \(v0\.16\.0/.test(changelog[58].title));
assert.ok(/Clean front end \+ right rail \(v0\.15\.0/.test(changelog[59].title));
assert.ok(/Morning identity \+ verdict ritual \(v0\.14\.0/.test(changelog[60].title));
assert.ok(/Clean remake from zero \(v0\.13\.0/.test(changelog[61].title));
assert.ok(/Light mountain-god design \(v0\.12\.0/.test(changelog[62].title));
assert.ok(/Mountain-temple scene \(v0\.11\.0/.test(changelog[63].title));
assert.ok(/Fetch binding hotfix \(v0\.10\.1\)/.test(changelog[64].title));
assert.ok(/Second brain vault upgrade \+ HUD \(v0\.10\.0/.test(changelog[65].title));

