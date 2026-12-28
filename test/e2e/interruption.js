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
  // The live conversation, with an invented service: what reaches it belongs to his turn.
  r = await page(`(async()=>{
    const say=(t,id,late)=>L.o.onUserTranscript(t,{delta:'',done:true,itemId:id,late:!!late}),hear=id=>L.o.onEvent({type:'input_audio_buffer.speech_started',item_id:id,audio_start_ms:0}),wait=ms=>new Promise(r=>setTimeout(r,ms));
    window.L={told:[],ran:[],turn:0,all:[]};const film=async on=>{dispatchShowcase({type:on?'enter':'exit'});await wait(60)};
    approveVoice=async()=>({over:false});chargeLive=async()=>{};cortexNotes=async()=>[];loadVault=async()=>{};settings.keys={...settings.keys,openai:'sk-invented-invented-invented',anthropic:'sk-ant-invented-invented-invented'};settings.realtimeVoice=true;
    const Real=JarvisRealtime.RealtimeVoiceClient;
    JarvisRealtime.RealtimeVoiceClient=class{constructor(o){L.o=o;this.connected=true;this.userBusy=false;this.session=0;L.client=this;L.all.push(this);this.told=[]}get turn(){return L.turn}async connect(){if(L.slowOpen)await new Promise(x=>{L.open=x})}disconnect(){this.session++;this.gone=true}setMuted(m){this.muted=m}updateInstructions(){}interrupt(){}reportResult(t){L.told.push(['say',t]);this.told.push(t)}injectContext(t){L.told.push(['know',t]);this.told.push(t)}};
    JarvisBrain.connectedBrains=()=>['anthropic'];window.jarvisAPI={...window.jarvisAPI,requestMic:null};
    const realExecute=executeIntent;executeIntent=async i=>{L.ran.push(i.type+':'+(i.query||''));await wait(L.slow||20);return {ok:true,long:true,privateResult:true,detail:'RESULTADO',speakText:'RESULTADO'}};
    const out={};lastLang='pt';history=[];await startRealtime();out.live=realtimeActive;
    const card=()=>{L.told=[];L.ran=[];showConfirmCard({type:'research',query:'barracas',lang:'pt'},{quiet:true})};
    hear('a');await wait(10);card();say('sim','a');await wait(60);out.early=[L.ran.length,webAsked()];
    hear('b');await wait(5);say('sim','b');await wait(80);out.yes=[L.ran.join(),JSON.stringify(L.told)];L.o.onAssistantTranscript('RESULTADO falado',{done:true});out.kept=JSON.stringify(history);
    card();await wait(5);hear('c');say('me conta outra coisa','c');out.subject=webAsked();hear('d');say('sim','d');await wait(60);out.subjectRan=L.ran.length;
    card();await wait(5);hear('e');L.o.onSpokenOver('para',{near:false,last:true});out.stop=webAsked();
    const later=async f=>{L.slow=150;card();await wait(5);hear('f');say('sim','f');await wait(40);await f();await wait(200);L.slow=0;return JSON.stringify(L.told)};
    out.next=await later(()=>{L.turn++});out.said=await later(()=>{hear('g');say('outra pergunta','g')});out.film=await later(()=>film(true));await film(false);
    // The same client, reconnected: not even the notice that something ended.
    out.session=await later(()=>{L.client.session++});
    // Asked before a recording that began and ended before the result: nothing, to anyone.
    out.filmedOut=await later(async()=>{await film(true);await film(false)});
    // What the service is given on each side of a recording.
    history=[{role:'user',content:'dentista às três'}];settings.useVault=true;cortexNotes=async()=>[{path:'n.md',text:'NOTA PRIVADA'}];
    const seen=()=>({history:JSON.stringify(L.o.history),notes:/NOTA PRIVADA/.test(L.o.instructions),rule:/is recording a video/.test(L.o.instructions),fresh:L.client!==was,gone:!!was.gone,muted:L.client.muted,on:realtimeActive});
    let was=L.client;await film(true);out.inside=seen();remember('user','oi, pessoal');was=L.client;await film(false);out.after=seen();
    // Switched on and off at once, and while a conversation is still opening.
    was=L.client;let made0=L.all.length;dispatchShowcase({type:'enter'});dispatchShowcase({type:'exit'});await wait(120);out.quick={...seen(),live:L.all.slice(made0-1).filter(c=>!c.gone).length};
    stopRealtime(true);L.slowOpen=true;const opening=startRealtime();await wait(20);was=L.client;dispatchShowcase({type:'enter'});L.slowOpen=false;L.open();await opening;await wait(120);out.opening={...seen(),open:L.all.filter(c=>!c.gone).length};
    // He ends it himself while the new one is being made: it stays ended.
    dispatchShowcase({type:'exit'});stopRealtime(true);await wait(120);out.byHim=realtimeActive;await startRealtime();history=[];settings.useVault=false;

    out.halt=await later(()=>{hear('h');say('para','h')});
    L.ran=[];const n=history.length;say('abre o spotify','z',true);await wait(60);out.late=[L.ran.length,history.length-n];
    // The real client, over an invented connection: an old reply and a new one, a tool that outlives its connection.
    const real=new Real(L.o),wire=()=>{const sent=[];real._closed=false;real._dc={readyState:'open',send:s=>sent.push(JSON.parse(s)),close(){}};return sent},ev=o=>real._onMessage(JSON.stringify(o)),made=id=>ev({type:'response.created',response:{id}}),words=(id,t)=>ev({type:'response.output_audio_transcript.done',response_id:id,item_id:'i'+id,transcript:t});
    wire();history=[];pendingRealtimeUser='pergunta nova';const wrote=[];const journal=JarvisBrain.journalEntry,place=settings.vaultPath;settings.writeMemory=true;settings.vaultPath='/invented/nowhere';JarvisBrain.journalEntry=e=>{const x=journal(e);wrote.push(x);return x};
    made('velha');real.interrupt();made('nova');words('velha','PALAVRAS VELHAS');out.oldKept=JSON.stringify([history,real.history,wrote]);out.asking=pendingRealtimeUser;out.shown=document.querySelector('#messages').lastChild.textContent;
    words('nova','palavras novas');out.newKept=JSON.stringify([history,real.history]);out.journal=wrote.length+(/VELHAS/.test(wrote.join())?' old':'');settings.writeMemory=false;settings.vaultPath=place;JarvisBrain.journalEntry=journal;
    showcaseState.active=true;const shownBefore=document.querySelector('#messages').childElementCount;made('v2');real.interrupt();words('v2','PALAVRAS VELHAS');out.filmed=document.querySelector('#messages').childElementCount-shownBefore;showcaseState.active=false;
    const outlive=async f=>{let end;real.opts.onToolCall=()=>new Promise(x=>{end=x});const sent=wire();const id='t'+Math.random();made(id);ev({type:'response.done',response:{id,status:'completed',output:[{type:'function_call',name:'get_health',call_id:'c'+id,arguments:'{}'}]}});await wait(5);const more=f()||sent;end({ok:true,x:'SEGREDO'});await wait(20);return JSON.stringify([sent,more,real.history])};
    out.kept2=await outlive(()=>{});out.replaced=await outlive(()=>{real._teardownTransport(false);return wire()});out.stopped=await outlive(()=>{voiceStops++});out.recorded=await outlive(()=>{dispatchShowcase({type:'enter'})});await film(false);out.recordedOut=await outlive(()=>{dispatchShowcase({type:'enter'});dispatchShowcase({type:'exit'})});await wait(120);
    card();const old=L.client;stopRealtime(true);out.ended=webAsked();out.told=L.told.length;executeIntent=realExecute;return out;})()`);
  assert.equal(r.live, true); assert.deepEqual(r.early, [0, true], 'a yes said before the card'); assert.match(r.yes[0], /^research:barracas$/); assert.match(r.yes[1], /^\[\["say".*RESULTADO/); assert.ok(!/RESULTADO/.test(r.kept), 'the answer told aloud is not kept');
  assert.equal(r.subject, false); assert.equal(r.subjectRan, 0, 'a yes after another subject'); assert.equal(r.stop, false);
  for (const k of ['next', 'said', 'film', 'halt']) assert.ok(!/RESULTADO|barracas/.test(r[k]) && !/"say"/.test(r[k]), k + ': ' + r[k]);
  for (const k of ['film', 'session', 'filmedOut']) assert.equal(r[k], '[]', k + ': not even a notice reaches another conversation: ' + r[k]);
  assert.deepEqual(r.inside, { history: '[]', notes: false, rule: true, fresh: true, gone: true, muted: false, on: true }); assert.match(r.after.history, /dentista[\s\S]*oi, pessoal/, 'his conversation is all there again'); assert.deepEqual({ ...r.after, history: '' }, { history: '', notes: true, rule: false, fresh: true, gone: true, muted: false, on: true });
  assert.equal(r.quick.live, 1, 'one conversation, whatever he presses'); assert.equal(r.quick.rule, false); assert.equal(r.opening.open, 1); assert.equal(r.opening.rule, true); assert.equal(r.opening.notes, false); assert.equal(r.opening.history, '[]'); assert.equal(r.byHim, false);
  console.log('ok: a recording closes the live conversation and opens another that knows nothing from before; afterwards all of it is back');
  assert.ok(!/VELHAS/.test(r.oldKept), r.oldKept); assert.equal(r.asking, 'pergunta nova', 'his question still waits for its own reply'); assert.match(r.shown, /Resposta interrompida: PALAVRAS VELHAS/); assert.match(r.newKept, /palavras novas.*palavras novas/); assert.equal(r.journal, '1'); assert.equal(r.filmed, 0);
  assert.match(r.kept2, /SEGREDO/); for (const k of ['replaced', 'stopped', 'recorded', 'recordedOut']) assert.ok(!/SEGREDO/.test(r[k]), k);
  console.log('ok: an interrupted reply is shown apart and enters nothing, and a tool that outlives its connection, a stop or the start of a recording tells nothing');
  assert.deepEqual(r.late, [0, 1], 'late words are kept and order nothing'); assert.equal(r.ended, false);
  console.log('ok: in the live conversation a yes answers only the card he saw, and nothing late is told, spoken or done in another turn');
  console.log('INTERRUPTION OK'); app.exit(0);
}).catch(e => { console.error('INTERRUPTION FAILED', e && e.stack || e); app.exit(1); });
