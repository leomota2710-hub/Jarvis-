'use strict';
// Nothing is sent to the technical repository until a stranger's view of it says
// "not found". A public one answers 200. In doubt (no network, limits), it waits.
const {memoryIdentity}=require('../local-profile');
async function hiddenFromStrangers(url,fetchImpl=fetch){
 const id=memoryIdentity(url,'jarvis-cortex');if(!id)return false;
 try{const r=await fetchImpl('https://github.com/'+id,{redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(10000)});return r.status===404;}catch{return false;}
}
module.exports={hiddenFromStrangers};
