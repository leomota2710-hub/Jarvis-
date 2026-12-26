'use strict';
// Rings reminders from the main process, so they work with the window closed
// or hidden. One timer, set for the next reminder and never longer than a
// minute, so a clock change or a nap of the Mac cannot leave it far behind.
// It is the only clock in the app: other work that waits for a time (the Sentinel)
// joins as a job, {next(): moment or null, tick()}.
const MAX_WAIT=60000,SEPARATE=3;
const R=require('./renderer/reminders');
function createScheduler({reminders,notify,emit,jobs=[],now=()=>Date.now(),setTimer=setTimeout,clearTimer=clearTimeout}){
 let timer=null,stopped=false;
 const when=j=>{try{return j.next();}catch{return null;}}; // a broken job never silences a reminder
 function arm(){
  if(timer!==null){clearTimer(timer);timer=null;}
  if(stopped)return;
  let next=null;
  try{next=reminders().nextDue();}catch{}
  for(const j of jobs){const at=when(j);if(at!==null&&(next===null||at<next))next=at;}
  if(next===null)return; // nothing scheduled, nothing running
  timer=setTimer(check,Math.min(MAX_WAIT,Math.max(0,next-now())));
 }
 function check(){
  timer=null;
  let rang=[];
  try{rang=reminders().ring(now());}catch{}
  if(rang.length){
   if(rang.length<=SEPARATE)for(const r of rang)notify({title:'JARVIS',body:[r.text,R.lateLabel(r,'en')].filter(Boolean).join(' · ')});
   else notify({title:'JARVIS',body:rang.length+' reminders: '+rang.slice(0,SEPARATE).map(r=>r.text).join('; ')+'…'});
   emit(rang);
  }
  for(const j of jobs){const at=when(j);if(at!==null&&at<=now())try{void Promise.resolve(j.tick()).catch(()=>{});}catch{}}
  arm();
  return rang;
 }
 return {arm,check,stop(){stopped=true;arm();}};
}
module.exports={createScheduler,MAX_WAIT};
