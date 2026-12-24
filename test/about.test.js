'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const M=require('../mnemonic-store');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'about-')),file=path.join(dir,'about.json');let db;
try{
 db=M.createStore(dir);const c=(a,p)=>db.dispatch(a,p);
 assert.deepEqual(c('about-get').about,{training:[],notes:[]});assert.deepEqual(c('about-context').notes,[]);
 assert.equal(db.about.importFile(file).skipped,'none');
 // Something he already had stays exactly as it was.
 const old=c('strategy-save',{title:'Example Mountain',due:'',blocker:'waiting',status:'active',priority:3,milestones:[]}).goal;
 fs.writeFileSync(file,JSON.stringify({projects:['example mountain',{title:'First video',next:'Write the script'},{title:'password: x'}],training:['running','strength training','Running'],notes:['Example fact']}));
 assert.deepEqual(db.about.importFile(file),{ok:true,projects:1,added:3});
 assert.deepEqual(c('strategy-list').goals.map(g=>g.title),['Example Mountain','First video']);
 assert.deepEqual(c('strategy-list').goals[0],old);
 // The same file never comes back after he deletes something.
 c('strategy-remove',{id:c('strategy-list').goals[1].id});
 assert.equal(db.about.importFile(file).skipped,'done');assert.equal(c('strategy-list').goals.length,1);
 const note=c('about-context').notes[0];
 assert.match(note.text,/Active projects: Example Mountain \[blocked: waiting\]\. Regular training: running; strength training\. Also: Example fact\./);
 assert.equal(c('about-save',{training:['api key 123'],notes:[]}).ok,false);
 assert.equal(c('about-save',{training:['cycling'],notes:[]}).ok,true);
 c('preferences',{learn:false,context:false});assert.deepEqual(c('about-context').notes,[],'his context switch applies here too');
 fs.writeFileSync(file,'{broken');assert.equal(db.about.importFile(file).ok,false);
 db.close();db=M.createStore(dir);assert.deepEqual(db.dispatch('about-get').about.training,['cycling']);
 assert.ok(db.exportData().tables.about_me.length===1,'included in the export and the daily copy');
}finally{db?.close();fs.rmSync(dir,{recursive:true,force:true});}
console.log('about.test.js PASS');
