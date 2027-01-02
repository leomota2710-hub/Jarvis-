'use strict';
const crypto=require('node:crypto'),Core=require('./renderer/agent-core'),Brain=require('./renderer/brain'),Commander=require('./renderer/commander'),Company=require('./renderer/company'),Reference=require('./renderer/reference'),Line=require('./renderer/line'),Figures=require('./renderer/figures'),Words=require('./renderer/decision-words');
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const MISSION_STATES=['running','done','question','partial','failed','cancelled'];
function createAgentCore(db,cleanText,company){
 db.exec('CREATE TABLE IF NOT EXISTS core_agents(id TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS core_jobs(id TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS core_missions(id TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS core_lines(id TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS core_figures(id TEXT PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS core_exceptions(id TEXT PRIMARY KEY,data TEXT NOT NULL)');
 const read=(table)=>db.prepare('SELECT data FROM '+table+' ORDER BY rowid DESC').all().map(row=>JSON.parse(row.data));
 // His own agent wins over a built-in one with the same name.
 const agents=()=>{const own=read('core_agents'),names=new Set(own.map(a=>fold(a.name)));return [...Core.DEFAULTS.filter(a=>!names.has(fold(a.name))),...own];};
 const jobs=()=>read('core_jobs'),missions=()=>read('core_missions'),lines=()=>read('core_lines');
 const put=(table,row)=>db.prepare('INSERT INTO '+table+' VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(row.id,JSON.stringify(row));
 function closeMission(m){
  for(const t of m.tasks)if(['queued','running'].includes(t.status)){t.status=t.result?'review':'interrupted';t.finished=now();}
  const {runToken,...rest}=m;return {...rest,status:'interrupted',step:'',error:'interrupted',finished:now()};
 }
 const inTeam=to=>to===''||(to.startsWith('team:')?!!Company.team(to.slice(5)):to!=='chief'&&agents().some(a=>a.id===to));
 const lineOf=id=>lines().find(x=>x.steps.some(s=>s.missions.includes(id)||s.past.includes(id)));
 const fail=error=>({ok:false,error}),now=()=>new Date().toISOString();
 const money=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 // What the ledger was already charged for one mission or job. Removing it keeps this figure.
 const paid={core_missions:m=>(m.spent||0)+(m.held||0)+(m.audit||0),core_jobs:j=>money(j.cost)?j.cost:j.unconfirmedCost||0,core_figures:f=>money(f.charged)?f.charged:(f.spent||0)+(f.held||0)};
 const atomic=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 // Dollars measured in the main process for one run. Null when this store is used without that meter.
 let measured=null;
 const owedOf=m=>{const v=measured&&measured(m.id,m.runToken,m.inFlight||0);return money(v)?Math.max(0,v-(m.spent||0)-(m.held||0)-(m.audit||0)):0;};
 const holdMission=m=>{const held=Math.max(money(m.inFlight)?m.inFlight:0,owedOf(m));company.spend(held);m.held=(m.held||0)+held;m.inFlight=0;};
 const jobCost=j=>measured?measured(j.id,j.runToken,j.reserve||0):null;
 const holdJob=j=>{const v=jobCost(j);if(money(v)&&money(j.reserve)&&v>j.reserve)j.reserve=v;if(money(j.reserve)){company.spend(j.reserve);j.cost=null;j.unconfirmedCost=j.reserve;}delete j.reserve;};
 // A prior running state cannot imply a live worker after restart.
 const recover=()=>{for(const j of jobs())if(j.status==='running')atomic(()=>{holdJob(j);j.status='interrupted';j.finished=now();j.error='interrupted';delete j.runToken;put('core_jobs',j);});
 for(const m of missions())if(m.status==='running')atomic(()=>{holdMission(m);put('core_missions',closeMission(m));});};
 recover();
 const publicJob=j=>{const {runToken,...safe}=j;return safe;};
 function dispatch(action,p={}){
  if(action==='core-list')return {ok:true,agents:agents(),jobs:jobs().map(publicJob),missions:missions().map(publicJob),lines:lines(),stepwise:company.stepwise()};
  // The window that did the work was reloaded: nobody is left to finish it.
  if(action==='core-recover'){recover();return {ok:true};}
  if(action==='core-figures'){
   if(typeof (p?.since??'')!=='string')return fail('invalid');
   return {ok:true,...Figures.summary([...missions().map(Figures.ofMission),...jobs().map(Figures.ofJob),...read('core_figures')],p?.since||'')};
  }
  if(action==='core-line-create'){
   const idea=Line.clean(p?.idea,8,Line.LIMITS.idea),url=p?.url?Reference.split(p.url).url:'';
   if(!idea||!['en','pt'].includes(p.lang)||!Line.SOURCES.includes(p.source)||p.url&&!url)return fail('invalid');
   if(lines().length>=Line.LIMITS.lines)return fail('limit');
   const line=Line.create({id:crypto.randomUUID(),idea,url,lang:p.lang,source:p.source,created:now()});
   put('core_lines',line);return {ok:true,line};
  }
  if(action==='core-line-decide'){
   const line=lines().find(x=>x.id===p?.id);if(!line)return fail('not-found');
   const r=Line.decide(line,missions(),p,now());if(r.error)return fail(r.error);
   return atomic(()=>{put('core_lines',line);for(const m of r.judged)put('core_missions',{...m,verdict:r.verdict});return {ok:true,line};});
  }
  // The step passed JARVIS's check, and he did not ask to see every one.
  if(action==='core-line-advance'){
   const line=lines().find(x=>x.id===p?.id);if(!line)return fail('not-found');
   if(company.stepwise()||!Line.advance(line,missions(),now()))return fail('state');
   put('core_lines',line);return {ok:true,line};
  }
  if(action==='core-line-remove'){
   const line=lines().find(x=>x.id===p?.id);if(!line)return fail('not-found');
   if(missions().some(m=>line.steps.some(s=>s.missions.includes(m.id))&&['queued','running'].includes(m.status)))return fail('referenced-or-running');
   db.prepare('DELETE FROM core_lines WHERE id=?').run(line.id);return {ok:true};
  }
  // His own verdict on a delivery. In the line, his approval of the video gives it.
  if(action==='core-mission-verdict'){
   const m=missions().find(m=>m.id===p?.id);
   if(!m||!m.finished||!m.report||typeof p.accept!=='boolean'||lineOf(m.id))return fail('state');
   put('core_missions',{...m,verdict:p.accept?'accepted':'rejected'});return {ok:true};
  }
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
   // A step of the line gets its order from the store, so nothing starts before the one it is built on.
   const line=p?.line?lines().find(x=>x.id===p.line):null;let step=null;
   if(p?.line){
    if(!line||Line.finished(line)||!Line.canStart(Line.stateOf(line,line.at,missions())))return fail('state');
    step=Line.order(line,missions(),id=>agents().find(a=>a.id===id)?.name||id);
    p={...p,to:step.to,goal:step.goal,lang:step.lang,reference:p.reference||step.reference,material:undefined,force:false};
   }
   // An exception to a decision of his: one order, the one that stopped to ask, exactly as it was.
   // It gives no money: the order still needs its own approval below. It touches no memory.
   let exception=null;
   // Used up the moment the order exists, in a record of its own that nothing here erases: an order
   // that fails, is stopped or is deleted gives nothing back.
   if(p?.exception!==undefined){
    const from=!line&&typeof p.exception==='string'?missions().find(x=>x.id===p.exception):null,c=from?.conflict;
    if(!from||!from.finished||!from.against||from.line||p.goal!==undefined&&p.goal!==from.goal)return fail('exception');
    if(c?.exception!==true||typeof c.id!=='string'||!c.id||typeof c.revision!=='string'||!c.revision||Words.firmOf(from.against)||(from.sealed||[]).some(s=>s?.id===c.id&&s.revision===c.revision))return fail('no-exception');
    if(read('core_exceptions').some(x=>x.id===from.id)||missions().some(x=>x.exception?.from===from.id))return fail('exception');
    exception={from:from.id,id:c.id,revision:c.revision,decision:from.against,at:now()};
    p={...p,goal:from.goal,to:from.to,lang:from.lang,force:from.force===true,reference:from.reference,material:from.material};
   }
   const goal=Commander.cleanGoal(p?.goal);
   if(!goal||!['en','pt'].includes(p.lang)||typeof (p.to??'')!=='string'||!inTeam(p.to||''))return fail('invalid');
   // Argos never works on a video that nobody read.
   const reference=Reference.clean(p.reference);
   const material=p.material===undefined?null:Commander.cleanMaterial(p.material);
   if(material==='')return fail('invalid');
   if(!reference&&Commander.needsReference(agents().find(a=>a.id===p.to)))return fail('reference');
   // Inside the monthly ceiling he set, a mission needs no separate approval.
   if(company.blocked())return fail('blocked');
   if(company.paused())return fail('paused');
   const left=company.left(),allowed=p.confirmed===true||(p.auto===true&&company.auto());
   if(!allowed||!Commander.MODELS.includes(p.model)||!Commander.budgetsFor(p.model).includes(p.budget))return fail('approval');
   // Above a ceiling, only his answer to a question that says so lets it run.
   const over=left!==null&&p.budget>left;
   if(over&&!(p.confirmed===true&&p.over===true))return fail('ceiling');
   const busy=[...jobs(),...missions()].some(x=>x.status==='running');
   if(busy&&p.queue!==true)return fail('busy');
   if(missions().length>=100)return fail('limit');
   const m={id:crypto.randomUUID(),goal,to:p.to||'',lang:p.lang,model:p.model,budget:p.budget,status:busy?'queued':'running',step:busy?'':'plan',approach:'',force:p.force===true,over,objection:'',betterGoal:'',...(exception?{exception}:{}),...(reference?{reference}:{}),...(material?{material}:{}),...(step?{line:{id:line.id,step:step.step},inputs:step.inputs,previous:step.previous}:{}),teams:[],tasks:[],report:'',spent:0,held:0,inFlight:0,reserveSeq:0,commandCost:0,error:'',created:now(),started:busy?'':now(),finished:'',...(busy?{}:{runToken:crypto.randomUUID()})};
   atomic(()=>{put('core_missions',m);if(exception)put('core_exceptions',{id:exception.from,decision:exception.id,revision:exception.revision,mission:m.id,at:exception.at});if(line){line.steps[line.at].missions.push(m.id);put('core_lines',line);}});return {ok:true,mission:m};
  }
  if(action==='core-agents')return {ok:true,agents:agents()};
  // A mission that waited its turn keeps the terms it was given.
  if(action==='core-mission-start'){
   const m=missions().find(m=>m.id===p?.id),left=company.left();
   if(!m||m.status!=='queued')return fail('state');
   if(company.blocked())return fail('blocked');
   if(company.paused())return fail('paused');
   if(p.confirmed!==true&&!(p.auto===true&&company.auto()))return fail('approval');
   if([...jobs(),...missions()].some(x=>x.status==='running'))return fail('busy');
   const over=left!==null&&m.budget>left;
   if(over&&!(p.confirmed===true&&p.over===true))return fail('ceiling');
   Object.assign(m,{over,status:'running',step:'plan',started:now(),runToken:crypto.randomUUID()});put('core_missions',m);return {ok:true,mission:m};
  }
  if(action==='core-mission-save'||action==='core-mission-remove'){
   const old=missions().find(m=>m.id===(p?.id||p?.mission?.id));
   if(!old)return fail('not-found');
   if(action==='core-mission-remove'){
    if(old.status==='running'||lineOf(old.id)&&old.status!=='queued')return fail('referenced-or-running');
    // The text goes. Who worked, for how long and at what cost stays in the figures.
    return atomic(()=>{
     const line=lineOf(old.id);if(line){for(const s of line.steps)s.missions=s.missions.filter(id=>id!==old.id);put('core_lines',line);}
     if(old.status!=='queued')put('core_figures',{...Figures.ofMission(old),charged:paid.core_missions(old)});
     db.prepare('DELETE FROM core_missions WHERE id=?').run(old.id);return {ok:true};});
   }
   const next=p.mission;
   if(old.status!=='running'||next.runToken!==old.runToken)return fail('state');
   if(!MISSION_STATES.includes(next.status)||!Array.isArray(next.tasks)||next.tasks.length>Commander.LIMITS.tasks||JSON.stringify(next).length>400000)return fail('invalid');
   // What he authorised never changes while the mission runs.
   const {goal,to,lang,model,budget,force,created,started,runToken,exception,reference,material,line,inputs,previous}=old,over=old.over===true,saved={...next,goal,to,lang,model,budget,force,over,created,started,exception,reference,material,line,inputs,previous,verdict:''};
   // What a check closed stays closed, whatever the next save says.
   saved.sealed=[...(old.sealed||[]),...(Array.isArray(next.sealed)?next.sealed:[])].filter((s,i,all)=>s?.id&&s.revision&&all.findIndex(o=>o?.id===s.id&&o.revision===s.revision)===i);
   const before=old.inFlight??0, after=next.inFlight??0;
   if(![next.spent,next.held,after].every(money)||next.spent<old.spent||next.held<old.held||saved.status!=='running'&&after!==0)return fail('invalid');
   const audit=measured&&money(old.audit)?old.audit:0;if(measured)delete saved.audit;
   if(after>0&&after!==before){
    const left=company.left();
    if(company.blocked())return fail('blocked');
    if(company.paused())return fail('paused');
    if(before||next.spent!==old.spent||next.held!==old.held||next.spent+next.held+audit+after>budget+1e-8||!over&&left!==null&&after>left+1e-8)return fail('ceiling');
   }
   saved.inFlight=after;
   // A new in-flight amount is a new reservation. The window cannot rewind this count.
   saved.reserveSeq=(old.reserveSeq||0)+(after>0&&before===0?1:0);
   // The figures the window reports never lower what this process measured.
   const real=measured&&!(after>0)?measured(old.id,old.runToken,before):null;
   // Kept apart, so that the next save of an honest worker is still accepted.
   const gap=money(real)?real-(saved.spent+saved.held):0,due=Math.max(audit,gap>1e-9?gap:0);
   if(due>0)saved.audit=due;
   return atomic(()=>{company.spend(saved.spent+saved.held+due-old.spent-old.held-audit);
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
   if(company.blocked())return fail('blocked');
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
   if(measured){const v=jobCost(j);j.cost=money(v)?v:null;}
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
   return atomic(()=>{if(j.started)put('core_figures',{...Figures.ofJob(j),charged:paid.core_jobs(j)});db.prepare('DELETE FROM core_jobs WHERE id=?').run(j.id);return {ok:true};});
  }
  return fail('invalid');
 }
 // A zero hold may name only this running work, and only while its own reserve is open.
 dispatch.paidHold = p => {
  const op = Array.isArray(p?.ops) && p.ops.length === 1 ? p.ops[0] : typeof p?.op === 'string' ? p.op : '';
  const token = typeof p?.runToken === 'string' ? p.runToken : typeof p?.token === 'string' ? p.token : '';
  if (!token) return null;
  if (op === 'claude' && typeof p.mission === 'string') {
   const m = missions().find(m => m.id === p.mission);
   if (!m || m.status !== 'running' || m.runToken !== token || !(m.inFlight > 0) || !Number.isInteger(m.reserveSeq) || m.reserveSeq < 1) return null;
   return { mission: m.id, token, op: 'claude', seq: m.reserveSeq };
  }
  if (op === 'brain' && typeof p.job === 'string') {
   const j = jobs().find(j => j.id === p.job);
   if (!j || j.status !== 'running' || j.runToken !== token || !money(j.reserve)) return null;
   return { job: j.id, token, op: 'brain' };
  }
  return null;
 };
 dispatch.guard={
  meter(fn){measured=fn;},
  // A reply cost more than was estimated. `total` is everything measured for the run; only what
  // the ledger was not yet charged for it is added, so repeating this changes nothing.
  // Open: kept on the record and charged when it closes, even if the app dies. Ended: charged now.
  settle(bind,total){return atomic(()=>{
   const id=bind.mission||bind.job,hold=bind.mission?'inFlight':'reserve',find=t=>read(t).find(x=>x.id===id);
   let table=bind.mission?'core_missions':'core_jobs',r=find(table);
   if(!r){table='core_figures';r=find(table);}
   const due=total-(r?paid[table](r):0);
   if(r&&r.status==='running'&&r.runToken===bind.token){if(due>(r[hold]||0)){r[hold]=due;put(table,r);}return;}
   if(!(due>1e-9))return;
   company.spend(due);
   if(!r)return;
   if(table==='core_jobs'){if(money(r.cost))r.cost+=due;else r.unconfirmedCost=(r.unconfirmedCost||0)+due;}
   else{if(table==='core_figures')r.charged=paid[table](r)+due;r.held=(r.held||0)+due;}
   put(table,r);
  });},
  inFlight(){let n=0;for(const j of jobs())if(j.status==='running'&&money(j.reserve))n+=j.reserve;for(const m of missions())if(m.status==='running'&&money(m.inFlight))n+=m.inFlight;return n;},
  mission:id=>missions().find(m=>m.id===id)||null,job:id=>jobs().find(j=>j.id===id)||null,
  missions,lines,agents
 };
 return dispatch;
}
module.exports={createAgentCore};
