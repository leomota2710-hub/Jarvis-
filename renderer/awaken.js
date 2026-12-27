// JARVIS waking up, the first time the app opens each day. It loads before the
// rest of the interface so that nothing flashes behind it, and any key or
// click ends it.
(function(global){
'use strict';
const KEY='awakenedOn',LENGTH=4500;
// A day turns at 04:00 on the clock, as it does for the briefing, also on the days the clock changes.
function dayKey(now){const d=new Date(now);if(d.getHours()<4)d.setDate(d.getDate()-1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function due(last,now,still){return !still&&last!==dayKey(now);}
let finish=()=>{};
const done=new Promise(resolve=>{finish=resolve;});
function start(){
 const body=global.document.body,wrap=()=>global.document.querySelector('#orbWrap');
 let last='';try{last=JSON.parse(global.localStorage.getItem('jarvis.'+KEY)||'""');}catch{}
 const now=Date.now(),still=global.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!due(last,now,still)){finish();return;}
 try{global.localStorage.setItem('jarvis.'+KEY,JSON.stringify(dayKey(now)));}catch{}
 body.classList.add('awakening');
 let timer=0;
 const end=()=>{
  if(!body.classList.contains('awakening'))return;
  clearTimeout(timer);global.removeEventListener('keydown',end,true);global.removeEventListener('pointerdown',end,true);
  const w=wrap();if(w)delete w.dataset.wakeStart;body.classList.add('awake');body.classList.remove('awakening');
  setTimeout(()=>body.classList.remove('awake'),1200);finish();
 };
 // The clock starts with the first painted frame, not while files still load.
 global.addEventListener('load',()=>global.requestAnimationFrame(()=>{if(!body.classList.contains('awakening'))return;const w=wrap();if(w)w.dataset.wakeStart=String(global.performance.now());timer=setTimeout(end,LENGTH);}),{once:true});
 global.addEventListener('keydown',end,true);global.addEventListener('pointerdown',end,true);
}
const api={dayKey,due,done,LENGTH};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
global.JarvisAwaken=api;
if(global.document?.body)start();
})(typeof window!=='undefined'?window:globalThis);
