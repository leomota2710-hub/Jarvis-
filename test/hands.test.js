const assert = require('assert');
const os = require('os'); const path = require('path');
const h = require('../hands');
assert.deepStrictEqual(h.parseDu('2048\t/Applications/Big.app\n512\t/Applications/Small.app\n'),
  [{ sizeKB: 2048, path: '/Applications/Big.app' }, { sizeKB: 512, path: '/Applications/Small.app' }]);
assert.deepStrictEqual(h.parseDf('Filesystem 1024-blocks Used Available Capacity\n/dev/disk3 500000000 300000000 200000000 60%\n'),
  { totalKB: 500000000, usedKB: 300000000, freeKB: 200000000 });
assert.strictEqual(h.parseSwVers('ProductName:\t\tmacOS\nProductVersion:\t\t15.2\nBuildVersion:\t\t24C101\n').version, '15.2');
assert.deepStrictEqual(h.parseLoginItems('Spotify, Docker, '), ['Spotify', 'Docker']);
assert.strictEqual(h.isTrashableApp('/Applications/Foo.app'), true);
assert.strictEqual(h.isTrashableApp('/System/Applications/Foo.app'), false);
assert.strictEqual(h.isTrashableApp('/Applications/Utilities/Terminal.app'), false);
assert.strictEqual(h.isTrashableApp('/Applications/Foo.app/Contents/Bar.app'), false);
assert.strictEqual(h.isTrashableApp('/Users/leo/Documents/Foo.app'), false);
assert.strictEqual(h.isTrashableCache(path.join(os.homedir(), 'Library/Caches/com.foo')), true);
assert.strictEqual(h.isTrashableCache(path.join(os.homedir(), 'Documents/important')), false);
assert.strictEqual(h.isTrashableCache(path.join(os.homedir(), 'Library/Caches')), false);
console.log('hands tests passed');

// v0.22 main-process re-validation (renderer parser never trusted)
assert.ok(h.appCandidates('Spotify').includes('/Applications/Spotify.app'));
assert.strictEqual(h.appCandidates('Terminal'), null);
assert.strictEqual(h.appCandidates('Spotify; rm -rf /'), null);
assert.strictEqual(h.resolveContained('/Users/leo/vault', 'Memory/training.md'),
  '/Users/leo/vault/Memory/training.md');
assert.strictEqual(h.resolveContained('/Users/leo/vault', ''), '/Users/leo/vault');
assert.strictEqual(h.resolveContained('/Users/leo/vault', '../.ssh/id_rsa'), null);
assert.strictEqual(h.resolveContained('/Users/leo/vault', 'Memory/../../.ssh'), null);
assert.strictEqual(h.resolveContained('/Users/leo/vault', '/etc/passwd'), null);
assert.strictEqual(h.resolveContained('/Users/leo/vault', '~/secret'), null);
assert.strictEqual(h.isOpenableFile('/v/Memory/training.md'), true);
assert.strictEqual(h.isOpenableFile('/v/run.sh'), false);
assert.strictEqual(h.isOpenableFile('/v/app.app'), false);
assert.strictEqual(h.volumeScript(40), 'set volume output volume 40');
assert.strictEqual(h.volumeScript('40; do shell script "id"'), null);
assert.strictEqual(h.volumeScript(101), null);
assert.strictEqual(h.volumeScript(40.5), null);
assert.strictEqual(h.parseCurrentVolume('output volume:55, input volume:50'), 55);
assert.strictEqual(h.parseCurrentVolume('missing value'), null);
// Senior Dev blocker: .app bundles are directories — never openable
assert.strictEqual(h.isOpenableDirectory('/Users/leo/Applications/Terminal.app', false), false);
assert.strictEqual(h.isOpenableDirectory('/System/Applications/Utilities/Terminal.app', false), false);
assert.strictEqual(h.isOpenableDirectory('/Users/leo/Downloads/Anything.app', true), false);
assert.strictEqual(h.isOpenableDirectory('/v/Foo.workflow', false), false);
assert.strictEqual(h.isOpenableDirectory('/v/my.folder', false), false);
assert.strictEqual(h.isOpenableDirectory('/Users/leo/Downloads', false), true);
assert.strictEqual(h.isOpenableDirectory('/Users/leo/Documents/jarvis-memory', true), true);
assert.strictEqual(h.isOpenableDirectory('/Users/leo/my.vault', true), true);
console.log('hands bundle-refusal tests passed');
