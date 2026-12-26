'use strict';
// Where the Sentinel looks. Every function here only reads.
const {readInbox}=require('../mail-reader'),{readCalendar}=require('./ical'),Garmin=require('../renderer/garmin'),D=require('../renderer/dashboard');
const DAY=86400000;
const span=(now=Date.now())=>({from:now-31*DAY,to:now+92*DAY}); // what the calendar screen can page through
const local=memory=>({
 reminders:()=>{const {upcoming,ringing}=memory().reminders.list();return {upcoming,ringing};},
 goals:()=>{const r=memory().dispatch('strategy-list');return r.ok?{rows:r.goals}:null;},
 deliveries:()=>{const r=memory().dispatch('core-list');return r.ok?{rows:[...r.jobs,...r.missions].filter(j=>['review','question'].includes(j.status)).map(j=>({id:j.id,agent:String(j.agent?.name||'JARVIS')}))}:null;}
});
function remote({credentials,news,calendar=readCalendar,mail=readInbox,garmin=Garmin.fetchHealth}){
 return {
  google:()=>credentials(async v=>{
   if(!v.calendarUrl)return {off:true};
   const r=await calendar(v.calendarUrl,span());
   return r.ok?{ok:true,at:r.at,rows:r.events,skipped:r.skipped}:r;
  }),
  mail:()=>credentials(async v=>{
   if(!v.mailUser||!v.mailPassword)return {off:true};
   const r=await mail({user:v.mailUser,password:v.mailPassword});
   return r.ok?{ok:true,at:r.checkedAt,count:r.importantCount,rows:r.important}:r;
  }),
  health:()=>credentials(async v=>{
   if(!v.garmin)return {off:true};
   let r;try{r=await garmin(v.garmin,{});}catch(err){return {ok:false,error:/\b40[013]\b/.test(String(err?.message))?'key':'offline'};}
   const last=r.series.sleep.at(-1);
   if(!last&&r.data.sleepError)return {ok:false,error:'offline'};
   return {ok:true,date:last?.date||D.dateKey(new Date(0)),seconds:last?.seconds??null};
  }),
  news:async()=>{const r=await news();return r.ok?{ok:true,at:r.fetchedAt,rows:r.items.map(n=>({title:n.title,source:n.source,link:n.link}))}:{ok:false,error:'offline'};}
 };
}
module.exports={local,remote,span};
