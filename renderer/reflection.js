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
function build(opts){
 const today=D.dateKey(opts.now||new Date()),date=opts.date;
 if(!D.parseKey(date)||date>today)throw Error('invalid date');
 const notes=opts.vaultReadable&&Array.isArray(opts.notes)?opts.notes:[],rows=Array.isArray(opts.memories)?opts.memories:null;
 const briefingNote=notes.find(n=>/(^|\/)Memory\/briefing\.md$/i.test(n.path));
 const parsed=R.parseBriefingNote(briefingNote?.text||'');
 const briefingDate=String(parsed.updated||'').match(/\d{4}-\d{2}-\d{2}/)?.[0]||null;
 const taskNote=notes.find(n=>/(^|\/)Memory\/tasks\.md$/i.test(n.path));
 const tasks=taskNote?O.taskSnapshot(taskNote.text).tasks:null;
 const local=D.localEvents(opts.calendar),agenda=briefingNote?D.agendaRecords(parsed,W,opts.now||new Date()).records:null;
 const goals=rows?.filter(r=>r.status==='approved'&&r.kind==='strategic')||[];
 const pending=rows?.filter(r=>r.status==='pending')||[];
 const count={
 journal:opts.vaultReadable?journalCount(notes,date):null,
 localEvents:local.filter(e=>e.date===date).length,
 vaultEvents:agenda?agenda.filter(e=>e.date===date).length:null,
 mountain:M.load(opts.missions,'mountain').logs.filter(v=>v.date===date).length,
 ironman:M.load(opts.missions,'ironman').logs.filter(v=>v.date===date).length,
 approvedUpdates:rows?rows.filter(r=>r.status==='approved'&&typeof r.updated==='string'&&!isNaN(new Date(r.updated))&&D.dateKey(new Date(r.updated))===date).length:null,
 goals:rows?goals.length:null,pending:rows?pending.length:null,
 awaiting:tasks?tasks.filter(t=>t.status==='needs-ok').length:null,
 openTasks:tasks?tasks.filter(t=>t.status!=='done').length:null,
 doneTasks:tasks?tasks.filter(t=>t.status==='done'&&t.date===date).length:null
 };
 const priorities=[];
 if(count.awaiting>0)priorities.push('approval');
 if(count.pending>0)priorities.push('pending');
 if(briefingDate!==today)priorities.push('briefing');
 if(count.openTasks>0)priorities.push('tasks');
 if(count.goals>0)priorities.push('goals');
 if(local.some(e=>e.date===today)||agenda?.some(e=>e.date===today))priorities.push('calendar');
 if(!priorities.length)priorities.push('next');
 return {snapshot:{date,capturedAt:(opts.now||new Date()).toISOString(),count,briefingDate,priorities:priorities.slice(0,3)},goals:goals.slice(0,5),tasks:(tasks||[]).filter(t=>t.status!=='done').slice(0,5)};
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
const api={build,validateSnapshot,yesterday,label,KEYS};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisReflection=api;
})(typeof window!=='undefined'?window:globalThis);
