'use strict';
// Why Talk did not start must show beside the button, in the normal view and in Full view.
// Invented key, limits and microphone; nothing goes to the network and nothing is spent.
//   electron test/e2e/talk.js <new empty folder>
const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('talk.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: talk.js <new empty folder>'); process.exit(2); }
const data = path.join(base, 'data');
fs.mkdirSync(data, { recursive: true }); os.homedir = () => base; app.setPath('userData', data);
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 90000).unref?.();
let openai = 0;
global.fetch = async url => { if (String(url).includes('api.openai.com')) openai++; throw Error('no network in this test'); };
shell.openExternal = async () => {};
const granted = require('../helpers/granted');
granted.shareAll(data); granted.yesToMoney(require('electron').dialog);
const { dialog } = require('electron'), ask = dialog.showMessageBox; dialog.showMessageBox = async (...a) => /Share with external AI/.test(a.at(-1)?.message || '') ? { response: 1 } : ask(...a);
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 1500));
  let micAllowed = true;
  ipcMain.removeHandler('mic:request'); ipcMain.handle('mic:request', () => micAllowed ? { ok: true, status: 'granted' } : { ok: false, status: 'denied', appName: 'Jarvis' });
  await page(`(async()=>{window.T={mic:0,classic:0};lastLang='pt';
    speak=async()=>{};
    navigator.mediaDevices.getUserMedia=async()=>{T.mic++;throw Object.assign(new Error('invented'),{name:'NotAllowedError'});};
    const classic=startClassicTalk;startClassicTalk=async()=>{T.classic++;return classic();};
    window.confirm=()=>false;
    if(!await saveCredentials({openai:'sk-invented-openai-key-000001'}))throw Error('key');})()`);

  const click = async (full, live) => page(`(async()=>{setEclipse(${full});if(!${full})setCommandView('home');settings.realtimeVoice=${live};T.mic=0;T.classic=0;
    document.querySelector('#talkBtn').click();await new Promise(r=>setTimeout(r,900));
    const n=document.querySelector('#talkNotice'),a=n.getBoundingClientRect(),b=document.querySelector('#talkRow').getBoundingClientRect();
    return {...T,text:n.textContent,shown:a.width>0&&a.height>0&&a.top>=0&&a.bottom<=innerHeight+1&&a.left>=0&&a.right<=innerWidth+1,gap:Math.round(a.top-b.bottom),busy:classicStarting||voiceLoop.active||realtimeActive||realtimeStarting};})()`);
  const both = async (live, expected, extra) => {
    for (const full of [false, true]) {
      const r = await click(full, live), where = (full ? 'Full view: ' : 'normal view: ') + expected.source;
      assert.match(r.text, expected, where); assert.equal(r.shown, true, where); assert.ok(r.gap >= 0 && r.gap < 60, where + ' gap ' + r.gap); assert.equal(r.busy, false, where);
      extra(r, where);
      await page(`stopClassicStart();true`);
    }
  };
  const limits = (ceiling, dailyCeiling) => page(`mnemonicCall('company-settings',{ceiling:${ceiling},dailyCeiling:${dailyCeiling}})`);
  const untouched = (r, where) => assert.deepEqual([r.mic, r.classic], [0, 0], where);
  const noMic = (r, where) => assert.equal(r.mic, 0, where);

  await limits(50, 100);
  await both(true, /ao vivo paga está pausada/, untouched); console.log('ok: the paused live voice says why and never falls back to classic Talk');
  await limits(0, 100);
  await both(false, /limite diário ou mensal está em zero/, noMic); console.log('ok: a zero monthly limit says why');
  await limits(50, 0);
  await both(false, /limite diário ou mensal está em zero/, noMic); console.log('ok: a zero daily limit says why');
  await limits(50, 100);
  await page(`guardCall('revoke',{category:'audio',purpose:'conversation'})`);
  await both(false, /envio de áudio para transcrição/, noMic); console.log('ok: the missing audio permission says why');
  await page(`guardCall('grant',{category:'audio',purposes:['conversation']})`);
  micAllowed = false;
  const denied = await page(`JarvisVoice.micDeniedMessage('denied','Jarvis')`);
  await both(false, new RegExp(denied.slice(0, 25).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), noMic); console.log('ok: a microphone the Mac refuses says why');
  micAllowed = true;
  await both(false, new RegExp(denied.slice(0, 25).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), (r, where) => assert.equal(r.mic, 1, where)); console.log('ok: a microphone the window refuses says why');

  // A question he answers with no is not a failure: the old notice leaves and no new one comes.
  await page(`mnemonicCall('company-settings',{ceiling:0.01,dailyCeiling:100})`);
  const no = await click(true, false);
  assert.deepEqual([no.text, no.shown, no.mic, no.busy], ['', false, 0, false]); console.log('ok: a new tap clears the old notice');
  assert.equal(openai, 0); console.log('ok: nothing was asked of OpenAI');
  console.log('TALK OK'); app.exit(0);
}).catch(e => { console.error('TALK FAILED', e && e.stack || e); app.exit(1); });
