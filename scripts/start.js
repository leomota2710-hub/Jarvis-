'use strict';
// Jarvis launcher with self-repair. Electron postinstall can be blocked
// (npm allowScripts) or fail via poisoned @electron/get cache; if binary
// missing, download official Electron zip directly and unpack ourselves.
const fs=require('fs'),path=require('path'),https=require('https');
const {spawn,spawnSync}=require('child_process');
const root=path.join(__dirname,'..');
const electronDir=path.join(root,'node_modules','electron');
const VERSION='39.8.10';
function platformPath(){return process.platform==='darwin'?'Electron.app/Contents/MacOS/Electron':process.platform==='win32'?'electron.exe':'electron';}
function binaryPath(){const p=path.join(electronDir,'dist',platformPath());return fs.existsSync(p)?p:null;}
function download(url,dest,redirects=0){return new Promise((resolve,reject)=>{
  https.get(url,{headers:{'User-Agent':'jarvis-launcher'}},res=>{
    if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location&&redirects<5){res.resume();return resolve(download(res.headers.location,dest,redirects+1));}
    if(res.statusCode!==200){res.resume();return reject(new Error('download HTTP '+res.statusCode));}
    const total=Number(res.headers['content-length']||0);let done=0,last=-1;
    const out=fs.createWriteStream(dest);
    res.on('data',c=>{done+=c.length;if(total){const pct=Math.floor(done/total*100);if(pct!==last&&pct%10===0){last=pct;console.log('Jarvis: downloading Electron... '+pct+'%');}}});
    res.pipe(out);out.on('finish',()=>out.close(resolve));out.on('error',reject);
  }).on('error',reject);});}
async function repair(){
  const installJs=path.join(electronDir,'install.js');
  if(fs.existsSync(installJs)){
    const env={...process.env,force_no_cache:'true'};delete env.ELECTRON_SKIP_BINARY_DOWNLOAD;
    spawnSync(process.execPath,[installJs],{stdio:'inherit',env});
    if(binaryPath()){fs.writeFileSync(path.join(electronDir,'path.txt'),platformPath());return true;}
  }
  const plat=process.platform==='darwin'?'darwin':process.platform==='win32'?'win32':'linux';
  const arch=process.arch==='arm64'?'arm64':'x64';
  const zipName=`electron-v${VERSION}-${plat}-${arch}.zip`;
  const url=`https://github.com/electron/electron/releases/download/v${VERSION}/${zipName}`;
  const zipPath=path.join(electronDir,zipName),dist=path.join(electronDir,'dist');
  console.log('Jarvis: fetching Electron directly ('+zipName+')...');
  await download(url,zipPath);
  fs.rmSync(dist,{recursive:true,force:true});fs.mkdirSync(dist,{recursive:true});
  let r;
  if(process.platform==='darwin')r=spawnSync('ditto',['-x','-k',zipPath,dist],{stdio:'inherit'});
  else if(process.platform==='win32')r=spawnSync('powershell',['-NoProfile','-Command',`Expand-Archive -Force '${zipPath}' '${dist}'`],{stdio:'inherit'});
  else r=spawnSync('unzip',['-q','-o',zipPath,'-d',dist],{stdio:'inherit'});
  fs.rmSync(zipPath,{force:true});
  if(r.status!==0)throw new Error('unzip failed');
  fs.writeFileSync(path.join(electronDir,'path.txt'),platformPath());
  const bin=binaryPath();if(bin&&process.platform!=='win32')fs.chmodSync(bin,0o755);
  return !!bin;
}
(async()=>{
  let bin=binaryPath();
  if(!bin){console.log('Jarvis: Electron engine missing. Repairing automatically, one moment...');
    try{await repair();}catch(e){console.error('Jarvis repair error: '+e.message);}
    bin=binaryPath();}
  if(!bin){console.error('Jarvis could not download Electron. Check internet, then run: npm start');process.exit(1);}
  const child=spawn(bin,['.'],{stdio:'inherit',cwd:root});
  child.on('exit',code=>process.exit(code??0));
})();
