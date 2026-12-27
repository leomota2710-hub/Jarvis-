'use strict';
// The weekly review, the versions and the bin inside the real app, with invented memories in
// a home folder of its own. Clicks are real input, because the main process asks for them.
//   electron test/e2e/memory-review.js <new empty folder>
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('memory-review.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: memory-review.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true });
os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
const asked = []; let answer = 1; dialog.showMessageBox = async (...a) => { asked.push(a.at(-1)); return { response: answer }; };
setTimeout(() => { console.error('TIMEOUT'); app.exit(1); }, 90000);
const problems = [];
app.on('web-contents-created', (_e, wc) => wc.on('console-message', d => { if (d.level === 'error' && !/ERR_|Failed to load|net::/.test(d.message)) problems.push(d.message); }));
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 100));
  const win = BrowserWindow.getAllWindows()[0], wait = ms => new Promise(r => setTimeout(r, ms)), page = js => win.webContents.executeJavaScript(js, true);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await page(`store.set('dailyBriefing',false)`); await wait(1500); // no briefing over the panel
  await page(`settings.writeMemory=true;tellWriting();settings.speak=false;0`);
  const memory = (a, p = {}) => page(`jarvisAPI.executive.memory(${JSON.stringify(a)},${JSON.stringify(p)})`), old = (a, p) => page(`jarvisAPI.mnemonic(${JSON.stringify(a)},${JSON.stringify(p)})`);
  const tap = async () => { win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Shift' }); await wait(80); }, texts = async a => (await memory(a)).rows.map(r => r.text);
  assert.equal((await old('add', { kind: 'personal', text: 'Prefiro treinar na academia de manhã' })).error, 'person'); await tap();
  assert.ok((await old('add', { kind: 'personal', text: 'Prefiro treinar na academia de manhã' })).ok); await old('preferences', { learn: true, context: true });
  for (const text of ['Prefiro treinar na academia de noite', 'Pretendo guardar dinheiro todo mês', 'Gosto de violeta', 'Gosto de samambaia']) assert.ok((await old('suggest', { text })).id, text);
  console.log('ok: a script in the window cannot approve a memory; the chat only proposes');
  await page(`renderMemoryPanel('en')`); await wait(900);
  const box = `document.querySelector('.mnemoContent')`, status = () => page(`${box}.previousElementSibling.textContent`);
  const press = async (label, near = '') => { await tap(); const hit = await page(`(()=>{const all=[...${box}.querySelectorAll('button')].filter(b=>b.textContent.startsWith(${JSON.stringify(label)})),b=all.find(b=>{const i=b.closest('article');return !${JSON.stringify(near)}||i&&(i.textContent+[...i.querySelectorAll('textarea')].map(t=>t.value)).includes(${JSON.stringify(near)})});b?.click();return !!b})()`); assert.ok(hit, label); await wait(500); };
  const tab = async name => { await press(name); };
  await press('Approve ordinary · 2'); assert.equal(asked.length, 1); assert.match(asked[0].detail, /violeta[\s\S]*samambaia/); assert.doesNotMatch(asked[0].detail, /dinheiro|noite/); console.log('ok: two ordinary ones together, after one question of the Mac');
  answer = 0; await press('Approve', 'guardar dinheiro'); assert.match(await status(), /did not confirm/); answer = 1; await press('Approve', 'guardar dinheiro'); assert.match(asked.at(-1).detail, /money/); console.log('ok: money asks by itself, and no is no');
  await press('Replace previous records', 'de noite'); assert.ok((await texts('list')).includes('Prefiro treinar na academia de noite')); assert.equal((await memory('list')).rows.length, 4);
  await tab('Archive'); await press('History', 'de noite'); assert.match(await page(`${box}.textContent`), /Version 1[\s\S]*de manhã/); await press('Restore version', 'de manhã'); assert.ok((await texts('list')).includes('Prefiro treinar na academia de manhã')); console.log('ok: a contradiction is settled, the old text is a version, and it comes back');
  await press('Move to bin', 'violeta'); assert.deepEqual(await texts('bin'), ['Gosto de violeta']); await tab('Bin'); await press('Put back', 'violeta'); assert.deepEqual(await texts('bin'), []);
  await tab('Archive'); await press('Move to bin', 'violeta'); await tab('Bin'); await press('Erase permanently', 'violeta'); assert.match(await status(), /Possible remaining backups/); assert.match(asked.at(-1).message, /for good/); assert.deepEqual(await texts('bin'), []); console.log('ok: the bin gives back, and erasing asks first');
  await tab('Archive'); await press('Edit', 'samambaia'); await page(`(()=>{const t=[...${box}.querySelectorAll('article textarea')].find(t=>t.value.includes('samambaia'));t.value='Gosto de avencas';0})()`); await press('Save correction', 'samambaia').catch(() => press('Save correction', 'avencas')); assert.ok((await texts('list')).includes('Gosto de avencas'));
  // Something private written by hand: the Mac asks, and after a no the text is still there.
  answer = 0; await page(`(()=>{const t=${box}.querySelector('form.mnemoForm textarea');t.value='Meu salário inventado é 2000 euros';0})()`); await press('Save memory'); assert.match(await status(), /did not confirm/); assert.match(asked.at(-1).detail, /2000 euros[\s\S]*money/);
  assert.match(await page(`${box}.querySelector('form.mnemoForm textarea').value`), /2000 euros/); answer = 1; await press('Save memory'); assert.ok((await texts('list')).some(t => /2000 euros/.test(t))); console.log('ok: private text written by hand asks too, and a no loses nothing');
  await tab('Protection'); assert.match(await page(`${box}.textContent`), /Suggest memories/); await tab('Review');
  if (process.env.SHOT) for (const [name, w] of [['wide', 1280], ['narrow', 760]]) { for (const text of name === 'wide' ? ['Prefiro treinar na academia de noite', 'Gosto de girassol'] : []) await old('suggest', { text }); win.setSize(w, 1000); await page(`renderMemoryPanel('en')`); await wait(900); await page(`${box}.scrollIntoView()`); await wait(400); fs.writeFileSync(process.env.SHOT + '-' + name + '.png', (await win.webContents.capturePage()).toPNG()); }
  await page(`jarvisAPI.quiet('recording',true)`); assert.equal((await page(`jarvisAPI.executive.review({})`)).error, 'recording'); assert.equal((await memory('list')).error, 'recording'); await page(`jarvisAPI.quiet('recording',false)`); console.log('ok: hidden while he records');
  assert.deepEqual(problems, []); console.log('MEMORY REVIEW OK'); app.exit(0);
}).catch(e => { console.error('MEMORY REVIEW FAILED', e && e.stack || e, problems); app.exit(1); });
