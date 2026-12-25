'use strict';
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {createSystemVoice}=require('../system-voice');
(async()=>{
 const calls=[];let child;
 const voice=createSystemVoice({platform:'darwin',spawnImpl:(exe,args,opts)=>{
   const c=new EventEmitter();child=c;
   c.stdin=new EventEmitter();c.stdin.end=text=>{calls.push({exe,args,opts,text});};
   c.kill=()=>{c.killed=true;c.emit('close',null)};return c;
 }});
 let result=voice.speak({text:'Hello [[test]]',lang:'en',deep:true});
 assert.equal(calls[0].exe,'/usr/bin/say');assert.equal(calls[0].opts.shell,false);
 assert.equal(calls[0].text,'Hello test');assert.ok(calls[0].args.includes('Daniel'));
 child.emit('close',0);assert.equal((await result).ok,true);
 result=voice.speak({text:'Olá',lang:'pt'});assert.ok(calls.at(-1).args.includes('Felipe'));
 child.emit('close',1);await Promise.resolve();assert.ok(!calls.at(-1).args.includes('-v'));
 child.emit('close',0);assert.equal((await result).ok,true);
 // Kate is not on every Mac: another woman's voice comes before the default one.
 result=voice.speak({text:'Hi',lang:'en',feminine:true});assert.ok(calls.at(-1).args.includes('Kate'));
 child.emit('close',1);await new Promise(setImmediate);assert.ok(calls.at(-1).args.includes('Serena'));
 child.emit('close',0);assert.equal((await result).ok,true);
 result=voice.speak({text:'Stop now'});voice.stop();assert.equal((await result).cancelled,true);
 assert.equal((await voice.speak({text:'x'.repeat(4001)})).ok,false);
 assert.equal((await createSystemVoice({platform:'linux'}).speak({text:'hello'})).ok,false);
 console.log('system-voice.test.js PASS');
})().catch(err=>{console.error(err);process.exitCode=1;});
