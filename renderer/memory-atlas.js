(function(global){
'use strict';
const colors=['#c9b0d7','#9bbde3','#9bc7bf','#b7cd8b','#8fa0dc','#e6a49f'];
const normalize=s=>String(s).replace(/\\/g,'/').replace(/\.md$/i,'').trim().toLowerCase();
function build(groups){
 const nodes=Object.entries(groups).flatMap(([group,notes],i)=>notes.map(note=>({group,note,color:colors[i%colors.length]})));
 const lookup=new Map(),edges=new Map();
 function index(key,i){if(!key)return;if(lookup.has(key)&&lookup.get(key)!==i)lookup.set(key,-1);else lookup.set(key,i);}
 nodes.forEach(({note},i)=>{const p=normalize(note.path);index(p,i);index(p.split('/').pop(),i);});
 function connect(a,b,kind){if(a===b||b<0||b==null)return;const key=[Math.min(a,b),Math.max(a,b)].join(':');if(!edges.has(key)||kind==='reference')edges.set(key,{a,b,kind});}
 const last={};
 nodes.forEach(({note,group},i)=>{
   const previous=last[group]||[];for(const offset of [1,2,3,5,8,13,21])if(previous.length>=offset)connect(i,previous[previous.length-offset],'category');previous.push(i);last[group]=previous;
   for(const match of String(note.text||'').matchAll(/\[\[([^\]|#]+)(?:[^\]]*)\]\]/g)){const target=normalize(match[1]);connect(i,lookup.get(target),'reference');}
 });
 return {nodes,edges:[...edges.values()]};
}
function mount(root,groups,opts){
 return global.JarvisObservatory.mountMemory(root,build(groups),opts);
}
const api={build,mount};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisMemoryAtlas=api;
})(typeof window!=='undefined'?window:globalThis);
