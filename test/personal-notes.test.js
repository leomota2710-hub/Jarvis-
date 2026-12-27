'use strict';
// v0.51.2: his notes stay in the main process. Invented notes only, always in a folder of their own.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createNotes,PURPOSES}=require('../notes'),{readVault}=require('../vault-read'),{createPresence,createVaultAccess}=require('../cortex/identity'),{createGate}=require('../cortex/gate'),{looksLike}=require('../cortex/decisions');
const Rituals=require('../renderer/rituals'),Training=require('../renderer/training'),Bridge=require('../renderer/bridge'),Operations=require('../renderer/operations'),Panels=require('../renderer/panels'),Office=require('../renderer/office'),Reflection=require('../renderer/reflection'),SecondBrain=require('../renderer/secondbrain'),Watchtower=require('../renderer/watchtower'),Atlas=require('../renderer/memory-atlas'),Dashboard=require('../renderer/dashboard'),I=require('../renderer/intelligence');
const day=d=>Dashboard.dateKey(new Date(Date.now()+d*86400000)),today=day(0),yesterday=Reflection.yesterday();
const VAULT={
 'Memory/profile.md':'# Profile\nInvented person PROFILEMARK. See [[Rowing]].',
 'Memory/briefing.md':`Updated: ${today}\n# Inbox\n- Reply to the invented club BRIEFMARK\n# Agenda\n- ${today} 09:00 invented dentist\n- ${yesterday} 18:00 invented dinner\n# Commitments\n- Send the invented form\n# Health\n- Coach: easy run Z2\n# Channel\n- Video three is invented\n# Diary\nLoose line LOOSEMARK outside every section title\n`,
 'Memory/tasks.md':`# Tasks\nHEADMARK\n- [queued] Scout: look for kayaks (${today})\n- [done] Muse: book the invented boat (${yesterday}) — booked, INVENTEDNOTE\n- [needs-ok] Muse: pay the invented boat (${today})\n`,
 'Memory/training.md':'# Plan\nCOACHSECRET long history of an old injury\n- today: easy run Z2, 40 min\n',
 'Memory/agents.md':'- Scout: [working] checking invented kayaks\n- Builder: idle notes\nAGENTPROSE\n',
 ['Memory/journal/'+yesterday+'.md']:'## 09:00 · Jarvis\n- User: Example\n- Jarvis: JOURNALMARK\n',
 'Sport/Rowing.md':'# Rowing\nThe turquoise paddle is in the [[Shed|old shed]]. password: hunter2hunter2',
 'Home/Shed.md':'# Shed\n[[Rowing]] and [[Nowhere]] SHEDMARK '+'word '.repeat(400)+'violet kettle at the end',
 'Templates/decision.md':'# Decision\nturquoise template','Inbox/2026-01-02.md':'- 09:00 invented thought',
 'decisions/20260101-leonardo-00000001.md':'---\nid: 20260101-leonardo-00000001\nspace: personal\ntype: decisions\nauthor: leonardo\norigin: test\ndate: 2026-01-01\nstate: approved\n---\nDECISIONMARK'
};
function setup(t,over={}){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'personal-notes-')));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const [rel,text] of Object.entries(VAULT)){const f=path.join(root,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,text);}
 const s={root,rec:false,allowed:true,reads:0,at:1e6},click=createPresence({now:()=>s.at,typed:5000}),key=createPresence({now:()=>s.at});
 Object.assign(s,{click:()=>{click.touch();key.touch();},key:()=>key.touch(),mic:()=>key.microphone()});
 s.n=createNotes({resolve:async p=>s.allowed&&p===root?root:null,read:async r=>{s.reads++;const v=await readVault(r);s.during?.();return v;},hidden:looksLike,recording:()=>s.rec,clicked:()=>click.take(false),typed:v=>key.take(v),...over});
 s.do=(what,p)=>s.n[what]({vaultPath:root,...p});s.raw=async()=>(await readVault(root)).notes.filter(n=>!looksLike(n));
 s.id=async title=>(await s.do('map')).rows.find(r=>r.title===title).id;
 return s;
}
const MARKS=['PROFILEMARK','LOOSEMARK','HEADMARK','COACHSECRET','AGENTPROSE','JOURNALMARK','SHEDMARK','turquoise','DECISIONMARK','hunter2'];

test('no channel returns the vault, and the window has none left to ask with',async t=>{
 const s=setup(t),out=[await s.do('map')];
 for(const purpose of PURPOSES)out.push(await s.do('view',{purpose,date:yesterday}));
 for(const r of out)assert.equal(r.ok,true,JSON.stringify(r));
 for(const m of MARKS)assert.ok(!JSON.stringify(out).includes(m),m+' left the main process');
 const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
 assert.ok(!/vault:read|readVault/.test(read('preload.js'))&&!/['"]vault:read['"]/.test(read('main.js')));
 for(const f of fs.readdirSync(path.join(__dirname,'../renderer')).filter(x=>x.endsWith('.js')))assert.ok(!/readVault\(|\bvault\.notes\b/.test(read('renderer/'+f)),f);
});
test('the map has titles and links only, and the same links as before',async t=>{
 const s=setup(t),m=await s.do('map');
 assert.deepEqual(Object.keys(m.rows[0]).sort(),['folder','id','links','title','updated']);
 const by=n=>m.rows.find(r=>r.title===n),row=by('Rowing');assert.deepEqual([row.folder,row.links],['Sport',[by('Shed').id]]);assert.deepEqual(by('Shed').links,[row.id]);assert.deepEqual(by('profile').links,[row.id]);
 assert.ok(Number.isFinite(Date.parse(row.updated)));assert.equal(m.total,Object.keys(VAULT).length);assert.equal(m.rows.length,Object.keys(VAULT).length-1,'a record of a decision has its own door');
 const g=Atlas.build(Dashboard.groupNotes(m.rows.map(r=>({...r,path:r.folder+'/'+r.title+'.md'}))));assert.equal(g.edges.filter(x=>x.kind==='reference').length,2);
});
test('an unknown purpose, a wrong folder and a malformed request receive nothing',async t=>{
 const s=setup(t);
 for(const purpose of [undefined,'all','constructor','__proto__','chat',{},['tasks']]){const r=await s.do('view',{purpose});assert.deepEqual(r,{ok:false,error:'refused'},String(purpose));}
 for(const vaultPath of ['','/etc',s.root+'/Memory',null,{}])for(const w of ['map','view','open','search']){s.click();const r=await s.n[w]({vaultPath,purpose:'tasks',query:'x',id:'x'});assert.deepEqual(r,{ok:false,error:'vault'},w);}
 assert.equal(s.reads,0);assert.equal((await s.do('view',{purpose:'reflection',date:'../../x'})).error,'invalid');
 for(const p of [null,undefined,'x',5])assert.equal((await s.n.map(p)).ok,false);
});
test('one real click opens one note; asking note by note is refused and written down',async t=>{
 const s=setup(t),ids=(await s.do('map')).rows.map(r=>r.id);
 for(const id of ids)assert.deepEqual(await s.do('open',{id,confirmed:true,person:true}),{ok:false,error:'person'});
 s.key();assert.equal((await s.do('open',{id:ids[0]})).error,'person','typing is not opening');
 s.click();const got=[];for(const id of ids)got.push(await s.do('open',{id}));
 assert.equal(got.filter(r=>r.ok).length,1);assert.ok(got.slice(1).every(r=>r.error==='person'));
 s.click();s.at+=6000;assert.equal((await s.do('open',{id:ids[0]})).error,'person','an old click is worth nothing');
 s.click();const both=await Promise.all(ids.slice(0,4).map(id=>s.do('open',{id})));assert.equal(both.filter(r=>r.ok).length,1,'together too');
 const log=await s.n.log();assert.equal(log.rows.filter(r=>r.purpose==='open'&&r.refused==='person').length,ids.length*2+1+3);
});
test('an opened note is the one he clicked, without its passwords, and an old id opens nothing',async t=>{
 const s=setup(t),id=await s.id('Rowing');s.click();const r=await s.do('open',{id});
 assert.match(r.note.text,/turquoise paddle/);assert.doesNotMatch(r.note.text,/hunter2/);assert.equal(r.note.title,'Rowing');
 const later=createNotes({resolve:async()=>s.root,read:readVault,clicked:()=>true,typed:()=>true});
 assert.equal((await later.open({vaultPath:s.root,id})).error,'not-found');assert.notEqual((await later.map({vaultPath:s.root})).rows.find(x=>x.title==='Rowing').id,id);
 s.click();assert.equal((await s.do('open',{id:'Sport/Rowing.md'})).error,'not-found');s.click();assert.equal((await s.do('open',{id:'../../etc/passwd'})).error,'not-found');
});
test('a search needs a key, a click or the open microphone, and gives short pieces',async t=>{
 const s=setup(t);assert.equal((await s.do('search',{query:'violet kettle'})).error,'person');
 s.key();const r=await s.do('search',{query:'violet kettle'});assert.equal(r.rows[0].title,'Shed');assert.match(r.rows[0].snippet,/violet kettle/);
 assert.ok(r.rows.every(x=>x.snippet.length<=160&&!('excerpt' in x)&&!('text' in x)));assert.deepEqual(r.phrases,[r.rows[0].id]);
 assert.equal((await s.do('search',{query:'violet kettle'})).error,'person','one key, one search');
 assert.equal((await s.do('search',{query:'violet kettle',voice:true})).error,'person','saying it was the voice is not enough');
 s.key();const p=await s.do('search',{query:'turquoise paddle'});assert.ok(!JSON.stringify(p).includes('hunter2'));
 s.key();const told=await s.do('search',{query:'turquoise paddle',recall:true});assert.ok(told.rows.length<=4&&told.rows.every(x=>x.excerpt.length<=900&&x.folder!=='Templates'));
 s.mic();const v=await s.do('search',{query:'turquoise paddle',recall:true,voice:true});assert.ok(v.ok&&v.rows.every(x=>!('excerpt' in x)));
 s.key();assert.equal((await s.do('search',{query:'  '})).error,'invalid');
});
test('while he records no note comes out, even when the recording begins in the middle',async t=>{
 const s=setup(t),id=await s.id('Rowing'),all=async()=>{const out=[];for(const [w,p] of [['map'],['open',{id}],['search',{query:'rowing'}],['log'],...PURPOSES.map(purpose=>['view',{purpose,date:yesterday}])]){s.click();out.push(await s.do(w,p));}return out;};
 s.rec=true;for(const r of await all())assert.deepEqual(r,{ok:false,error:'recording'});
 s.rec=false;s.during=()=>{s.rec=true;};for(const [w,p] of [['map'],['open',{id}],['search',{query:'rowing'}],['view',{purpose:'tasks'}]]){s.rec=false;s.click();assert.deepEqual(await s.do(w,p),{ok:false,error:'recording'},w);}
});
test('a vault taken back while it is being read gives nothing',async t=>{
 const s=setup(t);s.during=()=>{s.allowed=false;};assert.deepEqual(await s.do('map'),{ok:false,error:'vault'});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'notes-access-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const access=createVaultAccess({file:path.join(dir,'a.json'),currentFile:path.join(dir,'c.json'),forgottenFile:path.join(dir,'f.json'),verified:async()=>true,ask:async()=>false}),n=createNotes({resolve:p=>access.resolve(p),read:readVault,clicked:()=>true,typed:()=>true});
 await access.grant(s.root);assert.equal((await n.map({vaultPath:s.root})).ok,true);const [v]=await access.vaults();assert.ok((await access.forget(v.id,v.revision)).ok);
 for(const w of ['map','search','view','open'])assert.equal((await n[w]({vaultPath:s.root,purpose:'tasks',query:'x',id:'x'})).error,'vault',w);
});
test('the log says when, what for and how many, and never what',async t=>{
 const s=setup(t),gate=createGate({readPersonal:readVault}),n=createNotes({resolve:async()=>s.root,read:readVault,clicked:()=>true,typed:()=>true,others:()=>gate.log()});
 const {rows}=await n.map({vaultPath:s.root});await n.open({vaultPath:s.root,id:rows[0].id});await n.search({vaultPath:s.root,query:'turquoise'});await n.view({vaultPath:s.root,purpose:'training'});await n.view({vaultPath:s.root,purpose:'SECRETWORD'});
 await gate.context({reader:'chat',query:'my rowing',vaultPath:s.root});await gate.context({reader:'SECRETWORD',query:'x'});
 const log=(await n.log()).rows;assert.deepEqual(log.map(r=>r.purpose).sort(),['ai:chat','ai:unknown','map','open','search','training','unknown']);
 assert.ok(log.every(r=>Object.keys(r).sort().join()==='at,count,purpose,refused'));assert.equal(log.find(r=>r.purpose==='training').count,2);
 assert.doesNotMatch(JSON.stringify(log),/Rowing|Memory|SECRETWORD|turquoise/);
 for(let i=0;i<250;i++)await n.view({purpose:'x'});assert.equal((await n.log()).rows.length,200);
});
test('briefing, training, tasks, agents, review and counts are what the text gave before',async t=>{
 const s=setup(t),notes=await s.raw(),now=new Date(),text=re=>notes.find(n=>re.test(n.path)).text,brief=text(/briefing/),coach=text(/training/),tasks=text(/tasks/),agents=text(/agents/),v=async(purpose,p)=>s.do('view',{purpose,...p});
 const b=await v('briefing');assert.deepEqual(b.note,Rituals.parseBriefingNote(brief));for(const k of Object.keys(Panels.TOPICS))assert.deepEqual(b.topics[k],Panels.topicLines(brief,k));
 const say=o=>Rituals.composeBriefing({now,lang:'pt',changelog:[],hasVault:true,concise:true,...o});assert.deepEqual(say({note:b.note}),say({briefingText:brief}));
 const {plan}=await v('training'),call=o=>Training.verdict({summary:{bodyBattery:40},now,lang:'en',...o});assert.deepEqual(call({plan}),call({coachText:coach,briefingText:brief}));assert.equal(plan.pain,true);assert.equal(plan.coachLines.length,1);
 const q=await v('tasks'),full=Operations.taskSnapshot(tasks);assert.deepEqual(q.snapshot,{tasks:full.tasks,counts:full.counts});assert.deepEqual(q.bridge,Bridge.bridgeTasks(tasks));assert.deepEqual(Bridge.planResultNotice(q.bridge,[]),Bridge.planResultNotice(tasks,[]));
 const a=await v('agents'),room=o=>Office.composeOffice({lang:'en',...o}),tower=o=>Watchtower.composeWatchtower({now,lang:'en',hasVault:true,decisions:{},...o});assert.deepEqual(room({reports:a.office}),room({reportsText:agents}));
 assert.deepEqual(tower({vault:{note:b.note,hasBriefing:b.found,reports:a.reports,hasAgents:a.filled}}),tower({briefingText:brief,agentsText:agents}));
 const r=await v('reflection',{date:yesterday}),o={date:yesterday,now,vaultReadable:true,memories:null};assert.deepEqual(Reflection.build({...o,vault:r.vault}),Reflection.build({...o,notes}));assert.equal(r.vault.journal,1);assert.equal(r.vault.briefing.events,1);
 const c=await v('counts'),brain=x=>SecondBrain.composeSecondBrain({vaultState:'connected',lang:'en',...x});assert.deepEqual(brain({counts:c.counts,templates:c.templates}),brain({notes}));
 s.key();const f=await s.do('search',{query:'turquoise paddle',recall:true}),quoted=f.rows.map(n=>({path:n.folder+'/'+n.title+'.md',text:n.excerpt,score:n.score}));
 assert.equal(I.rememberAnswer(quoted,'turquoise paddle','en'),I.rememberAnswer(notes.map(n=>({...n,text:require('../renderer/brain').redactSecrets(n.text)})),'turquoise paddle','en'));
});
test('an empty vault says so, and requests made together share one reading',async t=>{
 const s=setup(t);await Promise.all([s.do('map'),...PURPOSES.map(purpose=>s.do('view',{purpose,date:yesterday}))]);assert.equal(s.reads,1);
 fs.appendFileSync(path.join(s.root,'Memory/tasks.md'),'- [queued] Scout: one more thing ('+today+')\n');assert.equal((await s.do('view',{purpose:'tasks'})).snapshot.counts.queued,2,'the next one is fresh');
 fs.rmSync(path.join(s.root,'Memory'),{recursive:true});const e=await s.do('view',{purpose:'briefing'});assert.deepEqual([e.found,e.note.found],[false,false]);assert.equal((await s.do('view',{purpose:'reflection',date:yesterday})).vault.journal,null);
 fs.rmSync(s.root,{recursive:true});assert.equal((await s.do('map')).error,'unavailable');
});
