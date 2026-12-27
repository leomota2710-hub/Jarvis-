'use strict';
// The record of his decisions and who may see it. Every person and decision is invented.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const W=require('../renderer/decision-words'),D=require('../cortex/decisions'),{createGate}=require('../cortex/gate'),{createIdentity,createPresence,isPress,createVaultAccess}=require('../cortex/identity'),{readVault}=require('../vault-read'),{redactSecrets}=require('../renderer/brain'),UI=require('../renderer/decisions-ui');
const tmp=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'decisions-')));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d;};
// asked: every question the Mac put to him. answer decides what he pressed.
const make=(t,{answer=()=>true,...o}={})=>{
 const personal=tmp(t),technical=tmp(t),asked=[],core=D.createDecisions({technical:async()=>technical,redact:redactSecrets,now:()=>new Date(2026,11,26,12),writing:()=>true,confirm:async plan=>{asked.push(plan);return answer(plan);},...o});
 const at=f=>o=>f({vault:personal,...o});
 const d={say:text=>core.say({text,vault:personal}),settle:at(core.settle),settleAll:ids=>core.settleAll({ids,vault:personal}),withdraw:id=>core.withdraw({id,vault:personal}),list:at(core.list),history:id=>core.history({id,vault:personal}),relevant:at(core.relevant),bring:text=>core.bring({text,vault:personal})};
 return {d,core,asked,personal,technical};
};
const files=root=>{const out=[];for(const f of fs.readdirSync(root,{recursive:true}))if(String(f).endsWith('.md'))out.push(String(f));return out.sort();};
const FILE=`# Decisões inventadas de 2025

## Treino
| ID | Data | Decisão | Motivo | Observação |
|---|---|---|---|---|
| X01 | 03/02 | Correr aos domingos no parque das garças | Não informado | |
| X02 | 04–06/02 | Subir o Monte Fictício em outubro | Gosto de altura | Data a rever |

## Finanças
| ID | Data | Decisão | Motivo | Observação |
|---|---|---|---|---|
| X03 | 2025-02-07 | Guardar 10 moedas de brinquedo por mês | Teste | |

## Projetos
| ID | Data | Decisão | Motivo | Observação |
|---|---|---|---|---|
| X04 | 31/02 | O aplicativo de receitas terá fundo verde | | |

## Não promover sem confirmar
- X02 pode ter mudado.
`;
test('"Decisão: ..." is read word for word; a question or a remark is not one',()=>{
 const p=W.parse('Decisão: usar a bicicleta azul. Motivo: é leve. Recusado: a vermelha');
 assert.deepEqual([p.reason,p.refused,p.technical],['é leve','a vermelha',false]);assert.match(p.decision,/^usar a bicicleta azul\.?$/);
 assert.equal(W.parse('Decisão técnica: usar SQLite').technical,true);assert.equal(W.parse('Technical decision: use SQLite').technical,true);
 assert.equal(W.parse('Decision: the tent is green because it hides well').reason,'it hides well');
 for(const s of ['Qual foi a minha decisão?','Decisão: qual barraca?','a decisão: foi boa','Decisão difícil hoje','Decisão usar azul','Decisão:'])assert.equal(W.parse(s),null,s);
 assert.ok(W.parse('Decisão, usar a azul.',{voice:true}));assert.equal(W.parse('Decisão, usar a azul.'),null);
 assert.deepEqual(['vale a nova','a antiga','as duas','keep both','the old one','a nova barraca chegou'].map(W.choice),['new','old','both','both','old',null]);
 assert.equal(W.asked('O que eu decidi sobre a barraca?').topic,'a barraca');assert.equal(W.asked('minhas decisões').topic,'');assert.equal(W.asked('decidi comprar pão'),null);
});
test('his decision holds at once, in the right vault, and a missing reason is said',async t=>{
 const {d,personal,technical}=make(t),r=await d.say('Decisão: correr aos domingos no parque');
 assert.ok(r.ok&&r.space==='personal'&&r.area==='training'&&r.reason===null);assert.match(UI.said(r,true),/Motivo: não informado/);
 assert.match(fs.readFileSync(path.join(personal,'Memory',r.file),'utf8'),/author: leonardo[\s\S]*Motivo: não informado/);assert.deepEqual(files(technical),[]);
 const x=await d.say('Decisão técnica: o motor usa SQLite porque é local');assert.equal(x.space,'technical');assert.equal(files(technical).length,1);assert.equal(files(personal).length,1);
 assert.equal((await d.say('Decisão: Correr aos domingos, no parque.')).error,'duplicate');
 assert.equal((await d.say('Decisão técnica: escrever para pessoa@example.com')).error,'contact');assert.equal((await d.say('Decisão: a chave é sk-ant-api03-'+'a'.repeat(60))).error,'secret');
 assert.equal((await d.say('Decisão: nada disso?')).error,'invalid');
});
test('the private card never reaches the technical vault through a decision',async t=>{
 const {d,technical}=make(t,{terms:()=>['vender barracas usadas']});
 assert.equal((await d.say('Decisão técnica: o app vai vender barracas usadas')).error,'personal');assert.deepEqual(files(technical),[]);
});
test('a contradiction is asked, never settled alone; the old one holds until he answers',async t=>{
 const {d}=make(t),a=await d.say('Decisão: treinar corrida longa domingo'),b=await d.say('Decisão: não treinar corrida longa domingo');
 assert.equal(b.question.against[0].id,a.id);assert.match(UI.said(b,true),/Qual vale/);
 const now=async()=>(await d.list({state:'current'})).rows.map(r=>r.id);assert.deepEqual(await now(),[a.id]);
 assert.equal((await d.relevant({query:'corrida longa domingo'})).length,1);
 assert.deepEqual((await d.settleAll([b.id])).left,[b.id],'never in bulk');
 const s=await d.settle({id:b.id,choice:'new',against:[a.id]});assert.ok(s.ok);assert.deepEqual(await now(),[s.id]);assert.equal((await d.settle({id:b.id,choice:'old'})).error,'settled');
 const h=await d.history(s.id);assert.deepEqual(h.rows.map(r=>[r.id,r.state]),[[a.id,'replaced'],[b.id,'settled'],[s.id,'current']]);
});
test('old keeps the old one, both keeps the two, and two answers at once settle one time',async t=>{
 const {d}=make(t),a=await d.say('Decisão: pintar painel principal azul'),b=await d.say('Decisão: nunca pintar painel principal azul');
 const two=await Promise.all([d.settle({id:b.id,choice:'old'}),d.settle({id:b.id,choice:'new',against:[a.id]})]);assert.deepEqual(two.map(r=>r.ok),[true,false]);
 assert.deepEqual((await d.list({state:'current'})).rows.map(r=>r.id),[a.id]);
 const c=await d.say('Decisão: evitar pintar painel principal azul');assert.ok(c.question);assert.ok((await d.settle({id:c.id,choice:'both',against:c.question.against.map(r=>r.id)})).ok);assert.equal((await d.list({state:'current'})).rows.length,2);
});
test('replacing and putting away erase nothing',async t=>{
 const {d,personal}=make(t),a=await d.say('Decisão: usar a barraca amarela'),before=fs.readFileSync(path.join(personal,'Memory',a.file),'utf8');
 const b=await d.say('Decisão: usar a barraca verde. Substitui: '+a.id);assert.equal(b.replaced.id,a.id);
 assert.ok((await d.withdraw(b.id)).ok);assert.deepEqual((await d.list({state:'current'})).rows,[]);assert.equal(fs.readFileSync(path.join(personal,'Memory',a.file),'utf8'),before);
 assert.equal((await d.say('Decisão: usar outra. Substitui: X99')).error,'not-found');assert.equal((await d.history(a.id)).rows.length,3);
});
test('a file comes in as proposals, once, with what is private marked',async t=>{
 const {d,personal}=make(t,{known:()=>['O aplicativo de receitas terá fundo verde']}),memory=path.join(personal,'Memory','profile.md');fs.mkdirSync(path.dirname(memory));fs.writeFileSync(memory,'MINE');
 assert.deepEqual(await d.bring(FILE),{ok:true,added:3,duplicates:1,refused:[]});assert.deepEqual(await d.bring(FILE),{ok:true,added:0,duplicates:4,refused:[]});
 assert.equal(fs.readFileSync(memory,'utf8'),'MINE');
 const {rows,counts}=await d.list(),by=ref=>rows.find(r=>r.ref===ref);assert.deepEqual([counts.current,counts.proposed],[0,3]);
 assert.equal(by('X01').reason,null);assert.deepEqual([by('X02').decided,by('X02').decidedTo,by('X02').confirm],['2025-02-04','2025-02-06',true]);assert.deepEqual([by('X03').area,by('X03').together],['money',false]);assert.equal(by('X01').together,true);
 assert.deepEqual(await d.relevant({query:'parque das garças domingo'}),[],'a proposal is not a decision');
 const all=await d.settleAll(rows.map(r=>r.id));assert.equal(all.done,1);assert.equal(all.left.length,2);
 assert.ok((await d.settle({id:by('X03').id,choice:'old'})).ok);assert.equal((await d.bring(FILE)).added,0,'one he turned down never comes back');
 const e=await d.settle({id:by('X02').id,choice:'both',text:'Subir o Monte Fictício em novembro'});assert.ok(e.ok);assert.match((await d.list({state:'current',query:'Monte Fictício'})).rows[0].decision,/novembro/);
 assert.equal((await d.bring('nada aqui')).error,'empty');
});
test('only the relevant ones leave, in little space, and each reader sees only its areas',async t=>{
 const {d,personal}=make(t);
 for(const s of ['Decisão: guardar moedas de brinquedo na poupança','Decisão: correr na trilha das garças','Decisão: gravar vídeos com a câmera de papel','Decisão: dormir oito horas de sono','Decisão técnica: o motor de receitas usa SQLite'])assert.ok((await d.say(s)).ok,s);
 const running={id:'m1',to:'team:performance',status:'running',goal:'plano de trilha, vídeos, sono e poupança'},missions=[running,{...running,id:'m2',status:'queued'},{...running,id:'m3',to:''},{...running,id:'m4',to:'own1'}],agents=[{id:'own1',name:'Mine',builtin:false}];
 let paused=false;const g=createGate({readPersonal:readVault,decisions:d,identify:createIdentity({core:()=>({missions,agents}),paused:()=>paused})});
 const got=async req=>{const r=await g.context({query:'trilha, vídeos, sono, poupança e motor de receitas',vaultPath:personal,...req});return r.ok?r.notes.filter(n=>n.kind==='decision').map(n=>['moedas','trilha','vídeos','sono','SQLite'].find(w=>n.text.includes(w))).sort():r.error;};
 assert.deepEqual(await got({reader:'chat'}),['SQLite','moedas','sono','trilha','vídeos']);
 assert.deepEqual(await got({reader:'research'}),['SQLite']);
 assert.deepEqual(await got({reader:'agent',agent:'Training'}),['SQLite','trilha']);assert.deepEqual(await got({reader:'agent',agent:'Editor'}),['SQLite','vídeos']);assert.deepEqual(await got({reader:'agent',agent:'Inbox'}),['SQLite']);
 assert.deepEqual(await got({reader:'voice',query:''}),['SQLite','trilha','vídeos'],'no health or money without a question');
 assert.deepEqual(await got({reader:'mission',mission:'m1',query:'motor de receitas'}),['trilha'],'the goal comes from the mission, not from the window');
 assert.deepEqual(await got({reader:'mission',mission:'m3'}),[]);assert.deepEqual(await got({reader:'mission',mission:'m4'}),[]);
 for(const bad of [{reader:'mission',mission:'m2'},{reader:'mission',mission:'nope'},{reader:'mission'},{reader:'agent',agent:'Nobody'},{reader:'admin'},{reader:['chat']},{}])assert.equal(await got(bad),'refused',JSON.stringify(bad));
 paused=true;assert.equal(await got({reader:'agent',agent:'Training'}),'refused');assert.equal(await got({reader:'mission',mission:'m1'}),'refused');assert.equal((await got({reader:'chat'})).length,5);
 assert.deepEqual((await g.context({reader:'chat',query:'qual a capital da Lua?',vaultPath:personal})).notes.filter(n=>n.kind==='decision'),[]);
 for(let i=0;i<30;i++)await d.say('Decisão: levar lanterna '+'abcdefghijklmnopqrstuvwxyzABCD'[i]+i+' na mochila roxa numero '+i+' '+'detalhe'.repeat(20));
 const some=(await d.relevant({query:'lanterna na mochila roxa'}));assert.ok(some.length<=5&&some.reduce((n,x)=>n+x.text.length,0)<=1600);
});
test('one key or click is good for one change, for a few seconds',()=>{
 let at=0;const p=createPresence({now:()=>at});assert.equal(p.take(),false);
 p.touch();assert.equal(p.take(),true);assert.equal(p.take(),false,'an earlier click is not another one');p.touch();at=16000;assert.equal(p.take(),false);
});
// v0.51.2.1. As main.js sets it up: the permission of the microphone used to be worth two hours of changes.
const spokenPresence=()=>{const x={at:0};x.p=createPresence({now:()=>x.at,...talk});return x;},main=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8'),talk={talk:Number(/const presence = createPresence\(\{ talk: (\d+) \}\)/.exec(main)?.[1])};
test('v0.51.2.1: an open microphone authorises no decision, whatever the window says it is',()=>{
 const {p}=spokenPresence();for(let i=0;i<5;i++)for(const voice of [true,false,undefined,'true'])assert.equal(p.take(voice),false);
 assert.equal('microphone' in p,false);assert.doesNotMatch(main,/\.microphone\(/);
 const media=main.slice(main.indexOf('function configureMediaPermissions'),main.indexOf('function micStatus'));assert.doesNotMatch(media,/presence|noteTyped|noteClicked|\.touch\(/,'the permission touches no authorisation');
});
test('v0.51.2.1: by voice each change spends its own key or click, which expires',()=>{
 const x=spokenPresence(),{p}=x;assert.equal(talk.talk,120000);
 p.touch();x.at+=120000;assert.equal(p.take(true),true,'Talk, a long decision, and its transcription');for(let i=0;i<5;i++)assert.equal(p.take(true),false,'one click, one change');assert.equal(p.take(false),false);
 p.touch();x.at+=120001;assert.equal(p.take(true),false,'an old click is worth nothing');
 p.touch();p.touch();p.touch();assert.equal(p.take(true),true);assert.equal(p.take(true),false,'clicks do not add up');
 p.touch();x.at+=15001;assert.equal(p.take(false),false,'what is typed or pressed on the screen has no such wait');assert.equal(p.take('true'),false);
 // Only a decision said aloud, or its answer, has the longer time.
 assert.match(main,/presence\.take\(p\.voice === true && \['say', 'settle'\]\.includes\(action\)\)/);
});
test('v0.51.2.1: one press is one touch: not its character, nor the repeats of a key held down',()=>{
 for(const type of ['mouseDown','touchStart','rawKeyDown','keyDown'])assert.equal(isPress({type,isAutoRepeat:false}),true,type);
 for(const input of [{type:'char'},{type:'keyUp'},{type:'mouseUp'},{type:'mouseMove'},{type:'mouseEnter'},{type:'gestureScrollBegin'},{type:'rawKeyDown',isAutoRepeat:true},{type:'keyDown',isAutoRepeat:true},{},null])assert.equal(isPress(input),false,JSON.stringify(input));
 assert.match(main,/if \(isPress\(input\)\) presence\.touch\(\);/);assert.equal(main.match(/\bpresence\.touch\(/g).length,1);
});
test('v0.51.2.1: a voice that is refused is told how to go on, in both languages, and what is typed reads as before',()=>{
 const no={ok:false,error:'person'};assert.match(UI.said(no,false,true),/Nothing changed\. Click the JARVIS window or press a key, and say it again/);assert.match(UI.settled(no,true,true),/Nada foi alterado\. Clique na janela do JARVIS ou aperte uma tecla e diga outra vez/);
 assert.match(UI.said(no,false),/I need a key or a click from you before I change a decision/);
 const q={ok:true,question:{id:'n',against:[{id:'o',decision:'A invented tent is blue',decided:'2026-01-02'}]}};assert.match(UI.said(q,false,true),/Which holds[\s\S]*Click the window or press a key before you answer/);assert.doesNotMatch(UI.said(q,false),/press a key/);
 assert.equal(UI.error({error:'declined'},false,true),UI.error({error:'declined'},false));
});
test('v0.51.2.1: said aloud, health and money are still asked by the Mac, and a no writes nothing',async t=>{
 const x=make(t,{answer:()=>false});for(const text of ['Decisão: guardar 10 moedas de brinquedo na poupança','Decisão: tomar o remédio inventado de manhã'])assert.equal((await x.core.say({text,voice:true,vault:x.personal})).error,'declined');
 assert.equal(x.asked.length,2);assert.deepEqual(files(x.personal),[]);
});
test('a folder is read only when it is his: picked, verified, or allowed once',async t=>{
 const base=tmp(t),dir=n=>{const p=path.join(base,n);fs.mkdirSync(p);return p;},mine=dir('mine'),other=dir('other'),no=dir('no'),file=path.join(base,'access.json');let asked=[];
 const make=()=>createVaultAccess({file,verified:async p=>p===mine,ask:async p=>{asked.push(p);return p===other;}});let v=make();
 assert.equal(await v.resolve(mine),mine);assert.deepEqual(asked,[]);assert.deepEqual(await Promise.all([v.resolve(other),v.resolve(other)]),[other,other]);assert.equal(asked.length,1);
 assert.equal(await v.resolve(no),null);assert.equal(await v.resolve(no),null);assert.equal(asked.length,2,'asked once');assert.equal(await v.resolve('/does/not/exist'),null);assert.equal(await v.resolve('relative'),null);
 fs.symlinkSync(no,path.join(base,'link'));assert.equal(await v.resolve(path.join(base,'link')),null);
 asked=[];v=make();assert.equal(await v.resolve(other),other);assert.deepEqual(asked,[],'remembered');await v.grant(no);assert.equal(await v.resolve(no),no);
});

// ---- The independent review of v0.50.0 ----
test('health and money are found in every field, and a label cannot hide them',async t=>{
 const {d,asked,personal}=make(t),cases=['Decisão: correr na trilha das garças. Motivo: o médico inventado pediu','Decisão: trocar a barraca. Recusado: gastar 40 moedas de euro','Decisão: ler gibis à noite. Motivo: ajuda na insônia. Área: rotina','Decisão: o plano das garças custa 30 euros. Área: treino','Decisão: guardar o banco de papel. Área: saúde'];
 for(const c of cases){const n=asked.length,r=await d.say(c);assert.ok(r.ok,c);assert.equal(asked.length,n+1,'asks: '+c);}
 const rows=(await d.list()).rows;assert.ok(rows.every(r=>r.sensitive&&r.private.length));assert.equal(rows.find(r=>/custa/.test(r.decision)).area,'training');
 const g=createGate({readPersonal:readVault,decisions:d,identify:createIdentity({core:()=>({missions:[{id:'m',to:'training',status:'running',goal:'trilha das garças, plano'}],agents:[{id:'training',name:'Training'}]})})});
 const q='trilha das garças, plano, barraca, gibis à noite';
 for(const req of [{reader:'agent',agent:'Training'},{reader:'agent',agent:'Chief of Staff'},{reader:'mission',mission:'m'},{reader:'research'},{reader:'voice',query:''}])assert.deepEqual((await g.context({query:q,vaultPath:personal,...req})).notes.filter(n=>n.kind==='decision'),[],JSON.stringify(req));
 assert.ok((await g.context({reader:'chat',query:q,vaultPath:personal})).notes.some(n=>n.kind==='decision'),'JARVIS itself still answers him');
 // A note in an imported file counts too.
 const f='# 2025\n## Treino\n| ID | Data | Decisão | Motivo | Observação |\n|---|---|---|---|---|\n| X09 | 03/02 | Andar de patins de papel | | Depois da consulta de mentira |\n';
 assert.equal((await d.bring(f)).added,1);const p=(await d.list({state:'proposed'})).rows[0];assert.deepEqual([p.area,p.sensitive,p.together,p.confirm],['training',true,false,true]);
});
test('a private decision enters the shared vault, or an agent, never by its label "technical"',async t=>{
 let yes=false;const {d,asked,technical}=make(t,{answer:()=>yes}),text='Decisão técnica: o motor de papel usa o salário inventado';
 assert.equal((await d.say(text)).error,'declined');assert.deepEqual(files(technical),[]);assert.equal(asked[0].space,'technical');
 yes=true;assert.ok((await d.say(text)).ok);const g=createGate({readPersonal:readVault,decisions:d});
 assert.deepEqual((await g.context({reader:'agent',agent:'Builder',query:'motor de papel'})).notes,[]);
});
test('private proposals are never approved together, not even an old one without the mark',async t=>{
 const {d,personal,asked}=make(t),R=require('../cortex/records');
 const w=async(title,text,area)=>(await R.write(path.join(personal,'Memory'),{type:'decisions',author:'jarvis',state:'proposed',origin:'old import',title,text,area},{redact:redactSecrets,space:'personal',now:new Date(2026,11,26)})).id;
 fs.mkdirSync(path.join(personal,'Memory'));const a=await w('Patins','Decisão: andar de patins\nMotivo: remédio de mentira','routine'),b=await w('Pipa','Decisão: soltar pipa roxa\nMotivo: não informado','routine');
 const r=await d.settleAll([a,b,'20260101-jarvis-00000000']);assert.deepEqual([r.done,r.left.length],[1,2]);assert.ok(r.left.includes(a));assert.equal(asked.length,1);assert.deepEqual(asked[0].items.map(x=>x.id),[b],'the question lists exactly what is approved');
 assert.deepEqual((await d.settleAll([a])),{ok:true,done:0,left:[a]});assert.equal(asked.length,1);
});
test('two proposals that contradict each other are not both approved in one go',async t=>{
 const {d}=make(t);await d.bring('| ID | Decisão |\n|---|---|\n| X1 | Pintar portão grande amarelo |\n| X2 | Nunca pintar portão grande amarelo |\n');
 const rows=(await d.list()).rows,r=await d.settleAll(rows.map(x=>x.id));assert.equal(r.done,1);assert.equal(r.left.length,1);
 const left=(await d.list({state:'proposed'})).rows[0];assert.equal(left.against.length,1,'and the one left says what it contradicts');assert.equal(left.together,false);
});
test('his yes belongs to one text: without it, or if the records moved, nothing is written',async t=>{
 let during=null;const {d,core,asked,personal}=make(t,{answer:async()=>{if(during)await during();return true;}}),no=make(t,{answer:()=>false});
 for(const c of ['Decisão: guardar moedas de brinquedo na poupança','Decisão: dormir na rede de pano por causa do sono'])assert.equal((await no.d.say(c)).error,'declined');assert.deepEqual(files(no.personal),[]);
 const plainOne=await no.d.say('Decisão: soltar pipa roxa');assert.ok(plainOne.ok);assert.equal(no.asked.length,2,'the harmless ones ask nothing');
 assert.equal((await no.d.withdraw(plainOne.id)).error,'declined');assert.equal((await no.d.list({state:'current'})).rows.length,1);
 const closed=D.createDecisions({technical:async()=>null,redact:redactSecrets,writing:()=>true});assert.equal((await closed.say({text:'Decisão: guardar moedas na poupança',vault:personal})).error,'declined','no way to ask is a no');
 await d.bring('| ID | Decisão |\n|---|---|\n| X1 | Guardar moedas de lata na poupança |\n');const p=(await d.list()).rows[0];
 assert.ok((await d.settle({id:p.id,choice:'both',text:'Guardar moedas de prata na poupança'})).ok);assert.equal(asked.at(-1).items[0].decision,'Guardar moedas de prata na poupança','he reads the words that will be written');
 const R=require('../cortex/records');during=()=>R.write(path.join(personal,'Memory'),{type:'decisions',author:'leonardo',state:'approved',origin:'sync',title:'Other',text:'Decisão: chegou de outro Mac'},{redact:redactSecrets,space:'personal'});
 const before=files(personal).length;assert.equal((await d.say('Decisão: trocar o dinheiro de brinquedo')).error,'changed');assert.equal(files(personal).length,before+1);
});
test('correcting the text does not make a private proposal public',async t=>{
 const {d,asked}=make(t);await d.bring('| ID | Decisão |\n|---|---|\n| X1 | Tomar o remédio de mentira |\n');const p=(await d.list()).rows[0],n=asked.length;
 assert.ok((await d.settle({id:p.id,choice:'both',text:'Tomar a coisa de sempre'})).ok);assert.equal(asked.length,n+1);assert.equal((await d.list({state:'current'})).rows[0].sensitive,true);
});
test('approving checks contradictions again: a new one is asked, whatever the choice or the text',async t=>{
 const {d,personal}=make(t);await d.bring('| ID | Decisão |\n|---|---|\n| X1 | Treinar corda bamba quarta |\n| X2 | Montar castelo de cartas |\n');
 const by=async ref=>(await d.list()).rows.find(r=>r.ref===ref),x1=await by('X1'),x2=await by('X2');assert.deepEqual(x1.against,[]);
 const now=await d.say('Decisão: nunca treinar corda bamba quarta');assert.ok(now.ok&&!now.question,'a proposal does not hold yet');
 const count=files(personal).length;
 for(const choice of ['new','both']){const r=await d.settle({id:x1.id,choice,against:[]});assert.equal(r.error,'conflict');assert.deepEqual(r.question.against.map(a=>a.id),[now.id]);}
 const edited=await d.settle({id:x2.id,choice:'both',text:'Treinar corda bamba quarta cedo',against:[]});assert.equal(edited.error,'conflict');assert.equal(edited.question.decision,'Treinar corda bamba quarta cedo');
 assert.equal(files(personal).length,count,'nothing was written');assert.deepEqual((await by('X1')).against,[now.id],'and the list shows it');
 // Two approvals at the same moment: the second sees the first.
 const e=make(t);await e.d.bring('| ID | Decisão |\n|---|---|\n| X1 | Pintar portão grande amarelo |\n| X2 | Jamais pintar portão grande amarelo |\n');const ids=(await e.d.list()).rows.map(r=>r.id);
 const two=await Promise.all(ids.map(id=>e.d.settle({id,choice:'both',against:[]})));assert.deepEqual(two.map(r=>r.ok),[true,false]);assert.equal(two[1].error,'conflict');
});
test('what he was asked about follows its replacement, and naming one to replace settles only that one',async t=>{
 const {d}=make(t),a=await d.say('Decisão: pintar painel principal azul'),q=await d.say('Decisão: nunca pintar painel principal azul'),b=await d.say('Decisão: escolher cinza. Substitui: '+a.id);assert.ok(b.ok&&!b.question);
 const r=await d.settle({id:q.id,choice:'new',against:[a.id]});assert.equal(r.error,'conflict');assert.deepEqual(r.question.against.map(x=>x.id),[b.id]);
 const done=await d.settle({id:q.id,choice:'new',against:[b.id]});assert.ok(done.ok);assert.deepEqual((await d.list({state:'current'})).rows.map(x=>x.id),[done.id]);
 const e=make(t),one=await e.d.say('Decisão: usar lanterna verde'),other=await e.d.say('Decisão: treinar corda bamba quarta'),both=await e.d.say('Decisão: nunca treinar corda bamba quarta. Substitui: '+one.id);
 assert.deepEqual(both.question.against.map(x=>x.id),[one.id,other.id]);assert.equal((await e.d.list({state:'current'})).rows.length,2);
 assert.ok((await e.d.settle({id:both.id,choice:'new',against:[one.id,other.id]})).ok);assert.equal((await e.d.list({state:'current'})).rows.length,1);
});
test('a decision already in conflict is settled first, by itself',async t=>{
 const {d,personal}=make(t),a=await d.say('Decisão: pintar painel principal azul'),R=require('../cortex/records');
 for(const c of ['cinza','roxo'])await R.write(path.join(personal,'Memory'),{type:'decisions',author:'leonardo',state:'approved',origin:'two Macs',title:c,text:'Decisão: pintar painel principal '+c,replaces:a.id},{redact:redactSecrets,space:'personal'});
 const q=await d.say('Decisão: pintar painel principal verde');assert.equal(q.question.against.length,2);
 assert.equal((await d.settle({id:q.id,choice:'new',against:q.question.against.map(r=>r.id)})).error,'held');
});
test('each operation uses its own vault, and none is remembered',async t=>{
 const {core,personal}=make(t),other=tmp(t);assert.ok((await core.say({text:'Decisão: soltar pipa roxa',vault:personal})).ok);
 const [x,y,z]=await Promise.all([core.list({vault:personal}),core.list({vault:other}),core.list({})]);assert.deepEqual([x,y,z].map(r=>r.rows.length),[1,0,0]);assert.equal(z.connected.personal,false);
 assert.equal((await core.say({text:'Decisão: soltar pipa azul'})).error,'missing');assert.equal((await core.say({text:'Decisão: soltar pipa azul',vault:path.join(other,'gone')})).error,'missing');
 const link=path.join(tmp(t),'link');fs.symlinkSync(personal,link);assert.ok(!(await core.say({text:'Decisão: soltar pipa azul',vault:link})).ok&&files(personal).length===1,'only a real path');
 assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../main.js'),'utf8'),/personalRoot|vaultRefused/);
});
test('the history holds the proposal, the answer to it, and one he turned down',async t=>{
 const {d}=make(t);await d.bring('| ID | Decisão |\n|---|---|\n| X1 | Soltar pipa roxa |\n| X2 | Montar castelo de cartas |\n');const by=ref=>rows.find(r=>r.ref===ref),rows=(await d.list()).rows;
 const yes=await d.settle({id:by('X1').id,choice:'both',text:'Soltar pipa azul'}),no=await d.settle({id:by('X2').id,choice:'old'});
 for(const id of [yes.id,by('X1').id])assert.deepEqual((await d.history(id)).rows.map(r=>[r.id,r.state]),[[by('X1').id,'settled'],[yes.id,'current']]);
 assert.deepEqual((await d.history(no.id)).rows.map(r=>r.state),['settled','withdrawn']);const h=(await d.history(yes.id)).rows;assert.deepEqual([h[0].settledBy,h[1].settles],[[yes.id],[h[0].id]]);
});
test('with memory writing off, no path writes',async t=>{
 let on=true;const {d,personal,technical,asked}=make(t,{writing:()=>on});await d.bring('| ID | Decisão |\n|---|---|\n| X1 | Soltar pipa roxa |\n');const a=await d.say('Decisão: montar castelo de cartas'),p=(await d.list({state:'proposed'})).rows[0],before=files(personal);on=false;
 const tried=[await d.say('Decisão: usar lanterna verde'),await d.say('Decisão técnica: motor de papel'),await d.settle({id:p.id,choice:'both'}),await d.settle({id:p.id,choice:'old'}),await d.withdraw(a.id)];assert.ok(tried.every(r=>r.error==='off'),JSON.stringify(tried));
 assert.equal((await d.settleAll([p.id])).done,0);const r=await d.bring('| ID | Decisão |\n|---|---|\n| X5 | Nadar no lago |\n');assert.equal(r.error,'off');assert.deepEqual(files(personal),before);assert.deepEqual(files(technical),[]);
 const src=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8');for(const h of ['appendJournal','appendInbox','appendConversation','appendNote','appendBriefingTask']){const i=src.indexOf("'vault:"+h+"'");assert.match(src.slice(i,i+420),/vaultForWriting\(vaultPath\)/,h);}
 assert.match(src.slice(src.indexOf("'cortex:handoff'"),src.indexOf("'cortex:handoff'")+400),/!memoryWriting/);
});
test('the question of the Mac shows the words, what stops counting, and cancels by default',()=>{
 const {describe}=require('../cortex/confirm'),o=describe({kind:'approve',space:'personal',items:[{decision:'Guardar moedas',reason:null,private:['money']}],replaces:[{decision:'Gastar moedas'}]},true);
 assert.deepEqual([o.defaultId,o.cancelId,o.buttons],[0,0,['Cancelar','Aprovar']]);assert.match(o.detail,/Guardar moedas[\s\S]*não informado[\s\S]*dinheiro[\s\S]*Deixa de valer: “Gastar moedas”/);
 assert.match(describe({kind:'record',space:'technical',items:[{decision:'x',private:[]}]},false).detail,/Claude and ChatGPT read/);assert.equal(describe({kind:'nope',items:[{}]},true),null);
});

test('a neutral edit inherits privacy even when the original area was training',async t=>{
 const {d,personal}=make(t),R=require('../cortex/records');
 fs.mkdirSync(path.join(personal,'Memory'));
 const p=await R.write(path.join(personal,'Memory'),{type:'decisions',author:'jarvis',state:'proposed',origin:'old import',title:'Treino',text:'Decisão: correr por causa do sono\nMotivo: não informado',area:'training'},{redact:redactSecrets,space:'personal'});
 const s=await d.settle({id:p.id,choice:'both',against:[],text:'Correr na trilha de papel'});assert.ok(s.ok);
 const r=(await d.list({state:'current'})).rows.find(r=>r.id===s.id);assert.equal(r.sensitive,true);assert.deepEqual(r.private,['health']);
 assert.deepEqual(await d.relevant({query:'trilha de papel',areas:['training']}),[]);
});
test('history includes both sides of a conflict when both continue to hold',async t=>{
 const {d}=make(t),a=await d.say('Decisão: pintar portão grande amarelo'),b=await d.say('Decisão: nunca pintar portão grande amarelo');
 const c=await d.settle({id:b.id,choice:'both',against:[a.id]});assert.ok(c.ok);
 const h=await d.history(c.id);assert.deepEqual(new Set(h.rows.map(r=>r.id)),new Set([a.id,b.id,c.id]));
});
test('a mission receives the exact record: id, revision of the whole text, and whether an exception may exist',async t=>{
 const {d,personal}=make(t),a=await d.say('Decisão: treinar corrida longa domingo'),b=await d.say('Decisão: nunca mostrar dados pessoais no canal');
 const get=async q=>(await d.relevant({query:q}))[0],one=await get('corrida longa domingo'),two=await get('dados pessoais canal');
 assert.deepEqual([one.id,one.firm,two.id,two.firm],[a.id,false,b.id,true]);assert.match(one.revision,/^[0-9a-f]{24}$/);assert.equal((await get('corrida longa domingo')).revision,one.revision);
 // The same id with other words, as after a hand edit in Obsidian, is another revision.
 const file=files(personal).map(f=>path.isAbsolute(f)?f:path.join(personal,f)).find(f=>fs.readFileSync(f,'utf8').includes('id: '+a.id));fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/corrida longa domingo/g,'corrida longa no domingo cedo'));
 const now=await get('corrida longa domingo');assert.equal(now.id,a.id);assert.notEqual(now.revision,one.revision);
});
