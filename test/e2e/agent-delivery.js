'use strict';
// The delivery of an agent inside the real app: short on the screen, short aloud, the report behind its
// button, and the conversation going on after it. The live service, the voice and Claude are invented.
//   electron test/e2e/agent-delivery.js <new empty folder>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('agent-delivery.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: agent-delivery.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 200000).unref?.();
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true), wait = ms => new Promise(r => setTimeout(r, ms));
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await wait(1500);
  const until = async (code, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await page(code)) return true; await wait(100); } return false; };
  await page(`window.T={spoken:[],mac:[],sent:[],bodies:[]};settings.keys.openai='sk-invented';settings.keys.anthropic='sk-ant-invented';settings.speakReplies=true;settings.interruptible=false;lastLang='pt';window.confirm=()=>true;
    allow=async()=>({ok:true});paidRoom=async()=>'ok';settle=async()=>{};metered=async(_h,run)=>run();window.fetch=async()=>{throw Error('no network')};
    const wav=JarvisReadAloud.pcmToWav([new Uint8Array(24000)]);JarvisVoice.synthesizeSpeechWithLocalFallback=async o=>{T.spoken.push(o.text);T.voice=o.voice;T.mutedAtRead=T.c?.muted;return {audio:wav.buffer||wav,contentType:'audio/wav',provider:'openai',modelUsed:'x'};};
    speakSystem=async t=>{T.mac.push(t);await new Promise(r=>setTimeout(r,300));};
    T.LONG='# Tênis\\n\\n'+Array.from({length:80},(_,i)=>'- Modelo '+i+' da loja inventada, com amortecimento e preço de exemplo, para treinos longos.').join('\\n');
    T.BLOCK='\\n\\n<brief>\\n<screen>\\nModelo Alfa é a escolha\\nCombina com a sua meta inventada\\n</screen>\\n<voice>\\nEu ficaria com o Modelo Alfa, porque combina com os seus treinos longos. O próximo passo é provar o número na loja.\\n</voice>\\n</brief>';
    JarvisBrain.claudeMessage=async({body})=>{T.bodies.push(JSON.stringify(body));const review=body.output_config.format;const text=review?JSON.stringify({approved:true,feedback:'ok',blocked:'none',asks:'none',protects:'none'}):T.LONG+T.BLOCK;return {data:{stop_reason:'end_turn',content:[{type:'text',text}]},usage:null,costUsd:.001};};0`);
  await page(`(async()=>{await mnemonicCall('company-settings',{enabled:true,ceiling:5});})()`);
  // One order, from his words to the delivery, as the app does it.
  const order = async (to, goal) => { await page(`T.spoken=[];T.mac=[];T.sent=[];T.at=document.querySelectorAll('#messages .msg').length;T.said='';runOrder({type:'order',to:'${to}',label:'${to}',goal:'${goal}'},'pt').then(r=>T.said=r.line);0`); assert.ok(await until(`[...document.querySelectorAll('#messages .orderChoices')].some(b=>!b.dataset.seen)`), 'delivered: ' + await page('T.said')); };
  const card = () => page(`(()=>{const list=[...document.querySelectorAll('#messages .msg')].slice(T.at).filter(x=>/pronto/.test(x.textContent)),go=[...document.querySelectorAll('#messages .orderChoices')].filter(b=>!b.dataset.seen);go.forEach(b=>b.dataset.seen=1);return {text:list.at(-1).textContent,lines:list.at(-1).querySelectorAll('li').length,button:go.at(-1).textContent,open:document.body.classList.contains('panel-open')};})()`);
  const isShort = r => { assert.ok(r.text.length < 700, r.text); assert.ok(r.lines >= 1 && r.lines <= 5, 'lines ' + r.lines); assert.doesNotMatch(r.text, /Modelo 40|brief/); assert.match(r.button, /Abrir a entrega completa/); assert.equal(r.open, false, 'nothing opens by itself'); };

  // ---- Nobody is talking: read by the usual voice ----
  await order('scout', 'pesquisar tênis de corrida inventados'); let r = await card(); isShort(r); assert.match(r.text, /Modelo Alfa é a escolha/);
  assert.ok(await until('T.spoken.length')); assert.match(await page('T.spoken.join(" ")'), /^Scout terminou\. Eu ficaria com o Modelo Alfa/); assert.ok(await until('!speakingNow')); assert.equal(await page('orb.className'), 'idle');
  assert.ok((await page('history.at(-1).content')).includes('Modelo 20'), 'the whole work stays in the conversation, for his next question'); console.log('ok: Scout: five lines, a short answer aloud, and the report behind its button');
  await page(`[...document.querySelectorAll('#messages .orderChoices button')].at(-1).click();0`); assert.ok(await until(`document.body.classList.contains('panel-open')&&/Modelo 79/.test(document.body.textContent)`)); await page('closePanel();0'); console.log('ok: the button opens all of it');
  // ---- Health and money: the same voice, and only the words said aloud ----
  await order('finance', 'comparar duas contas inventadas'); isShort(await card()); assert.ok(await until('T.spoken.length')); assert.match(await page('T.spoken.join(" ")'), /Eu ficaria/); assert.ok(!/Modelo 40/.test(await page('T.spoken.join(" ")'))); assert.deepEqual(await page('T.mac'), [], 'one voice');
  assert.ok(await until('!speakingNow')); assert.match(await page('history.at(-1).content'), /entrega guardada/); console.log('ok: what touches money has the same voice, and stays out of the chat history');
  await page(`T.read=JarvisVoice.synthesizeSpeechWithLocalFallback;JarvisVoice.synthesizeSpeechWithLocalFallback=async()=>{throw Object.assign(Error('no credit'),{status:429});};0`);
  await order('finance', 'comparar outras contas inventadas'); await card(); assert.ok(await until('T.mac.length')); assert.match(await page('T.mac.join(" ")'), /Eu ficaria/); assert.ok(await until('!speakingNow')); await page('JarvisVoice.synthesizeSpeechWithLocalFallback=T.read;0'); console.log('ok: the Mac reads it only when that voice fails');
  // A recording that starts silences it, and what was ordered before it is not read after it.
  await page(`T.play=playAudioBuffer;playAudioBuffer=async(_a,_c,on)=>{on?.();await new Promise(r=>{currentAudioSettle=r;});};0`);
  await order('training', 'sugerir um treino inventado'); await card(); assert.ok(await until('speakingNow&&T.spoken.length')); await page(`dispatchShowcase({type:'enter'});0`); assert.ok(await until('!speakingNow&&!telling', 3000), 'recording silences it');
  await page(`dispatchShowcase({type:'exit'});playAudioBuffer=T.play;T.spoken=[];transcribing=true;tellAloud({lang:'pt',text:'De antes da gravação.'});dispatchShowcase({type:'enter'});dispatchShowcase({type:'exit'});transcribing=false;0`); assert.ok(await until('!telling')); assert.deepEqual(await page('[T.spoken,T.mac].flat().filter(x=>/De antes/.test(x))'), []); console.log('ok: a recording silences a delivery, and one from before it is not read after it');

  // ---- Classic conversation: it waits for him, then listens again ----
  await page(`T.rec=0;startRecording=async()=>{T.rec++;recorder={state:'recording',stop(){this.state='inactive';this.onstop?.();}};voiceLoop.setPhase('listening');};voiceLoop.tap();hearingHim=true;0`);
  await order('analyst', 'analisar números inventados'); isShort(await card()); await wait(1500); assert.deepEqual(await page('[T.spoken.length,T.rec]'), [0, 1], 'he is speaking: it waits');
  await page('hearingHim=false;0'); assert.ok(await until('T.spoken.length')); assert.ok(await until('T.rec===2')); assert.deepEqual(await page('[voiceLoop.active,voiceLoop.phase,speakingNow]'), [true, 'listening', false]); console.log('ok: in the classic conversation it waits for him, speaks, and listens again');
  await page(`voiceLoop.fail();recorder=null;0`);

  await page(`tellMission({id:'fake',status:'question',to:'finance',lang:'pt',spent:0,tasks:[],teams:[],objection:'FICTITIOUS PRIVATE OBJECTION'});0`);
  assert.ok(!(await page('history.at(-1).content')).includes('FICTITIOUS PRIVATE OBJECTION'));
  assert.ok(await until('!telling'));await page(`openQuestion=null;document.querySelectorAll('#messages .orderChoices').forEach(x=>x.dataset.seen=1);0`);
  // ---- Live conversation ----
  await page(`JarvisRealtime.RealtimeVoiceClient.prototype.connect=async function(){this._closed=false;this._pc={close(){},getStats:async()=>new Map()};this._mic={getTracks:()=>[]};this._dc={readyState:'open',send:s=>T.sent.push(JSON.parse(s)),close(){}};this._setState('listening');T.c=this;};approveVoice=async()=>({over:false});window.jarvisAPI&&startRealtime();0`);
  assert.ok(await until('realtimeActive&&!!T.c')); await page(`T.ev=e=>T.c._onMessage(JSON.stringify(e));T.ev({type:'input_audio_buffer.speech_started',item_id:'u0'});0`);
  await order('designer', 'planejar uma semana inventada'); isShort(await card()); await wait(1200); assert.ok(!(await page('T.sent')).some(x => x.type === 'response.create'), 'he is speaking: it waits');assert.equal(await page('T.spoken.length'),0);
  await page(`T.ev({type:'input_audio_buffer.speech_stopped',item_id:'u0'});T.ev({type:'response.created',response:{id:'r0'}});T.ev({type:'response.done',response:{id:'r0',status:'completed',output:[]}});0`);
  assert.ok(await until('T.spoken.length')); assert.equal(await page('T.voice'),'cedar'); assert.equal(await page('T.mutedAtRead'),true);
  assert.ok(await until('!telling')); assert.deepEqual(await page('[T.c.muted,T.c.state,orb.className]'),[false,'listening','listening']);
  assert.ok(!(await page('T.sent')).some(x=>x.type==='response.create'),'not a generative response');
  assert.match(await page('T.spoken.join(" ")'),/Designer terminou\. Eu ficaria/);
  await order('training','sugerir outro treino inventado');isShort(await card());assert.ok(await until('T.spoken.length'));
  assert.ok(await until('!telling')); assert.equal(await page('T.voice'),'cedar');
  assert.ok(!JSON.stringify(await page('T.sent')).includes('Modelo Alfa'),'protected words never enter live context');
  assert.match(await page('history.at(-1).content'),/entrega guardada/);assert.ok(!(await page('history.at(-1).content')).includes('Alfa'));
  assert.deepEqual(await page('T.mac'),[]);
  await page(`T.spoken=[];T.mac=[];paidRoom=async()=>'ceiling';tellAloud({lang:'pt',kept:true,text:'Entrega fictícia pronta.'});0`);
  assert.ok(await until('T.mac.length&&!telling'));assert.deepEqual(await page('T.spoken'),[]);
  assert.deepEqual(await page('[T.c.muted,orb.className]'),[false,'listening']);
  // A fallback belonging to an older connection cannot continue or restore that connection's UI.
  await page(`T.mac=[];T.resume=null;speakSystem=async t=>{T.mac.push(t);await new Promise(r=>T.resume=r);};readLiveOnMac(T.c,'Primeira frase. '.repeat(400),2);0`);
  assert.ok(await until('T.resume!==null'));await page(`T.c._session++;T.c._setState('reconnecting');T.c._setState('listening');T.resume();0`);
  assert.ok(await until('!liveMac'));assert.equal(await page('T.mac.length'),1);assert.equal(await page('realtimeActive'),true);
  console.log('AGENT DELIVERY OK'); app.exit(0);
}).catch(e => { console.error('AGENT DELIVERY FAILED', e && e.stack || e); app.exit(1); });
