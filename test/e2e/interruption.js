'use strict';
// Speaking over a reply inside the real app: the microphone, the voice and the AI are
// invented in the page. Nothing goes to the network and nothing is spent.
//   electron test/e2e/interruption.js <new empty folder>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('interruption.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: interruption.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 180000).unref?.();
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 1500));
  // A clip is { words, after }: what was transcribed, and for how long it went on.
  await page(`window.T={clips:[],asked:[],read:[],played:0,delay:0};
    settings.keys.openai='sk-invented';settings.speakReplies=true;settings.interruptible=true;lastLang='pt';window.confirm=()=>true;
    allow=async()=>({ok:true});paidRoom=async()=>'ok';settle=async()=>{};metered=async(_h,run)=>run();window.fetch=async()=>{throw Error('no network')};
    const wav=JarvisReadAloud.pcmToWav([new Uint8Array(24000*2*6)]);
    JarvisVoice.synthesizeSpeechWithLocalFallback=async o=>{T.read.push(o.text);return {audio:wav.buffer||wav,contentType:'audio/wav',provider:'local',modelUsed:'x'};};
    const mic={strict:1,stricter(){T.stricter=(T.stricter||0)+1;},heardHim(){},cancel(){this.job?.(null);this.job=null;},close(){this.cancel();},
      listen(o={}){this.cancel();T.waits.push(o.timeoutMs||0);return new Promise(done=>{this.job=done;const c=T.clips.shift();
        if(!c){if(o.timeoutMs)setTimeout(()=>done(null),150);return;}
        setTimeout(()=>{T.paused=null;o.onStart?.();T.paused=T.el?.paused;const f=[1];f.after=c.after;f.words=c.words;setTimeout(()=>done(f),60);},c.wait||400);});}};
    T.waits=[];openEar=async()=>ear=mic;closeEar=()=>{mic.cancel();ear=null;};clipWords=async f=>f.words;
    const play=playAudioBuffer;playAudioBuffer=(...a)=>{T.played++;const p=play(...a);T.el=currentAudio;return p;};
    T.ask=ask;ask=async(t,o)=>{T.asked.push(t);await speak('Resposta inventada.',true);};0`);
  const LONG = 'Os mercados caíram dois por cento durante a noite inventada. O seu treino de hoje é uma corrida leve no parque inventado.';
  const run = async (clips, extra = '') => page(`(async()=>{T.clips=${JSON.stringify(clips)};T.asked=[];T.read=[];T.played=0;T.waits=[];T.stricter=0;history=[];const from=document.querySelectorAll('#messages .msg').length;${extra};
    const start=Date.now();await Promise.race([speak(${JSON.stringify(LONG)},true),new Promise(r=>setTimeout(r,14000))]);await new Promise(r=>setTimeout(r,300));
    return {asked:T.asked,read:T.read,played:T.played,ms:Date.now()-start,speaking:speakingNow,held:heldTurns.length,waits:T.waits,stricter:T.stricter,orb:T.orb,said:history.map(m=>m.content)};})()`);

  let r = await run([{ words: 'por que os mercados caíram dois por cento?', after: 1500 }]);
  assert.deepEqual(r.asked, ['por que os mercados caíram dois por cento?']); assert.equal(r.played, 2, 'the reply and the answer'); assert.deepEqual([r.speaking, r.held], [false, 0]); assert.ok(r.waits.includes(6000));
  console.log('ok: a question that repeats his words is answered, and he does not go back by himself');
  r = await run([{ words: 'os mercados caíram dois por cento', after: 170 }]);
  assert.deepEqual([r.asked.length, r.played, r.stricter], [0, 1, 1]); assert.ok(r.ms > 5500, 'the reply went on to its end'); console.log('ok: a short leak of his own voice is echo, and the reply goes on');
  r = await run([{ words: 'que horas são?', after: 900 }, { words: 'pode continuar', after: 500, wait: 100 }]);
  assert.deepEqual(r.asked, ['que horas são?']); assert.equal(r.played, 2); assert.ok(r.ms > 7000, 'the rest was heard: ' + r.ms); assert.equal(r.held, 0); console.log('ok: "pode continuar" picks up the rest, without reading or paying for it again');
  r = await run([{ words: 'para', after: 200 }]);
  assert.deepEqual([r.asked.length, r.played, r.speaking, r.held], [0, 1, false, 0]); assert.ok(r.ms < 3000); console.log('ok: "para" ends it, with nothing after');
  r = await run([{ words: 'que horas são?', after: 900 }, { words: 'para', after: 200, wait: 100 }]);
  assert.equal(r.played, 2); assert.equal(r.held, 0); assert.ok(r.ms < 12000); console.log('ok: "para" after an answer does not bring the old reply back');

  r = await run([{ words: 'mercados caíram dois por', after: 1500 }, { words: 'que horas são?', after: 900, wait: 100 }]);
  assert.deepEqual(r.asked, ['que horas são?']); console.log('ok: when it may be either voice nothing is answered, and what he says again in the silence is');
  r = await run([{ words: 'mercados caíram dois por', after: 1500 }]); assert.deepEqual([r.asked.length, r.played, r.held, r.speaking], [0, 1, 0, false]); assert.ok(r.ms > 5500); assert.ok(r.waits.includes(4000)); console.log('ok: and if nobody says anything, the reply goes on');
  r = await run([1, 2, 3].map(() => ({ words: '', after: 100 }))); assert.equal(r.asked.length, 0); assert.match(await page(`document.querySelector('#messages').textContent`), /para me parar, use o botão de voz/); console.log('ok: after three false alarms he says that he no longer listens in this reply');

  // From here on, the real ask(), with an AI and data that take their time.
  await page(`(()=>{ask=T.ask;T.n=0;JarvisBrain.connectedBrains=()=>[];JarvisBrain.chooseBrain=()=>({provider:'anthropic',model:'m',label:'IA'});textUse=()=>({});
    JarvisBrain.callBrainRouted=async o=>{const n=++T.n;(T.extra=T.extra||[]).push(o.systemExtra||'');await new Promise(r=>setTimeout(r,/lenta/.test(o.text)?700:100));return {text:'Resposta inventada '+n+'.',brain:{provider:'anthropic',model:'m',label:'IA',reason:'x'},usage:null,costUsd:0};};
    dayMail=async()=>{await new Promise(r=>setTimeout(r,700));return {ok:true,connected:true,importantCount:1,unread:1,important:[{from:'Banco Inventado',subject:'X'}]}};speakSystem=async t=>{T.read.push(t)};})()`);
  const late = (first, then) => page(`(async()=>{T.read=[];T.n=0;history=[];const box=document.querySelector('#messages'),from=box.children.length;const one=ask(${JSON.stringify(first)},{voice:true});await new Promise(r=>setTimeout(r,300));${then};await one;await new Promise(r=>setTimeout(r,900));
    const shown=[...box.children].slice(from).map(x=>x.textContent).join('|');return {read:T.read.slice(),shown,kept:JSON.stringify(history),calls:T.n};})()`);
  r = await late('me conta uma história lenta', 'stopSpeaking()'); assert.deepEqual(r.read, []); assert.match(r.shown, /Resposta que você interrompeu/); assert.ok(!/Resposta inventada/.test(r.kept));
  r = await late('me conta uma história lenta', `await ask('me conta outra coisa',{voice:true})`); assert.equal(r.read.length, 1); assert.match(r.read[0], /inventada 2/); assert.ok(!/inventada 1/.test(r.shown), 'the replaced answer is not shown');
  r = await late('me conta uma história lenta', 'showcaseState.active=true'); await page('showcaseState.active=false'); assert.deepEqual(r.read, []); assert.ok(!/Resposta inventada/.test(r.shown));
  r = await late('tenho algum email importante?', 'stopSpeaking()'); assert.deepEqual(r.read, []); assert.ok(!/Banco/.test(r.shown)); assert.equal(r.calls, 0);
  r = await late('tenho algum email importante?', `await ask('me conta outra coisa',{voice:true})`); assert.equal(r.read.length, 1); assert.ok(!/Banco/.test(r.shown));
  r = await late('tenho algum email importante?', '0'); assert.equal(r.read.length, 1); assert.match(r.shown, /Banco Inventado/);
  console.log('ok: with the real ask(), an answer he stopped, replaced or filmed over is never read, whether it comes from the AI or from his data');
  // Stopped while the request is still being read: the action does not happen.
  r = await page(`(async()=>{T.done=0;const was=[readRequest,doAction];JarvisUnderstand.worthAsking=()=>true;JarvisBrain.connectedBrains=()=>['x'];readRequest=async()=>{await new Promise(r=>setTimeout(r,500));return [{type:'intent',intent:{type:'x'}},{type:'intent',intent:{type:'y'}}]};doAction=async()=>{T.done++};
    const one=ask('vê isso para mim quando der jeito',{voice:true});await new Promise(r=>setTimeout(r,250));stopSpeaking();await one;const stopped=T.done;await ask('vê isso para mim quando der jeito',{voice:true});[readRequest,doAction]=was;JarvisBrain.connectedBrains=()=>[];return {stopped,after:T.done};})()`);
  assert.deepEqual(r, { stopped: 0, after: 2 }); console.log('ok: a request stopped while it is being understood does nothing, and the same one said again runs once');
  // Heard, and stopped before it is sent: nothing is paid.
  r = await page(`(async()=>{T.n=0;T.back=[];const was=[allow,settle];allow=async()=>{await new Promise(r=>setTimeout(r,400));return {ok:true}};settle=async(_h,v)=>{T.back.push(v)};const one=ask('me conta mais uma',{voice:true});await new Promise(r=>setTimeout(r,200));stopSpeaking();await one;[allow,settle]=was;return {calls:T.n,back:T.back};})()`);
  assert.deepEqual(r, { calls: 0, back: [0] }); console.log('ok: stopped before it is sent, the AI is not called and the reserve goes back');
  r = await page(`(async()=>{T.extra=[];await ask('me conta uma',{voice:true});settings.speakReplies=false;await ask('me conta outra',{});return T.extra.map(x=>/read aloud/.test(x));})()`); assert.deepEqual(r, [true, false]); console.log('ok: only spoken answers are asked to be short');

  // Times: numbers only, shown when asked for.
  r = await page(`(async()=>{settings.speakReplies=true;voiceClock={ended:Date.now()-2000,heard:Date.now()-1500};await speak('Uma resposta curta.',true);await ask('tempos da voz');return {hist:JSON.stringify(history),kept:localStorage.getItem('jarvis.voiceTimes'),text:document.querySelector('#messages').textContent};})()`);
  assert.ok(!/Voz clássica/.test(r.hist), 'the report stays out of the conversation'); assert.match(r.text, /Voz clássica[\s\S]*Do fim da sua frase até eu começar a falar[\s\S]*Interrupções: \d+/); assert.doesNotMatch(r.kept, /mercados|horas|resposta/i); console.log('ok: "tempos da voz" shows the times, and only numbers are kept');
  console.log('INTERRUPTION OK'); app.exit(0);
}).catch(e => { console.error('INTERRUPTION FAILED', e && e.stack || e); app.exit(1); });
