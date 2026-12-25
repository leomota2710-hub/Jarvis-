// v0.25 agent dispatch: parsing, queue entries, prompts, vault writer.
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const D = require('../renderer/dispatch.js');
const I = require('../renderer/intents.js');

assert.strictEqual(D.AGENTS.length, 14);
let d = D.parseDispatch('assign to Editor: edit my video');
assert.deepStrictEqual([d.agent, d.task, d.heavy], ['Editor', 'edit my video', true]);
d = D.parseDispatch('send this video to Editor');
assert.strictEqual(d.agent, 'Editor'); assert.strictEqual(d.heavy, true);
d = D.parseDispatch('Scriptwriter, write a hook about raises');
assert.deepStrictEqual([d.agent, d.heavy], ['Scriptwriter', false]);
d = D.parseDispatch('ask Scout to research Example Mountain routes');
assert.strictEqual(d.agent, 'Scout');
d = D.parseDispatch('manda para o Editor: edita este vídeo');
assert.strictEqual(d.agent, 'Editor'); assert.strictEqual(d.lang, 'pt');
d = D.parseDispatch('assign to Publisher: post the video');
assert.strictEqual(d.needsOk, true); assert.strictEqual(d.heavy, true);
assert.strictEqual(D.parseDispatch('what is Editor doing?'), null, 'chat stays chat');
for (const s of ['Training, I did legs today', 'Email: from Alex about rota',
  'Sound: the mic is broken', 'Design, is hard', 'Chief, good morning'])
  assert.strictEqual(D.parseDispatch(s), null, 'no hijack: ' + s);
assert.strictEqual(D.parseDispatch('assign to Scout: pay the invoice').heavy, true);
assert.strictEqual(D.parseDispatch('Editor: delete my files').heavy, true);
assert.strictEqual(D.parseDispatch('editor is great'), null);
assert.strictEqual(D.parseDispatch('assign to Nobody: do things'), null);
assert.strictEqual(D.parseDispatch(''), null);

// Intents integration + confirm tier
const intent = I.parseIntent('assign to Designer: thumbnail for the raise video');
assert.strictEqual(intent.type, 'agent-task');
assert.strictEqual(I.tierFor(intent), 'auto'); // stays on this Mac: he asked, it runs
for (const leaves of ['heavy', 'needsOk', 'bridge']) assert.strictEqual(I.tierFor({ type: 'agent-task', [leaves]: true }), 'confirm', leaves + ' goes to Muse');
assert.ok(I.describeIntent(intent).includes('Memory/tasks.md'));

// Queue entries round-trip
const entry = D.taskEntry('Editor', 'edit my video', 'handoff', '2026-12-22', 'Muse executes');
assert.ok(/^- \[handoff\] Editor: edit my video \(2026-12-22\)/.test(entry));
assert.deepStrictEqual(D.parseTasks(entry)[0].status, 'handoff');
assert.strictEqual(D.taskEntry('Nobody', 'x'.repeat(10), 'queued', '2026-12-22'), null);

// Agent prompt: produce work, never claim external action
const pr = D.agentPrompt('Scriptwriter', 'hook about raises', 'en');
assert.ok(/Produce the work itself/.test(pr));
assert.ok(/Never claim you published/.test(pr));
assert.ok(/recorded in the vault/.test(pr));

// Vault writer: fixed files only, symlink refusal, shapes
(async () => {
  const { appendVaultNote } = require('../vaultappend.js');
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-vault-'));
  let r = await appendVaultNote({ vaultPath: vault, kind: 'tasks', entry });
  assert.deepStrictEqual([r.ok, r.file], [true, 'Memory/tasks.md']);
  assert.ok(fs.readFileSync(path.join(vault, 'Memory/tasks.md'), 'utf8').includes('[handoff] Editor'));
  r = await appendVaultNote({ vaultPath: vault, kind: 'work', agent: 'editor',
    dateISO: '2026-12-22', entry: '\n## Editor — edit\n\nHook: ...\n' });
  assert.deepStrictEqual([r.ok, r.file], [true, 'Memory/work/editor-2026-12-22.md']);
  r = await appendVaultNote({ vaultPath: vault, kind: 'work', agent: '../evil',
    dateISO: '2026-12-22', entry: 'x' });
  assert.strictEqual(r.ok, false, 'agent slug allowlist');
  r = await appendVaultNote({ vaultPath: vault, kind: 'tasks', entry: 'rm -rf\n' });
  assert.strictEqual(r.ok, false, 'task shape enforced');
  r = await appendVaultNote({ vaultPath: vault, kind: 'etc', entry: '- x\n' });
  assert.strictEqual(r.ok, false, 'kind allowlist');
  console.log('dispatch.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
