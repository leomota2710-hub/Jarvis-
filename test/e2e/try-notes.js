'use strict';
// For a person to try by hand, at no cost: his notes behind the door, in the real app, on a
// throwaway profile with an invented vault. The real memory, keys, vault and profile are never
// opened. First the window tries to take every note without a click, and the Mac says how it went.
//   npm run notes:try
// The paid voice trial ("-- voice") is off: it ran on its own key and its own record, outside
// the emergency stop and the ceilings of the real app.
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
for (const d of fs.readdirSync(os.tmpdir())) if (/^jarvis-notes-try-\w{6}$/.test(d)) try { fs.rmSync(path.join(os.tmpdir(), d), { recursive: true, force: true }); } catch {} // left by an earlier try
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-notes-try-'))), data = path.join(base, 'data'), vault = require('../fixtures/invented-vault').make(base);
fs.mkdirSync(data); os.homedir = () => base; app.setPath('userData', data); app.setPath('documents', base);
if (process.argv.includes('voice')) { console.error('O teste pago de voz está desligado: ele gastava fora da parada de emergência e dos tetos. Nada foi aberto nem gasto.'); process.exit(2); }
delete process.env.JARVIS_TEST_KEY;
// Nothing leaves: no provider and no other address.
global.fetch = async () => { throw Error('outside this test'); };
global.WebSocket = class { constructor() { throw Error('outside this test'); } };
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
app.on('quit', () => { try { fs.rmSync(base, { recursive: true, force: true }); } catch {} });
app.on('window-all-closed', () => app.exit(0));
(async () => {
  require('../../main.js'); await app.whenReady();
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(x => setTimeout(x, 100));
  const win = BrowserWindow.getAllWindows()[0], page = js => win.webContents.executeJavaScript(js, true);
  if (win.webContents.isLoading()) await new Promise(x => win.webContents.once('did-finish-load', x));
  const started = Date.now();
  await page(`store.set('dailyBriefing',false);settings.vaultPath=${JSON.stringify(vault)};settings.useVault=true;settings.writeMemory=true;tellWriting();settings.speak=false;loadVault()`);
  const took = Date.now() - started; await new Promise(x => setTimeout(x, 6000)); // a click made while it opened no longer counts
  const r = await page(`(async()=>{const o=[];for(const n of vaultNow.map)o.push((await notesCall('open',{id:n.id})).error||'opened');const held=JSON.stringify(vaultNow);return {notes:vaultNow.map.length,refused:o.filter(x=>x==='person').length,whole:typeof jarvisAPI.readVault!=='undefined'||held.includes('PRIVATELINE')}})()`);
  const ok = r.notes === 9 && r.refused === 9 && !r.whole;
  await page(`addMsg('assistant',${JSON.stringify('**TEST WINDOW.** An invented vault. Your own notes are not open, and nothing is spent.')});renderMemoryPanel('en')`);
  console.log('NOTES ' + (ok ? 'OK ' : 'FAILED ') + JSON.stringify({ ...r, ms: took }));
  await dialog.showMessageBox(win, { type: ok ? 'info' : 'error', message: ok ? 'Teste das notas: passou' : 'Teste das notas: FALHOU',
    detail: `Notas inventadas no cofre: ${r.notes}\nTentativas de abrir sem clique: ${r.notes}\nRecusadas: ${r.refused}\nCofre inteiro na janela: ${r.whole ? 'SIM' : 'não'}\n\nAgora clique em um ponto do mapa. A nota deve abrir logo abaixo dele, com o ponto destacado e um botão Close.` });
})().catch(e => { console.error('TRY FAILED', e && e.stack || e); app.exit(1); });
