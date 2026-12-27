'use strict';
// v0.51.1: versions, bin, weekly review and who may approve what. Invented memories only,
// always in a folder of their own.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
let sqlite;try{sqlite=require('node:sqlite');}catch{console.log('memory-review.test.js SKIPPED: needs Node 22+');process.exit(0);}
const M=require('../mnemonic-store'),{createExecutive}=require('../executive'),W=require('../executive/weekly'),{describeMemory}=require('../cortex/confirm'),{createPresence}=require('../cortex/identity');
const DAY=86400000,safe={isEncryptionAvailable:()=>true,encryptString:t=>Buffer.from('x'+Buffer.from(t).toString('base64')),decryptString:b=>Buffer.from(b.toString().slice(1),'base64').toString()};
function setup(t,{secure=null,dir=fs.mkdtempSync(path.join(os.tmpdir(),'memory-review-'))}={}){
 let at=Date.UTC(2027,0,6,12);const now=()=>new Date(at++);let store=M.createStore(dir,now,secure);
 const s={dir,file:path.join(dir,'mnemosyne','memory-v1.sqlite'),copies:path.join(dir,'mnemosyne','backups'),get store(){return store;},get L(){return store.ledger;},move:ms=>{at+=ms;},now:()=>at,
  open(){store=M.createStore(dir,now,secure);return s;},close:()=>store.close(),
  add:(text,kind='personal')=>{const r=store.ledger.insert({text,kind},'approved','manual');assert.ok(r.ok,r.error);return r.id;},
  // A proposal, as the chat makes one from his own sentence.
  say:text=>{store.dispatch('preferences',{learn:true,context:true});const r=store.dispatch('suggest',{text});assert.ok(r.id,JSON.stringify(r));return r.id;},
  row:id=>store.ledger.list().find(r=>r.id===id),all:()=>JSON.stringify(store.dispatch('list').rows)};
 t.after(()=>{try{store.close();}catch{}fs.rmSync(dir,{recursive:true,force:true});});
 return s;
}
// The channels as main.js builds them: a person who clicks, and a Mac that asks.
function app(s,over={}){
 const asked=[],presence=createPresence(),x={asked,yes:true,on:true,rec:false,decisions:[],vaults:{personal:'ok',technical:'none'},touch:()=>presence.touch()};
 x.e=createExecutive({store:()=>s.store,presence,decisions:async()=>({rows:x.decisions,...x.vaults}),writing:()=>x.on,recording:()=>x.rec,confirm:async plan=>{asked.push(plan);await x.during?.();return x.yes;},...over});
 x.do=(a,p)=>{presence.touch();return x.e.memory(a,p);};x.see=p=>x.e.review(p);return x;
}
const words=(plan,pt)=>describeMemory(plan,pt).map(p=>p.detail).join('\n');
const A='Prefiro treinar na academia de manhã',B='Prefiro treinar na academia de noite';

test('an edit keeps the version before it, and going back gives the exact text',t=>{
 const s=setup(t),id=s.add('Gosto de café forte'),first=s.row(id);
 assert.deepEqual(s.L.history(id).rows.map(v=>[v.version,v.current]),[[1,true]]);
 assert.ok(s.L.edit({id,revision:first.revision,text:'Gosto de chá verde',type:'reflective'}).ok);
 assert.deepEqual(s.L.history(id).rows.map(v=>[v.version,v.text,v.type,v.current,v.by]),[[2,'Gosto de chá verde','reflective',true,'leonardo'],[1,'Gosto de café forte','personal',false,'leonardo']]);
 assert.deepEqual(s.L.restore({id,version:1,revision:first.revision}),{ok:false,error:'stale',why:'changed'});
 const back=s.L.restore({id,version:1,revision:s.L.history(id).revision});
 assert.deepEqual([back.row.text,back.row.type,back.row.versions],['Gosto de café forte','personal',3]);
 assert.notEqual(back.row.revision,first.revision,'the same words at another time are another revision');
 assert.equal(s.L.restore({id,version:9,revision:back.row.revision}).error,'not-found');
 s.close();s.open();assert.equal(s.L.history(id).rows.length,3);
});
test('the bin holds a memory for 30 days, gives it back whole, and no AI receives it',t=>{
 const s=setup(t),id=s.add('Gosto de montanhas geladas');
 s.L.edit({id,revision:s.row(id).revision,text:'Gosto de montanhas verdes'});
 assert.equal(s.L.remove({id,revision:'old'}).error,'stale');assert.ok(s.L.remove({id,revision:s.row(id).revision}).ok);
 for(const query of ['montanhas verdes','montanhas geladas'])assert.equal(s.store.dispatch('retrieve',{query}).notes.length,0);
 assert.equal(s.store.dispatch('list').rows.length,0);
 const [b]=s.L.bin();assert.equal(Math.round((new Date(b.goneAt)-new Date(b.deletedAt))/DAY),30);
 assert.equal(s.L.history(id).binned,true);assert.equal(s.L.unbin({id,revision:'old'}).error,'stale');
 const r=s.L.unbin({id,revision:b.revision});assert.deepEqual([r.row.text,r.row.status,r.row.versions],['Gosto de montanhas verdes','approved',2]);
 assert.equal(s.store.dispatch('retrieve',{query:'montanhas geladas'}).notes.filter(n=>n.text.includes('geladas')).length,0,'an earlier version never leaves');
 s.L.remove({id,revision:r.row.revision});const twin=s.add('Gosto de montanhas verdes');
 assert.deepEqual(s.L.unbin({id,revision:s.L.bin()[0].revision}),{ok:false,error:'invalid',why:'duplicate'});
 s.move(29*DAY);s.store.dispatch('list');assert.equal(s.L.bin().length,1);
 s.move(2*DAY);s.store.dispatch('list');assert.equal(s.L.bin().length,0,'gone with the app left open');
 assert.equal(s.L.history(id).error,'not-found');assert.ok(s.row(twin));
});
test('a database of v0.50.1 opens with nothing lost, and v0.50.1 still works after going back',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'memory-old-'));fs.mkdirSync(path.join(dir,'mnemosyne'));
 const file=path.join(dir,'mnemosyne','memory-v1.sqlite');let old=new sqlite.DatabaseSync(file);
 // The statements of v0.50.1, word for word.
 old.exec(`CREATE TABLE IF NOT EXISTS memories(id TEXT PRIMARY KEY, kind TEXT NOT NULL, text TEXT NOT NULL,
 hash TEXT UNIQUE NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','approved')), source TEXT NOT NULL,
 created TEXT NOT NULL, updated TEXT NOT NULL)`);
 const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
 ids.forEach((id,i)=>old.prepare('INSERT INTO memories VALUES(?,?,?,?,?,?,?,?)').run(id,'personal','Lembrança inventada '+i,'h'+i,i?'approved':'pending','manual','2026-12-0'+(i+1)+'T00:00:00.000Z','2026-12-0'+(i+1)+'T00:00:00.000Z'));
 const schema=()=>old.prepare("SELECT sql FROM sqlite_master WHERE name='memories'").get().sql,rows=()=>JSON.stringify(old.prepare('SELECT * FROM memories ORDER BY id').all()),before=[schema(),rows()];old.close();
 const s=setup(t,{dir});assert.equal(s.L.list().length,3);assert.equal(fs.readdirSync(s.copies).length,1,'a copy before the new tables');
 s.close();old=new sqlite.DatabaseSync(file);assert.deepEqual([schema(),rows()],before);
 // Back in the old JARVIS: one corrected, one deleted for good.
 old.prepare("UPDATE memories SET text='Corrigida na versão antiga',hash='z' WHERE id=?").run(ids[1]);old.close();s.open();
 s.L.edit({id:ids[1],revision:s.row(ids[1]).revision,text:'Corrigida na versão nova'});s.L.edit({id:ids[2],revision:s.row(ids[2]).revision,text:'Outra correção inventada'});s.close();
 old=new sqlite.DatabaseSync(file);old.exec('PRAGMA secure_delete=ON');old.prepare("UPDATE memories SET text='De novo na antiga',hash='y' WHERE id=?").run(ids[1]);old.prepare('DELETE FROM memories WHERE id=?').run(ids[2]);old.close();s.open();
 assert.deepEqual(s.L.history(ids[1]).rows.map(v=>v.text),['De novo na antiga','Corrigida na versão nova','Corrigida na versão antiga']);
 assert.equal(s.L.history(ids[2]).error,'not-found');assert.ok(!fs.readFileSync(file).includes('Outra correção'),'what it deleted for good leaves no version');
});
test('the review shows at most 12, each in one place, with texts, sources and reasons',async t=>{
 const s=setup(t),x=app(s),old=s.add(A);const b=s.say(B),h=s.say('Prefiro dormir cedo por causa da saúde'),m=s.say('Pretendo guardar dinheiro todo mês');
 for(let i=0;i<14;i++)s.say('Gosto de '+['violeta','samambaia','girassol','orquídea','lavanda','hortelã','jasmim','tulipa','cacto','bromélia','camélia','begônia','azaleia','petúnia'][i]);
 let r=await x.see({lang:'pt'});assert.equal(r.contract,'executive.review');
 assert.deepEqual([r.decide.rows.length+r.memory.rows.length,r.memory.waiting,r.memory.limit],[12,5,12]);
 assert.deepEqual(r.decide.rows.map(d=>[d.id,d.kind]),[[b,'contradiction'],[h,'health'],[m,'money']]);
 const c=r.decide.rows[0];assert.deepEqual([c.before.id,c.before.text,c.before.source.kind,c.after.text,c.after.source.kind],[old,A,'leonardo',B,'conversation']);
 assert.deepEqual(c.actions,['replace','both','keep','later']);assert.equal(c.before.revision,s.row(old).revision);
 assert.ok(r.decide.rows.every(d=>!r.memory.bulk.includes(d.id)));assert.equal(r.objectives.state,'not-built');
 x.rec=true;assert.deepEqual(await x.see(),{ok:false,error:'recording'});assert.deepEqual(await x.do('bin'),{ok:false,error:'recording'});
});
test('an approval is good only for what was shown',async t=>{
 const s=setup(t),x=app(s),old=s.add(A),id=s.say(B),shown=(await x.see()).decide.rows[0];
 s.L.edit({id:old,revision:s.row(old).revision,text:A+' cedo'});
 const r=await x.do('settle',{id,revision:shown.revision,choice:'replace'});assert.deepEqual([r.error,r.why],['stale','changed'],'the text it was set against changed');
 assert.equal(s.row(id).status,'pending');
 assert.ok((await x.do('settle',{id,revision:r.row.revision,choice:'replace'})).ok);
 assert.deepEqual(s.L.history(old).rows.map(v=>v.text),[B,A+' cedo',A]);assert.equal(s.row(id),undefined);
 const back=s.L.restore({id:old,version:1,revision:s.row(old).revision});assert.equal(back.row.text,A);
 assert.equal((await x.do('settle',{id,revision:r.row.revision,choice:'both'})).error,'not-found','an answer cannot be repeated');
});
test('correcting a proposal into a contradiction shows it before anything is written',async t=>{
 const s=setup(t),x=app(s);s.add(A);const id=s.say('Gosto de violeta'),row=(await x.see()).memory.rows[0];
 const r=await x.do('settle',{id,revision:row.revision,choice:'approve',text:B});assert.deepEqual([r.error,r.why,r.row.text,r.row.before.text],['stale','contradiction',B,A]);
 assert.equal(s.row(id).status,'pending');
 assert.equal((await x.do('settle',{id,revision:r.row.revision,choice:'both',text:B})).row.text,B);
 const n=s.say('Gosto de samambaia'),v=(await x.see()).memory.rows[0];
 const health=await x.do('settle',{id:n,revision:v.revision,choice:'approve',text:'Gosto de remédio para ansiedade'});assert.ok(health.ok);assert.equal(x.asked.length,2,'the contradiction asked, and this one became sensitive, so the Mac asks');
});
test('a decision that holds counts as a contradiction, and a memory cannot replace it',async t=>{
 const s=setup(t),x=app(s);x.decisions=[{id:'20261201-leonardo-aaaaaaaa',decision:A,state:'current',decided:'2026-12-01',sensitive:false},{id:'x',decision:B,state:'withdrawn'}];
 const id=s.say(B),row=(await x.see()).decide.rows[0];assert.deepEqual([row.before.kind,row.before.source.date,row.actions],['decision','2026-12-01',['both','keep','later']]);
 assert.equal((await x.do('settle',{id,revision:row.revision,choice:'replace'})).error,'invalid');
 assert.ok((await x.do('settle',{id,revision:row.revision,choice:'keep'})).ok);assert.equal(s.L.bin()[0].text,B);
 assert.equal(s.store.dispatch('suggest',{text:B}).skipped,true,'what he turned down is not proposed again');
 // The vault did not answer: the list still shows, but nothing goes together.
 s.say('Gosto de violeta');const y=app(s,{decisions:async()=>{throw Error('unavailable');}}),r=await y.see();
 assert.deepEqual([r.checked.decisions,r.memory.rows.length,r.memory.bulk],[false,1,[]]);
 assert.equal((await y.do('settle-bulk',{items:r.memory.rows})).error,'unavailable');
});
test('approve all is one write: any item that fails stops every one',async t=>{
 const s=setup(t),x=app(s),ids=['violeta','samambaia','girassol'].map(w=>s.say('Gosto de '+w)),money=s.say('Pretendo guardar dinheiro todo mês');
 const see=async()=>(await x.see()),items=(await see()).memory.rows.map(({id,revision})=>({id,revision})),before=s.all();
 const refuse=async(list,error,why)=>{const r=await x.do('settle-bulk',{items:list});assert.deepEqual([r.ok,r.error,r.why],[false,error,why]);assert.equal(s.all(),before);return r;};
 const m=(await see()).decide.rows[0];
 assert.deepEqual((await refuse([...items,{id:money,revision:m.revision}],'refused','sensitive')).refused,[{id:money,error:'refused',why:'sensitive'}]);
 await refuse([items[0],{...items[1],revision:'other'}],'stale','changed');await refuse([items[0],{id:'nobody',revision:'x'}],'stale',undefined);
 for(const bad of [[],[items[0],items[0]],null,Array(13).fill(items[0]),[null]])assert.equal((await x.do('settle-bulk',{items:bad})).ok,false);
 assert.equal(x.asked.length,0,'the Mac asks only about a list that may pass');
 x.yes=false;await refuse(items,'declined',undefined);x.yes=true;
 // One of them changes while he reads the question.
 x.during=()=>{x.during=null;s.L.settle({id:ids[2],revision:items[2].revision,choice:'reject'});};
 const r=await x.do('settle-bulk',{items});assert.deepEqual([r.error,r.refused],['stale',[{id:ids[2],error:'stale',why:'in-bin'}]]);
 assert.ok(ids.slice(0,2).every(id=>s.row(id).status==='pending'),'the other two were not approved');
 // A new memory that contradicts one of them, also during the question.
 const c=s.say(B),list=(await see()).memory.rows.map(({id,revision})=>({id,revision}));
 x.during=()=>{x.during=null;s.add(A);};
 assert.deepEqual((await x.do('settle-bulk',{items:list})).refused,[{id:c,error:'refused',why:'contradiction'}]);
 const good=(await see()).memory.rows;assert.deepEqual((await x.do('settle-bulk',{items:good})).done,ids.slice(0,2));
 assert.match(words(x.asked.at(-1),true),/violeta[\s\S]*samambaia/);assert.equal(s.row(money).status,'pending');
});
test('a failure in the middle of the list writes nothing',async t=>{
 const s=setup(t),x=app(s);['violeta','samambaia','girassol'].forEach(w=>s.say('Gosto de '+w));const items=(await x.see()).memory.rows,before=s.all();
 const other=new sqlite.DatabaseSync(s.file);other.exec("CREATE TRIGGER broken BEFORE UPDATE ON memories WHEN NEW.text LIKE '%girassol' BEGIN SELECT RAISE(ABORT,'power cut'); END");
 assert.equal((await x.do('settle-bulk',{items})).error,'unavailable');assert.equal(s.all(),before);
 other.exec('DROP TRIGGER broken');other.close();assert.equal((await x.do('settle-bulk',{items})).done.length,3,'and the database is still usable');
});
test('two proposals that contradict each other never go together',async t=>{
 const s=setup(t),x=app(s),a=s.say(A),b=s.say(B),r=await x.see();
 assert.deepEqual([r.memory.bulk,r.decide.rows.map(d=>[d.id,d.before.kind])],[[a],[[b,'proposal']]]);
 assert.ok((await x.do('settle',{id:b,revision:r.decide.rows[0].revision,choice:'replace'})).ok);
 assert.deepEqual([s.row(b).status,s.L.bin().map(z=>z.id)],['approved',[a]]);
});
test('the window alone changes nothing: a person, one click for one change, and the question of the Mac',async t=>{
 const s=setup(t),x=app(s),id=s.add('Gosto de violeta'),h=s.say('Prefiro dormir cedo por causa da saúde'),row=(await x.see()).decide.rows[0],before=s.all();
 const p={id,revision:s.row(id).revision,confirmed:true,over:true,approve:true,by:'leonardo'};
 for(const a of ['settle','settle-bulk','edit','remove','restore','unbin','erase','schedule'])assert.equal((await x.e.memory(a,p)).error,'person',a);
 x.touch();const both=await Promise.all([x.e.memory('remove',p),x.e.memory('settle',{id:h,revision:row.revision,choice:'reject'})]);
 assert.deepEqual(both.map(r=>r.error||'ok'),['ok','person']);assert.ok((await x.do('unbin',{id,revision:s.L.bin()[0].revision})).ok);
 x.yes=false;assert.equal((await x.do('settle',{id:h,revision:row.revision,choice:'approve',confirmed:true})).error,'declined');assert.equal(s.row(h).status,'pending');
 assert.match(words(x.asked[0],false),/dormir cedo[\s\S]*health/);assert.equal(describeMemory(x.asked[0],false)[0].defaultId,0);
 x.yes=true;x.during=()=>{x.on=false;};assert.equal((await x.do('settle',{id:h,revision:row.revision,choice:'approve'})).error,'off','switched off during the question');
 assert.equal((await x.do('edit',{id,revision:s.row(id).revision,text:'Outra coisa inventada'})).error,'off');assert.equal(s.all(),before);
 x.during=null;assert.ok((await x.do('remove',{id,revision:s.row(id).revision})).ok,'removing stays possible');
 for(const a of ['nothing','__proto__','page','sweep'])assert.equal((await x.do(a,{})).error,'invalid');
 // The old door no longer approves, corrects or deletes.
 for(const a of ['edit','remove'])assert.equal(s.store.dispatch(a,{id:h,text:'Texto novo inventado',kind:'personal',approve:true}).ok,false);
});
test('erased for good: gone from the database, counted in the copies, and never back from one',async t=>{
 const s=setup(t,{secure:safe}),x=app(s),id=s.add('Segredinho inventado dos abacates');s.add('Gosto de violeta');
 s.L.edit({id,revision:s.row(id).revision,text:'Segredinho inventado das mangas'});
 fs.mkdirSync(s.copies);fs.writeFileSync(path.join(s.copies,'memory-2027-01-06.sqlite'),'old plain copy');fs.writeFileSync(path.join(s.copies,'memory-2026-12-01.sqlite'),'older than the memory');
 s.move(DAY);s.store.dispatch('list');const [copy]=s.store.dispatch('backup-status').files,out=path.join(s.dir,'out.sqlite'),sealed=fs.readFileSync(path.join(s.copies,copy));
 assert.equal((await x.do('erase',{id,revision:'old'})).error,'stale');x.yes=false;assert.equal((await x.do('erase',{id,revision:s.row(id).revision})).error,'declined');assert.ok(s.row(id));
 x.yes=true;assert.deepEqual(await x.do('erase',{id,revision:s.row(id).revision}),{ok:true,copies:{encrypted:1,legacy:1}});
 assert.match(words(x.asked.at(-1),true),/mangas[\s\S]*cifradas[^\n]*: 1[\s\S]*sem cifra[^\n]*: 1/);
 assert.ok(!/abacates|mangas/.test(fs.readFileSync(s.file,'latin1')));assert.ok(!/abacates|mangas/.test(JSON.stringify(s.store.exportData())));
 assert.ok(fs.readFileSync(path.join(s.copies,copy)).equals(sealed),'a copy is never rewritten');
 assert.ok(s.store.recoverCopy(copy,out).ok);assert.ok(!/abacates|mangas/.test(fs.readFileSync(out,'latin1')));
 const db=new sqlite.DatabaseSync(out,{readOnly:true});assert.equal(db.prepare('SELECT count(*) AS n FROM memories').get().n,1);db.close();
 assert.deepEqual(fs.readdirSync(s.dir).sort(),['mnemosyne','out.sqlite']);
 // The list beside the database has no text, and holds even if the database itself is put back.
 const beside=path.join(s.dir,'mnemosyne','erased.json');assert.equal(fs.statSync(beside).mode&0o777,0o600);assert.ok(!/abacates|mangas/.test(fs.readFileSync(beside,'utf8')));
 s.close();fs.writeFileSync(s.file,Buffer.from(JSON.parse(safe.decryptString(sealed)).data,'base64'));assert.match(fs.readFileSync(s.file,'latin1'),/mangas/);
 s.open();assert.equal(s.row(id),undefined);assert.equal(s.L.list().length,1);assert.ok(!/abacates|mangas/.test(fs.readFileSync(s.file,'latin1')));
});
test('next week: Sunday 18:00 in Dublin, through the change of the clocks',async t=>{
 const iso=(at,p={})=>{const r=W.around(Date.parse(at),{weekday:0,time:'18:00',zone:W.ZONE,...p});return [r.last,r.next].map(x=>new Date(x).toISOString().slice(0,16));};
 assert.equal(W.ZONE,'Europe/Dublin');
 assert.deepEqual(iso('2027-01-06T12:00Z'),['2027-01-03T18:00','2027-01-10T18:00']);
 assert.deepEqual(iso('2027-03-28T16:59Z'),['2027-03-21T18:00','2027-03-28T17:00'],'summer time began that morning');
 assert.deepEqual(iso('2027-03-28T17:00Z'),['2027-03-28T17:00','2027-04-04T17:00']);
 assert.deepEqual(iso('2027-10-31T17:30Z'),['2027-10-24T17:00','2027-10-31T18:00']);
 assert.deepEqual(W.week(Date.parse('2027-07-04T22:59Z'),W.ZONE),{from:'2027-06-28',to:'2027-07-04',zone:W.ZONE});assert.equal(W.week(Date.parse('2027-07-04T23:00Z'),W.ZONE).from,'2027-07-05');
 const s=setup(t),x=app(s),id=s.say('Gosto de violeta'),row=(await x.see()).memory.rows[0];
 assert.ok((await x.do('settle',{id,revision:row.revision,choice:'later'})).ok);let r=await x.see();assert.deepEqual([r.memory.rows.length,r.memory.postponed],[0,1]);
 assert.equal((await x.do('settle-bulk',{items:[row]})).error,'refused');
 s.move(5*DAY);r=await x.see();assert.deepEqual([r.memory.rows.length,r.memory.postponed],[1,0]);
});
test('the weekly notice comes once, without any text of his, and waits while he records',t=>{
 const s=setup(t),said=[];let open=false,job=s.store.weekly.job({waiting:()=>s.L.waiting(),notify:n=>{if(open)said.push(n.body);return open;}});
 s.say('Gosto de violeta');job.tick();assert.equal(job.next(),Date.UTC(2027,0,10,18));
 s.move(5*DAY);job.tick();assert.equal(said.length,0);assert.ok(job.next()>s.now()+500000,'held back, it does not spin the clock');
 open=true;s.move(600001);assert.ok(job.next()<=s.now());job.tick();job.tick();assert.deepEqual(said,['Weekly review: 1 memory waits for your answer.']);
 assert.equal(job.next(),Date.UTC(2027,0,17,18));
 s.close();s.open();job=s.store.weekly.job({waiting:()=>s.L.waiting(),notify:n=>said.push(n)});job.tick();assert.equal(said.length,1,'not again after opening');
 s.move(20*DAY);job.tick();job.tick();assert.equal(said.length,2,'one for all the weeks the Mac was off');
 for(const bad of [{weekday:7},{time:'25:00'},{notice:'yes'}])assert.equal(s.store.weekly.set(bad).ok,false);
 assert.equal(s.store.weekly.set({weekday:3,time:'09:30'}).schedule.zone,'Europe/Dublin');assert.ok(job.next()>s.now());
 s.store.weekly.set({notice:false});assert.equal(job.next(),null);
});
test('600 memories, 200 decisions and a full list stay quick',async t=>{
 const s=setup(t),x=app(s),w=['serra','lago','ponte','vela','trilho','barco','farol','campo','vila','torre'];
 for(let i=0;i<560;i++)s.add(`Gosto de ${w[i%10]} ${w[(i/10|0)%10]} numero ${i}`);for(let i=0;i<40;i++)s.say(`Prefiro ${w[i%10]} com ${w[i%7]} opcao ${i}`);
 x.decisions=Array.from({length:200},(_,i)=>({id:'d'+i,decision:`Usar ${w[i%10]} no projeto ${i} de papel`,state:'current'}));
 const at=performance.now();await x.see();const ms=performance.now()-at;console.log('review of 600 memories and 200 decisions: '+Math.round(ms)+' ms');assert.ok(ms<3000);
});

// ---- The independent review of PR 39, one test for each finding ----
const raw=s=>fs.readFileSync(s.file,'latin1'),sidecar=s=>path.join(s.dir,'mnemosyne','erased.json');
// The plain database inside an encrypted copy, as somebody would put it back by hand.
const inside=(s,name)=>Buffer.from(JSON.parse(safe.decryptString(fs.readFileSync(path.join(s.copies,name)))).data,'base64');
test('review 1: a revision that was used is never good again',async t=>{
 const s=setup(t),x=app(s),id=s.add('Gosto de violeta'),first=s.row(id).revision;
 assert.ok((await x.do('remove',{id,revision:first})).ok);assert.ok((await x.do('unbin',{id,revision:s.L.bin()[0].revision})).ok);
 for(const a of ['remove','edit','erase'])assert.deepEqual(await x.do(a,{id,revision:first,text:'Gosto de lavanda'}),{ok:false,error:'stale',why:'changed'},a);
 const p=s.say('Gosto de girassol'),row=(await x.see()).memory.rows[0];
 assert.ok((await x.do('settle',{id:p,revision:row.revision,choice:'later'})).ok);s.move(8*DAY);
 assert.equal((await x.do('settle',{id:p,revision:row.revision,choice:'approve'})).error,'stale','put off and back is not the same moment');
 assert.equal(s.row(p).status,'pending');
});
test('review 2: whatever becomes valid and is private or contradicts something is asked by the Mac',async t=>{
 const s=setup(t),x=app(s),money='Meu salário mensal é 2000 euros',id=s.add('Gosto de violeta'),rev=()=>s.row(id).revision;
 x.yes=false;
 assert.equal((await x.do('edit',{id,revision:rev(),text:money})).error,'declined');assert.equal(s.row(id).text,'Gosto de violeta');
 assert.equal((await x.do('add',{text:money,type:'personal'})).error,'declined');assert.equal(s.L.list().length,1);
 x.yes=true;assert.ok((await x.do('edit',{id,revision:rev(),text:money})).ok);assert.ok((await x.do('edit',{id,revision:rev(),text:'Gosto de lavanda'})).ok);
 let n=x.asked.length;assert.equal(n,3,'the ordinary text was not asked');
 x.yes=false;assert.equal((await x.do('restore',{id,version:2,revision:rev()})).error,'declined');assert.equal(s.row(id).text,'Gosto de lavanda');
 x.yes=true;assert.ok((await x.do('restore',{id,version:2,revision:rev()})).ok);assert.match(words(x.asked.at(-1),true),/2000 euros[\s\S]*dinheiro/);
 n=x.asked.length;assert.ok((await x.do('edit',{id,revision:rev(),text:money,type:'strategic'})).ok);assert.equal(x.asked.length,n,'only the category');
 await x.do('remove',{id,revision:rev()});x.yes=false;assert.equal((await x.do('unbin',{id,revision:s.L.bin()[0].revision})).error,'declined');assert.equal(s.row(id),undefined);x.yes=true;
 // A contradiction, with a memory and with a decision, and it is named in the question.
 s.add(A);const other=s.add('Gosto de samambaia');x.yes=false;
 for(const r of [await x.do('add',{text:B,type:'personal'}),await x.do('edit',{id:other,revision:s.row(other).revision,text:B})])assert.equal(r.error,'declined');
 assert.ok(words(x.asked.at(-1),true).includes(A));
 x.decisions=[{id:'d1',space:'personal',decision:'Usar a barraca azul na trilha',state:'current'}];
 assert.equal((await x.do('add',{text:'Não usar a barraca azul na trilha',type:'operational'})).error,'declined');assert.match(words(x.asked.at(-1),true),/continua valendo: “Usar a barraca azul/);
 // What it touches changed while he read: the yes was for something else.
 x.yes=true;x.during=()=>{x.during=null;const m=s.L.list().find(r=>r.text===A);s.L.edit({id:m.id,revision:m.revision,text:A+' cedo'});};
 assert.deepEqual(await x.do('add',{text:B,type:'personal'}),{ok:false,error:'stale',why:'contradiction'});assert.ok(!s.L.list().some(r=>r.text===B));
 // A decision appears between the two readings, although nothing was asked at first.
 let calls=0;const y=app(s,{decisions:async()=>({personal:'ok',technical:'none',rows:calls++?[{id:'d2',decision:'Usar o fogareiro verde na trilha',state:'current'}]:[]})});
 assert.equal((await y.do('add',{text:'Não usar o fogareiro verde na trilha',type:'operational'})).error,'stale');
});
test('review 3: nothing that waited its turn is written once he records',async t=>{
 const s=setup(t),id=s.add('Gosto de violeta'),gone=s.add('Gosto de cacto'),p=s.say('Gosto de girassol');let free;const gate=new Promise(r=>free=r);let calls=0;
 const x=app(s,{decisions:async()=>{if(calls++===1)await gate;return {rows:[],personal:'ok',technical:'none'};}}),row=(await x.see()).memory.rows[0],before=s.all();
 const all=[],go=async(a,q)=>{all.push(x.do(a,q));await new Promise(r=>setImmediate(r));};
 for(const [a,q] of [['settle',{id:p,revision:row.revision,choice:'approve'}],['edit',{id,revision:s.row(id).revision,text:'Gosto de lavanda'}],['remove',{id:gone,revision:s.row(gone).revision}],['erase',{id:gone,revision:s.row(gone).revision}],['schedule',{notice:false}]])await go(a,q);
 await new Promise(r=>setImmediate(r));x.rec=true;free();
 assert.deepEqual((await Promise.all(all)).map(r=>r.error),Array(5).fill('recording'));assert.equal(s.all(),before);assert.equal(s.store.weekly.get().notice,true);
 x.rec=false;x.during=()=>{x.rec=true;};assert.equal((await x.do('erase',{id:gone,revision:s.row(gone).revision})).error,'recording');assert.ok(s.row(gone));
});
test('review 4: when the list of what was erased cannot be kept, nothing is erased and it says so',async t=>{
 const s=setup(t,{secure:safe}),x=app(s),id=s.add('Segredinho inventado dos abacates'),erase=()=>x.do('erase',{id,revision:s.row(id).revision});
 s.move(DAY);s.store.dispatch('list');const [copy]=s.store.dispatch('backup-status').files,old=inside(s,copy);
 fs.mkdirSync(sidecar(s));assert.deepEqual(await erase(),{ok:false,error:'unavailable',why:'not-durable'});assert.ok(s.row(id));assert.equal((await x.see()).erasure,'failed');
 assert.throws(()=>s.store.recoverCopy(copy,path.join(s.dir,'out.sqlite')));assert.ok(!fs.existsSync(path.join(s.dir,'out.sqlite')),'no copy is opened without the list');
 // The end of the 30 days obeys the same rule, and the memory still opens.
 const b=s.add('Gosto de cacto');s.L.remove({id:b,revision:s.row(b).revision});s.move(31*DAY);s.close();s.open();assert.equal(s.L.bin().length,1);
 fs.rmdirSync(sidecar(s));s.close();s.open();assert.equal(s.L.bin().length,0);
 assert.ok((await erase()).ok);assert.equal((await x.see()).erasure,'ok');assert.ok(JSON.parse(fs.readFileSync(sidecar(s))).rows.some(r=>r.id===id));
 s.close();fs.writeFileSync(s.file,old);s.open();assert.equal(s.row(id),undefined,'the old database does not bring it back');assert.ok(!raw(s).includes('abacates'));
 // A damaged list is set aside and written again from the database.
 fs.writeFileSync(sidecar(s),'{');s.close();s.open();assert.ok(JSON.parse(fs.readFileSync(sidecar(s))).rows.some(r=>r.id===id));assert.ok(fs.readdirSync(path.dirname(s.file)).some(f=>f.startsWith('erased.json.damaged-')));
});
test('review 5: erasing a memory also erases the proposal it came from, in every old copy',async t=>{
 const s=setup(t,{secure:safe}),x=app(s),main=s.add(A),p=s.say(B);s.move(DAY);s.store.dispatch('list');
 const [copy]=s.store.dispatch('backup-status').files,out=path.join(s.dir,'out.sqlite'),old=inside(s,copy),bytes=fs.readFileSync(path.join(s.copies,copy));
 assert.ok((await x.do('settle',{id:p,revision:(await x.see()).decide.rows[0].revision,choice:'replace'})).ok);
 assert.ok((await x.do('erase',{id:main,revision:s.row(main).revision})).ok);
 assert.ok(s.store.recoverCopy(copy,out).ok);assert.ok(!/de noite|de manh/.test(fs.readFileSync(out,'latin1')));assert.ok(fs.readFileSync(path.join(s.copies,copy)).equals(bytes));
 s.close();fs.writeFileSync(s.file,old);s.open();assert.equal(s.L.list().length,0);assert.ok(!/de noite|de manh/.test(raw(s)));
});
test('review 6: the question of the Mac shows every word, on as many pages as it takes',()=>{
 const long=(n,end)=>('Gosto de caminhar na serra inventada '+n+' ').padEnd(590,'x')+end,items=Array.from({length:12},(_,i)=>({text:long(i,'fim'+i),private:[]}));
 const pages=describeMemory({kind:'approve-many',items,replaces:[],keeps:[]},true),all=pages.map(p=>p.detail).join('\n');
 assert.ok(pages.length>1&&pages.every(p=>p.detail.length<=1500&&p.cancelId===0&&p.defaultId===0));assert.ok(items.every(i=>all.includes('“'+i.text+'”')));assert.match(pages[0].message,/1\/\d/);
 const one=end=>describeMemory({kind:'replace',items:[{text:long(1,end),private:[]}],replaces:[{text:long(2,end)}],keeps:[{text:long(3,end)}]},false).map(p=>p.detail).join();
 assert.notEqual(one('sim'),one('nao'));assert.equal(one('sim').split('sim”').length,4);
 assert.deepEqual(pages.map(p=>p.buttons[1]).slice(-2),['Continuar','Aprovar todas']);
});
test('review 7: the main process knows the vaults, and one it cannot read stops approvals',async t=>{
 const base=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'memory-reach-')));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const vault=path.join(base,'vault'),file=path.join(base,'access.json'),currentFile=path.join(base,'current.json');fs.mkdirSync(vault);
 const {createVaultAccess}=require('../cortex/identity'),{createReach}=require('../executive/scope');
 const make=(over={})=>{const a=createVaultAccess({file,currentFile,verified:async p=>p===vault,ask:async()=>false});
  return createReach({resolve:a.resolve,scope:a.scope,technical:()=>true,list:async({space,vault:v})=>({ok:true,connected:{personal:!!v,technical:!over.down},rows:space==='personal'?[{id:'d1',space,decision:A,state:'current'}]:[]}),...over});};
 await make()({vaultPath:vault});const quiet=await make()({});assert.deepEqual([quiet.personal,quiet.technical,quiet.rows.map(d=>d.id)],['ok','ok',['d1']],'the window left the path out');
 await assert.rejects(make()({vaultPath:'/does/not/exist'}),/vault/);assert.equal((await make({down:true})({})).technical,'unavailable');
 fs.renameSync(vault,vault+'-away');assert.equal((await make()({})).personal,'unavailable','the disk is not there');fs.renameSync(vault+'-away',vault);
 // Two vaults: either one away is noticed, whichever is selected.
 const second=path.join(base,'second');fs.mkdirSync(second);
 for(const [selected,away] of [[vault,second],[second,vault],[vault,vault],[second,second]]){
  fs.writeFileSync(file,JSON.stringify([vault,second]));fs.writeFileSync(currentFile,JSON.stringify({path:selected}));assert.equal((await make()({})).personal,'ok');
  fs.renameSync(away,away+'-away');assert.equal((await make()({})).personal,'unavailable',path.basename(selected)+' selected, '+path.basename(away)+' away');fs.renameSync(away+'-away',away);
 }
 fs.writeFileSync(file,'{');fs.writeFileSync(currentFile,'{');assert.equal((await make()({})).personal,'unavailable');
 fs.rmSync(file);fs.rmSync(currentFile);assert.equal((await make()({})).personal,'none');assert.equal((await make({personal:()=>true})({})).personal,'unavailable','his repository is set up and no folder is known');
 // And what that means for the channels.
 const s=setup(t),x=app(s),id=s.add('Gosto de violeta'),gone=s.add('Gosto de cacto'),p=s.say('Gosto de girassol');s.L.remove({id:gone,revision:s.row(gone).revision});
 for(const vaults of [{personal:'ok',technical:'unavailable'},{personal:'unavailable',technical:'none'}]){
  x.vaults=vaults;const r=await x.see();assert.deepEqual([r.checked.decisions,r.checked.personal,r.checked.technical,r.memory.bulk],[false,vaults.personal,vaults.technical,[]]);const row=r.memory.rows[0];
  for(const [a,q] of [['settle',{id:p,revision:row.revision,choice:'approve'}],['settle-bulk',{items:[row]}],['add',{text:'Gosto de lavanda',type:'personal'}],['edit',{id,revision:s.row(id).revision,text:'Gosto de lavanda'}],['unbin',{id:gone,revision:s.L.bin()[0].revision}]])assert.deepEqual(await x.do(a,q),{ok:false,error:'unavailable',why:'decisions-unread'},a);
 }
 assert.ok((await x.do('settle',{id:p,revision:(await x.see()).memory.rows[0].revision,choice:'reject'})).ok);assert.ok((await x.do('remove',{id,revision:s.row(id).revision})).ok);
});
test('review 8: a memory with no versions that v0.50.1 deletes stays deleted',t=>{
 const s=setup(t,{secure:safe}),id=s.add('Segredinho inventado dos abacates');s.move(DAY);s.store.dispatch('list');
 const [copy]=s.store.dispatch('backup-status').files,out=path.join(s.dir,'out.sqlite'),old=inside(s,copy);s.close();
 const db=new sqlite.DatabaseSync(s.file);assert.equal(db.prepare('SELECT count(*) AS n FROM memory_versions').get().n,0);db.exec('PRAGMA secure_delete=ON');db.prepare('DELETE FROM memories WHERE id=?').run(id);db.close();
 s.open();assert.ok(s.L.erasedIds().includes(id));assert.ok(s.store.recoverCopy(copy,out).ok);assert.ok(!fs.readFileSync(out,'latin1').includes('abacates'));
 s.close();fs.writeFileSync(s.file,old);s.open();assert.equal(s.row(id),undefined);
});

// ---- Forget Vault ----
test('a vault he takes back is not read, does not return by itself, and no file of his is touched',async t=>{
 const base=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'memory-forget-')));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const [one,two]=['one','two'].map(n=>{const p=path.join(base,n);fs.mkdirSync(p);fs.writeFileSync(path.join(p,'note.md'),'invented '+n);return p;}),f=n=>path.join(base,n+'.json');
 const {createVaultAccess}=require('../cortex/identity');let asked=0;
 const make=()=>createVaultAccess({file:f('access'),currentFile:f('current'),forgottenFile:f('forgotten'),verified:async()=>true,ask:async()=>{asked++;return true;}});
 let v=make();await v.resolve(two);await v.resolve(one);const id=async p=>(await v.vaults()).find(x=>x.path===p)?.id;
 assert.deepEqual((await v.vaults()).map(x=>[x.path,x.available,x.selected]),[[two,true,false],[one,true,true]]);
 // The folder is gone from the disk: approvals stop, and taking it back frees them.
 fs.renameSync(two,two+'-away');assert.equal((await v.scope()).missing,true);
 const s=setup(t),x=app(s,{vaults:v}),want=await id(two),rev=async p=>(await v.vaults()).find(z=>z.path===p).revision,p=s.say('Gosto de girassol'),before=s.all();let r2=await rev(two);
 assert.equal((await x.e.memory('vault-forget',{id:want,revision:r2,confirmed:true})).error,'person');assert.equal((await x.do('vault-forget',{id:two,path:two,revision:r2})).error,'not-found','a path from the window is not an id');
 x.yes=false;assert.equal((await x.do('vault-forget',{id:want,revision:r2})).error,'declined');assert.equal((await v.scope()).missing,true);
 x.yes=true;x.during=()=>{x.rec=true;};assert.equal((await x.do('vault-forget',{id:want,revision:r2})).error,'recording');x.rec=false;x.during=null;assert.equal((await v.vaults()).length,2);
 // The folder comes back while he reads the question: it is no longer what was shown.
 assert.equal((await x.do('vault-forget',{id:want,revision:'forged'})).why,'changed');
 x.during=()=>{x.during=null;fs.renameSync(two+'-away',two);};assert.deepEqual(await x.do('vault-forget',{id:want,revision:r2}),{ok:false,error:'stale',why:'changed'});fs.renameSync(two,two+'-away');assert.equal((await v.vaults()).length,2);
 x.rec=true;assert.equal((await x.do('vaults')).error,'recording');x.rec=false;
 x.on=false;assert.ok((await x.do('vault-forget',{id:want,revision:r2})).ok,'possible with memory writing off');x.on=true;
 const page=describeMemory(x.asked.at(-1),false)[0];assert.ok(page.detail.includes(two));assert.match(page.detail,/No files, memories or backups will be deleted/);assert.deepEqual(page.buttons,['Cancel','Forget vault']);assert.equal(s.all(),before,'nothing pending was approved');assert.equal(s.row(p).status,'pending');assert.deepEqual([page.defaultId,page.cancelId],[0,0]);
 assert.deepEqual(await v.scope(),{paths:[one],missing:false});fs.renameSync(two+'-away',two);
 // It verifies by itself as his clone, and still does not come back, also after opening again.
 for(let i=0;i<2;i++){assert.equal(await v.resolve(two),null);assert.deepEqual((await v.scope()).paths,[one]);v=make();}
 assert.equal(asked,0);assert.equal(fs.readFileSync(path.join(two,'note.md'),'utf8'),'invented two');
 // The selected one too, and a check that was already on its way.
 let free;const slow=createVaultAccess({file:f('access2'),currentFile:f('current2'),forgottenFile:f('forgotten2'),verified:()=>new Promise(r=>free=r),ask:async()=>false});await slow.grant(one);
 assert.deepEqual(await v.forget(await id(one),await rev(one)),{ok:true,path:one,selected:true});assert.equal(await v.resolve(one),null);assert.deepEqual(await make().vaults(),[]);assert.deepEqual(await make().scope(),{paths:[],missing:true},'no vault left is said, not taken for checked');
 const late=slow.resolve(two);while(!free)await new Promise(r=>setImmediate(r));await slow.grant(two);const w=(await slow.vaults()).find(z=>z.path===two);await slow.forget(w.id,w.revision);free(true);assert.equal(await late,null);assert.deepEqual((await slow.scope()).paths,[one]);
 // Only his own choice brings it back.
 assert.ok(await v.grant(two));assert.equal(await v.resolve(two),two);v=make();assert.deepEqual((await v.vaults()).map(z=>z.path),[two]);
});
test('a vault is not forgotten when that cannot be written, and a damaged list lets nothing in',async t=>{
 const base=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'memory-forget-')));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const [one,two]=['one','two'].map(n=>{const p=path.join(base,n);fs.mkdirSync(p);return p;}),f=n=>path.join(base,n+'.json'),{createVaultAccess}=require('../cortex/identity');
 const make=()=>createVaultAccess({file:f('access'),currentFile:f('current'),forgottenFile:f('forgotten'),verified:async()=>true,ask:async()=>true});
 let v=make();await v.resolve(one);await v.resolve(two);
 fs.mkdirSync(f('forgotten')+'.partial');fs.writeFileSync(path.join(f('forgotten')+'.partial','x'),'');
 const w=(await v.vaults())[0];assert.deepEqual(await v.forget(w.id,w.revision),{ok:false,error:'unavailable',why:'not-durable'});assert.equal((await v.scope()).paths.length,2);assert.equal(await v.resolve(one),one);
 fs.rmSync(f('forgotten')+'.partial',{recursive:true});fs.writeFileSync(f('forgotten'),'{');v=make();
 assert.equal((await v.scope()).missing,true);assert.equal(await v.resolve(one),null);
 assert.ok(await v.grant(one));assert.deepEqual(await v.scope(),{paths:[one],missing:false});
});
test('forgetting a vault leaves the encrypted copies alone, and they still open',async t=>{
 const s=setup(t,{secure:safe}),vault=path.join(s.dir,'vault');fs.mkdirSync(vault);s.add('Gosto de violeta');s.move(DAY);s.store.dispatch('list');
 const {createVaultAccess}=require('../cortex/identity'),v=createVaultAccess({file:path.join(s.dir,'a.json'),currentFile:path.join(s.dir,'c.json'),forgottenFile:path.join(s.dir,'f.json'),verified:async()=>true,ask:async()=>false});await v.resolve(fs.realpathSync(vault));
 const [copy]=s.store.dispatch('backup-status').files,bytes=fs.readFileSync(path.join(s.copies,copy)),x=app(s,{vaults:v}),{rows:[row]}=await x.do('vaults'),out=path.join(s.dir,'out.sqlite');
 assert.deepEqual([row.name,row.available],['vault',true]);assert.ok((await x.do('vault-forget',{id:row.id,revision:row.revision})).ok);
 assert.ok(fs.readFileSync(path.join(s.copies,copy)).equals(bytes));assert.ok(s.store.recoverCopy(copy,out).ok);
 const db=new sqlite.DatabaseSync(out,{readOnly:true});assert.equal(db.prepare('SELECT text FROM memories').get().text,'Gosto de violeta');db.close();assert.equal(s.L.list().length,1);
});
