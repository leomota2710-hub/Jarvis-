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
const m=W.model({agents,jobs});assert.equal(m.roster.length,24);assert.equal(m.counts.running,1);assert.equal(m.counts.queued,1);assert.equal(m.counts.review,1);assert.equal(m.unknown,2);assert.equal(m.cost,.007);
assert.equal(m.roster.find(a=>a.agent.id==='writer').state,'running');assert.equal(m.roster.find(a=>a.agent.id==='chief').state,'idle');
assert.deepEqual(m.edges.map(x=>[x.from,x.to]),[['custom-1','writer'],['custom-1','editor']]);
assert.equal(W.identity(custom).mark,'CS');assert.equal(W.identity(agent('chief')).mark,'✦');assert.equal(W.identity(agent('reviewer')).badge,'dev');assert.equal(W.identity(agent('reviewer')).mark,'{ }');assert.notEqual(W.identity(agent('editor')).mark,W.identity(agent('writer')).mark);
assert.equal(W.model({agents:[],jobs:[]}).edges.length,0);
for(const a of C.DEFAULTS)assert.notEqual(W.identity(a).pt,'Personalizado',a.id+' has an identity');
const html=fs.readFileSync(path.join(__dirname,'../renderer/index.html'),'utf8'),order=['agent-core.js','company.js','commander.js','war-room.js','hq.js','app.js'].map(f=>html.indexOf('src="'+f+'"'));
assert.ok(order.every((x,i)=>x>0&&(!i||x>order[i-1])),'scripts load in order');
console.log('war-room.test.js PASS: identities, state priority, handoffs, costs');
