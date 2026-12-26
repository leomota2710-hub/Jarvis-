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
