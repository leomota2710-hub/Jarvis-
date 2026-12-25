'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),path=require('node:path');
const U=require('../renderer/understand'),Company=require('../renderer/company'),Core=require('../renderer/agent-core'),
 Cmd=require('../renderer/commander'),B=require('../renderer/bargein'),R=require('../renderer/realtime'),G=require('../renderer/garmin'),V=require('../renderer/voice-tools');
const action=(what='',when='',to='')=>({do:'order_agent',what,when,to});
test('untrusted intent fields cannot turn malformed agent targets into JARVIS orders',()=>{
 for(const a of [action('write a draft','',42),action('write a draft','',''),action('write a draft','','Scout: Editor'),{do:'order_agent',what:'write a draft',to:'Scout'}]){
  assert.deepEqual(U.read({actions:[a]}),[]);
 }
 assert.equal(U.read({actions:[action('write a draft','','Scout')],extra:true}),null);
 assert.deepEqual(U.read({actions:[action('write a draft','','Scout:')]}),[{type:'order',to:'Scout',task:'write a draft'}]);
 assert.equal(V.checkArgs('open_article',{number:true}).ok,false);
 assert.equal(V.checkArgs('open_article',{number:'1'}).ok,false);
 assert.equal(V.checkArgs('order_agents',{to:'Scout: Editor',task:'write a draft'}).ok,false);
 assert.equal(V.checkArgs('order_agents',{to:'Scout',task:'x'.repeat(1501)}).ok,false);
});
test('remarks and hypothetical agent requests do not auto-start; clear shorthand and imperatives still work',()=>{
 const sure=text=>Company.parseOrder(text,Core.DEFAULTS)?.sure;
 for(const text of ['Scout: será que você consegue pesquisar isso?', 'Editor: você fez um bom trabalho', 'Scout: talvez pesquise mais tarde', 'quero que o Editor editou o vídeo', 'Scout: obrigado','Scout: perfeito','@Editor editou o vídeo ontem'])assert.equal(sure(text),false,text);
 assert.equal(Company.parseOrder('Reel:',Core.DEFAULTS),null);
 for(const text of ['Scout: bitcoin','Scout: pesquise o que ele fez', '@Editor corta o vídeo', 'quero que o Editor edite meu vídeo','quero que o Scout pesquise por que chove?'])assert.equal(sure(text),true,text);
});
test('agent memory selects newest eligible finished delivery of the same addressed recipient',()=>{
 const now=Date.parse('2026-12-25T13:00:00Z'),mk=(o)=>({to:'team:content',status:'done',finished:'2026-12-25T10:00:00Z',goal:'fictional project',report:'older direct result',tasks:[],teams:[],...o});
 const records=[mk({to:'',report:'mixed other team information',teams:[{id:'content'}],finished:'2026-12-25T12:30:00Z'}),mk({status:'cancelled',report:'cancelled',finished:'2026-12-25T12:10:00Z'}),mk({report:'future',finished:'2026-12-25T23:00:00Z'}),mk({}),mk({report:'newest direct result',finished:'2026-12-25T11:00:00Z'})];
 assert.match(Cmd.latestWork(records,'team:content',now),/newest direct result/);
 assert.equal(Cmd.latestWork(records.slice(0,3),'team:content',now),'');
 assert.equal(Cmd.latestWork([mk({to:'writer',status:'interrupted',tasks:[{agent:{id:'writer'},status:'review',result:'uncertain'}]})],'writer',now),'');
});
test('ear wait resolves if audio frames stop; quieter follow-up is heard after echo alarms',async()=>{
 const ear=new B.Ear();for(let i=0;i<20;i++)ear.stricter();
 assert.equal(ear.strict,1.6**3);
 const wait=ear.listen({timeoutMs:25});await Promise.all([wait.then(x=>assert.equal(x,null)),new Promise(r=>setTimeout(r,40))]);
 let started=0;const reply=ear.listen({onStart:()=>started++});
 for(let i=0;i<5;i++)ear.push(new Float32Array(B.FRAME).fill(.001));
 for(let i=0;i<3;i++)ear.push(new Float32Array(B.FRAME).fill(.025));
 assert.equal(started,1);ear.cancel();assert.equal(await reply,null);
});
test('a follow-up question that repeats spoken words is not mistaken for echo',()=>{
 const spoken='The markets fell two percent overnight.';
 assert.equal(B.judge('The markets fell two percent',{spoken}),'echo');
 assert.equal(B.judge('The markets fell two percent why?',{spoken}),'request');
});
test('interrupted or duplicated realtime response events cannot run tools or revive stale audio',()=>{
 const sent=[],states=[],usage=[],tools=[],transcripts=[];
 const client=new R.RealtimeVoiceClient({onState:(s)=>states.push(s),onUsage:u=>usage.push(u),onAssistantTranscript:s=>transcripts.push(s),onToolCall:(...a)=>tools.push(a)});
 client._closed=false;client._dc={readyState:'open',send:s=>sent.push(JSON.parse(s))};client._audio={muted:false};
 const emit=o=>client._onMessage(JSON.stringify(o));
 const start=id=>{emit({type:'response.created',response:{id}});emit({type:'response.output_audio_transcript.delta',response_id:id,item_id:'item-'+id,delta:'reply '+id});emit({type:'output_audio_buffer.started',response_id:id});};
 start('old');client.interrupt();start('new');
 emit({type:'response.output_audio_transcript.delta',response_id:'old',item_id:'item-old',delta:'late'});
 emit({type:'output_audio_buffer.started',response_id:'old'});
 const late={type:'response.done',response:{id:'old',status:'completed',usage:{},output:[{type:'function_call',name:'order_agents',call_id:'bad',arguments:'{}'}]}};
 emit({...late,response:{...late.response,usage:null}});emit(late);emit(late);
 assert.equal(client._activeResponseId,'new');assert.equal(client._playing,'new');assert.equal(client.state,'speaking');assert.equal(usage.length,1);assert.equal(tools.length,0);assert.ok(!transcripts.some(t=>t.includes('late')));
 emit({type:'response.done',response:{id:'new',status:'completed',usage:{}}});
 emit({type:'output_audio_buffer.stopped',response_id:'new'});assert.equal(client.state,'listening');assert.equal(usage.length,2);
});
test('Garmin detail refuses unrecognised columns, unrelated sport zones and duplicate samples',()=>{
 assert.deepEqual(G.readings([[1,60]],[{index:0,key:'timestamp'},{index:1,key:'not-a-value'}],'index','key',/heart/i,[25,240]),[]);
 const row={sport:'CYCLING',zone1Floor:90,zone2Floor:110,zone3Floor:130,zone4Floor:150,zone5Floor:170};
 assert.equal(G.zoneFloors([row],true),null);
 assert.equal(G.zoneSeconds([{t:1,v:100},{t:1,v:110},{t:2,v:120}],[90,110,130,150,170],0,1000),null);
});
test('opening-day boundary remains 04:00 across daylight-saving changes',()=>{
 const file=path.resolve(__dirname,'../renderer/awaken.js');
 const result=execFileSync(process.execPath,['-e',`const A=require(${JSON.stringify(file)});process.stdout.write(JSON.stringify([A.dayKey(new Date(2026,2,29,3,30)),A.dayKey(new Date(2026,2,29,4,30)),A.dayKey(new Date(2026,9,25,3,30)),A.dayKey(new Date(2026,9,25,4,30))]))`],{env:{...process.env,TZ:'Europe/Dublin'},encoding:'utf8'});
 assert.deepEqual(JSON.parse(result),['2026-03-28','2026-03-29','2026-10-24','2026-10-25']);
});
test('Garmin activity-zone calculation uses an explicit GMT instant when provided',async()=>{
 const base=Date.parse('2026-12-25T08:00:00Z'),now=new Date('2026-12-25T13:00:00Z');
 const row={sport:'RUNNING',zone1Floor:90,zone2Floor:110,zone3Floor:130,zone4Floor:150,zone5Floor:170};
 const j=value=>({ok:true,status:200,text:async()=>JSON.stringify(value)});
 const r=await G.fetchHealth('fake',{now,performance:true,day:true,fetchFn:async url=>{
  if(url===G.TOKEN_URL)return {ok:true,text:async()=> 'fake-token'};
  if(url.includes('activities/search'))return j([{startTimeLocal:'2026-12-25 10:00:00',startTimeGMT:'2026-12-25 08:00:00',duration:180,distance:1000,activityType:{typeKey:'running'}}]);
  if(url.includes('dailyHeartRate'))return j({heartRateValues:[[base,100],[base+60000,120],[base+120000,140]]});
  if(url.includes('heartRateZones'))return j([row]);
  return j([]);
 }});
 assert.deepEqual(r.day.zones,[60,60,60,0,0]);
});
