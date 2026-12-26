'use strict';
// DOM interaction smoke tests, no Electron, no real vault, no external requests.
const test=require('node:test'),assert=require('node:assert/strict'),UI=require('../renderer/decisions-ui');
class Node{
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.attrs={};this.isConnected=true;this.disabled=false;this.value='';this._text='';this.classList={add:cls=>this.className=(this.className||'')+' '+cls};}
 set textContent(s){this._text=String(s);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}
 append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;this._text='';}
 setAttribute(k,v){this.attrs[k]=v;}click(){if(!this.disabled)return this.onclick?.();}
}
const doc={createElement:tag=>new Node(tag,doc)};
const walk=n=>[n,...n.children.flatMap(walk)],by=(root,tag,text)=>walk(root).find(n=>n.tagName===tag&&n.textContent.includes(text)),tick=()=>new Promise(r=>setImmediate(r));
const row=(id,decision,extra={})=>({id,space:'technical',title:decision,decision,reason:null,refused:null,area:'projects',recorded:'2026-12-26',decided:'2026-12-20',state:'current',against:[],origin:'Fictional test source',...extra});
async function mount({lang='en',readOnly=false}={}){
 const root=doc.createElement('section'),a=row('a','Keep interface lightweight',{reason:'Reduce GPU usage on older devices'}),p=row('p','Use blue accent lighting',{state:'proposed',together:true}),x=row('x','Review sleep data before running',{state:'proposed',space:'personal',sensitive:true,confirm:true,area:'training',together:false}),q=row('q','Do not keep interface lightweight',{state:'proposed',against:['a']}),z=row('z','Use monochrome theme',{state:'replaced'});
 let rows=[a,p,x,q,z],calls=[],conflict=true;
 UI.mount(root,{lang,canWrite:()=>!readOnly,call:async(action,payload)=>{
  calls.push({action,payload});
  if(action==='list')return {ok:true,rows,connected:{personal:true,technical:true}};
  if(action==='history')return {ok:true,rows:[z,a]};
  if(action==='settle-all'){rows=rows.filter(r=>!payload.ids.includes(r.id));return {ok:true,done:payload.ids.length,left:[]};}
  if(action==='settle'&&payload.id==='p'&&conflict){conflict=false;return {ok:false,error:'conflict',question:{id:'p',space:'technical',decision:payload.text,against:[a]}};}
  if(action==='settle'){rows=rows.filter(r=>r.id!==payload.id);return {ok:true,choice:payload.choice};}
  return {ok:false,error:'declined'};
 }});
 await tick();return {root,calls};
}
test('Cortex timeline and review of an edited conflict use the displayed IDs and text',async()=>{
 const {root,calls}=await mount();
 by(root,'button','Keep interface lightweight').click();await by(root,'button','View history').click();await tick();assert.match(root.textContent,/Version history.*Use monochrome theme/);
 by(root,'button','Review').click();by(root,'button','Use blue accent lighting').click();by(root,'button','Edit text').click();
 const input=walk(root).find(n=>n.tagName==='textarea');input.value='Do not keep interface lightweight';walk(root).find(n=>n.tagName==='form').onsubmit({preventDefault(){}});
 assert.equal(calls.filter(x=>x.action==='settle').length,0);
 await walk(root).find(n=>n.tagName==='button'&&n.textContent==='Approve').click();await tick();assert.match(root.textContent,/Resolve contradiction.*Keep interface lightweight.*Do not keep interface lightweight/);
 await by(root,'button','Use new').click();assert.deepEqual(calls.filter(x=>x.action==='settle').at(-1).payload,{id:'p',choice:'new',against:['a'],text:'Do not keep interface lightweight'});
});
test('Cortex excludes sensitive and conflicted proposals from visible bulk actions',async()=>{
 const {root,calls}=await mount();by(root,'button','Review').click();await by(root,'button','Approve 1 eligible').click();
 assert.deepEqual(calls.find(x=>x.action==='settle-all').payload.ids,['p']);
});
test('Cortex remains viewable in Portuguese with memory writing disabled',async()=>{
 const {root,calls}=await mount({lang:'pt',readOnly:true});by(root,'button','Revisão').click();by(root,'button','Review sleep data').click();
 assert.equal(by(root,'button','Aprovar').disabled,true);assert.equal(by(root,'button','Importar').disabled,true);
 assert.match(root.textContent,/Somente leitura/);by(root,'button','Ver histórico').click();await tick();assert.ok(calls.some(x=>x.action==='history'));
});
