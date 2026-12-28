// Fixed macOS speech output. Text travels via stdin, never shell arguments.
// A single cancellable process; no files, network or credentials.
'use strict';
const {spawn}=require('node:child_process');
function createSystemVoice({platform=process.platform,spawnImpl=spawn,limit=text=>Math.max(15000,text.length*120)}={}){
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
   // Most Macs lack the first choice, and the default voice may be a man: keep to the
   // same kind of voice for as long as one is installed.
   const names=payload.feminine===true?(payload.lang==='pt'?['Luciana','Joana']:['Kate','Serena','Moira','Karen','Samantha']):(payload.lang==='pt'?['Felipe']:['Daniel']);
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
         timer=setTimeout(()=>{try{child.kill();}catch{}finish({ok:false,late:true,error:'System speech timed out'});},limit(text));
       }catch{finish({ok:false,error:'System speech unavailable'});}
     });
   }
   for(const name of names){
     const r=await run(['-v',name,...args]);
     // One that hangs is not a missing voice: another name would only make him wait as long again.
     if(r.ok||r.cancelled||r.late||gen!==generation)return r;
   }
   // None of them is installed; macOS default still speaks.
   return run(args);
 }
 return {speak,stop};
}
module.exports={createSystemVoice};
