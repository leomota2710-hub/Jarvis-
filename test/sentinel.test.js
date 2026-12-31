'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const Cal=require('../sentinel/ical'),Rules=require('../sentinel/rules'),{createSentinelStore}=require('../sentinel/store'),{createSentinel}=require('../sentinel/engine'),Sources=require('../sentinel/sources');
const {createScheduler}=require('../reminder-scheduler'),{createQuiet}=require('../quiet'),View=require('../renderer/sentinel-view');
const MIN=60000,HOUR=3600000,DAY=86400000;
const URL_OK='https://calendar.google.com/calendar/ical/someone%40example.com/private-0123456789abcdef/basic.ics';
const ics=(...events)=>'BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'+events.map(e=>'BEGIN:VEVENT\r\n'+e.join('\r\n')+'\r\nEND:VEVENT\r\n').join('')+'END:VCALENDAR\r\n';
const read=(from,to,...events)=>Cal.parse(ics(...events),{from:Date.parse(from),to:Date.parse(to),self:'someone@example.com'});
const starts=r=>r.events.map(e=>new Date(e.start).toISOString().slice(0,16));

test('only a secret Google address is accepted',()=>{
 assert.equal(Cal.checkAddress(' '+URL_OK+' '),URL_OK);
 for(const bad of ['','x',URL_OK.replace('https','http'),URL_OK.replace('calendar.google.com','calendar.google.com.evil.test'),URL_OK.replace('calendar.google.com','a@evil.test'),URL_OK+'?x=1',URL_OK.replace('private-0123456789abcdef','public'),'https://calendar.google.com/calendar/u/0/r',URL_OK.replace('.com/','.com:444/')])assert.equal(Cal.checkAddress(bad),null,bad);
});
test('calendar: time zones, clock change, all-day, folding, escapes',()=>{
 let r=read('2027-03-01T00:00Z','2027-04-10T00:00Z',['UID:a','DTSTART;TZID=Europe/London:20270322T090000','DTEND;TZID=Europe/London:20270322T100000','RRULE:FREQ=WEEKLY;COUNT=2','SUMMARY:Coffee\\, with a very lo','\tng name\\nnow']);
 assert.deepEqual(starts(r),['2027-03-22T09:00','2027-03-29T08:00']);assert.equal(r.events[0].title,'Coffee, with a very long name now');assert.equal(r.events[0].end-r.events[0].start,HOUR);
 r=read('2027-01-01T00:00Z','2027-02-01T00:00Z',['UID:b','DTSTART:20270105T120000Z','DURATION:PT30M','SUMMARY:Utc'],['UID:c','DTSTART;VALUE=DATE:20270110','DTEND;VALUE=DATE:20270112','SUMMARY:Trip']);
 assert.equal(r.events[0].end-r.events[0].start,30*MIN);assert.equal(r.events[1].allDay,true);assert.equal(r.events[1].start,new Date(2027,0,10).getTime());
 assert.throws(()=>Cal.parse('<html>',{from:0,to:1}),/format/);
});
test('calendar: repetitions, exceptions, moved, cancelled and declined',()=>{
 const base=['UID:r','DTSTART:20270104T100000Z','DTEND:20270104T110000Z','SUMMARY:Run'];
 let r=read('2027-01-01T00:00Z','2027-01-20T00:00Z',[...base,'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270113T235959Z','EXDATE:20270106T100000Z'],['UID:r','RECURRENCE-ID:20270111T100000Z','DTSTART:20270111T150000Z','DTEND:20270111T160000Z','SUMMARY:Run moved'],['UID:r','RECURRENCE-ID:20270113T100000Z','DTSTART:20270113T100000Z','STATUS:CANCELLED','SUMMARY:Run']);
 assert.deepEqual(starts(r),['2027-01-04T10:00','2027-01-11T15:00']);
 assert.deepEqual(starts(read('2027-01-01T00:00Z','2027-05-01T00:00Z',[...base,'RRULE:FREQ=MONTHLY;BYDAY=-1FR'])),['2027-01-04T10:00','2027-01-29T10:00','2027-02-26T10:00','2027-03-26T10:00','2027-04-30T10:00']);
 assert.deepEqual(starts(read('2027-01-01T00:00Z','2027-02-01T00:00Z',[...base,'RRULE:FREQ=WEEKLY;INTERVAL=2'])),['2027-01-04T10:00','2027-01-18T10:00']);
 assert.deepEqual(starts(read('2030-01-01T00:00Z','2030-02-01T00:00Z',[...base,'RRULE:FREQ=YEARLY'])),['2030-01-04T10:00']);
 r=read('2027-01-01T00:00Z','2027-02-01T00:00Z',[...base,'RRULE:FREQ=MONTHLY;BYDAY=MO;BYSETPOS=2'],['UID:d','DTSTART:20270105T100000Z','SUMMARY:No thanks','ATTENDEE;CN="A: B";PARTSTAT=DECLINED:mailto:someone@example.com'],['UID:f','DTSTART:20270106T100000Z','DTEND:20270106T120000Z','SUMMARY:Free','TRANSP:TRANSPARENT','BEGIN:VALARM','DTSTART:20200101T000000Z','SUMMARY:Alarm','END:VALARM']);
 assert.equal(r.skipped,1,'a rule it cannot read is counted, not guessed');assert.deepEqual(r.events.map(e=>[e.title,e.busy]),[['Free',false]]);
});
test('calendar: the network answer is limited and errors are named',async()=>{
 const span={from:Date.parse('2027-01-01'),to:Date.parse('2027-02-01')},say=(body,init)=>async(u,o)=>{assert.equal(o.redirect,'error');return new Response(body,init);};
 assert.equal((await Cal.readCalendar(URL_OK,{...span,fetchFn:say(ics(['UID:b','DTSTART:20270105T120000Z','SUMMARY:X']))})).events.length,1);
 assert.equal((await Cal.readCalendar(URL_OK,{...span,fetchFn:say('no',{status:404})})).error,'address');
 assert.equal((await Cal.readCalendar(URL_OK,{...span,fetchFn:say('<html>')})).error,'format');
 assert.equal((await Cal.readCalendar(URL_OK,{...span,fetchFn:async()=>{throw TypeError('x');}})).error,'offline');
 assert.equal((await Cal.readCalendar(URL_OK,{...span,fetchFn:say('x'.repeat(8e6+1))})).error,'large');
 assert.equal((await Cal.readCalendar('https://evil.test/',{...span,fetchFn:()=>assert.fail('no request')})).error,'invalid');
});

const NOON=new Date(2027,0,12,12,0).getTime(),off={state:'off'};
const input=x=>({now:NOON,lang:'en',topics:[],google:off,calendar:off,reminders:off,goals:off,deliveries:off,mail:off,health:off,news:off,...x});
const ev=(title,min,length=60,more)=>({title,start:NOON+min*MIN,end:NOON+(min+length)*MIN,allDay:false,busy:true,...more});
const goal=x=>({id:'g',title:'Ship it',status:'active',due:'',priority:2,blocker:'',milestones:[],lastProgress:'2027-01-11',...x});
test('rules: events, conflicts and duplicates',()=>{
 const google={state:'ok',at:NOON,rows:[ev('Dentist',10),ev('Call',30),ev('Free block',35,60,{busy:false}),ev('Far',600)]};
 const r=Rules.evaluate(input({google,calendar:{state:'ok',at:NOON,rows:[{title:'dentist',start:NOON+10*MIN,end:NOON+10*MIN,allDay:false}]}}));
 assert.deepEqual(r.map(s=>[s.kind,s.priority,s.notify]),[['event',1,true],['event',1,false],['conflict',2,true],['event',2,false]]);
 assert.match(r[0].why,/in 10 min/);assert.match(r[2].why,/Dentist .* and Call/);
 assert.equal(Rules.evaluate(input({google,reminders:{state:'ok',ringing:[],upcoming:[{id:'1',text:'Dentist',due:NOON+5*MIN}]}})).find(s=>s.title==='Dentist'&&s.kind==='event').notify,false,'his own reminder already rings');
 assert.equal(Rules.conflicts([ev('A',10,0),ev('B',30)],NOON).length,0,'an unknown end is not invented');
});
test('rules: goals, deliveries, mail, sleep, news; missing sources say nothing',()=>{
 const one=g=>Rules.evaluate(input({goals:{state:'ok',rows:[g]}}))[0];
 assert.deepEqual([one(goal({due:'2027-01-10'})).priority,one(goal({due:'2027-01-10'})).notify],[1,true]);
 assert.match(one(goal({milestones:[{id:'m',text:'Draft',due:'2027-01-12',done:false}]})).why,/today: Draft/);
 assert.match(one(goal({blocker:'No key'})).why,/No key/);assert.match(one(goal({lastProgress:'2027-01-01'})).why,/No recorded progress/);assert.equal(one(goal({})),undefined);
 const r=Rules.evaluate(input({lang:'pt',deliveries:{state:'ok',rows:[{id:'1',agent:'Scout'},{id:'2',agent:'Scout'}]},mail:{state:'stale',at:1,count:7,rows:[{from:'Ana',subject:'Oi',date:1}]},health:{state:'ok',date:'2027-01-12',seconds:5*3600+600},topics:['IA'],news:{state:'ok',rows:[{title:'Nova IA lançada',source:'G1',link:'l'},{title:'Dia de sol',source:'G1'}]}}));
 assert.deepEqual(r.map(s=>s.kind),['delivery','mail','health','news']);assert.match(r[1].title,/^7 e-mails/);assert.equal(r[1].freshness.state,'stale');assert.match(r[2].why,/5 h 10/);
 assert.ok(!JSON.stringify(r).includes('"Oi"'),'no subject in a signal');
 assert.deepEqual(Rules.evaluate(input({health:{state:'ok',date:'2027-01-11',seconds:3600},mail:{state:'unavailable'},goals:{state:'unknown'}})),[]);
});

function rig(t,over={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarvis-sentinel-'));const x={at:NOON,said:[],calls:{},google:{off:true},mail:{off:true},health:{off:true},news:{ok:true,at:NOON,rows:[]},goals:[],locked:false,dir};
 const remote=Object.fromEntries(['google','mail','health','news'].map(k=>[k,async()=>{x.calls[k]=(x.calls[k]||0)+1;return typeof x[k]==='function'?x[k]():x[k];}]));
 const make=()=>createSentinel({store:createSentinelStore(dir),now:()=>x.at,busy:()=>x.locked,notify:n=>{x.said.push(n.body);return x.shown!==false;},remote,
  local:{reminders:()=>({upcoming:[],ringing:[]}),goals:()=>x.goals&&{rows:x.goals},deliveries:()=>({rows:[]})},...over});
 x.s=make();x.reopen=()=>{x.s.close();x.s=make();};t.after(()=>{x.s.close();fs.rmSync(dir,{recursive:true,force:true});});return x;
}
const found=(...rows)=>({ok:true,at:NOON,rows});
test('engine: a notice is given once, also after a restart',async t=>{
 const x=rig(t);x.google=found(ev('Dentist',10));
 await x.s.tick();assert.equal(x.said.length,1);assert.match(x.said[0],/^Dentist · Starts at 12:10/);
 await x.s.tick();x.reopen();await x.s.tick();assert.equal(x.said.length,1);
 assert.equal(x.s.snapshot().signals[0].status,'noticed');
});
test('engine: a notice macOS did not show is not counted as given',async t=>{
 const x=rig(t);x.google=found(ev('Dentist',10));x.shown=false;await x.s.tick();assert.equal(x.s.snapshot().signals[0].status,'new');
});
test('engine: Lock In holds, and leaves one notice with what still matters',async t=>{
 const x=rig(t);x.locked=true;x.google=found(ev('Gone',5),ev('Dentist',70),ev('Other',75));await x.s.tick();
 x.at+=62*MIN;await x.s.tick();assert.equal(x.said.length,0);
 x.locked=false;await x.s.tick();assert.equal(x.said.length,1);assert.match(x.said[0],/notices while you were locked in: .*Dentist/);assert.ok(!/Gone/.test(x.said[0]));
});
test('engine: daily limit, quiet hours, switched off, muted and dismissed',async t=>{
 const x=rig(t);x.s.setPrefs({limit:1});x.google=found(ev('One',10));await x.s.tick();x.google=found(ev('Two',22));x.at+=11*MIN;await x.s.tick();assert.equal(x.said.length,1,'the limit holds');
 x.at=new Date(2027,0,13,23,0).getTime();x.google=()=>({ok:true,at:x.at,rows:[late]});const late=({title:'Late',start:x.at+10*MIN,end:x.at+HOUR,allDay:false,busy:true});await x.s.tick();assert.equal(x.said.length,1,'quiet hours');assert.equal(x.s.snapshot().signals.length,1,'still on screen');
 const id=x.s.snapshot().signals[0].id;assert.ok(x.s.act(id,'dismiss').ok);assert.equal(x.s.snapshot().signals[0].dismissed,true);assert.ok(x.s.act(id,'restore').ok);assert.equal(x.s.snapshot().signals[0].dismissed,false);
 assert.ok(x.s.act(id,'mute').ok);assert.equal(x.s.snapshot().signals.length,0);
 assert.equal(x.s.act('nope','dismiss').ok,false);assert.equal(x.s.act(id,'send').ok,false);
 assert.equal(x.s.setPrefs({limit:99}).ok,false);
 x.s.setPrefs({enabled:false});const before=x.calls.google;assert.equal(x.s.next(),null);x.at+=DAY;await x.s.tick();assert.equal(x.calls.google,before,'off: nothing is read');
});
test('engine: a failed source is old, then unavailable, never empty',async t=>{
 const x=rig(t);const state=()=>x.s.snapshot().sources.find(s=>s.id==='google');
 assert.equal(state().state,'unknown');x.google=found(ev('A',90));await x.s.tick();assert.equal(state().state,'ok');
 x.google={ok:false,error:'offline'};x.at+=11*MIN;await x.s.tick();assert.equal(state().state,'stale');assert.equal(x.s.snapshot().signals.length,1);
 x.at+=25*HOUR;await x.s.tick();assert.deepEqual([state().state,state().error],['unavailable','offline']);assert.equal(x.s.events(),null);
 x.google={ok:false,error:'address'};x.at+=HOUR;await x.s.tick();const n=x.calls.google;x.at+=2*HOUR;await x.s.tick();assert.equal(x.calls.google,n,'a refused address is not asked again and again');
 x.s.forget('google');await x.s.tick();assert.equal(x.calls.google,n+1);
 x.goals=null;assert.equal(x.s.snapshot().sources.find(s=>s.id==='goals').state,'unavailable');
 assert.equal(x.calls.news,undefined,'no topics, no news request');
});
test('store: no text of his is written, and it is forgotten after 30 days',async t=>{
 const x=rig(t);x.google=found(ev('Secret dinner',10));await x.s.tick();x.s.act(x.s.snapshot().signals[0].id,'useful');x.reopen();await x.s.tick();
 for(const f of fs.readdirSync(x.dir))assert.ok(!fs.readFileSync(path.join(x.dir,f)).includes('Secret dinner'),f);
 const s=createSentinelStore(x.dir),id=x.s.snapshot().signals[0].id;assert.equal(s.get(id).answer,'useful');s.prune(NOON+31*DAY);assert.equal(s.get(id).answer,null);s.close();
});
test('one clock: the Sentinel joins the reminder timer',()=>{
 let timer=null,clock=NOON,ticks=0,next=NOON+MIN;
 const sch=createScheduler({reminders:()=>({nextDue:()=>null,ring:()=>[]}),notify(){},emit(){},now:()=>clock,setTimer:(fn,ms)=>(timer={fn,ms}),clearTimer:()=>{timer=null;},jobs:[{next:()=>next,tick(){ticks++;next=clock+MIN;throw Error('kept apart');}}]});
 sch.arm();assert.equal(timer.ms,MIN);clock+=MIN;timer.fn();assert.equal(ticks,1);assert.equal(timer.ms,MIN);next=null;sch.arm();assert.equal(timer,null);
 const alone=createScheduler({reminders:()=>({nextDue:()=>NOON+9*MIN,ring:()=>[]}),notify(){},emit(){},now:()=>NOON,setTimer:(fn,ms)=>(timer={fn,ms}),clearTimer(){},jobs:[{next(){throw Error('broken');}}]});
 alone.arm();assert.equal(timer.ms,MIN,'a broken job does not stop the reminders');
});
test('sources: only what is needed leaves them, and Lock In holds the notice in the gate too',async()=>{
 const credentials=v=>fn=>fn(v),r=v=>Sources.remote({credentials:credentials(v),news:async()=>({ok:false}),calendar:async()=>({ok:true,at:1,events:[],skipped:2}),mail:async()=>({ok:true,checkedAt:1,importantCount:0,important:[]}),garmin:async()=>{throw Error('Garmin token exchange failed (HTTP 401)');}});
 assert.deepEqual(await r({}).google(),{off:true});assert.deepEqual(await r({}).mail(),{off:true});assert.deepEqual(await r({}).health(),{off:true});
 assert.equal((await r({calendarUrl:URL_OK}).google()).skipped,2);assert.equal((await r({garmin:'k'}).health()).error,'key');assert.equal((await r({}).news()).ok,false);
 const shown=[],q=createQuiet({notify:n=>shown.push(n),execFile(){}});q.set('lockin',true);assert.equal(q.gate({body:'x'},'sentinel'),false);assert.equal(shown.length,0);
});
test('the window never receives the calendar address, and nothing here can act',()=>{
 const main=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8');assert.ok(main.includes('return credentialStatus(exists, values)')&&!main.includes('return { ok: true, exists, values }'));
 for(const f of fs.readdirSync(path.join(__dirname,'../sentinel'))){const s=fs.readFileSync(path.join(__dirname,'../sentinel',f),'utf8');assert.ok(!/openai|anthropic|child_process|method:\s*'(POST|PUT|DELETE)'/i.test(s),f);}
});
test('words, spoken line and calendar rows',()=>{
 for(const s of ['Sentinel','abre o sentinel','O que precisa de mim hoje?','o que merece minha atenção?','What needs my attention?'])assert.ok(View.detect(s),s);
 for(const s of ['o que você acha do sentinel?','what needs my attention in this contract','abre o briefing'])assert.equal(View.detect(s),null,s);
 const snap={ok:true,enabled:true,signals:[{title:'Private',dismissed:false},{dismissed:true}],sources:[{state:'unavailable'}]};
 assert.equal(View.line(snap,'en'),'1 thing needs you. It is on screen. Sources with no answer now: 1.');assert.match(View.line({...snap,signals:[]},'pt'),/no que consegui ler/);
 const day=new Date(2027,0,10).getTime();assert.deepEqual(View.calendarRows([{id:'a',title:'Trip',start:day,end:day+2*DAY,allDay:true}]).map(r=>r.date),['2027-01-10','2027-01-11']);
 assert.equal(View.newTo([{date:'d',time:'1',title:'Olá'}],[{date:'d',time:'1',title:'ola'}]).length,0);
});
