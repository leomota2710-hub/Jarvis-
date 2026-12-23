'use strict';
const crypto=require('node:crypto'),Core=require('./renderer/agent-core'),Brain=require('./renderer/brain');
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function createAgentCore(db,cleanText){
 db.exec('CREATE TABLE IF NOT EXISTS core_agents(id TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS core_jobs(id TEXT PRIMARY KEY,data TEXT NOT NULL)');
 const read=(table)=>db.prepare('SELECT data FROM '+table+' ORDER BY rowid DESC').all().map(row=>JSON.parse(row.data));
 const agents=()=>[...Core.DEFAULTS,...read('core_agents')],jobs=()=>read('core_jobs');
 const put=(table,row)=>db.prepare('INSERT INTO '+table+' VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(row.id,JSON.stringify(row));
 const fail=error=>({ok:false,error}),now=()=>new Date().toISOString();
 // A prior running state cannot imply a live worker after restart.
 for(const j of jobs())if(j.status==='running'){j.status='interrupted';j.finished=now();j.error='interrupted';delete j.runToken;put('core_jobs',j);}
 const publicJob=j=>{const {runToken,...safe}=j;return safe;};
 function dispatch(action,p={}){
  if(action==='core-list')return {ok:true,agents:agents(),jobs:jobs().map(publicJob)};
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
  const j=jobs().find(j=>j.id===p?.id);
  if(!j)return fail('not-found');
  if(action==='core-start'){
   if(j.status!=='queued')return fail('state');
   if(jobs().some(x=>x.status==='running'))return fail('busy');
   if(p.confirmed!==true||!Core.PROVIDERS.includes(p.provider)||typeof p.model!=='string'||p.model.length>100||Brain.normalizeModel(p.provider,p.model)!==p.model)return fail('approval');
   const parent=j.parentId?jobs().find(x=>x.id===j.parentId&&x.status==='accepted'):null;
   if(j.parentId&&!parent)return fail('dependency');
   j.status='running';j.started=now();j.provider=p.provider;j.model=p.model;j.runToken=crypto.randomUUID();put('core_jobs',j);
   return {ok:true,job:publicJob(j),runToken:j.runToken,prompt:Core.prompt(j,parent)};
  }
  if(action==='core-finish'){
   if(j.status!=='running'||p.runToken!==j.runToken)return fail('state');
   if(p.ok===true){
    const value=typeof p.result==='string'?Brain.redactSecrets(p.result).trim():'';
    if(!value||value==='(empty reply)'||value.length>24000)return fail('invalid-result');
    j.result=value;j.status='review';j.cost=typeof p.cost==='number'&&Number.isFinite(p.cost)&&p.cost>=0?p.cost:null;
   }else{j.status='failed';j.error=['timeout','provider','empty','unavailable','truncated'].includes(p.error)?p.error:'provider';if(p.error==='truncated'&&typeof p.cost==='number'&&Number.isFinite(p.cost)&&p.cost>=0)j.cost=p.cost;}
   j.finished=now();delete j.runToken;put('core_jobs',j);return {ok:true,job:publicJob(j)};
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
