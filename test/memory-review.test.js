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
  add:(text,kind='personal')=>{const r=store.dispatch('add',{text,kind});assert.ok(r.ok,r.error);return r.id;},
  // A proposal, as the chat makes one from his own sentence.
  say:text=>{store.dispatch('preferences',{learn:true,context:true});const r=store.dispatch('suggest',{text});assert.ok(r.id,JSON.stringify(r));return r.id;},
  row:id=>store.ledger.list().find(r=>r.id===id),all:()=>JSON.stringify(store.dispatch('list').rows)};
 t.after(()=>{try{store.close();}catch{}fs.rmSync(dir,{recursive:true,force:true});});
 return s;
}
// The channels as main.js builds them: a person who clicks, and a Mac that asks.
function app(s,over={}){
 const asked=[],presence=createPresence(),x={asked,yes:true,on:true,rec:false,decisions:[],touch:()=>presence.touch()};
 x.e=createExecutive({store:()=>s.store,presence,decisions:async()=>x.decisions,writing:()=>x.on,recording:()=>x.rec,confirm:async plan=>{asked.push(plan);await x.during?.();return x.yes;},...over});
 x.do=(a,p)=>{presence.touch();return x.e.memory(a,p);};x.see=p=>x.e.review(p);return x;
}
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
 const health=await x.do('settle',{id:n,revision:v.revision,choice:'approve',text:'Gosto de remédio para ansiedade'});assert.ok(health.ok);assert.equal(x.asked.length,1,'it became sensitive, so the Mac asks');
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
 assert.match(describeMemory(x.asked.at(-1),true).detail,/violeta[\s\S]*samambaia/);assert.equal(s.row(money).status,'pending');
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
 assert.match(describeMemory(x.asked[0],false).detail,/dormir cedo[\s\S]*health/);assert.equal(describeMemory(x.asked[0],false).defaultId,0);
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
 assert.match(describeMemory(x.asked.at(-1),true).detail,/mangas[\s\S]*cifradas[^\n]*: 1[\s\S]*sem cifra[^\n]*: 1/);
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
