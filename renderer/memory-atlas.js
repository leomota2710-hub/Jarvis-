(function(global){
'use strict';
const colors=['#c9b0d7','#9bbde3','#9bc7bf','#b7cd8b','#8fa0dc','#e6a49f'];
const normalize=s=>String(s).replace(/\\/g,'/').replace(/\.md$/i,'').trim().toLowerCase();
// The [[links]] written in a note, and which notes they point to. Two notes with the same name
// are nobody's: a link that could be either is not drawn.
const targets=text=>[...String(text||'').matchAll(/\[\[([^\]|#]+)(?:[^\]]*)\]\]/g)].map(m=>normalize(m[1]));
function references(notes,read=n=>targets(n.text)){
 const lookup=new Map(),index=(key,i)=>{if(key)lookup.set(key,lookup.has(key)&&lookup.get(key)!==i?-1:i);};
 notes.forEach((n,i)=>{const p=normalize(n.path);index(p,i);index(p.split('/').pop(),i);});
 return notes.map((n,i)=>[...new Set(read(n).map(t=>lookup.get(t)))].filter(j=>j>=0&&j!==i));
}
// notes: {id, path, links: [id]}, as notes:map gives them. No text.
function build(groups){
 const nodes=Object.entries(groups).flatMap(([group,notes],i)=>notes.map(note=>({group,note,color:colors[i%colors.length]})));
 const byId=new Map(nodes.map(({note},i)=>[note.id,i])),edges=new Map();
 function connect(a,b,kind){if(a===b||b<0||b==null)return;const key=[Math.min(a,b),Math.max(a,b)].join(':');if(!edges.has(key)||kind==='reference')edges.set(key,{a,b,kind});}
 const last={};
 nodes.forEach(({note,group},i)=>{
   const previous=last[group]||[];for(const offset of [1,2,3,5,8,13,21])if(previous.length>=offset)connect(i,previous[previous.length-offset],'category');previous.push(i);last[group]=previous;
   for(const id of note.links||[])connect(i,byId.get(id),'reference');
 });
 return {nodes,edges:[...edges.values()]};
}
// A stable, event-driven atlas; each plotted point is a real note.
const LIMIT=60;
// found: the notes whose text has the query, by id; the text itself is not here.
function pageModel(model,group,query,page,found){
 const q=String(query||'').trim().toLowerCase(),all=model.nodes.map((n,i)=>({...n,i})).filter(n=>(!group||n.group===group)&&(!q||n.note.path.toLowerCase().includes(q)||found?.has(n.note.id)));
 const p=Math.max(0,Math.min(page,Math.ceil(all.length/LIMIT)-1)),visible=all.slice(p*LIMIT,(p+1)*LIMIT),ids=new Set(visible.map(n=>n.i));
 const groups=[...new Set(model.nodes.map(n=>n.group))],counts=new Map();
 const points=visible.map(n=>{const g=groups.indexOf(n.group),angle=g*2.39996323-1.1,k=counts.get(g)||0;counts.set(g,k+1);
   const r=0.027*Math.sqrt(k),a=k*2.39996323;
   return {...n,x:Math.max(.035,Math.min(.965,.5+.28*Math.cos(angle)+r*Math.cos(a))),y:Math.max(.065,Math.min(.935,.5+.27*Math.sin(angle)+r*Math.sin(a)))};});
 return {page:p,total:all.length,points,edges:model.edges.filter(e=>ids.has(e.a)&&ids.has(e.b))};
}
function mount(root,groups,opts){
 const doc=root.ownerDocument,pt=opts.lang==='pt',l=(a,b)=>pt?a:b,model=build(groups);
 const e=(tag,cls,label)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(label!=null)n.textContent=label;return n;};
 const button=(label,fn)=>{const b=e('button','dashButton',label);b.type='button';b.addEventListener('click',fn);return b;};
 const header=e('div','csAtlasHeader'),filters=e('div','csFilters'),search=e('input','dashInput'),stage=e('div','csGraph'),canvas=e('canvas','csLinks'),dots=e('div','csNodes'),legend=e('div','csLegend'),inspector=e('div','csInspector'),list=e('div','csNoteList'),footer=e('div','csAtlasFooter'),count=e('span','dashMeta');
 let group='',query='',page=0,active=-1,found=null,asking=0,typing,note=null,reading=0;
 root.classList.add('csAtlas');
 search.type='search';search.placeholder=l('Pesquisar memórias…','Search memories…');search.setAttribute('aria-label',search.placeholder);
 count.setAttribute('aria-live','polite');canvas.width=800;canvas.height=460;canvas.setAttribute('aria-hidden','true');
 const prev=button(l('Anterior','Previous'),()=>{page--;paint();}),next=button(l('Próxima','Next'),()=>{page++;paint();});
 const names={Context:l('Contexto','Context'),Journal:l('Diário','Journal'),Projects:l('Projetos','Projects'),Health:l('Saúde','Health'),Finance:l('Finanças','Finance'),Knowledge:l('Conhecimento','Knowledge')};
 const name=n=>opts.safe(n.note.path.split(/[\\/]/).pop().replace(/\.md$/i,''));
 // The page moves only if the reader is not whole on the screen. Focus never moves it.
 const focusNote=()=>list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
 const show=()=>inspector.scrollIntoView({block:inspector.offsetHeight>(root.closest('#panelView')?.clientHeight-84||Infinity)?'start':'nearest'});
 function choose(n){active=n.i;paint();focusNote();void read();}
 function reveal(i){group='';query='';found=null;asking++;search.value='';page=Math.floor(i/LIMIT);active=i;paint();void read();}
 function visit(i){reveal(i);focusNote();}
 // The text comes for this one click, and stays only while it is on the screen.
 async function read(){
  const mine=++reading;note={state:'loading'};reader();show();
  const r=await opts.open(model.nodes[active].note.id);if(mine!==reading||!root.isConnected)return;
  note=r.ok?{state:'open',text:r.note.text,clipped:r.note.clipped}:{state:'failed',error:r.error};reader();show();
 }
 function close(){reading++;note=null;focusNote();active=-1;paint();reader();}
 function reader(){
  inspector.replaceChildren();inspector.setAttribute('aria-busy',String(note?.state==='loading'));
  if(active<0){inspector.append(e('p','dashMeta',l('Selecione uma memória para ler a nota e ver suas referências.','Select a memory to read the note and see its references.')));return;}
  const n=model.nodes[active],refs=model.edges.filter(x=>x.kind==='reference'&&(x.a===active||x.b===active)),head=e('div','csReaderHead');
  head.append(e('h3','',name(n)),button(l('Fechar','Close'),close));inspector.append(head,e('p','dashMeta',opts.safe(n.note.path)));
  if(note.state==='open'){inspector.append(e('pre','csReaderText',opts.safe(note.text)));if(note.clipped)inspector.append(e('p','dashMeta',l('Mostrando só o começo desta nota longa.','Showing only the start of this long note.')));}
  else{const p=e('p','csReaderState',note.state==='loading'?l('Abrindo a nota…','Opening the note…'):note.error==='recording'?l('Oculta durante a gravação.','Hidden while recording.'):l('Não foi possível abrir esta nota. Clique outra vez.','Could not open this note. Click it again.'));p.setAttribute('role','status');inspector.append(p);}
  inspector.append(e('p','',l('Referências explícitas · ','Explicit references · ')+refs.length));
  for(const r of refs.slice(0,20)){const id=r.a===active?r.b:r.a;inspector.append(button(name(model.nodes[id]),()=>visit(id)));}
  if(refs.length>20)inspector.append(e('p','dashMeta',l('Exibindo 20 referências.','Showing 20 references.')));
 }
 function paint(){
  const m=pageModel(model,group,query,page,found);page=m.page;
  filters.replaceChildren();for(const [g,ns] of [['',model.nodes],...Object.entries(groups)]){const b=button((g?names[g]||g:l('Todas','All'))+' · '+ns.length,()=>{group=g;page=0;paint();});b.setAttribute('aria-pressed',String(g===group));filters.append(b);}
  count.textContent=m.total?((page*LIMIT+1)+'–'+(page*LIMIT+m.points.length)+' / '+m.total):l('Nenhuma nota','No notes');
  prev.disabled=page<=0;next.disabled=(page+1)*LIMIT>=m.total;
  const ctx=canvas.getContext('2d'),byId=new Map(m.points.map(n=>[n.i,n]));
  if(ctx){ctx.clearRect(0,0,800,460);for(const edge of m.edges){const a=byId.get(edge.a),b=byId.get(edge.b),focused=edge.a===active||edge.b===active;
    ctx.beginPath();ctx.setLineDash(edge.kind==='reference'?[]:[3,6]);ctx.strokeStyle=focused?'#c9e6ff':edge.kind==='reference'?'#86b6ea88':'#6d8da333';ctx.lineWidth=focused?2:1;
    ctx.moveTo(a.x*800,a.y*460);ctx.quadraticCurveTo(400,(a.y+b.y)*230,b.x*800,b.y*460);ctx.stroke();}ctx.setLineDash([]);}
  dots.replaceChildren();list.replaceChildren();
  for(const n of m.points){const label=name(n),b=button(label,()=>choose(n)),point=button('',()=>choose(n));b.setAttribute('aria-pressed',String(n.i===active));b.title=opts.safe(n.note.path);
    point.className='csNode';point.style.left=(n.x*100)+'%';point.style.top=(n.y*100)+'%';point.style.setProperty('--node',n.color);point.setAttribute('aria-label',label);point.title=label;point.setAttribute('aria-pressed',String(n.i===active));point.tabIndex=-1;dots.append(point);list.append(b);}
 }
 // Titles are matched here at once; what is inside the notes, by the main process.
 search.addEventListener('input',()=>{query=search.value;page=0;found=null;paint();const mine=++asking;clearTimeout(typing);
  if(query.trim())typing=setTimeout(async()=>{const r=await opts.search(query);if(mine===asking&&r.ok){found=new Set(r.phrases);paint();}},200);});
 header.append(filters,search);stage.append(canvas,dots);legend.append(e('span','csRef',l('Referência explícita','Explicit reference')),e('span','csCategory',l('Categoria em comum','Shared category')));
 footer.append(prev,count,next);root.append(header,stage,inspector,legend,footer,list);paint();reader();
 return {open:id=>{const i=model.nodes.findIndex(n=>n.note.id===id);if(i>=0)reveal(i);}};
}
const api={build,mount,pageModel,targets,references};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisMemoryAtlas=api;
})(typeof window!=='undefined'?window:globalThis);
