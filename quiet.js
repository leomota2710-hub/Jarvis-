'use strict';
// What stays silent on this Mac while he is locked in or recording. Mac alerts
// from JARVIS are held here, in the main process, so a closed window is silent
// too. Apple offers no way for an app to switch Do Not Disturb on; the only
// supported route is a shortcut he makes himself, run by its exact name.
const MODES=['lockin','recording'],ON='JARVIS Lock In',OFF='JARVIS Lock Out',CMD='/usr/bin/shortcuts';
function createQuiet({notify,execFile,platform=process.platform}){
 const on=new Set();let held=0,focused=false;
 const run=args=>new Promise(res=>execFile(CMD,args,{timeout:15000,maxBuffer:1e6},(err,out)=>res({ok:!err,out:String(out||'')})));
 // kind 'reminder': one he set himself for this very time.
 function gate(note,kind){
  if(on.has('recording')){held++;return false;}
  if(!on.has('lockin'))return notify(note);
  if(kind==='reminder')return notify({...note,silent:true});
  held++;return false;
 }
 function set(mode,active){
  if(!MODES.includes(mode))return {ok:false};
  if(active===true){if(!on.size)held=0;on.add(mode);}else on.delete(mode);
  return {ok:true,active:[...on],held};
 }
 async function macFocus(active){
  if(platform!=='darwin')return {ok:false,error:'unsupported'};
  if(!active&&!focused)return {ok:true};
  const list=await run(['list']);
  if(!list.ok)return {ok:false,error:'unsupported'};
  const names=list.out.split('\n').map(s=>s.trim());
  if(active&&!(names.includes(ON)&&names.includes(OFF)))return {ok:false,error:'missing'};
  const r=await run(['run',active?ON:OFF]);
  if(r.ok)focused=active===true;
  return r.ok?{ok:true}:{ok:false,error:'failed'};
 }
 return {gate,set,macFocus,active:m=>on.has(m),clear(){on.clear();}};
}
module.exports={createQuiet,ON,OFF};
