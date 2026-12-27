'use strict';
const assert=require('node:assert/strict'),P=require('../renderer/mission-progress'),A=require('../renderer/memory-atlas');
// The links are found in the main process, from the text; the atlas receives only ids.
const linked=groups=>{const all=Object.values(groups).flat(),refs=A.references(all);all.forEach((n,i)=>{n.id='n'+i;n.links=refs[i].map(j=>'n'+j);});all.forEach(n=>delete n.text);return A.build(groups);};
const m=linked({Context:[{path:'Memory/A.md',text:'[[B|alias]] [[Missing]]'},{path:'Memory/B.md',text:'[[A#section]]'}],Health:[{path:'Health/C.md',text:'[[Memory/A]]'}]});
assert.equal(m.nodes.length,3);assert.equal(m.edges.filter(x=>x.kind==='reference').length,2);assert.equal(A.build({Context:[]}).nodes.length,0);
const ambiguous=linked({Context:[{path:'a/X.md',text:'[[Y]]'},{path:'b/Y.md'},{path:'c/Y.md'}]});assert.equal(ambiguous.edges.filter(x=>x.kind==='reference').length,0);
const date=P.dateKey(),valid=P.cleanLog('mountain',{id:'1',date,sport:'hike',minutes:90,km:6,elevation:450});
assert.equal(valid.elevation,450);assert.equal(P.cleanLog('ironman',valid),null);assert.equal(P.cleanLog('mountain',{...valid,minutes:-1}),null);assert.equal(P.cleanLog('mountain',{...valid,date:'2025-02-31'}),null);
let state=P.load({mountain:{done:['gear','fake','gear'],logs:[valid,{...valid,km:-1}]}},'mountain');
assert.deepEqual(state.done,['gear']);assert.equal(state.logs.length,1);assert.equal(P.load({mountain:state},'ironman').logs.length,0);
assert.equal(P.weeks([valid]).at(-1).minutes,90);assert.equal(P.stats([valid],P.specs.mountain.sports)[0].longest,6);
assert.equal(P.stats([],P.specs.ironman.sports)[0].km,null);
console.log('mission-atlas.test.js PASS');
