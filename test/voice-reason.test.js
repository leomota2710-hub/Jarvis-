'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),V=require('../renderer/voice');
test('every cause of the Mac voice is said, in both languages, without leaking a key',()=>{
 for(const c of ['keychain','nokey','rejected','credits','failed','unfaithful','declined','local'])for(const pt of [true,false])assert.ok(V.macVoiceReason(c,'x',pt).length>40,c);
 assert.equal(V.macVoiceReason('other'),'');assert.ok(!V.macVoiceReason('failed','bad key sk-proj-abc123DEF ek_9',true).includes('abc123'));
 const app=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8');for(const s of ["'keychain'","'rejected'","'credits'","'failed'"])assert.ok(app.includes(s),s);
});
