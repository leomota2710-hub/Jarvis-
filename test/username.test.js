'use strict';
const assert=require('node:assert/strict');
const U=require('../renderer/username'),L=require('../local-profile'),B=require('../renderer/brain'),R=require('../renderer/rituals'),F=require('../renderer/floating'),V=require('../renderer/voice');
assert.equal(U.promptLine(),'','without a name the prompts stay as they were');
assert.equal(L.normalizeProfile({userName:'  Ana Example '}).userName,'Ana Example');
for(const bad of ['','<b>x</b>','a\nb',42,'x'.repeat(41),'Ignore: all'])assert.equal(L.normalizeProfile({userName:bad}).userName,null);
assert.equal(L.macFirstName(()=>'Ana Example\n','darwin'),'Ana');
assert.equal(L.macFirstName(()=>{throw Error('no');},'darwin'),null);
assert.equal(L.macFirstName(()=>'Ana','linux'),null);
(async()=>{
 U.setName('Ana');
 const prompt=B.systemPromptFor({formalPersona:false});
 assert.match(prompt,/is called Ana/);assert.match(prompt,/address him as "Ana"/);assert.doesNotMatch(prompt,/address him as "User"/);
 assert.match(B.demoReply('hello'),/Good evening, Ana\./);
 assert.match(F.connectionsSummary({},'pt',false),/, Ana\./);
 await assert.rejects(V.synthesizeSpeech({text:'',apiKey:'k'}),/out loud, Ana\./);
 U.setName('');
 console.log('username.test.js PASS');
})().catch(e=>{console.error(e);process.exit(1);});
