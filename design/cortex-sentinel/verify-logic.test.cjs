'use strict';
// Exercise the real inline script in a minimal DOM stub (not a browser layout test).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const test=require('node:test'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'preview.html'),'utf8');
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function mock(){
 let selection=null; let confirmation=false;
 const nodes=new Map();
 class Node {
   constructor(tag='div'){this.tag=tag;this.children=[];this.className='';this.attrs={};this.events={};this.hidden=false;this.textContent='';this.dataset={};this.style={setProperty(){}};this.value='';this.disabled=false;}
   setAttribute(k,v){this.attrs[k]=String(v)}
   removeAttribute(k){delete this.attrs[k]}
   append(...a){this.children.push(...a)}
   replaceChildren(...a){this.children=a}
   addEventListener(k,f){this.events[k]=f}
   click(){if(!this.disabled)this.events.click?.()}
   focus(){selection=this}
   querySelector(sel){const m=/^\[data-(id|note|topic|related)="([^"]*)"\]$/.exec(sel);return m?this.all().find(n=>n.dataset[m[1]]===m[2]):null}
   all(){return [this,...this.children.flatMap(n=>n.all?.()||[])]}
   get classList(){return{toggle:(k,on)=>{let a=this.className.split(/\s+/).filter(Boolean).filter(x=>x!==k);if(on)a.push(k);this.className=a.join(' ')}}}
 }
 for(const m of html.matchAll(/\bid="([^"]*)"/g))nodes.set('#'+m[1],new Node());
 nodes.set('.subnav',new Node('nav'));
 const document={querySelector:s=>nodes.get(s)||null,createElement:t=>new Node(t),createElementNS:(_,t)=>new Node(t)};
 const ctx=vm.createContext({document,confirm:()=>confirmation,setTimeout:()=>0,clearTimeout(){},console});
 vm.runInContext(code,ctx);
 const node=s=>nodes.get(s);
 const click=s=>node(s).click();
 const find=(s,text)=>node(s).all().find(n=>n.tag==='button'&&n.textContent===text);
 return {node,click,find,ctx,confirm:v=>{confirmation=v},selection:()=>selection};
}
test('offline preview has no externally referenced resources or production bridge',()=>{
 assert.match(html,/connect-src 'none'/);
 assert.match(html,/DADOS FICTÍCIOS/);
 assert.doesNotMatch(html,/<(?:script|link|img)[^>]+(?:src|href)=/i);
 assert.doesNotMatch(code,/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|jarvisAPI|WebSocket)\b/);
});
test('Sentinel reasons, dismissal, lock in and reset update only the demo',()=>{
 const d=mock();
 assert.equal(d.node('#priority-count').textContent,'3 exemplos');
 d.find('#signals','Por que está aqui?').click();
 assert.ok(d.node('#signals').all().some(n=>n.className==='details'));
 d.find('#signals','Dispensar').click();
 assert.equal(d.node('#priority-count').textContent,'2 exemplos');
 d.click('#focus-switch');assert.equal(d.node('#focus-state').textContent,'Silenciado');
 d.click('#reset');assert.equal(d.node('#priority-count').textContent,'3 exemplos');
 assert.equal(d.node('#focus-state').textContent,'Inativo');
});
test('Cortex graph, search and keyboard tabs select the exact record',()=>{
 const d=mock();d.click('#nav-cortex');
 let point=d.node('#graph').all().find(n=>n.dataset.note==='DEMO-03');
 point.click();
 assert.ok(d.node('#note-detail').all().some(n=>n.textContent==='Teste de acesso'));
 d.click('#tab-knowledge');
 d.node('#query').value='Teste de acesso';d.node('#query').events.input();
 assert.equal(d.node('#notes-list').children.length,1);
 d.node('#query').value='';d.node('#category').value='Arquitetura';d.node('#category').events.change();
 assert.equal(d.node('#notes-list').children.length,6);
 d.node('.subnav').events.keydown({key:'ArrowRight',preventDefault(){}});
 assert.equal(d.node('#view-agents').hidden,false);
 d.node('.subnav').events.keydown({key:'ArrowRight',preventDefault(){}});
 assert.equal(d.node('#view-review').hidden,false);
});
test('Atlas has one point per example record, valid links, and filter/neighbor navigation',()=>{
 const d=mock();d.click('#nav-cortex');
 const points=()=>d.node('#graph').all().filter(n=>n.dataset.note);
 assert.equal(points().length,26);
 assert.equal(new Set(points().map(n=>n.dataset.note)).size,26);
 assert.equal(d.node('#atlas-count').textContent,'26 registros · 52 conexões');
 // The graph uses only exact note IDs with real example relation types.
 assert.equal(vm.runInContext('edges.every(([a,b,t])=>a!==b&&noteFixtures.some(n=>n.id===a)&&noteFixtures.some(n=>n.id===b)&&(["explicit","category"].includes(t))&&(t!=="category"||noteFixtures.find(n=>n.id===a).category===noteFixtures.find(n=>n.id===b).category))',d.ctx),true);
 assert.equal(vm.runInContext('new Set(edges.map(([a,b,t])=>[a,b].sort().join("|")+"|"+t)).size===edges.length',d.ctx),true);
 d.node('#atlas-filters').all().find(n=>n.dataset.topic==='Testes').click();
 assert.equal(points().length,5);
 assert.ok(d.node('#note-detail').all().some(n=>n.textContent==='Teste de acesso'));
 assert.ok(d.node('#atlas-count').textContent.startsWith('5 registros'));
 // A cross-topic reference opens the exact record and restores the complete map.
 const b=d.node('#note-detail').all().find(n=>n.dataset.related==='DEMO-02');assert.ok(b);b.click();
 assert.ok(d.node('#note-detail').all().some(n=>n.textContent==='Política de isolamento'));
 assert.equal(points().length,26);
 d.node('#atlas-filters').all().find(n=>n.dataset.topic==='Aprendizado').click();
 assert.equal(points().length,5);
 d.click('#nav-sentinel');d.click('#reset');d.click('#nav-cortex');
 assert.equal(points().length,26);
 assert.ok(d.node('#note-detail').all().some(n=>n.textContent==='Arquitetura do Cortex'));
});
test('bulk approval leaves sensitive proposal pending, cancel preserves it, reset clears decisions',()=>{
 const d=mock();d.click('#nav-cortex');d.click('#tab-review');
 assert.equal(d.node('#review-summary').textContent,'3 sugestões pendentes');
 d.click('#approve-all');
 assert.equal(d.node('#review-summary').textContent,'1 sugestão pendente');
 assert.equal(d.node('#approve-all').disabled,true);
 d.find('#review-list','Revisar individualmente').click();
 assert.equal(d.node('#review-summary').textContent,'1 sugestão pendente');
 d.confirm(true);d.find('#review-list','Revisar individualmente').click();
 assert.equal(d.node('#review-summary').textContent,'0 sugestões pendentes');
 d.click('#nav-sentinel');d.click('#reset');
 assert.equal(d.node('#review-summary').textContent,'3 sugestões pendentes');
});
