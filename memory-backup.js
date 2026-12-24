'use strict';
// Safety copies of the local memory database (Mnemosyne, goals, reflections,
// agent tasks). Read-only towards the live database: nothing here edits,
// replaces or restores it.
const fs=require('node:fs'),path=require('node:path');
const KEEP=14; // daily copies kept on this Mac
const NAME=/^memory-(\d{4}-\d{2}-\d{2})\.sqlite$/;
function dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function tables(db){
 return db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(t=>t.name);
}
const quoted=name=>'"'+String(name).replace(/"/g,'""')+'"';
function listBackups(folder){
 try{return fs.readdirSync(folder).filter(n=>NAME.test(n)).sort();}catch{return [];}
}
// One verified copy per local day. Older copies are pruned only after a new
// copy passed its integrity check, so a damaged database never evicts good ones.
function backupDaily(db,folder,now=new Date()){
 if(!tables(db).length)return {ok:true,skipped:'empty'};
 fs.mkdirSync(folder,{mode:0o700,recursive:true});
 const st=fs.lstatSync(folder);
 if(!st.isDirectory()||st.isSymbolicLink())throw Error('Unsafe backup directory');
 fs.chmodSync(folder,0o700);
 const file='memory-'+dayKey(now)+'.sqlite',target=path.join(folder,file);
 if(fs.existsSync(target))return {ok:true,skipped:'exists',file};
 const temp=target+'.partial';
 fs.rmSync(temp,{force:true}); // only our own unfinished copy
 try{
  // VACUUM INTO writes a consistent snapshot without changing the source.
  db.prepare('VACUUM INTO ?').run(temp);
  fs.chmodSync(temp,0o600);
  const {DatabaseSync}=require('node:sqlite'),copy=new DatabaseSync(temp,{readOnly:true});
  try{
   const check=copy.prepare('PRAGMA integrity_check').all();
   if(check.length!==1||check[0].integrity_check!=='ok')throw Error('Backup failed its integrity check');
   for(const t of tables(db)){
    const count=x=>x.prepare('SELECT count(*) AS n FROM '+quoted(t)).get().n;
    if(count(copy)!==count(db))throw Error('Backup is incomplete');
   }
  }finally{copy.close();}
  fs.renameSync(temp,target);
 }catch(err){fs.rmSync(temp,{force:true});throw err;}
 for(const old of listBackups(folder).slice(0,-KEEP))fs.rmSync(path.join(folder,old),{force:true});
 return {ok:true,file};
}
// Plain JSON of every table, readable without JARVIS.
function exportData(db,now=new Date()){
 const out={};
 for(const t of tables(db))out[t]=db.prepare('SELECT * FROM '+quoted(t)).all().map(r=>({...r}));
 return {format:'jarvis-memory-export',version:1,exportedAt:now.toISOString(),tables:out};
}
module.exports={KEEP,dayKey,listBackups,backupDaily,exportData};
