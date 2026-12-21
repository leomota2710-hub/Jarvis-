'use strict';
// Friendly launcher: if Electron's binary is missing (postinstall was blocked),
// repair it once automatically instead of crashing with a stack trace.
const fs=require('fs'),path=require('path'),{spawn,spawnSync}=require('child_process');
const electronDir=path.join(__dirname,'..','node_modules','electron');
function binaryPath(){try{const p=require(path.join(electronDir,'index.js'));return typeof p==='string'&&fs.existsSync(p)?p:null;}catch{return null;}}
let bin=binaryPath();
if(!bin){
  console.log('Jarvis: Electron binary missing (its install script was blocked). Repairing, one moment...');
  const installJs=path.join(electronDir,'install.js');
  if(fs.existsSync(installJs)) spawnSync(process.execPath,[installJs],{stdio:'inherit'});
  bin=binaryPath();
}
if(!bin){
  console.error('Jarvis could not repair Electron automatically. Please paste this one line, then run npm start again:');
  console.error('npm install-scripts approve electron && npm rebuild electron');
  process.exit(1);
}
const child=spawn(bin,['.'],{stdio:'inherit',cwd:path.join(__dirname,'..')});
child.on('exit',code=>process.exit(code??0));
