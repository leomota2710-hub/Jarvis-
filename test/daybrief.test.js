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
 health:{connected:true,summary:{bodyBattery:78,sleepSeconds:25920,sleepScore:81,hrvMs:62,restingHr:50},series:{sleep:[{date:'2026-12-24',seconds:25920}],hrv:[{date:'2026-12-23',hrv:62}]},verdict:'Train as planned'},
 news:{fetchedAt:now,items:[{title:'Markets rise after central bank decision',source:'BBC Business'},{title:'Central bank decision lifts markets',source:'CNN'},{title:'New telescope finds distant planet',source:'BBC World'},{title:'Is this the end?',source:'Fox News'}]}};
const day=B.compose(full),part=id=>day.sections.find(s=>s.id===id);
assert.deepEqual(day.sections.map(s=>s.id),['reminders','agenda','weather','goals','health','news','commitments']);
assert.match(day.text,/^Good morning, Sir\. It is Thursday,? 24 December\./);
assert.deepEqual(part('agenda').lines,['09:30 · Team call','14:00 · Dentist']);
assert.deepEqual(part('reminders').lines,['Pay rent · Was due 07:00','15:00 · Call the bank']);
assert.match(part('weather').say,/8 degrees, light rain, with a high of 11 and a 70% chance of rain/);
assert.match(part('goals').lines[0],/Example Mountain · next step: Book guide/);
assert.match(part('health').lines.join(),/Body Battery 78.*7h12.*HRV 62 ms \(23\/12\).*Train as planned/);
assert.equal(part('news').stories.length,3,'one event told twice counts once');
assert.match(part('commitments').say,/from your note of 23 December: Send invoice/);
assert.match(day.text,/Pay rent[\s\S]*Team call[\s\S]*Markets rise/);
// Portuguese
const pt=B.compose({...full,lang:'pt'});assert.match(pt.text,/^Bom dia, senhor\. Hoje é quinta-feira/);assert.match(pt.text,/chuva fraca/);assert.doesNotMatch(pt.text,/undefined|null|NaN/);
// Nothing connected: every part says so, nothing is invented or spoken as fact.
const empty=B.compose({now,lang:'en',formal:true,watchtower:W,events:[],weather:{configured:false},health:{connected:false},goals:null,reminders:null,news:{items:[]}});
for(const id of ['weather','health','goals','reminders','news']){const s=empty.sections.find(x=>x.id===id);assert.equal(s.state,'missing');assert.equal(s.say,'');assert.ok(s.lines[0]);}
assert.doesNotMatch(empty.text,/undefined|null|NaN/);
// The vault note stands in, with its date, when the live source is missing.
const saved=B.compose({...full,note:Rit.parseBriefingNote('Updated: 2026-12-20\n## Weather\n- Sunny'),weather:{configured:false}}).sections.find(s=>s.id==='weather');
assert.equal(saved.state,'saved');assert.match(saved.say,/note of 20 December: Sunny/);assert.ok(saved.why);
// Old readings are dated; yesterday's sleep is not called today's.
assert.match(B.compose({...full,weather:{...full.weather,now:{...full.weather.now,fetchedAt:at(3)}}}).text,/as of 03:00/);
assert.doesNotMatch(B.compose({...full,health:{...full.health,series:{sleep:[{date:'2026-12-22',seconds:25920}]}}}).text,/minutes of sleep/);
// On camera: public parts only.
const cam=B.compose({...full,publicOnly:true});assert.deepEqual(cam.sections.map(s=>s.id),['weather','news']);assert.doesNotMatch(cam.text,/rent|Dentist|Battery|Mountain/);
// The day changes at four in the morning.
assert.equal(B.dayKey(at(3,59)),'2026-12-23');assert.equal(B.dayKey(at(4)),'2026-12-24');
// Saying good morning
for(const t of ['bom dia','Bom dia, Jarvis!','bom dia jarvis, tudo bem?','Good morning Jarvis','good morning, how are you?'])assert.equal(Rit.detectCommand(t)?.type,'briefing',t);
assert.equal(Rit.detectCommand('good morning, open Spotify'),null);
assert.ok(V.NAMES.includes('get_briefing'));assert.equal(V.checkArgs('get_briefing',{}).ok,true);
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),app=read('renderer/app.js'),main=read('main.js'),html=read('renderer/index.html');
assert.ok(app.includes("window.addEventListener('focus', () => { void firstUseOfDay(); })"));
assert.ok(html.indexOf('strategy.js')<html.indexOf('daybrief.js')&&html.indexOf('daybrief.js')<html.indexOf('"app.js"'));
assert.ok(main.includes("powerMonitor.on('resume'")&&main.includes("ipcMain.handle('mac:notify', (e, body) => isOurSender(e)"));
assert.ok(!app.includes('new Notification('),'the window has no permission for alerts; the main process sends them');
console.log('daybrief.test.js PASS');
