'use strict';
// Mini view (280 x 360) at screen densities 1 and 2: Talk, Full and the Talk notice stay inside the window and can be
// reached, also after going back and forth, and the space behind the other views is still there.
// Invented key and limits; nothing goes to the network and nothing is spent.
//   electron test/e2e/mini.js <new empty folder>
const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('mini.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: mini.js <new empty folder>'); process.exit(2); }
const data = path.join(base, 'data');
fs.mkdirSync(data, { recursive: true }); os.homedir = () => base; app.setPath('userData', data);
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 120000).unref?.();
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
  const wait = ms => new Promise(r => setTimeout(r, ms));
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await page('JarvisAwaken.done.then(()=>true)'); // the first-open-of-the-day animation hides the Talk row
  await wait(1500);
  await page(`(async()=>{lastLang='pt';speak=async()=>{};window.confirm=()=>false;
    if(!await saveCredentials({openai:'sk-invented-openai-key-000001'}))throw Error('key');})()`);
  ipcMain.removeHandler('mic:request'); ipcMain.handle('mic:request', () => ({ ok: false, status: 'denied', appName: 'Jarvis' }));
  await page(`mnemonicCall('company-settings',{ceiling:50,dailyCeiling:100})`);
  const denied = (await page(`JarvisVoice.micDeniedMessage('denied','Jarvis')`)).slice(0, 25);
  win.setMenuBarVisibility(false); // Linux draws the menu inside the 360 px; on the Mac it is outside the window
  win.webContents.debugger.attach('1.3');

  // What can be tapped or read: wholly inside the window, and nothing lies on top of its middle.
  const reach = () => page(`(()=>{const at=id=>{const e=document.querySelector(id),r=e.getBoundingClientRect(),
      top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return {inside:r.width>0&&r.height>0&&r.top>=0&&r.left>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1,hit:!!top&&(e===top||e.contains(top)),box:[r.left,r.top,r.width,r.height].map(Math.round)};};
    const s=document.querySelector('#space');
    return {dpr:devicePixelRatio,mini:document.body.classList.contains('mini'),talk:at('#talkBtn'),full:at('#miniExpandBtn'),notice:at('#talkNotice'),
      text:document.querySelector('#talkNotice').textContent,space:getComputedStyle(s).display,canvas:[s.width,s.height]};})()`);
  const room = () => page(`(()=>{const s=document.querySelector('#space'),c=s.parentElement.getBoundingClientRect(),r=s.getBoundingClientRect(),g=getComputedStyle(s);
    return {mini:document.body.classList.contains('mini'),display:g.display,position:g.position,fills:Math.abs(r.width-c.width)<=2&&Math.abs(r.height-c.height)<=2,
      avatar:['#orbWrap','#particleCanvas','#orb','#blackHoleArt','#horizonOrbit'].map(id=>getComputedStyle(document.querySelector(id)).display).join()};})()`);
  let avatar; // how the avatar is drawn at home before the first visit to Mini
  const home = async where => {
    await page(`setEclipse(false);setCommandView('home');true`); await wait(500);
    const r = await room();
    avatar = avatar || r.avatar;
    assert.deepEqual([r.mini, r.display, r.position, r.fills, r.avatar], [false, 'block', 'absolute', true, avatar], where + ' ' + JSON.stringify(r));
  };

  for (const density of [1, 2]) {
    await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: density, mobile: false });
    await home(`${density}x before mini`);
    for (const round of [1, 2]) {
      const where = `${density}x round ${round}`;
      // From Home the first time, from Full view the second.
      await page(`setEclipse(${round === 2});true`); await wait(300);
      // Two different notices: the paused live voice, then a microphone the Mac refuses.
      await page(`(async()=>{await setMiniMode(true);settings.realtimeVoice=${round === 1};document.querySelector('#talkBtn').click();})()`);
      await wait(1500); // long enough for a growing canvas to push the controls away
      const first = await reach(); await wait(700); const later = await reach();
      const { width, height } = win.getBounds();
      assert.deepEqual([width, height], [280, 360], where + ' window');
      assert.equal(later.dpr, density, where + ' density');
      assert.equal(later.mini, true, where);
      assert.ok(round === 1 ? /ao vivo paga está pausada/.test(later.text) : later.text.startsWith(denied), where + ' notice: ' + later.text);
      for (const id of ['talk', 'full', 'notice']) assert.deepEqual([later[id].inside, later[id].hit], [true, true], `${where} ${id} ${JSON.stringify(later[id])}`);
      assert.deepEqual([later.space, later.canvas], ['none', first.canvas], where + ' space behind');
      if (process.env.MINI_SHOTS) fs.writeFileSync(path.join(process.env.MINI_SHOTS, `mini-${density}x-${round}.png`), (await win.webContents.capturePage()).toPNG());
      console.log(`ok: ${where}: Talk, Full and the notice are reachable in 280 x 360`);
      // The Full button itself brings the big window back.
      await page(`document.querySelector('#miniExpandBtn').click();true`); await wait(800);
      await home(where + ' back from mini'); console.log(`ok: ${where}: the space and the avatar are back`);
    }
  }
  assert.equal(openai, 0); console.log('ok: nothing was asked of OpenAI');
  console.log('MINI OK'); app.exit(0);
}).catch(e => { console.error('MINI FAILED', e && e.stack || e); app.exit(1); });
