'use strict';
// The one door to his memory. Everything that goes from the vaults or the local
// database to an AI model is chosen here, in the main process, by who asks and
// what for. Who is not on the list receives nothing.
const I=require('../renderer/intelligence'),Records=require('./records');
const {AGENTS}=require('../renderer/dispatch');
const mem=name=>new RegExp('(^|/)Memory/'+name+'\\.md$','i'),within=name=>new RegExp('^'+name+'/','i');
const CHANNEL=[mem('channel'),within('Channel')];
// What each agent may find in the personal vault besides its own past work.
const GRANTS={'Chief of Staff':[mem('projects'),mem('tasks')],Training:[mem('training'),within('Training')],
 Scout:CHANNEL,Editor:CHANNEL,Designer:CHANNEL,Director:CHANNEL,Cinematographer:CHANNEL,'Sound Designer':CHANNEL,Scriptwriter:CHANNEL,Roteirista:CHANNEL,Publisher:CHANNEL};
const TECHNICAL=['Builder','Senior Dev'];
const READERS={
 chat:{max:22000,local:true,technical:true},
 council:{max:14000,technical:true},
 research:{max:6000,matchedOnly:true,technical:true},
 voice:{max:9000,about:true,fixed:{profile:3400,briefing:3400,decisions:1600}},
 agent:{max:6000}
};
const words=q=>new Set(I.fold(q).split(/[^a-z0-9]+/));
const HIS='eu meu meus minha minhas mim comigo estou devo tenho preciso posso sou nosso nossa i my mine myself am ive should we our'.split(' ');
const DAY='hoje amanha ontem semana mes agenda plano planos dia manha noite tarefa tarefas prioridade prioridades pendente today tomorrow yesterday tonight week month schedule plan plans day morning tasks task priorities pending'.split(' ');
const PAST='lembra lembras memoria memorias conversa conversamos falamos disse nota notas cofre remember memory memories said discussed talked note notes vault ontem yesterday'.split(' ');
const has=(set,list)=>list.some(w=>set.has(w));
// General knowledge needs no diary. In doubt the question counts as his.
function about(query){
 const w=words(query),day=has(w,DAY),past=has(w,PAST);
 return {day,past,his:day||past||has(w,HIS)||new Set(I.tokenize(query)).size<2};
}
// A note the question touches always comes, however it is worded: "how long until the
// half marathon?" is about him without saying so. What a general question leaves
// out is what it does not touch: the diary, the briefing and the other standing notes.
function choose(notes,query,max){
 const q=about(query),tokens=I.expandTokens(I.tokenize(query)),core={profile:q.his?2600:800};
 const near=re=>notes.some(n=>re.test(n.path)&&I.scoreNote(n,tokens)>=1);
 for(const [kind,cap,always] of [['briefing',q.day?3400:1600,q.his],['decisions',1600,/\b(decid|decis|escolh|chose|choice)/.test(I.fold(query))],['agents',1800],['tasks',1400,q.day],['training',1300,q.day],['projects',1300,q.day],['channel',1100]])
  if(always||near(mem(kind)))core[kind]=cap;
 return I.buildContext(notes,query,{maxChars:max,core,recent:q.his,index:q.past,maxMatched:q.his?8:4});
}
const slug=name=>name.toLowerCase().replace(/\s+/g,'-');
function createGate({readPersonal,readTechnical=async()=>null,local=()=>[],recording=()=>false,now=()=>Date.now()}){
 const log=[];
 const technicalNotes=async()=>{const r=await readTechnical();return r&&r.ok?Records.current(r.notes):null;};
 function technicalMatches(cur,query,max){
  const notes=cur.rows.map(r=>({path:'Cortex/'+r.path,text:r.text,r}));
  const tokens=I.expandTokens([...new Set(I.tokenize(query))].slice(0,24)).slice(0,40);
  const best=notes.map(n=>({n,score:I.scoreNote(n,tokens)})).filter(x=>x.score>=6).sort((a,b)=>b.score-a.score||b.n.r.date.localeCompare(a.n.r.date)).slice(0,4),out=[];
  // One limit for all of them together, names and signatures included.
  let left=max;
  for(const {n} of best){
   const by='By '+n.r.author+' · '+n.r.date+' · from '+n.r.origin+(n.r.ref?' · '+n.r.ref:'')+'\n',cap=Math.min(1600,left-by.length-n.path.length);
   if(cap<200)break;
   const text=by+I.excerpt(n,tokens,cap).slice(0,cap);out.push({path:n.path,kind:'technical',text});left-=text.length+n.path.length;
  }
  return out;
 }
 async function context(req){
  const reader=typeof req?.reader==='string'&&Object.hasOwn(READERS,req.reader)?req.reader:null,rule=reader&&READERS[reader];
  const agent=reader==='agent'?AGENTS.find(a=>a.name===req.agent)?.name:null;
  const done=(notes,refused)=>{
   const chars=notes.reduce((n,x)=>n+x.text.length,0);
   log.push({at:now(),reader:reader||'unknown',agent:agent||null,refused:refused||null,chars,sources:notes.map(n=>({path:n.path,kind:n.kind||null,chars:n.text.length}))});
   if(log.length>200)log.shift();
   return refused?{ok:false,error:refused,notes:[]}:{ok:true,notes,chars,estTokens:Math.round(chars/4)};
  };
  if(!rule||reader==='agent'&&!agent)return done([],'refused');
  if(recording()||req.recording===true)return done([]);
  const query=String(req.query||'').slice(0,2000),max=rule.max,out=[];
  const room=()=>max-out.reduce((n,x)=>n+x.text.length,0);
  if(rule.local||rule.about)out.push(...local({query,aboutOnly:!rule.local}).map(n=>({...n,kind:n.kind||'approved-local'})));
  const r=typeof req.vaultPath==='string'&&req.vaultPath?await readPersonal(req.vaultPath):null,personal=r&&r.ok?r.notes:[];
  if(rule.fixed)out.push(...I.buildContext(personal,'',{maxChars:room(),core:rule.fixed,recent:false,index:false,maxMatched:0}).notes);
  else if(reader==='agent'){
   const own=new RegExp('(^|/)Memory/work/'+slug(agent)+'-\\d{4}-\\d{2}-\\d{2}\\.md$','i'),grants=[...(GRANTS[agent]||[]),own];
   out.push(...I.buildContext(personal.filter(n=>grants.some(re=>re.test(n.path))),query,{maxChars:room(),core:{},recent:false,index:false,maxMatched:4}).notes);
  }else if(rule.matchedOnly)out.push(...I.buildContext(personal,query,{maxChars:room(),core:{},recent:false,index:false,minScore:3,maxMatched:4}).notes);
  else out.push(...choose(personal,query,room()).notes);
  if((rule.technical||TECHNICAL.includes(agent))&&room()>300){const cur=await technicalNotes();if(cur)out.push(...technicalMatches(cur,query,room()));}
  // The recording may have begun while the notes were being read.
  if(recording())return done([]);
  return done(out);
 }
 async function status(){
  const cur=await technicalNotes();
  return {ok:true,technical:cur?{connected:true,current:cur.rows.length,proposed:cur.proposed.length,conflicts:cur.conflicts,held:cur.held.length,unlabelled:cur.unlabelled.length}:{connected:false},log:log.slice(-50).reverse()};
 }
 return {context,status};
}
module.exports={createGate,about,READERS:Object.keys(READERS)};
