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
