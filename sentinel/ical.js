'use strict';
// One Google Calendar, read-only, through its secret iCal address. That address
// is a key: anyone who has it can read the calendar, so it is kept encrypted with
// the other keys and never reaches the window. Only title, start and end are kept.
const HOST='calendar.google.com',MAX_BYTES=8e6,TIMEOUT=20000,DAY=86400000;
// The parser runs in the main process. A small malicious/old recurring series
// must not block Electron indefinitely, and no truncated result may look complete.
// The days walked are cheap and the clock times are not, so each has its own limit; both
// are far above a real calendar, because what is cut here is an appointment he loses.
const MAX_EVENTS=50000,MAX_ROWS=1000,MAX_DAYS=400000,MAX_TIMES=20000;
const DAYS=['SU','MO','TU','WE','TH','FR','SA'];
function checkAddress(value){
 let u;try{u=new URL(String(value||'').trim());}catch{return null;}
 if(u.protocol!=='https:'||u.hostname!==HOST||u.port||u.username||u.password||u.search||u.hash)return null;
 return /^\/calendar\/ical\/[^/]{3,300}\/private-[a-z0-9]{8,80}\/basic\.ics$/i.test(u.pathname)?u.href:null;
}
// Lines of 75 bytes are folded; a parameter may hold ':' inside quotes.
function property(line){
 let quoted=false,i=0;
 for(;i<line.length;i++){if(line[i]==='"')quoted=!quoted;else if(line[i]===':'&&!quoted)break;}
 if(i===line.length)return null;
 const [name,...params]=line.slice(0,i).match(/(?:[^;"]|"[^"]*")+/g)||[''];
 return {name:name.toUpperCase(),value:line.slice(i+1),params:Object.fromEntries(params.map(p=>{const at=p.indexOf('=');return [p.slice(0,at).toUpperCase(),p.slice(at+1).replace(/^"|"$/g,'')];}))};
}
const text=s=>s.replace(/\\n/gi,' ').replace(/\\([,;\\])/g,'$1').replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g,' ').replace(/\s+/g,' ').trim().slice(0,200);

const formats=new Map();
function offset(zone,at){
 let f=formats.get(zone);
 if(!f){f=new Intl.DateTimeFormat('en-US',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'});formats.set(zone,f);}
 const p=Object.fromEntries(f.formatToParts(at).map(x=>[x.type,Number(x.value)]));
 return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second)-Math.floor(at/1000)*1000;
}
// wall: the clock on the wall written as if it were UTC.
function instant(wall,zone){
 if(zone==='UTC')return wall;
 if(!zone){const d=new Date(wall);return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds()).getTime();}
 const first=wall-offset(zone,wall);return wall-offset(zone,first);
}
function when(p){
 const m=/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(p.value.trim());if(!m)return null;
 const wall=Date.UTC(+m[1],+m[2]-1,+m[3],+(m[4]||0),+(m[5]||0),+(m[6]||0));
 const d=new Date(wall);
 if(d.getUTCFullYear()!==+m[1]||d.getUTCMonth()!==+m[2]-1||d.getUTCDate()!==+m[3]||d.getUTCHours()!==+(m[4]||0)||d.getUTCMinutes()!==+(m[5]||0)||d.getUTCSeconds()!==+(m[6]||0))return null;
 let zone=m[7]?'UTC':p.params.TZID||'';
 if(zone&&zone!=='UTC')try{offset(zone,0);}catch{return null;} // never invent a local time for an unknown zone
 return {wall,zone,allDay:!m[4],at:instant(wall,m[4]?zone:'')};
}
function duration(s){
 const m=/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s);
 return m?(+(m[1]||0)*7+ +(m[2]||0))*DAY+ +(m[3]||0)*3600000+ +(m[4]||0)*60000+ +(m[5]||0)*1000:0;
}
const KNOWN=['FREQ','INTERVAL','COUNT','UNTIL','BYDAY','BYMONTHDAY','BYMONTH','WKST'];
// A rule this reader does not know is refused, never guessed.
function rule(value){
 const r=Object.fromEntries(value.split(';').map(x=>x.toUpperCase().split('=')));
 if(Object.keys(r).some(k=>!KNOWN.includes(k))||!['DAILY','WEEKLY','MONTHLY','YEARLY'].includes(r.FREQ))return null;
 const by=(r.BYDAY||'').split(',').filter(Boolean).map(x=>/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x));
 const numbers=s=>(s||'').split(',').filter(Boolean).map(Number);
 const out={freq:r.FREQ,every:Number(r.INTERVAL||1),count:r.COUNT?Number(r.COUNT):null,until:r.UNTIL||'',days:by.map(m=>m&&{n:Number(m[1]||0),day:DAYS.indexOf(m[2])}),monthDays:numbers(r.BYMONTHDAY),months:numbers(r.BYMONTH),week:Math.max(0,DAYS.indexOf(r.WKST||'MO'))};
 if(by.includes(null)||!Number.isInteger(out.every)||out.every<1||out.count!==null&&!(Number.isInteger(out.count)&&out.count>0)||[...out.monthDays,...out.months].some(n=>!Number.isInteger(n)))return null;
 if(out.days.some(d=>d.n)&&(out.freq==='DAILY'||out.freq==='WEEKLY'))return null;
 if(out.freq==='YEARLY'&&out.days.length&&!out.months.length)return null;
 return out;
}
function falls(r,day,start){
 const d=new Date(day*DAY),s=new Date(start*DAY),dow=d.getUTCDay(),dom=d.getUTCDate(),month=d.getUTCMonth();
 const last=new Date(Date.UTC(d.getUTCFullYear(),month+1,0)).getUTCDate();
 if(r.months.length&&!r.months.includes(month+1))return false;
 if(r.monthDays.length&&!r.monthDays.some(n=>n>0?n===dom:last+n+1===dom))return false;
 if(r.days.length&&!r.days.some(x=>x.day===dow&&(!x.n||(x.n>0?Math.ceil(dom/7)===x.n:Math.ceil((last-dom+1)/7)===-x.n))))return false;
 if(r.freq==='DAILY')return (day-start)%r.every===0;
 if(r.freq==='WEEKLY'){
  const monday=(n,w)=>n-(w-r.week+7)%7;
  return (monday(day,dow)-monday(start,s.getUTCDay()))/7%r.every===0&&(r.days.length>0||dow===s.getUTCDay());
 }
 const free=r.days.length||r.monthDays.length;
 if(r.freq==='MONTHLY')return ((d.getUTCFullYear()-s.getUTCFullYear())*12+month-s.getUTCMonth())%r.every===0&&(!!free||dom===s.getUTCDate());
 return (d.getUTCFullYear()-s.getUTCFullYear())%r.every===0&&(r.months.length>0||month===s.getUTCMonth())&&(!!free||dom===s.getUTCDate());
}
// Returns the events between two moments. `skipped` counts what could not be read and
// may belong between them: an unreadable event of years ago is not a partial reading.
function parse(source,{from,to,self='',near=Date.now()}){
 const lines=String(source).replace(/\r?\n[ \t]/g,'').split(/\r?\n/);
 if(!/^BEGIN:VCALENDAR/i.test(lines[0]||''))throw Object.assign(Error('format'),{code:'format'});
 const events=[];let e=null,depth=0,skipped=0,days=0,times=0;
 for(const line of lines){
  if(/^BEGIN:VEVENT$/i.test(line)){if(events.length>=MAX_EVENTS){skipped++;continue;}e={ex:[],guests:[]};depth=0;continue;}
  if(!e)continue;
  if(/^BEGIN:/i.test(line)){depth++;continue;}
  if(/^END:VEVENT$/i.test(line)){events.push(e);e=null;continue;}
  if(/^END:/i.test(line)){depth--;continue;}
  if(depth)continue; // an alarm inside the event has its own fields
  const p=property(line);if(!p)continue;
  if(p.name==='EXDATE')for(const value of p.value.split(','))e.ex.push(when({...p,value}));
  else if(p.name==='ATTENDEE')e.guests.push(p);
  else if(p.name==='RDATE'||p.name==='EXRULE'||p.name==='RRULE'&&e.RRULE){e.unknown=true;if(p.name!=='EXRULE')e.RDATE=true;}
  else e[p.name]=p;
 }
 const moved=new Map();
 for(const x of events)if(x['RECURRENCE-ID']){const at=when(x['RECURRENCE-ID']);if(at)moved.set(x.UID?.value+'|'+at.at,x);}
 const rows=[];
 const gone=x=>x.STATUS?.value==='CANCELLED'||!!self&&x.guests.some(g=>g.params.PARTSTAT==='DECLINED'&&g.value.toLowerCase()==='mailto:'+self);
 const put=(x,at,end,allDay,ownId)=>{
  if(gone(x)||at>=to||Math.max(end,at+1)<=from)return;
  rows.push({id:(x.UID?.value||'')+'|'+ownId,title:text(x.SUMMARY?.value||'')||'…',start:at,end,allDay,busy:x.TRANSP?.value!=='TRANSPARENT'});
 };
 const day8=s=>{const m=/^(\d{4})(\d\d)(\d\d)/.exec(s||'');return m?Date.UTC(+m[1],+m[2]-1,+m[3]):NaN;};
 // Certainly over before the window, whatever its zone or rule. In doubt, false.
 const over=x=>{
  if(x.RDATE)return false;
  const until=x.RRULE?day8(/UNTIL=(\d{8})/i.exec(x.RRULE.value)?.[1]):day8(x.DTSTART?.value);
  const length=x.DTEND?day8(x.DTEND.value)-day8(x.DTSTART?.value):x.DURATION?duration(x.DURATION.value):0;
  return until+Math.max(0,length)+2*DAY<from;
 };
 for(const x of events){
  if(over(x))continue;
  const start=x.DTSTART&&when(x.DTSTART);if(!start){skipped++;continue;}
  const end=x.DTEND&&when(x.DTEND),recurrence=x['RECURRENCE-ID']&&when(x['RECURRENCE-ID']);
  if((x.DTEND&&!end)||(x['RECURRENCE-ID']&&!recurrence)||x.ex.includes(null)){skipped++;continue;}
  const length=Math.max(0,end?(start.allDay?end.wall-start.wall:end.at-start.at):x.DURATION?duration(x.DURATION.value):start.allDay?DAY:0);
  // All-day dates are local calendar dates, not fixed 24-hour durations (DST).
  const endOf=(at,wall)=>start.allDay?instant(wall+length,''):at+length;
  if(recurrence||!x.RRULE){put(x,start.at,endOf(start.at,start.wall),start.allDay,(recurrence||start).at);if(x.unknown)skipped++;continue;}
  const r=rule(x.RRULE.value);if(!r||x.unknown){skipped++;continue;}
  const first=Math.floor(start.wall/DAY),clock=start.wall-first*DAY,until=r.until?when({value:r.until,params:x.DTSTART.params}):null;
  if(r.until&&!until){skipped++;continue;}
  const last=until?until.allDay?until.at+DAY-1:until.at:Infinity,out=new Set(x.ex.filter(Boolean).map(d=>d.at));
  const lastDay=Math.ceil(to/DAY)+1,earliest=Math.max(first,Math.floor((from-length)/DAY)-1);let n=0,begin=r.count?first:earliest,step=1;
  // For uncomplicated daily rules, jump directly to the first relevant occurrence
  // and count skipped occurrences arithmetically, rather than revisiting decades.
  if(r.freq==='DAILY'&&!r.days.length&&!r.monthDays.length&&!r.months.length){n=Math.ceil((earliest-first)/r.every);begin=first+n*r.every;step=r.every;}
  for(let day=begin;day<=lastDay;day+=step){
   if(++days>MAX_DAYS||times>=MAX_TIMES){skipped++;break;}
   if(day!==first&&!falls(r,day,first))continue;
   if(r.count&&++n>r.count)break;
   times++;
   const wall=day*DAY+clock,at=instant(wall,start.allDay?'':start.zone);
   if(at>last)break;
   if(!out.has(at)&&!moved.has(x.UID?.value+'|'+at))put(x,at,endOf(at,wall),start.allDay,at);
  }
 }
 // Past the limit, what stays is what is closest to now.
 if(rows.length>MAX_ROWS){
  const far=e=>e.end<=near?1e15+near-e.end:Math.max(0,e.start-near);
  skipped+=rows.length-MAX_ROWS;rows.sort((a,b)=>far(a)-far(b)).length=MAX_ROWS;
 }
 return {events:rows.sort((a,b)=>a.start-b.start),skipped};
}
async function readCalendar(address,{from,to,fetchFn=fetch}={}){
 const url=checkAddress(address);if(!url)return {ok:false,error:'invalid'};
 try{
  const res=await fetchFn(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(TIMEOUT)});
  if(!res.ok)return {ok:false,error:[401,403,404,410].includes(res.status)?'address':'offline'};
  if(Number(res.headers.get('content-length'))>MAX_BYTES)return {ok:false,error:'large'};
  const chunks=[];let size=0;
  for await(const c of res.body){size+=c.length;if(size>MAX_BYTES)return {ok:false,error:'large'};chunks.push(c);}
  let self='';try{self=decodeURIComponent(url.split('/')[5]).toLowerCase();}catch{}
  return {ok:true,at:Date.now(),...parse(Buffer.concat(chunks).toString('utf8'),{from,to,self})};
 }catch(err){return {ok:false,error:err?.code==='format'?'format':err?.name==='TimeoutError'?'timeout':'offline'};}
}
module.exports={checkAddress,parse,readCalendar,instant};
