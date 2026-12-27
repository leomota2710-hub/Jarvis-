'use strict';
// Which of his decisions a memory is compared with. The main process knows the vaults that he
// allowed and the technical one that is set up. The window may add a path, never leave one out,
// and a vault that should be there and cannot be read is `unavailable`, not an empty one.
//   resolve(path)  the real path of an allowed vault, or null
//   scope()        {paths, missing}, from createVaultAccess in cortex/identity.js
//   list(o)        decisions of one space, from cortex/decisions.js
//   technical      a technical vault is set up;  personal: a private repository is set up
function createReach({resolve,scope,list,technical=()=>false,personal=()=>false}){
 return async p=>{
  if(p?.vaultPath&&!await resolve(p.vaultPath))throw Error('vault');
  const {paths,missing}=await scope(),rows=new Map(),out={personal:missing||!paths.length&&personal()?'unavailable':paths.length?'ok':'none',technical:technical()?'ok':'none'};
  const take=async(space,vault)=>{
   const r=await Promise.resolve(list({space,vault})).catch(()=>null);
   if(r?.ok&&r.connected[space])for(const d of r.rows)rows.set(space+'/'+d.id,d);else out[space]='unavailable';
  };
  for(const vault of paths)await take('personal',vault);
  if(technical())await take('technical',null);
  return {...out,rows:[...rows.values()]};
 };
}
module.exports={createReach};
