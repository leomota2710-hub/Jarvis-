// v0.26 Jarvis -> Muse bridge: parsing EN/PT, no chat hijack,
// queue-line shape, bridge task filtering, result-notice dedupe,
// honest delivery wording, prompts, app wiring pins.
const assert = require('assert');
const fs = require('fs'), path = require('path');
const B = require('../renderer/bridge.js');
const D = require('../renderer/dispatch.js');
const I = require('../renderer/intents.js');
const P = require('../renderer/personality.js');

// --- direct Muse requests parse, anchored only ---
let b = B.parseBridgeRequest('ask Muse to check my email');
assert.deepStrictEqual([b.agent, b.task, b.bridge, b.lang],
  ['Muse', 'check my email', true, 'en']);
b = B.parseBridgeRequest('pede ao Muse para reservar o voo do meu irmão');
assert.deepStrictEqual([b.task, b.lang], ['reservar o voo do meu irmão', 'pt']);
b = B.parseBridgeRequest('manda para o Muse: envia um email ao Alex');
assert.deepStrictEqual([b.task, b.lang], ['envia um email ao Alex', 'pt']);
b = B.parseBridgeRequest('Muse, book the flight to Example Airport');
assert.strictEqual(b.task, 'book the flight to Example Airport');
b = B.parseBridgeRequest('Jarvis, ask Muse to build the next feature');
assert.strictEqual(b.task, 'build the next feature');
b = B.parseBridgeRequest('send this to Muse: edit and publish the video');
assert.strictEqual(b.bridge, true);

// Ordinary Muse conversation stays chat.
for (const s of ['Muse is great', 'what does Muse think about this?',
  'Muse, what do you think?', 'I talked to Muse yesterday',
  'Muse: the bridge idea is good', 'ask Muse', ''])
  assert.strictEqual(B.parseBridgeRequest(s), null, 'no hijack: ' + s);

// Intents integration: bridge beats the in-app send refusal,
// confirm tier, honest description with latency + approvals.
const intent = I.parseIntent('ask Muse to send an email to Alex');
assert.strictEqual(intent.bridge, true);
assert.strictEqual(I.tierFor(intent), 'confirm');
assert.ok(/every 15 minutes/.test(I.describeIntent(intent)));
assert.ok(/approvals happen in Muse chat/.test(I.describeIntent(intent)));
assert.strictEqual(I.parseIntent('send an email to Alex').type, 'denied',
  'direct in-app send still refused honestly');
assert.ok(/ask Muse to send/.test(I.deniedLine({ reason: 'send', lang: 'en' })));
assert.strictEqual(I.parseIntent('assign to Editor: edit my video').agent,
  'Editor', 'agent dispatch unchanged');

// --- queue line shape: watcher + vaultappend contract ---
const entry = D.taskEntry('Muse', 'check my email', 'handoff',
  '2026-12-22', 'via Jarvis bridge; Muse executes');
assert.strictEqual(entry,
  '- [handoff] Muse: check my email (2026-12-22) — via Jarvis bridge; Muse executes\n');
assert.ok(/^- \[(queued|working|done|handoff|needs-ok)\] [^\n\r]{3,700}\n$/.test(entry),
  'vaultappend tasks shape');
assert.strictEqual(D.AGENTS.length, 14, 'Muse is not a roster agent');

// --- bridge task filtering from Memory/tasks.md ---
const tasks = [
  '# Agent tasks',
  '- [queued] Editor: edit my video (2026-12-22) — heavy: Muse handoff',
  '- [handoff] Editor: edit my video (2026-12-22) — plan saved Memory/work/editor-2026-12-22.md; Muse executes',
  '- [handoff] Muse: check my email (2026-12-22) — via Jarvis bridge; Muse executes',
  '- [working] Muse: check my email (2026-12-22) — Muse on it',
  '- [done] Muse: check my email (2026-12-22) — 3 important, result in Memory/work/claude-2026-12-22-result.md',
  '- [needs-ok] Publisher: post the video (2026-12-22) — draft saved; action awaits User OK',
  '- [done] Scriptwriter: write a hook (2026-12-22) — Memory/work/scriptwriter-2026-12-22.md',
  '- [needs-ok] Muse: book the flight (2026-12-22) — exact total €57.97, approve in Muse chat'
].join('\n');
const bt = B.bridgeTasks(tasks);
assert.deepStrictEqual(bt.map(t => t.status),
  ['handoff', 'handoff', 'working', 'done', 'needs-ok'],
  'queued + in-app done/needs-ok excluded');
assert.strictEqual(bt[3].note,
  '3 important, result in Memory/work/claude-2026-12-22-result.md');
assert.strictEqual(bt[4].task, 'book the flight');
assert.deepStrictEqual(B.bridgeTasks(''), []);
assert.deepStrictEqual(B.bridgeTasks(null), []);

// --- result notice: silent seed, announce once, dedupe ---
let plan = B.planResultNotice(tasks, null);
assert.deepStrictEqual(plan.notice, [], 'first run seeds silently');
assert.ok(plan.seen.length >= 2);
plan = B.planResultNotice(tasks, plan.seen);
assert.deepStrictEqual(plan.notice, [], 'no repeat announcement');
const tasks2 = tasks +
  '\n- [done] Muse: reserve the table (2026-12-22) — booked, confirmation in result file';
plan = B.planResultNotice(tasks2, plan.seen);
assert.strictEqual(plan.notice.length, 1);
assert.strictEqual(plan.notice[0].task, 'reserve the table');
plan = B.planResultNotice(tasks2, plan.seen);
assert.deepStrictEqual(plan.notice, [], 'announced exactly once');

// --- honest delivery wording ---
assert.ok(/^Sent to Muse/.test(B.deliveryLine({ configured: true, ok: true }, 'en')));
assert.ok(/^Enviado para o Muse/.test(B.deliveryLine({ configured: true, ok: true }, 'pt')));
for (const sync of [{ configured: false, ok: false },
                    { configured: true, ok: false, error: 'Push failed' },
                    null]) {
  const line = B.deliveryLine(sync, 'en');
  assert.ok(!/^Sent to Muse/.test(line), 'never fake delivery');
  assert.ok(/Sync memory/.test(line), 'tells User how to send it');
  assert.ok(/not reached/.test(line), 'honest about not arriving');
}
assert.ok(/15 minutes/.test(B.deliveryLine({ configured: true, ok: true }, 'en')));

// --- prompts: bridge real, latency, approvals, no key magic ---
const sys = P.buildSystemPrompt();
const voice = P.buildVoiceInstructions();
for (const prompt of [sys, voice]) {
  assert.ok(/ask Muse to/.test(prompt), 'bridge phrasing taught');
  assert.ok(/every 15 minutes/.test(prompt), 'latency honest');
  assert.ok(/not instant|NOT instant/.test(prompt), 'never instant');
  assert.ok(/API key gives/.test(prompt), 'no key magic');
  assert.ok(/approvals/.test(prompt), 'approval gates named');
}

// --- app wiring pins (auto-sync, guard, Agents section) ---
const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
assert.ok(/vaultSyncChain\.then\(job, job\)/.test(app), 'syncs chained, never concurrent');
assert.ok(/async function autoSendToMuse\(\)/.test(app), 'auto-send exists');
assert.ok((app.match(/autoSendToMuse\(\)/g) || []).length >= 4,
  'bridge + no-brain + heavy/needs-ok + failure paths auto-sync');
assert.ok(/JarvisBridge\.deliveryLine/.test(app), 'delivery worded from sync result');
assert.ok(/MUSE BRIDGE/.test(app) && /No tasks sent to Muse yet/.test(app),
  'Agents bridge section + honest empty state');
assert.ok(/announceBridgeResults\(\)/.test(app), 'result notice after vault load');
const index = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
assert.ok(/<script src="bridge\.js"><\/script>/.test(index), 'bridge.js loaded');
const pkg = require('../package.json');
assert.strictEqual(pkg.version, '0.51.2.1');
assert.ok(/test\/\*\.test\.js/.test(pkg.scripts.test), 'npm test runs every suite');
const changelog = fs.readFileSync(
  path.join(__dirname, '..', 'renderer', 'changelog.js'), 'utf8');
assert.ok(/v0\.26\.0/.test(changelog) && /2026-12-22/.test(changelog));


// --- Senior Dev v0.26 regressions ---
assert.strictEqual(B.parseBridgeRequest('ask Muse: check email').task, 'check email');
assert.strictEqual(B.parseBridgeRequest('tell Muse: check email').task, 'check email');
assert.strictEqual(B.parseBridgeRequest('Muse, email Alex').lang, 'en');
assert.strictEqual(B.parseBridgeRequest('Muse, tell me a joke'), null, 'chat imperative stays chat');
assert.strictEqual(B.parseBridgeRequest('Muse, show me the weather'), null);
assert.ok(B.parseBridgeRequest('ask Muse to ' + 'x'.repeat(500)).task.length <= 380,
  'task capped to what the queue entry holds');
// In-app done line mentioning Muse in the task is not bridge traffic.
assert.deepStrictEqual(
  B.bridgeTasks('- [done] Scout: research Muse pricing (2026-12-22) — Memory/work/scout-2026-12-22.md'),
  []);
// >10 new results: rest stay unseen for next load, never dropped.
const many = Array.from({ length: 12 }, (_, i) =>
  '- [done] Muse: task ' + i + ' (2026-12-22) — done').join('\n');
let mp = B.planResultNotice(many, []);
assert.strictEqual(mp.notice.length, 10);
assert.strictEqual(mp.more, 2);
mp = B.planResultNotice(many, mp.seen);
assert.strictEqual(mp.notice.length, 2, 'remaining announced next load');
// Same task done again another day / again same day announces again.
const repeat = '- [done] Muse: check email (2026-12-22) — ok\n' +
  '- [done] Muse: check email (2026-12-23) — ok\n' +
  '- [done] Muse: check email (2026-12-23) — ok';
let rp = B.planResultNotice(repeat, null);
assert.strictEqual(rp.seen.length, 3, 'date + occurrence in key');
// App pins: QUEUED not SENT, captured vault path, checked appends.
assert.ok(!/'SENT'|'ENVIADO'/.test(app), 'handoff never labelled sent in UI');
assert.ok(/runVaultSync\(settings\.vaultPath\)/.test(app), 'auto-send captures vault');
assert.ok(/queueFail/.test(app), 'failed handoff append reported honestly');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
// tasks.md tail-read: covered by behaviour in vault-read.test.js
const sync = fs.readFileSync(path.join(__dirname, '..', 'sync.js'), 'utf8');
assert.ok(/secret-shaped|looks like a secret/.test(sync), 'sync refuses secret files');


// Editor/Publisher result lines naming Muse are bridge traffic.
assert.strictEqual(B.bridgeTasks(
  '- [done] Editor: edit video (2026-12-22) — plan saved; Muse executes').length, 1);
assert.strictEqual(B.bridgeTasks(
  '- [needs-ok] Publisher: post video (2026-12-22) — draft saved; action (heavy, Muse executes) awaits User OK').length, 1);
assert.strictEqual(B.parseBridgeRequest('Muse, verifica o email').lang, 'pt');
assert.strictEqual(B.parseBridgeRequest('pede ao Muse verificar o email').task, 'verificar o email');
assert.ok(/--porcelain', '-uall'/.test(sync), 'untracked dirs expanded for secret scan');

console.log('bridge.test.js PASS');
