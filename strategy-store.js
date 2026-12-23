'use strict';
const crypto=require('node:crypto'),D=require('./renderer/dashboard'),S=require('./renderer/strategy');
function createStrategy(db,cleanText){
 db.exec('CREATE TABLE IF NOT EXISTS strategy_goals(id TEXT PRIMARY KEY, data TEXT NOT NULL)');
 const list=()=>db.prepare('SELECT data FROM strategy_goals ORDER BY rowid').all().map(row=>JSON.parse(row.data));
 const fail=error=>({ok:false,error});
 function save(p){
   if(!p||typeof p!=='object')return fail('invalid');
   const old=p.id?list().find(g=>g.id===p.id):null;
   if(p.id&&!old)return fail('not-found');
   if(!old&&list().length>=100)return fail('limit');
   const title=cleanText(p.title),blocker=p.blocker===''?'':cleanText(p.blocker);
   const date=v=>v===''||typeof v==='string'&&!!D.parseKey(v);
   if(!title||title.length>160||blocker===null||blocker.length>300||!date(p.due)||!['active','paused','completed'].includes(p.status)||![1,2,3].includes(p.priority)||!Array.isArray(p.milestones)||p.milestones.length>40)return fail('invalid');
   const today=D.dateKey(new Date()),ids=new Set(),milestones=[];
   for(const m of p.milestones){
     if(!m||typeof m!=='object')return fail('invalid');
     const text=cleanText(m.text);
     if(!text||text.length>240||!date(m.due)||typeof m.done!=='boolean')return fail('invalid');
     const prior=m.id?old?.milestones.find(x=>x.id===m.id):null;
     if(m.id&&!prior||m.id&&ids.has(m.id))return fail('invalid');
     const id=prior?.id||crypto.randomUUID();ids.add(id);
     milestones.push({id,text,due:m.due,done:m.done,completedDate:m.done?(prior?.done?prior.completedDate:today):''});
   }
   if(p.status==='completed'&&milestones.some(m=>!m.done))return fail('open-milestones');
   const progressed=milestones.some(m=>m.done&&!old?.milestones.find(x=>x.id===m.id)?.done);
   const g={id:old?.id||crypto.randomUUID(),title,blocker,due:p.due,status:p.status,priority:p.priority,milestones,created:old?.created||today,lastProgress:progressed||p.status==='completed'&&old?.status!=='completed'?today:old?.lastProgress||today,updated:today};
   db.prepare('INSERT INTO strategy_goals VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(g.id,JSON.stringify(g));
   return {ok:true,goal:g};
 }
 return (action,p)=>{
   if(action==='strategy-list')return {ok:true,goals:list()};
   if(action==='strategy-save')return save(p);
   if(action==='strategy-remove')return db.prepare('DELETE FROM strategy_goals WHERE id=?').run(String(p?.id||'')).changes?{ok:true}:fail('not-found');
   if(action==='strategy-context')return {ok:true,notes:S.context(list(),p?.query)};
   return fail('invalid');
 };
}
module.exports={createStrategy};
