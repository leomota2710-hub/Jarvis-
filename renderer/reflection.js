// Daily reflection: deterministic snapshots of recorded activity, not inferred outcomes.
(function(global){
'use strict';
const D=typeof module!=='undefined'&&module.exports?require('./dashboard'):global.JarvisDashboard;
const O=typeof module!=='undefined'&&module.exports?require('./operations'):global.JarvisOperations;
const M=typeof module!=='undefined'&&module.exports?require('./mission-progress'):global.JarvisMissionProgress;
const R=typeof module!=='undefined'&&module.exports?require('./rituals'):global.JarvisRituals;
const W=typeof module!=='undefined'&&module.exports?require('./watchtower'):global.JarvisWatchtower;
const KEYS=['journal','localEvents','vaultEvents','mountain','ironman','approvedUpdates','goals','pending','awaiting','openTasks','doneTasks'];
const CODES=['approval','pending','briefing','tasks','goals','calendar','next'];
function yesterday(now=new Date()){const d=new Date(now);d.setDate(d.getDate()-1);return D.dateKey(d);}
function journalCount(notes,date){
 const note=notes.find(n=>new RegExp('(^|/)Memory/journal/'+date+'\\.md$','i').test(n.path));
 if(!note)return null;
 return note.text.split(/^##\s+/m).filter(part=>/^\d{2}:\d{2}\s*·/.test(part)&&/^- User: .+/m.test(part)&&/^- Jarvis: .+/m.test(part)).length;
}
// What the vault says about one day, worked out in the main process (notes/index.js).
const FILES=[/(^|\/)Memory\/briefing\.md$/i,/(^|\/)Memory\/tasks\.md$/i];
const uses=(path,date)=>FILES.some(re=>re.test(path))||new RegExp('(^|/)Memory/journal/'+date+'\\.md$','i').test(path);
function digest(notes,date,now=new Date()){
 const [brief,queue]=FILES.map(re=>notes.find(n=>re.test(n.path))),parsed=brief?R.parseBriefingNote(brief.text):null,today=D.dateKey(now);
 const agenda=parsed&&D.agendaRecords(parsed,W,now).records,tasks=queue?O.taskSnapshot(queue.text).tasks:null,open=tasks?.filter(t=>t.status!=='done');
 return {journal:journalCount(notes,date),briefing:parsed?{date:String(parsed.updated||'').match(/\d{4}-\d{2}-\d{2}/)?.[0]||null,events:agenda.filter(e=>e.date===date).length,today:agenda.some(e=>e.date===today)}:null,
  tasks:tasks?{awaiting:tasks.filter(t=>t.status==='needs-ok').length,open:open.length,done:tasks.filter(t=>t.status==='done'&&t.date===date).length,rows:open.slice(0,5)}:null};
}
// opts.vault is that digest; opts.notes, the notes themselves, is for the tests.
function build(opts){
 const today=D.dateKey(opts.now||new Date()),date=opts.date;
 if(!D.parseKey(date)||date>today)throw Error('invalid date');
 const now=opts.now||new Date(),vault=opts.vaultReadable?opts.vault||digest(opts.notes||[],date,now):null,rows=Array.isArray(opts.memories)?opts.memories:null;
 const brief=vault?.briefing,tasks=vault?.tasks,briefingDate=brief?.date||null;
 const local=D.localEvents(opts.calendar);
 const goals=rows?.filter(r=>r.status==='approved'&&r.kind==='strategic')||[];
 const pending=rows?.filter(r=>r.status==='pending')||[];
 const count={
 journal:vault?vault.journal:null,
 localEvents:local.filter(e=>e.date===date).length,
 vaultEvents:brief?brief.events:null,
 mountain:M.load(opts.missions,'mountain').logs.filter(v=>v.date===date).length,
 ironman:M.load(opts.missions,'ironman').logs.filter(v=>v.date===date).length,
 approvedUpdates:rows?rows.filter(r=>r.status==='approved'&&typeof r.updated==='string'&&!isNaN(new Date(r.updated))&&D.dateKey(new Date(r.updated))===date).length:null,
 goals:rows?goals.length:null,pending:rows?pending.length:null,
 awaiting:tasks?tasks.awaiting:null,
 openTasks:tasks?tasks.open:null,
 doneTasks:tasks?tasks.done:null
 };
 const priorities=[];
 if(count.awaiting>0)priorities.push('approval');
 if(count.pending>0)priorities.push('pending');
 if(briefingDate!==today)priorities.push('briefing');
 if(count.openTasks>0)priorities.push('tasks');
 if(count.goals>0)priorities.push('goals');
 if(local.some(e=>e.date===today)||brief?.today)priorities.push('calendar');
 if(!priorities.length)priorities.push('next');
 return {snapshot:{date,capturedAt:(opts.now||new Date()).toISOString(),count,briefingDate,priorities:priorities.slice(0,3)},goals:goals.slice(0,5),tasks:tasks?tasks.rows:[]};
}
function validateSnapshot(s){
 if(!s||!D.parseKey(s.date)||s.date>D.dateKey(new Date())||typeof s.capturedAt!=='string'||!Number.isFinite(Date.parse(s.capturedAt)))return null;
 const count={};for(const k of KEYS){const v=s.count?.[k];if(v!==null&&(!Number.isInteger(v)||v<0||v>100000))return null;count[k]=v;}
 if(s.briefingDate!==null&&!D.parseKey(s.briefingDate))return null;
 if(!Array.isArray(s.priorities)||s.priorities.length>3||s.priorities.some(v=>!CODES.includes(v)))return null;
 return {date:s.date,capturedAt:new Date(s.capturedAt).toISOString(),count,briefingDate:s.briefingDate,priorities:[...new Set(s.priorities)]};
}
function label(code,lang){const pt=lang==='pt';const v={
 approval:['Revisar tarefas aguardando autorização.','Review tasks awaiting approval.'],
 pending:['Revisar as sugestões de memória pendentes.','Review pending memory suggestions.'],
 briefing:['Conferir se o briefing do cofre precisa de atualização.','Check whether the vault briefing needs updating.'],
 tasks:['Conferir o andamento das tarefas abertas.','Check progress on open tasks.'],
 goals:['Escolher uma ação concreta para uma meta aprovada.','Choose one concrete action for an approved goal.'],
 calendar:['Conferir os compromissos registrados para hoje.','Review today’s recorded appointments.'],
 next:['Definir uma prioridade realista para o próximo período.','Choose a realistic priority for the next period.']
 };return v[code]?.[pt?0:1]||'';}
const api={build,digest,uses,validateSnapshot,yesterday,label,KEYS};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisReflection=api;
})(typeof window!=='undefined'?window:globalThis);
