'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync:sh}=require('node:child_process'),{connect}=require('../scripts/connect-cortex');
const M='https://github.com/example-owner/jarvis-memory.git',C='https://github.com/example-owner/jarvis-cortex.git';
function place(t,profile){const home=fs.mkdtempSync(path.join(os.tmpdir(),'connect-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}));const profilePath=path.join(home,'profile.json');fs.writeFileSync(profilePath,typeof profile==='string'?profile:JSON.stringify(profile));
 const run=a=>{const [url,dir]=a.slice(-2);sh('git',['init','-q',dir]);sh('git',['remote','add','origin',url],{cwd:dir});return true;};return {home,profilePath,run,hidden:async()=>true};}
const read=o=>fs.readFileSync(o.profilePath,'utf8');
test('it adds two fields, keeps the rest and a copy of the profile, and can be run twice',async t=>{
 const before={memoryRemote:M,userName:'Example',unknown:{kept:[1]}},o=place(t,before),r=await connect(o);
 assert.equal(r.changed,true);assert.deepEqual(JSON.parse(read(o)),{...before,cortexRemote:C,cortexPath:path.join(o.home,'jarvis-cortex')});
 assert.deepEqual(JSON.parse(fs.readFileSync(o.profilePath+'.antes-do-cortex','utf8')),before);
 assert.equal((await connect({...o,run:()=>assert.fail('no second download')})).changed,false);
});
test('in any doubt the profile stays exactly as it was',async t=>{
 const ok={memoryRemote:M};
 for(const [profile,change] of [[ok,{hidden:async()=>false}],[ok,{run:()=>false}],['{broken',{}],[{},{}],[{memoryRemote:'https://github.com/example-owner/other'},{}]]){const o={...place(t,profile),...change},was=read(o);await assert.rejects(connect(o));assert.equal(read(o),was);}
 const o=place(t,ok),was=read(o);o.run(['clone','https://github.com/someone-else/jarvis-cortex.git',path.join(o.home,'jarvis-cortex')]);await assert.rejects(connect(o));assert.equal(read(o),was,'a folder of someone else');
});
