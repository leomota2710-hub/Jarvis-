// Fixed macOS speech output. Text travels via stdin, never shell arguments.
// A single cancellable process; no files, network or credentials.
'use strict';
const {spawn}=require('node:child_process');
function createSystemVoice({platform=process.platform,spawnImpl=spawn}={}){
 let active=null, generation=0;
 function stop(){
   generation++;
   if(active){const prev=active;active=null;prev.finish({ok:false,cancelled:true});try{prev.child.kill();}catch{}}
 }
 async function speak(payload){
   if(platform!=='darwin')return {ok:false,error:'System voice requires macOS'};
   const text=typeof payload?.text==='string'?payload.text.replace(/\[\[|\]\]/g,'').trim():'';
   if(!text||text.length>4000)return {ok:false,error:'Invalid speech text'};
   stop();const gen=generation;
   const args=['-r',payload.deep===false?'185':'160','-f','-'];
   const preferred=payload.feminine===true?(payload.lang==='pt'?'Luciana':'Kate'):(payload.lang==='pt'?'Felipe':'Daniel');
   function run(a){
     return new Promise(resolve=>{
       if(gen!==generation)return resolve({ok:false,cancelled:true});
       let child,timer,settled=false;
       const finish=result=>{if(settled)return;settled=true;clearTimeout(timer);if(active?.child===child)active=null;resolve(result)};
       try{
         child=spawnImpl('/usr/bin/say',a,{stdio:['pipe','ignore','ignore'],shell:false});
         active={child,finish};
         child.once('error',()=>finish({ok:false,error:'System speech unavailable'}));
         child.once('close',code=>finish({ok:code===0,error:code===0?undefined:'System speech failed'}));
         child.stdin.on('error',()=>{});
         child.stdin.end(text);
         timer=setTimeout(()=>{try{child.kill();}catch{}finish({ok:false,error:'System speech timed out'});},Math.max(15000,text.length*120));
       }catch{finish({ok:false,error:'System speech unavailable'});}
     });
   }
   const first=await run(['-v',preferred,...args]);
   if(first.ok||first.cancelled||gen!==generation)return first;
   // Named voice may not be installed; macOS default still speaks.
   return run(args);
 }
 return {speak,stop};
}
module.exports={createSystemVoice};
