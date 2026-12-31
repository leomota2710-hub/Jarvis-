'use strict';
// His notes stay in the main process. The window says what it wants them for, and gets a map of
// titles, a result already worked out, or the one note he has just clicked: never the vault.
// Whoever asks for something else gets nothing. Contract: PERSONAL-NOTES.md.
const crypto=require('node:crypto');
const Rituals=require('../renderer/rituals'),Training=require('../renderer/training'),Bridge=require('../renderer/bridge'),Operations=require('../renderer/operations');
const Panels=require('../renderer/panels'),Office=require('../renderer/office'),Reflection=require('../renderer/reflection'),SecondBrain=require('../renderer/secondbrain'),Atlas=require('../renderer/memory-atlas');
const I=require('../renderer/intelligence'),{redactSecrets}=require('../renderer/brain'),{parseKey}=require('../renderer/dashboard');
const OPEN=12000,SNIPPET=160,EXCERPT=900,ROWS=150,SNIPPETS=20,LOG=200;
const fail=error=>({ok:false,error});
// Each purpose: which notes it used, and what the window may know about them.
const VIEWS={
 tasks(notes){
  const own=notes.find(n=>/(^|\/)Memory\/tasks\.md$/i.test(n.path)),queue=Bridge.findTasksNote(notes),{tasks,counts}=Operations.taskSnapshot(own?.text||'');
  return [[own,queue],{found:!!queue,snapshot:{tasks:tasks.slice(0,15),counts},bridge:Bridge.bridgeTasks(queue?.text||'')}];
 },
 briefing(notes){
  const n=Rituals.findBriefingNote(notes),text=n?.text||'';
  return [[n],{found:!!text.trim(),note:Rituals.parseBriefingNote(text),topics:Object.fromEntries(Object.keys(Panels.TOPICS).map(t=>[t,Panels.topicLines(text,t)]))}];
 },
 training(notes,p,now){
  const coach=Training.findTrainingNote(notes),day=Rituals.findBriefingNote(notes);
  return [[coach,day],{plan:Training.coachPlan(coach?.text||'',day?.text||'',now)}];
 },
 agents(notes){
  const n=Rituals.findAgentsNote(notes),text=n?.text||'';
  return [[n],{found:!!n,filled:!!text.trim(),reports:Rituals.parseAgentReports(text),office:Office.parseReports(text)}];
 },
 counts(notes,p,now,read){return [notes,{counts:SecondBrain.countVault(notes,read.skipped),templates:SecondBrain.templateStates(notes).filter(t=>t.present).map(t=>t.id)}];},
 reflection(notes,p,now){return parseKey(p.date)?[notes.filter(n=>Reflection.uses(n.path,p.date)),{vault:Reflection.digest(notes,p.date,now)}]:null;}
};
// Keys and passwords written in a note do not reach the window either.
const clean=v=>typeof v==='string'?redactSecrets(v):Array.isArray(v)?v.map(clean):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,clean(x)])):v;
const pause=()=>new Promise(setImmediate);
//   resolve(path)   the real path of a vault he allowed, or null (cortex/identity.js)
//   read(root)      readVault;  hidden(note): records with a door of their own
//   clicked()       spends one real click on something, seen by this process
//   typed(voice)    spends one real key or click, which may be older when he then speaks. An open
//                   microphone is not one: it lets JARVIS hear, not look in his notes
//   others()        what the AI readers received, from the gate
function createNotes({resolve,read,hidden=()=>false,recording=()=>false,clicked,typed,others=()=>[],now=()=>new Date()}){
 // New at every start: an id kept from another day opens nothing.
 const key=crypto.randomBytes(32),idOf=(root,rel)=>crypto.createHmac('sha256',key).update(root+'\0'+rel).digest('base64url').slice(0,22);
 const log=[],gathering=new Map(),links=new WeakMap();
 function told(purpose,count,refused=null){log.push({at:now().toISOString(),purpose,count,refused});if(log.length>LOG)log.shift();}
 const refuse=(purpose,error)=>{told(purpose,0,error);return fail(error);};
 // What is asked in the same instant shares one reading, which only begins afterwards.
 function gather(root){
  if(!gathering.has(root))gathering.set(root,new Promise(done=>setTimeout(done,5)).then(()=>{gathering.delete(root);return read(root);}));
  return gathering.get(root);
 }
 const named=(root,n)=>{const at=n.path.lastIndexOf('/');return {id:idOf(root,n.path),title:redactSecrets(n.path.slice(at+1).replace(/\.md$/i,'')),folder:redactSecrets(n.path.slice(0,Math.max(0,at)))};};
 async function serve(purpose,p,work){
  if(recording())return refuse(purpose,'recording');
  const root=await resolve(p.vaultPath);if(!root)return refuse(purpose,'vault');
  const got=await gather(root);if(!got.ok)return refuse(purpose,'unavailable');
  const r=await work(got.notes.filter(n=>!hidden(n)),root,got);
  // He may have begun to record, or taken the vault back, while it was being read. The recording
  // is asked last, with nothing to wait for between that and the answer.
  const same=await resolve(p.vaultPath)===root;
  if(recording())return refuse(purpose,'recording');
  if(!same)return refuse(purpose,'vault');
  if(r.error)return refuse(purpose,r.error);
  told(purpose,r.count);return {ok:true,contract:'notes.'+purpose,version:1,at:now().toISOString(),...r.out};
 }
 const map=p=>serve('map',p,(notes,root,got)=>{
  const found=Atlas.references(notes,n=>{if(!links.has(n))links.set(n,Atlas.targets(n.text));return links.get(n);}),rows=notes.map(n=>({...named(root,n),updated:n.updated||null}));
  rows.forEach((r,i)=>{r.links=found[i].map(j=>rows[j].id);});
  return {count:rows.length,out:{rows,total:got.total,skipped:got.skipped,failed:got.failed,clipped:got.clipped}};
 });
 async function open(p){
  if(recording())return refuse('open','recording');
  if(!clicked())return refuse('open','person');
  return serve('open',p,(notes,root)=>{
   const n=typeof p.id==='string'&&notes.find(x=>idOf(root,x.path)===p.id);if(!n)return {error:'not-found'};
   const text=redactSecrets(n.text);
   return {count:1,out:{note:{...named(root,n),updated:n.updated||null,text:text.slice(0,OPEN),clipped:n.clipped===true||text.length>OPEN}}};
  });
 }
 function around(text,words){
  const flat=text.replace(/\s+/g,' ').trim(),low=I.fold(flat),at=low.length===flat.length?words.map(w=>low.indexOf(w)).find(i=>i>=0)??0:0,from=Math.max(0,at-40);
  return flat.slice(from,from+SNIPPET);
 }
 // `recall`: he asked in the chat what JARVIS remembers, and the answer quotes up to four notes.
 async function search(p){
  if(recording())return refuse('search','recording');
  const query=typeof p.query==='string'?p.query.trim().slice(0,200):'',recall=p.recall===true,voice=p.voice===true;
  if(!query)return refuse('search','invalid');
  if(!typed(voice))return refuse('search','person');
  return serve('search',p,async(notes,root)=>{
   const phrase=I.fold(query),plain=[...new Set(I.tokenize(query))].slice(0,24),tokens=recall?(I.profileRecall(query)?[]:I.recallLookups(query)):I.expandTokens(plain),hits=[],phrases=[];
   if(recall){
    for(let i=0;i<notes.length;i++)if(i%50===49)await pause();
    const chosen=I.recallSelect(notes,query,4);
    const best=chosen.rows;
    return {count:best.length,out:{total:chosen.total,ambiguous:chosen.ambiguous===true,phrases,rows:best.map(({n,score},i)=>{
     const text=i<SNIPPETS?redactSecrets(n.text):'';
     return {...named(root,n),score,snippet:I.recallExcerpt({path:n.path,text},query,SNIPPET),...(recall&&!voice?{excerpt:I.recallExcerpt({path:n.path,text},query,EXCERPT)}:{})};
    })}};
   }
   for(let i=0;i<notes.length;i++){
    const n=notes[i];if(i%50===49)await pause(); // a large vault must not freeze the window
    const inPath=I.fold(n.path).includes(phrase),inText=I.fold(n.text).includes(phrase),score=I.scoreNote(n,tokens)+(inPath?20:0)+(inText?4:0);
    if(inPath||inText)phrases.push(idOf(root,n.path));
    if(score>0)hits.push({n,score});
   }
   const best=hits.sort((a,b)=>b.score-a.score).slice(0,ROWS);
   return {count:best.length,out:{total:hits.length,phrases,rows:best.map(({n,score},i)=>{
    const text=i<SNIPPETS?redactSecrets(n.text):'';
    return {...named(root,n),score,snippet:around(text,[phrase,...tokens])};
   })}};
  });
 }
 async function view(p){
  const purpose=typeof p.purpose==='string'&&Object.hasOwn(VIEWS,p.purpose)?p.purpose:null;if(!purpose)return refuse('unknown','refused');
  return serve(purpose,p,(notes,root,got)=>{
   const r=VIEWS[purpose](notes,p,now(),got);if(!r)return {error:'invalid'};
   return {count:new Set(r[0].filter(Boolean)).size,out:clean(r[1])};
  });
 }
 // When, what for, how many. No title, no path, no text.
 function history(){
  if(recording())return fail('recording');
  const ai=others().map(x=>({at:new Date(x.at).toISOString(),purpose:'ai:'+x.reader,count:x.sources.length,refused:x.refused||null}));
  return {ok:true,contract:'notes.log',version:1,at:now().toISOString(),rows:[...log,...ai].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,LOG)};
 }
 const safe=fn=>p=>Promise.resolve().then(()=>fn(p&&typeof p==='object'?p:{})).catch(()=>fail('unavailable'));
 return {map:safe(map),open:safe(open),search:safe(search),view:safe(view),log:safe(history)};
}
module.exports={createNotes,PURPOSES:Object.keys(VIEWS)};
