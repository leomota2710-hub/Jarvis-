'use strict';
// Why JARVIS changed voice, kept on this Mac only: when, the cause and what the service
// said. No keys and nothing of what was spoken. npm run voice shows it.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const NAME='voice-log.txt',KEEP=60,CAUSES=['openai','retry','keychain','nokey','rejected','credits','failed','declined','local','ceiling','blocked'];
// Every key shape the app knows, and any long opaque run of letters and digits (a Garmin key has no fixed start).
const {redactSecrets}=require('./renderer/brain');
const clean=s=>redactSecrets(String(s||'').replace(/\b(?:sk|ek)[-_][\w-]+|\bAIza[\w-]+/g,'…')).replace(/[A-Za-z0-9_+=\/.-]{24,}/g,t=>/\d/.test(t)&&/[A-Za-z].*[A-Za-z].*[A-Za-z]/.test(t)&&!/^(gpt|claude|gemini|whisper)-/.test(t)?'…':t).replace(/\s+/g,' ').slice(0,240);
function add(folder,{cause,detail,version}={},now=new Date()){
 if(!CAUSES.includes(cause))return {ok:false};
 const file=path.join(folder,NAME);
 try{
  let old=[];try{old=fs.readFileSync(file,'utf8').split('\n').filter(Boolean);}catch{}
  fs.writeFileSync(file,[...old,[now.toISOString(),'v'+clean(version),cause,clean(detail)].join(' | ')].slice(-KEEP).join('\n')+'\n',{mode:0o600});
  return {ok:true};
 }catch{return {ok:false};}
}
if(require.main===module){
 const folder=process.platform==='darwin'?path.join(os.homedir(),'Library/Application Support/jarvis'):path.join(os.homedir(),'.config/jarvis');
 try{console.log(fs.readFileSync(path.join(folder,NAME),'utf8').trim().split('\n').slice(-12).join('\n'));}catch{console.log('Ainda não há registro da voz.');}
}
module.exports={add,NAME};
