'use strict';
// Sharing, money and a stuck voice inside the real app. Invented markers and simulated providers only.
//   electron test/e2e/guard.js <new empty folder>
const { app, BrowserWindow, safeStorage, dialog } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('guard.js')) + 1] || '');
if (fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: guard.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 150000).unref?.();
let yes = false, asked = 0;
dialog.showMessageBox = async (...a) => { asked++; return { response: a.at(-1).buttons?.[0] === 'No / Não' && yes ? 1 : 0 }; };
let sent = []; const voice = { bytes: 4800, silent: false, closed: 0 };
global.fetch = async (url, init) => {
  url = String(url);
  if (!url.includes('api.openai.com')) throw Error('no network in this test');
  const body = typeof init?.body === 'string' ? init.body : '';
  if (url.includes('client_secrets')) { voice.session = body; return { ok: true, status: 200, json: async () => ({ value: 'ek_invented' }) }; }
  sent.push({ kind: 'chat', body });
  return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Four is the REPLYMARK answer.' } }], usage: { prompt_tokens: 1000, completion_tokens: 500 } }) };
};
global.WebSocket = class {
  constructor() { setTimeout(() => this.onopen?.(), 5); }
  send(m) {
    sent.push({ kind: 'voice', body: m }); if (voice.silent) return;
    this.onmessage?.({ data: JSON.stringify({ type: 'response.output_audio.delta', delta: Buffer.alloc(voice.bytes).toString('base64') }) });
    this.onmessage?.({ data: JSON.stringify({ type: 'response.done', response: { status: 'completed', usage: null } }) });
  }
  close() { voice.closed++; }
};
require('../helpers/granted').knownLines(['At your service once more, Sir.'], ['Working again, Sir.']);
require('../../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const has = (mark, kind) => sent.some(s => (!kind || s.kind === kind) && s.body.includes(mark));
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await wait(50);
  const win = BrowserWindow.getAllWindows()[0];
  const page = async code => JSON.parse(await win.webContents.executeJavaScript(`(async()=>JSON.stringify((await (async()=>{${code}})()) ?? null))()`, true));
  const ready = async () => {
    if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
    await wait(1500);
    await page(`await credentialsReady;window.asked=0;window.confirm=()=>{asked++;return false};Object.assign(settings,{realtimeVoice:false,interruptible:false,speakReplies:false,writeMemory:false,mode:'openai'});tellWriting();lastLang='en';settings.realtimeVoiceName='marin';`);
  };
  const saved = () => require('../../guard/privacy').createPrivacy({ dir: path.join(base, 'data') });
  const box = (c, p) => `document.querySelector('#sharingSettings [data-category=${c}] [data-purpose=${p}]')`;
  const click = async (c, p) => { await page(`${box(c, p)}.click();`); await wait(400); };
  await ready();
  assert.equal(await page('return dailyBriefingOn()'), false);
  assert.ok(await page(`return saveCredentials({openai:'sk-invented-openai-key-000001'})`));
  assert.equal((await page(`return mnemonicCall('company-settings',{ceiling:50,dailyCeiling:20})`)).ok, false);
  yes = true; assert.equal((await page(`return mnemonicCall('company-settings',{ceiling:50,dailyCeiling:20})`)).ok, true); yes = false;
  console.log('ok: only his own yes raises a limit');

  await page(`$('#settingsBtn').click()`); await wait(500);
  assert.equal(await page(`return document.querySelectorAll('#sharingSettings [data-category]').length`), 10);
  assert.equal(await page(`return document.querySelectorAll('#sharingSettings input:checked').length`), 0);
  assert.match(await page(`return $('#buildId').textContent`), /^Build: commit /);
  await click('reminders', 'voice'); assert.equal(await page(`return ${box('reminders', 'voice')}.checked`), false);
  console.log('ok: Settings shows every category off and names the build');

  await page(`history.push({role:'user',content:'An OLDMARK question from before'},{role:'assistant',content:'An OLDMARK answer from before'});store.set('history',history);
    await mnemonicCall('reminder-add',{text:'feed the REMINDMARK otter',due:Date.now()+600000});await reminderRang([{text:'feed the REMINDMARK otter'}]);`);
  await page(`await runBriefing('en',{auto:false})`);
  assert.ok(sent.some(s => s.kind === 'voice'), 'the public part is read'); assert.ok(!has('REMINDMARK'));
  assert.ok(voice.session.includes('"cedar"'));
  await page(`await ask('What is two plus two?')`); assert.ok(has('two plus two', 'chat'));
  console.log('ok: ordinary chat works; the reminder is neither read aloud nor sent');

  await page(`$('#settingsBtn').click()`); await wait(500);
  yes = true; await click('reminders', 'voice'); await click('history', 'conversation'); yes = false;
  assert.equal(await page(`return ${box('reminders', 'voice')}.checked`), true);
  assert.ok(saved().allowed('reminders', 'voice')); await page(`$('#settings').close()`); asked = 0; sent = [];
  await page(`await runBriefing('en',{auto:false})`);
  assert.ok(has('REMINDMARK', 'voice'), 'the allowed part is read');
  // Even labelled as sent by the window, old and local turns stay.
  await page(`history.push({role:'assistant',content:'FORGEDMARK local line',sent:true});await ask('What is three plus three?')`);
  assert.ok(has('two plus two', 'chat'));
  assert.ok(!has('OLDMARK') && !has('FORGEDMARK') && !has('REMINDMARK', 'chat'));
  assert.ok(await page(`return JSON.stringify(store.get('history')).includes('OLDMARK')`), 'the stored history is kept');
  assert.equal(asked + await page('return asked'), 0);
  console.log('ok: permissions are saved and apply with no repeated question; old history stays stored and unsent');

  await page(`$('#settingsBtn').click()`); await wait(500);
  await page(`$('#shareRevokeAll').click()`); await wait(400);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(base, 'data', 'sharing-permissions.json'), 'utf8')).grants, {});
  sent = [];
  const direct = await page(`const h=await mnemonicCall('company-task-start',{use:true,usd:0.1,ops:['speak']});const r=await jarvisAPI.provider('speak',{holdId:h.id,text:'feed the REMINDMARK otter'});await settle(h,0);return r.error`);
  assert.equal(direct, 'privacy'); assert.equal(sent.length, 0);
  console.log('ok: revocation holds for a direct call from the window');

  const spent = await page(`const before=(await mnemonicCall('company-get')).spent;const h=await mnemonicCall('company-task-start',{use:true,usd:0.000001,ops:['brain']});
    await jarvisAPI.provider('brain',{holdId:h.id,provider:'openai',model:'gpt-6-luna',history:[{role:'user',content:'Hello there friend'}]});await mnemonicCall('company-task-finish',{id:h.id,cost:0});
    return (await mnemonicCall('company-get')).spent-before`);
  assert.ok(spent > 0.00001);
  assert.equal(await page(`return (await jarvisAPI.systemVoice({text:'hi'})).error`), 'cedar-only');
  assert.equal(await page(`return (await jarvisAPI.localVoiceTts({baseUrl:'http://127.0.0.1:9/v1',text:'hi'})).error`), 'cedar-only');
  console.log('ok: the declared cost is ignored and other voices are refused');

  const idle = () => page('return !speakingNow && orb.className.includes("idle")');
  voice.bytes = 48000 * 40; sent = [];
  await page(`const real=HTMLMediaElement.prototype.play;window.real=real;HTMLMediaElement.prototype.play=function(){const p=real.call(this);setTimeout(()=>Object.defineProperty(this,'currentTime',{get:()=>0.3,set(){},configurable:true}),200);return p};window.ended=false;speak('At your service, Sir.',true).then(()=>ended=true);`);
  for (let i = 0; i < 80 && !await page('return ended'); i++) await wait(250);
  assert.equal(await page('return ended'), true); assert.ok(await idle());
  await page('HTMLMediaElement.prototype.play=real');
  console.log('ok: frozen playback ends by itself and returns to idle');

  voice.silent = true; voice.closed = 0; sent = [];
  await page(`window.ended=false;speak('At your service once more, Sir.',true).then(()=>ended=true);`);
  for (let i = 0; i < 40 && !sent.length; i++) await wait(100);
  assert.equal(await page(`return $('#talkBtn').dataset.mode`), 'active');
  await page(`$('#talkBtn').click()`); await wait(600);
  assert.equal(await page('return ended'), true); assert.ok(voice.closed > 0); assert.ok(await idle());
  voice.silent = false; voice.bytes = 4800; sent = [];
  await page(`await speak('Working again, Sir.',true)`); assert.ok(has('Working again', 'voice')); assert.ok(await idle());
  console.log('ok: Stop cancels a silent provider and the voice works again without a restart');
  console.log('GUARD OK'); app.exit(0);
}).catch(e => { console.error('GUARD FAILED', e && e.stack || e); app.exit(1); });
