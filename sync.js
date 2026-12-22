// Shared-memory bridge: sync the Obsidian vault (Leo's private memory)
// with its PRIVATE GitHub repo, using the system git and Leo's own git
// credentials. No tokens are stored in the app, ever. The public app repo
// is refused as a sync target so personal notes can never land there.
const { execFile } = require('child_process');
const path = require('path');
const { realpath, stat } = require('fs/promises');

// macOS exposes /var via /private/var; Git may report the physical
// path while the folder picker supplies its alias. Resolve both,
// failing closed if either path no longer exists.
async function sameDirectory(a, b) {
  if (!a || !b || !path.isAbsolute(a) || !path.isAbsolute(b)) return false;
  try {
    const [x,y] = await Promise.all([stat(a,{bigint:true}),stat(b,{bigint:true})]);
    return x.isDirectory() && y.isDirectory() && ((x.ino !== 0n && x.dev === y.dev && x.ino === y.ino) || (await realpath(a)) === (await realpath(b)));
  }
  catch { return false; }
}

const PUBLIC_APP_REPO = /(^|[/:])jarvis-(\.git)?$/i;

function remoteProblem(url, testLocalRemote) {
  if (!url || typeof url !== 'string') return 'Vault has no git remote "origin". Clone your private jarvis-memory repo and choose that folder.';
  const u = url.trim();
  // Embedded credentials in an https URL would mean a token stored on disk.
  if (/^https?:\/\/[^/@\s]+@/i.test(u)) return 'Remote URL contains embedded credentials. Remove them; Jarvis uses your normal git login, never a stored token.';
  if (PUBLIC_APP_REPO.test(u)) return 'Refused: that remote is the public Jarvis app repo. Memory syncs only to your PRIVATE jarvis-memory repo.';
  if (testLocalRemote && u === testLocalRemote) return null;
  if (!/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)leomota2710-hub\/jarvis-memory(?:\.git)?\/?$/i.test(u))
    return 'Refused: memory sync only targets the authorized GitHub jarvis-memory repository. Keep it private.';
  return null;
}

function makeRunner(vaultPath, timeout = 120000) {
  return (args) => new Promise((resolve) => {
    execFile('git', ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', ...args], {
      cwd: vaultPath, timeout, maxBuffer: 4e6,
      env: Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0' })
    }, (err, stdout, stderr) => resolve({
      ok: !err, code: err && typeof err.code === 'number' ? err.code : 0,
      out: String(stdout || '').trim(), err: String(stderr || '').trim()
    }));
  });
}

// Read-only diagnosis; never reveal remote URLs or change Git configuration.
async function inspectVault(vaultPath, run) {
  const result = {ok:true,exists:false,isGit:false,remoteRepo:null,remoteHasCredentials:false,verifiedRemote:false,verificationIssue:'missing',suggestedRoot:null};
  if (typeof vaultPath !== 'string' || !path.isAbsolute(vaultPath) || vaultPath.length > 1000) return result;
  try { result.exists = (await stat(vaultPath)).isDirectory(); } catch {}
  if (!result.exists) return result;
  run = run || makeRunner(vaultPath,15000);
  const inside = await run(['rev-parse','--is-inside-work-tree']);
  if (!inside.ok || inside.out !== 'true') {
    result.verificationIssue = (await run(['--version'])).ok ? 'not-git' : 'git-unavailable';
    return result;
  }
  result.isGit = true;
  const root = await run(['rev-parse','--show-toplevel']);
  if (!root.ok || !path.isAbsolute(root.out)) { result.verificationIssue='root-unavailable'; return result; }
  const fetch = await run(['remote','get-url','--all','origin']);
  const push = await run(['remote','get-url','--push','--all','origin']);
  const urls = [fetch,push].map(r=>r.ok?r.out:'');
  result.remoteHasCredentials = urls.some(u=>/https?:\/\/[^/@\s]+@/i.test(u));
  if (result.remoteHasCredentials) { result.verificationIssue='credentials'; return result; }
  if (urls.some(u=>!u)) { result.verificationIssue='remote-missing'; return result; }
  if (urls.some(u=>remoteProblem(u))) { result.verificationIssue='remote-mismatch'; return result; }
  result.remoteRepo='jarvis-memory';
  if (!(await sameDirectory(root.out,vaultPath))) {
    result.verificationIssue='subfolder';
    try { if ((await stat(root.out)).isDirectory()) result.suggestedRoot=root.out; } catch {}
    return result;
  }
  result.verifiedRemote=true; result.verificationIssue=null;
  return result;
}

// run: async (argsArray) => {ok, out, err}. Injectable for tests.
async function syncVault(vaultPath, run, testLocalRemote) {
  if (!vaultPath || typeof vaultPath !== 'string' || vaultPath.length > 1000 || !path.isAbsolute(vaultPath))
    return { ok: false, error: 'Choose your vault folder in Settings first.' };
  run = run || makeRunner(vaultPath);
  const steps = [];
  const fail = (error) => ({ ok: false, error, steps });

  const inside = await run(['rev-parse', '--is-inside-work-tree']);
  if (!inside.ok || inside.out !== 'true')
    return fail('That folder is not a git repo yet. Clone your private jarvis-memory repo, then choose that folder as the vault.');

  const root = await run(['rev-parse', '--show-toplevel']);
  if (!root.ok || !(await sameDirectory(root.out, vaultPath)))
    return fail('Select the root of your private memory repository, not a subfolder.');
  const remote = await run(['remote', 'get-url', '--all', 'origin']);
  const pushRemote = await run(['remote', 'get-url', '--push', '--all', 'origin']);
  for (const result of [remote, pushRemote]) {
    const problem = remoteProblem(result.ok ? result.out : '', testLocalRemote);
    if (problem) return fail(problem);
  }

  let branch = await run(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (!branch.ok || !branch.out || branch.out === 'HEAD')
    branch = await run(['symbolic-ref', '--short', 'HEAD']); // unborn branch, empty repo
  if (!branch.ok || !branch.out || branch.out === 'HEAD')
    return fail('Vault is not on a branch. Open it once in Obsidian/git and try again.');

  // Local identity only if Leo has none configured (commit needs one).
  if (!(await run(['config', 'user.email'])).out) {
    await run(['config', 'user.name', 'Jarvis']);
    await run(['config', 'user.email', 'jarvis@localhost']);
  }

  // 1. Commit local journal/notes first, so a pull can never overwrite them.
  const status = await run(['status', '--porcelain', '-uall']);
  if (!status.ok) return fail('git status failed: ' + (status.err || 'unknown error'));
  if (status.out) {
    // Auto-sync (bridge) commits the whole vault: refuse to stage
    // secret-shaped files even if the clone lacks a .gitignore.
    const secretFile = status.out.split('\n')
      .filter(l => !/^.?D/.test(l.slice(0, 2))) // deletions stage nothing
      .map(l => l.slice(3).trim().replace(/^"|"$/g, ''))
      .map(f => f.includes(' -> ') ? f.split(' -> ').pop().replace(/^"|"$/g, '') : f)
      .find(f => /(^|\/)(\.env[^/]*|[^/]*\.(key|pem|p12|pfx)|id_(rsa|ed25519|ecdsa|dsa)[^/]*|credentials[^/]*|[^/]*(secret|token)[^/]*)$/i.test(f));
    if (secretFile)
      return fail('Refused to sync: "' + secretFile + '" looks like a secret file. ' +
        'Remove it from the vault (or gitignore it) — Jarvis never pushes secrets, even to your private repo.');
    const add = await run(['add', '-A']);
    if (!add.ok) return fail('Could not stage vault changes: ' + (add.err || 'unknown error'));
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const commit = await run(['commit', '-m', 'Jarvis memory sync ' + stamp]);
    if (!commit.ok) return fail('Could not commit vault changes: ' + (commit.err || commit.out || 'unknown error'));
    steps.push('committed local notes');
  } else steps.push('no local changes');

  // 2. Pull Muse's / other devices' updates (rebase keeps history linear).
  const remoteBranch = await run(['ls-remote', '--heads', 'origin', branch.out]);
  if (!remoteBranch.ok) return fail('Cannot verify the remote branch; no push attempted.');
  const pull = remoteBranch.out
    ? await run(['pull', '--rebase', 'origin', branch.out])
    : { ok: true, out: 'already up to date (first sync)' };
  if (!pull.ok) {
    await run(['rebase', '--abort']); // leave vault exactly as it was
    return fail('Pull hit a conflict or network problem, so nothing was pushed and your notes are safe in the local commit. ' +
      'Resolve in Obsidian/git, or ask Jarvis in chat. Detail: ' + (pull.err || pull.out || 'unknown').split('\n')[0]);
  }
  steps.push(/already up to date/i.test(pull.out) ? 'already up to date' : 'pulled updates');

  // 3. Push.
  const push = await run(['push', 'origin', branch.out]);
  if (!push.ok)
    return fail('Push failed (your commit is safe locally; sync again when online / signed in to git). Detail: ' +
      (push.err || push.out || 'unknown').split('\n').slice(-1)[0]);
  steps.push('pushed');
  return { ok: true, steps, branch: branch.out };
}

module.exports = { syncVault, remoteProblem, sameDirectory, inspectVault };
