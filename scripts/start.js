'use strict';
// Jarvis launcher with self-repair. Since Electron 42 the npm package no longer
// brings the program itself; it is fetched here on the first start, and again
// after an update that asks for another version. The file is checked against the
// checksums shipped inside the npm package, unpacked beside the engine in use, and
// takes its place only when it is whole.
const fs=require('fs'),path=require('path'),https=require('https'),crypto=require('crypto');
const {spawn,spawnSync}=require('child_process');
const root=path.join(__dirname,'..');
const electronDir=path.join(root,'node_modules','electron');
const VERSION=require('../package.json').devDependencies.electron;
function platformPath(){return process.platform==='darwin'?'Electron.app/Contents/MacOS/Electron':process.platform==='win32'?'electron.exe':'electron';}
function read(file){try{return fs.readFileSync(path.join(electronDir,file),'utf8');}catch{return '';}}
// The program of an unpacked engine, only if it is whole and of this version.
function engineAt(dir,version=VERSION){
  let have='';try{have=fs.readFileSync(path.join(dir,'version'),'utf8').trim().replace(/^v/,'');}catch{}
  const bin=path.join(dir,platformPath());return have===version&&fs.existsSync(bin)?bin:null;
}
function packageVersion(){try{return JSON.parse(read('package.json')).version;}catch{return '';}}
const dist=path.join(electronDir,'dist');
// path.txt is written last, so an unpacking that stopped half way does not count.
const ready=()=>read('path.txt').trim()===platformPath()?engineAt(dist):null;
function download(url,dest,{get=https.get,idle=60000,redirects=0}={}){return new Promise((resolve,reject)=>{
  const req=get(url,{headers:{'User-Agent':'jarvis-launcher'}},res=>{
    if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location&&redirects<5){res.resume();return resolve(download(new URL(res.headers.location,url).href,dest,{get,idle,redirects:redirects+1}));}
    if(res.statusCode!==200){res.resume();return reject(new Error('download HTTP '+res.statusCode));}
    const total=Number(res.headers['content-length']||0);let done=0,last=-1;
    const out=fs.createWriteStream(dest);
    res.on('data',c=>{done+=c.length;if(total){const pct=Math.floor(done/total*100);if(pct!==last&&pct%10===0){last=pct;console.log('Jarvis: downloading Electron... '+pct+'%');}}});
    res.on('error',reject);res.on('aborted',()=>reject(new Error('download interrupted')));
    res.pipe(out);out.on('finish',()=>out.close(resolve));out.on('error',reject);
  });
  req.on('error',reject);
  req.setTimeout(idle,()=>req.destroy(new Error('no data for '+Math.round(idle/1000)+' s')));});}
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
  const plat=process.platform==='darwin'?'darwin':process.platform==='win32'?'win32':'linux';
  const arch=process.arch==='arm64'?'arm64':'x64';
  const zipName=`electron-v${VERSION}-${plat}-${arch}.zip`;
  const url=`https://github.com/electron/electron/releases/download/v${VERSION}/${zipName}`;
  const zipPath=path.join(electronDir,zipName),fresh=path.join(electronDir,'dist.new');
  console.log('Jarvis: fetching the engine ('+zipName+')...');
  try{
    await download(url,zipPath);await verify(zipPath,zipName);
    fs.rmSync(fresh,{recursive:true,force:true});fs.mkdirSync(fresh,{recursive:true});
    let r;
    if(process.platform==='darwin')r=spawnSync('ditto',['-x','-k',zipPath,fresh],{stdio:'inherit'});
    else if(process.platform==='win32')r=spawnSync('powershell',['-NoProfile','-Command',`Expand-Archive -Force '${zipPath}' '${fresh}'`],{stdio:'inherit'});
    else r=spawnSync('unzip',['-q','-o',zipPath,'-d',fresh],{stdio:'inherit'});
    if(r.status!==0)throw new Error('unzip failed');
    if(process.platform!=='win32'&&fs.existsSync(path.join(fresh,platformPath())))fs.chmodSync(path.join(fresh,platformPath()),0o755);
    replace(dist,fresh);
  }finally{fs.rmSync(zipPath,{force:true});fs.rmSync(fresh,{recursive:true,force:true});}
  fs.writeFileSync(path.join(electronDir,'path.txt'),platformPath());
}
// The engine in use is only set aside after the new one is known to be whole, and
// comes back if the change fails.
function replace(current,fresh,version=VERSION){
  if(!engineAt(fresh,version))throw new Error('the unpacked engine is not complete');
  const aside=current+'.old',had=fs.existsSync(current);
  fs.rmSync(aside,{recursive:true,force:true});
  if(had)fs.renameSync(current,aside);
  try{fs.renameSync(fresh,current);}catch(e){if(had)fs.renameSync(aside,current);throw e;}
  fs.rmSync(aside,{recursive:true,force:true});
}
if(require.main===module)(async()=>{
  let bin=ready();
  if(!bin){console.log('Jarvis: Electron '+VERSION+' is not here yet. Getting it now, one moment...');
    try{await repair();}catch(e){console.error('Jarvis repair error: '+e.message);}
    bin=ready();}
  if(!bin){console.error('Jarvis could not get Electron '+VERSION+'. Check the internet connection, then run: npm start');process.exit(1);}
  const child=spawn(bin,['.'],{stdio:'inherit',cwd:root});
  child.on('exit',code=>process.exit(code??0));
})();
module.exports={download,engineAt,replace,platformPath};
