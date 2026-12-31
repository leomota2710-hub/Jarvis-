'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{add,NAME}=require('../voice-log'),V=require('../renderer/voice');
test('the cause is kept on this Mac without a key, and the file stays small',t=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'voice-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
 for(let i=0;i<70;i++)assert.equal(add(d,{cause:'failed',detail:'n'+i+' sk-proj-abc123\nnext',version:'1'}).ok,true);
 const s=fs.readFileSync(path.join(d,NAME),'utf8');assert.equal(s.trim().split('\n').length,60);assert.ok(s.includes('n69 … next')&&!s.includes('abc123'));
 assert.equal(add(d,{cause:'../x'}).ok,false);assert.equal(add(path.join(d,'none'),{cause:'openai'}).ok,false);
 assert.equal(add(d,{cause:'blocked',detail:'limit zero'}).ok,true);
});
test('only a dropped connection is tried again, and only soon',()=>{
 const e=(o={})=>Object.assign(new Error('x'),o);
 assert.equal(V.worthRetry(e(),900),true);assert.equal(V.worthRetry(e({status:503}),900),true);assert.equal(V.worthRetry(e(),13000),false);
 for(const s of [400,401,403,404,429])assert.equal(V.worthRetry(e({status:s}),900),false);assert.equal(V.worthRetry(e({name:'AbortError'}),900),false);
});
