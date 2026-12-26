'use strict';
const crypto=require('node:crypto'),Core=require('./renderer/agent-core'),Brain=require('./renderer/brain'),Commander=require('./renderer/commander'),Company=require('./renderer/company'),Reference=require('./renderer/reference');
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const MISSION_STATES=['running','done','question','partial','failed','cancelled'];
function createAgentCore(db,cleanText,company){
 db.exec('CREATE TABLE IF NOT EXISTS core_agents(id TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS core_jobs(id TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS core_missions(id TEXT PRIMARY KEY,data TEXT NOT NULL)');
 const read=(table)=>db.prepare('SELECT data FROM '+table+' ORDER BY rowid DESC').all().map(row=>JSON.parse(row.data));
 // His own agent wins over a built-in one with the same name.
 const agents=()=>{const own=read('core_agents'),names=new Set(own.map(a=>fold(a.name)));return [...Core.DEFAULTS.filter(a=>!names.has(fold(a.name))),...own];};
 const jobs=()=>read('core_jobs'),missions=()=>read('core_missions');
 const put=(table,row)=>db.prepare('INSERT INTO '+table+' VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(row.id,JSON.stringify(row));
 function closeMission(m){
  for(const t of m.tasks)if(['queued','running'].includes(t.status)){t.status=t.result?'review':'interrupted';t.finished=now();}
  const {runToken,...rest}=m;return {...rest,status:'interrupted',step:'',error:'interrupted',finished:now()};
 }
 const inTeam=to=>to===''||(to.startsWith('team:')?!!Company.team(to.slice(5)):to!=='chief'&&agents().some(a=>a.id===to));
 const fail=error=>({ok:false,error}),now=()=>new Date().toISOString();
 const money=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const holdMission=m=>{const held=money(m.inFlight)?m.inFlight:0;company.spend(held);m.held=(m.held||0)+held;m.inFlight=0;};
 const holdJob=j=>{if(money(j.reserve)){company.spend(j.reserve);j.cost=null;j.unconfirmedCost=j.reserve;}delete j.reserve;};
 // A prior running state cannot imply a live worker after restart.
 for(const j of jobs())if(j.status==='running')atomic(()=>{holdJob(j);j.status='interrupted';j.finished=now();j.error='interrupted';delete j.runToken;put('core_jobs',j);});
 for(const m of missions())if(m.status==='running')atomic(()=>{holdMission(m);put('core_missions',closeMission(m));});
 const publicJob=j=>{const {runToken,...safe}=j;return safe;};
 function dispatch(action,p={}){
  if(action==='core-list')return {ok:true,agents:agents(),jobs:jobs().map(publicJob),missions:missions().map(publicJob)};
  if(action==='core-agent-create'){
   const rawName=typeof p?.name==='string'?p.name.trim():'',name=rawName.length>=2&&rawName.length<=60?cleanText('Agent '+rawName)?.slice(6):null,mission=cleanText(p?.mission),output=cleanText(p?.output);
   if(!name||name.length>60||!mission||!output)return fail('invalid');
   if(agents().some(a=>fold(a.name)===fold(name)))return fail('duplicate');
   if(read('core_agents').length>=50)return fail('limit');
   const a={id:crypto.randomUUID(),name,mission,output,builtin:false};put('core_agents',a);return {ok:true,agent:a};
  }
  if(action==='core-agent-remove'){
   if(!read('core_agents').some(a=>a.id===p?.id))return fail('not-found');
   if(jobs().some(j=>j.agent.id===p.id&&['queued','running'].includes(j.status)))return fail('active-jobs');
   db.prepare('DELETE FROM core_agents WHERE id=?').run(p.id);return {ok:true};
  }
  if(action==='core-job-create'){
   const a=agents().find(a=>a.id===p?.agentId),task=cleanText(p?.task),parentId=p?.parentId||'';
   if(!a||!task||!['en','pt'].includes(p?.lang)||typeof parentId!=='string')return fail('invalid');
   if(jobs().length>=300)return fail('limit');
   const parent=parentId?jobs().find(j=>j.id===parentId&&j.status==='accepted'&&j.result):null;
   if(parentId&&!parent)return fail('dependency');
   const j={id:crypto.randomUUID(),agent:{...a},task,parentId,lang:p.lang,status:'queued',created:now(),provider:'',model:'',result:'',cost:null};
   put('core_jobs',j);return {ok:true,job:j};
  }
  if(action==='core-mission-create'){
   const goal=Commander.cleanGoal(p?.goal);
   if(!goal||!['en','pt'].includes(p.lang)||typeof (p.to??'')!=='string'||!inTeam(p.to||''))return fail('invalid');
   // Argos never works on a video that nobody read.
   const reference=Reference.clean(p.reference);
   if(!reference&&Commander.needsReference(agents().find(a=>a.id===p.to)))return fail('reference');
   // Inside the monthly ceiling he set, a mission needs no separate approval.
   if(company.paused())return fail('paused');
   const left=company.left(),allowed=p.confirmed===true||(p.auto===true&&company.auto());
   if(!allowed||!Commander.MODELS.includes(p.model)||!Commander.budgetsFor(p.model).includes(p.budget))return fail('approval');
   // Above a ceiling, only his answer to a question that says so lets it run.
   const over=left!==null&&p.budget>left;
   if(over&&!(p.confirmed===true&&p.over===true))return fail('ceiling');
   const busy=[...jobs(),...missions()].some(x=>x.status==='running');
   if(busy&&p.queue!==true)return fail('busy');
   if(missions().length>=100)return fail('limit');
   const m={id:crypto.randomUUID(),goal,to:p.to||'',lang:p.lang,model:p.model,budget:p.budget,status:busy?'queued':'running',step:busy?'':'plan',approach:'',force:p.force===true,over,objection:'',betterGoal:'',...(reference?{reference}:{}),teams:[],tasks:[],report:'',spent:0,held:0,inFlight:0,commandCost:0,error:'',created:now(),finished:'',...(busy?{}:{runToken:crypto.randomUUID()})};
   put('core_missions',m);return {ok:true,mission:m};
  }
  if(action==='core-agents')return {ok:true,agents:agents()};
  // A mission that waited its turn keeps the terms it was given.
  if(action==='core-mission-start'){
   const m=missions().find(m=>m.id===p?.id),left=company.left();
   if(!m||m.status!=='queued')return fail('state');
   if(company.paused())return fail('paused');
   if(p.confirmed!==true&&!(p.auto===true&&company.auto()))return fail('approval');
   if([...jobs(),...missions()].some(x=>x.status==='running'))return fail('busy');
   const over=left!==null&&m.budget>left;
   if(over&&!(p.confirmed===true&&p.over===true))return fail('ceiling');
   Object.assign(m,{over,status:'running',step:'plan',runToken:crypto.randomUUID()});put('core_missions',m);return {ok:true,mission:m};
  }
  if(action==='core-mission-save'||action==='core-mission-remove'){
   const old=missions().find(m=>m.id===(p?.id||p?.mission?.id));
   if(!old)return fail('not-found');
   if(action==='core-mission-remove'){
    if(old.status==='running')return fail('referenced-or-running');
    db.prepare('DELETE FROM core_missions WHERE id=?').run(old.id);return {ok:true};
   }
   const next=p.mission;
   if(old.status!=='running'||next.runToken!==old.runToken)return fail('state');
   if(!MISSION_STATES.includes(next.status)||!Array.isArray(next.tasks)||next.tasks.length>Commander.LIMITS.tasks||JSON.stringify(next).length>400000)return fail('invalid');
   // What he authorised never changes while the mission runs.
   const {goal,to,lang,model,budget,force,created,runToken,reference}=old,over=old.over===true,saved={...next,goal,to,lang,model,budget,force,over,created,reference};
   const before=old.inFlight??0, after=next.inFlight??0;
   if(![next.spent,next.held,after].every(money)||next.spent<old.spent||next.held<old.held||saved.status!=='running'&&after!==0)return fail('invalid');
   if(after>0&&after!==before){
    const left=company.left();
    if(company.paused())return fail('paused');
    if(before||next.spent!==old.spent||next.held!==old.held||next.spent+next.held+after>budget+1e-8||!over&&left!==null&&after>left+1e-8)return fail('ceiling');
   }
   saved.inFlight=after;
   return atomic(()=>{company.spend(next.spent+next.held-old.spent-old.held);
    if(saved.status==='running')saved.runToken=runToken;else delete saved.runToken;
    put('core_missions',saved);return {ok:true};});
  }
  // A mission whose worker broke is closed, so it never blocks the queue in silence.
  if(action==='core-mission-close'){
   const m=missions().find(m=>m.id===p?.id);
   if(!m||m.status!=='running'||p.runToken!==m.runToken)return fail('state');
   return atomic(()=>{holdMission(m);const closed={...closeMission(m),status:m.tasks.some(t=>t.result)?'partial':'failed',error:'internal'};
    put('core_missions',closed);return {ok:true,mission:closed};});
  }
  const j=jobs().find(j=>j.id===p?.id);
  if(!j)return fail('not-found');
  if(action==='core-start'){
   if(j.status!=='queued')return fail('state');
   if([...jobs(),...missions()].some(x=>x.status==='running'))return fail('busy');
   if(company.paused())return fail('paused');
   if(company.left()===0)return fail('ceiling');
   if(p.confirmed!==true||!Core.PROVIDERS.includes(p.provider)||typeof p.model!=='string'||p.model.length>100||Brain.normalizeModel(p.provider,p.model)!==p.model)return fail('approval');
   const parent=j.parentId?jobs().find(x=>x.id===j.parentId&&x.status==='accepted'):null;
   if(j.parentId&&!parent)return fail('dependency');
   const prompt=Core.prompt(j,parent),reserve=Core.estimateReserve(p.model,p.provider,prompt),left=company.left();
   if(left!==null&&(reserve===null||reserve>left))return fail('ceiling');
   j.status='running';j.started=now();j.provider=p.provider;j.model=p.model;j.runToken=crypto.randomUUID();j.reserve=reserve;put('core_jobs',j);
   return {ok:true,job:publicJob(j),runToken:j.runToken,prompt};
  }
  if(action==='core-finish'){
   if(j.status!=='running'||p.runToken!==j.runToken)return fail('state');
   if(p.ok===true){
    const value=typeof p.result==='string'?Brain.redactSecrets(p.result).trim():'';
    if(!value||value==='(empty reply)'||value.length>24000)return fail('invalid-result');
    j.result=value;j.status='review';j.cost=typeof p.cost==='number'&&Number.isFinite(p.cost)&&p.cost>=0?p.cost:null;
   }else{j.status='failed';j.error=['timeout','provider','empty','unavailable','truncated','cancelled'].includes(p.error)?p.error:'provider';if(money(p.cost))j.cost=p.cost;}
   return atomic(()=>{if(money(j.cost)){company.spend(j.cost);delete j.reserve;}else holdJob(j);j.finished=now();delete j.runToken;put('core_jobs',j);return {ok:true,job:publicJob(j)};});
  }
  if(action==='core-review'){
   if(j.status!=='review'||typeof p.accept!=='boolean')return fail('state');
   j.status=p.accept?'accepted':'rejected';j.reviewed=now();put('core_jobs',j);return {ok:true};
  }
  if(action==='core-cancel'){
   if(j.status!=='queued')return fail('state');j.status='cancelled';j.finished=now();put('core_jobs',j);return {ok:true};
  }
  if(action==='core-remove'){
   if(j.status==='running'||jobs().some(x=>x.parentId===j.id))return fail('referenced-or-running');
   db.prepare('DELETE FROM core_jobs WHERE id=?').run(j.id);return {ok:true};
  }
  return fail('invalid');
 }
 return dispatch;
}
module.exports={createAgentCore};
