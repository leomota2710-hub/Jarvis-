'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{EventEmitter}=require('node:events');
const S=require('../scripts/start'),{watch}=require('../slow-start');
const tmp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'start-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d;};
const engine=(dir,version,whole=true)=>{const bin=path.join(dir,S.platformPath());fs.mkdirSync(path.dirname(bin),{recursive:true});fs.writeFileSync(path.join(dir,'version'),version);if(whole)fs.writeFileSync(bin,version);};
test('a new engine takes the place of the old one only when it is whole',t=>{
 const d=tmp(t),cur=path.join(d,'dist'),fresh=path.join(d,'dist.new');engine(cur,'1.0.0');
 engine(fresh,'2.0.0',false);assert.throws(()=>S.replace(cur,fresh,'2.0.0'),/not complete/);assert.ok(S.engineAt(cur,'1.0.0'),'the old one is still there');
 fs.rmSync(fresh,{recursive:true});engine(fresh,'3.0.0');assert.throws(()=>S.replace(cur,fresh,'2.0.0'));assert.ok(S.engineAt(cur,'1.0.0'),'another version is refused');
 fs.rmSync(fresh,{recursive:true});engine(fresh,'2.0.0');S.replace(cur,fresh,'2.0.0');assert.ok(S.engineAt(cur,'2.0.0'));assert.deepEqual(fs.readdirSync(d),['dist']);
});
test('if the change itself fails, the old engine comes back',t=>{
 const d=tmp(t),cur=path.join(d,'dist'),fresh=path.join(d,'dist.new');engine(cur,'1.0.0');engine(fresh,'2.0.0');
 const real=fs.renameSync;fs.renameSync=(a,b)=>{if(a===fresh)throw Error('disk');return real(a,b);};
 try{assert.throws(()=>S.replace(cur,fresh,'2.0.0'),/disk/);}finally{fs.renameSync=real;}
 assert.ok(S.engineAt(cur,'1.0.0'));
});
test('a download that stops, breaks or is refused ends in an error',async t=>{
 const d=tmp(t),server=http.createServer((q,r)=>{if(q.url==='/ok'){r.end('file');return;}if(q.url==='/go'){r.writeHead(302,{location:'/ok'});r.end();return;}if(q.url==='/no'){r.writeHead(404);r.end();return;}r.writeHead(200,{'content-length':100});r.write('half');if(q.url==='/cut')setTimeout(()=>r.destroy(),20);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close();});
 const base='http://127.0.0.1:'+server.address().port,get=(p,idle=2000)=>S.download(base+p,path.join(d,'f'),{get:http.get,idle});
 await get('/go');assert.equal(fs.readFileSync(path.join(d,'f'),'utf8'),'file');
 await assert.rejects(get('/no'),/404/);await assert.rejects(get('/cut'));await assert.rejects(get('/stall',150));
});
const fake=()=>{const win=new EventEmitter();win.webContents=new EventEmitter();win.reloads=0;win.webContents.reload=()=>win.reloads++;win.isDestroyed=()=>!!win.gone;return win;},pause=ms=>new Promise(r=>setTimeout(r,ms));
test('a slow window never reloads by itself, only when he asks',async()=>{
 const slow=fake();let asked=0;watch(slow,async()=>{asked++;return {response:0};},{after:10});await pause(60);assert.ok(asked>=1);assert.equal(slow.reloads,0);slow.emit('closed');
 const again=fake();watch(again,async()=>({response:1}),{after:10});await pause(16);assert.equal(again.reloads,1);again.webContents.emit('did-finish-load');await pause(30);assert.equal(again.reloads,1);
 const fine=fake();let n=0;watch(fine,async()=>{n++;return {response:1};},{after:10});fine.webContents.emit('did-finish-load');await pause(30);assert.equal(n,0);
});
test('a window closed or loaded while the question is open is left alone',async()=>{
 for(const end of ['closed','load']){const w=fake();watch(w,async()=>{await pause(20);if(end==='closed'){w.gone=true;w.emit('closed');}else w.webContents.emit('did-finish-load');return {response:1};},{after:5});await pause(70);assert.equal(w.reloads,0,end);}
});
