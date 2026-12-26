'use strict';
// Jarvis launcher with self-repair. Since Electron 42 the npm package no longer
// brings the program itself; it is fetched here on the first start, and again
// after an update that asks for another version. Both ways check the file
// against the checksums shipped inside the npm package.
const fs=require('fs'),path=require('path'),https=require('https'),crypto=require('crypto');
const {spawn,spawnSync}=require('child_process');
const root=path.join(__dirname,'..');
const electronDir=path.join(root,'node_modules','electron');
const VERSION=require('../package.json').devDependencies.electron;
function platformPath(){return process.platform==='darwin'?'Electron.app/Contents/MacOS/Electron':process.platform==='win32'?'electron.exe':'electron';}
function binaryPath(){const p=path.join(electronDir,'dist',platformPath());return fs.existsSync(p)?p:null;}
function read(file){try{return fs.readFileSync(path.join(electronDir,file),'utf8');}catch{return '';}}
const engineVersion=()=>read('dist/version').trim().replace(/^v/,'');
function packageVersion(){try{return JSON.parse(read('package.json')).version;}catch{return '';}}
const ready=()=>engineVersion()===VERSION?binaryPath():null;
function download(url,dest,redirects=0){return new Promise((resolve,reject)=>{
  https.get(url,{headers:{'User-Agent':'jarvis-launcher'}},res=>{
    if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location&&redirects<5){res.resume();return resolve(download(res.headers.location,dest,redirects+1));}
    if(res.statusCode!==200){res.resume();return reject(new Error('download HTTP '+res.statusCode));}
    const total=Number(res.headers['content-length']||0);let done=0,last=-1;
    const out=fs.createWriteStream(dest);
    res.on('data',c=>{done+=c.length;if(total){const pct=Math.floor(done/total*100);if(pct!==last&&pct%10===0){last=pct;console.log('Jarvis: downloading Electron... '+pct+'%');}}});
    res.on('error',reject);res.on('aborted',()=>reject(new Error('download interrupted')));
    res.pipe(out);out.on('finish',()=>out.close(resolve));out.on('error',reject);
  }).on('error',reject);});}
function verify(file,name){return new Promise((resolve,reject)=>{
  let want;try{want=JSON.parse(read('checksums.json'))[name];}catch{}
  if(!want)return reject(new Error('no checksum for '+name));
  const hash=crypto.createHash('sha256');
  fs.createReadStream(file).on('data',c=>hash.update(c)).on('error',reject)
    .on('end',()=>hash.digest('hex')===want?resolve():reject(new Error('checksum mismatch for '+name)));
});}
async function repair(){
  if(packageVersion()!==VERSION){
    console.log('Jarvis: installing the packages of this version...');
    spawnSync(process.platform==='win32'?'npm.cmd':'npm',['install','--no-audit','--no-fund'],{stdio:'inherit',cwd:root,shell:process.platform==='win32'});
    if(packageVersion()!==VERSION)throw new Error('npm install did not finish');
  }
  const installJs=path.join(electronDir,'install.js');
  if(fs.existsSync(installJs)){
    // It needs Node 22.12 or later; an older Node takes the direct way below.
    spawnSync(process.execPath,[installJs],{stdio:['ignore','inherit','ignore'],env:{...process.env,force_no_cache:'true'}});
    if(ready())return;
  }
  const plat=process.platform==='darwin'?'darwin':process.platform==='win32'?'win32':'linux';
  const arch=process.arch==='arm64'?'arm64':'x64';
  const zipName=`electron-v${VERSION}-${plat}-${arch}.zip`;
  const url=`https://github.com/electron/electron/releases/download/v${VERSION}/${zipName}`;
  const zipPath=path.join(electronDir,zipName),dist=path.join(electronDir,'dist');
  console.log('Jarvis: fetching Electron directly ('+zipName+')...');
  try{
    await download(url,zipPath);await verify(zipPath,zipName);
    fs.rmSync(dist,{recursive:true,force:true});fs.mkdirSync(dist,{recursive:true});
    let r;
    if(process.platform==='darwin')r=spawnSync('ditto',['-x','-k',zipPath,dist],{stdio:'inherit'});
    else if(process.platform==='win32')r=spawnSync('powershell',['-NoProfile','-Command',`Expand-Archive -Force '${zipPath}' '${dist}'`],{stdio:'inherit'});
    else r=spawnSync('unzip',['-q','-o',zipPath,'-d',dist],{stdio:'inherit'});
    if(r.status!==0)throw new Error('unzip failed');
  }finally{fs.rmSync(zipPath,{force:true});}
  fs.writeFileSync(path.join(electronDir,'path.txt'),platformPath());
  const bin=binaryPath();if(bin&&process.platform!=='win32')fs.chmodSync(bin,0o755);
}
(async()=>{
  let bin=ready();
  if(!bin){console.log('Jarvis: Electron '+VERSION+' is not here yet. Getting it now, one moment...');
    try{await repair();}catch(e){console.error('Jarvis repair error: '+e.message);}
    bin=ready();}
  if(!bin){console.error('Jarvis could not get Electron '+VERSION+'. Check the internet connection, then run: npm start');process.exit(1);}
  const child=spawn(bin,['.'],{stdio:'inherit',cwd:root});
  child.on('exit',code=>process.exit(code??0));
})();
