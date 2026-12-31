'use strict';
// A doubtful order in the real app, with an invented Claude that always reads it as an order:
// nothing starts before his yes, and a clear order still starts at once. Nothing is spent.
//   electron test/e2e/doubtful-orders.js <new empty folder>
const { app, BrowserWindow, safeStorage } = require('electron');
// A test machine has no keychain: an invented one, only here.
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('doubtful-orders.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: doubtful-orders.js <new empty folder>'); process.exit(2); }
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
  let reads = 0, expectedReads = 0;
  const Brain = require('../../renderer/brain'), understand = require('../../renderer/understand');
  Brain.claudeMessage = async ({ body }) => {
    const reading = body.system === understand.SYSTEM; if (reading) reads++;
    const to = await page('window.to');
    const t = reading ? JSON.stringify({ actions: [{ do: 'order_agent', what: 'pesquisar tênis de corrida', when: '', to }] }) : body.output_config.format ? JSON.stringify({ approved: true, feedback: 'Good.', blocked: 'none', asks: 'none', protects: 'none' }) : 'Invented delivery.';
    return { data: { stop_reason: 'end_turn', content: [{ type: 'text', text: t }] }, usage: { inputTokens: 10, outputTokens: 10 }, costUsd: 0.001 };
  };
  await page(`(async()=>{
    window.to='Scout';settings.writeMemory=true;settings.speakReplies=false;
    if(!await saveCredentials({anthropic:'sk-ant-invented-invented-invented'}))throw Error('key');
    if(JSON.stringify(settings.keys).includes('sk-ant'))throw Error('the window kept the key');
    await mnemonicCall('company-settings',{ceiling:50, dailyCeiling: 100});await refreshCompanyAgents();
  })()`);
  const count = () => page(`mnemonicCall('core-list').then(r=>r.missions.length)`), say = t => page(`ask(${JSON.stringify(t)}).then(()=>true)`), card = () => page('!!pendingConfirm');
  for (const t of ['Scout: será que você consegue pesquisar tênis?', 'Scout: pesquisa tênis, mas não agora por favor', 'Scout: pesquisa tênis se der tempo', 'Scout: pesquisa tênis só amanhã', 'Scout: pesquise tênis amanhã às 10', 'talvez o Scout pudesse pesquisar tênis', 'o Scout podia ver uns tênis, mas só quando eu confirmar']) {
    await say(t); assert.equal(reads, ++expectedReads, 'the invented Claude read it as an order: ' + t);
    assert.equal(await count(), 0, 'nothing started: ' + t); assert.equal(await card(), true, 'a card waits: ' + t);
    await say('não'); assert.equal(await card(), false); assert.equal(await count(), 0, 'a no starts nothing');
  }
  console.log('ok: a doubt or a delay waits on a card, even when the reading says it is an order');
  await say('Scout: pesquisa tênis se der tempo'); assert.equal(await card(), true); await say('sim'); await until(`mnemonicCall('core-list').then(r=>r.missions.length===1&&r.missions[0].to==='scout')`, 'the order after his yes');
  console.log('ok: his yes starts it, once');
  await page(`window.to='Scout: Editor'`); await say('vê com o pessoal uns tênis de corrida'); assert.equal(await count(), 1); assert.match(await page(`history.at(-1).content`), /Não achei esse agente|no agent by that name/); console.log('ok: two names start nothing, and he is asked who it is for');
  await page(`window.to='Scout'`); await say('vê com o scaut uns tênis de corrida'); assert.equal(await card(), false); assert.equal(await count(), 2); console.log('ok: a clear request, read by the AI, still starts at once');
  const before = reads; await say('Scout: pesquise o que fazer se chover na prova'); assert.equal(await count(), 3); assert.equal(reads, before); console.log('ok: a clear order needs no reading');
  assert.deepEqual(problems, []); console.log('DOUBTFUL ORDERS OK'); app.exit(0);
})().catch(e => { console.error('DOUBTFUL ORDERS FAILED', e && e.stack || e, problems); app.exit(1); });
