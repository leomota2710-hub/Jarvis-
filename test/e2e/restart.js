'use strict';
// Permissions across real restarts of the app, in one fictitious profile; then speaking over
// a reply with a simulated microphone. Invented markers and simulated providers only.
//   node test/e2e/restart.js <new empty folder>   (opens Electron three times)

const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('restart.js')) + 1] || '');
const phase = process.env.JARVIS_RESTART_PHASE;

// The three runs are opened by plain Node, so test:app and a person start it the same way.
if (!phase) {
  const engine = typeof process.versions.electron === 'string' ? process.execPath : require('electron');
  const extra = process.platform === 'linux' ? ['--no-sandbox'] : [];
  if (fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: restart.js <new empty folder>'); process.exit(2); }
  fs.mkdirSync(path.join(base, 'data'), { recursive: true });
  // Each run loads the same harness as the scripts that test/e2e/run.js starts, and shows that it did.
  const HARNESS = path.join(__dirname, '..', 'helpers', 'harness.js');
  const pids = new Set();
  for (const n of ['1', '2', '3']) {
    const r = spawnSync(engine, [...extra, HARNESS, __filename, base], { env: { ...process.env, JARVIS_RESTART_PHASE: n }, encoding: 'utf8', timeout: 90000 });
    process.stdout.write(r.stdout || '');
    const done = /PHASE DONE (\d+)/.exec(r.stdout || '');
    if (r.status !== 0 || !done || !/^harness: .* started$/m.test(r.stdout)) { console.error('RESTART FAILED in phase ' + n, r.stderr, r.error || ''); process.exit(1); }
    pids.add(done[1]);
  }
  assert.equal(pids.size, 3);
  console.log('RESTART OK'); process.exit(0);
}

const { app, BrowserWindow, safeStorage, dialog, systemPreferences } = require('electron');
Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
systemPreferences.getMediaAccessStatus = () => 'granted';
os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 85000).unref?.();
dialog.showMessageBox = async (...a) => ({ response: a.at(-1).buttons?.[0] === 'No / Não' ? 1 : 0 });
let sent = [], words = ''; const voice = { next: 4800 };
global.fetch = async (url, init) => {
  url = String(url);
  if (!url.includes('api.openai.com')) throw Error('no network in this test');
  const ok = d => ({ ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d) });
  if (url.includes('client_secrets')) return ok({ value: 'ek_invented' });
  if (url.includes('transcriptions')) { sent.push({ kind: 'clip', body: '' }); return ok({ text: words }); }
  sent.push({ kind: 'chat', body: init.body });
  return ok({ choices: [{ message: { content: 'An invented REPLYMARK answer.' } }], usage: { prompt_tokens: 1000, completion_tokens: 500 } });
};
global.WebSocket = class {
  constructor() { setTimeout(() => this.onopen?.(), 5); }
  send(m) {
    sent.push({ kind: 'voice', body: m });
    const bytes = voice.next; voice.next = 4800;
    this.onmessage?.({ data: JSON.stringify({ type: 'response.output_audio.delta', delta: Buffer.alloc(bytes).toString('base64') }) });
    this.onmessage?.({ data: JSON.stringify({ type: 'response.done', response: { status: 'completed', usage: null } }) });
  }
  close() {}
};
const LONG = 'This invented reply keeps going for a good while so that somebody can talk over the middle of it without haste.';
require('../helpers/granted').knownLines([LONG]);
require('../../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what, ms = 10000) => { const end = Date.now() + ms; while (!await f()) { if (Date.now() > end) throw Error('waited for ' + what); await wait(100); } };
const count = k => sent.filter(s => s.kind === k).length, has = m => sent.some(s => s.body.includes(m));

app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await wait(50);
  const win = BrowserWindow.getAllWindows()[0];
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  const page = async code => JSON.parse(await win.webContents.executeJavaScript(`(async()=>JSON.stringify((await (async()=>{${code}})()) ?? null))()`, true));
  await wait(1200);
  await page(`await credentialsReady;Object.assign(settings,{realtimeVoice:false,interruptible:true,speakReplies:false,writeMemory:false,mode:'openai'});tellWriting();`);
  const grants = () => page(`return (await guardCall('list')).grants`);
  const grant = (c, p) => page(`return (await guardCall('grant',{category:'${c}',purposes:['${p}']})).ok`);
  const remind = () => page(`await reminderRang([{text:'polish the RESTARTMARK lamp'}])`);
  const box = `document.querySelector('#sharingSettings [data-category=reminders] [data-purpose=voice]')`;

  if (phase === '1') {
    assert.deepEqual(await grants(), {});
    assert.equal(await page('return settings.replyLanguage + lastLang'), 'adapten');
    assert.ok(await page(`return saveCredentials({openai:'sk-invented-openai-key-000001'})`));
    assert.ok(await page(`return (await mnemonicCall('company-settings',{ceiling:50,dailyCeiling:20})).ok`));
    await page(`await ask('Why is the invented OLDMARK comet bright?')`);
    await page(`await ask('O que você sabe sobre cometas inventados?')`);
    assert.equal(await page('return lastLang'), 'pt'); assert.ok(has('natural Brazilian Portuguese, the language'));
    await page(`store.set('settings',{...settings,replyLanguage:'auto'})`);
    assert.ok(await grant('reminders', 'voice')); assert.ok(await grant('history', 'conversation')); assert.ok(await grant('calendar', 'voice'));
    console.log('ok: first start, a new profile in English that follows Portuguese; permissions granted');
  }
  if (phase === '2') {
    assert.deepEqual(await grants(), { reminders: ['voice'], history: ['conversation'], calendar: ['voice'] });
    assert.equal(await page('return settings.replyLanguage'), 'auto', 'a saved choice stays');
    await page(`$('#settingsBtn').click()`); await until(() => page(`return !!${box}`), 'settings');
    assert.equal(await page(`return ${box}.checked`), true);
    await page(`${box}.click()`); await until(async () => !(await grants()).reminders, 'revocation');
    assert.deepEqual((await grants()).reminders, undefined);
    await page(`$('#settings').close()`);
    console.log('ok: after a real restart the permissions hold; one is revoked in Settings');
  }
  if (phase === '3') {
    assert.deepEqual(await grants(), { history: ['conversation'], calendar: ['voice'] });
    // The revoked category is refused by a direct call too.
    const refused = await page(`const h=await mnemonicCall('company-task-start',{use:true,usd:0.1,ops:['speak']});const r=await jarvisAPI.provider('speak',{holdId:h.id,text:'At your service, Sir.',share:['reminders']});await settle(h,0);return r.error`);
    assert.equal(refused, 'privacy'); await remind(); assert.ok(!has('RESTARTMARK'));
    await page(`lastLang='en';await ask('And what about invented moons?')`); assert.ok(has('OLDMARK'), 'a granted history survives the restart');
    console.log('ok: after another real restart the revocation holds and the other permissions still work');
    await interruption(page);
  }
  win.webContents.session.flushStorageData();
  console.log('PHASE DONE ' + process.pid); app.quit();
}).catch(e => { console.error(e && e.stack || e); app.exit(1); });

async function interruption(page) {
  const grant = async (c, p) => assert.ok(await page(`return (await guardCall('grant',{category:'${c}',purposes:['${p}']})).ok`));
  await page(`window.mic={opened:0,closed:0,level:0.004,node:null};
    navigator.mediaDevices.getUserMedia=async()=>{mic.opened++;return {getTracks:()=>[{stop:()=>{mic.closed++;}}]};};
    const node=()=>({frequency:{},connect(){}});
    const Real=window.AudioContext;
    window.AudioContext=class{constructor(o){if(o?.sampleRate!==JarvisBargeIn.RATE)return new Real(o);this.destination=node();}
      createBiquadFilter(){return node();}createMediaStreamSource(){return node();}
      createScriptProcessor(){mic.node=node();this.t=setInterval(()=>mic.node.onaudioprocess?.({inputBuffer:{getChannelData:()=>new Float32Array(JarvisBargeIn.FRAME).fill(mic.level)}}),40);return mic.node;}
      close(){clearInterval(this.t);mic.node=null;return Promise.resolve();}};`);
  const start = async () => { voice.next = 48000 * 30; sent = []; await page(`window.ended=false;speak(${JSON.stringify(LONG)},true).then(()=>ended=true);`); await until(() => page('return !!currentAudio && currentAudio.currentTime > 0.1'), 'playback'); await wait(700); };
  const talk = async said => { words = said; await until(() => page('return ear?.job?.seen > 5'), 'the ear to measure the room'); await page('mic.level=0.3'); await until(() => page(`return orb.className.includes('listening')`), 'the pause'); await wait(600); await page('mic.level=0.004'); };
  const idle = () => page('return ended && !speakingNow && orb.className.includes("idle")');

  await grant('audio', 'conversation');
  await start();
  assert.equal(await page('return mic.opened'), 0, 'conversation permission alone opens no microphone');
  await page(`$("#talkBtn").click()`); await until(idle, 'idle'); assert.equal(count('clip'), 0);
  console.log('ok: without the interruption permission no microphone opens and no clip leaves');

  await grant('audio', 'interruption');
  await start(); assert.equal(await page('return mic.opened'), 1);
  await talk('stop'); await until(idle, 'stop by voice');
  assert.equal(count('clip'), 1); await until(() => page('return mic.closed === 1 && !ear'), 'microphone closed');
  console.log('ok: with it, "stop" over the voice sends one clip, ends the reply and closes the microphone');

  await start();
  await talk('What colour is an invented nebula?');
  await until(() => has('invented nebula'), 'the question');
  await until(() => count('voice') >= 3, 'the answer and the way back');
  await until(() => page(`return orb.className.includes('speaking') && heldTurns.length===0 && !!ear`), 'the first reply resumed');
  await talk('stop'); await until(idle, 'end'); await until(() => page('return mic.closed === mic.opened'), 'microphone closed');
  console.log('ok: a question over the voice is answered and the first reply goes on');

  await start();
  await page(`await guardCall('revoke',{category:'audio',purpose:'interruption'})`);
  await talk('stop'); await wait(2500);
  assert.equal(count('clip'), 0); await until(() => page(`return orb.className.includes('speaking')`), 'playback resumed');
  await page(`$("#talkBtn").click()`); await until(idle, 'idle'); await until(() => page('return mic.closed === mic.opened'), 'microphone closed');
  console.log('ok: revoked in the middle, the clip stays here and the reply goes on');
}
