'use strict';
// The life of a memory: its earlier versions, the bin and the weekly list of proposals.
// Everything here is synchronous and lives in the local database, in tables of its own:
// `memories` keeps the shape it has always had, so an older JARVIS still reads it.
// The window never reaches this file. It goes through executive/index.js, which asks for
// a person and for the Mac's own question. The contract is in EXECUTIVE-REVIEW.md.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {clash,privacyOf}=require('../cortex/decisions');
const LIMIT=12,DAYS=30,TABLES=['memories','memory_versions','memory_bin'];
const sign=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,24);
const fail=(error,why,more)=>({ok:false,error,...(why?{why}:{}),...more});
const privacy=text=>privacyOf({decision:text});
// Where a text came from, as the window shows it.
const FROM={'user statement':['conversation','Conversa','Conversation'],manual:['leonardo','Escrita à mão','Written by hand'],edited:['leonardo','Corrigida à mão','Corrected by hand'],restored:['leonardo','Versão restaurada','Earlier version restored']};
const sourceOf=(raw,date,pt)=>{const f=FROM[raw]||['memory','Memória','Memory'];return {kind:f[0],id:null,label:f[pt?1:2],date:String(date||'').slice(0,10)||null};};

// Takes what was erased for good out of a recovered copy, before anybody opens it.
function cleanCopy(file,ids){
 const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(file);
 try{
  db.exec('PRAGMA journal_mode=MEMORY; PRAGMA secure_delete=ON');
  const has=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t=>t.name));
  for(const t of TABLES)if(has.has(t)){const del=db.prepare('DELETE FROM '+t+' WHERE '+(t==='memory_versions'?'memory':'id')+'=?');for(const id of ids)del.run(id);}
  db.exec('VACUUM');
 }finally{db.close();}
}

// `memory_ids` knows every memory this version has seen. `rev` only grows, so a revision that
// was used once is never good again; `parent` is the memory that a replaced proposal became.
function createLedger(db,{cleanText,fingerprint,types,max,folder,now=()=>new Date(),copies=()=>({encrypted:0,legacy:0})}){
 db.exec(`CREATE TABLE IF NOT EXISTS memory_versions(memory TEXT NOT NULL, version INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL,
 at TEXT NOT NULL, author TEXT NOT NULL, source TEXT NOT NULL, PRIMARY KEY(memory,version));
 CREATE TABLE IF NOT EXISTS memory_bin(id TEXT PRIMARY KEY, kind TEXT NOT NULL, text TEXT NOT NULL, hash TEXT NOT NULL, status TEXT NOT NULL,
 source TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL, deleted TEXT NOT NULL, gone TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS memory_later(id TEXT PRIMARY KEY, until TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS memory_ids(id TEXT PRIMARY KEY, rev INTEGER NOT NULL, parent TEXT);
 CREATE TABLE IF NOT EXISTS memory_erased(id TEXT PRIMARY KEY, at TEXT NOT NULL);`);
 const q=sql=>db.prepare(sql),iso=()=>now().toISOString(),sidecar=path.join(folder,'erased.json');
 const live=id=>q('SELECT * FROM memories WHERE id=?').get(String(id||'')),binned=id=>q('SELECT * FROM memory_bin WHERE id=?').get(String(id||''));
 const seen=id=>q('INSERT OR IGNORE INTO memory_ids VALUES(?,1,NULL)').run(id),bump=id=>q('INSERT INTO memory_ids VALUES(?,2,NULL) ON CONFLICT(id) DO UPDATE SET rev=rev+1').run(id);
 const last=id=>q('SELECT * FROM memory_versions WHERE memory=? ORDER BY version DESC LIMIT 1').get(id);
 // All or nothing: a refusal, an error or a power cut in the middle leaves the database as it was.
 function tx(fn){
  db.exec('BEGIN IMMEDIATE');
  try{const r=fn();db.exec(r?.ok===false?'ROLLBACK':'COMMIT');return r;}catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}
 }
 const authorOf=r=>r.source==='memory-agent'?'memory-agent':'leonardo';
 const log=(id,n,kind,text,at,author,source)=>q('INSERT INTO memory_versions VALUES(?,?,?,?,?,?,?)').run(id,n,kind,text,at,author,source);
 // The text of today is written down before it changes. It is also how an edit made by an
 // older JARVIS, which knows nothing of versions, finds its place in the history.
 function stamp(r){
  const v=last(r.id);
  if(v&&v.text===r.text&&v.kind===r.kind)return v.version;
  log(r.id,(v?.version||0)+1,r.kind,r.text,v?r.updated:r.created,authorOf(r),v?'edited':r.source);return (v?.version||0)+1;
 }
 function change(r,{text=r.text,kind=r.kind,status=r.status,source}){
  if(text!==r.text||kind!==r.kind)log(r.id,stamp(r)+1,kind,text,iso(),source==='memory-agent'?'memory-agent':'leonardo',source||'edited');
  q('UPDATE memories SET kind=?,text=?,hash=?,status=?,updated=? WHERE id=?').run(kind,text,fingerprint(text),status,iso(),r.id);
  q('DELETE FROM memory_later WHERE id=?').run(r.id);bump(r.id);
 }
 function toBin(r){
  const at=now();bump(r.id);
  q('INSERT INTO memory_bin VALUES(?,?,?,?,?,?,?,?,?,?)').run(r.id,r.kind,r.text,r.hash,r.status,r.source,r.created,r.updated,at.toISOString(),new Date(+at+DAYS*86400000).toISOString());
  q('DELETE FROM memories WHERE id=?').run(r.id);q('DELETE FROM memory_later WHERE id=?').run(r.id);
 }
 // A memory and the proposals that were merged into it: one text, several ids.
 function family(id){const all=[id];for(let i=0;i<all.length;i++)all.push(...q('SELECT id FROM memory_ids WHERE parent=?').all(all[i]).map(r=>r.id).filter(x=>!all.includes(x)));return all;}
 // For good: the text, its versions and its place in the bin. Only the ids stay, so that an
 // old copy cannot bring it back. Never called before `promise` wrote them down.
 function forget(id){
  q('DELETE FROM memories WHERE id=?').run(id);q('DELETE FROM memory_bin WHERE id=?').run(id);q('DELETE FROM memory_versions WHERE memory=?').run(id);
  q('DELETE FROM memory_later WHERE id=?').run(id);q('DELETE FROM memory_ids WHERE id=?').run(id);
  q('INSERT OR IGNORE INTO memory_erased VALUES(?,?)').run(id,iso());
 }
 const erased=()=>q('SELECT id,at FROM memory_erased ORDER BY at,id').all().map(r=>({...r}));
 // The same list beside the database, for the day the database itself is put back from a copy.
 function readSidecar(){
  let raw;
  try{const st=fs.lstatSync(sidecar);if(!st.isFile())return {state:'blocked',rows:[]};raw=fs.readFileSync(sidecar,'utf8');}catch(e){return {state:e.code==='ENOENT'?'missing':'blocked',rows:[]};}
  try{const v=JSON.parse(raw);if(!Array.isArray(v?.rows)||!v.rows.every(r=>/^[0-9a-f-]{36}$/.test(r?.id)&&typeof r.at==='string'))throw Error();return {state:'ok',rows:v.rows};}catch{return {state:'damaged',rows:[]};}
 }
 // Written to the disk before anything is erased. False means nothing may be erased.
 function promise(ids){
  const beside=readSidecar(),rows=new Map([...beside.rows,...erased(),...ids.map(id=>({id,at:iso()}))].map(r=>[r.id,r]));
  if(beside.state==='blocked')return false;
  const temp=sidecar+'.partial';
  const flush=(file,mode,text)=>{const fd=fs.openSync(file,mode,0o600);try{if(text!==undefined)fs.writeFileSync(fd,text);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}};
  try{
   if(beside.state==='damaged')fs.renameSync(sidecar,sidecar+'.damaged-'+ +now());
   fs.rmSync(temp,{force:true});flush(temp,'wx',JSON.stringify({version:1,rows:[...rows.values()]}));fs.renameSync(temp,sidecar);
   try{flush(folder,'r');}catch(e){if(process.platform!=='win32')throw e;}
   return true;
  }catch{try{fs.rmSync(temp,{force:true});}catch{}return false;}
 }
 // Opening, and once a day: what is past its 30 days goes, and what was erased stays erased.
 let durable=true;
 function sweep(){
  const known=new Set(erased().map(r=>r.id)),beside=readSidecar(),more=beside.rows.map(r=>r.id).filter(id=>!known.has(id)||live(id)||binned(id)),kept=id=>live(id)||binned(id);
  if(more.length)tx(()=>{more.forEach(forget);return {ok:true};});
  q('INSERT OR IGNORE INTO memory_ids SELECT id,1,NULL FROM memories').run();q('INSERT OR IGNORE INTO memory_ids SELECT id,1,NULL FROM memory_bin').run();
  const over=q('SELECT id FROM memory_bin WHERE gone<=?').all(iso()).map(r=>r.id);
  // An older JARVIS deletes for good and tells nobody: its memory is simply no longer there.
  const lost=q('SELECT id FROM memory_ids WHERE parent IS NULL UNION SELECT memory FROM memory_versions').all().map(r=>r.id).filter(id=>!kept(id));
  const go=[...new Set([...over,...lost].flatMap(family))],beyond=known.size>0&&[...known].some(id=>!beside.rows.some(r=>r.id===id));
  durable=beside.state!=='blocked'&&(!go.length&&!beyond&&beside.state!=='damaged'||promise(go));
  if(go.length&&durable)tx(()=>{go.forEach(forget);return {ok:true};});
 }
 sweep();

 const revisionOf=r=>sign([r.id,r.kind,r.text,r.status,r.updated,q('SELECT rev FROM memory_ids WHERE id=?').get(r.id)?.rev||1]);
 const shown=(r,pt)=>{const p=privacy(r.text);return {id:r.id,revision:revisionOf(r),text:r.text,type:r.kind,status:r.status,created:r.created,updated:r.updated,versions:last(r.id)?.version||1,sensitive:p.length>0,private:p,source:sourceOf(r.source,r.created,pt)};};
 const twin=(text,id='')=>q('SELECT id FROM memories WHERE hash=? AND id<>?').get(fingerprint(text),id);
 const touching=(rows,text,decisions,pt)=>[...rows.filter(r=>clash(text,r.text)).map(r=>{const s=shown(r,pt);return {kind:r.status==='approved'?'memory':'proposal',id:r.id,revision:s.revision,text:r.text,type:r.kind,sensitive:s.sensitive,source:s.source};}),
  ...decisions.filter(d=>clash(text,d.decision)).map(d=>({kind:'decision',id:d.id,revision:sign([d.id,d.decision,d.state]),text:d.decision,type:null,sensitive:!!d.sensitive,source:{kind:'decision',id:d.id,label:pt?'Decisão':'Decision',date:d.decided||d.recorded||null}}))];
 // What holds from now on without having been a proposal: written, corrected or brought back
 // by hand. If it is private or may contradict something, the Mac asks, and the answer is good
 // only while the text and what it touches stay the same (`sign`).
 function takes(text,kind,id,{decisions=[],pt=false,dry=false,expect}={},write){
  const p=privacy(text),against=touching(q("SELECT * FROM memories WHERE status='approved' AND id<>? ORDER BY created,rowid").all(id),text,decisions,pt),ask=p.length>0||against.length>0;
  const signed=sign([id,text,kind,p,against.map(a=>[a.id,a.revision])]);
  if(dry)return {ok:true,ask,sign:signed,plan:{items:[{text,private:p}],replaces:[],keeps:against}};
  return expect!==undefined&&expect!==signed||expect===undefined&&ask?fail('stale',against.length?'contradiction':'changed'):write();
 }
 const either=(o,fn)=>o?.dry?fn():tx(fn);
 // One proposal as he sees it. `revision` covers his text and every text it is set against,
 // so an answer is good for exactly what was on the screen.
 function view(p,{text=p.text,decisions=[],pt=false}={}){
  const older=q("SELECT * FROM memories WHERE id<>? AND (status='approved' OR created<? OR created=? AND rowid<(SELECT rowid FROM memories WHERE id=?)) ORDER BY status,created,rowid").all(p.id,p.created,p.created,p.id);
  const against=touching(older,text,decisions,pt);
  const hidden=[...new Set([...privacy(p.text),...privacy(text)])],revision=sign([revisionOf(p),text,against.map(a=>[a.id,a.revision])]),source=sourceOf(p.source,p.created,pt);
  const reasons=[...(against.length?['contradiction']:[]),...hidden],alone=reasons.length>0;
  const actions=against.length?[...(against.some(a=>a.kind==='decision')?[]:['replace']),'both','keep','later']:['approve','reject','later'];
  return {id:p.id,revision,from:'memory',op:'add',...(alone?{kind:reasons[0]}:{}),type:p.kind,text,
   before:against[0]||null,after:{id:p.id,revision,text,source},against,sensitive:hidden.length>0||against.some(a=>a.sensitive),private:hidden,
   why:reasons[0]||(p.source==='memory-agent'?'proposed':'said'),reasons,source,actions};
 }
 const queue=()=>{const at=iso();return q("SELECT m.*,l.until FROM memories m LEFT JOIN memory_later l ON l.id=m.id WHERE m.status='pending' ORDER BY m.created,m.rowid").all().map(r=>({...r,off:!!r.until&&r.until>at}));};
 // At most 12 at a time, the oldest first, in one of two places each.
 function page(o={}){
  const all=queue(),open=all.filter(r=>!r.off),rows=open.slice(0,LIMIT).map(r=>view(r,o)),plain=rows.filter(r=>!r.reasons.length);
  return {decide:rows.filter(r=>r.reasons.length),memory:plain,bulk:plain.map(r=>r.id),waiting:open.length-rows.length,postponed:all.length-open.length};
 }
 const waiting=()=>queue().filter(r=>!r.off).length;
 const gone=id=>binned(id)?fail('stale','in-bin'):live(id)?fail('stale','already-settled'):fail('not-found');

 // His answer to one proposal. With `dry` it only says whether it may go on and whether the
 // Mac must ask; the same checks run again inside the transaction that writes.
 function settle(p={},{decisions=[],pt=false,until=null,dry=false}={}){
  const run=()=>{
   const r=live(p.id);if(r?.status!=='pending')return gone(p.id);
   const o={decisions,pt},first=view(r,o);let seen=first,text=r.text;
   if(p.type!==undefined&&!types.includes(p.type))return fail('invalid');
   if(p.text!==undefined){
    text=cleanText(p.text);if(!text)return fail('invalid');
    if(text!==r.text){
     if(twin(text,r.id))return fail('invalid','duplicate');
     const next=view(r,{...o,text});
     if(p.revision===next.revision)seen=next;
     // The corrected text meets something that was not on the screen: he sees it first.
     else if(p.revision===first.revision&&next.against.some(a=>!first.against.some(b=>b.id===a.id)))return fail('stale','contradiction',{row:next});
     seen={...seen,private:next.private};
    }
   }
   if(p.revision!==seen.revision)return fail('stale','changed',{row:first});
   if(!seen.actions.includes(p.choice))return fail('invalid');
   const kind=p.type||r.kind,yes=['approve','both','replace'].includes(p.choice),old=p.choice==='replace'?seen.against:[];
   if(dry)return {ok:true,ask:yes&&(seen.private.length>0||seen.against.length>0),plan:{items:[{text,private:seen.private}],replaces:old,keeps:p.choice==='both'?seen.against:[]}};
   if(p.choice==='later'){if(!until)return fail('invalid');q('INSERT INTO memory_later VALUES(?,?) ON CONFLICT(id) DO UPDATE SET until=excluded.until').run(r.id,until);bump(r.id);return {ok:true,choice:p.choice,row:null};}
   if(!yes){toBin(r);return {ok:true,choice:p.choice,row:null};}
   const main=old.find(a=>a.kind==='memory');
   for(const a of old)if(a!==main)toBin(live(a.id));
   if(!main){change(r,{text,kind,status:'approved'});return {ok:true,choice:p.choice,row:shown(live(r.id),pt)};}
   // The memory that was there takes the new text, and its old text becomes a version of it.
   q('DELETE FROM memories WHERE id=?').run(r.id);q('DELETE FROM memory_versions WHERE memory=?').run(r.id);q('DELETE FROM memory_later WHERE id=?').run(r.id);
   q('UPDATE memory_ids SET parent=? WHERE id=?').run(main.id,r.id);
   change(live(main.id),{text,kind,source:text===r.text?r.source:'edited'});
   return {ok:true,choice:p.choice,row:shown(live(main.id),pt)};
  };
  return dry?run():tx(run);
 }
 // "Approve all": every item is checked again, and one that fails stops them all.
 function settleBulk(items,{decisions=[],pt=false,dry=false}={}){
  if(!Array.isArray(items)||!items.length||items.length>LIMIT||new Set(items.map(i=>i?.id)).size!==items.length)return fail('invalid');
  const run=()=>{
   const now_=page({decisions,pt}),refused=[],rows=[];
   for(const i of items){
    const no=(error,why)=>refused.push({id:String(i?.id||''),error,...(why?{why}:{})}),r=live(i?.id),ok=now_.memory.find(x=>x.id===i.id),alone=now_.decide.find(x=>x.id===i.id);
    if(r?.status!=='pending'){const g=gone(i?.id);no(g.error,g.why);}
    else if(alone)no('refused',alone.reasons[0]==='contradiction'?'contradiction':'sensitive');
    else if(!ok)no('refused','not-shown');
    else if(ok.revision!==i.revision)no('stale','changed');
    else rows.push(r);
   }
   if(refused.length)return fail(refused.some(r=>r.error==='refused')?'refused':'stale',refused[0].why,{refused});
   if(dry)return {ok:true,plan:{items:rows.map(r=>({text:r.text,private:[]})),replaces:[],keeps:[]}};
   for(const r of rows)change(r,{status:'approved'});
   return {ok:true,done:rows.map(r=>r.id)};
  };
  return dry?run():tx(run);
 }
 // The one shown on the screen, or the reason why not.
 function same(r,p){return !r?fail('not-found'):revisionOf(r)!==p.revision?fail('stale','changed'):null;}
 function insert({text:raw,kind},status,source){
  const text=cleanText(raw);
  if(!types.includes(kind)||!text)return fail('invalid');
  const hash=fingerprint(text);
  if(twin(text))return fail('duplicate');
  if(q('SELECT count(*) AS n FROM memories').get().n>=max)return fail('limit');
  const at=iso(),id=crypto.randomUUID();
  q('INSERT INTO memories(id,kind,text,hash,status,source,created,updated) VALUES(?,?,?,?,?,?,?,?)').run(id,kind,text,hash,status,source,at,at);seen(id);
  return {ok:true,id};
 }
 const add=(p={},o={})=>either(o,()=>{
  const text=cleanText(p.text);if(!text||!types.includes(p.type))return fail('invalid');
  if(twin(text))return fail('duplicate');
  return takes(text,p.type,'',o,()=>insert({text,kind:p.type},'approved','manual'));
 });
 const edit=(p={},o={})=>either(o,()=>{
  const r=live(p.id),no=same(r,p);if(no)return no;
  const text=cleanText(p.text),kind=p.type??r.kind;
  if(r.status!=='approved'||!text||!types.includes(kind))return fail('invalid');
  if(twin(text,r.id))return fail('invalid','duplicate');
  const write=()=>{change(r,{text,kind});return {ok:true,row:shown(live(r.id),o.pt)};};
  // Only its category changes: the text already holds.
  return text===r.text?o.dry?{ok:true,ask:false}:write():takes(text,kind,r.id,o,write);
 });
 const remove=(p={})=>tx(()=>{const r=live(p.id),no=same(r,p);if(no)return no;toBin(r);return {ok:true};});
 const unbin=(p={},o={})=>either(o,()=>{
  const r=binned(p.id),no=same(r,p);if(no)return no;
  if(r.gone<=iso())return fail('stale','expired');
  if(twin(r.text,r.id))return fail('invalid','duplicate');
  if(q('SELECT count(*) AS n FROM memories').get().n>=max)return fail('invalid','limit');
  const write=()=>{
   q('INSERT INTO memories(id,kind,text,hash,status,source,created,updated) VALUES(?,?,?,?,?,?,?,?)').run(r.id,r.kind,r.text,r.hash,r.status,r.source,r.created,r.updated);
   q('DELETE FROM memory_bin WHERE id=?').run(r.id);bump(r.id);return {ok:true,row:shown(live(r.id),o.pt)};
  };
  // A proposal comes back as a proposal: it holds nothing until he approves it.
  return r.status==='pending'?o.dry?{ok:true,ask:false}:write():takes(r.text,r.kind,r.id,o,write);
 });
 const restore=(p={},o={})=>either(o,()=>{
  const r=live(p.id),no=same(r,p);if(no)return no;
  const v=q('SELECT * FROM memory_versions WHERE memory=? AND version=?').get(r.id,Number.isInteger(p.version)?p.version:-1);
  if(!v)return fail('not-found');
  if(v.text===r.text&&v.kind===r.kind)return fail('invalid');
  if(twin(v.text,r.id))return fail('invalid','duplicate');
  const write=()=>{change(r,{text:v.text,kind:v.kind,source:'restored'});return {ok:true,row:shown(live(r.id),o.pt)};};
  return r.status==='pending'?o.dry?{ok:true,ask:false}:write():takes(v.text,v.kind,r.id,o,write);
 });
 function history(id,pt){
  const r=live(id)||binned(id);if(!r)return fail('not-found');
  const rows=q('SELECT * FROM memory_versions WHERE memory=? ORDER BY version').all(r.id).map(v=>({...v})),end=rows.at(-1);
  if(!end||end.text!==r.text||end.kind!==r.kind)rows.push({version:(end?.version||0)+1,kind:r.kind,text:r.text,at:end?r.updated:r.created,author:authorOf(r),source:end?'edited':r.source});
  return {ok:true,id:r.id,revision:revisionOf(r),binned:!live(id),rows:rows.map((v,i)=>({version:v.version,text:v.text,type:v.kind,at:v.at,by:v.author,source:sourceOf(v.source,v.at,pt),current:i===rows.length-1})).reverse()};
 }
 const bin=pt=>q('SELECT * FROM memory_bin ORDER BY deleted DESC,id').all().map(r=>({...shown(r,pt),deletedAt:r.deleted,goneAt:r.gone}));
 const list=pt=>q('SELECT * FROM memories ORDER BY updated DESC,id').all().map(r=>shown(r,pt));
 function erase(p={},{dry=false,pt=false}={}){
  const r=live(p.id)||binned(p.id),no=same(r,p);if(no)return no;
  const left=copies(r.created);
  if(dry)return {ok:true,plan:{items:[{text:r.text,private:privacy(r.text)}],replaces:[],keeps:[],copies:left}};
  // The list first and the text after: if the list cannot be kept, nothing is erased.
  const ids=family(r.id);if(!promise(ids)){durable=false;return fail('unavailable','not-durable');}
  durable=true;tx(()=>{ids.forEach(forget);return {ok:true};});return {ok:true,copies:left};
 }
 // A suggestion he turned down does not come back while it is in the bin.
 const turnedDown=text=>!!q("SELECT 1 FROM memory_bin WHERE hash=? AND status='pending'").get(fingerprint(text));
 // Without the whole list no copy is opened: it could bring something back.
 function erasedIds(){const b=readSidecar();if(b.state==='blocked'||b.state==='damaged')throw Error('The list of erased memories cannot be read');return [...new Set([...erased(),...b.rows].map(r=>r.id))];}
 return {insert,page,waiting,settle,settleBulk,add,edit,remove,unbin,restore,history,bin,list,erase,sweep,turnedDown,erasedIds,erasure:()=>durable?'ok':'failed'};
}
module.exports={createLedger,cleanCopy,LIMIT,DAYS};
