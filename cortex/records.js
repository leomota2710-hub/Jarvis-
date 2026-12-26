'use strict';
// Technical knowledge shared by JARVIS, Claude and ChatGPT: one markdown file per
// record, in a private vault of its own (jarvis-cortex). The personal vault is
// never written here. A record is never edited: a correction is a new record that
// names the one it replaces. The format is described in CORTEX.md.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const TYPES=['decisions','handoffs','missions','learnings','architecture','contracts','agents','testing','incidents','integrations','reviews','experiments','playbooks','metrics'];
const AUTHORS=['jarvis','claude','chatgpt','leonardo'];
const STATES=['approved','proposed','withdrawn'];
const ID=/^[0-9]{8}-[a-z]+-[0-9a-f]{8}$/,MAX_TEXT=8000,MAX_TITLE=120;
const REF=/^[A-Za-z0-9][A-Za-z0-9._\/#-]{0,79}$/;
const real=day=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&!Number.isNaN(Date.parse(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;
// Only plain "key: value" lines, so a label can never smuggle anything else in.
function label(text){
 const m=/^---\r?\n([\s\S]{1,2000}?)\r?\n---(?:\r?\n|$)/.exec(String(text||''));
 if(!m)return null;
 const out={};
 for(const line of m[1].split(/\r?\n/)){const f=/^([a-z]+):\s*(.*?)\s*$/.exec(line);if(f&&!(f[1] in out))out[f[1]]=f[2].replace(/^(["'])(.*)\1$/,'$2');}
 return {...out,body:String(text).slice(m[0].length).trim()};
}
// A record counts as technical only when every required field is right. Anything
// else in that vault is treated as personal: it is counted, and nobody receives it.
function parse(note,space='technical'){
 const l=label(note?.text);
 if(!l||l.space!==space||!ID.test(l.id||'')||!TYPES.includes(l.type)||!AUTHORS.includes(l.author)||!STATES.includes(l.state)||!real(l.date||'')||!l.origin||!l.body)return null;
 if(l.replaces&&!ID.test(l.replaces))return null;
 const title=(/^#\s+(.+)$/m.exec(l.body)?.[1]||l.id).slice(0,MAX_TITLE);
 const ids=(v,re)=>String(v||'').split(/[\s,]+/).filter(x=>re.test(x)).slice(0,8);
 return {id:l.id,space,area:/^[a-z]{3,12}$/.test(l.area||'')?l.area:null,settles:ids(l.settles,ID),against:ids(l.against,ID),confirm:l.confirm==='yes',type:l.type,author:l.author,origin:l.origin.slice(0,120),date:l.date,state:l.state,replaces:l.replaces||null,ref:REF.test(l.ref||'')?l.ref:null,title,text:l.body,path:note.path};
}
// What is true now: the last approved correction of each record. A proposal changes
// nothing until it is approved. Whatever is ambiguous is held back whole, and
// nobody receives it until a person decides: two corrections of one record, two
// files with one id, records that replace each other in a circle, and what follows
// from them. Withdrawing one side settles it.
function current(notes,space='technical'){
 const rows=[],unlabelled=[];
 for(const n of notes||[]){if(/(^|\/)(README|Home)\.md$/i.test(n.path))continue;const r=parse(n,space);if(r)rows.push(r);else unlabelled.push(n.path);}
 const nodes=new Map(),after=new Map(),conflicts=new Set(),held=new Set(),get=(m,k,v)=>m.has(k)?m.get(k):(m.set(k,v),v);
 for(const r of rows)if(r.state!=='proposed')get(nodes,r.id,[]).push(r);
 for(const [id,same] of nodes)for(const r of same)if(r.replaces)get(after,r.replaces,new Set()).add(id);
 // A record in a circle, or that follows from one, is ambiguous from the start.
 const before=id=>{const seen=new Set(),todo=[id];while(todo.length)for(const r of nodes.get(todo.pop())||[])if(r.replaces&&!seen.has(r.replaces)){seen.add(r.replaces);todo.push(r.replaces);}return seen;};
 const past=new Map([...nodes.keys()].map(id=>[id,before(id)])),circle=id=>!!past.get(id)?.has(id);
 for(const [id,up] of past){if(circle(id))conflicts.add(id);if(circle(id)||[...up].some(circle))held.add(id);}
 // The live ends below a record.
 const ends=new Map(),open=new Set();
 function walk(id){
  if(ends.has(id))return ends.get(id);
  if(open.has(id))return [];
  open.add(id);
  const next=[...(after.get(id)||[])],alive=next.map(walk).filter(e=>e.length),same=nodes.get(id)||[];
  let out=[...new Set(alive.flat())];
  if(alive.length>1&&out.length>1){conflicts.add(id);out.forEach(e=>held.add(e));}
  if(!next.length){
   if(same.length>1){conflicts.add(id);held.add(id);out=[id];}
   else out=same[0]?.state==='approved'?[id]:[];
  }
  open.delete(id);ends.set(id,out);return out;
 }
 // A proposal ends when a record says it settles or replaces it.
 const settled=new Set(rows.filter(r=>r.state!=='proposed').flatMap(r=>[...r.settles,...(r.replaces?[r.replaces]:[])]));
 const live=new Set();for(const id of new Set([...nodes.keys(),...after.keys()]))walk(id).forEach(e=>live.add(e));
 return {rows:rows.filter(r=>r.state==='approved'&&live.has(r.id)&&!held.has(r.id)),proposed:rows.filter(r=>r.state==='proposed'&&!settled.has(r.id)),all:rows,settled,unlabelled,conflicts:[...conflicts],held:[...held]};
}
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
// Looks for e-mail addresses, keys, phone numbers and words of the private card.
// It lowers the risk and proves nothing: that is why the vaults are separate.
function personalProblem(text,terms,redact){
 if(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)||/(?:\+|\b00)\d[\d ().-]{7,}\d/.test(text))return 'contact';
 if(redact(text)!==text)return 'secret';
 const t=fold(text);
 return (terms||[]).some(x=>{const f=fold(x).trim();return f.length>=12&&t.includes(f);})?'personal':null;
}
async function folder(root,type){
 const base=await fs.realpath(root),dir=path.join(base,type);
 try{await fs.mkdir(dir,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
 const st=await fs.lstat(dir);if(!st.isDirectory()||st.isSymbolicLink())throw Error('Unsafe folder');
 return dir;
}
async function write(root,input,{redact,terms=[],now=new Date(),space='technical'}){
 const fail=error=>({ok:false,error});
 const title=String(input?.title||'').replace(/\s+/g,' ').trim(),text=String(input?.text||'').trim(),origin=String(input?.origin||'').replace(/\s+/g,' ').trim();
 if(!TYPES.includes(input?.type)||!AUTHORS.includes(input?.author)||!STATES.includes(input?.state)||!title||title.length>MAX_TITLE||!text||text.length>MAX_TEXT||text.includes('\0')||!origin||origin.length>120)return fail('invalid');
 if(input.replaces&&!ID.test(input.replaces)||input.ref&&!REF.test(input.ref))return fail('invalid');
 const all=title+'\n'+text+'\n'+origin,problem=space==='technical'?personalProblem(all,terms,redact):redact(all)!==all?'secret':null;if(problem)return fail(problem);
 const pad=n=>String(n).padStart(2,'0'),date=now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate());
 const id=date.replace(/-/g,'')+'-'+input.author+'-'+crypto.randomBytes(4).toString('hex');
 const head=['---','id: '+id,'space: '+space,'type: '+input.type,'author: '+input.author,'origin: '+origin,'date: '+date,'state: '+input.state,...(input.replaces?['replaces: '+input.replaces]:[]),...(input.ref?['ref: '+input.ref]:[]),...(input.area?['area: '+input.area]:[]),...(input.settles?.length?['settles: '+input.settles.join(', ')]:[]),...(input.against?.length?['against: '+input.against.join(', ')]:[]),...(input.confirm?['confirm: yes']:[]),'---'];
 const body=head.join('\n')+'\n\n# '+title+'\n\n'+text+'\n',rel=input.type+'/'+id+'.md';
 if(!parse({path:rel,text:body},space))return fail('invalid');
 try{await fs.writeFile(path.join(await folder(root,input.type),id+'.md'),body,{flag:'wx',mode:0o600});return {ok:true,id,file:rel};}
 catch{return fail('unavailable');}
}
module.exports={TYPES,AUTHORS,STATES,label,parse,current,personalProblem,write};
