'use strict';
// Plays a playlist in the Spotify app already on this Mac. Fixed AppleScript,
// values only as arguments, no account data and no API key. Works with the free
// plan too, where Spotify itself decides the order and may play adverts.
const fs=require('fs'),path=require('path'),os=require('os');
const OSA='/usr/bin/osascript',URI=/^spotify:(playlist|album|artist):[A-Za-z0-9]{22}$/;
// Accepts what "Share" in Spotify gives: a link or a URI.
function toUri(value){
 const s=String(value||'').trim();
 if(URI.test(s))return s;
 const m=/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]{2,8}\/)?(playlist|album|artist)\/([A-Za-z0-9]{22})(?:[/?#]|$)/.exec(s);
 return m?'spotify:'+m[1]+':'+m[2]:null;
}
const tell=(...lines)=>['on run argv','tell application "Spotify"',...lines,'end tell','end run'].flatMap(l=>['-e',l]);
const READ=tell('set s to (player state as text) & linefeed & (sound volume as text) & linefeed & (shuffling as text)','try','set s to s & linefeed & (name of current track) & linefeed & (artist of current track)','end try','return s');
// Starts silent and rises to the wanted volume in about three seconds.
const PLAY=tell('set goal to (item 2 of argv) as integer','try','set sound volume to 0','play track (item 1 of argv)','try','set shuffling to true','end try',
 'repeat with i from 1 to 10','set sound volume to (goal * i div 10)','delay 0.25','end repeat',
 'on error m number n','set sound volume to goal','error m number n','end try');
const VOLUME=tell('set sound volume to ((item 1 of argv) as integer)');
// The end of a session: fades, pauses, and puts volume and shuffle back.
const REST=tell('set was to sound volume','if (player state as text) is "playing" then','repeat with i from 7 to 0 by -1','set sound volume to (was * i div 8)','delay 0.15','end repeat','pause','end if',
 'set sound volume to ((item 1 of argv) as integer)','try','set shuffling to ((item 2 of argv) is "true")','end try');
const TOGGLE=tell('playpause');
const NEXT=tell('next track');
const level=v=>Math.min(100,Math.max(0,Math.round(Number(v)||0)));
function reason(r){
 const e=String(r.err||'');
 if(/-1743|not allowed|not authori[sz]ed/i.test(e))return 'permission';
 if(/-600|-1728.*application|isn.t running/i.test(e))return 'closed';
 return r.timedOut?'timeout':'failed';
}
function createSpotify({execFile,platform=process.platform,exists=fs.existsSync,wait=ms=>new Promise(r=>setTimeout(r,ms)),front=()=>{}}){
 let before=null,volume=45,ducked=false,asked=0,line=Promise.resolve();
 // One command at a time, in the order asked, so a fade never fights the next step.
 const queue=fn=>{const r=line.then(fn);line=r.catch(()=>{});return r;};
 const run=(cmd,args,timeout=15000)=>new Promise(res=>execFile(cmd,args,{timeout,maxBuffer:1e5},(err,out,stderr)=>res({ok:!err,out:String(out||''),err:String(stderr||''),timedOut:!!(err&&err.killed)})));
 const installed=()=>platform==='darwin'&&[path.join('/Applications','Spotify.app'),path.join(os.homedir(),'Applications','Spotify.app')].some(p=>exists(p));
 async function status(){
  const r=await run(OSA,READ);if(!r.ok)return {ok:false,error:reason(r)};
  const [state,vol,shuffle,name='',artist='']=r.out.replace(/\n$/,'').split('\n');
  return {ok:true,playing:state==='playing',volume:Number(vol),shuffling:shuffle==='true',track:name.slice(0,200),artist:artist.slice(0,200)};
 }
 function play(o){const mine=++asked;return queue(()=>start(o||{},mine));}
 async function start({uri,volume:want},mine){
  const target=toUri(uri);
  if(!target)return {ok:false,error:'link'};
  if(!installed())return {ok:false,error:'missing'};
  await run('/usr/bin/open',['-g','-a','Spotify']);
  // A permission question on screen can take a while the first time.
  let now={ok:false,error:'closed'};
  for(let i=0;i<12&&mine===asked;i++){now=await status();if(now.ok||now.error==='permission')break;await wait(1000);}
  if(mine!==asked)return {ok:false,error:'stopped'};
  if(!now.ok)return now;
  before=before||{volume:now.volume,shuffling:now.shuffling};
  volume=level(want);ducked=false;
  const r=await run(OSA,[...PLAY,target,String(volume)],20000);
  front(); // "play track" brings Spotify forward
  if(!r.ok)return {ok:false,error:reason(r)};
  const after=await status();
  return after.ok&&after.playing?after:{ok:false,error:'silent'};
 }
 const setVolume=v=>queue(()=>volumeNow(v)),duck=on=>queue(()=>duckNow(on)),toggle=()=>queue(toggleNow),next=()=>queue(nextNow),rest=()=>{asked++;return queue(restNow);};
 async function volumeNow(v){volume=level(v);const r=await run(OSA,[...VOLUME,String(ducked?Math.round(volume*.3):volume)]);return {ok:r.ok};}
 async function duckNow(on){if(!before||ducked===(on===true))return {ok:true};ducked=on===true;const r=await run(OSA,[...VOLUME,String(ducked?Math.round(volume*.3):volume)]);return {ok:r.ok};}
 async function toggleNow(){const r=await run(OSA,TOGGLE);return r.ok?status():{ok:false,error:reason(r)};}
 async function nextNow(){const r=await run(OSA,NEXT);if(!r.ok)return {ok:false,error:reason(r)};await wait(500);return status();}
 async function restNow(){
  if(!before)return {ok:true};
  const was=before;before=null;ducked=false;
  const r=await run(OSA,[...REST,String(level(was.volume)),String(was.shuffling===true)]);
  return {ok:r.ok};
 }
 return {installed,status,play,setVolume,duck,toggle,next,rest,active:()=>!!before};
}
module.exports={createSpotify,toUri};
