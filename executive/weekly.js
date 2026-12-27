'use strict';
// When the weekly review is due: Sunday at 18:00 in Dublin unless he changes it. The hour is
// kept with its own time zone, so a trip or a change of the clocks does not move it.
// It joins the one clock of the app (reminder-scheduler.js) as a job, and uses no AI.
const ZONE='Europe/Dublin',HOLD=600000,DAY=86400000;
const formats=new Map();
function wall(at,zone){
 if(!formats.has(zone))formats.set(zone,new Intl.DateTimeFormat('en-CA',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}));
 const p=Object.fromEntries(formats.get(zone).formatToParts(new Date(at)).map(x=>[x.type,Number(x.value)]));
 return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);
}
// The moment at which the clocks of that zone show this time.
function moment(local,zone){let at=local;for(let i=0;i<3;i++)at+=local-wall(at,zone);return at;}
const midnight=(at,zone)=>Math.floor(wall(at,zone)/DAY)*DAY;
function around(now,{weekday,time,zone}){
 const [h,m]=time.split(':').map(Number),today=midnight(now,zone),back=(new Date(today).getUTCDay()-weekday+7)%7;
 const on=n=>moment(today+(n-back)*DAY+(h*60+m)*60000,zone);
 return on(0)<=now?{last:on(0),next:on(7)}:{last:on(-7),next:on(0)};
}
function week(now,zone){
 const today=midnight(now,zone),from=today-(new Date(today).getUTCDay()+6)%7*DAY,day=t=>new Date(t).toISOString().slice(0,10);
 return {from:day(from),to:day(from+6*DAY),zone};
}
function createWeekly(db,now=()=>Date.now()){
 db.exec('CREATE TABLE IF NOT EXISTS review_prefs(id INTEGER PRIMARY KEY CHECK(id=1), notice INTEGER NOT NULL, weekday INTEGER NOT NULL, time TEXT NOT NULL, zone TEXT NOT NULL, seen INTEGER NOT NULL)');
 db.prepare("INSERT OR IGNORE INTO review_prefs VALUES(1,1,0,'18:00',?,?)").run(ZONE,now());
 const read=()=>{const p=db.prepare('SELECT * FROM review_prefs WHERE id=1').get();return {notice:!!p.notice,weekday:p.weekday,time:p.time,zone:p.zone,seen:Number(p.seen)};};
 const seen=at=>db.prepare('UPDATE review_prefs SET seen=? WHERE id=1').run(at);
 const next=()=>around(now(),read()).next;
 function get(){const {seen:_,...p}=read();return {...p,next:new Date(next()).toISOString()};}
 function set(p){
  const o=read(),v={notice:p?.notice??o.notice,weekday:p?.weekday??o.weekday,time:p?.time??o.time};
  if(typeof v.notice!=='boolean'||!Number.isInteger(v.weekday)||v.weekday<0||v.weekday>6||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time))return {ok:false,error:'invalid'};
  // A new hour counts from now on; one that is already past does not ring late.
  db.prepare('UPDATE review_prefs SET notice=?,weekday=?,time=?,seen=? WHERE id=1').run(+v.notice,v.weekday,v.time,now());return {ok:true,schedule:get()};
 }
 // One notice a week at most, and none when there is nothing to review. If the Mac was off,
 // it comes once when JARVIS opens. While he records or is locked in, it waits.
 function job({waiting,notify}){
  let held=0;
  return {
   next(){const p=read();if(!p.notice)return null;const a=around(now(),p);return a.last>p.seen?Math.max(a.last,held):a.next;},
   tick(){
    const p=read(),{last}=around(now(),p);if(!p.notice||last<=p.seen||now()<held)return;
    const n=waiting();
    // The number only: a memory never shows on a locked screen.
    if(!n||notify({title:'JARVIS',body:'Weekly review: '+(n===1?'1 memory waits':n+' memories wait')+' for your answer.'}))seen(last);
    else held=now()+HOLD;
   }
  };
 }
 return {get,set,job,next:()=>new Date(next()).toISOString(),week:()=>week(now(),read().zone)};
}
module.exports={createWeekly,around,week,moment,ZONE};
