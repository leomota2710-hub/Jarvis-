'use strict';
// Native notifications. Electron shows them itself; if it reports a failure
// (from Electron 42 on, unsigned apps are refused by macOS), the system's own
// script tool shows the same text. The text is passed as an argument, never
// as script code.
const SCRIPT=['-e','on run argv','-e','display notification (item 2 of argv) with title (item 1 of argv) sound name "Glass"','-e','end run'];
function createNotifier({Notification,execFile,platform=process.platform,onClick}){
 const alive=new Set(); // a collected notification loses its click
 function fallback(title,body){
  if(platform==='darwin')execFile('/usr/bin/osascript',[...SCRIPT,title,body],{timeout:10000},()=>{});
 }
 return function notify({title,body}){
  const text=String(body||'').slice(0,240),head=String(title||'JARVIS').slice(0,60);
  let failed=false;
  const fail=()=>{if(!failed){failed=true;fallback(head,text);}};
  try{
   if(!Notification.isSupported()){fail();return platform==='darwin';}
   const n=new Notification({title:head,body:text,sound:'Glass'});
   alive.add(n);if(alive.size>50)alive.delete(alive.values().next().value);
   n.on('click',()=>{alive.delete(n);onClick();});
   n.on('close',()=>alive.delete(n));
   n.on('failed',()=>{alive.delete(n);fail();});
   n.show();
   return true;
  }catch{fail();return platform==='darwin';}
 };
}
module.exports={createNotifier};
