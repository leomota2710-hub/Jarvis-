'use strict';
// The real app inside the real Electron, with made-up data in a folder of its
// own. Written to prove an engine update: one version saves, another one reads.
//   electron test/e2e/engine.js <new empty folder> write|read [screenshot.png]
// Never point it at the folder the app uses every day: it writes test data.
const { app, clipboard, Notification, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const args = process.argv.slice(process.argv.findIndex(a => a.endsWith('engine.js')) + 1);
const [folder, phase, shot] = args;
// The real place, links followed, so a link cannot lead to the folder of every day.
const place = p => { const full = path.resolve(p); try { return fs.realpathSync(full); } catch { const up = path.dirname(full); return up === full ? full : path.join(place(up), path.basename(full)); } };
const data = place(String(folder || '')), own = [app.getPath('userData'), path.join(app.getPath('appData'), 'jarvis')].map(place);
const inside = own.some(o => data === o || data.startsWith(o + path.sep) || o.startsWith(data + path.sep));
if (!folder || !['write', 'read'].includes(phase) || inside) { console.error('usage: engine.js <folder> write|read'); process.exit(2); }
if (phase === 'write' && fs.existsSync(data) && fs.readdirSync(data).length) { console.error('the folder must be new'); process.exit(2); }
fs.mkdirSync(data, { recursive: true }); app.setName('jarvis-engine-test'); app.setPath('userData', data);
const problems = [];
const said = Date.now(), note = (...a) => console.log('at ' + ((Date.now() - said) / 1000).toFixed(1) + ' s:', ...a);
// Says where it stopped: loading, or a window that no longer answers.
const limit = setTimeout(async () => {
  const c = BrowserWindow.getAllWindows()[0]?.webContents;
  note('TIMEOUT', c && { loading: c.isLoading(), waiting: c.isWaitingForResponse(), crashed: c.isCrashed(), url: c.getURL().split('/').pop() });
  const code = `JSON.stringify({ready:document.readyState,open:[...document.querySelectorAll('script[src],link[href],img[src],video[src],audio[src]')].map(e=>e.src||e.href).filter(u=>!performance.getEntriesByName(u).length).map(u=>u.split('/').pop()).slice(0,20)})`;
  note(await Promise.race([c?.executeJavaScript(code).catch(String), new Promise(r => setTimeout(() => r('the window does not answer'), 5000))]));
  app.exit(3);
}, 90000);
app.on('child-process-gone', (_e, d) => note('process gone', d.type, d.reason));
app.on('web-contents-created', (_e, c) => {
  for (const name of ['dom-ready', 'did-finish-load', 'did-fail-load', 'did-stop-loading', 'render-process-gone', 'unresponsive']) c.on(name, (_x, a, b) => note(name, a && a.reason || a || '', typeof b === 'string' ? b : ''));
});
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', (a, level, message) => {
  const bad = a && a.level ? a.level === 'error' : level === 3, text = a && a.message || message;
  if (bad && !/net::ERR|Failed to load resource/i.test(text)) problems.push(text);
}));
// The app answers only 'unavailable' when the memory channel throws. Says why, and changes nothing else.
const threw = (where, err) => note('memory channel threw in', where, err && err.code || '', err && err.stack || err);
const says = (where, make) => (...a) => { try { return make(...a); } catch (err) { threw(where, err); throw err; } };
const privacy = require('../../guard/privacy'); privacy.createPrivacy = says('createPrivacy', privacy.createPrivacy);
const egress = require('../../guard/egress'), createEgress = says('createEgress', egress.createEgress);
egress.createEgress = options => {
  const made = createEgress(options), dispatch = made.dispatch;
  made.dispatch = async (action, payload) => {
    try { return await dispatch(action, payload); }
    catch (err) { if (action === 'list') threw('list', err); throw err; }
  };
  return made;
};
require('../../main.js');
const FAKE = { openai: 'sk-test-not-a-real-key', anthropic: 'not-a-real-key-either' }, NOTE = 'Prefiro testar com dados inventados';
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  // Linux without a key store refuses to keep keys, by design. The Mac must keep them.
  const vault = process.platform === 'darwin' || (await page('jarvisAPI.diagnostics()')).secureStorage;
  const report = { keys: vault ? 'checked' : 'NOT CHECKED: no key store here', phase, electron: process.versions.electron, node: process.versions.node, os: process.getSystemVersion(), arch: process.arch };
  if (phase === 'write') {
    if (vault) { const saved = await page(`jarvisAPI.saveCredentials(${JSON.stringify(FAKE)})`); assert.ok(saved && saved.ok === true && saved.values === undefined && saved.configured.openai === true, 'keys saved'); assert.equal(JSON.stringify(saved).includes(FAKE.openai), false); }
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Shift' }); await new Promise(r => setTimeout(r, 100)); // an approved memory needs a person
    assert.equal((await page(`jarvisAPI.mnemonic('add',{kind:'personal',text:${JSON.stringify(NOTE)}})`)).ok, true, 'memory saved');
    await page(`localStorage.setItem('jarvis.engineTest', JSON.stringify({event:'invented'}))`);
  }
  const keys = vault && await page('jarvisAPI.loadCredentials()');
  console.log('step: keys'); if (vault) assert.ok(keys.ok && keys.configured.openai === true && keys.configured.anthropic === true && keys.values === undefined, 'keys stay in the main process: ' + JSON.stringify({ ok: keys.ok, exists: keys.exists }));
  console.log('step: memory'); const kept = await page(`jarvisAPI.mnemonic('list')`);
  assert.ok(kept?.ok === true && Array.isArray(kept.rows), 'memory list: ' + JSON.stringify({ ok: kept?.ok, error: kept?.error }));
  assert.deepEqual(kept.rows.map(r => r.text), [NOTE], 'memory readable');
  assert.equal(await page(`JSON.parse(localStorage.getItem('jarvis.engineTest')||'{}').event`), 'invented', 'window storage readable');
  const backup = await page(`jarvisAPI.mnemonic('backup-status')`);
  if (vault) assert.equal(backup.failed, false, 'daily copy did not fail'); report.backup = { count: backup.count, encrypted: backup.encrypted };
  console.log('step: clipboard'); await clipboard.writeText('texto da área'); assert.equal((await page('jarvisAPI.readClipboard()')).text, 'texto da área', 'clipboard');
  assert.deepEqual(await page('jarvisAPI.wake.start({sensitivity:"normal"})'), { ok: true }, 'wake word process'); await page('jarvisAPI.wake.stop()');
  report.webgl = await page(`!!document.createElement('canvas').getContext('webgl')`);
  report.microphoneAllowed = await page(`navigator.permissions.query({name:'microphone'}).then(p=>p.state)`);
  report.version = await page(`document.querySelector('.buildVersion').textContent`);
  const d = await page('jarvisAPI.diagnostics()'); report.secureStorage = d.secureStorage;
  console.log('step: notification'); report.notification = await new Promise(done => {
    if (!Notification.isSupported()) return done('unsupported');
    const n = new Notification({ title: 'JARVIS', body: 'Teste' }); n.on('show', () => done('shown by Electron')); n.on('failed', (_e, why) => done('failed: ' + why)); setTimeout(() => done('no answer in 8 s'), 8000); n.show();
  });
  await new Promise(r => setTimeout(r, 4000));
  if (shot) fs.writeFileSync(shot, (await win.webContents.capturePage()).toPNG());
  report.windowErrors = problems; console.log(JSON.stringify(report, null, 1)); assert.deepEqual(problems, [], 'no errors in the window');
  console.log('ENGINE OK'); clearTimeout(limit); app.quit(); setTimeout(() => app.exit(0), 5000).unref?.();
}).catch(err => { console.error('ENGINE FAILED', err && err.stack || err, problems); app.exit(1); });
