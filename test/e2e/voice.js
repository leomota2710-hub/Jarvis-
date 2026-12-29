'use strict';
// Reading a reply aloud inside the real app, with an invented OpenAI in the page. Nothing
// goes to the network and nothing is spent.
//   electron test/e2e/voice.js <new empty folder>
const { app, BrowserWindow, safeStorage } = require('electron');
// A test machine has no keychain: an invented one, only here.
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('voice.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: voice.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 90000).unref?.();
const voice = { plan: [], sockets: 0, refuse: 200 };
global.fetch = async url => {
  if (!String(url).includes('api.openai.com/v1/realtime/client_secrets')) throw Error('no network in this test');
  if (voice.refuse === 429) return { ok: false, status: 429, json: async () => ({ error: { message: 'no credits', code: 'insufficient_quota' } }) };
  return { ok: true, status: 200, json: async () => ({ value: 'ek_invented' }) };
};
global.WebSocket = class {
  constructor() { voice.sockets++; const good = voice.plan.shift(); setTimeout(() => { if (!good) return this.onerror?.(); this.onopen?.(); }, 20); }
  send() { const pcm = Buffer.from(new Uint8Array(4800)).toString('base64'); this.onmessage?.({ data: JSON.stringify({ type: 'response.output_audio.delta', delta: pcm }) }); this.onmessage?.({ data: JSON.stringify({ type: 'response.done', response: { status: 'completed', usage: null } }) }); }
  close() {}
};
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 1500));
  await page(`(async()=>{window.T={mac:0,said:[],labels:[]};
    settings.speakReplies=true;settings.interruptible=false;lastLang='pt';
    speakSystem=async()=>{T.mac++;T.labels.push(orbState.textContent);};
    const add=addMsg;addMsg=(role,text,...rest)=>{T.said.push(text);return add(role,text,...rest);};window.confirm=()=>T.yes!==false;
    if(!await saveCredentials({openai:'sk-invented-openai-key-000001'}))throw Error('key');
    if(JSON.stringify(settings.keys).includes('sk-invented'))throw Error('the window kept the key');
    await mnemonicCall('company-settings',{ceiling:50,dailyCeiling:100});})()`);
  assert.equal(await page(`settings.configured.openai`), true);
  const run = async (plan, extra = '') => {
    voice.plan = plan; voice.sockets = 0; voice.refuse = 200;
    const refuse = /T\.refuse=(\d+)/.exec(extra); if (refuse) voice.refuse = Number(refuse[1]);
    const r = await page(`(async()=>{T.mac=0;T.said=[];T.labels=[];${extra};await speak('Uma resposta curta para ler.',true);return JSON.parse(JSON.stringify(T));})()`);
    return { ...r, sockets: voice.sockets };
  };
  let r = await run([true]); assert.deepEqual([r.sockets, r.mac, r.said.length], [1, 0, 0]); console.log('ok: the usual voice reads');
  r = await run([false, true]); assert.deepEqual([r.sockets, r.mac, r.said.length], [2, 0, 0]); console.log('ok: a dropped connection is tried again and the usual voice reads');
  r = await run([false, false]); assert.deepEqual([r.sockets, r.mac], [2, 1]); assert.match(r.said.join(), /Usei a voz do Mac/); assert.match(r.labels.join(), /voz do Mac/); console.log('ok: twice dropped, the Mac voice says why, in the chat and on screen');
  r = await run([], 'T.refuse=429'); assert.deepEqual([r.sockets, r.mac], [0, 1]); assert.match(r.said.join(), /cr\u00e9ditos/); console.log('ok: no credits is not tried again');
  const spentBefore = await page(`mnemonicCall('company-get').then(c=>c.spent)`);
  r = await run([], 'await mnemonicCall("company-settings",{ceiling:0,dailyCeiling:100});window.confirm=()=>{throw Error("asked")};');
  assert.deepEqual([r.sockets, r.mac], [0, 1]); assert.match(r.said.join(), /limite diário ou mensal está em zero/); assert.equal(await page(`mnemonicCall('company-get').then(c=>c.spent)`), spentBefore); console.log('ok: a zero limit blocks the paid voice and says why');
  await page(`window.confirm=()=>T.yes!==false;mnemonicCall('company-settings',{ceiling:50,dailyCeiling:100})`);
  // The local voice is switched on and its program is closed.
  const local = "settings.localVoice={enabled:true,baseUrl:'http://127.0.0.1:9/v1',voice:''};localSynthesizeViaMain=async()=>{throw Error('unreachable')};T.yes=true;";
  r = await run([true, true], local + "await mnemonicCall('company-settings',{ceiling:0,dailyCeiling:0});T.room=await mnemonicCall('company-get')"); assert.deepEqual([r.sockets, r.mac], [0, 1]); assert.match(r.said.join(), /voz local/); assert.ok(!/key is saved/.test(r.said.join())); console.log('ok: local voice closed and a zero limit: the Mac voice, without a question, says why');
  await page(`mnemonicCall('company-settings',{ceiling:50,dailyCeiling:100})`);
  r = await run([true, true], local + "paidRoom=async()=>'ok';allow=async()=>mnemonicCall('company-task-start',{use:true,usd:0.01,ops:['speak']})"); assert.deepEqual([r.sockets, r.mac, r.said.length], [1, 0, 1]); assert.match(r.said[0], /Uso a voz da OpenAI/); console.log('ok: local voice closed, inside the ceiling: the usual voice reads, and it is said');
  r = await run([true, true], local); assert.deepEqual([r.sockets, r.mac, r.said.length], [1, 0, 0]); console.log('ok: and it is said only once');
  r = await run([true], local + "allow=async()=>null;localSynthesizeViaMain=async()=>({audio:JarvisReadAloud.pcmToWav([new Uint8Array(4800)]),contentType:'audio/wav'})"); assert.deepEqual([r.sockets, r.mac, r.said.length], [0, 0, 0]); console.log('ok: when the local voice answers, nothing is paid or said');
  const log = fs.readFileSync(path.join(base, 'data', 'voice-log.txt'), 'utf8'); for (const c of ['openai', 'retry', 'failed', 'credits', 'blocked']) assert.ok(log.includes('| ' + c + ' |'), c); assert.ok(!log.includes('sk-')); assert.ok(!log.includes('| declined |'));
  console.log('VOICE OK'); app.exit(0);
}).catch(e => { console.error('VOICE FAILED', e && e.stack || e); app.exit(1); });
