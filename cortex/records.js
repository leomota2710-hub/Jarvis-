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
function parse(note){
 const l=label(note?.text);
 if(!l||l.space!=='technical'||!ID.test(l.id||'')||!TYPES.includes(l.type)||!AUTHORS.includes(l.author)||!STATES.includes(l.state)||!real(l.date||'')||!l.origin||!l.body)return null;
 if(l.replaces&&!ID.test(l.replaces))return null;
 const title=(/^#\s+(.+)$/m.exec(l.body)?.[1]||l.id).slice(0,MAX_TITLE);
 return {id:l.id,type:l.type,author:l.author,origin:l.origin.slice(0,120),date:l.date,state:l.state,replaces:l.replaces||null,ref:REF.test(l.ref||'')?l.ref:null,title,text:l.body,path:note.path};
}
// What is true now. Two files with one id contradict each other, so neither is
// used. A proposal does not replace anything until it is approved.
function current(notes){
 const rows=[],unlabelled=[];
 for(const n of notes||[]){if(/(^|\/)(README|Home)\.md$/i.test(n.path))continue;const r=parse(n);if(r)rows.push(r);else unlabelled.push(n.path);}
 const times=new Map();for(const r of rows)times.set(r.id,(times.get(r.id)||0)+1);
 const conflicts=[...times].filter(([,n])=>n>1).map(([id])=>id);
 const approved=rows.filter(r=>r.state!=='proposed'&&!conflicts.includes(r.id)),replaced=new Set(approved.map(r=>r.replaces).filter(Boolean));
 // Two approved corrections of the same record disagree: a person decides.
 for(const id of replaced){const by=approved.filter(r=>r.replaces===id&&!replaced.has(r.id));if(by.length>1)conflicts.push(id);}
 return {rows:approved.filter(r=>r.state==='approved'&&!replaced.has(r.id)),proposed:rows.filter(r=>r.state==='proposed'),all:rows,unlabelled,conflicts};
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
async function write(root,input,{redact,terms=[],now=new Date()}){
 const fail=error=>({ok:false,error});
 const title=String(input?.title||'').replace(/\s+/g,' ').trim(),text=String(input?.text||'').trim(),origin=String(input?.origin||'').replace(/\s+/g,' ').trim();
 if(!TYPES.includes(input?.type)||!AUTHORS.includes(input?.author)||!['approved','proposed'].includes(input?.state)||!title||title.length>MAX_TITLE||!text||text.length>MAX_TEXT||text.includes('\0')||!origin||origin.length>120)return fail('invalid');
 if(input.replaces&&!ID.test(input.replaces)||input.ref&&!REF.test(input.ref))return fail('invalid');
 const problem=personalProblem(title+'\n'+text+'\n'+origin,terms,redact);if(problem)return fail(problem);
 const pad=n=>String(n).padStart(2,'0'),date=now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate());
 const id=date.replace(/-/g,'')+'-'+input.author+'-'+crypto.randomBytes(4).toString('hex');
 const head=['---','id: '+id,'space: technical','type: '+input.type,'author: '+input.author,'origin: '+origin,'date: '+date,'state: '+input.state,...(input.replaces?['replaces: '+input.replaces]:[]),...(input.ref?['ref: '+input.ref]:[]),'---'];
 const body=head.join('\n')+'\n\n# '+title+'\n\n'+text+'\n',rel=input.type+'/'+id+'.md';
 if(!parse({path:rel,text:body}))return fail('invalid');
 try{await fs.writeFile(path.join(await folder(root,input.type),id+'.md'),body,{flag:'wx',mode:0o600});return {ok:true,id,file:rel};}
 catch{return fail('unavailable');}
}
module.exports={TYPES,AUTHORS,STATES,label,parse,current,personalProblem,write};
