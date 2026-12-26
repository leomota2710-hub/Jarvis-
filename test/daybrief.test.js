'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const B=require('../renderer/daybrief'),W=require('../renderer/watchtower'),Rit=require('../renderer/rituals'),V=require('../renderer/voice-tools');
const at=(h,m=0,d=24)=>new Date(2026,11,d,h,m).getTime(),now=at(8);
const full={now,lang:'en',formal:true,watchtower:W,
 note:Rit.parseBriefingNote('Updated: 2026-12-23\n## Agenda\n- 2026-12-24 14:00 Dentist\n- 2026-12-26 09:00 Flight\n## Commitments\n- Send invoice'),
 events:[{id:'a',date:'2026-12-24',time:'09:30',title:'Team call'},{id:'b',date:'2026-12-25',time:'',title:'Christmas'}],
 reminders:{ringing:[{id:'r',text:'Pay rent',due:at(7),fired:now}],upcoming:[{id:'s',text:'Call the bank',due:at(15),repeat:'none'},{id:'t',text:'Later',due:at(9,0,27),repeat:'none'}]},
 weather:{configured:true,place:'Example City',now:{tempC:8.4,condition:'Light rain',fetchedAt:now},daily:[{date:'2026-12-24',minC:4,maxC:11.2,rainProb:70,windKmh:35,condition:'Rain'}]},
 goals:[{id:'g',title:'Example Mountain',priority:3,due:'',status:'active',blocker:'',lastProgress:'2026-12-20',milestones:[{id:'m',text:'Book guide',due:'',done:false}]}],
 health:{connected:true,summary:{bodyBattery:78,sleepSeconds:25920,sleepScore:81,hrvMs:62,restingHr:50},series:{sleep:[{date:'2026-12-24',seconds:25920}],hrv:[{date:'2026-12-23',hrv:62}]},verdict:'Train as planned',call:'train',performance:{runKm:18.44,strengthSessions:2,latest:{startTimeLocal:'2026-12-23 07:10:00',distance:8210,activityType:{typeKey:'running'}}}},
 mail:{ok:true,connected:true,unread:6,importantCount:2,important:[{from:'Example Clinic',subject:'Appointment moved'},{from:'Sam',subject:'Contract to sign'}]},
 core:{agents:[1,2,3],jobs:[{status:'review',agent:{name:'Scout'},task:'Compare tents'}],missions:[{status:'done',goal:'Plan the launch',finished:new Date(now-3600000).toISOString()},{status:'done',goal:'Old one',finished:new Date(now-90*3600000).toISOString()}]},
 about:{training:['strength training','running'],notes:[]},first:true,sarcasm:4,
 news:{fetchedAt:now,items:[{title:'Markets rise after central bank decision',source:'BBC Business'},{title:'Central bank decision lifts markets',source:'CNN'},{title:'New telescope finds distant planet',source:'BBC World'},{title:'Is this the end?',source:'Fox News'}]}};
const day=B.compose(full),part=id=>day.sections.find(s=>s.id===id);
assert.deepEqual(day.sections.map(s=>s.id),['weather','news','health','agenda','inbox','reminders','projects','agents','commitments','priority']);
assert.match(day.text,/^[^\n]*Sir[^\n]* Today is Thursday,? 24 December\.\nExample City: 8 degrees/);
assert.deepEqual(part('agenda').lines,['09:30 · Team call','14:00 · Dentist']);
assert.deepEqual(part('reminders').lines,['Pay rent · Was due 07:00','15:00 · Call the bank']);
assert.match(part('weather').say,/8 degrees, light rain, with a high of 11 and a 70% chance of rain/);
assert.match(part('projects').lines[0],/Example Mountain · next step: Book guide · 0\/1 steps/);
assert.match(part('inbox').lines.at(-1),/^4 other unread/);
assert.match(part('agents').say,/waiting for your review: 1; finished in the last 24 hours: 1/);assert.doesNotMatch(part('agents').say,/Old one/);
assert.match(part('health').lines.join(),/Body Battery 78.*7h12.*HRV 62 ms \(23\/12\).*18\.4 km of running and 2 strength sessions.*a run of 8\.2 km, yesterday.*Train as planned/);
assert.match(part('health').say,/Last session: a run of 8\.2 km, yesterday\. Recovery supports training today\./);
assert.equal(part('news').stories.length,3,'one event told twice counts once');
assert.match(part('commitments').say,/from your note of 23 December: Send invoice/);
assert.match(day.text,/Markets rise[\s\S]*Garmin: Body Battery 78[\s\S]*Team call[\s\S]*Pay rent/);
assert.match(fs.readFileSync(path.join(__dirname,'../renderer/voice-tools.js'),'utf8'), /Follow this order: weather;[^\n]*Garmin health and the recorded training verdict; today’s agenda/);
// Portuguese
const pt=B.compose({...full,lang:'pt'});assert.match(pt.text,/^[^\n]*senhor[^\n]* Hoje é quinta-feira/);assert.match(pt.text,/chuva fraca/);assert.match(pt.text,/18,4 km de corrida e 2 treinos de musculação/);assert.doesNotMatch(pt.text,/undefined|null|NaN/);
// Nothing connected: every part says so, nothing is invented or spoken as fact.
const empty=B.compose({now,lang:'en',formal:true,watchtower:W,events:[],weather:{configured:false},health:{connected:false},goals:null,reminders:null,news:{items:[]}});
for(const id of ['weather','health','projects','reminders','news','inbox','agents']){const s=empty.sections.find(x=>x.id===id);assert.equal(s.state,'missing');assert.equal(s.say,'');assert.ok(s.lines[0]);}
assert.doesNotMatch(empty.text,/undefined|null|NaN/);
// The vault note stands in, with its date, when the live source is missing.
const saved=B.compose({...full,note:Rit.parseBriefingNote('Updated: 2026-12-20\n## Weather\n- Sunny'),weather:{configured:false}}).sections.find(s=>s.id==='weather');
assert.equal(saved.state,'saved');assert.match(saved.say,/note of 20 December: Sunny/);assert.ok(saved.why);
// Old readings are dated; yesterday's sleep is not called today's.
assert.match(B.compose({...full,weather:{...full.weather,now:{...full.weather.now,fetchedAt:at(3)}}}).text,/as of .*03:00/);
assert.doesNotMatch(B.compose({...full,health:{...full.health,series:{sleep:[{date:'2026-12-22',seconds:25920}]}}}).text,/minutes of sleep/);
// On camera: public parts only.
const cam=B.compose({...full,publicOnly:true});assert.deepEqual(cam.sections.map(s=>s.id),['weather','news']);assert.doesNotMatch(cam.text,/rent|Dentist|Battery|Mountain|Clinic|Scout|strength/);
// The hour sets the opening, without guessing when he woke.
const V2=require('../renderer/briefvoice'),noon=new Date(2026,11,24,12,5).getTime(),deep=new Date(2026,11,24,2,10).getTime();
assert.deepEqual([2,5,8,11,12,16,21].map(h=>V2.band(h,true)),['night','dawn','morning','late','noon','afternoon','evening']);
assert.equal(V2.band(12,false),'again');assert.equal(V2.band(1,false),'night');
const seen=new Set(Array.from({length:V2.OPENING.morning.length},(_,i)=>V2.opening({now:now+i*86400000,lang:'en',who:'Sir',first:true,witty:true})));
assert.equal(seen.size,V2.OPENING.morning.length,'no opening repeats until all were used');
for(const lang of ['en','pt'])for(const set of [...Object.values(V2.OPENING),...Object.values(V2.CLOSING)])for(const row of set){assert.equal(row.length,2);assert.ok(row[lang==='pt'?1:0]);}
const small=B.compose({...full,now:deep});assert.equal(small.night,true);
assert.match(small.text,/important emails/);assert.doesNotMatch(small.text,/Markets|Body Battery|Example Mountain/);assert.ok(small.sections.some(s=>s.id==='news'),'the rest stays on screen');
assert.match(B.compose({...full,now:noon}).intro,/12:05|lunch/);
// No jokes when he turned sarcasm off, or when his notes mention pain.
const neutral=B.compose({...full,sarcasm:0});
assert.match(neutral.intro,/^Good morning, Sir\. It is 8:00/);
assert.match(neutral.text,/Today is/);
const calm=B.compose({...full,health:{...full.health,pain:true}});
assert.match(calm.intro,/^Good morning, Sir\. Today is/);assert.match(calm.closing,/Look after yourself/);
for(const x of [neutral,calm])assert.doesNotMatch(x.text,/legs have been|told you|muscles know/);
// Projects: deadline, blocker, and none left out in silence.
const g=(id,title,more)=>({id,title,priority:2,due:'',status:'active',blocker:'',lastProgress:'2026-12-20',milestones:[],...more});
const many=B.compose({...full,goals:[g('1','Alpha',{due:'2027-01-03'}),g('2','Beta',{blocker:'waiting for parts'}),g('3','Gamma'),g('4','Delta')]}).sections.find(s=>s.id==='projects');
assert.match(many.say,/4 projects under way.*1 with blockers\. Beta: blocked: waiting for parts\./);
assert.match(B.compose({...full,core:{agents:[1,2],jobs:[],missions:[]}}).sections.find(s=>s.id==='agents').say,/no work recorded in the last 24 hours/);
assert.match(B.compose({...full,mail:{ok:false,error:'login'}}).sections.find(s=>s.id==='inbox').lines[0],/refused the sign-in/);
// The day changes at four in the morning.
assert.equal(B.dayKey(at(3,59)),'2026-12-23');assert.equal(B.dayKey(at(4)),'2026-12-24');
// Saying good morning
for(const t of ['bom dia','Bom dia, Jarvis!','bom dia jarvis, tudo bem?','Good morning Jarvis','good morning, how are you?'])assert.equal(Rit.detectCommand(t)?.type,'briefing',t);
assert.equal(Rit.detectCommand('good morning, open Spotify'),null);
assert.ok(V.NAMES.includes('get_briefing'));assert.equal(V.checkArgs('get_briefing',{}).ok,true);
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),app=read('renderer/app.js'),main=read('main.js'),html=read('renderer/index.html');
assert.ok(app.includes("window.addEventListener('focus', () => { void firstUseOfDay(); })"));
assert.ok(html.indexOf('strategy.js')<html.indexOf('daybrief.js')&&html.indexOf('daybrief.js')<html.indexOf('"app.js"'));
assert.ok(main.includes("powerMonitor.on('resume'")&&main.includes("ipcMain.handle('mac:notify', (e, body, kind) => isOurSender(e)"));
assert.ok(!app.includes('new Notification('),'the window has no permission for alerts; the main process sends them');
console.log('daybrief.test.js PASS');
