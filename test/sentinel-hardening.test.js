'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Cal=require('../sentinel/ical'),Rules=require('../sentinel/rules'),View=require('../renderer/sentinel-view');
const {createSentinel}=require('../sentinel/engine');
const ics=events=>'BEGIN:VCALENDAR\n'+events.map(e=>'BEGIN:VEVENT\n'+e.join('\n')+'\nEND:VEVENT\n').join('')+'END:VCALENDAR';
test('all-day events use wall dates through Dublin daylight saving',()=>{
 const old=process.env.TZ;process.env.TZ='Europe/Dublin';
 try{
  const result=Cal.parse(ics([['UID:one','DTSTART;VALUE=DATE:20270328','SUMMARY:One day'],['UID:two','DTSTART;VALUE=DATE:20270327','RRULE:FREQ=DAILY;COUNT=3','SUMMARY:Repeat']]),{from:Date.parse('2027-03-26'),to:Date.parse('2027-03-31')});
  assert.equal(result.events.length,4);assert.deepEqual(View.calendarRows(result.events.filter(x=>x.title==='One day')).map(x=>x.date),['2027-03-28']);
  assert.equal(new Date(result.events.find(x=>x.title==='One day').end).getHours(),0);
 }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});
test('unknown timezones and malformed dates are not guessed; old recurring calendars are bounded',()=>{
 const events=[['UID:a','DTSTART;TZID=Unknown/Timezone:20270101T090000','SUMMARY:Unknown'],['UID:b','DTSTART:20270230T090000Z','SUMMARY:Invalid'],...Array.from({length:50},(_,i)=>['UID:o'+i,'DTSTART;TZID=Europe/London:19800101T090000','RRULE:FREQ=DAILY;COUNT=25000','SUMMARY:Old daily'])];
 const r=Cal.parse(ics(events),{from:Date.parse('2027-01-01'),to:Date.parse('2027-01-02')});
 assert.equal(r.events.length,50);assert.equal(r.skipped,2);
 const tooMany=Cal.parse(ics(Array.from({length:1100},(_,i)=>['UID:row'+i,'DTSTART:20270101T100000Z','SUMMARY:Event'])),{from:Date.parse('2027-01-01'),to:Date.parse('2027-01-02')});
 assert.equal(tooMany.events.length,1000);assert.equal(tooMany.skipped,100);
});
test('stale mixed-source conflicts do not notify and large conflict sets are truncated',()=>{
 const now=Date.now(),event=(name,delta)=>({title:name,start:now+delta*60000,end:now+(delta+60)*60000,allDay:false}),off={state:'off'};
 const s=Rules.evaluate({now,calendar:{state:'ok',rows:[event('A',5)]},google:{state:'stale',rows:[event('B',10)]},reminders:off,goals:off,deliveries:off,mail:off,health:off,news:off});
 assert.equal(s.find(x=>x.title==='B').notify,false);
 const conflict=s.find(x=>x.kind==='conflict');assert.equal(conflict.freshness.state,'stale');assert.equal(conflict.notify,false);
 const pairs=Rules.conflicts(Array.from({length:500},(_,i)=>event('X'+i,5)),now);
 assert.equal(pairs.length,100);assert.equal(pairs.truncated,true);
});
test('a hung source times out without losing the other answer; forgotten work cannot resurrect data',async()=>{
 const p={enabled:true,notices:false,topics:[],muted:[]},store={prefs:()=>p,close(){},get(){return {}},touch(){}};
 let resolve;const google=()=>new Promise(r=>resolve=r);
 const engine=createSentinel({store,local:{},remote:{google,mail:async()=>({ok:true,rows:[]}),health:async()=>({off:true})},busy:()=>false,notify:()=>false,deadlineMs:15});
 const pending=engine.refresh(true);await new Promise(r=>setTimeout(r,1));engine.forget('google');
 await pending;assert.equal(engine.source('mail').state,'ok');assert.equal(engine.source('google').state,'unknown');
 resolve({ok:true,rows:[]});await new Promise(r=>setTimeout(r,1));assert.equal(engine.source('google').state,'unknown');
 await engine.refresh(true);assert.equal(engine.source('google').state,'unavailable');engine.close();
});
test('a busy but ordinary calendar keeps every appointment inside the limits',()=>{
 const now=Date.parse('2026-12-26T12:00Z'),day=86400000,span={from:now-31*day,to:now+92*day,near:now},two=n=>String(n).padStart(2,'0');
 const training=['UID:t','DTSTART:20260105T090000Z','RRULE:FREQ=WEEKLY;BYDAY=MO','SUMMARY:Training'],count=r=>r.events.filter(e=>e.title==='Training').length;
 const alone=count(Cal.parse(ics([training]),span));assert.ok(alone>=17);
 // 150 birthdays and three long counted series come first in the file.
 const birthdays=Array.from({length:150},(_,i)=>['UID:b'+i,'DTSTART;VALUE=DATE:2020'+two(1+i%12)+two(1+i%28),'RRULE:FREQ=YEARLY','SUMMARY:Birthday']);
 const counted=Array.from({length:3},(_,i)=>['UID:c'+i,'DTSTART:20050101T090000Z','RRULE:FREQ=WEEKLY;COUNT=5000','SUMMARY:Long']);
 let r=Cal.parse(ics([...birthdays,...counted,training]),span);assert.equal(count(r),alone);assert.equal(r.skipped,0);
 // Years of past appointments do not push today's one out.
 const past=Array.from({length:6000},(_,i)=>['UID:p'+i,'DTSTART:20180101T090000Z','DTEND:20180101T100000Z','SUMMARY:Past']);
 r=Cal.parse(ics([...past,training]),span);assert.equal(count(r),alone);assert.equal(r.skipped,0);
 // Over the limit, the closest ones stay, wherever they are in the file.
 const many=Array.from({length:1200},(_,i)=>['UID:m'+i,'DTSTART:20270201T100000Z','DTEND:20270201T110000Z','SUMMARY:Far']);
 r=Cal.parse(ics([...many,['UID:n','DTSTART:20261226T150000Z','DTEND:20261226T160000Z','SUMMARY:Today']]),span);
 assert.equal(r.events.length,1000);assert.equal(r.events[0].title,'Today');assert.equal(r.skipped,201);
});
test('only what may touch the window makes a reading partial; a known first date is kept',()=>{
 const span={from:Date.parse('2027-01-01'),to:Date.parse('2027-04-01')},one=(...e)=>Cal.parse(ics([e]),span);
 assert.equal(one('UID:a','DTSTART;TZID=Nope/Zone:20150101T090000','SUMMARY:Old').skipped,0);
 assert.equal(one('UID:b','DTSTART:20150101T090000Z','RRULE:FREQ=MONTHLY;BYDAY=MO;BYSETPOS=1;UNTIL=20160101T000000Z','SUMMARY:Ended').skipped,0);
 assert.equal(one('UID:c','DTSTART:20150101T090000Z','RRULE:FREQ=MONTHLY;BYDAY=MO;BYSETPOS=1','SUMMARY:Open').skipped,1);
 assert.equal(one('UID:d','DTSTART:20150101T090000Z','RDATE:20270201T090000Z','SUMMARY:Extra dates').skipped,1);
 const r=one('UID:e','DTSTART:20270110T090000Z','RDATE:20270201T090000Z','SUMMARY:Extra dates');
 assert.equal(r.events.length,1);assert.equal(r.skipped,1);
});
test('a calendar that failed for lack of network is asked again within a minute, a refused one is not',async()=>{
 const p={enabled:true,notices:false,topics:[],muted:[]},store={prefs:()=>p,close(){},get(){return {}},touch(){},prune(){}};
 let at=Date.now(),asked=0,answer={ok:false,error:'offline'};
 const engine=createSentinel({store,local:{},remote:{google:async()=>{asked++;return answer;},mail:async()=>({off:true}),health:async()=>({off:true})},busy:()=>false,notify:()=>false,now:()=>at});
 await engine.tick();assert.equal(asked,1);at+=60000;answer={ok:true,at,rows:[]};
 await engine.tick();assert.equal(asked,2);assert.equal(engine.source('google').state,'ok');
 at+=60000;await engine.tick();assert.equal(asked,2);
 at+=600000;answer={ok:false,error:'address'};await engine.tick();assert.equal(asked,3);at+=600000;await engine.tick();assert.equal(asked,3);engine.close();
});
