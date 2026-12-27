'use strict';
// The channels of the Executive Intelligence screen, without Electron, so that every rule can
// be tested. The window sends intentions. Whether there is a person, what may be approved and
// what the Mac asks are decided here. Unknown fields are ignored. Contract: EXECUTIVE-REVIEW.md.
const {LIMIT}=require('./ledger');
const CHANGES=['add','settle','settle-bulk','edit','remove','restore','unbin','erase','schedule','vault-forget'];
const REMOVES=['remove','erase','schedule','vault-forget']; // allowed with memory writing off: nothing new is written about him
const fail=(error,why)=>({ok:false,error,...(why?{why}:{})});
const NOT_BUILT={state:'not-built',rows:[]};
function createExecutive({store,decisions=async()=>({rows:[],personal:'none',technical:'none'}),vaults=null,presence,confirm,writing=()=>false,recording=()=>false,rearm=()=>{},now=()=>new Date()}){
 // One change at a time, its question included.
 let line=Promise.resolve();
 const inTurn=fn=>{const p=line.then(fn);line=p.catch(()=>{});return p;};
 // His decisions that hold, and whether every vault that is set up could be read.
 async function known(p){
  let r;try{r=await decisions(p);}catch(e){if(e?.message==='vault')throw e;r={rows:[],personal:'unavailable',technical:'unavailable'};}
  return {decisions:r.rows.filter(d=>['current','conflict'].includes(d.state)),personal:r.personal,technical:r.technical,all:r.personal!=='unavailable'&&r.technical!=='unavailable'};
 }
 async function review(p){
  if(recording())return fail('recording');
  const s=store(),pt=p?.lang==='pt',got=await known(p);
  if(recording())return fail('recording');
  const g=s.ledger.page({decisions:got.decisions,pt}),area=rows=>({state:rows.length?'ok':'empty',rows});
  // Without the decisions nothing can be said to be free of contradictions, so nothing goes together.
  return {ok:true,contract:'executive.review',version:1,at:now().toISOString(),week:s.weekly.week(),schedule:s.weekly.get(),writing:writing(),
   checked:{memories:true,decisions:got.all,personal:got.personal,technical:got.technical},erasure:s.ledger.erasure(),decide:area(g.decide),
   memory:{...area(g.memory),limit:LIMIT,waiting:g.waiting,postponed:g.postponed,bulk:got.all?g.bulk:[]},
   objectives:NOT_BUILT,recommendations:{...NOT_BUILT,limit:3}};
 }
 async function agreed(plan){try{return await confirm(plan)===true?null:fail('declined');}catch{return fail('declined');}}
 function read(action,p){
  const s=store(),pt=p.lang==='pt';
  if(action==='list')return {ok:true,rows:s.ledger.list(pt)};
  if(action==='bin')return {ok:true,rows:s.ledger.bin(pt)};
  if(action==='history')return s.ledger.history(p.id,pt);
  if(action==='vaults'&&vaults)return Promise.resolve(vaults.vaults()).then(rows=>recording()?fail('recording'):{ok:true,rows});
  return fail('invalid');
 }
 async function change(action,p){
  const s=action==='vault-forget'?null:store(),L=s?.ledger,pt=p.lang==='pt';
  // Asked when its turn comes and again right before every write: he may have begun to record,
  // or switched the writing off, while it waited, while the vaults were read or while he read.
  const shut=()=>recording()?fail('recording'):!REMOVES.includes(action)&&writing()!==true?fail('off'):null;
  const no=shut();if(no)return no;
  if(action==='remove')return L.remove(p);
  if(action==='schedule'){const r=s.weekly.set(p);if(r.ok)rearm();return r;}
  if(action==='vault-forget'){
   const v=vaults&&(await vaults.vaults()).find(x=>x.id===p.id);if(!v)return fail('not-found');if(v.revision!==p.revision)return fail('stale','changed');
   return await agreed({kind:'vault-forget',vault:v,lang:p.lang})||shut()||vaults.forget(v.id,v.revision); // the exact one that was shown
  }
  if(action==='erase'){
   const r=L.erase(p,{dry:true});if(!r.ok)return r;
   return await agreed({...r.plan,kind:'erase',lang:p.lang})||shut()||L.erase(p);
  }
  const run={add:o=>L.add(p,o),edit:o=>L.edit(p,o),unbin:o=>L.unbin(p,o),restore:o=>L.restore(p,o),settle:o=>L.settle(p,o),'settle-bulk':o=>L.settleBulk(p.items,o)}[action];
  const kind=action==='settle-bulk'?'approve-many':action!=='settle'?'save':p.choice==='replace'?'replace':'approve';
  // To put a proposal away or off is always possible. For anything to hold, his decisions must be known.
  const holds=action!=='settle'||!['keep','reject','later'].includes(p.choice);
  const facts=async()=>{const k=await known(p).catch(e=>{if(holds)throw e;return {decisions:[],all:false};});return {pt,until:s.weekly.next(),decisions:k.decisions,blind:holds&&!k.all};},blind=()=>fail('unavailable','decisions-unread');
  const before=await facts();if(before.blind)return blind();
  const r=run({...before,dry:true});if(!r.ok)return r;
  if(r.ask||action==='settle-bulk'){const no=await agreed({...r.plan,kind,lang:p.lang});if(no)return no;}
  // Read again after the question: a decision recorded meanwhile counts.
  const after=await facts();return shut()||(after.blind?blind():run({...after,expect:r.sign}));
 }
 const safe=fn=>Promise.resolve().then(fn).catch(e=>e?.message==='vault'?fail('vault'):fail('unavailable'));
 return {
  review:p=>safe(()=>review(p&&typeof p==='object'?p:{})),
  memory:(action,payload)=>safe(()=>{
   const p=payload&&typeof payload==='object'?payload:{};
   if(recording())return fail('recording');
   if(!CHANGES.includes(action))return read(action,p);
   if(!REMOVES.includes(action)&&writing()!==true)return fail('off');
   // A real click or key, seen by the main process, is good for one change.
   if(!presence.take(false))return fail('person');
   return inTurn(()=>change(action,p));
  })
 };
}
module.exports={createExecutive};
