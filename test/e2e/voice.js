'use strict';
// Reading a reply aloud inside the real app, with an invented OpenAI in the page. Nothing
// goes to the network and nothing is spent.
//   electron test/e2e/voice.js <new empty folder>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('voice.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: voice.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); os.homedir = () => base; app.setPath('userData', path.join(base, 'data'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
setTimeout(() => { console.error('TIMEOUT'); app.exit(3); }, 90000).unref?.();
require('../../main.js');
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(r => setTimeout(r, 50));
  const win = BrowserWindow.getAllWindows()[0], page = code => win.webContents.executeJavaScript(code, true);
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await new Promise(r => setTimeout(r, 1500));
  await page(`window.OUT=t=>[{id:'item_1',object:'realtime.item',type:'message',status:'completed',role:'assistant',content:[{type:'output_audio',transcript:t}]}];window.T={plan:[],sockets:0,mac:0,said:[],labels:[]};
    const play=playAudioBuffer;playAudioBuffer=(...a)=>{T.played++;return play(...a);};
    settings.keys.openai='sk-invented';settings.speakReplies=true;settings.interruptible=false;lastLang='pt';
    window.fetch=async()=>new Response(JSON.stringify({value:'ek_x'}),{status:T.refuse||200});
    window.WebSocket=class{constructor(){T.sockets++;const good=T.plan.shift();setTimeout(()=>{if(!good)return this.onerror();this.onopen();if(T.slow)T.late++;},T.slow||20);}
      send(raw){T.sent++;const pcm=btoa(String.fromCharCode(...new Uint8Array(4800)));this.onmessage({data:JSON.stringify({type:'response.output_audio.delta',delta:pcm})});const script=JSON.parse(raw).response.input[0].content[0].text.replace(/<\\/?read_aloud>/g,'');if(T.hold){if(T.late===undefined)return;setTimeout(()=>{for(const e of [{type:'response.output_audio.delta',delta:pcm},{type:'response.output_audio_transcript.done',transcript:script},{type:'response.done',response:{status:'completed',output:OUT(script),usage:null}}])this.onmessage({data:JSON.stringify(e)});T.late++;},700);return;}if(T.said1!==null)this.onmessage({data:JSON.stringify({type:'response.output_audio_transcript.done',transcript:T.said1||script})});this.onmessage({data:JSON.stringify({type:'response.done',response:{status:'completed',output:T.empty?[]:OUT(T.said1||script),usage:null}})});}close(){}};
    speakSystem=async()=>{T.mac++;T.labels.push(orbState.textContent);};
    const add=addMsg;addMsg=(role,text,...rest)=>{T.said.push(text);return add(role,text,...rest);};window.confirm=()=>T.yes!==false;0`);
  const run = (plan, extra = '') => page(`(async()=>{T.plan=${JSON.stringify(plan)};T.sockets=T.mac=T.played=0;T.said1='';T.empty=T.hold=false;T.slow=T.sent=0;T.late=undefined;T.said=[];T.labels=[];${extra};await speak('Uma resposta curta para ler.',true);return JSON.parse(JSON.stringify(T));})()`);
  let r = await run([true]); assert.deepEqual([r.sockets, r.mac, r.said.length], [1, 0, 0]); console.log('ok: the usual voice reads');
  r = await run([false, true]); assert.deepEqual([r.sockets, r.mac, r.said.length], [2, 0, 0]); console.log('ok: a dropped connection is tried again and the usual voice reads');
  r = await run([false, false]); assert.deepEqual([r.sockets, r.mac], [2, 1]); assert.match(r.said.join(), /Usei a voz do Mac/); assert.match(r.labels.join(), /voz do Mac/); console.log('ok: twice dropped, the Mac voice says why, in the chat and on screen');
  r = await run([], 'T.refuse=429'); assert.deepEqual([r.sockets, r.mac], [0, 1]); assert.match(r.said.join(), /cr\u00e9ditos/); console.log('ok: no credits is not tried again');
  r = await run([], 'T.refuse=0;T.yes=false'); assert.deepEqual([r.sockets, r.mac], [0, 1]); assert.match(r.said.join(), /n\u00e3o foi autorizada/); console.log('ok: a declined question is said too');
  // A reading that is not the text is never played, nor paid again: the Mac voice reads it.
  r = await run([true, true], "T.yes=true;T.said1='Uma resposta longa para ler.'"); assert.deepEqual([r.sockets, r.played, r.mac], [1, 0, 1]); assert.match(r.said.join(), /n\u00e3o p\u00f4de ser confirmada/); console.log('ok: a changed word is not played, and the Mac voice reads the text');
  r = await run([true, true], 'T.said1=null;T.empty=true'); assert.deepEqual([r.sockets, r.played, r.mac], [1, 0, 1]); console.log('ok: without a transcript nothing is played either');
  r = await run([true, true], 'T.empty=true'); assert.deepEqual([r.sockets, r.played, r.mac], [1, 0, 1]); console.log('ok: a reply whose final list is empty is not played nor paid again, and the Mac voice reads');
  r = await run([true, true], 'T.hold=true;setTimeout(stopSpeaking,400)'); assert.deepEqual([r.sockets, r.played, r.mac], [1, 0, 0]); console.log('ok: stopped while it waits: no late audio and no Mac voice');
  // The service answers in full, but after the stop.
  const late = async extra => { await run([true, true], 'T.late=0;setTimeout(stopSpeaking,300);' + extra); await new Promise(r => setTimeout(r, 900)); r = await page('JSON.parse(JSON.stringify(T))'); return [r.sockets, r.sent, r.late, r.played, r.mac]; };
  assert.deepEqual(await late('T.hold=true'), [1, 1, 1, 0, 0]); console.log('ok: stopped, and the whole reply comes late: nothing is played, asked again or read by the Mac');
  assert.deepEqual(await late('T.slow=700'), [1, 0, 1, 0, 0]); console.log('ok: stopped before the connection opens: the text is never sent');
  const local = "settings.localVoice={enabled:true,baseUrl:'http://127.0.0.1:9/v1',voice:''};localSynthesizeViaMain=async()=>{throw Error('unreachable')};T.yes=true;";
  r = await run([true, true], local + "T.room=await mnemonicCall('company-get')"); assert.deepEqual([r.sockets, r.mac], [0, 1]); assert.match(r.said.join(), /voz local/); assert.ok(!/key is saved/.test(r.said.join())); console.log('ok: local voice closed and no ceiling: the Mac voice, without a question, says why');
  r = await run([true, true], local + "paidRoom=async()=>'ok';allow=async()=>({ok:true})"); assert.deepEqual([r.sockets, r.mac, r.said.length], [1, 0, 1]); assert.match(r.said[0], /Uso a voz da OpenAI/); console.log('ok: local voice closed, inside the ceiling: the usual voice reads, and it is said');
  r = await run([true, true], local); assert.deepEqual([r.sockets, r.mac, r.said.length], [1, 0, 0]); console.log('ok: and it is said only once');
  r = await run([true], local + "allow=async()=>null;localSynthesizeViaMain=async()=>({audio:JarvisReadAloud.pcmToWav([new Uint8Array(4800)]),contentType:'audio/wav'})"); assert.deepEqual([r.sockets, r.mac, r.said.length], [0, 0, 0]); console.log('ok: when the local voice answers, nothing is paid or said');
  const log = fs.readFileSync(path.join(base, 'data', 'voice-log.txt'), 'utf8'); for (const c of ['openai', 'retry', 'failed', 'unfaithful', 'credits', 'declined']) assert.ok(log.includes('| ' + c + ' |'), c); assert.ok(!log.includes('sk-'));
  console.log('VOICE OK'); app.exit(0);
}).catch(e => { console.error('VOICE FAILED', e && e.stack || e); app.exit(1); });
