'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const M=require('../mnemonic-store'),C=require('../renderer/company'),Core=require('../renderer/agent-core'),Commander=require('../renderer/commander'),D=require('../diagnostics'),Sealed=require('../memory-sealed');
const model='claude-sonnet-5-6',order={goal:'Write a short fictional script',to:'writer',lang:'en',model,budget:0.5,queue:true,confirmed:true};
function fixture(fn){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarvis-security-'));try{return fn(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}
}
test('negative orders are not parsed; without a monthly ceiling every mission needs approval',()=>fixture(dir=>{
 assert.equal(C.parseOrder('Eu gostaria que o Editor não fizesse nada ainda',Core.DEFAULTS),null);
 assert.equal(C.parseOrder('I want the Editor to not do this',Core.DEFAULTS),null);
 const s=M.createStore(dir),c=(...a)=>s.dispatch(...a);
 try{
  c('company-settings',{ceiling:0,dailyCeiling:1});
  assert.equal(c('core-mission-create',{...order,confirmed:false,auto:true}).error,'approval');
  c('company-settings',{ceiling:5});
  const first=c('core-mission-create',order).mission,queued=c('core-mission-create',order).mission;
  assert.equal(queued.status,'queued');
  assert.equal(c('core-mission-save',{mission:{...first,status:'done',spent:0.4}}).ok,true);
  assert.equal(c('core-mission-start',{id:queued.id}).error,'approval');
  c('company-settings',{paused:true});
  assert.equal(c('core-mission-start',{id:queued.id,confirmed:true}).error,'paused');
  assert.equal(c('core-mission-create',order).error,'paused');
 }finally{s.close();}
 const reopened=M.createStore(dir);try{assert.equal(reopened.dispatch('company-get').settings.paused,true);assert.equal(reopened.dispatch('core-list').missions.find(m=>m.status==='queued').status,'queued');}finally{reopened.close();}
}));
test('daily and monthly limits constrain new work; daily counter rolls over',()=>fixture(dir=>{
 let now=new Date(2026,11,25,10),s=M.createStore(dir,()=>now),c=(...a)=>s.dispatch(...a);
 try{c('company-settings',{dailyCeiling:0.55,ceiling:1});
  const m=c('core-mission-create',order).mission;
  assert.equal(c('core-mission-save',{mission:{...m,status:'done',spent:0.3}}).ok,true);
  assert.equal(c('core-mission-create',order).error,'ceiling');
  now=new Date(2026,11,26,10);
  assert.equal(c('company-get').dailySpent,0);
  assert.ok(c('core-mission-create',order).ok);
 }finally{s.close();}
}));
test('persistent reservation survives process restart and consumes budget',()=>fixture(dir=>{
 let s=M.createStore(dir),c=(...a)=>s.dispatch(...a);
 c('company-settings',{ceiling:1,dailyCeiling:0.5});
 const m=c('core-mission-create',order).mission;
 assert.equal(c('core-mission-save',{mission:{...m,inFlight:0.2}}).ok,true);
 s.close();s=M.createStore(dir);
 try{
  const closed=c('core-list').missions[0];assert.equal(closed.status,'interrupted');assert.equal(closed.held,0.2);
  assert.equal(c('company-get').dailySpent,0.2);assert.equal(c('core-mission-create',order).error,'ceiling');
 }finally{s.close();}
}));
test('pause blocks new reservations, but settling an already sent request is allowed',()=>fixture(dir=>{
 const s=M.createStore(dir),c=(...a)=>s.dispatch(...a);
 try{
  const m=c('core-mission-create',order).mission;
  assert.equal(c('core-mission-save',{mission:{...m,inFlight:0.1}}).ok,true);
  c('company-settings',{paused:true});
  assert.equal(c('core-mission-save',{mission:{...m,inFlight:0,spent:0.03}}).ok,true);
  assert.equal(c('core-mission-save',{mission:{...m,inFlight:0.1,spent:0.03}}).error,'paused');
  assert.equal(c('company-get').dailySpent,0.03);
 }finally{s.close();}
}));
test('single job respects cost ceiling even if remaining amount is positive',()=>fixture(dir=>{
 const s=M.createStore(dir),c=(...a)=>s.dispatch(...a);
 try{
  c('company-settings',{dailyCeiling:0.00001});
  const j=c('core-job-create',{agentId:'editor',task:'Plan a fictional video',lang:'en'}).job;
  assert.equal(c('core-start',{id:j.id,provider:'anthropic',model,confirmed:true}).error,'ceiling');
 }finally{s.close();}
}));
test('a scoped health item stays out of other teams, and a search carrying card data never leaves',async()=>{
 const card={enabled:true,projects:['Private workout'],items:[{kind:'about',scope:'health',text:'Very sensitive health fact'},{kind:'priority',scope:'all',text:'Shared rule'}]};
 assert.match(C.cardText(card,'content'),/Private workout/);assert.doesNotMatch(C.cardText(card,'content'),/Sensitive health/);
 const sent=[],seen=[];let n=0;
 const m={...order,to:'scout',id:'example',status:'running',teams:[],tasks:[],report:'',spent:0,held:0,commandCost:0};
 await Commander.run({mission:m,agents:Core.DEFAULTS,card,save:async()=>({ok:true}),search:async q=>{sent.push(q);return[];},request:async body=>{
  seen.push(body);if(!body.output_config.format&&n++<2)return {costUsd:0.001,data:{stop_reason:'tool_use',content:[{type:'tool_use',id:'t'+n,name:'search_web',input:{query:n===1?'very sensitive health fact here':'philosophy short videos'}}]}};return {costUsd:0.001,data:{stop_reason:'end_turn',content:[{type:'text',text:body.output_config.format?'{"approved":true,"feedback":"ok"}':'work'}]}};
 }});
 assert.deepEqual(sent,['philosophy short videos']);assert.ok(seen.some(b=>b.tools));assert.ok(seen.every(b=>!/sensitive health/i.test(b.system)));
});
function fakeStorage(key=crypto.randomBytes(32)){
 return {isEncryptionAvailable:()=>true,encryptString(text){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);return Buffer.concat([iv,c.update(text,'utf8'),c.final(),c.getAuthTag()]);},
 decryptString(bytes){const d=crypto.createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));d.setAuthTag(bytes.subarray(-16));return Buffer.concat([d.update(bytes.subarray(12,-16)),d.final()]).toString('utf8');}};
}
test('secure backup is encrypted, recoverable to a fresh copy, and does not change live memory',()=>fixture(dir=>{
 const safe=fakeStorage();let now=new Date(2026,11,25,10),s=M.createStore(dir,()=>now,safe),c=(...a)=>s.dispatch(...a);
 c('add',{kind:'personal',text:'Fictional marker alpha'});s.close();now=new Date(2026,11,26,10);s=M.createStore(dir,()=>now,safe);
 try{
  const b=c('backup-status');assert.equal(b.encrypted,true);assert.equal(b.count,1);
  const folder=path.join(dir,'mnemosyne','backups'),file=b.files[0],bytes=fs.readFileSync(path.join(folder,file));
  assert.equal(bytes.includes(Buffer.from('SQLite format 3')),false);assert.equal(bytes.includes(Buffer.from('Fictional marker alpha')),false);
  c('add',{kind:'personal',text:'Fictional marker beta'});
  const dst=path.join(dir,'recovered.sqlite');assert.equal(s.recoverCopy(file,dst).ok,true);
  const db=new (require('node:sqlite').DatabaseSync)(dst,{readOnly:true});try{assert.equal(db.prepare('SELECT count(*) n FROM memories').get().n,1);}finally{db.close();}
  assert.equal(c('list').rows.length,2);
  assert.throws(()=>s.recoverCopy(file,dst));assert.throws(()=>s.recoverCopy(file,path.join(dir,'mnemosyne','memory-v1.sqlite')));
  bytes[bytes.length-1]^=1;fs.writeFileSync(path.join(folder,file),bytes);
  assert.throws(()=>s.recoverCopy(file,path.join(dir,'bad.sqlite')));
  assert.equal(fs.existsSync(path.join(dir,'bad.sqlite')),false);
 }finally{s.close();}
}));
test('unavailable key storage never falls back to plaintext and old copies remain intact',()=>fixture(dir=>{
 let now=new Date(2026,11,24,10),s=M.createStore(dir,()=>now);s.dispatch('add',{kind:'personal',text:'Fictional memory'});s.close();now=new Date(2026,11,25,10);s=M.createStore(dir,()=>now);s.close();
 const folder=path.join(dir,'mnemosyne','backups'),old=fs.readdirSync(folder);
 now=new Date(2026,11,26,10);s=M.createStore(dir,()=>now,{isEncryptionAvailable:()=>false});
 try{assert.equal(s.dispatch('backup-status').failed,true);assert.deepEqual(fs.readdirSync(folder),old);assert.equal(s.dispatch('list').rows.length,1);}finally{s.close();}
}));
test('diagnostics only reports aggregate numbers and credential presence',()=>{
 assert.deepEqual(D.summarizeMetrics([{cpu:{percentCPUUsage:12.3},memory:{workingSetSize:1024}},{cpu:{percentCPUUsage:3.1},memory:{workingSetSize:2048}}]),{processCount:2,cpuPercent:15.4,ramMiB:3});
 assert.deepEqual(D.summarizeMetrics([]),{processCount:0,cpuPercent:null,ramMiB:null});
 assert.deepEqual(D.services({openai:'test-secret',mailUser:'not-an-account',mailPassword:'test-secret'}),{openai:true,anthropic:false,meta:false,garmin:false,gmail:true});
});
test('pause during mission preflight releases the known-unsent reservation',async()=>{
 const signal=new AbortController(),m={...order,id:'example',status:'running',teams:[],tasks:[],report:'',spent:0,held:0,commandCost:0};
 let requests=0;
 const r=await Commander.run({mission:m,agents:Core.DEFAULTS,signal:signal.signal,
  save:async x=>{if(x.inFlight>0)signal.abort();return {ok:true};},
  request:async()=>{requests++;throw Error('must not send');}});
 assert.equal(r.status,'cancelled');assert.equal(r.held,0);assert.equal(r.inFlight,0);assert.equal(requests,0);
});
test('single task cancelled before send settles zero, no provider request',async()=>{
 const signal=new AbortController();let requested=0,result;
 await Core.execute({id:'j',provider:'anthropic',model,signal:signal.signal,
  call:async (action,p)=>{if(action==='core-start'){signal.abort();return {ok:true,runToken:'t',prompt:'sample'};}result=p;return {ok:true};},
  request:async()=>{requested++;}});
 assert.equal(requested,0);assert.equal(result.cost,0);assert.equal(result.error,'cancelled');
});
test('secondary paid routing asks for consent before provider request',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8');
 const start=source.indexOf('async function approvedRoutedBrain(o) {'),end=source.indexOf('async function powerBrainText',start);
 assert.ok(start>=0&&end>start);
 let approved=false,calls=0,asked=0,chosenTask;
 const context={lastLang:'en',confirm:msg=>{asked++;assert.match(msg,/Estimate, not a cap/);return approved;},
  JarvisIntelligence:{estimateMessageCost:()=>0.023,formatCost:()=>'$0.023'},
  JarvisBrain:{chooseBrain:(text,settings)=>{chosenTask=settings.__taskOverride;return {provider:'anthropic',model,label:'Claude'};},claudeMaxTokens:()=>2048,callBrainRouted:async()=>{calls++;return {text:'test'};}}};
 const vm=require('node:vm');vm.createContext(context);vm.runInContext(source.slice(start,end),context);
 const options={text:'test',settings:{},task:'reasoning',history:[],vaultNotes:[]};
 await assert.rejects(context.approvedRoutedBrain(options),/cancelled before sending/);assert.equal(calls,0);
 approved=true;await context.approvedRoutedBrain(options);assert.equal(calls,1);assert.equal(asked,2);assert.equal(chosenTask,'reasoning');
});
test('known provider rejection settles standalone reservation, unknown failure keeps it',async()=>{
 for(const status of [401,404,429,503]){
  let result;
  await Core.execute({id:'j',provider:'anthropic',model,call:async(action,p)=>{if(action==='core-start')return {ok:true,runToken:'t',prompt:'sample'};result=p;return {ok:true};},
   request:async()=>{throw Object.assign(Error('test'),{status});}});
  assert.equal(result.cost,status===503?undefined:0);
 }
});
// ---- Independent review (Claude) ----
const oneTask=()=>({...order,id:'example',status:'running',teams:[],tasks:[],report:'',spent:0,held:0,commandCost:0});
const answers=body=>({costUsd:0.001,data:{stop_reason:'end_turn',content:[{type:'text',text:body.output_config.format?'{"approved":true,"feedback":"ok"}':'work'}]}});
test('review: the Portuguese "no" is not a refusal, a real refusal still is',()=>{
 assert.equal(C.parseOrder('Scout: no YouTube, veja os canais de filosofia',Core.DEFAULTS).goal,'no YouTube, veja os canais de filosofia');
 for(const t of ['Scout: não faça nada','Scout: no more research','Scout: do not search'])assert.equal(C.parseOrder(t,Core.DEFAULTS),null);
});
test('founder choice: the earlier delivery goes along, and no search may quote it',async()=>{
 for(const card of [{enabled:false},{enabled:true,items:[],manual:''}]){
  const sent=[],seen=[];let n=0;
  await Commander.run({mission:{...oneTask(),to:'scout',goal:'Make it shorter please'},agents:Core.DEFAULTS,card,previous:'Order: x\nThe runner sleeps badly before every race',save:async()=>({ok:true}),search:async q=>{sent.push(q);return[];},
   request:async b=>{seen.push(JSON.stringify(b));if(!b.output_config.format&&n++<2)return {costUsd:0.001,data:{stop_reason:'tool_use',content:[{type:'tool_use',id:'t'+n,name:'search_web',input:{query:n===1?'runner sleeps badly before race day':'sleep tips for athletes'}}]}};return answers(b);}});
  assert.match(seen[0],/sleeps badly before every race/);assert.deepEqual(sent,['sleep tips for athletes']);
 }
});
test('review: a refused 429 is tried once more with a new reservation; it costs nothing',async()=>{
 let n=0,waits=0,holds=0;const m=oneTask();
 await Commander.run({mission:m,agents:Core.DEFAULTS,wait:async()=>{waits++;},save:async x=>{if(x.inFlight>0)holds++;return {ok:true};},
  request:async b=>{if(++n===1)throw Object.assign(Error('rate'),{status:429});return answers(b);}});
 assert.equal(m.status,'done');assert.equal(waits,1);assert.equal(holds,n);assert.equal(m.held,0);
});
test('review: a job he stops in flight is cancelled, not a timeout, and stays reserved',async()=>{
 const stop=new AbortController();let result;
 await Core.execute({id:'j',provider:'anthropic',model,signal:stop.signal,call:async(a,p)=>{if(a==='core-start')return {ok:true,runToken:'t',prompt:'sample'};result=p;return {ok:true};},
  request:async()=>{stop.abort();throw Object.assign(Error('aborted'),{name:'AbortError'});}});
 assert.equal(result.error,'cancelled');assert.equal(result.cost,undefined);
});
test('review: plaintext left by a crash is removed, and nothing else is',()=>fixture(dir=>{
 let now=new Date(2026,11,25,10),s=M.createStore(dir,()=>now);s.dispatch('add',{kind:'personal',text:'Fictional memory'});s.close();
 const folder=path.join(dir,'mnemosyne','backups');fs.mkdirSync(folder,{recursive:true});
 const old=path.join(folder,'.snapshot-abc123'),live=path.join(folder,'.snapshot-def456'),legacy=path.join(folder,'memory-2026-12-01.sqlite');
 for(const d of [old,live]){fs.mkdirSync(d);fs.writeFileSync(path.join(d,'snapshot.sqlite'),'plain');}
 fs.writeFileSync(legacy,'legacy');fs.utimesSync(old,new Date(0),new Date(0));
 now=new Date(2026,11,26,10);s=M.createStore(dir,()=>now,fakeStorage());s.close();
 assert.equal(fs.existsSync(old),false);assert.equal(fs.existsSync(live),true);assert.equal(fs.readFileSync(legacy,'utf8'),'legacy');
}));
test('review: the chat asks once per opening, and again when the connected brains change',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8'),start=source.indexOf("let chatApproved = '';"),end=source.indexOf('// Secondary paid paths',start);
 assert.ok(start>=0&&end>start);
 let answer=false,asked=0,brains=['anthropic'];
 const context={settings:{speakReplies:false,keys:{}},history:[],localVoiceSettings:()=>({enabled:false}),confirm:()=>{asked++;return answer;},
  JarvisIntelligence:{estimateMessageCost:()=>0.01,formatCost:()=>'$0.01'},
  JarvisBrain:{connectedBrains:()=>brains,normalizeKeys:()=>({keys:{}}),BRAIN_NAMES:{},claudeMaxTokens:()=>2048,chooseBrain:()=>({provider:'anthropic',model})}};
 const vm=require('node:vm');vm.createContext(context);vm.runInContext(source.slice(start,end),context);
 assert.equal(context.approveChat('a'),false);answer=true;assert.equal(context.approveChat('a'),true);assert.equal(context.approveChat('b'),true);assert.equal(asked,2);
 brains=['anthropic','openai'];answer=false;assert.equal(context.approveChat('c'),false);assert.equal(asked,3);
});
test('founder choice: inside the monthly ceiling missions start alone, above it only with an explicit yes',()=>fixture(dir=>{
 const s=M.createStore(dir),c=(...a)=>s.dispatch(...a),auto={...order,confirmed:false,auto:true};
 try{
  c('company-settings',{ceiling:1});
  const m=c('core-mission-create',auto).mission;assert.equal(m.status,'running');
  assert.equal(c('core-mission-save',{mission:{...m,status:'done',spent:0.5}}).ok,true);
  const last=c('core-mission-create',auto).mission,wait=c('core-mission-create',auto).mission;assert.equal(wait.status,'queued');
  assert.equal(c('core-mission-save',{mission:{...last,status:'done',spent:0.3}}).ok,true);
  for(const p of [{auto:true},{auto:true,over:true},{confirmed:true}])assert.equal(c('core-mission-start',{id:wait.id,...p}).error,'ceiling');
  const run=c('core-mission-start',{id:wait.id,confirmed:true,over:true}).mission;assert.equal(run.over,true);
  assert.equal(c('core-mission-save',{mission:{...run,inFlight:0.4}}).ok,true);
  assert.equal(c('core-mission-save',{mission:{...run,inFlight:0,spent:0.1}}).ok,true);
  assert.equal(c('core-mission-save',{mission:{...run,spent:0.1,inFlight:0.45}}).error,'ceiling','its own limit still holds');
  c('company-settings',{paused:true});assert.equal(c('core-mission-create',{...auto,confirmed:true,over:true}).error,'paused');
 }finally{s.close();}
}));
test('founder choice: chat agent tasks share the ceilings and the pause',()=>fixture(dir=>{
 let s=M.createStore(dir);const c=(...a)=>s.dispatch(...a),task={model,inputTokens:10000,outputTokens:10000};
 try{
  assert.equal(c('company-task-start',task).error,'approval');
  c('company-settings',{ceiling:1});
  const a=c('company-task-start',task),held=c('company-get').spent;assert.ok(a.ok&&held>0);
  assert.equal(c('company-task-finish',{id:a.id,cost:0.01}).ok,true);assert.ok(Math.abs(c('company-get').spent-0.01)<1e-9);assert.ok(Math.abs(c('company-get').dailySpent-0.01)<1e-9);
  assert.equal(c('company-task-finish',{id:a.id,cost:0}).error,'not-found');
  assert.equal(c('company-task-start',{...task,model:'unknown-model'}).error,'approval');
  c('company-task-start',task);s.close();s=M.createStore(dir);assert.ok(Math.abs(c('company-get').spent-0.01-held)<1e-9,'uncertain stays charged');
  c('company-settings',{dailyCeiling:0.02});assert.equal(c('company-task-start',task).error,'ceiling');assert.equal(c('company-task-start',{...task,confirmed:true}).error,'ceiling');assert.equal(c('company-task-start',{...task,confirmed:true,over:true}).ok,true);
  c('company-settings',{paused:true});assert.equal(c('company-task-start',{...task,confirmed:true,over:true}).error,'paused');
 }finally{s.close();}
}));
test('founder choice: his projects reach the missions again, unless he turns them off',()=>fixture(dir=>{
 const s=M.createStore(dir),c=(...a)=>s.dispatch(...a);
 try{c('company-settings',{enabled:true});assert.equal(c('company-get').settings.projects,true);assert.deepEqual(c('company-context').card.projects,c('company-get').projects);
 }finally{s.close();}
}));
