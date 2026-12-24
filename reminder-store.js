'use strict';
// Reminders in the local SQLite database, beside goals and reflections, so the
// daily backup and the export cover them. Nothing is deleted: a finished or
// cancelled reminder keeps its row with that state.
const crypto=require('node:crypto');
const Brain=require('./renderer/brain'),R=require('./renderer/reminders');
const MAX_OPEN=200,YEARS=5*366*86400000;
const pad=n=>String(n).padStart(2,'0');
function createReminders(db){
 db.exec(`CREATE TABLE IF NOT EXISTS reminders(id TEXT PRIMARY KEY, text TEXT NOT NULL, due INTEGER NOT NULL, wall TEXT NOT NULL,
 weekday INTEGER NOT NULL, repeat TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('open','done','cancelled')),
 fired INTEGER, firedDue INTEGER, created TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS reminders_open ON reminders(state,due);`);
 const fail=error=>({ok:false,error});
 const get=id=>db.prepare("SELECT * FROM reminders WHERE id=? AND state='open'").get(String(id||''));
 const open=()=>db.prepare("SELECT * FROM reminders WHERE state='open' ORDER BY due,rowid").all();
 // A one-off that already rang waits for an answer and is not due again.
 const waiting=r=>r.repeat==='none'&&r.fired!==null;
 const view=r=>({id:r.id,text:r.text,due:r.due,repeat:r.repeat});
 // What rang: "due" here is the moment it was meant to ring.
 const rang=r=>({id:r.id,text:r.text,due:r.firedDue,repeat:r.repeat,fired:r.fired});
 function add(p,now=Date.now()){
  const text=typeof p?.text==='string'?Brain.redactSecrets(p.text.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim()).slice(0,R.MAX_TEXT):'';
  const repeat=p?.repeat||'none',due=p?.due;
  if(!text||!R.REPEATS.includes(repeat)||!Number.isSafeInteger(due))return fail('invalid');
  if(due<now-60000)return fail('past');
  if(due>now+YEARS)return fail('invalid');
  if(open().length>=MAX_OPEN)return fail('limit');
  const d=new Date(due),id=crypto.randomUUID();
  // The same request can arrive twice, by voice and by text.
  const same=open().find(r=>!waiting(r)&&r.text===text&&r.due===due&&r.repeat===repeat);
  if(same)return {ok:true,reminder:view(same),existing:true};
  db.prepare('INSERT INTO reminders(id,text,due,wall,weekday,repeat,state,fired,firedDue,created) VALUES(?,?,?,?,?,?,?,NULL,NULL,?)')
   .run(id,text,due,pad(d.getHours())+':'+pad(d.getMinutes()),d.getDay(),repeat,'open',new Date(now).toISOString());
  return {ok:true,reminder:view(get(id))};
 }
 function list(){
  const rows=open();
  return {ok:true,upcoming:rows.filter(r=>!waiting(r)).map(view),ringing:rows.filter(r=>r.fired!==null).map(rang)};
 }
 // Answering a repeating reminder only silences this time; it stays scheduled.
 function done(p){
  const r=get(p?.id);
  if(!r||r.fired===null)return fail('not-found');
  if(r.repeat==='none')db.prepare("UPDATE reminders SET state='done' WHERE id=?").run(r.id);
  else db.prepare('UPDATE reminders SET fired=NULL,firedDue=NULL WHERE id=?').run(r.id);
  return {ok:true};
 }
 function snooze(p,now=Date.now()){
  const r=get(p?.id),minutes=p?.minutes;
  if(!r||r.fired===null)return fail('not-found');
  if(!Number.isInteger(minutes)||minutes<1||minutes>720)return fail('invalid');
  const added=add({text:r.text,due:now+minutes*60000},now);
  return added.ok?(done(p),added):added;
 }
 function cancel(p){
  const ids=Array.isArray(p?.ids)?p.ids.slice(0,MAX_OPEN):[];
  let n=0;
  for(const id of ids)n+=Number(db.prepare("UPDATE reminders SET state='cancelled' WHERE id=? AND state='open'").run(String(id)).changes);
  return n?{ok:true,count:n}:fail('not-found');
 }
 // Marks what is due as ringing, moves repeating ones to their next time and
 // returns what rang. Each occurrence is returned once, even after a restart.
 function ring(now=Date.now()){
  const out=[];
  for(const r of open()){
   if(r.due>now||waiting(r))continue;
   const next=r.repeat==='none'?r.due:R.nextRepeat({at:r.wall,repeat:r.repeat,weekday:r.weekday},new Date(now));
   db.prepare('UPDATE reminders SET fired=?,firedDue=?,due=? WHERE id=?').run(now,r.due,next,r.id);
   out.push(rang(get(r.id)));
  }
  return out;
 }
 const nextDue=()=>open().find(r=>!waiting(r))?.due??null;
 function dispatch(action,p){
  switch(action){
   case 'reminder-list':return list();
   case 'reminder-add':return add(p);
   case 'reminder-done':return done(p);
   case 'reminder-snooze':return snooze(p);
   case 'reminder-cancel':return cancel(p);
   default:return fail('invalid');
  }
 }
 return {dispatch,add,list,done,snooze,cancel,ring,nextDue};
}
module.exports={createReminders,MAX_OPEN};
