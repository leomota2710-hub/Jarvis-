'use strict';
// For a person to try by hand, at no cost: his notes behind the door, in the real app, on a
// throwaway profile with an invented vault. The real memory, keys, vault and profile are never
// opened. First the window tries to take every note without a click, and the Mac says how it went.
//   npm run notes:try
//   npm run notes:try -- voice     asks for the same notes, and records invented decisions, aloud. PAID: OpenAI, in JARVIS_TEST_KEY,
//                                  transcribes and reads; nothing above US$ 0.20 without a question,
//                                  and no other address is reached. The key is never written down.
const { app, BrowserWindow, dialog, session } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
for (const d of fs.readdirSync(os.tmpdir())) if (/^jarvis-notes-try-\w{6}$/.test(d)) try { fs.rmSync(path.join(os.tmpdir(), d), { recursive: true, force: true }); } catch {} // left by an earlier try
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-notes-try-'))), data = path.join(base, 'data'), vault = require('../fixtures/invented-vault').make(base);
fs.mkdirSync(data); os.homedir = () => base; app.setPath('userData', data); app.setPath('documents', base);
const voice = process.argv.includes('voice'), key = String(process.env.JARVIS_TEST_KEY || '').trim(); delete process.env.JARVIS_TEST_KEY;
if (voice && key.length < 20) { console.error('A chave da OpenAI não foi colada. Nada foi aberto nem gasto.'); process.exit(2); }
// Providers are reached from the main process: hearing and reading aloud, and nothing else.
const reach = global.fetch, Socket = global.WebSocket;
const onlyVoice = u => voice && /^(https|wss):\/\/api\.openai\.com\/v1\/(audio\/|realtime)/.test(String(u));
global.fetch = async (u, init) => { if (!onlyVoice(u)) throw Error('outside this test'); return reach(u, init); };
global.WebSocket = class extends Socket { constructor(u, p) { if (!onlyVoice(u)) throw Error('outside this test'); super(u, p); } };
// Invented notes only, in this throwaway profile: he may try the voice on them.
if (voice) fs.writeFileSync(path.join(data, 'sharing-permissions.json'), JSON.stringify({ grants: { audio: ['conversation'], memories: ['voice'], profile: ['voice'], decisions: ['voice'], health: ['voice'] } }), { mode: 0o600 });
if (!voice) process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
app.on('quit', () => { try { fs.rmSync(base, { recursive: true, force: true }); } catch {} });
let heard = null; // what the voice was given and refused, told in the Terminal when he closes the window
app.on('window-all-closed', () => { // on the Mac too, where the app would stay open
  if (heard) console.log(`VOZ: buscas nas notas ${heard.found} atendidas e ${heard.kept} recusadas; decisões ${heard.saved} gravadas e ${heard.again} recusadas.`);
  app.exit(0);
});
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
    const set = await page(`(async()=>{await credentialsReady;const c=await mnemonicCall('company-settings',{ceiling:0.2, dailyCeiling: 0.2});if(!c.ok)return false;if(!await saveCredentials({openai:${JSON.stringify(key)}}))return false;settings.realtimeVoice=false;settings.speakReplies=false;settings.interruptible=false;return (await paidRoom(0.1))==='ok'})()`);
    if (!set) throw Error('the spending ceiling was not set: nothing was spent');
  }
  await page(`addMsg('assistant',${JSON.stringify('**TEST WINDOW.** An invented vault. Your own notes are not open' + (voice ? '. The voice is paid, up to $0.20.' : ', and nothing is spent.'))});renderMemoryPanel('en')`);
  console.log('NOTES ' + (ok ? 'OK ' : 'FAILED ') + JSON.stringify({ ...r, ms: took }));
  await dialog.showMessageBox(win, { type: ok ? 'info' : 'error', message: ok ? 'Teste das notas: passou' : 'Teste das notas: FALHOU',
    detail: `Notas inventadas no cofre: ${r.notes}\nTentativas de abrir sem clique: ${r.notes}\nRecusadas: ${r.refused}\nCofre inteiro na janela: ${r.whole ? 'SIM' : 'não'}\n\nAgora clique em um ponto do mapa. A nota deve abrir logo abaixo dele, com o ponto destacado e um botão Close.${voice ? '\n\nVoz (paga, até US$ 0,20): clique em OK, abra Chat no menu e clique no microfone ao lado da caixa de mensagem. Fale em inglês, um de cada vez, e espere a resposta:\n\n1. What do you remember about rowing?\nEle fala de um remo turquesa.\n\n2. Sem tocar no Mac, repita a pergunta.\nEle pede um clique ou uma tecla.\n\n3. Aperte Shift e diga: Decision: use the red boat on Sundays.\nEle diz que a decisão foi registrada.\n\n4. Sem tocar no Mac: Decision: take the yellow rope on Mondays.\nEle diz que nada mudou e pede um clique ou uma tecla.\n\nDepois feche a janela.' : ''}` });
  if (voice) setInterval(async () => {
    try {
      const dir = path.join(vault, 'Memory', 'decisions'), saved = fs.existsSync(dir) ? fs.readdirSync(dir).length : 0;
      heard = { saved, ...await page(`(async()=>{const s=(await notesCall('log')).rows.filter(r=>r.purpose==='search');return {found:s.filter(r=>!r.refused).length,kept:s.filter(r=>r.refused==='person').length,again:history.filter(m=>m.role==='assistant'&&/^(Nothing changed\\. Click|Nada foi alterado\\. Clique)/.test(m.content)).length}})()`) };
    } catch {} // the window is closing
  }, 1000);
})().catch(e => { console.error('TRY FAILED', e && e.stack || e); app.exit(1); });
