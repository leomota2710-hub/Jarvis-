'use strict';
// The record of his decisions and who may see it. Every person and decision is invented.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const W=require('../renderer/decision-words'),D=require('../cortex/decisions'),{createGate}=require('../cortex/gate'),{createIdentity,createPresence,createVaultAccess}=require('../cortex/identity'),{readVault}=require('../vault-read'),{redactSecrets}=require('../renderer/brain'),UI=require('../renderer/decisions-ui');
const tmp=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'decisions-')));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d;};
const make=(t,o={})=>{const personal=tmp(t),technical=tmp(t),d=D.createDecisions({personal:async()=>personal,technical:async()=>technical,redact:redactSecrets,now:()=>new Date(2026,11,26,12),...o});return {d,personal,technical};};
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
 const s=await d.settle({id:b.id,choice:'new'});assert.ok(s.ok);assert.deepEqual(await now(),[s.id]);assert.equal((await d.settle({id:b.id,choice:'old'})).error,'settled');
 const h=await d.history(s.id);assert.deepEqual(h.rows.map(r=>[r.id,r.state]),[[a.id,'replaced'],[s.id,'current']]);
});
test('old keeps the old one, both keeps the two, and two answers at once settle one time',async t=>{
 const {d}=make(t),a=await d.say('Decisão: pintar painel principal azul'),b=await d.say('Decisão: nunca pintar painel principal azul');
 const two=await Promise.all([d.settle({id:b.id,choice:'old'}),d.settle({id:b.id,choice:'new'})]);assert.deepEqual(two.map(r=>r.ok),[true,false]);
 assert.deepEqual((await d.list({state:'current'})).rows.map(r=>r.id),[a.id]);
 const c=await d.say('Decisão: evitar pintar painel principal azul');assert.ok(c.question);assert.ok((await d.settle({id:c.id,choice:'both'})).ok);assert.equal((await d.list({state:'current'})).rows.length,2);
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
test('a change needs a hand on the Mac, or for the voice the open microphone',()=>{
 let at=0;const p=createPresence({now:()=>at});assert.equal(p.here(),false);p.microphone();assert.equal(p.here(),false);assert.equal(p.here(true),true);
 p.touch();assert.equal(p.here(),true);at=121000;assert.equal(p.here(),false);assert.equal(p.here(true),true);at=3*3600000;assert.equal(p.here(true),false);
});
test('a folder is read only when it is his: picked, verified, or allowed once',async t=>{
 const base=tmp(t),dir=n=>{const p=path.join(base,n);fs.mkdirSync(p);return p;},mine=dir('mine'),other=dir('other'),no=dir('no'),file=path.join(base,'access.json');let asked=[];
 const make=()=>createVaultAccess({file,verified:async p=>p===mine,ask:async p=>{asked.push(p);return p===other;}});let v=make();
 assert.equal(await v.allowed(mine),true);assert.deepEqual(asked,[]);assert.deepEqual(await Promise.all([v.allowed(other),v.allowed(other)]),[true,true]);assert.equal(asked.length,1);
 assert.equal(await v.allowed(no),false);assert.equal(await v.allowed(no),false);assert.equal(asked.length,2,'asked once');assert.equal(await v.allowed('/does/not/exist'),null);assert.equal(await v.allowed('relative'),null);
 fs.symlinkSync(no,path.join(base,'link'));assert.equal(await v.allowed(path.join(base,'link')),false);
 asked=[];v=make();assert.equal(await v.allowed(other),true);assert.deepEqual(asked,[],'remembered');await v.grant(no);assert.equal(await v.allowed(no),true);
});
