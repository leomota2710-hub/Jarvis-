'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync:sh}=require('node:child_process');
const R=require('../cortex/records'),{createGate,about}=require('../cortex/gate'),{readVault}=require('../vault-read'),{syncVault,remoteProblem}=require('../sync'),{memoryIdentity,normalizeProfile}=require('../local-profile'),{redactSecrets}=require('../renderer/brain');
const tmp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'cortex-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d;};
const put=(root,rel,text)=>{fs.mkdirSync(path.dirname(path.join(root,rel)),{recursive:true});fs.writeFileSync(path.join(root,rel),text);};
const long=(word,n=60)=>Array.from({length:n},(_,i)=>word+' line '+i+' of an invented note.').join('\n');
const VAULT={
 'Memory/profile.md':'# Profile\nInvented person. PROFILEMARK '+long('profile'),
 'Memory/briefing.md':'# Briefing\nBRIEFMARK '+long('briefing'),
 'Memory/decisions.md':'# Decisions\nDECIDEMARK. Chose the blue bicycle.',
 'Memory/tasks.md':'# Agent tasks\n- [queued] Scout: TASKMARK compare tents',
 'Memory/training.md':'# Training\nTRAINMARK long run on Sunday',
 'Memory/projects.md':'# Projects\nPROJECTMARK tent shop',
 'Memory/channel.md':'# Channel\nCHANNELMARK videos about tents',
 'Memory/journal/2026-12-24.md':'# Journal\nJOURNALMARK talked about tents',
 'Memory/work/scout-2026-12-20.md':'## Scout tents\nSCOUTWORK tents compared',
 'Memory/work/editor-2026-12-20.md':'## Editor tents\nEDITORWORK tents cut',
 'Money/Money.md':'# Money\nMONEYMARK the savings budget, tents cost',
 'Health/Health.md':'# Health\nHEALTHMARK tents and sleep'
};
const vault=t=>{const d=tmp(t);for(const [k,v] of Object.entries(VAULT))put(d,k,v);return d;};
const text=r=>r.notes.map(n=>n.text).join('\n');
const MARKS=Object.values(VAULT).map(v=>/[A-Z]{4,}(?:MARK|WORK)/.exec(v)[0]);
const seen=r=>MARKS.filter(m=>text(r).includes(m));
const rec=(o={})=>{const f={id:'20261226-claude-0a1b2c3d',space:'technical',type:'decisions',author:'claude',origin:'test',date:'2026-12-26',state:'approved',...o},body=f.body||'# Engine\n\nThe engine is tested with invented data.';delete f.body;return '---\n'+Object.entries(f).map(([k,v])=>k+': '+v).join('\n')+'\n---\n\n'+body+'\n';};

test('a general question sends a short profile and no diary; his own question keeps the context',async t=>{
 const vaultPath=vault(t),g=createGate({readPersonal:readVault});
 const peru=await g.context({reader:'chat',query:'Qual é a capital do Peru?',vaultPath});
 assert.deepEqual(seen(peru),['PROFILEMARK']);assert.ok(peru.chars<=1100,'was '+peru.chars);
 const today=seen(await g.context({reader:'chat',query:'O que eu tenho para hoje?',vaultPath}));
 for(const m of ['PROFILEMARK','BRIEFMARK','TASKMARK','TRAINMARK','JOURNALMARK'])assert.ok(today.includes(m),m);
 assert.ok(seen(await g.context({reader:'chat',query:'e agora?',vaultPath})).includes('JOURNALMARK'),'a vague follow-up counts as his');
 assert.ok(seen(await g.context({reader:'chat',query:'What did I decide about the bicycle?',vaultPath})).includes('DECIDEMARK'));
 assert.ok(seen(await g.context({reader:'chat',query:'How is my savings budget?',vaultPath})).includes('MONEYMARK'));
 assert.deepEqual(['Explain black holes to a child','Quem escreveu Dom Casmurro?'].map(q=>about(q).his),[false,false]);
});
test('a question about something he wrote finds it, even when it does not sound personal',async()=>{
 const n=(path,text)=>({path,text}),notes=[n('Memory/profile.md','# Profile\nPessoa inventada.'),n('Memory/briefing.md','# Briefing\nRevisar o roteiro.'),
  n('Memory/training.md','# Training\nMeia maratona em setembro. Corrida longa no domingo, 14 km.'),n('Memory/projects.md','# Projects\nLoja de barracas: lançar o site. Viagem para a Patagônia em maio.'),
  n('Memory/decisions.md','# Decisions\nFornecedor: Tecidos Norte.'),n('Memory/journal/2026-12-24.md','Conversa sobre o prazo da lona.'),
  n('Money/Orcamento.md','# Orçamento\nLimite do mercado: 300 por mês.'),n('People/Marina.md','# Marina\nAniversário em 3 de março.')];
 const g=createGate({readPersonal:async()=>({ok:true,notes})}),paths=async query=>(await g.context({reader:'chat',query,vaultPath:'/x'})).notes.map(x=>x.path);
 for(const [q,want] of [['Quando é o aniversário da Marina?','People/Marina.md'],['Quanto falta para a meia maratona?','Memory/training.md'],['When is the half marathon?','Memory/training.md'],['Como está o site da loja?','Memory/projects.md'],['Qual o limite do mercado?','Money/Orcamento.md'],['Quem é o fornecedor da lona?','Memory/decisions.md'],['Qual foi a decisão sobre o tecido?','Memory/decisions.md'],['Qual o prazo da lona?','Memory/journal/2026-12-24.md']])
  assert.ok((await paths(q)).includes(want),q);
 for(const q of ['Qual é a capital do Peru?','Explique o que são juros compostos','Quem escreveu Dom Casmurro?','Como funciona um buraco negro?'])assert.deepEqual(await paths(q),['Memory/profile.md'],q);
});
test('nobody unknown is served, and an agent sees only its grants and its own work',async t=>{
 const vaultPath=vault(t),local=()=>[{path:'local',text:'LOCALCARD tents'}],g=createGate({readPersonal:readVault,local}),q='compare the tents, budget, sleep and savings';
 for(const bad of [{reader:'admin'},{reader:'constructor'},{reader:'agent'},{reader:'agent',agent:'Root'},{reader:'agent',agent:'__proto__'},{},null]){const r=await g.context(bad&&{...bad,query:q,vaultPath});assert.equal(r.ok,false);assert.equal(r.notes.length,0);}
 const agent=async name=>{const r=await g.context({reader:'agent',agent:name,query:q,vaultPath});assert.ok(!text(r).includes('LOCALCARD'));return seen(r).sort();};
 assert.deepEqual(await agent('Scout'),['CHANNELMARK','SCOUTWORK']);
 assert.deepEqual(await agent('Editor'),['CHANNELMARK','EDITORWORK']);
 assert.deepEqual(await agent('Builder'),[]);assert.deepEqual(await agent('Inbox'),[]);
 for(const a of require('../renderer/dispatch').AGENTS){const got=await agent(a.name);for(const m of ['MONEYMARK','HEALTHMARK','PROFILEMARK','JOURNALMARK','BRIEFMARK'])assert.ok(!got.includes(m),a.name+' '+m);}
});
test('while he records nothing leaves, even if the recording begins half way',async t=>{
 const vaultPath=vault(t);let on=true;const g=createGate({readPersonal:readVault,recording:()=>on});
 for(const reader of ['chat','voice','research','council'])assert.equal((await g.context({reader,query:'my day',vaultPath})).notes.length,0);
 on=false;const late=createGate({readPersonal:async p=>{const r=await readVault(p);on=true;return r;},recording:()=>on});
 assert.equal((await late.context({reader:'chat',query:'my day',vaultPath})).notes.length,0);
});
test('the voice knows three standing notes and what he recorded about himself',async t=>{
 const vaultPath=vault(t),asked=[],g=createGate({readPersonal:readVault,local:o=>{asked.push(o.aboutOnly);return [{path:'About',text:'ABOUTFACT'}];}});
 const r=await g.context({reader:'voice',query:'',vaultPath});
 assert.deepEqual(seen(r).sort(),['BRIEFMARK','DECIDEMARK','PROFILEMARK']);assert.ok(text(r).includes('ABOUTFACT'));assert.deepEqual(asked,[true]);assert.ok(r.chars<=9000);
});
test('a record without a right label is personal: counted, never served',()=>{
 for(const bad of [{space:'personal'},{space:'Technical'},{id:'x'},{type:'../x'},{author:'root'},{state:'maybe'},{date:'2026-02-30'},{origin:''},{replaces:'nope'}])assert.equal(R.parse({path:'a.md',text:rec(bad)}),null,JSON.stringify(bad));
 assert.equal(R.parse({path:'a.md',text:'no label at all'}),null);
 const c=R.current([{path:'decisions/a.md',text:rec()},{path:'loose.md',text:'something'},{path:'README.md',text:'guide'}]);
 assert.deepEqual([c.rows.length,c.unlabelled],[1,['loose.md']]);
});
test('a correction takes the old record out; a proposal, a withdrawal and a contradiction do not mislead',()=>{
 const a='20261226-claude-0000000a',b='20261226-chatgpt-0000000b',c='20261226-claude-0000000c',n=(id,o)=>({path:'decisions/'+id+'.md',text:rec({id,...o})}),ids=notes=>R.current(notes).rows.map(r=>r.id);
 assert.deepEqual(ids([n(a),n(b,{author:'chatgpt',replaces:a})]),[b]);
 assert.deepEqual(ids([n(a),n(b,{replaces:a,state:'proposed'})]),[a],'a proposal replaces nothing');
 assert.deepEqual(ids([n(a),n(b,{replaces:a,state:'withdrawn'})]),[],'withdrawn, and so is what it named');
 assert.deepEqual(R.current([n(a),n(b,{replaces:a}),n(c,{replaces:a})]).conflicts,[a]);
 assert.deepEqual(ids([n(a),n(a,{body:'# Other\n\nSomething else.'})]),[],'two files with one id: neither');
});
test('an ambiguous chain is held back whole until a person settles it',async()=>{
 const id=(who,x)=>'20261226-'+who+'-'+x.repeat(8),O=id('claude','0'),A=id('claude','a'),B=id('chatgpt','b'),C=id('claude','c'),D=id('chatgpt','d'),W=id('leonardo','e');
 const n=(i,o={})=>({path:'decisions/'+i+'.md',text:rec({id:i,body:'# Cortex architecture correction\n\nVERSION'+i.slice(-1)+' of the architecture.',...o})}),served=notes=>R.current(notes).rows.map(r=>r.id).sort();
 const fork=[n(O),n(A,{replaces:O}),n(B,{replaces:O})],gate=notes=>createGate({readPersonal:async()=>({ok:true,notes:[]}),readTechnical:async()=>({ok:true,notes})});
 const sent=async notes=>text(await gate(notes).context({reader:'chat',query:'Cortex architecture correction',vaultPath:''}));
 assert.deepEqual(served(fork),[]);assert.deepEqual(R.current(fork).conflicts,[O]);assert.equal(await sent(fork),'','neither side reaches the AI');
 assert.deepEqual(served([...fork,n(C,{replaces:A})]),[],'what follows one side is ambiguous too');
 assert.equal(await sent([...fork,n(C,{replaces:A}),n(D,{replaces:B})]),'');
 const settled=[...fork,n(W,{replaces:B,state:'withdrawn'})];assert.deepEqual(served(settled),[A]);assert.ok((await sent(settled)).includes('VERSIONa'));assert.deepEqual(R.current(settled).conflicts,[]);
 assert.deepEqual(served([n(A,{replaces:B}),n(B,{replaces:A})]),[],'a circle');assert.ok(R.current([n(A,{replaces:B}),n(B,{replaces:A})]).conflicts.length);
 assert.deepEqual(served([n(A,{replaces:B}),n(B,{replaces:A}),n(C,{replaces:A})]),[],'what hangs from a circle');
 assert.deepEqual(served([n(A,{replaces:A})]),[],'itself');
 assert.deepEqual(served([n(O),n(A,{replaces:O}),n(A,{replaces:O})]),[],'a doubled correction does not bring the old record back');
 assert.deepEqual(served([n(A,{replaces:O}),n(B,{replaces:O})]),[],'also when the original is missing');
 assert.deepEqual(served([...fork,n(C,{replaces:O,state:'proposed'}),n(D)]),[D],'an unrelated record is not affected');
 assert.equal((await gate(fork).status()).technical.held,2);
});
test('the technical records share one limit, names and signatures included',async()=>{
 const notes=Array.from({length:6},(_,i)=>{const id='20261226-claude-0000000'+i;return {path:'decisions/'+id+'.md',text:rec({id,origin:'o'.repeat(100),body:'# Cortex architecture\n\n'+'cortex architecture detail. '.repeat(250)})};});
 const g=createGate({readPersonal:async()=>({ok:true,notes:[]}),readTechnical:async()=>({ok:true,notes})});
 for(const [reader,agent,max] of [['agent','Builder',6000],['research',null,6000],['council',null,14000]]){const r=await g.context({reader,agent,query:'cortex architecture detail',vaultPath:''});assert.ok(r.notes.length);assert.ok(r.notes.reduce((s,x)=>s+x.text.length+x.path.length,0)<=max,reader);}
 const full=createGate({readPersonal:async()=>({ok:true,notes:[{path:'Memory/work/builder-2026-12-20.md',text:'cortex architecture '.repeat(150)},{path:'Memory/work/builder-2026-12-21.md',text:'cortex architecture '.repeat(100)}]}),readTechnical:async()=>({ok:true,notes})});
 const r=await full.context({reader:'agent',agent:'Builder',query:'cortex architecture detail',vaultPath:'/x'});assert.ok(r.chars<=6000,'was '+r.chars);
});
test('nothing is sent to a repository that strangers can see, or when that is not known',async()=>{
 const {hiddenFromStrangers:h}=require('../cortex/privacy'),u='https://github.com/someone/jarvis-cortex',f=status=>async()=>({status});
 assert.equal(await h(u,f(404)),true);for(const s of [200,301,403,429,500])assert.equal(await h(u,f(s)),false,s);
 assert.equal(await h(u,async()=>{throw Error('offline');}),false);assert.equal(await h('https://github.com/someone/jarvis-memory',f(404)),false);
});
test('the test of the plan: Claude leaves a message, JARVIS finds it with its author, and answers with a record of his own',async t=>{
 const vaultPath=vault(t),root=tmp(t);
 const sent=await R.write(root,{type:'handoffs',author:'claude',state:'approved',origin:'exchange test',title:'Exchange word',text:'The agreed word for the exchange test is turquoise.',ref:'v0.49.0'},{redact:redactSecrets});
 assert.equal(sent.ok,true);
 const g=createGate({readPersonal:readVault,readTechnical:()=>readVault(root)});
 const r=await g.context({reader:'chat',query:'Which word was agreed for the exchange test?',vaultPath}),hit=r.notes.find(n=>n.kind==='technical');
 assert.ok(hit.text.includes('turquoise')&&/^By claude · \d{4}-\d\d-\d\d · from exchange test · v0\.49\.0/.test(hit.text)&&hit.path==='Cortex/'+sent.file);
 const back=await R.write(root,{type:'handoffs',author:'jarvis',state:'approved',origin:'answer',title:'Exchange answer',text:'Received: turquoise.',replaces:sent.id},{redact:redactSecrets});
 const now=R.current((await readVault(root)).notes);assert.deepEqual(now.rows.map(x=>[x.id,x.author]),[[back.id,'jarvis']]);
 assert.ok(fs.existsSync(path.join(root,sent.file)),'the old record is kept');
 assert.equal((await g.context({reader:'agent',agent:'Scout',query:'exchange test word',vaultPath})).notes.some(n=>n.kind==='technical'),false);
 assert.equal((await g.context({reader:'agent',agent:'Builder',query:'exchange test answer',vaultPath})).notes.some(n=>n.kind==='technical'),true);
 const s=await g.status();assert.equal(s.technical.current,1);assert.ok(s.log.every(x=>x.sources.every(y=>!('text' in y))),'the log holds no contents');
});
test('personal data and keys are refused at the door of the technical vault',async t=>{
 const root=tmp(t),w=(x,terms)=>R.write(root,{type:'learnings',author:'jarvis',state:'approved',origin:'test',title:'A title',text:x},{redact:redactSecrets,terms});
 assert.equal((await w('key sk-ant-api03-'+'a'.repeat(60))).error,'secret');
 assert.equal((await w('write to someone@example.com')).error,'contact');assert.equal((await w('call +55 11 99999-0000')).error,'contact');
 assert.equal((await w('He wants to Vender Barracas  Usadas now',['vender barracas usadas'])).error,'personal');
 assert.equal((await w('The version 0.49.0 of 2026-12-26 passed 240 tests')).ok,true);
 for(const o of [{type:'../../etc'},{author:'x'},{state:'withdrawn'},{title:''},{origin:'a\nspace: personal'.repeat(20)},{replaces:'../x'}])assert.equal((await R.write(root,{type:'learnings',author:'jarvis',state:'approved',origin:'t',title:'T',text:'long enough',...o},{redact:redactSecrets})).ok,false,JSON.stringify(o));
 const outside=tmp(t);fs.symlinkSync(outside,path.join(root,'metrics'));assert.equal((await R.write(root,{type:'metrics',author:'jarvis',state:'approved',origin:'t',title:'T',text:'x'},{redact:redactSecrets})).ok,false);assert.deepEqual(fs.readdirSync(outside),[]);
});
test('the two repositories are never taken for each other',()=>{
 const m='https://github.com/someone/jarvis-memory',c='https://github.com/someone/jarvis-cortex';
 assert.equal(memoryIdentity(c),null);assert.equal(memoryIdentity(m,'jarvis-cortex'),null);assert.equal(memoryIdentity(c,'jarvis-cortex'),'someone/jarvis-cortex');
 assert.ok(remoteProblem(c,undefined,m));assert.ok(remoteProblem(m,undefined,c,'jarvis-cortex'));assert.equal(remoteProblem(c,undefined,c,'jarvis-cortex'),null);assert.ok(remoteProblem('https://github.com/someone/jarvis-',undefined,c,'jarvis-cortex'));
 assert.equal(normalizeProfile({cortexRemote:m,cortexPath:'/x'}).cortexPath,null);assert.equal(normalizeProfile({cortexRemote:c,cortexPath:'x'}).cortexPath,null);assert.equal(normalizeProfile({cortexRemote:c,cortexPath:'/x'}).cortexPath,'/x');
});
test('two people writing at the same time lose nothing, and an interrupted sync keeps every note',async t=>{
 const base=tmp(t),origin=path.join(base,'o.git'),A=path.join(base,'a'),B=path.join(base,'b'),git=(d,...a)=>sh('git',a,{cwd:d,stdio:'pipe'}).toString();
 sh('git',['init','-q','--bare','-b','main',origin]);for(const d of [A,B]){sh('git',['clone','-q',origin,d],{stdio:'pipe'});git(d,'checkout','-q','-B','main');git(d,'config','user.email','t@example.invalid');git(d,'config','user.name','t');}
 const w=(d,author,x)=>R.write(d,{type:'learnings',author,state:'approved',origin:'t',title:x,text:x+' text'},{redact:redactSecrets}),sync=d=>syncVault(d,undefined,origin,undefined,'jarvis-cortex');
 await w(A,'claude','one');assert.equal((await sync(A)).ok,true);await Promise.all([w(A,'claude','two'),w(B,'chatgpt','three')]);
 assert.equal((await sync(A)).ok,true);assert.equal((await sync(B)).ok,true);assert.equal((await sync(A)).ok,true);
 assert.equal(R.current((await readVault(A)).notes).rows.length,3);
 await w(A,'claude','four');git(A,'remote','set-url','origin',path.join(base,'gone.git'));
 assert.equal((await syncVault(A,undefined,path.join(base,'gone.git'),undefined,'jarvis-cortex')).ok,false);
 assert.equal(R.current((await readVault(A)).notes).rows.length,4,'offline, the note stays and is still found');
 const g=createGate({readPersonal:readVault,readTechnical:()=>readVault(A)});assert.ok((await g.context({reader:'chat',query:'learnings four text',vaultPath:''})).notes.length);
});
test('reading for the door changes no note, and a changed note is read again',async t=>{
 const vaultPath=vault(t),g=createGate({readPersonal:readVault}),sum=()=>Object.keys(VAULT).map(k=>{const f=path.join(vaultPath,k);return [fs.readFileSync(f,'utf8'),fs.statSync(f).mtimeMs];});
 const before=sum();for(const reader of ['chat','voice','research','council'])await g.context({reader,query:'my tents today',vaultPath});assert.deepEqual(sum(),before);
 const f=path.join(vaultPath,'Memory/decisions.md'),old=new Date(Date.now()-60000);fs.utimesSync(f,old,old);await readVault(vaultPath);
 fs.writeFileSync(f,'# Decisions\nNEWCHOICE');assert.ok((await readVault(vaultPath)).notes.some(n=>n.text.includes('NEWCHOICE')));
 fs.rmSync(f);assert.ok(!(await readVault(vaultPath)).notes.some(n=>n.path==='Memory/decisions.md'));
});
test('no code in the window builds AI context around the door',()=>{
 const dir=path.join(__dirname,'../renderer');
 for(const f of fs.readdirSync(dir).filter(x=>x.endsWith('.js')&&!['brain.js','intelligence.js'].includes(x))){
  const s=fs.readFileSync(path.join(dir,f),'utf8');
  assert.ok(!/\b(?:memoryContext|buildContext|relevantNotes)\s*\(/.test(s),f+' picks notes by itself');
  assert.ok(!/mnemonicCall\(\s*['"](?:about-context|strategy-context)/.test(s),f+' reads local context by itself');
  assert.ok(!/vaultNotes\s*:\s*(?:\[\.\.\.)?vaultNotes/.test(s),f+' sends the whole vault');
 }
 const app=fs.readFileSync(path.join(dir,'app.js'),'utf8');
 for(const m of app.matchAll(/vaultNotes: ([^\n,}]+)/g))assert.match(m[1].trim(),/^(notes\b|\[\]|o\.vaultNotes)/,m[0]);
});

test('a question about him still brings a date written elsewhere or in English',async()=>{
 const personal=[{path:'Memory/profile.md',text:'# Profile\n'+'filler words here. '.repeat(170)+'ENDMARK'},{path:'Memory/tasks.md',text:'# Tasks\nRACEMARK in September'},{path:'Sport/Races.md',text:'# Races\nFirst half marathon: DATEMARK'}];
 const g=createGate({readPersonal:async()=>({ok:true,notes:personal})}),r=await g.context({reader:'chat',query:'qual a data da minha primeira meia maratona',vaultPath:'x'}),all=r.notes.map(n=>n.text).join('\n');
 for(const m of ['ENDMARK','RACEMARK','DATEMARK'])assert.ok(all.includes(m),m);
});
