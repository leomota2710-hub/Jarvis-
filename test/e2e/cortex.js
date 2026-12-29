'use strict';
// The door to his memory inside the real app, with invented notes and a home folder
// of its own. Nothing goes to the network: the technical vault has no reachable remote.
//   electron test/e2e/cortex.js <new empty folder>
const { app, BrowserWindow, dialog, safeStorage } = require('electron');
// A test machine has no keychain: an invented one, only here.
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
// This invented folder is no clone of a private repository, so the app asks once.
dialog.showMessageBox = async () => ({ response: 0 });
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { execFileSync } = require('node:child_process');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('cortex.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: cortex.js <new empty folder>'); process.exit(2); }
const vault = path.join(base, 'personal'), cortex = path.join(base, 'technical'), put = (root, rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
put(vault, 'Memory/profile.md', '# Profile\nInvented person, PROFILEMARK.'); put(vault, 'Memory/training.md', '# Training\nTRAINMARK'); put(vault, 'Health/Health.md', '# Health\nHEALTHMARK sleep');
put(cortex, 'handoffs/20261226-claude-0000000a.md', fs.readFileSync(path.join(__dirname, '../fixtures/cortex-handoff.md'), 'utf8'));
put(cortex, 'loose.md', 'LOOSEMARK turquoise exchange word'); fs.mkdirSync(path.join(base, 'data'));
const git = (...a) => execFileSync('git', a, { cwd: cortex, stdio: 'pipe' });
git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', 'https://github.com/example-owner/jarvis-cortex.git');
put(base, '.config/jarvis/profile.json', JSON.stringify({ cortexRemote: 'https://github.com/example-owner/jarvis-cortex.git', cortexPath: cortex }));
os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
// A sync here may look for the remote; it must not find a way out.
process.env.GIT_TERMINAL_PROMPT = '0'; process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 90000).unref?.();
const problems = [];
app.on('browser-window-created', (_e, win) => win.webContents.on('console-message', a => { if (a.level === 'error' && !/net::ERR|Failed to load resource/i.test(a.message)) problems.push(a.message); }));
require('../helpers/granted').shareAll(path.join(base, 'data'));
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 1500));
  await page(`settings.vaultPath=${JSON.stringify(vault)};settings.useVault=true;settings.writeMemory=true;tellWriting();0`);
  const ask = (reader, query, agent) => page(`cortexNotes(${JSON.stringify(reader)},${JSON.stringify(query)},${JSON.stringify(agent)})`).then(n => n.map(x => x.text).join('\n'));
  const word = await ask('chat', 'Which word was agreed for the exchange test?');
  assert.ok(word.includes('turquoise') && word.includes('By claude') && !word.includes('LOOSEMARK') && !word.includes('HEALTHMARK')); console.log('ok: the chat finds the message Claude left, with its author');
  const training = await ask('agent', 'plan the training after bad sleep', 'Training'); assert.ok(training.includes('TRAINMARK') && !training.includes('HEALTHMARK') && !training.includes('PROFILEMARK')); console.log('ok: an agent sees only what it was given');
  // The whole way: what he types goes through the door and into the request.
  const sent = await page(`(async()=>{const real=JarvisBrain.callBrainRouted;let got;JarvisBrain.callBrainRouted=async o=>{got=o.vaultNotes;return {text:'ok',demo:true,brain:{label:'test',model:'',reason:'test'}}};try{await ask('Which word was agreed for the exchange test?');}finally{JarvisBrain.callBrainRouted=real;}return got&&got.map(n=>n.text).join('\\n');})()`);
  assert.ok(sent && sent.includes('turquoise') && !sent.includes('HEALTHMARK')); console.log('ok: a typed question carries it to the brain');
  await page(`ask('Cortex: o teste de troca respondeu com a palavra certa')`);
  const files = fs.readdirSync(path.join(cortex, 'handoffs')), mine = files.find(f => f.includes('leonardo')); assert.equal(files.length, 2);
  assert.match(fs.readFileSync(path.join(cortex, 'handoffs', mine), 'utf8'), /author: leonardo[\s\S]*palavra certa/); console.log('ok: "Cortex: ..." leaves a record');
  await page(`jarvisAPI.quiet('recording',true)`); assert.equal((await page(`jarvisAPI.cortex.context({reader:'chat',query:'my training',vaultPath:${JSON.stringify(vault)}})`)).notes.length, 0); await page(`jarvisAPI.quiet('recording',false)`); console.log('ok: nothing leaves while he records');
  assert.equal((await page(`jarvisAPI.cortex.status()`)).technical.unlabelled, 1);
  assert.deepEqual(problems, []); console.log('CORTEX OK'); app.exit(0);
}).catch(e => { console.error('CORTEX FAILED', e && e.stack || e, problems); app.exit(1); });
