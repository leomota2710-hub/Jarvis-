'use strict';
// The ceilings of the Company Card, typed and saved in the real screen, across real restarts.
// Invented values, no provider and no network.
//   node test/e2e/ceilings.js <new empty folder>   (opens Electron three times)

const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('ceilings.js')) + 1] || '');
const phase = process.env.JARVIS_CEILINGS_PHASE;

// The three runs are opened by plain Node, so test:app and a person start it the same way.
if (!phase) {
  const engine = typeof process.versions.electron === 'string' ? process.execPath : require('electron');
  const extra = process.platform === 'linux' ? ['--no-sandbox'] : [];
  if (fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: ceilings.js <new empty folder>'); process.exit(2); }
  fs.mkdirSync(path.join(base, 'data'), { recursive: true });
  const pids = new Set();
  for (const n of ['1', '2', '3']) {
    const r = spawnSync(engine, [...extra, __filename, base], { env: { ...process.env, JARVIS_CEILINGS_PHASE: n }, encoding: 'utf8', timeout: 70000 });
    process.stdout.write(r.stdout || '');
    const done = /PHASE DONE (\d+)/.exec(r.stdout || '');
    if (r.status !== 0 || !done) { console.error('CEILINGS FAILED in phase ' + n, r.stderr, r.error || ''); process.exit(1); }
    pids.add(done[1]);
  }
  assert.equal(pids.size, 3);
  console.log('CEILINGS OK'); process.exit(0);
}

const { app, BrowserWindow, safeStorage, dialog } = require('electron');
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 60000).unref?.();
let yes = false, asked = 0;
dialog.showMessageBox = async (...a) => { const money = /Raise the AI spending limit/.test(a.at(-1)?.message || ''); if (money) asked++; return { response: money && yes ? 1 : 0 }; };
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
    await until(`return !!document.querySelector('.hqStatus').textContent`, 'the answer to Save');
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
  if (phase === '2') {
    assert.deepEqual(await stored(), [2.5, 0.4]); assert.deepEqual(await shown(), [2.5, 0.4]); assert.equal(asked, 0);
    console.log('ok: a complete restart keeps the ceilings');
    for (const [month, day] of [['', '0.40'], ['2.50', ''], ['abc', '0.40']]) {
      await save(month, day);
      assert.match(await status(), /Ceilings NOT saved\. Fill both fields.*type 0\. .*US\$ 2\.50 a month, US\$ 0\.40 a day/);
      assert.deepEqual(await shown(), [2.5, 0.4]); assert.deepEqual(await stored(), [2.5, 0.4]);
    }
    console.log('ok: an empty or unreadable field saves nothing');
    // Turning memory off is about what JARVIS writes down, not about his spending limits.
    await page(`settings.writeMemory=false;`); await open();
    await save('0', '0'); assert.equal(await status(), 'Ceilings saved.', 'memory writing off: lowering');
    yes = true; await save('2.50', '0.40'); assert.equal(await status(), 'Ceilings saved.', 'memory writing off: raising');
    assert.deepEqual(await stored(), [2.5, 0.4]); assert.equal(asked, 1, 'raising is still asked on the Mac'); yes = false; asked = 0;
    await page(`settings.writeMemory=true;`); await open();
    console.log('ok: with memory writing off the ceilings still save, and raising is still asked');
    await save('0', '0');
    assert.equal(await status(), 'Ceilings saved.'); assert.equal(asked, 0, 'lowering needs no question');
    assert.equal(await paid(), 'blocked');
  }
  if (phase === '3') {
    assert.deepEqual(await stored(), [0, 0]); assert.deepEqual(await shown(), [0, 0]); assert.equal(await paid(), 'blocked');
    console.log('ok: zero is still zero after a restart, and it blocks paid use');
  }
  console.log('PHASE DONE ' + process.pid); app.quit();
}).catch(e => { console.error(e); app.exit(1); });
