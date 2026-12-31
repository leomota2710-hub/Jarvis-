'use strict';
// An order that goes against a decision, in the real app with an invented Claude: it stops and asks,
// waits, and only the button that says so allows one exception. Nothing is spent.
//   electron test/e2e/exception.js <new empty folder>
const { app, BrowserWindow, safeStorage } = require('electron');
// A test machine has no keychain: an invented one, only here.
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('exception.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: exception.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); require('node:os').homedir = () => base; app.setPath('userData', path.join(base, 'data'));
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
setTimeout(() => { console.error('TIMEOUT'); app.exit(1); }, 90000);
const problems = []; app.on('web-contents-created', (_e, wc) => wc.on('console-message', d => { if (d.level === 'error' && !/ERR_|Failed to load|net::/.test(d.message)) problems.push(d.message); }));
(async () => {
  require('../helpers/granted').yesToMoney(require('electron').dialog);
require('../../main.js'); await app.whenReady();
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(x => setTimeout(x, 100));
  const win = BrowserWindow.getAllWindows()[0], page = js => win.webContents.executeJavaScript(js, true), wait = ms => new Promise(x => setTimeout(x, ms));
  if (win.webContents.isLoading()) await new Promise(x => win.webContents.once('did-finish-load', x)); await wait(1500);
  const until = async (js, what) => { for (let i = 0; i < 60; i++) { if (await page(js)) return; await wait(200); } throw Error('never: ' + what); };
  const sent = [];
  require('../../renderer/brain').claudeMessage = async ({ body }) => {
    sent.push(body);
    const once = body.system.includes('One exception, confirmed'), t = body.output_config.format
      ? JSON.stringify({ approved: true, feedback: 'Good.', blocked: 'none', asks: once ? 'none' : 'D1', protects: 'none' }) : once ? 'EXCEPTIONMARK script' : 'QUESTIONMARK you decided no discounts. Alternative: bring a friend.';
    return { data: { stop_reason: 'end_turn', content: [{ type: 'text', text: t }] }, usage: { inputTokens: 10, outputTokens: 10 }, costUsd: 0.001 };
  };
  await page(`(async()=>{
    window.RULE='Decided 2026-03-02\\nNo discounts on classes\\nReason: Regular students felt cheated.';
    settings.writeMemory=true;
    if(!await saveCredentials({anthropic:'sk-ant-invented-invented-invented'}))throw Error('key');
    if(JSON.stringify(settings.keys).includes('sk-ant'))throw Error('the window kept the key');
    window.FIRM='Decided 2026-03-02\\nKeep no personal data of students online\\nReason: A small studio cannot protect it.';window.held=[{kind:'decision',id:'d1',revision:'r1',firm:false,text:RULE}];cortexNotes=async()=>held;
    await mnemonicCall('company-settings',{ceiling:50, dailyCeiling: 100});
  })()`);
  const said = `document.querySelector('#messages').textContent`, list = `mnemonicCall('core-list')`, press = t => page(`(()=>{const b=[...document.querySelectorAll('#messages .orderChoices button')].filter(b=>b.textContent===${JSON.stringify(t)}).at(-1);if(!b)throw Error('no button');b.click();})()`);
  await page(`runOrder({type:'order',to:'writer',label:'Writer',goal:'Write a script that offers 50% off the class'},'en')`);
  await until(said + `.includes('QUESTIONMARK')&&document.querySelectorAll('#messages .orderChoices button').length>=4`, 'the question');
  assert.deepEqual(await page(`[...document.querySelectorAll('#messages .orderChoices button')].slice(-3).map(b=>b.textContent)`), ['Keep the decision', 'Exception for this order only', 'Change the decision']); console.log('ok: it asks, with the three choices');
  if (process.env.SHOT) { win.setSize(1280, 900); await wait(500); fs.writeFileSync(process.env.SHOT, (await win.webContents.capturePage()).toPNG()); }
  // Silence, and words that are not a yes to the exception.
  const n = sent.length; await wait(1500); assert.equal(sent.length, n, 'no answer, no work');
  assert.deepEqual(await page(`readOrder('do it anyway')`), { type: 'answer', answer: 'unclear' }); await page(`answerQuestion('unclear')`); await wait(400); assert.equal(sent.length, n); assert.match(await page(said), /plain words/); console.log('ok: silence and "do it anyway" prepare nothing');
  await press('Change the decision'); await wait(300); assert.equal(await page(`document.querySelector('#input').value`), 'Decision: '); assert.equal(sent.length, n); await page(`document.querySelector('#input').value=''`); console.log('ok: changing it goes through the record of decisions');
  const m = (await page(list)).missions[0]; assert.ok(m.against);
  await page(`openQuestion={mission:${JSON.stringify(m)},at:Date.now()};answerQuestion('exception')`); await until(said + `.includes('EXCEPTIONMARK')`, 'the exception');
  const all = (await page(list)).missions; assert.equal(all.length, 2); assert.deepEqual([all[0].goal, all[0].exception.from, all[0].status], [m.goal, m.id, 'done']); console.log('ok: one exception, for that order');
  await page(`runOrder({type:'order',to:'writer',label:'Writer',goal:'Write a script that offers 50% off the class',exception:${JSON.stringify(m.id)}},'en').then(r=>window.again=r)`); assert.match(await page('again.line'), /already used or no longer holds/); console.log('ok: it does not hold twice');
  // A mission deleted from the history gives nothing back.
  await page(`mnemonicCall('core-mission-remove',{id:${JSON.stringify(all[0].id)}}).then(()=>runOrder({type:'order',to:'writer',label:'Writer',goal:'x',exception:${JSON.stringify(m.id)}},'en')).then(r=>window.again=r)`); assert.match(await page('again.line'), /already used/); console.log('ok: nor after the mission is deleted');
  // A decision that protects privacy: no button, and the words do not open one either.
  await page(`held=[{kind:'decision',id:'d2',revision:'r2',firm:true,text:FIRM}];runOrder({type:'order',to:'builder',label:'Builder',goal:'Store the phone of each student online'},'en')`);
  await until(`[...document.querySelectorAll('#messages .orderChoices')].at(-1)?.textContent==='Keep the decisionChange the decision'`, 'the two choices'); const n2 = sent.length;
  await page(`answerQuestion('exception')`); await wait(400); assert.equal(sent.length, n2); assert.match(await page(said), /admits no exception/); console.log('ok: a decision about privacy has no exception');
  assert.deepEqual(problems, []); console.log('EXCEPTION OK'); app.exit(0);
})().catch(e => { console.error('EXCEPTION FAILED', e && e.stack || e, problems); app.exit(1); });
