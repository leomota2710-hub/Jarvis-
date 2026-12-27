'use strict';
// One version in every file, and changelogs that only grow. The script is proved on invented files, in a folder of its own.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { createHash } = require('node:crypto');
const Version = require('../scripts/version');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('every file shows the version of package.json', () => assert.deepEqual(Version.check(root).wrong, []));

test('the version is in the one current stage of the panel, not in a stage of the past', t => {
  const real = Object.fromEntries(Version.FILES.map(f => [f, read(f)])), panels = real['renderer/panels.js'];
  const with_ = text => () => Version.check(folder(t, { ...real, 'renderer/panels.js': text }));
  assert.deepEqual(with_(panels)().wrong, []);
  const swapped = panels.replace("id: 'foundation', status: 'done'", "id: 'foundation', status: 'current'").replace("id: 'clean-front-end', status: 'current'", "id: 'clean-front-end', status: 'done'");
  assert.match(with_(swapped)().wrong.join(), /^renderer\/panels\.js shows no version/);
  for (const [from, to] of [["status: 'current'", "status: 'done'"], ["status: 'done'", "status: 'current'"]]) assert.throws(with_(panels.replace(from, to)), /^Error: renderer\/panels\.js: expected one current stage/);
});

test('no old entry of the two changelogs changed, moved or vanished', () => {
  const kept = require('./fixtures/changelog-v0.51.2.1.json');
  const app = Version.entriesOf(read('renderer/changelog.js')).map(e => `${e.date} ${e.title}`), file = [...read('CHANGELOG.md').matchAll(/^## .*/gm)].map(m => m[0]);
  assert.deepEqual(app.slice(-kept.app.length), kept.app);
  assert.deepEqual(file.slice(-kept.file.length), kept.file);
  const md = read('CHANGELOG.md');
  assert.equal(createHash('sha256').update(md.slice(md.indexOf(kept.file[0]))).digest('hex'), kept.body, 'the text of an old section changed');
  // What came later: newest first, each version once, and the same ones in both.
  const later = app.slice(0, -kept.app.length).map(Version.versionOf), all = app.map(Version.versionOf).filter(Boolean);
  assert.ok(later.every(Boolean), 'an entry without a version');
  assert.deepEqual(later, [...later].sort((a, b) => Version.compare(b, a)));
  assert.equal(new Set(all).size, all.length, 'a version appears twice');
  assert.deepEqual(file.slice(0, -kept.file.length).map(Version.versionOf), later);
});

// ---- invented files ----
const NOTE = `Regras lidas em: abc\n\n## Texto da versão\n\nData: 2030-02-03\nQuem: Someone, PR 9\nApp: A new thing: it's done, with a \\ in it.\nEstágio: It's a stage.\n\n- **Um:** primeira\n  continua\n- **Dois:** segunda\n\n## Outra parte\n\n- fora\n`;
const INVENTED = {
  'package.json': '{\n  "name": "invented",\n  "scripts": {\n    "version": "echo"\n  },\n  "version": "1.2.3",\n  "dependencies": {\n    "a": "1.2.3"\n  }\n}\n',
  'package-lock.json': '{\n  "name": "invented",\n  "version": "1.2.3",\n  "lockfileVersion": 3,\n  "packages": {\n    "": {\n      "name": "invented",\n      "version": "1.2.3",\n      "dependencies": {\n        "a": "1.2.3"\n      }\n    },\n    "node_modules/a": {\n      "version": "1.2.3",\n      "integrity": "sha512-x"\n    }\n  }\n}\n',
  'renderer/index.html': '<p>v1.2.3</p>\n<span class="buildVersion">v1.2.3</span>\n',
  'renderer/panels.js': "(function (g) {\n  const JARVIS_STAGES = [\n    { status: 'done', detail: 'through v0.16.' },\n    { status: 'current', detail: 'v1.2.3: It\\'s old.' }\n  ];\n  module.exports = { JARVIS_STAGES };\n})(globalThis);\n",
  'renderer/changelog.js': "(function (g) {\n  const CHANGELOG = [\n    { date: '2030-01-02', title: 'v1.2.3 It\\'s old' },\n    { date: '2030-01-01', title: 'Older (v1.2.0): x' }\n  ];\n  module.exports = { CHANGELOG };\n})(globalThis);\n",
  'CHANGELOG.md': '# History\n\n## v1.2.3 — 02/01/2030 (A)\n\n- old text v1.2.3\n\n## v1.2.0 — 01/01/2030\n\n- older\n'
};
function folder(t, change = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'version-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'renderer'));
  for (const [f, text] of Object.entries({ ...INVENTED, ...change })) fs.writeFileSync(path.join(dir, f), text);
  return dir;
}
const all = dir => Object.fromEntries(Version.FILES.map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));

test('invented files: a new version reaches every place and leaves the rest as it was', t => {
  const dir = folder(t); Version.set(dir, '1.2.3.1', NOTE); const now = all(dir);
  assert.deepEqual(Version.check(dir), { version: '1.2.3.1', wrong: [] });
  // Only the project's own version moved: the dependency on the same number did not.
  assert.equal(now['package.json'], INVENTED['package.json'].replace('"version": "1.2.3"', '"version": "1.2.3.1"'));
  const lock = JSON.parse(now['package-lock.json']);
  assert.deepEqual([lock.version, lock.packages[''].version, lock.packages[''].dependencies.a, lock.packages['node_modules/a'].version], ['1.2.3.1', '1.2.3.1', '1.2.3', '1.2.3']);
  assert.equal(now['renderer/index.html'], '<p>v1.2.3</p>\n<span class="buildVersion">v1.2.3.1</span>\n');
  const list = Version.entriesOf(now['renderer/changelog.js']);
  assert.equal(list.length, 3); assert.deepEqual(list[0], { date: '2030-02-03', title: "v1.2.3.1 A new thing: it's done, with a \\ in it." });
  assert.deepEqual(list.slice(1), Version.entriesOf(INVENTED['renderer/changelog.js']));
  assert.equal(now['CHANGELOG.md'], '# History\n\n## v1.2.3.1 — 03/02/2030 (Someone, PR 9)\n\n- **Um:** primeira\n  continua\n- **Dois:** segunda\n\n' + INVENTED['CHANGELOG.md'].slice('# History\n\n'.length));
});

test('invented files: running twice changes nothing more, and a new text replaces only its own entry', t => {
  const dir = folder(t); Version.set(dir, '1.3.0', NOTE); const once = all(dir);
  assert.deepEqual(Version.set(dir, '1.3.0', NOTE), []); assert.deepEqual(all(dir), once);
  Version.set(dir, '1.3.0', NOTE.replace('primeira', 'corrigida').replace('A new thing', 'Another')); const later = all(dir);
  assert.equal(later['CHANGELOG.md'], once['CHANGELOG.md'].replace('primeira', 'corrigida'));
  assert.equal(later['renderer/changelog.js'], once['renderer/changelog.js'].replace('A new thing', 'Another'));
});

test('invented files: anything out of shape stops it all, with the name of the file and nothing written', t => {
  const bad = {
    'package.json': ['{ "version": "1.2.3" ', '{"name":"x","version":"1.2.3"}'],
    'package-lock.json': ['{', INVENTED['package-lock.json'].replace('      "name": "invented",\n', '')],
    'renderer/index.html': ['<p>v1.2.3</p>', INVENTED['renderer/index.html'].repeat(2)],
    'renderer/panels.js': ['nothing', INVENTED['renderer/panels.js'].replace("status: 'current'", "status: 'next'")],
    'renderer/changelog.js': ['const CHANGELOG = [', INVENTED['renderer/changelog.js'].replace('const CHANGELOG = [', 'const CHANGELOG  =  [')],
    'CHANGELOG.md': ['# History\n', INVENTED['CHANGELOG.md'].replace('## v1.2.3 ', '## v1.2.2 ')]
  };
  for (const [file, texts] of Object.entries(bad)) for (const text of texts) {
    const dir = folder(t, { [file]: text }), before = all(dir);
    assert.throws(() => Version.set(dir, '1.2.4', NOTE), e => e.message.startsWith(file), `${file}: ${text.slice(0, 30)}`);
    assert.deepEqual(all(dir), before); assert.deepEqual(fs.readdirSync(dir).filter(f => f.endsWith('.new')), []);
  }
  const dir = folder(t), before = all(dir);
  for (const v of ['1.2.2', '1.2.0', '1.2', 'v1.2.4', '1.2.4-beta']) assert.throws(() => Version.set(dir, v, NOTE), /^Error: version:/, v);
  for (const gone of ['Data: 2030-02-03', 'Quem: Someone, PR 9', '## Texto da versão', 'Estágio: ']) assert.throws(() => Version.set(dir, '1.2.4', NOTE.replace(gone, '')), /^Error: note:/, gone);
  assert.throws(() => Version.set(dir, '1.2.4', NOTE.replace('2030-02-03', '2030-02-31')), /real day/);
  assert.deepEqual(all(dir), before);
});

test('invented files: a version already on main is not written again', t => {
  const dir = folder(t), before = all(dir);
  assert.throws(() => Version.set(dir, '1.2.3', NOTE, '1.2.3'), /already on main/); assert.deepEqual(all(dir), before);
  assert.ok(Version.set(dir, '1.2.4', NOTE, '1.2.3').length);
});

test('invented files: one place left behind is named', t => {
  const places = { 'package-lock.json': ['"version": "1.2.3",\n  "lock', '"version": "1.2.2",\n  "lock'], 'renderer/index.html': ['buildVersion">v1.2.3', 'buildVersion">v1.2.2'], 'renderer/panels.js': ['v1.2.3', 'v1.2.2'], 'renderer/changelog.js': ['v1.2.3', 'v1.2.2'], 'CHANGELOG.md': ['## v1.2.3', '## v1.2.2'] };
  for (const [file, [from, to]] of Object.entries(places)) {
    const { wrong } = Version.check(folder(t, { [file]: INVENTED[file].replace(from, to) }));
    assert.equal(wrong.length, 1); assert.ok(wrong[0].startsWith(file), wrong[0]);
  }
  // package.json is the source: when it moves alone, every other place is behind.
  assert.equal(Version.check(folder(t, { 'package.json': INVENTED['package.json'].replace('"version": "1.2.3"', '"version": "1.2.4"') })).wrong.length, 6);
});
