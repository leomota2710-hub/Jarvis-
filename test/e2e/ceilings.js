'use strict';
// The ceilings of the Company Card, typed and saved in the real screen, across real restarts.
// Invented values, no provider and no network.
//   node test/e2e/ceilings.js <new empty folder>   (opens Electron four times)

const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('ceilings.js')) + 1] || '');
const phase = process.env.JARVIS_CEILINGS_PHASE;

// The four runs are opened by plain Node, so test:app and a person start it the same way.
if (!phase) {
  const engine = typeof process.versions.electron === 'string' ? process.execPath : require('electron');
  const extra = process.platform === 'linux' ? ['--no-sandbox'] : [];
  if (fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: ceilings.js <new empty folder>'); process.exit(2); }
  fs.mkdirSync(path.join(base, 'data'), { recursive: true });
  // Each run loads the same harness as the scripts that test/e2e/run.js starts, and shows that it did.
  const HARNESS = path.join(__dirname, '..', 'helpers', 'harness.js');
  const pids = new Set();
  for (const n of ['1', '2', '3', '4']) {
    const r = spawnSync(engine, [...extra, HARNESS, __filename, base], { env: { ...process.env, JARVIS_CEILINGS_PHASE: n }, encoding: 'utf8', timeout: 90000 });
    process.stdout.write(r.stdout || '');
    const done = /PHASE DONE (\d+)/.exec(r.stdout || '');
    if (r.status !== 0 || !done || !/^harness: .* started$/m.test(r.stdout)) { console.error('CEILINGS FAILED in phase ' + n, r.stderr, r.error || ''); process.exit(1); }
    pids.add(done[1]);
  }
  assert.equal(pids.size, 4);
  console.log('CEILINGS OK'); process.exit(0);
}

const { app, BrowserWindow, safeStorage, dialog } = require('electron');
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 80000).unref?.();
let yes = false, asked = 0, during = null;
dialog.showMessageBox = async (...a) => { const money = /Raise the AI spending limit/.test(a.at(-1)?.message || ''); if (money) { asked++; if (during) await during(); } return { response: money && yes ? 1 : 0 }; };
global.fetch = async () => { throw Error('no network in this test'); };
require('../../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await wait(50);
  const win = BrowserWindow.getAllWindows()[0];
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  const page = async code => JSON.parse(await win.webContents.executeJavaScript(`(async()=>JSON.stringify((await (async()=>{${code}})()) ?? null))()`, true));
  const until = async (code, what) => { const end = Date.now() + 10000; while (!await page(code)) { if (Date.now() > end) throw Error('waited for ' + what); await wait(100); } };
  await wait(1200);
  await page(`await credentialsReady;`);
  const inputs = `[...document.querySelectorAll('.hqMoneyBox input')]`;
  const open = async () => { await page(`closePanel();await runAgents('en',{quiet:true,panel:true,tab:'card'})`); await until(`return ${inputs}.length===2`, 'the card'); };
  const shown = () => page(`return ${inputs}.map(i=>Number(i.value))`);
  const stored = () => page(`const s=(await mnemonicCall('company-get')).settings;return [s.ceiling,s.dailyCeiling]`);
  const status = () => page(`return document.querySelector('.hqStatus').textContent`);
  const save = async (month, day) => {
    await page(`const i=${inputs};i[0].value='${month}';i[1].value='${day}';document.querySelector('.hqStatus').textContent='';document.querySelector('.hqMoneyBox button').click()`);
    await until(`return /^Ceilings (NOT )?saved/.test(document.querySelector('.hqStatus').textContent)`, 'the answer to Save');
  };
  // The estimate is invented; nothing is sent. Blocked means no reservation at all.
  const paid = () => page(`const r=await mnemonicCall('company-task-start',{use:true,usd:0.01,ops:['speak']});return r.ok?'reserved':r.error`);
  await open();

  if (phase === '1') {
    assert.deepEqual(await stored(), [0, 0]); assert.equal(await paid(), 'blocked');
    await save('2.50', '0.40');
    assert.equal(asked, 1, 'raising a ceiling is asked on the Mac');
    assert.match(await status(), /Ceilings NOT saved\. .*Allow \/ Permitir.*US\$ 0\.00 a month, US\$ 0\.00 a day/);
    assert.deepEqual(await shown(), [0, 0], 'the screen does not keep what was not saved');
    assert.deepEqual(await stored(), [0, 0]); assert.equal(await paid(), 'blocked');
    console.log('ok: without his yes nothing is saved, the screen says so and paid use stays blocked');
    yes = true; await save('2.50', '0.40');
    assert.equal(await status(), 'Ceilings saved.');
    await open(); assert.deepEqual(await shown(), [2.5, 0.4]);
    console.log('ok: with his yes the ceilings are kept after leaving the card and coming back');
  }
  // Typed with the keyboard, so that the field itself decides what an unreadable entry is worth.
  const type = async (month, day) => {
    for (const [n, text] of [month, day].entries()) {
      await page(`const i=${inputs}[${n}];i.value='';i.focus()`);
      for (const c of text) win.webContents.sendInputEvent({ type: 'char', keyCode: c });
      await wait(150);
    }
    await page(`document.querySelector('.hqStatus').textContent='';document.querySelector('.hqMoneyBox button').click()`);
    await until(`return /^Ceilings (NOT )?saved/.test(document.querySelector('.hqStatus').textContent)`, 'the answer to Save');
  };
  const memory = async (box, on) => {
    await page(`closePanel();$('#settingsBtn').click()`); await wait(500);
    await page(`$('#${box}').checked=${on};$('#saveSettings').click()`); await wait(700);
    assert.equal(await page(`return settings.${box}`), on);
  };
  // The gate between the card and the main process, called as the card calls it.
  const hook = () => page(`if(!window.hqCall){const mount=JarvisHQ.mount;JarvisHQ.mount=(el,o)=>{window.hqCall=o.call;return mount(el,o)};}`);
  const card = () => page(`const r=await mnemonicCall('company-get');return {settings:r.settings,items:r.items}`);
  const PAIR = `{ceiling:2.5,dailyCeiling:0.4}`;

  if (phase === '2') {
    assert.deepEqual(await stored(), [2.5, 0.4]); assert.deepEqual(await shown(), [2.5, 0.4]); assert.equal(asked, 0);
    console.log('ok: a complete restart keeps the ceilings');
    for (const [month, day] of [['', '0.40'], ['2.50', ''], ['1e', '0.40'], ['2.50', '-1'], ['5000', '0.40'], ['2.555', '0.40']]) {
      await type(month, day);
      assert.match(await status(), /Ceilings NOT saved\. Fill both fields.*type 0\. .*US\$ 2\.50 a month, US\$ 0\.40 a day/, `typed ${month} / ${day}`);
      assert.deepEqual(await shown(), [2.5, 0.4]); assert.deepEqual(await stored(), [2.5, 0.4]);
    }
    assert.equal(asked, 0);
    console.log('ok: an empty, unreadable, negative, too large or too fine entry saves nothing and is explained');
    // Something lowers the limits while the question is open, and then he says no.
    during = () => page(`return mnemonicCall('company-settings',{ceiling:1,dailyCeiling:0.2})`);
    await save('9', '0.40'); during = null;
    assert.match(await status(), /NOT saved\. .*US\$ 1\.00 a month, US\$ 0\.20 a day/); assert.deepEqual(await shown(), [1, 0.2]);
    console.log('ok: after a refusal the screen shows what is in force now, not what it showed before');
    await page(`window.realCall=mnemonicCall;mnemonicCall=async(a,p)=>a==='company-get'?{ok:false}:realCall(a,p)`);
    await save('9', '0.40');
    assert.match(await status(), /NOT saved\..*could not be confirmed/); assert.doesNotMatch(await status(), /Still in force/);
    assert.deepEqual(await page(`return ${inputs}.map(i=>i.value)`), ['', '']);
    await page(`mnemonicCall=realCall`); assert.deepEqual(await stored(), [1, 0.2]);
    console.log('ok: when the limits cannot be read, none is stated');
    // While that one read is still out: the screen asks to be refreshed, the button is pressed again and the limits change.
    await page(`window.sent=[];window.gets=0;window.realCall=mnemonicCall;window.gate=new Promise(r=>window.release=r);
      mnemonicCall=async(a,p)=>{if(a==='company-settings')sent.push(p);if(a!=='company-get')return realCall(a,p);gets++;const r=await realCall(a,p);await gate;return r;}`);
    await page(`const i=${inputs};i[0].value='9';i[1].value='0.40';document.querySelector('.hqMoneyBox button').click()`);
    await until('return gets===1', 'the read after the refusal');
    await page(`void hqView.refresh();document.querySelector('.hqMoneyBox button').click();await realCall('company-settings',{ceiling:0.5,dailyCeiling:0.1})`); await wait(300);
    assert.equal(await page('return gets'), 1, 'no other read while the screen is put right'); assert.equal(await page('return sent.length'), 1, 'the second press sends nothing');
    await page('release()');
    await until(`return /US\\$ 0\\.50 a month, US\\$ 0\\.10 a day/.test(document.querySelector('.hqStatus').textContent)`, 'the warning to follow the newer read');
    assert.deepEqual(await shown(), [0.5, 0.1]);
    console.log('ok: fields and warning come from the same read, and follow the next one together');
    await page(`mnemonicCall=async(a,p)=>a==='company-get'?{ok:false}:realCall(a,p);await hqView.refresh()`);
    await until(`return /could not be confirmed/.test(document.querySelector('.hqStatus').textContent)`, 'the warning after a failed read');
    assert.doesNotMatch(await status(), /Still in force/); await page('mnemonicCall=realCall');
    console.log('ok: a later read that fails takes the figures out of the warning');
    await memory('writeMemory', false); await open();
    yes = true; await save('2.50', '0.40'); yes = false;
    assert.equal(await status(), 'Ceilings saved.'); assert.equal(asked, 4, 'raising is still asked on the Mac');
    console.log('ok: with memory writing off in Settings, a raise is asked and saved');
  }
  if (phase === '3') {
    assert.equal(await page('return settings.writeMemory'), false);
    assert.deepEqual(await stored(), [2.5, 0.4]); assert.deepEqual(await shown(), [2.5, 0.4]);
    console.log('ok: ceilings saved with memory writing off survive a complete restart');
    await save('9', '0.40'); assert.equal(asked, 1);
    assert.match(await status(), /NOT saved\. .*Allow \/ Permitir.*US\$ 2\.50 a month/); assert.deepEqual(await stored(), [2.5, 0.4]);
    console.log('ok: with memory writing off, a refused raise saves nothing');
    await hook(); await open();
    const before = await card();
    const refused = async (action, payload) => assert.deepEqual(await page(`return hqCall('${action}',${payload})`), { ok: false, error: 'off' }, action + ' ' + payload);
    for (const payload of [`{}`, `undefined`, `null`, `[]`, `{ceiling:1}`, `{dailyCeiling:0.1}`, `{ceiling:1,dailyCeiling:'0.1'}`, `{ceiling:1,dailyCeiling:NaN}`, `{ceiling:-1,dailyCeiling:0}`,
      `{ceiling:1001,dailyCeiling:0}`, `{ceiling:1,dailyCeiling:0.1,manual:'INVENTED'}`, `{ceiling:1,paused:true}`, `{enabled:true}`, `{projects:false}`, `{paused:true}`, `{stepwise:true}`, `{manual:'INVENTED'}`, `{business:{offer:'INVENTED'}}`,
      `Object.assign(Object.create({manual:'INVENTED'}),${PAIR})`, `Object.defineProperty(${PAIR},'manual',{value:'INVENTED'})`]) await refused('company-settings', payload);
    await refused('company-item-save', `{kind:'priority',scope:'all',text:'INVENTED'}`); await refused('company-item-remove', `{id:'invented'}`);
    // A hidden property is dropped by the copy made for the main process, which would get an empty or partial order.
    await page(`window.sent=[];window.realCall=mnemonicCall;mnemonicCall=async(a,p)=>{if(a==='company-settings')sent.push(p);return realCall(a,p)}`);
    await refused('company-settings', `Object.defineProperties({},{ceiling:{value:1},dailyCeiling:{value:0.1}})`);
    await refused('company-settings', `Object.defineProperty({ceiling:1},'dailyCeiling',{value:0.1})`);
    assert.equal(await page('return sent.length'), 0, 'nothing empty or partial reaches the main process');
    assert.deepEqual(await page(`const p=${PAIR};const r=await hqCall('company-settings',p);return [r.ok,sent.length,sent[0]!==p,sent[0]]`), [true, 1, true, { ceiling: 2.5, dailyCeiling: 0.4 }]);
    await page('mnemonicCall=realCall');
    assert.deepEqual(await card(), before);
    console.log('ok: with memory writing off, only the complete pair gets through; nothing else of the card changes');
    await page(`showcaseState={...showcaseState,active:true}`); await refused('company-settings', PAIR); await page(`showcaseState={...showcaseState,active:false}`);
    await memory('useVault', false); await refused('company-settings', PAIR); await memory('useVault', true);
    assert.deepEqual(await card(), before);
    console.log('ok: in presentation mode or with vault reading off, not even the pair is saved');
    await open(); await save('0', '0');
    assert.equal(await status(), 'Ceilings saved.'); assert.equal(asked, 1, 'lowering needs no question');
    assert.equal(await paid(), 'blocked');
  }
  if (phase === '4') {
    assert.deepEqual(await stored(), [0, 0]); assert.deepEqual(await shown(), [0, 0]); assert.equal(await paid(), 'blocked');
    console.log('ok: zero is still zero after a restart, and it blocks paid use');
  }
  console.log('PHASE DONE ' + process.pid); app.quit();
}).catch(e => { console.error(e); app.exit(1); });
