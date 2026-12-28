'use strict';
// The one door to his memory. Everything that goes from the vaults or the local
// database to an AI model is chosen here, in the main process, by who asks and
// what for. Who is not on the list receives nothing.
const I=require('../renderer/intelligence'),Records=require('./records');
const {looksLike,privacyOf}=require('./decisions'),{createIdentity}=require('./identity');
const mem=name=>new RegExp('(^|/)Memory/'+name+'\\.md$','i'),within=name=>new RegExp('^'+name+'/','i');
const CHANNEL=[mem('channel'),within('Channel')];
// What each agent may find in the personal vault besides its own past work.
const GRANTS={'Chief of Staff':[mem('projects'),mem('tasks')],Training:[mem('training'),within('Training')],
 Scout:CHANNEL,Editor:CHANNEL,Designer:CHANNEL,Director:CHANNEL,Cinematographer:CHANNEL,'Sound Designer':CHANNEL,Scriptwriter:CHANNEL,Roteirista:CHANNEL,Publisher:CHANNEL};
const TECHNICAL=['Builder','Senior Dev'];
// Which vaults a reader's decisions come from; the areas are in cortex/identity.js.
const BOTH=['personal','technical'];
// Only the chat and the council, answering a question of his, receive health and money.
const READERS={
 chat:{max:22000,local:true,technical:true,decisions:BOTH,sensitive:true},
 council:{max:14000,technical:true,decisions:BOTH,sensitive:true},
 research:{max:6000,matchedOnly:true,technical:true,decisions:['technical']},
 voice:{max:9000,about:true,fixed:{profile:3400,briefing:3400,decisions:1600},decisions:BOTH},
 agent:{max:6000,decisions:BOTH},
 // A mission receives the decisions its goal touches and, so that it can recommend for him, what he
 // approved in the local memory and his goals on the same subject. Never health or money, and no note at all.
 mission:{max:1200,decisions:BOTH,only:true,known:900}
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
// A question about him brings every standing note, as before the gate: a date may be
// written in another language or in a note the question does not name. A general
// question brings only the notes it touches, and leaves the diary out.
const STANDING={profile:3400,briefing:3400,decisions:1600,agents:1800,tasks:1400,training:1300,projects:1300,channel:1100};
function choose(notes,query,max){
 const q=about(query),tokens=I.expandTokens(I.tokenize(query)),core=q.his?STANDING:{profile:800};
 const near=re=>notes.some(n=>re.test(n.path)&&I.scoreNote(n,tokens)>=1);
 if(!q.his)for(const kind of Object.keys(STANDING))if(kind!=='profile'&&near(mem(kind)))core[kind]=Math.min(1800,STANDING[kind]);
 return I.buildContext(notes,query,{maxChars:max,core,recent:q.his,index:q.past||q.his,maxMatched:q.his?8:4});
}
const slug=name=>name.toLowerCase().replace(/\s+/g,'-');
function createGate({readPersonal,readTechnical=async()=>null,local=()=>[],recording=()=>false,now=()=>Date.now(),identify=createIdentity(),decisions=null}){
 const log=[];
 const technicalNotes=async()=>{const r=await readTechnical();return r&&r.ok?Records.current(r.notes):null;};
 function technicalMatches(cur,query,max){
  const notes=cur.rows.filter(r=>!decisions||r.type!=='decisions').map(r=>({path:'Cortex/'+r.path,text:r.text,r}));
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
  const who=identify(req),reader=who&&Object.hasOwn(READERS,who.reader)?who.reader:null,rule=reader&&READERS[reader],agent=who?.agent||null;
  const done=(notes,refused)=>{
   const chars=notes.reduce((n,x)=>n+x.text.length,0);
   log.push({at:now(),reader:reader||'unknown',agent:agent||null,refused:refused||null,chars,sources:notes.map(n=>({path:n.path,kind:n.kind||null,chars:n.text.length}))});
   if(log.length>200)log.shift();
   return refused?{ok:false,error:refused,notes:[]}:{ok:true,notes,chars,estTokens:Math.round(chars/4)};
  };
  if(!rule)return done([],'refused');
  if(recording()||req.recording===true)return done([]);
  const query=String(who.query??req.query??'').slice(0,2000),max=rule.max,out=[];
  const room=()=>max-out.reduce((n,x)=>n+x.text.length,0);
  // His decisions first, so that a long note never pushes one out.
  if(decisions&&rule.decisions)out.push(...await decisions.relevant({query,areas:who.areas,sensitive:!!rule.sensitive&&!!query.trim(),vault:req.vaultPath||null,spaces:rule.decisions,max:Math.min(1600,rule.only?max:max/5),limit:5}).catch(()=>[]));
  if(rule.known){
   let left=rule.known;
   for(const n of local({query,aboutOnly:false}))if(/^(?:Mnemosyne|Strategos) /.test(n.path)&&n.text.length<=left&&!privacyOf({title:'',decision:n.text}).length){out.push({...n,kind:'approved-local'});left-=n.text.length;}
  }
  if(rule.only)return done(recording()?[]:out);
  if(rule.local||rule.about)out.push(...local({query,aboutOnly:!rule.local}).map(n=>({...n,kind:n.kind||'approved-local'})));
  const r=typeof req.vaultPath==='string'&&req.vaultPath?await readPersonal(req.vaultPath):null,personal=r&&r.ok?r.notes.filter(n=>!looksLike(n)):[];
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
 async function status(vault=null){
  const cur=await technicalNotes();
  return {ok:true,technical:cur?{connected:true,current:cur.rows.length,proposed:cur.proposed.length,conflicts:cur.conflicts,held:cur.held.length,unlabelled:cur.unlabelled.length}:{connected:false},decisions:decisions?(await decisions.list({vault}).catch(()=>null))?.counts||null:null,log:log.slice(-50).reverse()};
 }
 return {context,status,log:()=>log.slice()};
}
module.exports={createGate,about,READERS:Object.keys(READERS)};
