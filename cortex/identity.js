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
// seconds. The voice has no key: the microphone he opened stands for him, but only for
// changes that are not private. The private ones ask for themselves (cortex/confirm.js).
function createPresence({now=()=>Date.now(),typed=15000,spoken=2*3600000}={}){
 let hand=-Infinity,mic=-Infinity;
 return {touch:()=>{hand=now();},microphone:()=>{mic=now();},
  take(voice){if(now()-hand<=typed){hand=-Infinity;return true;}return voice===true&&now()-mic<=spoken;}};
}
// Which folder is his vault. It holds after he picked it in the Mac's own window, when it
// is the clone of his private repository, or after he answered once. Nothing else is read.
function createVaultAccess({file,currentFile=null,verified,ask,fs=require('node:fs/promises'),path=require('node:path')}){
 let known=null,damaged=false,current;const refused=new Set(),open=new Map();
 const real=async p=>{try{const r=await fs.realpath(p);return (await fs.stat(r)).isDirectory()?r:null;}catch{return null;}};
 const list=async()=>{if(!known){try{const v=JSON.parse(await fs.readFile(file,'utf8'));known=Array.isArray(v)?v.filter(x=>typeof x==='string').slice(-20):[];damaged=!Array.isArray(v);}catch(e){known=[];damaged=e.code!=='ENOENT';}}return known;};
 async function grant(p){const r=await real(p);if(!r)return false;const l=await list();refused.delete(r);if(!l.includes(r)){known=[...l,r].slice(-20);try{await fs.writeFile(file,JSON.stringify(known),{mode:0o600});}catch{}}return true;}
 async function check(p){
  if((await list()).includes(p))return true;
  if(refused.has(p))return false;
  if(await Promise.resolve(verified(p)).catch(()=>false)||await Promise.resolve(ask(p)).catch(()=>false))return grant(p);
  refused.add(p);return false;
 }
 // The real path of the vault, good for the operation that asked, or null. A folder that
 // does not exist, a relative path and one he refused are all null.
 async function resolve(p){
  if(typeof p!=='string'||!p||p.length>1000||p.includes('\0')||!path.isAbsolute(p))return null;
  const r=await real(p);if(!r)return null;
  if(!open.has(r))open.set(r,check(r).finally(()=>open.delete(r)));
  if(!(await open.get(r)&&await real(p)===r))return null;
  if(currentFile&&await using()!==r){current=r;try{await fs.writeFile(currentFile,JSON.stringify({path:r}),{mode:0o600});}catch{}}
  return r;
 }
 async function using(){
  if(current===undefined){try{const v=JSON.parse(await fs.readFile(currentFile,'utf8'));current=typeof v?.path==='string'?v.path:null;}catch{current=null;}}
  return current;
 }
 // Every folder he allowed as a vault, whatever the window says or leaves out. `missing`: one
 // is set up and cannot be looked at, so nobody can say what his decisions are.
 async function scope(){
  const l=await list(),now=currentFile?await using():null,all=[...new Set([...l,...(now?[now]:[])])],paths=[];
  for(const p of all)if(await real(p)===p)paths.push(p);
  return {paths,missing:damaged||(now?!paths.includes(now):paths.length<all.length)};
 }
 return {resolve,grant,scope};
}
module.exports={createIdentity,createPresence,createVaultAccess,AGENT_AREAS,TEAM_AREAS};
