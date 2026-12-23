// Senior Dev review tests for the memory bridge (sync.js).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { syncVault, remoteProblem, sameDirectory, inspectVault } = require('../sync');

(async () => {
  const good = 'https://github.com/example-owner/jarvis-memory.git';
  assert.ok(remoteProblem(good), 'no local authorization fails closed');
  // Remote guardrails: private jarvis-memory only, no embedded tokens.
  assert.strictEqual(remoteProblem(good,undefined,good), null);
  assert.strictEqual(remoteProblem('git@github.com:example-owner/jarvis-memory.git',undefined,good), null);
  assert.match(remoteProblem('https://github.com/example-owner/Jarvis-.git'), /public/);
  assert.match(remoteProblem('https://user:TOKEN@github.com/x/jarvis-memory.git'), /credentials/);
  assert.match(remoteProblem('https://github.com/x/some-other-repo.git'), /jarvis-memory/);
  assert.match(remoteProblem(''), /no git remote/);
  assert.ok(remoteProblem('https://github.com/other/jarvis-memory.git'));
  assert.ok(remoteProblem('https://evil.example/example-owner/jarvis-memory.git'));
  assert.ok(remoteProblem('https://github.com/example-owner/jarvis-memory.git\nhttps://evil.example/jarvis-memory.git'));
  assert.strictEqual((await syncVault('relative/path')).ok, false);
  assert.strictEqual((await syncVault('')).ok, false);

  // Integration: bare "private" remote + two clones (Mac app side, Muse side).
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'jarvis-sync-'));
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const bare = path.join(tmp, 'jarvis-memory.git');
  git(tmp, 'init', '--bare', '-b', 'main', bare);
  const mac = path.join(tmp, 'mac'); const Muse = path.join(tmp, 'Muse');
  git(tmp, 'clone', bare, mac); git(tmp, 'clone', bare, Muse);
  for (const d of [mac, Muse]) { git(d, 'config', 'user.name', 'T'); git(d, 'config', 'user.email', 't@localhost'); }
  fs.mkdirSync(path.join(mac, 'Memory', 'journal'), { recursive: true });
  fs.writeFileSync(path.join(mac, 'Memory', 'journal', '2026-12-21.md'), '# 2026-12-21\nMac note\n');
  // Reproduce macOS /var -> /private/var using an actual filesystem alias.
  // Git returns the physical root even when the caller uses an alias.
  const alias = path.join(tmp, 'mac-alias');
  fs.symlinkSync(mac, alias, 'dir');
  assert.strictEqual(await sameDirectory(mac, alias), true);
  assert.strictEqual(await sameDirectory(mac, path.join(alias, 'Memory')), false);
  assert.strictEqual(await sameDirectory(mac, path.join(tmp, 'does-not-exist')), false);
  const inspectRunner = (push=good,fetch=good) => async args => ({ok:true,out:args.includes('--is-inside-work-tree')?'true':args.includes('--show-toplevel')?mac:args.includes('--push')?push:fetch});
  assert.strictEqual((await inspectVault(alias,inspectRunner(),good)).verifiedRemote,true);
  const nested = await inspectVault(path.join(alias,'Memory'),inspectRunner(),good);
  assert.strictEqual(nested.verificationIssue,'subfolder');
  assert.strictEqual(nested.suggestedRoot,mac);
  const wrong = await inspectVault(path.join(alias,'Memory'),inspectRunner('https://github.com/other/jarvis-memory.git'),good);
  assert.strictEqual(wrong.verificationIssue,'remote-mismatch');
  assert.strictEqual(wrong.suggestedRoot,null);
  const creds = await inspectVault(alias,inspectRunner('https://user:TOKEN@github.com/example-owner/jarvis-memory.git'),good);
  assert.strictEqual(creds.verificationIssue,'credentials');
  assert.ok(!JSON.stringify(creds).includes('TOKEN'));
  assert.strictEqual((await inspectVault(path.join(tmp,'missing'))).verificationIssue,'missing');
  const rejectSubfolder = await syncVault(path.join(alias, 'Memory'), undefined, bare);
  assert.strictEqual(rejectSubfolder.ok, false);
  assert.match(rejectSubfolder.error, /not a subfolder/);
  let r = await syncVault(alias, undefined, bare);
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  git(Muse, 'pull', '--rebase', 'origin', 'main');
  assert.match(fs.readFileSync(path.join(Muse, 'Memory', 'journal', '2026-12-21.md'), 'utf8'), /Mac note/);
  // Muse side writes, Mac sync pulls it.
  fs.appendFileSync(path.join(Muse, 'Memory', 'journal', '2026-12-21.md'), 'Muse note\n');
  git(Muse, 'add', '-A'); git(Muse, 'commit', '-m', 'Muse'); git(Muse, 'push', 'origin', 'main');
  r = await syncVault(mac, undefined, bare);
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.match(fs.readFileSync(path.join(mac, 'Memory', 'journal', '2026-12-21.md'), 'utf8'), /Muse note/);
  // Idempotent second sync.
  r = await syncVault(mac, undefined, bare); assert.strictEqual(r.ok, true, JSON.stringify(r));
  // Non-repo folder refused, nothing touched.
  const plain = path.join(tmp, 'plain'); fs.mkdirSync(plain);
  assert.strictEqual((await syncVault(plain)).ok, false);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('sync.test.js PASS');
})().catch((e) => { console.error(e); process.exit(1); });
