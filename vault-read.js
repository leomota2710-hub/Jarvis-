'use strict';
// Reads the markdown notes of an Obsidian vault. Every note is loaded; the
// bounds below only protect this Mac from a pathological folder, and whatever
// they leave out is counted and reported, never dropped silently.
const fs=require('node:fs/promises'),path=require('node:path');
const LIMITS=Object.freeze({files:5000,depth:12,noteChars:20000,totalChars:40000000});
const DAILY=/(^|\/)(?:journal|conversations)\/[^/]*\d{4}-\d{2}-\d{2}[^/]*\.md$/i;
const CORE=/(^|\/)(?:profile|briefing|decisions|tasks|agents)\.md$/i;
// Append-only notes: the newest lines are the point, so read the tail.
const TAIL=/(^|\/)Memory\/(?:tasks\.md|agents\.md|(?:journal|conversations)\/\d{4}-\d{2}-\d{2}\.md)$/i;
function rank(rel){return CORE.test(rel)?0:DAILY.test(rel)?2:1;}
async function findNotes(root,limits){
 const found=[];let unreadable=0;
 async function walk(dir,depth){
  let entries;
  try{entries=await fs.readdir(dir,{withFileTypes:true});}
  catch(err){if(depth===0)throw err;unreadable++;return;}
  for(const ent of entries){
   if(ent.name.startsWith('.'))continue;
   const full=path.join(dir,ent.name);
   if(ent.isDirectory()){if(depth<limits.depth)await walk(full,depth+1);else unreadable++;}
   else if(ent.isFile()&&ent.name.toLowerCase().endsWith('.md'))found.push(path.relative(root,full).split(path.sep).join('/'));
  }
 }
 await walk(root,0);
 // Core notes, then knowledge notes, then daily logs newest first: if a bound
 // is ever hit, the oldest daily logs are what is left out.
 found.sort((a,b)=>rank(a)-rank(b)||(rank(a)===2?path.basename(b).localeCompare(path.basename(a)):0)||a.localeCompare(b));
 return {found,unreadable};
}
// The vault is read again after every reply that is written down. A note that did
// not change is not read from disk twice; only its date and size are looked at.
const kept=new Map(),KEEP=6000;
async function readNote(root,rel,limit){
 const file=path.join(root,rel),st=await fs.stat(file),mark=st.mtimeMs+':'+st.ctimeMs+':'+st.size+':'+st.ino+':'+limit,old=kept.get(file);
 if(old&&old.mark===mark&&Date.now()-st.mtimeMs>2000){kept.delete(file);kept.set(file,old);return old.note;}
 const note=await readFile(file,rel,limit);
 kept.set(file,{mark,note});if(kept.size>KEEP)kept.delete(kept.keys().next().value);
 return note;
}
async function readFile(file,rel,limit){
 const handle=await fs.open(file,'r');
 try{
  const {size,mtime}=await handle.stat(),tail=TAIL.test(rel);
  const bytes=Buffer.alloc(Math.min(size,limit*4));
  const {bytesRead}=await handle.read(bytes,0,bytes.length,tail?Math.max(0,size-bytes.length):0);
  const text=bytes.subarray(0,bytesRead).toString('utf8');
  return {path:rel,text:tail?text.slice(-limit):text.slice(0,limit),clipped:size>bytes.length||text.length>limit,updated:mtime.toISOString()};
 }finally{await handle.close();}
}
async function readVault(root,overrides){
 if(!root||typeof root!=='string')return {ok:false,error:'No vault path set',notes:[]};
 const limits={...LIMITS,...overrides};
 try{
  const {found,unreadable}=await findNotes(root,limits);
  const notes=[];let failed=unreadable,clipped=0,chars=0,i=0;
  const picked=found.slice(0,limits.files);
  while(i<picked.length&&chars<limits.totalChars){
   const batch=picked.slice(i,i+32);i+=batch.length;
   for(const r of await Promise.all(batch.map(rel=>readNote(root,rel,limits.noteChars).catch(()=>null)))){
    if(!r){failed++;continue;}
    if(r.clipped)clipped++;
    chars+=r.text.length;notes.push(r); // the same object while the note does not change
   }
  }
  return {ok:true,notes,total:found.length,skipped:found.length-Math.min(i,picked.length),failed,clipped};
 }catch(err){return {ok:false,error:String(err.message||err),notes:[]};}
}
module.exports={LIMITS,readVault};
