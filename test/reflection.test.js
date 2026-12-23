'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const R=require('../renderer/reflection'),D=require('../renderer/dashboard'),M=require('../mnemonic-store');
const now=new Date(),date=R.yesterday(now),today=D.dateKey(now);
const note={path:'Memory/journal/'+date+'.md',text:'## 09:00 · Jarvis\n- User: Example\n- Jarvis: Answer\n## 10:00 · Other\n- User: incomplete\n'};
const opts={date,now,vaultReadable:true,notes:[note,{path:'Memory/tasks.md',text:'- [queued] Dev: code ('+date+')\n- [done] Dev: code ('+date+')\n- [needs-ok] Muse: check ('+today+')'}],memories:[{kind:'strategic',status:'approved',text:'Example goal',updated:new Date(date+'T12:00:00').toISOString()},{kind:'reflective',status:'pending',text:'Example suggestion'}],calendar:[{id:'a',date,time:'10:00',title:'Example scheduled item'}],missions:{mountain:{logs:[{id:'b',sport:'hike',date,minutes:120,km:8,elevation:300}]}}};
const live=R.build(opts),s=live.snapshot;
assert.equal(s.count.journal,1);assert.equal(s.count.localEvents,1);assert.equal(s.count.vaultEvents,null);
assert.equal(s.count.mountain,1);assert.equal(s.count.ironman,0);assert.equal(s.count.approvedUpdates,1);
assert.equal(s.count.goals,1);assert.equal(s.count.pending,1);assert.equal(s.count.awaiting,1);assert.equal(s.count.doneTasks,1);
assert.deepEqual(s.priorities,['approval','pending','briefing']);
assert.equal(R.build({...opts,vaultReadable:false,memories:null}).snapshot.count.journal,null);
assert.equal(R.build({...opts,vaultReadable:false,memories:null}).snapshot.count.goals,null);
assert.equal(R.validateSnapshot({...s,count:{...s.count,journal:-1}}),null);
assert.equal(R.validateSnapshot({...s,priorities:['fake']}),null);
assert.equal(R.validateSnapshot(s).date,date);
assert.ok(!JSON.stringify(s).includes('Example goal'));
const app=fs.readFileSync(require.resolve('../renderer/app.js'),'utf8');
assert.ok(app.includes('setInterval(autoReflection,15*60*1000)')&&app.includes('!autoReflectionEnabled()||!vaultVerified'));
assert.ok(app.includes('mountReflection(body,lang)')&&app.includes('speak(spokenBriefing, true'));
assert.ok(!app.includes('fallbackNoted = true; addMsg'));
try{require('node:sqlite');}catch{console.log('reflection.test.js pure logic PASS; SQLite unavailable in shell Node');process.exit(0);}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reflection-test-'));let db;
try{
 db=M.createStore(dir);const c=(...args)=>db.dispatch(...args);
 assert.equal(c('reflection-save',{snapshot:s,auto:true}).ok,true);
 assert.equal(c('reflection-save',{snapshot:s,learning:'Prepare earlier',nextStep:'Review plan'}).ok,true);
 assert.equal(c('reflection-save',{snapshot:{...s,count:{...s.count,journal:3}},auto:true}).skipped,true);
 assert.equal(c('reflection-list').rows[0].snapshot.count.journal,1);
 assert.equal(c('reflection-save',{snapshot:s,learning:'password: fake'}).ok,false);
 db.close();db=M.createStore(dir);
 assert.equal(db.dispatch('reflection-list').rows[0].nextStep,'Review plan');
 assert.equal(db.dispatch('reflection-remove',{date}).ok,true);
 assert.equal(db.dispatch('reflection-list').rows.length,0);
 console.log('reflection.test.js PASS: source counts, dates, missing data, snapshot privacy, SQLite persistence, no overwrite, deletion');
}finally{db?.close();fs.rmSync(dir,{recursive:true,force:true});}
