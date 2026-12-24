'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {readVault}=require('../vault-read');
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'vault-read-'));
 const put=(rel,text)=>{const f=path.join(root,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,text);};
 try{
  for(let i=0;i<300;i++)put('Wiki/n'+i+'.md','note '+i);
  const day=i=>new Date(Date.UTC(2026,0,1)+i*864e5).toISOString().slice(0,10);
  for(let i=0;i<90;i++)put('Memory/journal/'+day(i)+'.md','day '+i);
  put('Memory/profile.md','synthetic profile');put('Zeta/last.md','last folder');put('.obsidian/hidden.md','no');put('a.txt','no');
  put('Memory/tasks.md','OLD'+'x'.repeat(30000)+'NEW');put('Long.md','START'+'x'.repeat(30000));
  const r=await readVault(root);
  assert.equal(r.ok,true);
  assert.equal(r.notes.length,394,'every note is read, past the old limits of 200 notes and 40 daily files');
  assert.deepEqual([r.total,r.skipped,r.failed,r.clipped],[394,0,0,2]);
  assert.ok(r.notes.some(n=>n.path==='Zeta/last.md'));
  assert.ok(!r.notes.some(n=>/hidden|a\.txt/.test(n.path)));
  const text=p=>r.notes.find(n=>n.path===p).text;
  assert.ok(text('Memory/tasks.md').endsWith('NEW')&&text('Memory/tasks.md').length===20000);
  assert.ok(text('Long.md').startsWith('START'));
  const small=await readVault(root,{files:310});
  assert.equal(small.notes.length,310);assert.equal(small.skipped,84);
  assert.ok(small.notes.some(n=>n.path==='Memory/profile.md')&&small.notes.some(n=>n.path==='Zeta/last.md'));
  assert.ok(small.notes.some(n=>n.path.endsWith(day(89)+'.md'))&&!small.notes.some(n=>n.path.endsWith(day(0)+'.md')),'only the oldest daily logs are left out');
  const chars=await readVault(root,{totalChars:100});
  assert.ok(chars.skipped>0&&chars.notes.length+chars.skipped===chars.total);
  assert.equal((await readVault(path.join(root,'missing'))).ok,false);
  assert.equal((await readVault('')).ok,false);
  console.log('vault-read.test.js PASS');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1);});
