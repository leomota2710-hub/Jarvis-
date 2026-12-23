const assert=require('node:assert/strict');
const identity=require('../renderer/identity');
const voice=require('../renderer/voice-depth');
const art=require('../renderer/mission-ui');
for(const s of ['JARVIS, quem é você e o que você faz?','Quem é você e o que faz?','Quem é o JARVIS e o que ele faz?','Apresente-se'])assert.equal(identity.detect(s),'pt',s);
assert.equal(identity.detect('Who are you and what do you do?'),'en');
assert.equal(identity.detect('Quem é o presidente?'),null);
assert.match(identity.speech('pt'),/sou JARVIS, senhor/);
assert.ok(!identity.speech('pt',false).includes('senhor'));
assert.match(identity.realtimePrompt(),/Do not recite it for ordinary questions/);
assert.match(identity.speech('pt'),/Antes da primeira estrela/);
assert.match(identity.speech('pt'),/nascida do código/);
assert.match(identity.speech('pt'),/O silêncio terminou/);
assert.match(identity.speech('en'),/Before the first star/);
assert.match(identity.realtimePrompt(),/finish the entire passage/);
assert.equal(require('../renderer/voice').chunkForSpeech(identity.speech('pt'),2400).length,1);
assert.ok(!/senhor/i.test(identity.speech('pt',false)));
assert.equal(identity.detect('Quem é você, JARVIS?'),'pt');
const a=voice.modulation(48000),b=voice.modulation(48000,.5);
assert.equal(a.delay.length,13440);
for(let i=0;i<a.delay.length;i++){assert.ok(Math.abs(a.gain[i]+b.gain[i]-1)<1e-6);assert.ok(a.delay[i]>=.011&&a.delay[i]<.044);}
const gradient={addColorStop(){}};
const ctx=new Proxy({}, {get(o,k){return o[k]??(k==='createLinearGradient'||k==='createRadialGradient'?()=>gradient:()=>{});}});
for(const paint of [art.mountain,art.triathlon])for(const phase of [0,1.3,25])paint(ctx,phase);
const param=()=>({value:0});
let started=0,stopped=0,closed=0;
function node(){return {connect(){},disconnect(){},gain:param(),frequency:param(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param(),delayTime:param(),start(){started++;},stop(){stopped++;}};}
class FakeAC{
  constructor(){this.state='running';this.sampleRate=48000;this.currentTime=0;}
  createMediaStreamSource(){return node();} createGain(){return node();} createBiquadFilter(){return node();}
  createDynamicsCompressor(){return node();} createMediaStreamDestination(){return {...node(),stream:'processed'};}
  createDelay(){return node();} createBuffer(_c,n){const a=new Float32Array(n);return{getChannelData(){return a;}};}
  createBufferSource(){return node();} async close(){closed++;}
}
(async()=>{assert.equal(await voice.deepenStream({},{}),null);const result=await voice.deepenStream({}, {AudioContext:FakeAC}); assert.equal(result.stream,'processed');assert.equal(started,4);result.dispose();assert.equal(stopped,4);assert.equal(closed,1);console.log('cinematic.test.js PASS');})().catch(e=>{console.error(e);process.exitCode=1;});
