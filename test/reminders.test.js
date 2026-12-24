'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const R=require('../renderer/reminders'),I=require('../renderer/intents'),IB=require('../renderer/intentbrain');
const M=require('../mnemonic-store'),{createScheduler}=require('../reminder-scheduler'),{createNotifier}=require('../mac-notify');
const now=new Date(2026,11,24,10,0); // a Thursday
const T=(...a)=>new Date(2026,...a).getTime();
const ok=(text,what,due,repeat='none')=>assert.deepEqual(R.parse(text,now),{text:what,due,repeat},text);
// English
ok('remind me to call mum at 5pm','call mum',T(11,24,17));
ok('remind me tomorrow at 9 to call the bank','call the bank',T(11,25,9));
ok('remind me tomorrow to call John at 5pm','call John',T(11,25,17));
ok('remind me in 2 hours and 15 minutes to eat','eat',T(11,24,12,15));
ok('remind me on december 28 at noon to rest','rest',T(11,28,12));
ok('set a reminder for 17:30 to buy milk','buy milk',T(11,24,17,30));
ok('remind me every weekday at 9:15 to stand up','stand up',T(11,25,9,15),'weekdays');
ok('remind me every day at 8 to take vitamins','take vitamins',T(11,25,8),'daily');
ok('remind me about the meeting at half past three','the meeting',T(11,24,15,30));
ok('remind me at 5 to stretch','stretch',T(11,24,17)); // the afternoon still to come
// Portuguese
ok('me lembre de pagar a conta amanhã às 9h','pagar a conta',T(11,25,9));
ok('me lembra amanhã às 9 de ligar para o João','ligar para o João',T(11,25,9));
ok('me lembre toda segunda às 7 de treinar','treinar',T(11,28,7),'weekly');
ok('me lembre dia 28 às 14h30 de ir ao médico','ir ao médico',T(11,28,14,30));
ok('me lembre de tomar remédio todos os dias às 8 da noite','tomar remédio',T(11,24,20),'daily');
ok('me lembre daqui a uma hora e meia de sair','sair',T(11,24,11,30));
// Words inside the task are never taken for the time.
assert.deepEqual(R.parse('remind me to call about the 7pm meeting',now),{ask:'time',text:'call about the 7pm meeting',slots:{}});
assert.equal(R.parse('remind me today at 9am to train',now).ask,'future');
assert.equal(R.parse('remind me at 5pm',now).ask,'text');
// Questions, notes and seconds are not reminders.
for(const t of ['remind me what we decided','remember to call Alex tomorrow','remember that I like tea','remind me in 30 seconds to blink','what is a reminder?'])assert.equal(R.parse(t,now),null,t);
assert.equal(R.parse('remember to call Alex tomorrow at 5pm',now).due,T(11,25,17));
// The question and its answer
const draft=I.parseIntent('remind me tomorrow to train',now);
assert.equal(draft.reason,'reminder-time');assert.match(I.deniedLine(draft),/time/);
for(const [answer,due] of [['9',T(11,25,9)],['at 7pm',T(11,25,19)],['às 6h',T(11,25,6)],['10 minutes',T(11,24,10,10)]])
 assert.equal(I.parsePendingReply(answer,{kind:'reminder',draft:draft.draft},now)?.due,due,answer);
assert.equal(I.parsePendingReply('what is the news',{kind:'reminder',draft:draft.draft},now),null);
assert.equal(I.parsePendingReply('cancel',{kind:'reminder',draft:draft.draft},now),null);
const blank=I.parsePendingReply('call Ana',{kind:'reminder',draft:R.parse('remind me at 5pm',now)},now);
assert.equal(blank.text,'call Ana');assert.equal(blank.due,T(11,24,17));
// Intents
assert.equal(I.parseIntent('remind me at 5pm to send an email to Bob',now).type,'reminder');
assert.equal(I.parseIntent('show my reminders').type,'list-reminders');
assert.equal(I.parseIntent('cancela o lembrete de ligar pro banco').query,'ligar pro banco');
assert.equal(I.requiresConfirmation(I.parseIntent('delete reminder 2')),true);
assert.equal(I.parseIntent('snooze for 5 minutes').minutes,5);
assert.equal(I.parseIntent('delete the downloads folder').reason,'delete');
assert.equal(R.find([{text:'Call the bank'},{text:'Buy milk'}],'2')[0].text,'Buy milk');
assert.equal(R.find([{text:'Ligar para o João'}],'joao').length,1);
// A model only words the time; the local parser decides it.
assert.equal(IB.parseBrainIntent({kind:'reminder',text:'call Ana',when:'every day at 08:00'}).repeat,'daily');
assert.equal(IB.parseBrainIntent({kind:'reminder',text:'call Ana',when:'soon'}).type,'none');
// Repeats follow the wall clock
assert.equal(R.nextRepeat({at:'08:00',repeat:'weekdays'},new Date(2026,11,25,9)),T(11,28,8));
assert.equal(R.whenLabel({due:T(11,25,9),repeat:'none'},'pt',now),'amanhã às 09:00');

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reminders-'));let store;
(async()=>{try{
 store=M.createStore(dir);
 store.dispatch('add',{kind:'personal',text:'Example memory'});
 let s=store.reminders;const base=Date.now(),MIN=60000;
 assert.equal(s.add({text:'  Call\nthe bank ',due:base+10*MIN},base).reminder.text,'Call the bank');
 assert.equal(s.add({text:'Call the bank',due:base+10*MIN},base).existing,true);
 assert.equal(s.add({text:'x',due:base-5*MIN},base).error,'past');
 for(const bad of [{},{text:'x'},{text:'',due:base+MIN},{text:'x',due:base+MIN,repeat:'hourly'},{text:'x',due:'soon'}])assert.equal(s.add(bad,base).ok,false);
 assert.doesNotMatch(s.add({text:'use sk-ant-api03-'+'a'.repeat(40),due:base+500*MIN},base).reminder.text,/a{40}/);
 s.add({text:'Stretch',due:base+20*MIN,repeat:'daily'},base);
 assert.deepEqual(s.ring(base+9*MIN),[]);
 // Rings once, also after a restart, and keeps the time it was meant for.
 assert.equal(s.ring(base+11*MIN)[0].text,'Call the bank');assert.deepEqual(s.ring(base+12*MIN),[]);
 store.close();store=M.createStore(dir);s=store.reminders;
 assert.deepEqual(s.ring(base+13*MIN),[]);assert.equal(s.list().ringing.length,1);
 const again=s.snooze({id:s.list().ringing[0].id,minutes:10},base+13*MIN);
 assert.equal(again.reminder.due,base+23*MIN);assert.equal(s.list().ringing.length,0);
 // A daily one missed for days rings once and moves to its next time.
 const late=s.ring(base+3*1440*MIN).find(r=>r.text==='Stretch');
 assert.equal(late.due,base+20*MIN);assert.match(R.lateLabel(late,'en'),/^Was due /);
 const daily=s.list().upcoming.find(r=>r.text==='Stretch');assert.ok(daily.due>base+3*1440*MIN);
 assert.equal(s.done({id:daily.id}).ok,true);assert.ok(s.list().upcoming.some(r=>r.id===daily.id));
 assert.equal(s.cancel({ids:[daily.id]}).count,1);assert.equal(s.cancel({ids:[daily.id]}).ok,false);
 // Existing memory is untouched, and the export covers reminders.
 assert.equal(store.dispatch('list').rows[0].text,'Example memory');
 assert.ok(store.exportData().tables.reminders.length>=4);

 // Scheduler
 let clock=base,timer=null;const alerts=[],sent=[];
 const dir2=path.join(dir,'two');fs.mkdirSync(dir2);const other=M.createStore(dir2);
 const sch=createScheduler({reminders:()=>other.reminders,notify:n=>alerts.push(n),emit:r=>sent.push(r),now:()=>clock,
  setTimer:(fn,ms)=>(timer={ms,fn(){timer=null;fn();}}),clearTimer:()=>{timer=null;}});
 sch.check();assert.equal(timer,null,'no reminder, no timer');
 other.reminders.add({text:'Tea',due:base+90000},base);sch.arm();assert.equal(timer.ms,60000);
 clock=base+60000;timer.fn();assert.equal(alerts.length,0);assert.equal(timer.ms,30000);
 clock=base+90000;timer.fn();assert.deepEqual(alerts,[{title:'JARVIS',body:'Tea'}]);assert.equal(sent[0][0].text,'Tea');assert.equal(timer,null);
 for(let i=0;i<5;i++)other.reminders.add({text:'Item '+i,due:clock+1000+i},clock);
 clock+=3600000;sch.check();assert.equal(alerts.length,2);assert.match(alerts[1].body,/^5 reminders: /);
 sch.stop();other.close();

 // Notifications: click, refusal by macOS, text never becomes code
 const made=[],ran=[];let clicked=0;
 class Fake{constructor(o){this.o=o;this.h={};made.push(this);}on(k,f){this.h[k]=f;}show(){this.shown=true;}static isSupported(){return true;}}
 const notify=createNotifier({Notification:Fake,execFile:(f,a)=>ran.push([f,a]),platform:'darwin',onClick:()=>clicked++});
 assert.equal(notify({title:'JARVIS',body:'Tea'}),true);assert.ok(made[0].shown);made[0].h.click();assert.equal(clicked,1);assert.equal(ran.length,0);
 notify({title:'JARVIS',body:'" & do shell script "x'});made[1].h.failed();made[1].h.failed();
 assert.equal(ran.length,1);assert.equal(ran[0][0],'/usr/bin/osascript');assert.equal(ran[0][1].at(-1),'" & do shell script "x');
 assert.ok(!ran[0][1].slice(0,-1).some(x=>x.includes('shell')));
 console.log('reminders.test.js PASS: phrases, questions, storage, restart, repeats, scheduler and alerts');
}finally{store?.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1);});
