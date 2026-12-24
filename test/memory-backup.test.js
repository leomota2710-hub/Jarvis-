'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
let sqlite;try{sqlite=require('node:sqlite');}catch{console.log('memory-backup.test.js SKIPPED: needs Node 22+');process.exit(0);}
const M=require('../mnemonic-store'),B=require('../memory-backup');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'memory-backup-')),dir=path.join(temp,'mnemosyne','backups');
let clock=new Date(2026,11,1,9),store;
const open=()=>{store=M.createStore(temp,()=>clock);return store;};
const count=f=>{const db=new sqlite.DatabaseSync(path.join(dir,f),{readOnly:true});try{return db.prepare('SELECT count(*) AS n FROM memories').get().n;}finally{db.close();}};
try{
 open();assert.deepEqual(B.listBackups(dir),[],'a brand-new database has nothing to copy');
 store.dispatch('add',{kind:'personal',text:'Prefiro voz grave'});store.close();
 clock=new Date(2026,11,2,9);open();
 assert.deepEqual(B.listBackups(dir),['memory-2026-12-02.sqlite']);assert.equal(count('memory-2026-12-02.sqlite'),1);
 assert.equal(fs.statSync(path.join(dir,'memory-2026-12-02.sqlite')).mode&0o777,0o600);
 store.dispatch('add',{kind:'personal',text:'Gosto de montanhas'});
 assert.equal(count('memory-2026-12-02.sqlite'),1,'one copy per day, taken before the day’s changes');
 clock=new Date(2026,11,3,0,5);store.dispatch('list');
 assert.equal(count('memory-2026-12-03.sqlite'),2,'an app left open overnight still gets its daily copy');
 assert.deepEqual({...store.dispatch('backup-status')},{ok:true,count:2,last:'2026-12-03',failed:false});
 const out=store.exportData();
 assert.equal(out.tables.memories.length,2);assert.ok(out.tables.strategy_goals&&out.tables.reflections&&out.tables.core_agents);
 assert.ok(JSON.stringify(out).includes('montanhas'));
 for(let d=4;d<=20;d++){clock=new Date(2026,11,d,9);store.dispatch('list');}
 assert.equal(B.listBackups(dir).length,B.KEEP);assert.equal(B.listBackups(dir).at(-1),'memory-2026-12-20.sqlite');
 // A failing copy is reported, prunes nothing and leaves the memory usable.
 const kept=B.listBackups(dir);
 fs.mkdirSync(path.join(dir,'memory-2026-12-21.sqlite.partial','x'),{recursive:true});
 clock=new Date(2026,11,21,9);
 assert.equal(store.dispatch('list').rows.length,2);
 assert.equal(store.dispatch('backup-status').failed,true);assert.deepEqual(B.listBackups(dir),kept);
 console.log('memory-backup.test.js PASS');
}finally{store?.close();fs.rmSync(temp,{recursive:true,force:true});}
