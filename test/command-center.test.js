const assert=require('assert');
const fs=require('fs');
const C=require('../renderer/command-center');
for (const [title,route] of [['Memória','vault'],['Calendar','watchtower'],['Daily briefing','briefing'],['Notícias','news'],['Training','training'],['Projects','channel'],['Agents','agents']]) assert.strictEqual(C.routeForTitle(title),route);
assert.strictEqual(C.homeGreeting(new Date(2026,1,1,9),'pt',true),'Bom dia, senhor.');
assert.strictEqual(C.activeRoute('chat',null),'conversation');
const html=fs.readFileSync(require.resolve('../renderer/index.html'),'utf8');
assert.ok(html.includes('command-center.js')&&html.includes('command-center.css')&&html.includes('verifyMemoryNow')&&html.includes('useMemoryRoot'));
const css=fs.readFileSync(require.resolve('../renderer/command-center.css'),'utf8');
assert.ok(css.includes('body:not(.mini):not(.showcase)'));
const H=require('../renderer/horizon');
const groups={Context:Array(15),Journal:Array(3),Projects:Array(4),Health:Array(1),Finance:[],Knowledge:Array(1)};
const data=H.memoryNodes(groups);assert.strictEqual(data.total,24);assert.strictEqual(data.nodes.length,24);
assert.equal(data.nodes.filter(n=>n.category===3).length,1);assert.equal(data.nodes.filter(n=>n.category===4).length,0);
assert.strictEqual(H.memoryNodes({Context:Array(200),Health:[{}]}).nodes.length,80);
assert.ok(H.memoryNodes({Context:Array(200),Health:[{}]}).nodes.some(n=>n.category===3));
assert.notDeepEqual(H.orbit(data.nodes[0],0),H.orbit(data.nodes[0],1));
assert.ok(!html.includes('id="horizonImage"')&&html.includes('id="openingMusicRetry"'));
const calls=[];const ctx=new Proxy({}, {get:(t,k)=>k==='createRadialGradient'?()=>({addColorStop(){}}):k in t?t[k]:(...a)=>calls.push(k)});
H.drawCore(ctx,0,'idle',data);H.drawBrain(ctx,1,'idle',data);assert.ok(calls.includes('ellipse')&&calls.includes('bezierCurveTo'));
console.log('command-center.test.js PASS');

// Cinematic voice, identity and mission visual regression checks.
require("./cinematic.test.js");
