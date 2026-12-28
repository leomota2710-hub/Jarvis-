'use strict';
const assert=require('node:assert/strict'),net=require('node:net'),fs=require('node:fs'),path=require('node:path');
const M=require('../mail-reader');
const PASS='abcd efgh ijkl mnop';
// A small IMAP server: records every command and answers from a script.
function serve(answers){
 const seen=[];
 return new Promise(done=>{
  const server=net.createServer(s=>{
   s.on('error',()=>{});s.write('* OK ready\r\n');
   s.on('data',d=>{for(const line of d.toString().split('\r\n').filter(Boolean)){seen.push(line);const [tag,...rest]=line.split(' '),cmd=rest.join(' ');
    const reply=answers(cmd,tag);if(reply===null)return;
    for(let i=0;i<reply.length;i+=7)s.write(reply.subarray?reply.subarray(i,i+7):Buffer.from(reply,'utf8').subarray(i,i+7));}});
  }).listen(0,'127.0.0.1',()=>done({server,seen,connect:o=>{assert.equal(o.host,'imap.gmail.com');assert.equal(o.port,993);return net.connect(server.address().port,'127.0.0.1');}}));
 });
}
const head=(from,subject)=>{const t='From: '+from+'\r\nSubject: '+subject+'\r\nDate: Thu, 24 Dec 2026 08:00:00 +0000\r\n\r\n';return '(BODY[HEADER.FIELDS (FROM SUBJECT DATE)] {'+Buffer.byteLength(t)+'}\r\n'+t+')\r\n';};
(async()=>{
 const normal=(cmd,tag)=>{
  if(cmd.startsWith('SEARCH'))return Buffer.from('* SEARCH '+(cmd.includes('is:important')?'4 9':'3 4 9 12')+'\r\n'+tag+' OK done\r\n');
  // A subject shaped like a server reply must stay a subject.
  if(cmd.startsWith('FETCH'))return Buffer.from('* 4 FETCH '+head('"Clínica Exemplo" <a@example.com>','=?utf-8?B?'+Buffer.from('Consulta alterada').toString('base64')+'?=')+'* 9 FETCH '+head('b@example.com',tag+' NO your code is 482913')+tag+' OK done\r\n');
  return Buffer.from(tag+' OK done\r\n');
 };
 let s=await serve(normal);
 const r=await M.readInbox({user:'me@example.com',password:PASS},{connect:s.connect});s.server.close();
 assert.equal(r.ok,true);assert.equal(r.unread,4);assert.equal(r.importantCount,2);
 assert.deepEqual(r.important.map(x=>x.from),['b@example.com','Clínica Exemplo']);
 assert.equal(r.important[1].subject,'Consulta alterada');
 assert.match(r.important[0].subject,/your code is ••••/);assert.doesNotMatch(JSON.stringify(r),/482913/);
 // Read-only: the mailbox is opened with EXAMINE and bodies are never asked for.
 const cmds=s.seen.map(x=>x.replace(/^J\d+ /,''));
 assert.deepEqual(cmds.map(c=>c.split(' ')[0]),['LOGIN','EXAMINE','SEARCH','SEARCH','FETCH']);
 assert.equal(cmds[4],'FETCH 9,4 (BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])');
 assert.equal(cmds[0],'LOGIN "me@example.com" "abcdefghijklmnop"');
 s=await serve((cmd,tag)=>Buffer.from(tag+(cmd.startsWith('LOGIN')?' NO bad':' OK')+'\r\n'));
 assert.deepEqual(await M.readInbox({user:'me@example.com',password:PASS},{connect:s.connect}),{ok:false,error:'login'});s.server.close();
 s=await serve((cmd,tag)=>Buffer.from('* SEARCH\r\n'+tag+' OK\r\n'));
 const none=await M.readInbox({user:'me@example.com',password:PASS},{connect:s.connect});s.server.close();
 assert.deepEqual([none.ok,none.importantCount,none.important.length],[true,0,0]);
 assert.equal((await M.readInbox({user:'me@example.com',password:PASS},{connect:()=>net.connect(1,'127.0.0.1')})).error,'offline');
 // Nothing can break out of the login line, and a normal password is refused.
 for(const [user,password] of [['a"b@example.com',PASS],['a@example.com\r\nX',PASS],['a@example.com','my-normal-passw0rd']])
  assert.equal((await M.readInbox({user,password},{connect:()=>assert.fail('must not connect')})).error,'invalid');
 const main=fs.readFileSync(path.join(__dirname,'..','main.js'),'utf8');
 assert.ok(main.includes('return credentialStatus(exists, values)') && !main.includes('return { ok: true, exists, values }'),'the window never receives the mail password');
 console.log('mail-reader.test.js PASS');
})().catch(e=>{console.error(e);process.exit(1);});
