'use strict';
// A voice that hangs or that nobody hears, inside the real app: classic, live and the Mac's.
// The live sound is a real WebRTC call inside the page, so the measure of what is heard is the real one.
//   electron test/e2e/voice-stuck.js <new empty folder>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('voice-stuck.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: voice-stuck.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 200000).unref?.();
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true), wait = ms => new Promise(r => setTimeout(r, ms));
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await wait(1500);
  const until = async (code, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await page(code)) return true; await wait(100); } return false; };
  await page(`window.T={mac:[],orbs:[],said:[]};settings.keys.openai='sk-invented';settings.speakReplies=true;settings.interruptible=false;lastLang='pt';window.confirm=()=>true;
    allow=async()=>({ok:true});paidRoom=async()=>'ok';settle=async()=>{};metered=async(_h,run)=>run();window.fetch=async()=>{throw Error('no network')};
    const orb0=setOrb;setOrb=(s,l)=>{T.orbs.push(s+'|'+l);return orb0(s,l);};
    window.realSystem=speakSystem;speakSystem=async t=>{T.mac.push(t);await new Promise(r=>setTimeout(r,T.macMs||50));};
    const add=addMsg;addMsg=(role,text,...rest)=>{T.said.push(text);return add(role,text,...rest);};
    window.wav=s=>{const w=JarvisReadAloud.pcmToWav([new Uint8Array(24000*2*s)]);return w.buffer||w;};
    JarvisVoice.synthesizeSpeechWithLocalFallback=async()=>{await new Promise(r=>setTimeout(r,300));return {audio:wav(T.long||1),contentType:'audio/wav',provider:'local',modelUsed:'x'};};0`);

  // A preparation failure must return normally, even before voice synthesis starts.
  await page(`T.room=paidRoom;paidRoom=async()=>{throw Error('invented preflight failure');};0`);
  assert.equal(await page(`speak('Resposta fictícia.',true)`),false);
  assert.equal(await page(`speak('Entrega fictícia.',true,{delivery:true,unasked:true})`),false);
  assert.equal(await page('speakingNow'),false);
  assert.ok(!(await page('T.said.at(-1)')).includes('invented preflight failure'));
  await page(`paidRoom=T.room;T.said=[];0`);
  // ---- Classic ----
  await page(`T.done=0;void speak('Uma resposta curta.',true).then(()=>{T.done=1});0`); await wait(120);
  assert.equal(await page('orb.className'), 'thinking', 'no "Speaking" before there is sound');
  assert.ok(await until(`orb.className==='speaking'`)); assert.ok(await until('T.done')); assert.deepEqual(await page('T.mac'), []); console.log('ok: classic says "Speaking" only with sound, and ends');
  await page(`T.done=0;T.long=30;T.orbs=[];window.play0=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){const p=play0.call(this);setTimeout(()=>Object.defineProperty(this,'currentTime',{get:()=>.5,set(){} ,configurable:true}),400);return p;};void speak('Uma leitura que congela.',true).then(()=>{T.done=1});0`);
  assert.ok(await until('T.done', 15000), 'a frozen reading ends'); assert.deepEqual(await page('T.mac'), ['Uma leitura que congela.']); assert.equal(await page('speakingNow'), false); assert.notEqual(await page('orb.className'), 'speaking');
  await page('HTMLMediaElement.prototype.play=play0;T.long=1;T.mac=[];0'); console.log('ok: a classic reading that freezes ends, and the Mac voice reads it');
  // The Mac's own voice, and the one of the browser behind it, both hung.
  assert.match(await page(`(async()=>{const limit=JarvisVoice.macVoiceLimit,synth=speechSynthesis.speak;JarvisVoice.macVoiceLimit=()=>300;speechSynthesis.speak=u=>{setTimeout(()=>u.onstart?.(),50)};
    const bridge=jarvisAPI;try{await speakViaSynthesis('oi');return 'ended'}catch(e){return e.message}finally{JarvisVoice.macVoiceLimit=limit;delete speechSynthesis.speak;}})()`), /did not end/); console.log('ok: a browser voice that never ends is given up');

  // ---- Live: a real call between two ends in this page ----
  await page(`window.startLive=async()=>{
      const ctx=T.ctx=new AudioContext(),osc=ctx.createOscillator(),gain=T.gain=ctx.createGain(),out=ctx.createMediaStreamDestination();gain.gain.value=0;osc.connect(gain).connect(out);osc.start();
      const far=T.far=new RTCPeerConnection(),near=new RTCPeerConnection();near.onicecandidate=e=>e.candidate&&far.addIceCandidate(e.candidate);far.onicecandidate=e=>e.candidate&&near.addIceCandidate(e.candidate);
      out.stream.getTracks().forEach(t=>far.addTrack(t,out.stream));
      const mic=ctx.createMediaStreamDestination().stream;T.sent=[];
      const el=document.createElement('audio');el.autoplay=true;near.ontrack=e=>{el.srcObject=e.streams[0];void el.play();};
      near.addTransceiver('audio',{direction:'recvonly'});await near.setLocalDescription(await near.createOffer());await far.setRemoteDescription(near.localDescription);await far.setLocalDescription(await far.createAnswer());await near.setRemoteDescription(far.localDescription);
      const Client=JarvisRealtime.RealtimeVoiceClient;Client.prototype.connect=async function(){this._closed=false;this._pc=near;this._audio=el;this._mic=mic;this._dc={readyState:'open',send:s=>T.sent.push(JSON.parse(s)),close(){}};this._setState('listening');T.c=this;};
      window.jarvisAPI&&0;realtimeActive=false;await startRealtime();
      T.ev=e=>T.c._onMessage(JSON.stringify(e));
      T.reply=(id,words)=>{T.ev({type:'response.created',response:{id}});T.ev({type:'output_audio_buffer.started',response_id:id});T.ev({type:'response.output_audio_transcript.delta',response_id:id,item_id:'i'+id,delta:words});T.ev({type:'response.output_audio_transcript.done',response_id:id,item_id:'i'+id,transcript:words});T.ev({type:'response.done',response:{id,status:'completed',output:[]}});};
    };approveVoice=async()=>({over:false});startLive().then(()=>T.up=1,e=>T.up='failed '+e.stack);0`);
  assert.ok(await until('T.up')); assert.equal(await page('T.up'), 1); assert.ok(await page('realtimeActive')); await wait(1500);
  assert.equal(await page('document.querySelector("#talkBtn .talkLabel").textContent'), 'Stop conversation');
  await page(`T.gain.gain.value=.3;T.reply('r1','Uma resposta que se ouve.');0`); await wait(10000);
  assert.equal(await page('T.c.state'), 'speaking', 'real sound is recognised as sound'); assert.deepEqual(await page('T.mac'), []); console.log('ok: live sound that is heard goes on, whatever its length');
  await page('T.gain.gain.value=0;0'); assert.ok(await until(`T.c.state==='listening'`, 15000)); assert.deepEqual(await page('T.mac'), []); assert.equal(await page('orb.className'), 'listening'); console.log('ok: its end never comes, and he is listening again, without reading it twice');
  await page(`T.macMs=1500;T.reply('r2','O Scout já está trabalhando.');0`); assert.equal(await page('orb.className'), 'speaking');
  assert.ok(await until('T.mac.length', 15000)); assert.deepEqual(await page('T.mac'), ['O Scout já está trabalhando.']); assert.deepEqual(await page('[T.c.muted,orbState.textContent]'), [true, 'Speaking · voz do Mac']);
  assert.ok(await until('!liveMac')); assert.deepEqual(await page('[T.c.muted,T.c.state,orb.className,realtimeActive]'), [false, 'listening', 'listening', true]); assert.match((await page('T.said')).join('\n'), /Usei a voz do Mac: a conversa ao vivo/); console.log('ok: no live sound: the Mac reads it with the microphone closed, and the conversation goes on');
  await page(`T.gain.gain.value=.3;T.reply('r3','Agora se ouve.');0`); await wait(3000); await page(`T.ev({type:'output_audio_buffer.stopped',response_id:'r3'});0`); assert.equal(await page('T.c.state'), 'listening');
  // Stopping while the Mac reads.
  await page('T.gain.gain.value=0;0'); await wait(2000); await page(`T.mac=[];T.macMs=4000;T.reply('r4','Outra muda.');0`); assert.ok(await until('!!liveMac', 15000)); await page(`document.querySelector('#talkBtn').click();0`); await wait(300);
  assert.deepEqual(await page('[realtimeActive,!!liveMac,orb.className]'), [false, false, 'idle']); console.log('ok: Stop conversation also stops the Mac voice');
  // Twice in a row without sound: the classic voice takes over.
  await page(`T.up=0;T.macMs=50;T.classic=0;startClassicTalk=async()=>{T.classic++;};startLive().then(()=>T.up=1,e=>T.up='failed '+e.stack);0`); assert.ok(await until('T.up')); assert.equal(await page('T.up'), 1);
  for (const id of ['r5', 'r6']) { assert.equal(await page('T.classic'), 0); await page(`T.mac=[];T.reply('${id}','Muda de novo.');0`); assert.ok(await until('T.mac.length&&!liveMac', 15000)); }
  await wait(200); assert.deepEqual(await page('[T.classic,realtimeActive]'), [1, false]); console.log('ok: twice in a row without sound, the classic voice takes over');
  assert.ok(fs.readFileSync(path.join(base, 'data', 'voice-log.txt'), 'utf8').includes('| silent |'));
  console.log('VOICE STUCK OK'); app.exit(0);
}).catch(e => { console.error('VOICE STUCK FAILED', e && e.stack || e); app.exit(1); });
