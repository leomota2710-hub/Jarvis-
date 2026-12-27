'use strict';
// His decisions inside the real app, with invented ones and a home folder of its own.
// Keys are sent as real input, because the main process asks for them.
//   electron test/e2e/decisions.js <new empty folder>
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { execFileSync } = require('node:child_process');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('decisions.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: decisions.js <new empty folder>'); process.exit(2); }
const vault = path.join(base, 'personal'), cortex = path.join(base, 'technical'), strange = path.join(base, 'strange'), put = (root, rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
put(vault, 'Memory/profile.md', '# Profile\nInvented person, PROFILEMARK.'); put(strange, 'secret.md', 'STRANGEMARK'); fs.mkdirSync(path.join(base, 'data')); fs.mkdirSync(cortex);
put(base, 'file.md', '# Inventadas 2025\n\n## Treino\n| ID | Data | Decisão | Motivo |\n|---|---|---|---|\n| X01 | 03/02 | Correr no parque das garças | |\n| X02 | 04/02 | Nadar no lago de papel | Calma |\n\n## Finanças\n| ID | Data | Decisão | Motivo |\n|---|---|---|---|\n| X03 | 05/02 | Guardar moedas de brinquedo na poupança | |\n');
const git = (...a) => execFileSync('git', a, { cwd: cortex, stdio: 'pipe' });
git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', 'https://github.com/example-owner/jarvis-cortex.git');
put(base, '.config/jarvis/profile.json', JSON.stringify({ cortexRemote: 'https://github.com/example-owner/jarvis-cortex.git', cortexPath: cortex }));
os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
process.env.GIT_TERMINAL_PROMPT = '0'; process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
const asked = [], questions = []; let press1 = 1; // what he presses in the question of the Mac
dialog.showMessageBox = async (...a) => { const o = a.at(-1); if (/“|•/.test(o.detail)) { questions.push(o); return { response: press1 }; } asked.push(o.detail || o.message); return { response: String(o.detail).startsWith(vault) ? 0 : 1 }; };
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path.join(base, 'file.md')] });
setTimeout(() => { console.error('TIMEOUT'); app.exit(1); }, 90000);
const problems = [];
app.on('web-contents-created', (_e, wc) => wc.on('console-message', d => { if (d.level === 'error' && !/ERR_|Failed to load|net::/.test(d.message)) problems.push(d.message); }));
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 100));
  const win = BrowserWindow.getAllWindows()[0], page = js => win.webContents.executeJavaScript(js, true), wait = ms => new Promise(r => setTimeout(r, ms));
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await wait(1500);
  await page(`settings.vaultPath=${JSON.stringify(vault)};settings.useVault=true;settings.writeMemory=true;tellWriting();settings.speak=false;0`);
  const does = (action, p, v = vault) => page(`jarvisAPI.decisions(${JSON.stringify(action)},${JSON.stringify({ ...p, vaultPath: v })})`);
  const last = () => page(`[...document.querySelectorAll('#messages > *')].at(-1).textContent`), dir = path.join(vault, 'Memory', 'decisions'), saved = () => fs.existsSync(dir) ? fs.readdirSync(dir).length : 0;
  // Code in the window alone, with nobody at the Mac.
  assert.equal((await does('say', { text: 'Decisão: usar a barraca azul' })).error, 'person'); assert.equal((await does('say', { text: 'Decisão: usar a barraca azul', voice: true })).error, 'person'); assert.equal(saved(), 0); console.log('ok: no decision without a key, a click or the microphone');
  const type = async text => { win.focus(); win.webContents.focus(); await page(`document.querySelector('#sendBtn').closest('form').querySelector('textarea,input').value='';document.querySelector('#sendBtn').closest('form').querySelector('textarea,input').focus()`); win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'a' }); await win.webContents.insertText(text); const n = await page(`document.querySelectorAll('#messages > *').length`); await page(`document.querySelector('#sendBtn').click()`); for (let i = 0; i < 60; i++) { await wait(100); if (await page(`document.querySelectorAll('#messages > *').length`) >= n + 2) break; } await wait(150); };
  await type('Decisão: usar a barraca azul no acampamento'); assert.equal(saved(), 1, await last()); assert.match(await last(), /recorded in the personal vault[\s\S]*Reason: not given/); console.log('ok: typed, it is recorded, answered in English, and says the reason is missing');
  await type('Decisão: nunca usar a barraca azul no acampamento'); assert.match(await last(), /Which holds/); await type('a nova'); assert.match(await last(), /new decision holds/);
  let r = await does('list', {}); assert.deepEqual([r.counts.current, r.counts.replaced, r.counts.proposed], [1, 1, 0]); console.log('ok: a contradiction is asked and settled by his answer');
  await type('o que eu decidi sobre a barraca?'); assert.match(await last(), /nunca usar a barraca/);
  await type('Decisão técnica: o motor inventado usa rodas de papel'); assert.equal(fs.readdirSync(path.join(cortex, 'decisions')).length, 1); assert.match(await last(), /technical vault/); console.log('ok: the technical one goes to the technical vault only');
  const sent = await page(`(async()=>{const real=JarvisBrain.callBrainRouted;let got;JarvisBrain.callBrainRouted=async o=>{got=o.vaultNotes;return {text:'ok',demo:true,brain:{label:'test',model:'',reason:'test'}}};try{await ask('Which barraca do I take to the acampamento?');}finally{JarvisBrain.callBrainRouted=real;}return got.filter(n=>n.kind==='decision').map(n=>n.text);})()`);
  assert.equal(sent.length, 1); assert.match(sent[0], /nunca usar/); console.log('ok: only the current one, and only the relevant one, reaches the brain');
  // The panel.
  await page(`renderMemoryPanel('en')`); await wait(800);
  const card = `document.querySelector('.cortexDesk')`, tap = () => win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Shift' }), press = async t => { tap(); await wait(80); return page(`[...${card}.querySelectorAll('button')].find(b=>b.textContent.startsWith(${JSON.stringify(t)})).click()`); };
  await press('Import'); await wait(900); assert.match(await page(`${card}.querySelector('.cxStatus').textContent`), /3 proposals · 0/); r = await does('list', {}); assert.equal(r.counts.proposed, 3, 'nothing counts before his yes');
  await press('Approve 2 eligible'); await wait(900); r = await does('list', {}); assert.deepEqual([r.counts.current, r.counts.proposed], [4, 1]); assert.equal(r.rows.find(x => x.state === 'proposed').area, 'money'); console.log('ok: imported as proposals; money is not approved in bulk');
  assert.equal(questions.length, 1); assert.match(questions[0].detail, /lago de papel[\s\S]*parque das garças/); assert.doesNotMatch(questions[0].detail, /moedas/); console.log('ok: the question of the Mac lists what is approved together');
  const money = r.rows.find(x => x.state === 'proposed').id, answer = async o => { tap(); await wait(80); return does('settle', { id: money, choice: 'both', against: [], ...o }); };
  press1 = 0; assert.equal((await answer()).error, 'declined'); assert.match(questions.at(-1).detail, /Guardar moedas de brinquedo na poupança[\s\S]*money/);
  press1 = 1; assert.equal((await does('settle', { id: money, choice: 'both', against: [] })).error, 'person', 'one key, one change'); console.log('ok: money asks in a window of the Mac; no is no; an old key is not another yes');
  // Memory writing off: every way in is shut in the main process, whatever the window does.
  await page('jarvisAPI.memoryWriting(false)'); const kept = saved(); tap(); await wait(80); assert.equal((await does('say', { text: 'Decisão: usar a lanterna verde' })).error, 'off'); assert.equal((await answer()).error, 'off'); tap(); await wait(80); assert.equal((await does('import', {})).error, 'off');
  for (const f of ['appendJournal', 'appendInbox', 'appendConversation', 'appendBriefingTask', 'appendVaultNote']) assert.equal((await page(`jarvisAPI.${f}(${JSON.stringify({ vaultPath: vault, dateISO: '2026-12-26', kind: 'tasks', agent: 'Scout', entry: '\n- x\n' })})`)).ok, false, f);
  assert.equal((await page(`jarvisAPI.cortex.handoff('texto inventado para as engenharias')`)).error, 'off'); assert.equal((await page(`jarvisAPI.mnemonic('add',{text:'Texto inventado qualquer',kind:'personal'})`)).error, 'off'); assert.equal(saved(), kept); await page('jarvisAPI.memoryWriting(true)'); console.log('ok: with memory writing off nothing is written by any path');
  // A path that is wrong is refused, and it never falls back to the last one.
  for (const bad of ['/does/not/exist', 'relative', strange]) assert.equal((await does('list', {}, bad)).error, 'vault', bad); assert.equal((await does('list', {}, '')).connected.personal, false); console.log('ok: each operation needs its own valid vault');
  await page(`renderMemoryPanel('en')`); await wait(600);
  if (process.env.SHOT) { win.setSize(1280, 900); await page(`${card}.scrollIntoView()`); await page(`${card}.querySelector('[data-view=review]').click()`); await wait(500); fs.writeFileSync(process.env.SHOT, (await win.webContents.capturePage()).toPNG()); }
  // The doors.
  assert.equal((await page(`jarvisAPI.notes.map({vaultPath:${JSON.stringify(strange)}})`)).ok, false); assert.equal((await page(`jarvisAPI.notes.map({vaultPath:${JSON.stringify(strange)}})`)).ok, false); assert.equal(asked.filter(a => a.startsWith(strange)).length, 1, 'asked once'); console.log('ok: a folder he did not allow is not read, and is asked about once');
  assert.equal((await page(`jarvisAPI.notes.map({vaultPath:${JSON.stringify(vault)}})`)).rows.some(n => n.folder.includes('decisions')), false);
  assert.equal((await page(`jarvisAPI.cortex.context({reader:'mission',mission:'invented',vaultPath:${JSON.stringify(vault)}})`)).ok, false); console.log('ok: a mission that does not exist receives nothing');
  await page(`jarvisAPI.quiet('recording',true)`); assert.equal((await does('list', {})).error, 'recording'); await page(`jarvisAPI.quiet('recording',false)`); console.log('ok: hidden while he records');
  assert.equal(fs.readFileSync(path.join(vault, 'Memory/profile.md'), 'utf8'), '# Profile\nInvented person, PROFILEMARK.');
  assert.deepEqual(problems, []); console.log('DECISIONS OK'); app.exit(0);
}).catch(e => { console.error('DECISIONS FAILED', e && e.stack || e, problems); app.exit(1); });
