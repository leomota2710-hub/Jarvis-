'use strict';
// When does a change call the Intel Mac? Every area Leonardo named, an unknown file, documents and the version alone.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { classify } = require('../scripts/ci-areas');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const calls = (...files) => { const r = classify(files.map(f => typeof f === 'string' ? { file: f } : f)); return [r.engine && 'engine', r.video && 'video'].filter(Boolean).join('+'); };
const edit = (file, from, to) => { const before = read(file), after = before.replace(from, to); assert.notEqual(after, before, file); return { file, before, after }; };

test('documents alone call nothing', () => assert.equal(calls('HANDOFF.md', 'notas/a.md', '.claude/skills/entregar-versao/SKILL.md', 'video/README.md', 'wakeword/README.md'), ''));

test('each risk area calls its tests, and one is enough among documents', () => {
  const areas = {
    engine: ['cortex/gate.js', 'executive/ledger.js', 'notes/index.js', 'sentinel/engine.js', 'credentials.js', 'memory-backup.js', 'memory-sealed.js', 'mnemonic-store.js', 'company-store.js', 'vault-read.js', 'vaultappend.js', 'sync.js',
      'wakeword/host.js', 'wakeword/speech-embedding.bin', 'system-voice.js', 'renderer/realtime.js', 'renderer/voice.js', 'renderer/voice-tools.js', 'renderer/bargein.js', 'renderer/readaloud.js', 'renderer/calling.js', 'renderer/wakeword.js'],
    video: ['video/plan.js', 'video/fonts/x.ttf'],
    'engine+video': ['main.js', 'preload.js', 'hands.js', 'single-instance.js', 'build/entitlements.mac.plist', 'test/voice.test.js', 'test/e2e/engine.js', 'test/fixtures/new.json', 'scripts/start.js', 'scripts/ci-areas.js', '.github/workflows/test.yml',
      'renderer/app.js', 'renderer/garmin.js', 'renderer/styles.css', 'mail-reader.js', 'something-new.js', 'cortex.js', 'README', 'x.md.js', '.gitignore']
  };
  for (const [want, files] of Object.entries(areas)) for (const f of files) { assert.equal(calls(f), want, f); assert.equal(calls('HANDOFF.md', f), want, f); }
  assert.equal(calls('sync.js', 'video/plan.js'), 'engine+video');
  assert.equal(classify([{ file: 'renderer/realtime.js' }]).real, true); assert.equal(classify([{ file: 'HANDOFF.md' }]).real, false);
});

test('the version number alone calls nothing', () => {
  const v = require('../package.json').version, n = '9.9.9', escaped = v.replace(/\./g, '\\.');
  const all = [edit('package.json', `"version": "${v}"`, `"version": "${n}"`), edit('package-lock.json', new RegExp(`"version": "${escaped}"`, 'g'), `"version": "${n}"`),
    edit('renderer/index.html', `buildVersion">v${v}`, `buildVersion">v${n}`), edit('renderer/panels.js', new RegExp(`detail: 'v${escaped}: [^']*'`), `detail: 'v${n}: It\\'s new.'`),
    edit('renderer/changelog.js', 'const CHANGELOG = [\n', `const CHANGELOG = [\n    { date: '2030-01-01', title: 'v${n} It\\'s new' },\n`)];
  assert.equal(calls(...all, 'CHANGELOG.md'), '');
  assert.equal(calls(edit('renderer/changelog.js', /(const CHANGELOG = \[\n    \{ date: '[\d-]+', title: 'v[\d.]+ )[^\n]*\n/, "$1Another text' },\n")), '');
});

test('anything else in those same files calls both', () => {
  for (const f of [
    edit('package.json', /"electron": "[^"]*"/, '"electron": "99.0.0"'), edit('package.json', '"start": "', '"start": "echo && '), edit('package-lock.json', /"integrity": "[^"]*"/, '"integrity": "sha512-x"'),
    edit('package-lock.json', /"electron": "[^"]*"/, '"electron": "99.0.0"'), edit('renderer/index.html', '<header>', '<header><script src="x.js"></script>'), edit('renderer/panels.js', "'use strict';", "'use strict'; fetch('x');"),
    edit('renderer/changelog.js', "'use strict';", "'use strict'; fetch('x');"),
    // An old entry gone, changed, out of order or put in the middle; an older one on top; another version in place of the first.
    edit('renderer/changelog.js', /    \{[^\n]*Vault briefing template[^\n]*\n/, ''), edit('renderer/changelog.js', 'v0.50.0 Your', 'v0.50.0 Our'), edit('renderer/changelog.js', /(    \{[^\n]*v0\.50\.1[^\n]*\n)(    \{[^\n]*\n)/, '$2$1'),
    edit('renderer/changelog.js', /(    \{[^\n]*v0\.50\.1[^\n]*\n)/, "$1    { date: '2030-01-01', title: 'v9.9.9 x' },\n"), edit('renderer/changelog.js', 'const CHANGELOG = [\n', "const CHANGELOG = [\n    { date: '2030-01-01', title: 'v0.0.1 x' },\n"),
    edit('renderer/changelog.js', /const CHANGELOG = \[\n[^\n]*\n/, "const CHANGELOG = [\n    { date: '2030-01-01', title: 'v9.9.9 x' },\n"),
    edit('renderer/panels.js', "status: 'current'", "status: 'done'"), { file: 'package-lock.json', before: null, after: read('package-lock.json') }, { file: 'package.json', before: '{', after: '{' }, 'package.json'
  ]) assert.equal(calls(f), 'engine+video', f.file || f);
});

test('both Mac workflows ask this script, and can be repeated by hand', () => {
  for (const [f, area] of [['engine-mac.yml', 'engine'], ['video-mac.yml', 'video']]) {
    const text = read('.github/workflows/' + f);
    assert.ok(text.includes('node scripts/ci-areas.js HEAD^1 HEAD') && text.includes('workflow_dispatch:') && !/\n    paths:/.test(text), f);
    assert.ok(text.includes(`needs.areas.outputs.${area} == 'true'`), f);
  }
});
