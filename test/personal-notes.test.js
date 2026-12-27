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
 const s={root,rec:false,allowed:true,reads:0,at:1e6},click=createPresence({now:()=>s.at,typed:5000}),key=createPresence({now:()=>s.at,talk:120000});
 Object.assign(s,{click:()=>{click.touch();key.touch();},key:()=>key.touch()});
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
test('a search needs a key or a click, also by voice, and gives short pieces',async t=>{
 const s=setup(t);assert.equal((await s.do('search',{query:'violet kettle'})).error,'person');
 s.key();const r=await s.do('search',{query:'violet kettle'});assert.equal(r.rows[0].title,'Shed');assert.match(r.rows[0].snippet,/violet kettle/);
 assert.ok(r.rows.every(x=>x.snippet.length<=160&&!('excerpt' in x)&&!('text' in x)));assert.deepEqual(r.phrases,[r.rows[0].id]);
 assert.equal((await s.do('search',{query:'violet kettle'})).error,'person','one key, one search');
 assert.equal((await s.do('search',{query:'violet kettle',voice:true})).error,'person','saying it was the voice is not enough');
 s.key();const p=await s.do('search',{query:'turquoise paddle'});assert.ok(!JSON.stringify(p).includes('hunter2'));
 s.key();const told=await s.do('search',{query:'turquoise paddle',recall:true});assert.ok(told.rows.length<=4&&told.rows.every(x=>x.excerpt.length<=900&&x.folder!=='Templates'));
 s.key();s.at+=60000;const v=await s.do('search',{query:'turquoise paddle',recall:true,voice:true});assert.ok(v.ok&&v.rows.every(x=>!('excerpt' in x)));
 s.key();assert.equal((await s.do('search',{query:'  '})).error,'invalid');
});
test('while he records no note comes out, even when the recording begins in the middle',async t=>{
 const s=setup(t),id=await s.id('Rowing'),all=async()=>{const out=[];for(const [w,p] of [['map'],['open',{id}],['search',{query:'rowing'}],['log'],...PURPOSES.map(purpose=>['view',{purpose,date:yesterday}])]){s.click();out.push(await s.do(w,p));}return out;};
 s.rec=true;for(const r of await all())assert.deepEqual(r,{ok:false,error:'recording'});
 s.rec=false;s.during=()=>{s.rec=true;};for(const [w,p] of [['map'],['open',{id}],['search',{query:'rowing'}],['view',{purpose:'tasks'}]]){s.rec=false;s.click();assert.deepEqual(await s.do(w,p),{ok:false,error:'recording'},w);}
});
test('review 1: a recording that begins during the very last check gets nothing out either',async t=>{
 const s=setup(t),id=await s.id('Rowing');let asked=0,at=2;
 // The second question about the vault is the last thing waited for before the answer.
 const n=createNotes({resolve:async()=>{if(++asked===at)s.rec=true;return s.root;},read:readVault,recording:()=>s.rec,clicked:()=>true,typed:()=>true});
 for(const [w,p] of [['open',{id:null}],['search',{query:'rowing'}],['search',{query:'rowing',recall:true,voice:true}],['map'],...PURPOSES.map(purpose=>['view',{purpose,date:yesterday}])]){
  s.rec=false;asked=0;at=0;if(w==='open')p.id=(await n.map({vaultPath:s.root})).rows.find(r=>r.title==='Rowing').id;
  asked=0;assert.equal((await n[w]({vaultPath:s.root,...p})).ok,true,w+' without a recording');assert.equal(asked,2);
  asked=0;at=2;assert.deepEqual(await n[w]({vaultPath:s.root,...p}),{ok:false,error:'recording'},w);assert.equal(asked,2,w+' had reached the last check');
 }
 s.rec=false;assert.equal((await n.log()).rows.filter(r=>r.refused==='recording').length,4+PURPOSES.length);assert.ok(id);
});
test('review 2: an open microphone looks in no note; each search by voice needs its own key or click',async t=>{
 const s=setup(t),say=()=>s.do('search',{query:'turquoise paddle',recall:true,voice:true});
 for(let i=0;i<5;i++)assert.deepEqual(await say(),{ok:false,error:'person'},'saying it was the voice is not a key');assert.equal(s.reads,0);
 s.key();s.at+=119000;assert.equal((await say()).ok,true,'Talk, a long question, and its transcription');
 for(let i=0;i<5;i++)assert.equal((await say()).error,'person','one click, one search');
 s.key();s.at+=121000;assert.equal((await say()).error,'person','an old click is worth nothing');
 s.key();s.at+=16000;assert.equal((await s.do('search',{query:'turquoise paddle'})).error,'person','what is typed has no such wait');
 const main=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8');assert.ok(!/note(Typed|Clicked)\.microphone/.test(main));assert.match(main,/noteTyped = createPresence\(\{ talk: 120000 \}\)/);
});
// Just enough of a page to press the buttons of the atlas.
function page(){
 class El{constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.on={};this.text='';this.className='';this.style={setProperty(){}};this.classList={add(){}};this.isConnected=true;this.offsetHeight=100;}
  set textContent(v){this.text=v;}get textContent(){return this.text+this.children.map(c=>c.textContent).join(' ');}
  append(...c){this.children.push(...c);}replaceChildren(...c){this.children=c;}setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,f){this.on[k]=f;}click(){this.on.click();}
  closest(){return null;}getContext(){return null;}focus(o){moves.push(['focus',o]);}scrollIntoView(o){moves.push(['scroll',o]);}
  all(f){return this.children.flatMap(c=>[...(f(c)?[c]:[]),...c.all(f)]);}querySelector(){return this.all(c=>c.attrs['aria-pressed']==='true')[0]||null;}}
 const moves=[],doc={createElement:t=>new El(t)},root=new El('div');root.ownerDocument=doc;return {root,moves};
}
test('review 3: the note opens right under the map, with its node marked, and closes',async()=>{
 const {root,moves}=page(),waiting=[],groups={Context:[{id:'a',path:'x/Alpha.md',links:['b']},{id:'b',path:'x/Beta.md',links:[]}]};
 const atlas=Atlas.mount(root,groups,{lang:'en',safe:String,open:id=>new Promise(done=>waiting.push({id,done}))}),cls=c=>root.all(x=>x.className.split(' ').includes(c)),tick=()=>new Promise(setImmediate);
 const order=root.children.map(c=>c.className);assert.equal(order.indexOf('csInspector'),order.indexOf('csGraph')+1);
 const box=cls('csInspector')[0],nodes=()=>cls('csNode'),press=text=>box.all(x=>x.tag==='button'&&x.text===text)[0].click();
 nodes()[0].click();assert.deepEqual(nodes().map(n=>n.attrs['aria-pressed']),['true','false']);assert.match(box.textContent,/Alpha.*x\/Alpha\.md.*Opening the note/);assert.equal(box.attrs['aria-busy'],'true');
 press('Beta');assert.deepEqual(waiting.map(w=>w.id),['a','b']);waiting[1].done({ok:true,note:{text:'BETATEXT',clipped:false}});await tick();waiting[0].done({ok:true,note:{text:'ALPHATEXT'}});await tick();
 assert.match(box.textContent,/Beta.*x\/Beta\.md.*BETATEXT/);assert.doesNotMatch(box.textContent,/ALPHATEXT/,'a late answer does not replace the note he chose last');assert.equal(box.attrs['aria-busy'],'false');assert.deepEqual(nodes().map(n=>n.attrs['aria-pressed']),['false','true']);
 assert.ok(moves.every(([k,o])=>k==='scroll'?o.block==='nearest':o.preventScroll===true));
 press('Close');assert.doesNotMatch(box.textContent,/BETATEXT/);assert.ok(nodes().every(n=>n.attrs['aria-pressed']==='false'));
 atlas.open('a');press('Close');waiting[2].done({ok:true,note:{text:'ALPHATEXT'}});await tick();assert.doesNotMatch(box.textContent,/ALPHATEXT/,'closed while it opened: it stays closed');
 atlas.open('b');waiting[3].done({ok:false,error:'recording'});await tick();assert.match(box.textContent,/Hidden while recording/);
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
