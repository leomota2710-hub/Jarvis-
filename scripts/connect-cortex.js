'use strict';
// Connects the private technical vault on this Mac: npm run cortex
// The owner comes from the personal vault already authorised in the local profile.
// Nothing in the personal vault is touched, and the profile keeps everything it has.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const {PROFILE_PATH,memoryIdentity}=require('../local-profile'),{inspectVault}=require('../sync'),{hiddenFromStrangers}=require('../cortex/privacy');
const fail=text=>{throw Error(text);};
async function connect({profilePath=PROFILE_PATH,home=os.homedir(),hidden=hiddenFromStrangers,run=a=>spawnSync('git',a,{stdio:'inherit'}).status===0,inspect=inspectVault}={}){
 let raw;try{raw=fs.readFileSync(profilePath,'utf8');}catch{fail('O perfil local não foi encontrado: '+profilePath);}
 let profile;try{profile=JSON.parse(raw);}catch{fail('O perfil local não está em JSON válido. Nada foi mudado.');}
 if(!profile||typeof profile!=='object'||Array.isArray(profile))fail('O perfil local não está no formato certo. Nada foi mudado.');
 if(!memoryIdentity(profile.memoryRemote))fail('O perfil local não tem o repositório jarvis-memory autorizado. Nada foi mudado.');
 // The same address as the personal vault, so the same access to GitHub is used.
 const remote=profile.memoryRemote.replace(/jarvis-memory/i,'jarvis-cortex'),folder=path.join(home,'jarvis-cortex');
 if(!await hidden(remote))fail('Não consegui confirmar que o jarvis-cortex está privado. Confira a internet e o repositório. Nada foi mudado.');
 if(!fs.existsSync(folder)&&!run(['clone','-b','main',remote,folder]))fail('O git não conseguiu baixar o jarvis-cortex. O perfil não foi mudado.');
 const seen=await inspect(folder,undefined,remote,'jarvis-cortex');
 if(!seen.verifiedRemote)fail('A pasta '+folder+' não é o repositório jarvis-cortex autorizado. O perfil não foi mudado.');
 if(profile.cortexRemote===remote&&profile.cortexPath===folder)return {folder,changed:false};
 const copy=profilePath+'.antes-do-cortex';if(!fs.existsSync(copy))fs.writeFileSync(copy,raw,{mode:0o600,flag:'wx'});
 const next=profilePath+'.novo';fs.writeFileSync(next,JSON.stringify({...profile,cortexRemote:remote,cortexPath:folder},null,2)+'\n',{mode:0o600});fs.renameSync(next,profilePath);
 return {folder,changed:true};
}
if(require.main===module)connect().then(r=>console.log((r.changed?'Cofre técnico ligado: ':'O cofre técnico já estava ligado: ')+r.folder+'\nAbra o JARVIS com: npm start'),e=>{console.error(e.message);process.exit(1);});
module.exports={connect};
