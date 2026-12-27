'use strict';
// For a person to try by hand, at no cost: his notes behind the door, in the real app, on a
// throwaway profile with an invented vault. The real memory, keys, vault and profile are never
// opened. First the window tries to take every note without a click, and the Mac says how it went.
//   npm run notes:try
//   npm run notes:try -- voice     asks for the same notes aloud. PAID: OpenAI, in JARVIS_TEST_KEY,
//                                  transcribes and reads; nothing above US$ 0.20 without a question,
//                                  and no other address is reached. The key is never written down.
const { app, BrowserWindow, dialog, session } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
for (const d of fs.readdirSync(os.tmpdir())) if (/^jarvis-notes-try-\w{6}$/.test(d)) try { fs.rmSync(path.join(os.tmpdir(), d), { recursive: true, force: true }); } catch {} // left by an earlier try
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-notes-try-'))), data = path.join(base, 'data'), vault = require('../fixtures/invented-vault').make(base);
fs.mkdirSync(data); os.homedir = () => base; app.setPath('userData', data); app.setPath('documents', base);
const voice = process.argv.includes('voice'), key = String(process.env.JARVIS_TEST_KEY || '').trim(); delete process.env.JARVIS_TEST_KEY;
if (voice && key.length < 20) { console.error('A chave da OpenAI não foi colada. Nada foi aberto nem gasto.'); process.exit(2); }
if (!voice) process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
app.on('quit', () => { try { fs.rmSync(base, { recursive: true, force: true }); } catch {} });
app.on('window-all-closed', () => app.exit(0)); // on the Mac too, where the app would stay open
(async () => {
  require('../../main.js'); await app.whenReady();
  // Hearing and reading aloud, and nothing else: not even a chat with a brain.
  if (voice) session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, done) => done({ cancel: !/^(https|wss):\/\/api\.openai\.com\/v1\/(audio\/|realtime)/.test(d.url) }));
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(x => setTimeout(x, 100));
  const win = BrowserWindow.getAllWindows()[0], page = js => win.webContents.executeJavaScript(js, true);
  if (win.webContents.isLoading()) await new Promise(x => win.webContents.once('did-finish-load', x));
  const started = Date.now();
  await page(`store.set('dailyBriefing',false);settings.vaultPath=${JSON.stringify(vault)};settings.useVault=true;settings.writeMemory=true;tellWriting();settings.speak=false;loadVault()`);
  const took = Date.now() - started; await new Promise(x => setTimeout(x, 6000)); // a click made while it opened no longer counts
  const r = await page(`(async()=>{const o=[];for(const n of vaultNow.map)o.push((await notesCall('open',{id:n.id})).error||'opened');const held=JSON.stringify(vaultNow);return {notes:vaultNow.map.length,refused:o.filter(x=>x==='person').length,whole:typeof jarvisAPI.readVault!=='undefined'||held.includes('PRIVATELINE')}})()`);
  const ok = r.notes === 9 && r.refused === 9 && !r.whole;
  if (voice) {
    const set = await page(`(async()=>{await credentialsReady;const c=await mnemonicCall('company-settings',{ceiling:0.2});if(!c.ok)return false;settings.keys.openai=${JSON.stringify(key)};settings.realtimeVoice=false;settings.speakReplies=false;settings.interruptible=false;return (await paidRoom(0.1))==='ok'})()`);
    if (!set) throw Error('the spending ceiling was not set: nothing was spent');
  }
  await page(`addMsg('assistant',${JSON.stringify('**TEST WINDOW.** An invented vault. Your own notes are not open' + (voice ? '. The voice is paid, up to $0.20.' : ', and nothing is spent.'))});renderMemoryPanel('en')`);
  console.log('NOTES ' + (ok ? 'OK ' : 'FAILED ') + JSON.stringify({ ...r, ms: took }));
  await dialog.showMessageBox(win, { type: ok ? 'info' : 'error', message: ok ? 'Teste das notas: passou' : 'Teste das notas: FALHOU',
    detail: `Notas inventadas no cofre: ${r.notes}\nTentativas de abrir sem clique: ${r.notes}\nRecusadas: ${r.refused}\nCofre inteiro na janela: ${r.whole ? 'SIM' : 'não'}\n\nAgora clique em um ponto do mapa. A nota deve abrir logo abaixo dele, com o ponto destacado e um botão Close.${voice ? '\n\nVoz (paga, até US$ 0,20): abra Chat no menu, clique no microfone ao lado da caixa de mensagem e diga em inglês: What do you remember about rowing? Ele deve falar de um remo turquesa.\n\nPergunte de novo sem tocar no Mac: ele deve pedir um clique. Clique na janela e pergunte outra vez: ele deve responder.' : ''}` });
})().catch(e => { console.error('TRY FAILED', e && e.stack || e); app.exit(1); });
