'use strict';
// His notes behind the door, inside the real app, with an invented vault in a home folder of its
// own. Clicks are real input, because the main process asks for them. Nothing goes to the network.
//   electron test/e2e/personal-notes.js <new empty folder>
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('personal-notes.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: personal-notes.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true });
const vault = require('../fixtures/invented-vault').make(fs.realpathSync(base));
os.homedir = () => base; app.setPath('userData', path.join(base, 'data')); dialog.showMessageBox = async () => ({ response: 0 });
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
setTimeout(() => { console.error('TIMEOUT'); app.exit(1); }, 60000);
const problems = [];
app.on('web-contents-created', (_e, wc) => wc.on('console-message', d => { if (d.level === 'error' && !/ERR_|Failed to load|net::/.test(d.message)) problems.push(d.message); }));
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], wait = ms => new Promise(r => setTimeout(r, ms)), page = js => win.webContents.executeJavaScript(js, true), input = e => win.webContents.sendInputEvent(e);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await wait(1200); await page(`store.set('dailyBriefing',false);settings.vaultPath=${JSON.stringify(vault)};settings.useVault=true;settings.speak=false;tellWriting();loadVault()`);
  assert.deepEqual(await page(`[vaultVerified,vaultNow.map.length,typeof jarvisAPI.readVault]`), [true, 9, 'undefined']);
  const held = await page(`JSON.stringify(vaultNow)`); for (const m of ['PRIVATELINE', 'turquoise', 'violet kettle', '12 coins']) assert.ok(!held.includes(m), m);
  assert.match(held, /invented dentist/); console.log('ok: the window holds titles and results, and none of the text around them');
  const all = await page(`(async()=>{const out=[];for(const n of vaultNow.map)out.push((await notesCall('open',{id:n.id})).error);out.push((await notesCall('search',{query:'kettle'})).error);out.push((await notesCall('view',{purpose:'everything'})).error);return out})()`);
  assert.deepEqual(all, [...Array(10).fill('person'), 'refused']); console.log('ok: a script that asks for note after note receives none');

  // A real click on a real row opens that one note, and only that one.
  await page(`renderMemoryPanel('en')`); await wait(1000);
  const row = async name => { const at = await page(`(()=>{const b=[...document.querySelectorAll('.noteRow')].find(b=>b.textContent===${JSON.stringify(name)});b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`); await wait(250); return at; };
  const press = async at => { input({ type: 'mouseDown', ...at, button: 'left', clickCount: 1 }); input({ type: 'mouseUp', ...at, button: 'left', clickCount: 1 }); await wait(500); }, preview = () => page(`document.querySelector('.memoryPreview').textContent`);
  await press(await row('Home/Shed.md')); assert.match(await preview(), /violet kettle/); assert.doesNotMatch(await preview(), /invented-password/);
  assert.equal(await page(`notesCall('open',{id:vaultNow.map[0].id}).then(r=>r.error)`), 'person');
  if (process.env.SHOT) { await page(`document.querySelector('.memoryPreview').scrollIntoView({block:'center'})`); await wait(300); fs.writeFileSync(process.env.SHOT, (await win.webContents.capturePage()).toPNG()); }
  await page(`[...document.querySelectorAll('.noteRow')].find(b=>b.textContent==='Sport/Rowing.md').focus()`); for (const type of ['keyDown', 'char', 'keyUp']) input({ type, keyCode: 'Enter' }); await wait(500);
  assert.match(await preview(), /turquoise paddle/); console.log('ok: a click, or Enter on a row, opens the one note, without its password');
  await page(`document.querySelector('.memoryList').previousElementSibling.focus()`); for (const k of 'kettle') { for (const type of ['keyDown', 'char', 'keyUp']) input({ type, keyCode: k }); await wait(30); } await wait(700);
  assert.deepEqual(await page(`[...document.querySelectorAll('.noteRow')].map(b=>b.textContent)`), ['Home/Shed.md']);
  await page(`document.querySelector('.csAtlas input').focus()`); for (const k of 'kettle') { for (const type of ['keyDown', 'char', 'keyUp']) input({ type, keyCode: k }); await wait(30); } await wait(700);
  assert.equal(await page(`document.querySelectorAll('.csNode').length`), 1); console.log('ok: both searches still look inside the notes');
  await page(`$('#input').value='what do you remember about the turquoise paddle';$('#input').focus()`); for (const type of ['keyDown', 'char', 'keyUp']) input({ type, keyCode: 'Enter' }); await wait(1500);
  assert.match(await page(`$('#messages').textContent`), /From the shared memory[\s\S]*Sport\/Rowing\.md[\s\S]*turquoise paddle/); console.log('ok: "what do you remember about" still quotes the notes');

  await page(`jarvisAPI.quiet('recording',true)`); input({ type: 'keyDown', keyCode: 'Enter' }); await wait(80);
  const hidden = await page(`Promise.all([notesCall('map'),notesCall('open',{id:vaultNow.map[0].id}),notesCall('search',{query:'kettle'}),notesCall('view',{purpose:'briefing'}),notesCall('log')])`); for (const r of hidden) assert.deepEqual(r, { ok: false, error: 'recording' });
  assert.equal(await page(`loadVault()`), true); assert.equal(await page(`vaultNow.map.length`), 9); await page(`jarvisAPI.quiet('recording',false)`); console.log('ok: no note comes out while he records, and nothing is forgotten');
  const log = await page(`notesCall('log')`); assert.ok(log.rows.some(r => r.purpose === 'open' && r.count === 1) && log.rows.some(r => r.refused === 'person')); assert.doesNotMatch(JSON.stringify(log), /Rowing|Shed|Memory\//); console.log('ok: every reading is written down, without a title');
  assert.deepEqual(problems, []); console.log('PERSONAL NOTES OK'); app.exit(0);
}).catch(e => { console.error('PERSONAL NOTES FAILED', e && e.stack || e, problems); app.exit(1); });
