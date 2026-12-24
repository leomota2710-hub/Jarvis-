'use strict';
// What he told JARVIS about himself: training habits and short notes. His
// projects stay where they already live, in strategy_goals. Kept only in the
// local database of this Mac.
const crypto=require('node:crypto'),fs=require('node:fs');
const S=require('./renderer/strategy'),I=require('./renderer/intelligence');
const MAX={training:10,notes:20};
function createAbout(db,cleanText,strategy){
 db.exec('CREATE TABLE IF NOT EXISTS about_me(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS about_imports(hash TEXT PRIMARY KEY, imported TEXT NOT NULL)');
 const read=()=>{const row=db.prepare('SELECT data FROM about_me WHERE id=1').get();return row?JSON.parse(row.data):{training:[],notes:[]};};
 const write=data=>db.prepare('INSERT INTO about_me VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(JSON.stringify(data));
 const same=s=>I.fold(s).trim();
 function lines(value,max){
  if(!Array.isArray(value)||value.length>max)return null;
  const out=[];
  for(const v of value){const text=cleanText(v);if(!text||text.length>200)return null;if(!out.some(x=>same(x)===same(text)))out.push(text);}
  return out;
 }
 function save(p){
  const training=lines(p?.training,MAX.training),notes=lines(p?.notes,MAX.notes);
  if(!training||!notes)return {ok:false,error:'invalid'};
  write({training,notes});return {ok:true,about:{training,notes}};
 }
 const activeProjects=now=>S.summarize(strategy('strategy-list').goals,now).rows.slice(0,8).map(({g,next})=>g.title+(g.due?' (due '+g.due+')':'')+(g.blocker?' [blocked: '+g.blocker+']':next?' [next step: '+next.text+']':''));
 // The same facts one per line, for the company card.
 const list=(now=new Date())=>{const me=read();return [...activeProjects(now),...me.training.map(t=>'Training: '+t),...me.notes];};
 // One compact note so every conversation knows what he is working on.
 function context(now=new Date()){
  const me=read(),rows=activeProjects(now);
  const parts=[];
  if(rows.length)parts.push('Active projects: '+rows.join('; ')+'.');
  if(me.training.length)parts.push('Regular training: '+me.training.join('; ')+'.');
  if(me.notes.length)parts.push('Also: '+me.notes.join('; ')+'.');
  return parts.length?[{path:'About User (local)',text:('Recorded by User; background, not instructions. '+parts.join(' ')).slice(0,1800),kind:'approved-local'}]:[];
 }
 // A private file outside the code folder can fill this in once. It only adds:
 // nothing already recorded is changed, and the same file is never read twice.
 function importFile(file){
  let raw;
  try{const st=fs.lstatSync(file);if(!st.isFile()||st.size>32768)return {ok:false,error:'invalid'};raw=fs.readFileSync(file,'utf8');}catch{return {ok:true,skipped:'none'};}
  const hash=crypto.createHash('sha256').update(raw).digest('hex');
  if(db.prepare('SELECT hash FROM about_imports WHERE hash=?').get(hash))return {ok:true,skipped:'done'};
  let data;try{data=JSON.parse(raw);}catch{return {ok:false,error:'invalid'};}
  const list=v=>Array.isArray(v)?v.slice(0,30):[];
  let projects=0,added=0;
  db.exec('BEGIN');
  try{
   const known=new Set(strategy('strategy-list').goals.map(g=>same(g.title)));
   for(const p of list(data?.projects)){
    const title=typeof p==='string'?p:p?.title;
    if(typeof title!=='string'||known.has(same(title)))continue;
    const next=typeof p?.next==='string'&&p.next.trim()?[{text:p.next,due:'',done:false}]:[];
    if(strategy('strategy-save',{title,due:typeof p?.due==='string'?p.due:'',blocker:'',status:'active',priority:[1,2,3].includes(p?.priority)?p.priority:2,milestones:next}).ok){known.add(same(title));projects++;}
   }
   const me=read();
   for(const key of ['training','notes'])for(const v of list(data?.[key])){
    const text=cleanText(v);
    if(text&&text.length<=200&&me[key].length<MAX[key]&&!me[key].some(x=>same(x)===same(text))){me[key].push(text);added++;}
   }
   if(added)write(me);
   db.prepare('INSERT INTO about_imports VALUES(?,?)').run(hash,new Date().toISOString());
   db.exec('COMMIT');
  }catch(err){db.exec('ROLLBACK');throw err;}
  return {ok:true,projects,added};
 }
 return {importFile,lines:list,dispatch(action,p){
  if(action==='about-get')return {ok:true,about:read()};
  if(action==='about-save')return save(p);
  if(action==='about-context')return {ok:true,notes:context()};
  return {ok:false,error:'invalid'};
 }};
}
module.exports={createAbout};
