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
require('../helpers/granted').yesToMoney(require('electron').dialog);
const dialogE = require('electron').dialog, money = dialogE.showMessageBox; dialogE.showMessageBox = async (...a) => /Share with external AI/.test(a.at(-1)?.message || '') ? { response: 1 } : money(...a);
require('../helpers/granted').knownLines(['Uma resposta curta para ler.'], ['Da memória partilhada, senhor: marcador inventado.', ['memories']]);
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 1500));
  await page(`(async()=>{window.T={mac:0,said:[],labels:[],calls:[]};
    settings.speakReplies=true;settings.interruptible=false;lastLang='pt';
    speakSystem=async()=>{T.mac++;T.labels.push(orbState.textContent);};if(window.speechSynthesis)speechSynthesis.speak=()=>{T.mac++;};
    const add=addMsg;addMsg=(role,text,...rest)=>{T.said.push(text);return add(role,text,...rest);};window.confirm=()=>T.yes!==false;
    const send=providerCall;providerCall=async(op,payload,...more)=>{if(op==="speak"&&!payload.callId)T.calls.push(payload);return send(op,payload,...more);};
    if(!await saveCredentials({openai:'sk-invented-openai-key-000001'}))throw Error('key');
    if(JSON.stringify(settings.keys).includes('sk-invented'))throw Error('the window kept the key');
    await mnemonicCall('company-settings',{ceiling:50,dailyCeiling:100});})()`);
  assert.equal(await page(`settings.configured.openai`), true);
  const run = async (plan, extra = '') => {
    voice.plan = plan; voice.sockets = 0; voice.refuse = 200;
    const refuse = /T\.refuse=(\d+)/.exec(extra); if (refuse) voice.refuse = Number(refuse[1]);
    const r = await page(`(async()=>{T.mac=0;T.said=[];T.labels=[];T.calls=[];${extra};await speak('Uma resposta curta para ler.',true);return JSON.parse(JSON.stringify(T));})()`);
    return { ...r, sockets: voice.sockets };
  };
  let r = await run([true]); assert.deepEqual([r.sockets, r.mac, r.said.length], [1, 0, 0]); assert.equal(r.calls[0].voice, 'cedar'); console.log('ok: Cedar reads');
  r = await run([false, true]); assert.deepEqual([r.sockets, r.mac, r.said.length], [2, 0, 0]); console.log('ok: a dropped connection is tried again and Cedar reads');
  r = await run([false, false]); assert.deepEqual([r.sockets, r.mac], [2, 0]); assert.match(r.said.join(), /fica por escrito/); assert.equal(r.labels.join(), ''); console.log('ok: twice dropped, the answer stays in writing and no other voice reads');
  r = await run([], 'T.refuse=429'); assert.deepEqual([r.sockets, r.mac], [0, 0]); assert.match(r.said.join(), /fica por escrito/); console.log('ok: no credits is not tried again, and the answer stays in writing');
  const spentBefore = await page(`mnemonicCall('company-get').then(c=>c.spent)`);
  r = await run([], 'await mnemonicCall("company-settings",{ceiling:0,dailyCeiling:100});window.confirm=()=>{throw Error("asked")};');
  assert.deepEqual([r.sockets, r.mac], [0, 0]); assert.match(r.said.join(), /limite diário ou mensal está em zero/); assert.equal(await page(`mnemonicCall('company-get').then(c=>c.spent)`), spentBefore); console.log('ok: a zero limit blocks the paid voice and the answer stays in writing');
  await page(`window.confirm=()=>T.yes!==false;mnemonicCall('company-settings',{ceiling:50,dailyCeiling:100})`);
  const local = "settings.localVoice={enabled:true,baseUrl:'http://127.0.0.1:9/v1',voice:''};localSynthesizeViaMain=async()=>{throw Error('local voice must not read')};T.yes=true;";
  r = await run([true], local + "blockedVoiceNoted='';await mnemonicCall('company-settings',{ceiling:0,dailyCeiling:0});"); assert.deepEqual([r.sockets, r.mac], [0, 0]); assert.match(r.said.join(), /limite diário ou mensal está em zero/); console.log('ok: a zero limit stays blocked even if another voice is switched on');
  await page(`mnemonicCall('company-settings',{ceiling:50,dailyCeiling:100})`);
  r = await run([true], local); assert.deepEqual([r.sockets, r.mac], [1, 0]); assert.equal(r.calls[0].voice, 'cedar'); console.log('ok: with budget, Cedar reads and the local voice is not used');
  await page(`window.confirm=()=>{throw Error('asked')};true`);
  r = await page(`(async()=>{T.mac=0;T.said=[];T.calls=[];await speak('Da memória partilhada, senhor: marcador inventado.',true,{private:true});return JSON.parse(JSON.stringify(T));})()`);
  assert.deepEqual([r.calls.length, r.mac], [0, 0]); console.log('ok: private memory is not sent to Cedar without the setting');
  voice.plan = [true]; voice.sockets = 0; voice.refuse = 200;
  r = await page(`(async()=>{T.mac=0;T.said=[];T.calls=[];assertGrant=(await guardCall('grant',{category:'memories',purposes:['voice']})).ok;await speak('Da memória partilhada, senhor: marcador inventado.',true,{private:true});return JSON.parse(JSON.stringify({...T, saved: assertGrant}));})()`);
  assert.equal(r.saved, true); assert.equal(r.calls.length, 1); assert.deepEqual(Object.keys(r.calls[0]).sort(), ['holdId', 'share', 'text', 'voice']); assert.equal(r.calls[0].voice, 'cedar'); assert.equal(r.calls[0].text, 'Da memória partilhada, senhor: marcador inventado.'); assert.equal(r.mac, 0); console.log('ok: the setting sends only the spoken text to Cedar, without a prompt');
  r = await page(`(async()=>{T.mac=0;T.said=[];T.calls=[];await guardCall('revoke',{category:'memories',purpose:'voice'});assertGrant=!!((await guardCall('list')).grants.memories);await speak('Da memória partilhada, senhor: marcador inventado.',true,{private:true});return JSON.parse(JSON.stringify({...T, saved: assertGrant}));})()`);
  assert.equal(r.saved, false); assert.deepEqual([r.calls.length, r.mac], [0, 0]); console.log('ok: turning the setting off leaves the private answer in writing');
  voice.plan = [true]; voice.sockets = 0; voice.refuse = 200;
  r = await page(`(async()=>{T.mac=0;T.said=[];T.calls=[];await speak('Uma resposta curta para ler.',true,{chat:true});return JSON.parse(JSON.stringify(T));})()`);
  assert.equal(r.calls.length, 1); assert.equal(r.calls[0].voice, 'cedar'); assert.equal(r.mac, 0); console.log('ok: within the authorized limit, conversation is read without another prompt');
  await page(`mnemonicCall('company-settings',{ceiling:0,dailyCeiling:100});blockedVoiceNoted=''`);
  r = await page(`(async()=>{T.mac=0;T.said=[];T.calls=[];await guardCall('grant',{category:'memories',purposes:['voice']});await speak('Da memória partilhada, senhor: marcador inventado.',true,{private:true});return JSON.parse(JSON.stringify(T));})()`);
  assert.deepEqual([r.calls.length, r.mac], [0, 0]); console.log('ok: without budget the private answer stays in writing');
  await page(`mnemonicCall('company-settings',{ceiling:50,dailyCeiling:100})`);
  r = await page(`(async()=>{T.mac=0;T.said=[];T.calls=[];await guardCall('grant',{category:'memories',purposes:['voice']});const keys=settings.keys;settings.keys={};settings.configured={...(settings.configured||{}),openai:false};await speak('Da memória partilhada, senhor: marcador inventado.',true,{private:true});settings.keys=keys;settings.configured={...(settings.configured||{}),openai:true};return JSON.parse(JSON.stringify(T));})()`);
  assert.deepEqual([r.calls.length, r.mac], [0, 0]); assert.match(r.said.join(), /fica por escrito/); console.log('ok: without Cedar the private answer stays in writing');
  const log = fs.readFileSync(path.join(base, 'data', 'voice-log.txt'), 'utf8'); for (const c of ['openai', 'retry', 'failed', 'credits', 'blocked']) assert.ok(log.includes('| ' + c + ' |'), c); assert.ok(!log.includes('sk-'));
  console.log('VOICE OK'); app.exit(0);
}).catch(e => { console.error('VOICE FAILED', e && e.stack || e); app.exit(1); });
