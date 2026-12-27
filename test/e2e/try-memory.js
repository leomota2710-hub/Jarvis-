'use strict';
// For a person to try by hand, at no cost: the weekly review, the versions and the bin in the
// real app, on a throwaway profile with invented memories and two invented vaults. The real
// memory, keys, vaults and profile are never opened. The questions are the Mac's own.
//   npm run memory:try                  everything available
//   npm run memory:try -- vault-away    the second vault is missing: nothing new may hold
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), away = process.argv.includes('vault-away');
for (const d of fs.readdirSync(os.tmpdir())) if (/^jarvis-memory-try-\w{6}$/.test(d)) try { fs.rmSync(path.join(os.tmpdir(), d), { recursive: true, force: true }); } catch {} // left by an earlier try
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-memory-try-'))), data = path.join(base, 'data'), vaults = ['vault-one', 'vault-two'].map(n => path.join(base, n));
fs.mkdirSync(data); for (const v of away ? vaults.slice(0, 1) : vaults) fs.mkdirSync(v);
fs.writeFileSync(path.join(data, 'vault-access.json'), JSON.stringify(vaults), { mode: 0o600 });
os.homedir = () => base; app.setPath('userData', data);
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
app.on('window-all-closed', () => app.exit(0)); // on the Mac too, where the app would stay open
(async () => {
  require('../../main.js'); await app.whenReady();
  // Invented memories, written before the window asks for any. This is the store of the throwaway folder.
  const store = require('../../mnemonic-store').createStore(data, () => new Date(), require('electron').safeStorage), L = store.ledger;
  for (const [text, kind] of [['Prefiro treinar na academia de manhã', 'personal'], ['Gosto de montanhas geladas', 'personal'], ['Pretendo aprender a remar', 'strategic']]) L.insert({ text, kind }, 'approved', 'manual');
  const row = L.list().find(r => /geladas/.test(r.text)); L.edit({ id: row.id, revision: row.revision, text: 'Gosto de montanhas verdes' });
  store.dispatch('preferences', { learn: true, context: true });
  for (const text of ['Prefiro treinar na academia de noite', 'Pretendo guardar dinheiro todo mês', 'Prefiro reuniões curtas', 'Gosto de girassol']) store.dispatch('suggest', { text });
  store.close();
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(x => setTimeout(x, 100));
  const win = BrowserWindow.getAllWindows()[0], page = js => win.webContents.executeJavaScript(js, true);
  if (win.webContents.isLoading()) await new Promise(x => win.webContents.once('did-finish-load', x));
  await page(`store.set('dailyBriefing',false);settings.vaultPath=${JSON.stringify(vaults[0])};settings.writeMemory=true;tellWriting();settings.speak=false;0`); await new Promise(x => setTimeout(x, 1500));
  await page(`addMsg('assistant','**TEST WINDOW.** Invented memories and vaults. Your own memory is not open, and nothing is spent.');renderMemoryPanel('en')`);
  console.log('READY: test window, invented data in ' + base);
})().catch(e => { console.error('TRY FAILED', e && e.stack || e); app.exit(1); });
