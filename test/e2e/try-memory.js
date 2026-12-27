'use strict';
// For a person to try by hand, at no cost: the weekly review, the versions and the bin in the
// real app, on a throwaway profile with invented memories and two invented vaults. The real
// memory, keys, vaults and profile are never opened. The questions are the Mac's own.
//   npm run memory:try                  everything available
//   npm run memory:try -- vault-away    the second vault is missing: nothing new may hold
const { app, BrowserWindow, dialog, safeStorage } = require('electron');
const fs = require('node:fs'), os = require('node:os'), crypto = require('node:crypto'), path = require('node:path'), away = process.argv.includes('vault-away');
for (const d of fs.readdirSync(os.tmpdir())) if (/^jarvis-memory-try-\w{6}$/.test(d)) try { fs.rmSync(path.join(os.tmpdir(), d), { recursive: true, force: true }); } catch {} // left by an earlier try
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-memory-try-'))), data = path.join(base, 'data'), vaults = ['vault-one', 'vault-two'].map(n => path.join(base, n));
fs.mkdirSync(data); for (const v of away ? vaults.slice(0, 1) : vaults) fs.mkdirSync(v);
fs.writeFileSync(path.join(data, 'vault-access.json'), JSON.stringify(vaults), { mode: 0o600 });
os.homedir = () => base; app.setPath('userData', data); app.setPath('documents', base); // a recovered copy goes to the throwaway folder too
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
app.on('window-all-closed', () => app.exit(0)); // on the Mac too, where the app would stay open
const open = now => require('../../mnemonic-store').createStore(data, now, safeStorage), said = [];
// Invented memories, written yesterday, before the app opens its memory: so today's encrypted copy holds them all.
function seed() {
  const store = open(() => new Date(Date.now() - 86400000)), L = store.ledger;
  for (const [text, kind] of [['Prefiro treinar na academia de manhã', 'personal'], ['Gosto de montanhas geladas', 'personal'], ['Pretendo aprender a remar', 'strategic']]) L.insert({ text, kind }, 'approved', 'manual');
  const row = L.list().find(r => /geladas/.test(r.text)); L.edit({ id: row.id, revision: row.revision, text: 'Gosto de montanhas verdes' });
  store.dispatch('preferences', { learn: true, context: true });
  for (const text of ['Prefiro treinar na academia de noite', 'Pretendo guardar dinheiro todo mês', 'Prefiro reuniões curtas', 'Gosto de girassol']) store.dispatch('suggest', { text });
  for (const r of L.list()) for (const v of L.history(r.id).rows) said.push([r.id, v.text]);
  store.close(); open(() => new Date()).close();
}
// The recovered copy is opened here and checked, because nobody can read a .sqlite file by eye.
const copies = path.join(data, 'mnemosyne', 'backups'), prints = () => fs.readdirSync(copies).sort().map(f => f + crypto.createHash('sha256').update(fs.readFileSync(path.join(copies, f))).digest('hex')).join();
const save = dialog.showSaveDialog.bind(dialog);
dialog.showSaveDialog = async (...a) => {
  const before = prints(), pick = await save(...a);
  if (!pick.canceled && /\.sqlite$/.test(pick.filePath)) setTimeout(() => report(pick.filePath, before), 1500);
  return pick;
};
function check(file, before) {
  const { DatabaseSync } = require('node:sqlite'), erased = new Set(JSON.parse(fs.existsSync(path.join(data, 'mnemosyne', 'erased.json')) ? fs.readFileSync(path.join(data, 'mnemosyne', 'erased.json'), 'utf8') : '{"rows":[]}').rows.map(r => r.id));
  const db = new DatabaseSync(file, { readOnly: true }); let texts; try { texts = db.prepare('SELECT text FROM memories').all().map(r => r.text); } finally { db.close(); }
  const raw = fs.readFileSync(file), gone = said.filter(([id]) => erased.has(id)).map(([, t]) => t);
  return { recovered: texts.length, erased: erased.size, back: gone.filter(t => raw.includes(t)).length, untouched: prints() === before };
}
function report(file, before) {
  let r; try { r = check(file, before); } catch (e) { r = { failed: e.message }; }
  const ok = !r.failed && r.recovered > 0 && !r.back && r.untouched;
  console.log('RECOVERY ' + (ok ? 'OK ' : 'FAILED ') + JSON.stringify(r));
  return dialog.showMessageBox({ type: ok ? 'info' : 'error', message: ok ? 'Teste da cópia: passou' : 'Teste da cópia: FALHOU', detail: r.failed ? 'A cópia recuperada não abriu.' :
    `Memórias recuperadas: ${r.recovered}\nApagadas para sempre: ${r.erased}\nTextos apagados que voltaram: ${r.back}\nCópias cifradas intactas: ${r.untouched ? 'sim' : 'NÃO'}` });
}
app.whenReady().then(seed); // before main.js, which opens the memory when ready
(async () => {
  require('../../main.js'); await app.whenReady();
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(x => setTimeout(x, 100));
  const win = BrowserWindow.getAllWindows()[0], page = js => win.webContents.executeJavaScript(js, true);
  if (win.webContents.isLoading()) await new Promise(x => win.webContents.once('did-finish-load', x));
  await page(`store.set('dailyBriefing',false);settings.vaultPath=${JSON.stringify(vaults[0])};settings.writeMemory=true;tellWriting();settings.speak=false;0`); await new Promise(x => setTimeout(x, 1500));
  await page(`addMsg('assistant','**TEST WINDOW.** Invented memories and vaults. Your own memory is not open, and nothing is spent.');renderMemoryPanel('en')`);
  console.log('READY: test window, invented data in ' + base);
})().catch(e => { console.error('TRY FAILED', e && e.stack || e); app.exit(1); });
