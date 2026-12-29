'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const B=require('./renderer/brain'),I=require('./renderer/intelligence'),R=require('./renderer/reflection');
const Backup=require('./memory-backup'),Sealed=require('./memory-sealed');
const {createLedger,cleanCopy}=require('./executive/ledger'),{createWeekly}=require('./executive/weekly');
const TYPES=['personal','episodic','strategic','operational','reflective'];
const MAX=600;
function cleanText(value){
 if(typeof value!=='string')return null;
 const s=value.trim().replace(/\s+/g,' ');
 if(s.length<4||s.length>600||B.redactSecrets(s)!==s||
 /\b(?:password|senha|api[ _-]?key|chave[ _-]?api|private[ _-]?key|secret|segredo|access[ _-]?token|token|seed phrase|frase[ _-]?semente|cvv|pin)\b/i.test(s))return null;
 return s;
}
function fingerprint(s){return crypto.createHash('sha256').update(I.fold(s).replace(/[.!?]+$/,'').trim()).digest('hex');}
function candidate(text){
 if(typeof text!=='string'||text.length>600||/[?\n]/.test(text))return null;
 const s=cleanText(text);if(!s)return null;
 const plain=I.fold(s.replace(/^(?:jarvis[,:]?\s*)/i,''));
 const rules=[
 ['strategic',/^(?:meu objetivo (?:e|para)|minha meta (?:e|para)|pretendo |planejo |i plan to |my goal is |my target is )/],
 ['reflective',/^(?:aprendi que |percebi que |decidi que |i learned that |i realised that |i decided that )/],
 ['operational',/^(?:a partir de agora |minha rotina |meu horario |i work |from now on |my routine )/],
 ['episodic',/^(?:conclui |terminei |completei |hoje eu |i completed |i finished )/],
 ['personal',/^(?:prefiro |eu prefiro |gosto de |nao gosto de |i prefer |i like |i dislike |lembre que |lembre-se de que |remember that )/]
 ];
 const hit=rules.find(([_,re])=>re.test(plain));return hit?{kind:hit[0],text:s}:null;
}
function createStore(dir,now=()=>new Date(),secureStorage=null){
 // Electron bundles Node 22+. Lazy require, so unsupported installs keep the
 // previous vault functionality; never fall back to writing unprotected files.
 const {DatabaseSync}=require('node:sqlite');
 const folder=path.join(dir,'mnemosyne');fs.mkdirSync(folder,{mode:0o700,recursive:true});
 if(!fs.lstatSync(folder).isDirectory()||fs.lstatSync(folder).isSymbolicLink())throw Error('Unsafe storage directory');
 fs.chmodSync(folder,0o700);
 const file=path.join(folder,'memory-v1.sqlite');
 if(fs.existsSync(file)&&(!fs.lstatSync(file).isFile()||fs.lstatSync(file).isSymbolicLink()))throw Error('Unsafe storage file');
 // Exclusive creation avoids a permissive initial mode.
 if(!fs.existsSync(file)){const fd=fs.openSync(file,'wx',0o600);fs.closeSync(fd);}
 fs.chmodSync(file,0o600);
 const db=new DatabaseSync(file);
 // Safety copy before any schema statement or write of this session, then one
 // per day while the app stays open. A failed copy never blocks the memory.
 const backupFolder=path.join(folder,'backups');
 let backupDay='',backupError=false,lastBackupAttempt=0,ledger=null;
 function safetyCopy(){
  const at=now(),day=Backup.dayKey(at);
  if(day===backupDay)return;
  if(backupError&&Date.now()-lastBackupAttempt<60000)return;
  lastBackupAttempt=Date.now();
  try{ledger?.sweep();}catch{} // the bin first, so that the new copy holds nothing past its 30 days
  try{if(secureStorage)Sealed.backupDaily(db,backupFolder,secureStorage,at);else Backup.backupDaily(db,backupFolder,at);backupDay=day;backupError=false;}catch{backupError=true;}
 }
 function backupStatus(){
  const legacy=Backup.listBackups(backupFolder),sealed=secureStorage?Sealed.list(backupFolder):[],all=secureStorage?sealed:legacy,last=all.at(-1);
  return {ok:true,count:all.length,last:last?last.slice(7,17):null,failed:backupError,...(secureStorage?{encrypted:true,legacyCount:legacy.length,files:sealed}: {})};
 }
 safetyCopy();
 db.exec(`PRAGMA journal_mode=DELETE; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS memories(id TEXT PRIMARY KEY, kind TEXT NOT NULL, text TEXT NOT NULL,
 hash TEXT UNIQUE NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','approved')), source TEXT NOT NULL,
 created TEXT NOT NULL, updated TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS memories_status ON memories(status,updated);
 CREATE TABLE IF NOT EXISTS preferences(id INTEGER PRIMARY KEY CHECK(id=1), learn INTEGER NOT NULL, context INTEGER NOT NULL);
 INSERT OR IGNORE INTO preferences VALUES(1,0,1);
 CREATE TABLE IF NOT EXISTS reflections(date TEXT PRIMARY KEY, snapshot TEXT NOT NULL, learning TEXT NOT NULL DEFAULT '', nextStep TEXT NOT NULL DEFAULT '');`);
 // How many old copies may still hold a memory created then. They are never rewritten.
 const copies=created=>{const day=Backup.dayKey(new Date(created)),since=l=>l.filter(n=>n.slice(7,17)>=day).length;return {encrypted:since(Sealed.list(backupFolder)),legacy:since(Backup.listBackups(backupFolder))};};
 ledger=createLedger(db,{cleanText,fingerprint,types:TYPES,max:MAX,folder,now,copies});
 const weekly=createWeekly(db,()=>+now());
 const strategy=require('./strategy-store').createStrategy(db,cleanText);
 const reminders=require('./reminder-store').createReminders(db);
 const about=require('./about-store').createAbout(db,cleanText,strategy);
 const prefs=()=>{const p=db.prepare('SELECT learn, context FROM preferences WHERE id=1').get();return {learn:!!p.learn,context:!!p.context};};
 // The company card reuses the projects and training he already recorded.
 let core;
 const company=require('./company-store').createCompany(db,cleanText,{allowed:()=>prefs().context,projects:()=>about.lines(),paidHold:p=>core&&typeof core.paidHold==='function'?core.paidHold(p):null,inFlight:()=>core?.guard?core.guard.inFlight():0},now);
 core=require('./agent-core-store').createAgentCore(db,cleanText,company);
 const list=()=>db.prepare('SELECT id,kind,text,status,source,created,updated FROM memories ORDER BY updated DESC,id').all();
 const fail=(error)=>({ok:false,error});
 const put=(payload,status,source)=>ledger.insert(payload||{},status,source);
 function retrieve(query,maxChars){
  if(!prefs().context||typeof query!=='string')return [];
  const tokens=I.expandTokens([...new Set(I.tokenize(query.slice(0,2000)))].slice(0,24)).slice(0,40);
  if(!tokens.length)return [];
  const rows=list().filter(r=>r.status==='approved').map(r=>{
    const note={path:'Mnemosyne/'+r.id,text:r.text};
    return {r,score:I.scoreNote(note,tokens)};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.r.updated.localeCompare(a.r.updated));
  let used=0;const out=[],cap=Math.min(3000,Math.max(0,Number(maxChars)||2400));
  for(const {r} of rows.slice(0,5)){
    const text='User approved · '+r.kind+' · updated '+r.updated.slice(0,10)+'\n'+r.text;
    if(used+text.length>cap)break;used+=text.length;
    out.push({path:'Mnemosyne (local)/'+r.kind+'/'+r.id,text,kind:'approved-local'});
  }
  return out;
 }
 function retrieveRecall(query,maxChars){
  const empty={notes:[],ambiguous:false,total:0};
  if(!prefs().context||typeof query!=='string'||I.profileRecall(query))return empty;
  const rows=list().filter(r=>r.status==='approved').map((r,i)=>({r,note:{path:'local/'+i,text:r.text,local:true}}));
  const chosen=I.recallSelect(rows.map(x=>x.note),query,5);
  if(chosen.ambiguous)return {notes:[],ambiguous:true,total:chosen.total};
  const byPath=new Map(rows.map(x=>[x.note.path,x.r]));
  let used=0;const out=[],cap=Math.min(3000,Math.max(0,Number(maxChars)||2400));
  for(const {n} of chosen.rows){
    const r=byPath.get(n.path);if(!r)continue;
    const text='User approved · '+r.kind+' · updated '+r.updated.slice(0,10)+'\n'+r.text;
    if(used+text.length>cap)break;used+=text.length;
    out.push({path:'Mnemosyne (local)/'+r.kind+'/'+r.id,text,kind:'approved-local'});
  }
  return {notes:out,ambiguous:false,total:chosen.total};
 }
 function dispatch(action,payload){
  safetyCopy();
  if(action==='backup-status')return backupStatus();
  if(typeof action==='string'&&action.startsWith('core-'))return core(action,payload);
  if(typeof action==='string'&&action.startsWith('company-'))return company.dispatch(action,payload);
  if(typeof action==='string'&&action.startsWith('reminder-'))return reminders.dispatch(action,payload);
  if(typeof action==='string'&&action.startsWith('about-')){
   if(action==='about-context'&&!prefs().context)return {ok:true,notes:[]};
   return about.dispatch(action,payload);
  }
  if(typeof action==='string'&&action.startsWith('strategy-')){
   if(action==='strategy-context'&&!prefs().context)return {ok:true,notes:[]};
   return strategy(action,payload);
  }
  if(action==='reflection-list')return {ok:true,rows:db.prepare('SELECT * FROM reflections ORDER BY date DESC').all().map(r=>({...r,snapshot:JSON.parse(r.snapshot)}))};
  if(action==='reflection-save'){
   const snapshot=R.validateSnapshot(payload?.snapshot);if(!snapshot)return fail('invalid');
   const old=db.prepare('SELECT * FROM reflections WHERE date=?').get(snapshot.date);
   if(old&&payload.auto===true)return {ok:true,skipped:true};
   if(!old&&db.prepare('SELECT count(*) AS n FROM reflections').get().n>=366)return fail('limit');
   const field=(k)=>payload[k]===undefined?old?.[k]||'':payload[k]===''?'':cleanText(payload[k]);
   const learning=field('learning'),nextStep=field('nextStep');
   if(learning===null||nextStep===null)return fail('invalid');
   db.prepare('INSERT INTO reflections(date,snapshot,learning,nextStep) VALUES(?,?,?,?) ON CONFLICT(date) DO UPDATE SET snapshot=excluded.snapshot,learning=excluded.learning,nextStep=excluded.nextStep').run(snapshot.date,JSON.stringify(snapshot),learning,nextStep);
   return {ok:true};
  }
  if(action==='reflection-remove'){return db.prepare('DELETE FROM reflections WHERE date=?').run(String(payload?.date||'')).changes?{ok:true}:fail('not-found');}
  if(action==='list')return {ok:true,rows:list(),prefs:prefs()};
  if(action==='preferences'){if(typeof payload?.learn!=='boolean'||typeof payload?.context!=='boolean')return fail('invalid');db.prepare('UPDATE preferences SET learn=?,context=? WHERE id=1').run(+payload.learn,+payload.context);return {ok:true};}
  if(action==='suggest'){if(!prefs().learn)return {ok:true,skipped:true};const r=candidate(payload?.text);return r&&!ledger.turnedDown(r.text)?put(r,'pending','user statement'):{ok:true,skipped:true};}
  // Adding, correcting, approving and removing are in executive/index.js, which asks for a person.
  if(action==='retrieve')return {ok:true,notes:retrieve(payload?.query,payload?.maxChars)};
  if(action==='retrieve-recall'){const got=retrieveRecall(payload?.query,payload?.maxChars);return {ok:true,notes:got.notes,ambiguous:got.ambiguous===true,total:got.total};}
  return fail('invalid');
 }
 return {dispatch,reminders,about,company,get work(){return core.guard;},ledger,weekly,exportData:()=>Backup.exportData(db,now()),recoverCopy:(file,destination)=>Sealed.recoverCopy(backupFolder,file,destination,secureStorage,file=>cleanCopy(file,ledger.erasedIds())),close:()=>db.close()};
}
module.exports={createStore,candidate,cleanText,TYPES};
