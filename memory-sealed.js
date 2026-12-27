'use strict';
// Backups are protected by Electron's OS-backed safeStorage. Never silently
// create a cleartext backup when the platform key store is unavailable.
// The active SQLite file and old legacy copies remain untouched.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const B=require('./memory-backup');
const NAME=/^memory-\d{4}-\d{2}-\d{2}\.sqlite\.enc$/;
const MAX=64*1024*1024;
function available(s){
 return !!s?.isEncryptionAvailable?.() && s?.getSelectedStorageBackend?.()!=='basic_text';
}
function folderSafe(folder){
 fs.mkdirSync(folder,{mode:0o700,recursive:true});
 if(!fs.lstatSync(folder).isDirectory()||fs.lstatSync(folder).isSymbolicLink())throw Error('Unsafe backup folder');
 fs.chmodSync(folder,0o700);
}
function list(folder){
 try { return fs.readdirSync(folder).filter(n=>NAME.test(n)&&fs.lstatSync(path.join(folder,n)).isFile()).sort(); } catch {return [];}
}
// A crash or a power cut can leave an unfinished plaintext snapshot behind.
// Only this module's own old work folders are removed, never a backup.
function sweep(folder,now=Date.now()){
 for(const n of fs.readdirSync(folder)){
  if(!/^\.snapshot-[A-Za-z0-9]{6}$/.test(n))continue;
  const p=path.join(folder,n);
  try{const st=fs.lstatSync(p);if(st.isDirectory()&&now-st.mtimeMs>600000)fs.rmSync(p,{recursive:true,force:true});}catch{}
 }
}
function digest(b){return crypto.createHash('sha256').update(b).digest('hex');}
function verifySqlite(file,source){
 const copy=new DatabaseSync(file,{readOnly:true});
 try {
  const check=copy.prepare('PRAGMA integrity_check').all();
  if(check.length!==1||check[0].integrity_check!=='ok')throw Error('Invalid SQLite backup');
  if(source){
   const names=source.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
   for(const {name} of names){
    const q='SELECT count(*) AS n FROM "'+name.replace(/"/g,'""')+'"';
    if(source.prepare(q).get().n!==copy.prepare(q).get().n)throw Error('Incomplete backup');
   }
  }
 } finally {copy.close();}
}
function openEnvelope(s,bytes){
 if(!available(s)||!Buffer.isBuffer(bytes)||bytes.length>MAX*2)throw Error('Secure storage unavailable or backup too large');
 const envelope=JSON.parse(s.decryptString(bytes));
 if(envelope.version!==1||typeof envelope.data!=='string'||typeof envelope.hash!=='string')throw Error('Invalid sealed backup');
 const plain=Buffer.from(envelope.data,'base64');
 if(!plain.length||plain.length>MAX||digest(plain)!==envelope.hash)throw Error('Backup failed verification');
 return plain;
}
function backupDaily(db,folder,s,now=new Date()){
 if(!available(s))throw Error('Secure backup unavailable');
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' LIMIT 1").get())return {ok:true,skipped:'empty'};
 folderSafe(folder);sweep(folder);
 const file='memory-'+B.dayKey(now)+'.sqlite.enc',target=path.join(folder,file);
 if(fs.existsSync(target)){
  const st=fs.lstatSync(target);if(!st.isFile()||st.size>MAX*2)throw Error('Unsafe existing backup');
  openEnvelope(s,fs.readFileSync(target));return {ok:true,skipped:'exists',file};
 }
 // VACUUM INTO needs an absent destination. A private uniquely named directory
 // avoids exposing the temporary plaintext to other local accounts.
 const work=fs.mkdtempSync(path.join(folder,'.snapshot-'));
 fs.chmodSync(work,0o700);
 const snapshot=path.join(work,'snapshot.sqlite'),sealed=path.join(work,'snapshot.enc');
 try {
  db.prepare('VACUUM INTO ?').run(snapshot);
  fs.chmodSync(snapshot,0o600);
  if(fs.statSync(snapshot).size>MAX)throw Error('Backup too large');
  verifySqlite(snapshot,db);
  const bytes=fs.readFileSync(snapshot),encrypted=s.encryptString(JSON.stringify({version:1,hash:digest(bytes),data:bytes.toString('base64')}));
  if(!Buffer.isBuffer(encrypted)||!openEnvelope(s,encrypted).equals(bytes))throw Error('Encryption verification failed');
  const fd=fs.openSync(sealed,'wx',0o600);try{fs.writeFileSync(fd,encrypted);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  // No overwrite, including a symlink. Existing backups are untouched.
  fs.linkSync(sealed,target);
 } finally {fs.rmSync(work,{recursive:true,force:true});}
 // Legacy .sqlite copies are deliberately not pruned/migrated automatically.
 for(const old of list(folder).slice(0,-B.KEEP))fs.unlinkSync(path.join(folder,old));
 return {ok:true,file};
}
// Export a verified recovery SQLite file to a fresh destination. Never
// replace the running database; the owner can inspect it before manual restore.
// `clean` takes out what he erased for good, so that an old copy never brings it back.
function recoverCopy(folder,name,destination,s,clean=()=>{}){
 if(typeof name!=='string'||!NAME.test(name))throw Error('Invalid backup');
 const src=path.join(folder,name),st=fs.lstatSync(src);
 if(!st.isFile()||st.size>MAX*2)throw Error('Unsafe backup');
 const plain=openEnvelope(s,fs.readFileSync(src));
 let wrote=false,fd;
 try {
  fd=fs.openSync(destination,'wx',0o600);wrote=true;
  fs.writeFileSync(fd,plain);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;
  verifySqlite(destination);clean(destination);verifySqlite(destination);
 }catch(e){if(fd!==undefined)try{fs.closeSync(fd);}catch{}if(wrote)fs.unlinkSync(destination);throw e;}
 return {ok:true,file:path.basename(destination)};
}
module.exports={available,list,backupDaily,recoverCopy};
