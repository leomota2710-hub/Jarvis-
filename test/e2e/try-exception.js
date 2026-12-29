'use strict';
// For a person to try by hand, at no cost: the real app on an empty throwaway profile, with an invented Claude.
// It never opens the real memory, keys or decisions. Close the window to end.
//   npm run agents:try
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
for (const d of fs.readdirSync(os.tmpdir())) if (/^jarvis-try-\w{6}$/.test(d)) try { fs.rmSync(path.join(os.tmpdir(), d), { recursive: true, force: true }); } catch {} // left by an earlier try
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-try-'));
fs.mkdirSync(path.join(base, 'data')); os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
global.fetch = async () => { throw Error('no network in this test'); }; // the main process reaches nothing either
require('../helpers/granted').yesToMoney(require('electron').dialog);
app.on('window-all-closed', () => app.exit(0)); // on the Mac too, where the app would stay open
(async () => {
  require('../../main.js'); await app.whenReady();
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(x => setTimeout(x, 100));
  const win = BrowserWindow.getAllWindows()[0], page = js => win.webContents.executeJavaScript(js, true);
  if (win.webContents.isLoading()) await new Promise(x => win.webContents.once('did-finish-load', x)); await new Promise(x => setTimeout(x, 1500));
  require('../../renderer/brain').claudeMessage = async ({ body }) => {
    const once = String(body.system).includes('One exception, confirmed'), firm = await page('window.held?.[0]?.firm'), t = body.output_config?.format
      ? JSON.stringify({ approved: true, feedback: 'Good.', blocked: 'none', asks: once ? 'none' : 'D1', protects: 'none' })
      : once ? 'INVENTED ANSWER. The script with the discount, for this order only. Your decision stays as it was.'
      : firm ? 'INVENTED ANSWER. You decided to keep no personal data of students online, because a small studio cannot protect it. Alternative: a paper register.'
      : 'INVENTED ANSWER. You decided no discounts on classes, because regular students felt cheated. Alternative: bring a friend for free.';
    return { data: { stop_reason: 'end_turn', content: [{ type: 'text', text: t }] }, usage: { inputTokens: 0, outputTokens: 0 }, costUsd: 0 };
  };
  await page(`(async()=>{
    const RULE='Decided 2026-03-02\\nNo discounts on classes\\nReason: Regular students felt cheated.',FIRM='Decided 2026-03-02\\nKeep no personal data of students online\\nReason: A small studio cannot protect it.';
    window.held=[];cortexNotes=async()=>window.held;
    settings.writeMemory=true; // the memory of this throwaway profile
    if(!await saveCredentials({anthropic:'sk-ant-invented-invented-invented'}))throw Error('key');
    speak=async()=>{};
    await mnemonicCall('company-settings',{ceiling:50, dailyCeiling: 100});
    const asked=async(n)=>{for(let i=0;i<100&&[...document.querySelectorAll('#messages .orderChoices button')].filter(b=>b.textContent==='Change the decision').length<n;i++)await new Promise(x=>setTimeout(x,200));};
    addMsg('assistant','**TEST WINDOW.** Invented studio, invented decisions, invented Claude. Nothing is spent and your memory is not open.');
    window.held=[{kind:'decision',id:'d2',revision:'r2',firm:true,text:FIRM}];await runOrder({type:'order',to:'builder',label:'Builder',goal:'Store the phone of each student online'},'en');await asked(1);
    window.held=[{kind:'decision',id:'d1',revision:'r1',firm:false,text:RULE}];await runOrder({type:'order',to:'writer',label:'Writer',goal:'Write a script that offers 50% off the class'},'en');await asked(2);
  })()`);
  console.log('READY');
})().catch(e => { console.error('TRY FAILED', e && e.stack || e); app.exit(1); });
