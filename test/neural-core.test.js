'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const N = require('../renderer/neural-core');
const D = require('../renderer/stardust');
const graph = N.createGraph();
const state = { time: 2, slow: 1, open: 1, swirl: 0, ear: 0, voice: 0, shape: {ball:1, whirl:0} };
test('constellation is a reproducible volumetric network with valid, unique connections', () => {
  assert.deepEqual(graph, N.createGraph());
  assert.notDeepEqual(graph, N.createGraph(42));
  assert.equal(graph.hubs.length, 28);
  assert.ok(graph.nodes.length >= 1500);
  assert.ok(graph.edges.length > 3000);
  assert.ok(graph.dust.length >= 600);
  for (const axis of ['x','y','z']) {
    assert.ok(graph.nodes.every(n => Number.isFinite(n[axis])));
    assert.ok(graph.nodes.some(n => n[axis] < -.7) && graph.nodes.some(n => n[axis] > .7));
  }
  const keys = new Set(), adjacency = graph.nodes.map(() => []);
  for (const e of graph.edges) {
    assert.ok(e.a >= 0 && e.b < graph.nodes.length && e.b >= 0 && e.a < graph.nodes.length && e.a !== e.b);
    const key = [e.a,e.b].sort((a,b)=>a-b).join(':');
    assert.ok(!keys.has(key)); keys.add(key);
    adjacency[e.a].push(e.b); adjacency[e.b].push(e.a);
  }
  const seen = new Set([0]), queue = [0];
  for (const i of queue) for (const j of adjacency[i]) if (!seen.has(j)) {seen.add(j);queue.push(j);}
  assert.ok(graph.hubs.every(h=>seen.has(h.index)));
  assert.ok(seen.size > graph.nodes.length * .95);
});
test('projection has coherent rotation and distance-dependent perspective', () => {
  const c=N.camera(900,600,state,.7), d=N.camera(900,600,{...state,time:6,slow:5},.7);
  const a=N.project({x:.3,y:.1,z:.6,phase:0},c), b=N.project({x:.3,y:.1,z:-.6,phase:0},c);
  assert.ok(a.perspective>b.perspective && a.depth>b.depth);
  assert.notDeepEqual(a,N.project({x:.3,y:.1,z:.6,phase:0},d));
  for (const n of graph.nodes) assert.ok(Object.values(N.project(n,c)).every(Number.isFinite));
});
test('voice compresses the whole 3D network in proportion to loudness', () => {
  const view = v => N.camera(900,600,{...state,voice:v},.7);
  const a=view(0), b=view(.35), c=view(1);
  assert.equal(a.radius,1);
  assert.ok(a.radius>b.radius && b.radius>c.radius);
  assert.ok(c.radius>=.7 && c.radius<=.72);
  for (const n of [...graph.nodes,...graph.dust]) {
    const p=N.project(n,a), q=N.project(n,c);
    const distance = v => Math.hypot(v.x-450,v.y-300);
    assert.ok(distance(q)<=distance(p)+1e-8);
  }
});
test('thinking and working contract slowly, overlapping states remain bounded', () => {
  const thinking = t => N.camera(900,600,{...state,time:t,swirl:1},.7);
  const peak=thinking(Math.PI/4.8), trough=thinking(Math.PI*3/4.8);
  assert.ok(peak.radius < trough.radius && trough.radius < 1);
  assert.ok(peak.radius >= .73 && peak.radius <= .74);
  const working=N.camera(900,600,{...state,shape:{ball:0,whirl:1}},.7);
  assert.ok(working.radius < .83);
  const both=N.camera(900,600,{...state,voice:1,swirl:1},.7);
  assert.ok(both.radius>=.7);
});
test('existing smoothed pose and voice release the contraction back to idle', () => {
  const st=D.start(), r=()=>N.camera(900,600,st,.7).radius;
  for(let i=0;i<30;i++) D.step(st,'speaking',{voice:.8},.04,'neural');
  assert.ok(r()<.74);
  const speaking=r();
  D.step(st,'idle',null,.04,'neural');
  assert.ok(r()>=speaking && r()<1);
  for(let i=0;i<100;i++) D.step(st,'idle',null,.04,'neural');
  assert.ok(r()>.999);
  for(let i=0;i<40;i++) D.step(st,'thinking',null,.04,'neural');
  assert.ok(r()<.85);
  for(let i=0;i<100;i++) D.step(st,'idle',null,.04,'neural');
  assert.ok(r()>.9999);
});
test('neutral and thinking remain constellation, real topic forms retain original rendering', () => {
  assert.equal(N.weight({shape:{ball:1}}),1);
  assert.equal(N.weight({shape:{whirl:1}}),1);
  assert.equal(N.weight({shape:{earth:1}}),0);
  assert.equal(N.weight({shape:{hill:1}}),0);
  assert.ok(N.weight({shape:{ball:.5,earth:.5}})>.4 && N.weight({shape:{ball:.5,earth:.5}})<.6);
  assert.equal(N.weight(D.start()),1);
});
function mock() {
  const counts={fills:0, lines:0, saves:0, restores:0};
  const finite=(...args)=>assert.ok(args.every(Number.isFinite));
  const ctx={canvas:{width:800,height:500},save(){counts.saves++},restore(){counts.restores++},beginPath(){},moveTo:finite,
    lineTo(...args){finite(...args);counts.lines++}, stroke(){},
    createRadialGradient(...args){finite(...args);return{addColorStop(){}}},
    fillRect(...args){finite(...args);counts.fills++}};
  return {ctx,counts};
}
test('eco drops fine work, never draws hidden core, keeps canvas state balanced', () => {
  const full=mock(), eco=mock(), hidden=mock();
  N.draw(full.ctx,graph,state,{share:1});
  N.draw(eco.ctx,graph,state,{share:.45});
  N.draw(hidden.ctx,graph,state,{alpha:0});
  assert.ok(full.counts.fills>eco.counts.fills && full.counts.lines>eco.counts.lines);
  assert.ok(eco.counts.fills>graph.hubs.length);
  assert.equal(full.counts.saves,full.counts.restores);
  assert.equal(eco.counts.saves,eco.counts.restores);
  assert.equal(hidden.counts.fills,0);
});
test('existing presence owns the render loop, graph has no side effects or private images', () => {
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const html=read('renderer/index.html'), presence=read('renderer/presence.js'), core=read('renderer/neural-core.js');
  assert.ok(html.indexOf('src="neural-core.js"') < html.indexOf('src="presence.js"'));
  assert.match(presence,/N\.draw\(pen, neuralGraph, dust\.state,/);
  assert.match(presence,/blend >= \.999/);
  assert.doesNotMatch(core,/requestAnimationFrame|setInterval|setTimeout|fetch\(|new Image|data:image/);
});
test('a picture reuses its points and colours instead of making new ones', () => {
  const c=N.camera(900,600,state,.7), out={}, p={x:.3,y:.1,z:.6,phase:0};
  assert.equal(N.project(p,c,out),out); assert.deepEqual(out,N.project(p,c));
  const styles=new Set(), {ctx}=mock();
  Object.defineProperty(ctx,'fillStyle',{set(v){ if(typeof v==='string') styles.add(v); }});
  for(let i=0;i<40;i++) N.draw(ctx,graph,{...state,time:i*.05},{share:1});
  assert.ok(styles.size<=3*256, 'at most 256 steps for each colour: '+styles.size);
});
