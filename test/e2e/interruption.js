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
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 90000).unref?.();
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

  // The AI answers late: he stopped it meanwhile.
  r = await page(`(async()=>{ask=T.ask;T.read=[];T.extra=[];JarvisBrain.chooseBrain=()=>({provider:'anthropic',model:'m',label:'IA'});textUse=()=>({});
    JarvisBrain.callBrainRouted=async o=>{T.extra.push(o.systemExtra||'');await new Promise(r=>setTimeout(r,500));return {text:'Resposta atrasada inventada.',brain:{provider:'anthropic',model:'m',label:'IA',reason:'x'},usage:null,costUsd:0};};
    const one=origAsk('me conta uma curiosidade',{voice:true});setTimeout(stopSpeaking,200);await one;const late=T.read.length,shown=document.querySelector('#messages').textContent.includes('Resposta atrasada inventada.');
    await origAsk('me conta outra',{voice:true});const spoken=T.read.length;settings.speakReplies=false;await origAsk('e outra',{});return {late,shown,spoken,extra:T.extra.map(x=>/read aloud/.test(x))};})()`);
  assert.deepEqual(r, { late: 0, shown: true, spoken: 1, extra: [true, true, false] }); console.log('ok: stopped while he thinks: the answer is on screen and is never read late; only spoken answers are asked to be short');

  // Times: numbers only, shown when asked for.
  r = await page(`(async()=>{settings.speakReplies=true;voiceClock={ended:Date.now()-2000,heard:Date.now()-1500};await speak('Uma resposta curta.',true);await ask('tempos da voz');return {kept:localStorage.getItem('jarvis.voiceTimes'),text:document.querySelector('#messages').textContent};})()`);
  assert.match(r.text, /Voz clássica[\s\S]*Do fim da sua frase até eu começar a falar[\s\S]*Interrupções: \d+/); assert.doesNotMatch(r.kept, /mercados|horas|resposta/i); console.log('ok: "tempos da voz" shows the times, and only numbers are kept');
  console.log('INTERRUPTION OK'); app.exit(0);
}).catch(e => { console.error('INTERRUPTION FAILED', e && e.stack || e); app.exit(1); });
