'use strict';
// The channels of the Executive Intelligence screen, without Electron, so that every rule can
// be tested. The window sends intentions. Whether there is a person, what may be approved and
// what the Mac asks are decided here. Unknown fields are ignored. Contract: EXECUTIVE-REVIEW.md.
const {LIMIT}=require('./ledger');
const CHANGES=['settle','settle-bulk','edit','remove','restore','unbin','erase','schedule'];
const REMOVES=['remove','erase','schedule']; // allowed with memory writing off: nothing new is written about him
const fail=(error,why)=>({ok:false,error,...(why?{why}:{})});
const NOT_BUILT={state:'not-built',rows:[]};
function createExecutive({store,decisions=async()=>[],presence,confirm,writing=()=>false,recording=()=>false,rearm=()=>{},now=()=>new Date()}){
 // One change at a time, its question included.
 let line=Promise.resolve();
 const inTurn=fn=>{const p=line.then(fn);line=p.catch(()=>{});return p;};
 const known=async p=>(await decisions(p)).filter(d=>['current','conflict'].includes(d.state));
 async function review(p){
  if(recording())return fail('recording');
  const s=store(),pt=p?.lang==='pt',got=await known(p).catch(e=>{if(e?.message==='vault')throw e;return null;});
  if(recording())return fail('recording');
  const g=s.ledger.page({decisions:got||[],pt}),area=rows=>({state:rows.length?'ok':'empty',rows});
  // Without the decisions nothing can be said to be free of contradictions, so nothing goes together.
  return {ok:true,contract:'executive.review',version:1,at:now().toISOString(),week:s.weekly.week(),schedule:s.weekly.get(),writing:writing(),
   checked:{memories:true,decisions:got!==null},decide:area(g.decide),
   memory:{...area(g.memory),limit:LIMIT,waiting:g.waiting,postponed:g.postponed,bulk:got?g.bulk:[]},
   objectives:NOT_BUILT,recommendations:{...NOT_BUILT,limit:3}};
 }
 async function agreed(plan){
  let yes=false;try{yes=await confirm(plan)===true;}catch{}
  return !yes?fail('declined'):recording()?fail('recording'):null;
 }
 function read(action,p){
  const s=store(),pt=p.lang==='pt';
  if(action==='list')return {ok:true,rows:s.ledger.list(pt)};
  if(action==='bin')return {ok:true,rows:s.ledger.bin(pt)};
  if(action==='history')return s.ledger.history(p.id,pt);
  return fail('invalid');
 }
 async function change(action,p){
  const s=store(),pt=p.lang==='pt',off=()=>!REMOVES.includes(action)&&writing()!==true;
  if(off())return fail('off');
  if(action==='edit')return s.ledger.edit(p,pt);
  if(action==='remove')return s.ledger.remove(p);
  if(action==='unbin')return s.ledger.unbin(p,pt);
  if(action==='restore')return s.ledger.restore(p,pt);
  if(action==='schedule'){const r=s.weekly.set(p);if(r.ok)rearm();return r;}
  if(action==='erase'){
   const r=s.ledger.erase(p,{dry:true});if(!r.ok)return r;
   const no=await agreed({...r.plan,kind:'erase',lang:p.lang});return no||s.ledger.erase(p);
  }
  // The decisions are read again after the question: one recorded meanwhile counts.
  const o=async()=>({pt,until:s.weekly.next(),decisions:await known(p)});
  if(action==='settle'){
   const r=s.ledger.settle(p,{...await o(),dry:true});if(!r.ok)return r;
   if(r.ask){const no=await agreed({...r.plan,kind:p.choice==='replace'?'replace':'approve',lang:p.lang});if(no)return no;}
   const at=await o();return off()?fail('off'):recording()?fail('recording'):s.ledger.settle(p,at);
  }
  const r=s.ledger.settleBulk(p.items,{...await o(),dry:true});if(!r.ok)return r;
  const no=await agreed({...r.plan,kind:'approve-many',lang:p.lang});if(no)return no;
  const at=await o();return off()?fail('off'):recording()?fail('recording'):s.ledger.settleBulk(p.items,at);
 }
 const safe=fn=>Promise.resolve().then(fn).catch(e=>e?.message==='vault'?fail('vault'):fail('unavailable'));
 return {
  review:p=>safe(()=>review(p&&typeof p==='object'?p:{})),
  memory:(action,payload)=>safe(()=>{
   const p=payload&&typeof payload==='object'?payload:{};
   if(recording())return fail('recording');
   if(!CHANGES.includes(action))return read(action,p);
   // A real click or key, seen by the main process, is good for one change.
   if(!presence.take(false))return fail('person');
   return inTurn(()=>change(action,p));
  })
 };
}
module.exports={createExecutive};
