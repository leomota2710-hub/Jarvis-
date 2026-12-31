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
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); // an invented microphone
os.homedir = () => base; app.setPath('userData', path.join(base, 'data')); dialog.showMessageBox = async () => ({ response: 0 });
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
setTimeout(() => { console.error('TIMEOUT'); app.exit(1); }, 90000);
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

  // The window opens the microphone by itself, and pretends to be a hand. Neither looks in a note.
  const alone = await win.webContents.executeJavaScript(`(async()=>{const s=await navigator.mediaDevices.getUserMedia({audio:true});const live=s.getAudioTracks()[0].readyState;
    for(const [T,k] of [[MouseEvent,'mousedown'],[MouseEvent,'click'],[KeyboardEvent,'keydown']])document.body.dispatchEvent(new T(k,{bubbles:true,key:'Enter'}));$('#input').focus();
    const out=[];for(let i=0;i<4;i++)out.push((await notesCall('search',{query:'kettle',recall:true,voice:true})).error);out.push((await notesCall('open',{id:vaultNow.map[0].id})).error);s.getTracks().forEach(t=>t.stop());return [live,...out]})()`, false);
  assert.deepEqual(alone, ['live', ...Array(5).fill('person')]); console.log('ok: the window can open the microphone by itself, and still reads no note');
  const last = () => page(`history.filter(m=>m.role==='assistant').at(-1).content`);
  const spoken = () => page(`ask('what do you remember about the turquoise paddle',{voice:true}).then(()=>history.filter(m=>m.role==='assistant').at(-1).content)`);
  const spokenPt = () => page(`ask('O que você lembra sobre o turquoise paddle',{voice:true}).then(()=>history.filter(m=>m.role==='assistant').at(-1).content)`);
  assert.match(await spoken(), /press a key, and ask again/); input({ type: 'keyDown', keyCode: 'Shift' }); await wait(80);
  assert.match(await spoken(), /turquoise paddle is in/); assert.match(await spoken(), /press a key, and ask again/); console.log('ok: by voice, one key or click is one search, and JARVIS says when it needs another');
  assert.match(await spokenPt(), /aperte uma tecla e pergunte outra vez/); input({ type: 'keyDown', keyCode: 'Shift' }); await wait(80);
  assert.match(await spokenPt(), /turquoise paddle is in/); assert.match(await spokenPt(), /aperte uma tecla e pergunte outra vez/);
  input({ type: 'keyDown', keyCode: 'Shift' }); await wait(80); assert.match(await spokenPt(), /turquoise paddle is in/);
  console.log('ok: Brazilian Portuguese recall by classic voice still needs a new key or click for each search');

  // A real click on a real row opens that one note, and only that one.
  await page(`renderMemoryPanel('en')`); await wait(1000);
  const row = async name => { const at = await page(`(()=>{const b=[...document.querySelectorAll('.noteRow')].find(b=>b.textContent===${JSON.stringify(name)});b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`); await wait(250); return at; };
  const press = async at => { input({ type: 'mouseDown', ...at, button: 'left', clickCount: 1 }); input({ type: 'mouseUp', ...at, button: 'left', clickCount: 1 }); await wait(500); }, preview = () => page(`document.querySelector('.csInspector').textContent`);
  await press(await row('Home/Shed.md')); assert.match(await preview(), /violet kettle/); assert.doesNotMatch(await preview(), /invented-password/);
  assert.equal(await page(`notesCall('open',{id:vaultNow.map[0].id}).then(r=>r.error)`), 'person');
  if (process.env.SHOT) { await page(`document.querySelector('.csGraph').scrollIntoView({block:'start'})`); await wait(300); fs.writeFileSync(process.env.SHOT, (await win.webContents.capturePage()).toPNG()); }
  await page(`[...document.querySelectorAll('.noteRow')].find(b=>b.textContent==='Sport/Rowing.md').focus()`); for (const type of ['keyDown', 'char', 'keyUp']) input({ type, keyCode: 'Enter' }); await wait(500);
  assert.match(await preview(), /turquoise paddle/); console.log('ok: a click, or Enter on a row, opens the one note, without its password');
  // On the map: the reader is under it, whole on the screen, and the page moves no more than that.
  const node = name => page(`(()=>{const b=document.querySelector('.csNode[aria-label=${name}]');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
  const seen = () => page(`(()=>{const v=$('#panelView').getBoundingClientRect(),b=document.querySelector('.csInspector'),r=b.getBoundingClientRect(),g=document.querySelector('.csGraph').getBoundingClientRect();return {under:b.previousElementSibling.className==='csGraph'&&r.top>=g.bottom,whole:r.top>=v.top+70&&r.bottom<=v.bottom+1,marked:[...document.querySelectorAll('.csNode[aria-pressed=true]')].map(n=>n.title),at:$('#panelView').scrollTop}})()`);
  await press(await node('Shed')); let s = await seen(); assert.deepEqual([s.under, s.whole, s.marked], [true, true, ['Shed']]); assert.match(await preview(), /Shed.*Home\/Shed\.md[\s\S]*violet kettle/);
  await page(`document.querySelector('.csReaderHead .dashButton').click()`); assert.doesNotMatch(await preview(), /violet kettle/); assert.deepEqual((await seen()).marked, []);
  // With room for it already, nothing moves: the lowest node, and the reader's place on the screen.
  const low = await page(`(()=>{const v=$('#panelView'),n=[...document.querySelectorAll('.csNode')].sort((a,b)=>b.getBoundingClientRect().top-a.getBoundingClientRect().top)[0],top=()=>n.getBoundingClientRect().top-v.getBoundingClientRect().top;v.scrollTop+=top()-110;const r=n.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`); await wait(150);
  const before = (await seen()).at; await press(low); s = await seen(); assert.deepEqual([s.whole, s.marked.length, s.at], [true, 1, before]);
  // A long note, on a small window: its title and the way to close it are what he sees first.
  await page(`document.querySelector('.csReaderHead .dashButton').click();document.querySelector('.csInspector').style.minHeight='900px'`); await press(await node('Savings')); s = await page(`(()=>{const v=$('#panelView').getBoundingClientRect(),r=document.querySelector('.csReaderHead .dashButton').getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===document.querySelector('.csReaderHead .dashButton')&&r.top>v.top})()`); assert.equal(s, true, 'the title of a tall note is not hidden');
  await page(`document.querySelector('.csInspector').style.minHeight=''`);
  console.log('ok: the note opens under the map with its node marked, whole on the screen, and closes; the page moves only when it must');
  await page(`document.querySelector('.memoryList').previousElementSibling.focus()`); for (const k of 'kettle') { for (const type of ['keyDown', 'char', 'keyUp']) input({ type, keyCode: k }); await wait(30); } await wait(700);
  assert.deepEqual(await page(`[...document.querySelectorAll('.noteRow')].map(b=>b.textContent)`), ['Home/Shed.md']);
  await page(`document.querySelector('.csAtlas input').focus()`); for (const k of 'kettle') { for (const type of ['keyDown', 'char', 'keyUp']) input({ type, keyCode: k }); await wait(30); } await wait(700);
  assert.equal(await page(`document.querySelectorAll('.csNode').length`), 1); console.log('ok: both searches still look inside the notes');
  await page(`$('#input').value='what do you remember about the turquoise paddle';$('#input').focus()`); for (const type of ['keyDown', 'char', 'keyUp']) input({ type, keyCode: 'Enter' }); await wait(1500);
  assert.match(await page(`$('#messages').textContent`), /From the shared memory[\s\S]*Sport\/Rowing\.md[\s\S]*turquoise paddle/); console.log('ok: "what do you remember about" still quotes the notes');
  await page(`$('#input').value='O que você lembra sobre o turquoise paddle';$('#input').focus()`); for (const type of ['keyDown', 'char', 'keyUp']) input({ type, keyCode: 'Enter' }); await wait(1500);
  assert.match(await last(), /Sport\/Rowing\.md[\s\S]*turquoise paddle/);
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('O que você sabe sobre o sino de cortiça inventado')`), null);
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('Você se lembra de me avisar amanhã?')`), null);
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('O que você sabe sobre X e como funciona?')`), null);
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('O que você sabe sobre alocação na memória RAM?')`), null);
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('Você se lembra de enviar o arquivo amanhã?')`), null);
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('Você se lembra de molhar a samambaia inventada amanhã?')`), null);
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('Você se lembra de não enviar o arquivo amanhã?')`), null);
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('O que você sabe sobre música nas notas musicais?')`), null);
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('O que você lembra de César?').arg`), 'César');
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('What do you remember about me?').arg`), 'me');
  assert.equal(await page(`JarvisIntelligence.detectLocalIntent('Jarvis, sync memory')`), null);
  await page(`ask('O que você lembra sobre o turquoise paddle').then(()=>0)`); assert.match(await last(), /aperte uma tecla e pergunte outra vez/);
  input({ type: 'keyDown', keyCode: 'Shift' }); await wait(80);
  await page(`ask('Você se lembra de o turquoise paddle').then(()=>0)`); assert.match(await last(), /turquoise paddle is in/);
  await page(`ask('O que voce lembra sobre o turquoise paddle').then(()=>0)`); assert.match(await last(), /aperte uma tecla e pergunte outra vez/);
  console.log('ok: Brazilian Portuguese recall in the chat quotes the notes, and a second lookup needs another key or click');

  // The answer of a click is on its way when the camera starts: it is not shown.
  input({ type: 'keyDown', keyCode: 'Enter' }); await wait(80);
  assert.equal(await page(`(()=>{const p=notesCall('open',{id:vaultNow.map[0].id});showcaseState.active=true;return p.then(r=>{showcaseState.active=false;return r.error})})()`), 'recording');
  await page(`jarvisAPI.quiet('recording',true)`); input({ type: 'keyDown', keyCode: 'Enter' }); await wait(80);
  const hidden = await page(`Promise.all([notesCall('map'),notesCall('open',{id:vaultNow.map[0].id}),notesCall('search',{query:'kettle'}),notesCall('view',{purpose:'briefing'}),notesCall('log')])`); for (const r of hidden) assert.deepEqual(r, { ok: false, error: 'recording' });
  assert.equal(await page(`loadVault()`), true); assert.equal(await page(`vaultNow.map.length`), 9); await page(`jarvisAPI.quiet('recording',false)`); console.log('ok: no note comes out while he records, and nothing is forgotten');
  const log = await page(`notesCall('log')`); assert.ok(log.rows.some(r => r.purpose === 'open' && r.count === 1) && log.rows.some(r => r.refused === 'person')); assert.doesNotMatch(JSON.stringify(log), /Rowing|Shed|Memory\//); console.log('ok: every reading is written down, without a title');
  assert.deepEqual(problems, []); console.log('PERSONAL NOTES OK'); app.exit(0);
}).catch(e => { console.error('PERSONAL NOTES FAILED', e && e.stack || e, problems); app.exit(1); });
