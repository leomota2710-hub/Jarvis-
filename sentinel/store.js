'use strict';
// What the Sentinel already told him and what he answered. No text of an event, an
// email or a health reading is written: a signal is known here only by a fingerprint.
// A file of its own, so the memory database is never touched. Kept for 30 days.
const path=require('node:path'),fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
const {KINDS}=require('./rules');
const KEEP=30*86400000;
const DEFAULTS={enabled:true,notices:true,limit:6,quietFrom:22,quietTo:7,topics:[],muted:[]};
function cleanPrefs(value,old=DEFAULTS){
 const p={...old,...(value&&typeof value==='object'?value:{})},hour=v=>Number.isInteger(v)&&v>=0&&v<=23;
 if(typeof p.enabled!=='boolean'||typeof p.notices!=='boolean'||!Number.isInteger(p.limit)||p.limit<0||p.limit>20||!hour(p.quietFrom)||!hour(p.quietTo)||!Array.isArray(p.topics)||!Array.isArray(p.muted))return null;
 const topics=[...new Set(p.topics.filter(t=>typeof t==='string').map(t=>t.replace(/\s+/g,' ').trim()).filter(t=>t.length>=2&&t.length<=40))].slice(0,12);
 return {enabled:p.enabled,notices:p.notices,limit:p.limit,quietFrom:p.quietFrom,quietTo:p.quietTo,topics,muted:KINDS.filter(k=>p.muted.includes(k))};
}
function createSentinelStore(folder){
 fs.mkdirSync(folder,{recursive:true,mode:0o700});
 const file=path.join(folder,'sentinel-v1.sqlite'),db=new DatabaseSync(file);
 try{fs.chmodSync(file,0o600);}catch{}
 db.exec(`CREATE TABLE IF NOT EXISTS signals(id TEXT PRIMARY KEY, kind TEXT NOT NULL, seen INTEGER NOT NULL, noticed INTEGER, answer TEXT);
 CREATE TABLE IF NOT EXISTS notices(at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS prefs(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);`);
 const mark=(id,kind,at)=>db.prepare('INSERT INTO signals(id,kind,seen) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen').run(id,kind,at);
 return {
  prefs(){try{return cleanPrefs(JSON.parse(db.prepare('SELECT data FROM prefs WHERE id=1').get()?.data||'{}'))||{...DEFAULTS};}catch{return {...DEFAULTS};}},
  setPrefs(value){const p=cleanPrefs(value,this.prefs());if(!p)return null;db.prepare('INSERT INTO prefs VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(JSON.stringify(p));return p;},
  get:id=>db.prepare('SELECT noticed,answer FROM signals WHERE id=?').get(id)||{noticed:null,answer:null},
  answer(id,kind,answer,at){mark(id,kind,at);db.prepare('UPDATE signals SET answer=? WHERE id=?').run(answer,id);},
  // One notice, whatever number of signals it speaks of.
  noticed(list,at){for(const s of list){mark(s.id,s.kind,at);db.prepare('UPDATE signals SET noticed=? WHERE id=?').run(at,s.id);}db.prepare('INSERT INTO notices VALUES(?)').run(at);},
  noticesSince:at=>db.prepare('SELECT count(*) AS n FROM notices WHERE at>=?').get(at).n,
  touch(ids,at){const q=db.prepare('UPDATE signals SET seen=? WHERE id=?');for(const id of ids)q.run(at,id);},
  prune(now){db.prepare('DELETE FROM signals WHERE seen<?').run(now-KEEP);db.prepare('DELETE FROM notices WHERE at<?').run(now-KEEP);},
  close:()=>db.close()
 };
}
module.exports={createSentinelStore,cleanPrefs,DEFAULTS,KEEP};
