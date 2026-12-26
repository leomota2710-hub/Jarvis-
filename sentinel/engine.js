'use strict';
// Watches his sources and says what needs him. It runs on the clock of the reminders
// (reminder-scheduler.js) and only reads: it never sends, marks, buys or changes
// anything. Notices are few on purpose: a daily limit, quiet hours, never twice.
const {evaluate}=require('./rules');
const MIN=60000,HOUR=3600000,TICK=MIN;
// How often each outside source is asked, and for how long its last answer still counts.
const REMOTE={google:{every:10*MIN,again:MIN,valid:24*HOUR},mail:{every:20*MIN,valid:2*HOUR},health:{every:3*HOUR,valid:24*HOUR},news:{every:HOUR,valid:6*HOUR}};
// `again`: an old calendar gives no notice, so a Mac that woke before its network asks soon.
const REFUSED=['login','address','invalid','key']; // asking again would not help; he has to fix it
const empty=()=>({asked:0,answer:null,error:null,off:false,pending:null});
function createSentinel({store,local,remote,notify,busy,changed=()=>{},now=()=>Date.now(),deadlineMs=35000}){
 const kept=Object.fromEntries(Object.keys(REMOTE).map(k=>[k,empty()]));
 let calendar={state:'unknown'},lang='en',ticked=0,pruned=0,held=new Set(),closed=false;
 function remoteState(k){
  const c=kept[k],at=c.answer?.at;
  if(c.off)return {state:'off'};
  if(c.answer&&now()-at<=REMOTE[k].valid)return {...c.answer,state:c.error?'stale':'ok',error:c.error||undefined};
  return c.error?{state:'unavailable',error:c.error}:{state:'unknown'};
 }
 function inputs(topics){
  const read=fn=>{try{const v=fn();return v?{state:'ok',at:now(),...v}:{state:'unavailable'};}catch{return {state:'unavailable'};}};
  return {now:now(),lang,topics,calendar,reminders:read(local.reminders),goals:read(local.goals),deliveries:read(local.deliveries),
   google:remoteState('google'),mail:remoteState('mail'),health:remoteState('health'),news:topics.length?remoteState('news'):{state:'off'}};
 }
 function look(prefs){
  const input=inputs(prefs.topics),evaluated=evaluate(input),signals=evaluated.filter(s=>!prefs.muted.includes(s.kind)).map(s=>({...s,...store.get(s.id)}));
  return {input,signals,truncated:!!evaluated.truncated};
 }
 const isQuiet=(p,at)=>{const h=new Date(at).getHours();return p.quietFrom===p.quietTo?false:p.quietFrom<p.quietTo?h>=p.quietFrom&&h<p.quietTo:h>=p.quietFrom||h<p.quietTo;};
 // A failed source keeps its last answer, marked as old, until that is too old to use.
 function refresh(force=false){
  if(closed)return Promise.resolve();
  const p=store.prefs();if(!p.enabled)return Promise.resolve();
  const due=Object.keys(REMOTE).filter(k=>{
   if(k==='news'&&!p.topics.length)return false;
   const {pending,asked,error}=kept[k],{every,again=every}=REMOTE[k];
   return pending||force||!asked||now()-asked>=(REFUSED.includes(error)?12*HOUR:['offline','timeout'].includes(error)?again:every);
  });
  if(!due.length)return Promise.resolve();
  // Each source owns its own in-flight operation and deadline. A hung Garmin
  // token exchange, for example, cannot freeze the calendar or keep pending
  // timer callbacks alive, and a disconnected source cannot restore old data.
  return Promise.all(due.map(k=>{
   const c=kept[k];if(c.pending)return c.pending;c.asked=now();let timer;
   const request=Promise.resolve().then(()=>remote[k]()).catch(()=>({ok:false,error:'offline'}));
   const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve({ok:false,error:'timeout'}),deadlineMs);});
   c.pending=Promise.race([request,timeout]).then(r=>{
    if(closed||kept[k]!==c)return;
    if(r?.off){Object.assign(c,{off:true,answer:null,error:null});return;}
    c.off=false;
    if(r?.ok){const {ok,...answer}=r;c.answer={at:now(),...answer};c.error=null;}else c.error=r?.error||'offline';
   }).finally(()=>{clearTimeout(timer);c.pending=null;});
   return c.pending;
  })).then(()=>{},()=>{});
 }
 function forget(k){if(kept[k])kept[k]=empty();}
 function line(s){return s.title+' · '+s.why;}
 function speak(){
  const p=store.prefs();if(!p.enabled||!p.notices)return;
  const at=now(),fresh=look(p).signals.filter(s=>s.notify&&s.freshness.state==='ok'&&!s.noticed&&!s.answer);
  if(busy()){for(const s of fresh)held.add(s.id);return;} // Lock In or recording: nothing now
  if(isQuiet(p,at))return;
  const midnight=new Date(at);midnight.setHours(0,0,0,0);
  let left=p.limit-store.noticesSince(midnight.getTime());
  const waited=fresh.filter(s=>held.has(s.id));held=new Set();
  const say=(list,body)=>{if(left<=0)return;if(notify({title:'JARVIS',body}))store.noticed(list,at),left--;};
  // What arrived while he was locked in comes back as one notice, if it still matters.
  if(waited.length>1)say(waited,(lang==='pt'?waited.length+' avisos enquanto você estava em foco: ':waited.length+' notices while you were locked in: ')+waited.map(s=>s.title).join('; '));
  else if(waited.length)say(waited,line(waited[0]));
  const others=fresh.filter(s=>!waited.includes(s));
  if(others.length>2)say(others,(lang==='pt'?others.length+' coisas precisam de você: ':others.length+' things need you: ')+others.map(s=>s.title).join('; '));
  else for(const s of others)say([s],line(s));
 }
 return {
  // null: switched off, so nothing keeps running.
  next(){try{return store.prefs().enabled?Math.max(now(),ticked+TICK):null;}catch{return null;}},
  tick(){
   ticked=now();
   if(ticked-pruned>=24*HOUR){pruned=ticked;try{store.prune(ticked);}catch{}}
   // Read a due source before speaking: otherwise its previous answer could
   // trigger an alert a moment before the new read marks it stale.
   return refresh().then(()=>{if(!closed){try{speak();}catch{}changed();}});
  },
  refresh,forget,
  setLang(l){lang=l==='pt'?'pt':'en';},
  // His own calendar lives in the window: it hands over a copy, kept only in memory.
  setCalendar(rows){
   if(!Array.isArray(rows))return false;
   const at=now();
   calendar={state:'ok',at,rows:rows.slice(0,600).filter(e=>e&&typeof e.title==='string'&&e.title.trim()&&Number.isFinite(e.start)&&Number.isFinite(e.end)&&e.end>=e.start&&Math.abs(e.start-at)<800*86400000)
    .map(e=>({title:e.title.slice(0,200),start:e.start,end:e.end,allDay:e.allDay===true}))};
   return true;
  },
  // The one picture for every screen. Read-only; ids are only good for act().
  snapshot(){
   const p=store.prefs();
   if(!p.enabled)return {ok:true,enabled:false,at:now(),prefs:p,signals:[],sources:[]};
   const {input,signals,truncated}=look(p);store.touch(signals.map(s=>s.id),now());
   return {ok:true,enabled:true,at:now(),lang,prefs:p,truncated,
    signals:signals.map(({noticed,answer,notify:_n,...s})=>({...s,status:noticed?'noticed':'new',dismissed:answer==='dismissed',useful:answer==='useful'})),
    sources:['google','calendar','reminders','goals','deliveries','mail','health','news'].map(id=>({id,state:input[id].state,at:input[id].at||null,error:input[id].error||null,skipped:input[id].skipped||0}))};
  },
  act(id,action){
   const p=store.prefs(),s=look(p).signals.find(x=>x.id===id);
   if(action==='mute'&&s)return store.setPrefs({muted:[...p.muted,s.kind]})?{ok:true}:{ok:false,error:'invalid'};
   if(!s||!['dismiss','useful','restore'].includes(action))return {ok:false,error:'not-found'};
   store.answer(s.id,s.kind,{dismiss:'dismissed',useful:'useful',restore:null}[action],now());
   return {ok:true};
  },
  prefs:()=>store.prefs(),
  setPrefs(v){const p=store.setPrefs(v);return p?{ok:true,prefs:p}:{ok:false,error:'invalid'};},
  // Google events for the calendar screen; null when there is no usable answer.
  events(){const g=remoteState('google');return g.state==='ok'||g.state==='stale'?g.rows:null;},
  source:remoteState,close:()=>{closed=true;store.close();}
 };
}
module.exports={createSentinel,REMOTE};
