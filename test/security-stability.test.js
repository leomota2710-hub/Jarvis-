'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const M=require('../mnemonic-store'),C=require('../renderer/company'),Core=require('../renderer/agent-core'),Commander=require('../renderer/commander'),D=require('../diagnostics'),Sealed=require('../memory-sealed');
const model='claude-sonnet-5-6',order={goal:'Write a short fictional script',to:'writer',lang:'en',model,budget:0.5,queue:true,confirmed:true};
function fixture(fn){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarvis-security-'));try{return fn(dir);}finally{fs.rmSync(dir,{recursive:true,force:true});}
}
test('negative orders are not parsed; a monthly limit of zero blocks every mission',()=>fixture(dir=>{
 assert.equal(C.parseOrder('Eu gostaria que o Editor não fizesse nada ainda',Core.DEFAULTS),null);
 assert.equal(C.parseOrder('I want the Editor to not do this',Core.DEFAULTS),null);
 const s=M.createStore(dir),c=(...a)=>s.dispatch(...a);
 try{
  c('company-settings',{ceiling:0,dailyCeiling:1});
  assert.equal(c('core-mission-create',{...order,confirmed:true,over:true}).error,'blocked');
  c('company-settings',{ceiling:5, dailyCeiling: 100});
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
  c('company-settings',{ceiling:1,dailyCeiling:1});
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
  c('company-settings',{ceiling:1,dailyCeiling:0.00001});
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
  seen.push(body);if(!body.output_config.format&&n++<2)return {costUsd:0.001,data:{stop_reason:'tool_use',content:[{type:'tool_use',id:'t'+n,name:'search_web',input:{query:n===1?'very sensitive health fact here':'philosophy short videos'}}]}};return {costUsd:0.001,data:{stop_reason:'end_turn',content:[{type:'text',text:body.output_config.format?'{"approved":true,"feedback":"ok","blocked":"none","asks":""}':'work'}]}};
 }});
 assert.deepEqual(sent,['philosophy short videos']);assert.ok(seen.some(b=>b.tools));assert.ok(seen.every(b=>!/sensitive health/i.test(b.system)));
});
function fakeStorage(key=crypto.randomBytes(32)){
 return {isEncryptionAvailable:()=>true,encryptString(text){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);return Buffer.concat([iv,c.update(text,'utf8'),c.final(),c.getAuthTag()]);},
 decryptString(bytes){const d=crypto.createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));d.setAuthTag(bytes.subarray(-16));return Buffer.concat([d.update(bytes.subarray(12,-16)),d.final()]).toString('utf8');}};
}
test('secure backup is encrypted, recoverable to a fresh copy, and does not change live memory',()=>fixture(dir=>{
 const safe=fakeStorage();let now=new Date(2026,11,25,10),s=M.createStore(dir,()=>now,safe),c=(...a)=>s.dispatch(...a);
 s.ledger.insert({kind:'personal',text:'Fictional marker alpha'},'approved','manual');s.close();now=new Date(2026,11,26,10);s=M.createStore(dir,()=>now,safe);
 try{
  const b=c('backup-status');assert.equal(b.encrypted,true);assert.equal(b.count,1);
  const folder=path.join(dir,'mnemosyne','backups'),file=b.files[0],bytes=fs.readFileSync(path.join(folder,file));
  assert.equal(bytes.includes(Buffer.from('SQLite format 3')),false);assert.equal(bytes.includes(Buffer.from('Fictional marker alpha')),false);
  s.ledger.insert({kind:'personal',text:'Fictional marker beta'},'approved','manual');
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
 let now=new Date(2026,11,24,10),s=M.createStore(dir,()=>now);s.ledger.insert({kind:'personal',text:'Fictional memory'},'approved','manual');s.close();now=new Date(2026,11,25,10);s=M.createStore(dir,()=>now);s.close();
 const folder=path.join(dir,'mnemosyne','backups'),old=fs.readdirSync(folder);
 now=new Date(2026,11,26,10);s=M.createStore(dir,()=>now,{isEncryptionAvailable:()=>false});
 try{assert.equal(s.dispatch('backup-status').failed,true);assert.deepEqual(fs.readdirSync(folder),old);assert.equal(s.dispatch('list').rows.length,1);}finally{s.close();}
}));
test('diagnostics only reports aggregate numbers and credential presence',()=>{
 assert.deepEqual(D.summarizeMetrics([{cpu:{percentCPUUsage:12.3},memory:{workingSetSize:1024}},{cpu:{percentCPUUsage:3.1},memory:{workingSetSize:2048}}]),{processCount:2,cpuPercent:15.4,ramMiB:3});
 assert.deepEqual(D.summarizeMetrics([]),{processCount:0,cpuPercent:null,ramMiB:null});
 assert.deepEqual(D.services({openai:'test-secret',mailUser:'not-an-account',mailPassword:'test-secret'}),{openai:true,anthropic:false,meta:false,google:false,garmin:false,gmail:true});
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
const answers=body=>({costUsd:0.001,data:{stop_reason:'end_turn',content:[{type:'text',text:body.output_config.format?'{"approved":true,"feedback":"ok","blocked":"none","asks":""}':'work'}]}});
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
 let now=new Date(2026,11,25,10),s=M.createStore(dir,()=>now);s.ledger.insert({kind:'personal',text:'Fictional memory'},'approved','manual');s.close();
 const folder=path.join(dir,'mnemosyne','backups');fs.mkdirSync(folder,{recursive:true});
 const old=path.join(folder,'.snapshot-abc123'),live=path.join(folder,'.snapshot-def456'),legacy=path.join(folder,'memory-2026-12-01.sqlite');
 for(const d of [old,live]){fs.mkdirSync(d);fs.writeFileSync(path.join(d,'snapshot.sqlite'),'plain');}
 fs.writeFileSync(legacy,'legacy');fs.utimesSync(old,new Date(0),new Date(0));
 now=new Date(2026,11,26,10);s=M.createStore(dir,()=>now,fakeStorage());s.close();
 assert.equal(fs.existsSync(old),false);assert.equal(fs.existsSync(live),true);assert.equal(fs.readFileSync(legacy,'utf8'),'legacy');
}));
// The paid-request helpers of app.js, on a real store.
function paidApp(dir,{answers=[],brains=['anthropic'],now=()=>new Date(2026,11,25,10)}={}){
 const source=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8'),start=source.indexOf('// ---- Paid requests ----'),end=source.indexOf('async function powerBrainText',start);
 assert.ok(start>=0&&end>start);
 const s=M.createStore(dir,now),app={asked:[],calls:0,said:[],brains,brain:{provider:'anthropic',model,label:'Claude'},reply:async()=>({text:'ok',costUsd:0.02}),store:s};
 const context={settings:{speakReplies:false,keys:{}},history:[],lastLang:'en',navigator:{onLine:true},TextEncoder,classicStarting:false,voiceLoop:{active:false},sirWord:()=>'',addMsg:(_,t)=>app.said.push(t),
  localDateISO:()=>now().toISOString().slice(0,10),localVoiceSettings:()=>({enabled:false}),JarvisIntelligence:require('../renderer/intelligence'),JarvisHQ:{errorText:e=>e},credentialBlocked:false,
  mnemonicCall:async(a,p)=>app.broken?{ok:false,error:'unavailable'}:s.dispatch(a,p),confirm:m=>{app.asked.push(m);return answers.length?answers.shift():false;},
  JarvisBrain:{connectedBrains:()=>app.brains,normalizeKeys:()=>({keys:{}}),BRAIN_NAMES:{},claudeMaxTokens:()=>4096,chooseBrain:()=>app.brain,callBrainRouted:async()=>{app.calls++;return app.reply();}},
  providerCall:async()=>{app.calls++;return app.reply();}};
 const vm=require('node:vm');vm.createContext(context);vm.runInContext(source.slice(start,end),context);
 return Object.assign(app,{answers,context,ask:()=>context.approvedRoutedBrain({text:'x',settings:{},history:[],vaultNotes:[]}),set:p=>s.dispatch('company-settings',p),spent:()=>s.dispatch('company-get').spent,
  chat:()=>context.allow(context.textUse(app.brain,['x']),over=>context.approveTurn('x',{},over))});
}
const inApp=(fn,opts)=>()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarvis-paid-'));const app=paidApp(dir,opts);return Promise.resolve(fn(app)).finally(()=>{app.store.close();fs.rmSync(dir,{recursive:true,force:true});});};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' is not '+b);
test('inside the monthly ceiling nothing is asked, and the real cost is what counts',inApp(async app=>{
 app.set({ceiling:100, dailyCeiling:100});await app.ask();const h=await app.chat();await app.context.settle(h,0.01);
 assert.equal(app.asked.length,0);assert.equal(app.calls,1);near(app.spent(),0.03);
}));
test('a limit of zero blocks a paid request, even if he would say yes',inApp(async app=>{
 app.answers.push(true);await assert.rejects(app.ask(),/cancelled before sending/);assert.equal(app.calls,0);assert.equal(app.spent(),0);assert.equal(app.asked.length,0);
}));
test('above the ceiling it always asks, saying so; the chat then goes on until the next day',async()=>{
 let day=25;await inApp(async app=>{
  app.set({ceiling:0.01, dailyCeiling:100});await assert.rejects(app.ask(),/cancelled/);assert.match(app.asked[0],/ABOVE THE AI SPENDING CEILING/);assert.equal(app.calls,0);
  assert.equal(await app.chat(),null);app.answers.push(true);assert.ok((await app.chat()).ok);assert.ok((await app.chat()).ok);assert.equal(app.asked.length,3);
  day=26;assert.equal(await app.chat(),null);assert.equal(app.asked.length,4);assert.match(app.asked[3],/ABOVE/);
 },{now:()=>new Date(2026,11,day,10)})();
});
test('a brain with no known price still asks, once per opening, and again when the brains change',inApp(async app=>{
 app.set({ceiling:100, dailyCeiling:100});app.brain={provider:'meta',model:'muse-spark-1.3',label:'Muse'};app.brains=['meta'];
 app.answers.push(true);assert.ok((await app.chat()).ok);assert.ok((await app.chat()).ok);assert.equal(app.asked.length,1);
 app.brains=['meta','openai'];assert.equal(await app.chat(),null);assert.equal(app.asked.length,2);
}));
test('a refused request costs nothing, an uncertain one stays charged',inApp(async app=>{
 app.set({ceiling:100, dailyCeiling:100});app.reply=async()=>{throw Object.assign(Error('no'),{status:401});};await assert.rejects(app.ask());assert.equal(app.spent(),0);
 app.reply=async()=>{throw Error('lost');};await assert.rejects(app.ask());assert.ok(app.spent()>0);
}));
test('if local storage does not open, the paid request does not start',inApp(async app=>{
 app.broken=true;assert.equal(await app.chat(),null);assert.equal(app.asked.length,0);app.answers.push(true);assert.equal(await app.chat(),null);assert.equal(app.calls,0);assert.equal(app.spent(),0);
}));
test('a voice conversation starts without a question inside the ceiling only',inApp(async app=>{
 assert.equal(await app.context.approveVoice(()=>'Start?'),null);assert.equal(app.asked.length,0);app.set({ceiling:100, dailyCeiling:100});assert.equal((await app.context.approveVoice(()=>'Start?')).over,false);assert.equal(app.asked.length,0);
 app.set({ceiling:0.05, dailyCeiling:100});app.answers.push(true);assert.equal((await app.context.approveVoice(()=>'Start?')).over,true);assert.match(app.asked[0],/ABOVE/);
}));
test('live voice counts toward the ceiling, and the pause stops agents but not his chat',()=>fixture(dir=>{
 const s=M.createStore(dir),c=(...a)=>s.dispatch(...a);
 try{
  c('company-settings',{ceiling:1,paused:true, dailyCeiling: 100});near(c('company-spend',{usd:0.4}).left,0.6);
  for(const usd of [-1,NaN,'1',21,undefined])assert.equal(c('company-spend',{usd}).error,'invalid');
  assert.equal(c('company-task-start',{usd:0.1}).error,'paused');const h=c('company-task-start',{use:true,usd:0.1});assert.ok(h.ok);
  assert.equal(c('company-task-start',{use:true,usd:0.6}).error,'ceiling');assert.equal(c('company-task-start',{use:true,usd:0.6,confirmed:true}).error,'ceiling');
  c('company-task-finish',{id:h.id,cost:0.05});near(c('company-get').spent,0.45);
 }finally{s.close();}
}));
test('founder choice: inside the monthly ceiling missions start alone, above it only with an explicit yes',()=>fixture(dir=>{
 const s=M.createStore(dir),c=(...a)=>s.dispatch(...a),auto={...order,confirmed:false,auto:true};
 try{
  c('company-settings',{ceiling:1, dailyCeiling: 100});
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
  assert.equal(c('company-task-start',task).error,'blocked');
  c('company-settings',{ceiling:1, dailyCeiling: 100});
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
test('a broken spend record does not start live voice',inApp(async app=>{
 app.broken=true;assert.equal(await app.context.approveVoice(()=>'Start?'),null);assert.equal(app.asked.length,0);
 app.set({ceiling:100, dailyCeiling:100});assert.equal(await app.context.paidRoom(0.1),'unavailable');
}));
function liveCharge(call){
 const source=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8'),start=source.indexOf('async function chargeLive'),end=source.indexOf('function stopRealtime',start);
 assert.ok(start>=0&&end>start);
 const said=[],client={},context={lastLang:'en',realtimeActive:true,realtimeClient:client,sirWord:()=>'',addMsg:(_,t)=>said.push(t),stopRealtime(){context.realtimeActive=false;context.realtimeClient=null;},mnemonicCall:call,crypto};
 require('node:vm').createContext(context);require('node:vm').runInContext(source.slice(start,end),context);
 return {context,said,client,charge:(usd,over)=>context.chargeLive(client,usd,over)};
}
test('live voice records each reply once, and stops if the cost cannot be saved',async()=>{
 const seen=[];let mode='ok';
 const app=liveCharge(async(action,payload)=>{
  seen.push(payload);
  if(mode==='fail')return {ok:false,error:'unavailable'};
  if(seen.filter(p=>p.id===payload.id).length===1)return {ok:false};
  return {ok:true,left:1};
 });
 await app.charge(0.02,false);
 assert.equal(app.context.realtimeActive,true);assert.equal(seen.length,2);assert.equal(seen[0].id,seen[1].id);assert.ok(seen[0].id);
 mode='fail';await app.charge(0.02,false);
 assert.equal(app.context.realtimeActive,false);assert.match(app.said[0],/could not be recorded/);
});
test('a spend write that cannot be saved blocks the paid reservation',()=>fixture(dir=>{
 const {DatabaseSync}=require('node:sqlite'),{createCompany}=require('../company-store');
 const db=new DatabaseSync(':memory:'),company=createCompany(db,s=>s,{allowed:()=>true,projects:()=>[]});
 try{
  company.dispatch('company-settings',{ceiling:1, dailyCeiling: 100});
  db.exec('PRAGMA query_only=ON');
  assert.equal(company.dispatch('company-task-start',{use:true,usd:0.1}).error,'unavailable');
  db.exec('PRAGMA query_only=OFF');
  assert.equal(company.dispatch('company-get').spent,0);
  const hold=company.dispatch('company-task-start',{use:true,usd:0.1});assert.ok(hold.ok);
 }finally{db.close();}
}));
function failSql(db, match) {
 const orig = db.prepare.bind(db);
 db.prepare = sql => { if (match(String(sql))) throw Error('disk'); return orig(sql); };
 return () => { db.prepare = orig; };
}
test('a failed finish keeps the reserve, and a retry does not charge twice',()=>fixture(dir=>{
 const {DatabaseSync}=require('node:sqlite'),{createCompany}=require('../company-store');
 const file=path.join(dir,'spend.sqlite'),db=new DatabaseSync(file),company=createCompany(db,s=>s,{allowed:()=>true,projects:()=>[]});
 try{
  company.dispatch('company-settings',{ceiling:1, dailyCeiling: 100});
  const hold=company.dispatch('company-task-start',{use:true,usd:0.2});assert.ok(hold.ok);
  const restore=failSql(db,sql=>sql.includes('UPDATE company_spend'));
  assert.equal(company.dispatch('company-task-finish',{id:hold.id,cost:0.05}).error,'unavailable');
  restore();
  near(company.dispatch('company-get').spent,0.2);
  const note=new DatabaseSync(file);
  try{assert.equal(note.prepare("SELECT reason FROM company_reconcile WHERE id=?").get(hold.id).reason,'finish');}finally{note.close();}
  assert.equal(company.dispatch('company-task-finish',{id:hold.id,cost:0.05}).ok,true);
  near(company.dispatch('company-get').spent,0.05);
  assert.equal(company.dispatch('company-task-finish',{id:hold.id,cost:0.05}).error,'not-found');
  near(company.dispatch('company-get').spent,0.05);
 }finally{db.close();}
}));
test('a live charge with the same id is stored once, including after a failed write',()=>fixture(dir=>{
 const {DatabaseSync}=require('node:sqlite'),{createCompany}=require('../company-store');
 const db=new DatabaseSync(':memory:'),company=createCompany(db,s=>s,{allowed:()=>true,projects:()=>[]}),id='live-charge-01';
 try{
  company.dispatch('company-settings',{ceiling:1, dailyCeiling: 100});
  const restore=failSql(db,sql=>sql.includes('INSERT INTO company_spend'));
  assert.equal(company.dispatch('company-spend',{usd:0.3,id}).error,'unavailable');
  restore();
  near(company.dispatch('company-get').spent,0.3);
  assert.equal(company.dispatch('company-spend',{usd:0.3,id}).ok,true);
  near(company.dispatch('company-get').spent,0.3);
  assert.equal(company.dispatch('company-spend',{usd:0.3,id}).repeated,true);
  near(company.dispatch('company-get').spent,0.3);
 }finally{db.close();}
}));
test('two processes cannot reserve past the monthly ceiling',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarvis-security-'));
 try{
  const s=M.createStore(dir);s.dispatch('company-settings',{ceiling:0.1, dailyCeiling: 100});s.close();
  const {spawn}=require('node:child_process'),store=require.resolve('../company-store'),file=path.join(dir,'mnemosyne','memory-v1.sqlite');
  const run=()=>new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,['-e','const {DatabaseSync}=require("node:sqlite");const {createCompany}=require(process.argv[1]);const db=new DatabaseSync(process.argv[2]);db.exec("PRAGMA busy_timeout=3000");const c=createCompany(db,s=>s,{allowed:()=>true,projects:()=>[]});const r=c.dispatch("company-task-start",{use:true,usd:0.06});db.close();process.stdout.write(JSON.stringify(r));',store,file]);
   let out='',err='';child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d);child.on('error',reject);
   child.on('close',code=>code?reject(Error(err||('child '+code))):resolve(JSON.parse(out)));
  });
  const results=await Promise.all([run(),run()]);
  assert.equal(results.filter(r=>r.ok).length,1);
  const again=M.createStore(dir);
  try{near(again.dispatch('company-get').spent,0.06);assert.ok(again.dispatch('company-get').spent<=0.1);}finally{again.close();}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
