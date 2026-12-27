'use strict';
// Who is asking, decided in the main process. The window may only name a reader; what
// that reader is, and what it may see, is looked up here. Whatever is unknown is refused.
const {AGENTS}=require('../renderer/dispatch'),Company=require('../renderer/company');
const PERSON=['chat','council','research','voice'];
const CONTENT=['content'],WORK=['projects','routine'];
// The areas of his personal decisions each one may see. Health and money are never here:
// they go to JARVIS itself and to nobody else.
const AGENT_AREAS={'Chief of Staff':WORK,Training:['training'],Builder:['projects'],'Senior Dev':['projects'],
 Scout:CONTENT,Editor:CONTENT,Designer:CONTENT,Director:CONTENT,Cinematographer:CONTENT,'Sound Designer':CONTENT,Scriptwriter:CONTENT,Roteirista:CONTENT,Publisher:CONTENT};
const TEAM_AREAS={content:CONTENT,research:CONTENT,performance:['training'],operations:WORK,business:['business'],technology:['projects']};
const teamOf=id=>Company.TEAMS.find(t=>t.members.includes(id))?.id;
function createIdentity({core=()=>({missions:[],agents:[]}),paused=()=>false}={}){
 // null means refused.
 return function identify(req){
  const reader=typeof req?.reader==='string'?req.reader:'';
  if(PERSON.includes(reader))return {reader,agent:null,areas:null,query:null};
  if(reader==='agent'){
   const agent=AGENTS.find(a=>a.name===req.agent)?.name;
   return agent&&!paused()?{reader,agent,areas:AGENT_AREAS[agent]||[],query:null}:null;
  }
  if(reader==='mission'){
   // The goal and the audience come from the mission he ordered, never from the window.
   const {missions,agents}=core(),m=typeof req.mission==='string'?missions.find(x=>x.id===req.mission&&x.status==='running'):null;
   if(!m||paused())return null;
   const agent=agents.find(a=>a.id===m.to),team=m.to.startsWith('team:')?m.to.slice(5):agent?.builtin!==false?teamOf(m.to):null;
   // An order to the whole company passes from hand to hand, so it carries no personal one.
   return {reader,agent:agent?.name||team||'JARVIS',areas:TEAM_AREAS[team]||[],query:m.goal};
  }
  return null;
 };
}
// One real key or click, seen by this process, is good for one change and for a few
// seconds. The voice has no key of its own, and an open microphone is not one: the window can
// open it by itself. So what he says aloud spends a key or a click too, which may be older.
// `talk`: how old it may be when what followed was said aloud (0: no longer than `typed`).
function createPresence({now=()=>Date.now(),typed=15000,talk=0}={}){
 let hand=-Infinity;
 return {touch:()=>{hand=now();},
  take(voice){const good=now()-hand<=(voice===true?Math.max(typed,talk):typed);if(good)hand=-Infinity;return good;}};
}
// One press, one touch. The character a key writes and the repeats of a key held down come
// from the same press, so they are not another yes.
const isPress=input=>['mouseDown','touchStart'].includes(input?.type)||['rawKeyDown','keyDown'].includes(input?.type)&&input.isAutoRepeat!==true;
// Which folder is his vault. It holds after he picked it in the Mac's own window, when it
// is the clone of his private repository, or after he answered once. Nothing else is read.
// `forgottenFile`: the ones he took back. It wins over everything else, so a clone that
// verifies by itself does not return on its own: only picking the folder again brings it back.
function createVaultAccess({file,currentFile=null,forgottenFile=null,verified,ask,fs=require('node:fs/promises'),path=require('node:path')}){
 let known=null,damaged=false,gone=null,goneDamaged=false,current;const refused=new Set(),open=new Map();
 const real=async p=>{try{const r=await fs.realpath(p);return (await fs.stat(r)).isDirectory()?r:null;}catch{return null;}};
 const paths=async f=>{try{const v=JSON.parse(await fs.readFile(f,'utf8'));return Array.isArray(v)?[v.filter(x=>typeof x==='string'),false]:[[],true];}catch(e){return [[],e.code!=='ENOENT'];}};
 const list=async()=>{if(!known){const [v,bad]=await paths(file);known??=v.slice(-20);damaged=bad;}return known;};
 const forgotten=async()=>{if(!gone){const [v,bad]=forgottenFile?await paths(forgottenFile):[[],false];gone??=v;goneDamaged=bad;}return gone;};
 // Whole or not at all, and on the disk before anybody is told.
 async function put(f,v){
  const temp=f+'.partial';
  try{await fs.rm(temp,{force:true});const h=await fs.open(temp,'wx',0o600);try{await h.writeFile(JSON.stringify(v));await h.sync();}finally{await h.close();}await fs.rename(temp,f);return true;}
  catch{await fs.rm(temp,{force:true}).catch(()=>{});return false;}
 }
 async function keep(r){const l=await list();refused.delete(r);if(!l.includes(r)||damaged){known=[...l.filter(x=>x!==r),r].slice(-20);if(await put(file,known))damaged=false;}return true;}
 // He picked it himself in the Mac's window.
 async function grant(p){
  const r=await real(p);if(!r)return false;const g=await forgotten();
  if(goneDamaged){known=[];gone=[];if(await put(forgottenFile,[]))goneDamaged=false;} // nobody knows what he took back: only this one counts
  else if(g.includes(r)){gone=g.filter(x=>x!==r);await put(forgottenFile,gone);}
  return keep(r);
 }
 const barred=async p=>(await forgotten()).includes(p)||goneDamaged;
 async function check(p){
  if(await barred(p))return false;
  if((await list()).includes(p))return true;
  if(refused.has(p))return false;
  if(await Promise.resolve(verified(p)).catch(()=>false)||await Promise.resolve(ask(p)).catch(()=>false))return !await barred(p)&&keep(p);
  refused.add(p);return false;
 }
 // The real path of the vault, good for the operation that asked, or null. A folder that
 // does not exist, a relative path and one he refused or took back are all null.
 async function resolve(p){
  if(typeof p!=='string'||!p||p.length>1000||p.includes('\0')||!path.isAbsolute(p))return null;
  const r=await real(p);if(!r)return null;
  if(!open.has(r))open.set(r,check(r).finally(()=>open.delete(r)));
  if(!(await open.get(r)&&await real(p)===r)||await barred(r))return null;
  if(currentFile&&await using()!==r){current=r;await put(currentFile,{path:r});}
  return r;
 }
 async function using(){
  if(current===undefined){try{const v=JSON.parse(await fs.readFile(currentFile,'utf8'));current=typeof v?.path==='string'?v.path:null;}catch{current=null;}}
  return current;
 }
 async function all(){const l=await list(),now=currentFile?await using():null,g=await forgotten();return {now,every:[...new Set([...l,...(now?[now]:[])])].filter(p=>!g.includes(p))};}
 // Every folder he allowed as a vault, whatever the window says or leaves out. `missing`: any
 // of them, the selected one or not, cannot be looked at, so nobody can say what his decisions are.
 async function scope(){
  const {every}=await all(),found=[];
  for(const p of every)if(await real(p)===p)found.push(p);
  // The last one taken back is an absence that must be said, not an empty record of decisions.
  return {paths:found,missing:damaged||goneDamaged||found.length<every.length||!every.length&&(await forgotten()).length>0};
 }
 const sign=(...v)=>require('node:crypto').createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,24);
 // `revision` is the folder as it was shown: another one put in the same place is not the same.
 async function vaults(){const {every,now}=await all();return Promise.all(every.map(async p=>{
  const available=await real(p)===p,st=available?await fs.stat(p).catch(()=>null):null;
  return {id:sign('vault',p),revision:sign(p,available,st?.dev,st?.ino),name:path.basename(p),path:p,available,selected:p===now};}));}
 // He takes one back. The folder is not touched. Nothing changes unless it is written down.
 async function forget(id,revision){
  const v=(await vaults()).find(x=>x.id===id);if(!v)return {ok:false,error:'not-found'};if(v.revision!==revision)return {ok:false,error:'stale',why:'changed'};
  const next=[...await forgotten(),v.path];
  if(!forgottenFile||goneDamaged||!await put(forgottenFile,next))return {ok:false,error:'unavailable',why:'not-durable'};
  gone=next;known=(await list()).filter(x=>x!==v.path);if(!damaged)await put(file,known);
  if(v.selected){current=null;await put(currentFile,{path:null});}
  return {ok:true,path:v.path,selected:v.selected};
 }
 return {resolve,grant,scope,vaults,forget};
}
module.exports={createIdentity,createPresence,isPress,createVaultAccess,AGENT_AREAS,TEAM_AREAS};
