'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const W=require('../renderer/war-room'),C=require('../renderer/agent-core');
const custom={id:'custom-1',name:'Content Strategist',builtin:false,mission:'Ideas',output:'Three concepts'};
const agents=[...C.DEFAULTS,custom],agent=id=>agents.find(a=>a.id===id);
const jobs=[
 {id:'a',agent:agent('custom-1'),status:'accepted',created:'2026-12-22',started:'2026-12-22',cost:.004,result:'Ideas'},
 {id:'b',agent:agent('writer'),status:'running',created:'2026-12-23',started:'2026-12-23',cost:null,parentId:'a'},
 {id:'c',agent:agent('editor'),status:'queued',created:'2026-12-23',cost:null,parentId:'a'},
 {id:'d',agent:agent('writer'),status:'review',created:'2026-12-21',cost:.003},
 {id:'e',agent:agent('scout'),status:'failed',created:'2026-12-23',started:'2026-12-23',cost:null}
];
const m=W.model({agents,jobs});assert.equal(m.roster.length,17);assert.equal(m.counts.running,1);assert.equal(m.counts.queued,1);assert.equal(m.counts.review,1);assert.equal(m.unknown,2);assert.equal(m.cost,.007);
assert.equal(m.roster.find(a=>a.agent.id==='writer').state,'running');assert.equal(m.roster.find(a=>a.agent.id==='chief').state,'idle');
assert.deepEqual(m.edges.map(x=>[x.from,x.to]),[['custom-1','writer'],['custom-1','editor']]);
assert.equal(W.identity(custom).mark,'CS');assert.equal(W.identity(agent('chief')).mark,'✦');assert.equal(W.identity(agent('reviewer')).badge,'dev');assert.equal(W.identity(agent('reviewer')).mark,'{ }');assert.notEqual(W.identity(agent('editor')).mark,W.identity(agent('writer')).mark);
assert.equal(W.positions(m.roster,0).length,10);assert.equal(W.positions(m.roster,1).length,7);assert.equal(W.positions(m.roster,2).length,0);assert.equal(W.positions(m.roster,1,16)[0].agent.id,'custom-1');assert.equal(W.model({agents:[],jobs:[]}).edges.length,0);
const src=fs.readFileSync(path.join(__dirname,'../renderer/agent-core-ui.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../renderer/index.html'),'utf8');
assert.ok(html.indexOf('src="war-room.js"')<html.indexOf('src="agent-core-ui.js"'));assert.ok(src.includes('global.JarvisWarRoom.mount(view,{agents:data.agents'));assert.ok(src.includes("confirm((pt?'Autorizar uma consulta paga"));assert.ok(src.includes("opts.run(j.id,chosen"));assert.ok(src.includes("core-review"));
console.log('war-room.test.js PASS: identities, state priority, handoffs, costs, pagination, approval integration');
// Exercise mounted controls with a tiny DOM/canvas stub (no Electron or provider calls).
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.style={setProperty(){}};this.isConnected=true;}
 append(...xs){this.children.push(...xs);}
 replaceChildren(...xs){this.children=xs;}
 insertBefore(a,b){this.children.splice(this.children.indexOf(b),0,a);}
 setAttribute(k,v){this.attributes[k]=v;}
 getContext(){return new Proxy({}, {get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>(o[k]=v,true)});}
 closest(){return null;}
}
global.document={createElement:t=>new Element(t),body:{dataset:{performance:'eco'}}};
const root=new Element('root');let chosen='',delegated='',filtered='',inspected='';
W.mount(root,{agents,jobs},{lang:'pt',selected:'writer',select:id=>chosen=id,delegate:id=>delegated=id,filter:id=>filtered=id,agentJobs:id=>inspected=id});
function all(n){return [n,...n.children.flatMap(all)];}
function find(pred){const x=all(root).find(pred);assert.ok(x,'expected mounted control');return x;}
find(x=>x.textContent==='Delegar tarefa').onclick();assert.equal(delegated,'writer');
find(x=>x.textContent==='Ver tarefas').onclick();assert.equal(inspected,'writer');
find(x=>x.attributes?.['aria-label']==='Editor · Na fila').onclick();assert.equal(chosen,'editor');
find(x=>x.textContent==='Delegar tarefa').onclick();assert.equal(delegated,'editor');
find(x=>x.className==='warMetric'&&x.children.some(c=>c.textContent==='Executando')).onclick();assert.equal(filtered,'running');
delete global.document;console.log('war-room UI control smoke PASS');
