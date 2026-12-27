'use strict';
// Questions about his day in the real app, with invented data: they are answered without an AI, and
// what stays in the conversation, which goes to the AI later, holds none of his data. Nothing is spent.
//   electron test/e2e/day-answers.js <new empty folder>
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('day-answers.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: day-answers.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); require('node:os').homedir = () => base; app.setPath('userData', path.join(base, 'data'));
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
setTimeout(() => { console.error('TIMEOUT'); app.exit(1); }, 90000);
const problems = []; app.on('web-contents-created', (_e, wc) => wc.on('console-message', d => { if (d.level === 'error' && !/ERR_|Failed to load|net::/.test(d.message)) problems.push(d.message); }));
(async () => {
  require('../../main.js'); await app.whenReady();
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(x => setTimeout(x, 100));
  const win = BrowserWindow.getAllWindows()[0], page = js => win.webContents.executeJavaScript(js, true), wait = ms => new Promise(x => setTimeout(x, ms));
  if (win.webContents.isLoading()) await new Promise(x => win.webContents.once('did-finish-load', x)); await wait(1500);
  await page(`(async()=>{
    store.set('dailyBriefing',false); // no briefing of its own in the middle
    await mnemonicCall('company-settings',{ceiling:50});
    window.calls=[];window.spoken=[];lastLang='pt';settings.keys={...settings.keys,anthropic:'sk-ant-invented-invented-invented'};settings.garminKey='invented';settings.writeMemory=true;
    JarvisBrain.claudeMessage=async({body})=>{calls.push(JSON.stringify(body));return {data:{stop_reason:'end_turn',content:[{type:'text',text:body.system===JarvisUnderstand.SYSTEM?'{"actions":[]}':'Invented answer.'}]},usage:{inputTokens:10,outputTokens:10},costUsd:0.001};};
    JarvisBrain.callBrainRouted=async o=>{calls.push(JSON.stringify([o.text,o.history,o.vaultNotes]));return {text:'Resposta inventada.',brain:{provider:'anthropic',model:'claude-sonnet-5-6',label:'Claude',reason:'test'},usage:{inputTokens:10,outputTokens:10},costUsd:0.001};};
    window.fetch=async()=>{throw Error('no network in this test')};
    window.realSpeak=speak;speak=async (t,f,o)=>{spoken.push(t);window.how=o||{}};
    const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return JarvisDashboard.dateKey(d)};
    store.set('calendarEvents',[{id:'a',date:key(1),time:'09:30',title:'Reunião Aurora'},{id:'b',date:key(1),time:'15:00',title:'Dentista inventado'}]);
    JarvisGarmin.fetchHealth=async()=>({summary:{bodyBattery:42,restingHr:51},series:{daily:[],hrv:[],sleep:[4,3,2].map(n=>({date:key(-n),seconds:27000,score:80})).concat({date:key(0),seconds:19800,score:61,awake:2400})},performance:null});
    dayMail=async()=>({ok:true,connected:true,importantCount:1,unread:1,important:[{from:'Banco Inventado',subject:'Contrato'}]});
  })()`);
  const last = () => page(`[...document.querySelectorAll('#messages .msg.jarvis')].at(-1).textContent`), say = (t, voice) => page(`ask(${JSON.stringify(t)},{voice:${!!voice}}).then(()=>true)`);
  await say('O que eu tenho amanhã?', true); assert.match(await last(), /2 compromissos[\s\S]*09:30 · Reunião Aurora[\s\S]*Dentista inventado/);
  assert.match(await page('spoken.at(-1)'), /2 compromissos.*O primeiro é às 09:30/); assert.equal(await page('how.his'), true, 'marked as his'); assert.ok(!/Aurora|Dentista/.test(await page('spoken.join()')));
  await say('como eu dormi?', true); assert.match(await last(), /5h30, nota 61/);
  await say('e por que isso?'); assert.match(await last(), /2h00 a menos.*40 minutos acordado/);
  await say('tenho algum email importante?', true); assert.match(await last(), /Banco Inventado: Contrato/); assert.ok(!/Banco|Contrato/.test(await page('spoken.join()')));
  assert.equal(await page('calls.length'), 0, 'no AI was called');
  await page(`renderCalendarPanel('pt')`); await say('o que eu tenho amanhã?'); assert.equal(await page(`document.body.classList.contains('panel-open')`), false, 'the answer is in sight');
  console.log('ok: his day is answered from his data, without an AI, and no title or sender is said aloud');

  await say('me conta uma curiosidade sobre montanhas'); assert.equal(await page('calls.length'), 2, 'read, then answered');
  const sent = await page(`calls.join()+JSON.stringify(history)+JSON.stringify(store.get('history',[]))`);
  for (const secret of ['Aurora', 'Dentista', '5h30', 'Banco Inventado', 'Contrato', '09:30']) assert.ok(!sent.includes(secret), 'kept or sent: ' + secret);
  console.log('ok: the next question to the AI carries none of those figures, titles or senders');

  let calls = await page('calls.length');
  await say('qual o preço do bitcoin hoje?'); assert.equal(await page('pendingConfirm && pendingConfirm.intent.type'), 'research'); assert.equal(await page('calls.length'), calls);
  await say('não'); assert.equal(await page('!!pendingConfirm'), false); assert.equal(await page('calls.length'), calls); console.log('ok: a price is offered as a search, and a no spends nothing');

  const { ipcMain } = require('electron'), asked = []; ipcMain.removeHandler('research:fetch');
  ipcMain.handle('research:fetch', (_e, q) => { asked.push(q.query); return { ok: true, sources: [{ title: 'Loja inventada', url: 'https://example.org/tenis', snippet: 'Um tênis.', text: 'Um tênis de trilha inventado.' }] }; });
  await say('meu apelido inventado é Zebra'); calls = await page('calls.length'); await say('procura na internet o melhor tênis para trilha', true);
  assert.deepEqual(asked, [], 'nothing leaves before his yes'); assert.equal(await page('calls.length'), calls); assert.equal(await page('spoken.at(-1)'), 'A pergunta está na tela. Posso pesquisar na internet?');
  assert.equal(await page('pendingConfirm.field.value'), 'o melhor tênis para trilha'); assert.match(await page('pendingConfirm.card.textContent'), /DuckDuckGo.*IA que lê as páginas/); await say('sim');
  assert.deepEqual(asked, ['o melhor tênis para trilha']); const body = await page('calls.at(-1)'); assert.match(body, /Loja inventada/); assert.ok(!/Zebra|curiosidade/.test(body), 'the conversation does not go with the search');
  assert.match(await last(), /Fontes consultadas: Loja inventada[\s\S]*Consultado em/);
  await say('procura na internet por que meu sono está ruim'); assert.equal(asked.length, 1); assert.equal(await page('pendingConfirm.field.value'), 'por que meu sono está ruim'); await say('não'); assert.equal(asked.length, 1);
  await say('procura na internet a dor inventada da Fulana'); await page(`pendingConfirm.field.value='dor no joelho'; pendingConfirm.yes.click(); pendingConfirm===null`); await wait(500); assert.deepEqual(asked.slice(1), ['dor no joelho'], 'only the words left on the card');
  await say('procura na internet qualquer coisa'); await page(`pendingConfirm.field.value='  '; pendingConfirm.yes.click(); pendingConfirm===null`); await wait(200); assert.equal(asked.length, 2, 'an empty question is a no');
  const kept = await page(`JSON.stringify(history)+JSON.stringify(store.get('history',[]))`), noise = await page(`spoken.join()`), log = fs.readdirSync(base, { recursive: true }).map(f => path.join(base, String(f))).filter(f => fs.lstatSync(f).isFile() && fs.lstatSync(f).size < 5e6 && !/Cache|Code|blob|Local Storage|Session/i.test(f)).map(f => fs.readFileSync(f, 'latin1')).join();
  for (const secret of ['Fulana', 'joelho', 'para trilha', 'meu sono', 'qualquer coisa']) { assert.ok(!kept.includes(secret), 'kept: ' + secret); assert.ok(!noise.includes(secret), 'said: ' + secret); assert.ok(!log.includes(secret), 'on disk: ' + secret); }
  console.log('ok: what he asks the internet is not kept, said aloud or logged');

  // A slow page: he stops, goes on to something else, or starts recording before it comes.
  let release; ipcMain.removeHandler('research:fetch'); ipcMain.handle('research:fetch', () => new Promise(x => { release = () => x({ ok: true, sources: [{ title: 'Loja tardia', url: 'https://example.org/x', snippet: 'x', text: 'Um texto tardio inventado.' }] }); }));
  const slow = async (during, after) => { await say('procura na internet tema lento'); calls = await page('calls.length'); await page('settleConfirm(true); true'); await wait(300); await page(during); const n = await page('spoken.length'); release(); await wait(500); const r = { text: await last(), calls: await page('calls.length') - calls, said: await page('spoken.length') - n }; if (after) await page(after); return r; };
  let r = await slow('stopSpeaking(); true'); assert.match(r.text, /interrompida/); assert.equal(r.calls, 0, 'no AI is paid after a stop'); assert.equal(r.said, 0);
  r = await slow('showcaseState.active=true', 'showcaseState.active=false'); assert.match(r.text, /interrompida/); assert.equal(r.calls, 0);
  r = await slow('turnNo++; true'); assert.match(r.text, /^Jarvis: Resultado da pesquisa "tema lento"/); assert.equal(r.said, 0, 'not read over what came after');
  await say('procura na internet tema dois'); await page('showcaseState.active=true; settleConfirm(true); true'); await wait(300); assert.match(await last(), /gravação.*Nada saiu do Mac/); await page('showcaseState.active=false');
  // The yes is for this question, now, and for who is named on the card.
  await page('window.sent=0;true'); ipcMain.removeHandler('research:fetch'); ipcMain.handle('research:fetch', (_e, q) => { asked.push(q.query); return { ok: true, sources: [{ title: 'Loja nova', url: 'https://example.org/n', snippet: 'x', text: 'Um texto inventado.' }] }; });
  const none = async (why, line) => { await wait(100); assert.equal(asked.length, sentBefore, why); assert.equal(await page('!!pendingConfirm'), false, why); assert.match(await page(`[...document.querySelectorAll('#messages .msg')].slice(-4).map(x=>x.textContent).join('|')`), line, why); };
  let sentBefore = asked.length; const card = async t => { sentBefore = asked.length; await say(t); assert.equal(await page('webAsked()'), true, t); };
  for (const t of ['pesquisa sobre barracas', 'pesquisa barracas', 'procura na internet barracas', 'research tents']) { await card(t); assert.match(await page('pendingConfirm.card.textContent'), /(IA que lê as páginas|AI that reads the pages), Claude \(claude-/); assert.equal(asked.length, sentBefore, t); await page('settleConfirm(false);lastLang="pt";true'); }
  await card('pesquisa sobre barracas'); await say('me conta outra curiosidade'); await none('he changed the subject', /Pedido de pesquisa cancelado/); await say('sim'); await none('a yes that comes after that', /./);
  await card('pesquisa sobre barracas'); await page('stopSpeaking();true'); await none('he stopped', /Pedido de pesquisa cancelado/);
  await card('pesquisa sobre barracas'); await page('pendingConfirm.at-=WEB_LIVES+1;pendingConfirm.yes.click();true'); await none('an old yes', /expirou/);
  await card('pesquisa sobre barracas'); await page('window.oldYes=pendingConfirm.yes;true'); await say('pesquisa sobre fogareiros'); await page('oldYes.disabled=false;oldYes.click();true'); await wait(100); assert.equal(asked.length, sentBefore, 'the button of an earlier card'); assert.equal(await page('webAsked()'), true); await say('não');
  await card('pesquisa sobre barracas'); await page('dispatchShowcase({type:"enter"});dispatchShowcase({type:"exit"});true'); await none('he recorded meanwhile', /gravação/);
  await card('pesquisa sobre barracas'); await page(`pendingConfirm.field.value='barracas sk-ant-api03-inventedinventedinvented';pendingConfirm.yes.click();true`); await wait(150);
  assert.equal(asked.length, sentBefore, 'what looks like a key'); assert.equal(await page('webAsked()'), true, 'asked again'); assert.ok(!/sk-ant/.test(await page('pendingConfirm.field.value'))); assert.match(await page('pendingConfirm.card.textContent'), /chave ou senha/); await say('não');
  await card('pesquisa sobre barracas'); await page(`window.keep=settings;settings={...settings,keys:{...settings.keys,openai:'sk-invented-invented-invented'},mode:'openai'};pendingConfirm.yes.click();true`); await wait(150);
  assert.equal(asked.length, sentBefore, 'another AI'); assert.match(await page('pendingConfirm.card.textContent'), /Mudou quem recebe/); await say('não'); await page('settings=keep;true');
  // The AI changes while the pages are being read: nothing is paid.
  ipcMain.removeHandler('research:fetch'); ipcMain.handle('research:fetch', () => new Promise(x => { release = () => x({ ok: true, sources: [{ title: 'Loja', url: 'https://example.org/n', snippet: 'x', text: 'x' }] }); }));
  await card('pesquisa sobre barracas'); calls = await page('calls.length'); await page('settleConfirm(true);true'); await wait(300); await page(`settings={...settings,keys:{...settings.keys,openai:'sk-invented-invented-invented'},mode:'openai'};true`); release(); await wait(300); assert.equal(await page('calls.length'), calls); assert.match(await last(), /a IA que leria as páginas mudou/); await page('settings=keep;true');
  // The live voice is told the answer in his turn only.
  await page(`window.told=[];window.live={userBusy:false,connected:true,reportResult:t=>told.push(['say',t]),injectContext:t=>told.push(['know',t])};realtimeActive=true;realtimeClient=live;true`);
  const toldLive = async during => { await page(`told.length=0;showConfirmCard({type:'research',query:'tema vivo',lang:'pt'},{quiet:true});settleConfirm(true);true`); await wait(300); await page(during + ';true'); release(); await wait(400); return page('told'); };
  let t = await toldLive('1'); assert.equal(t.length, 1); assert.equal(t[0][0], 'say'); assert.match(t[0][1], /Resposta inventada/); assert.equal(await page('voiceRead'), 'pages', 'what was read online gives no orders');
  for (const during of ['liveTurn++', 'live.userBusy=true', 'realtimeClient={...live}', 'stopSpeaking()']) { t = await toldLive(during); assert.ok(t.every(x => x[0] === 'know' && !/Resposta inventada|tema vivo/.test(x[1])), during); await page('live.userBusy=false;realtimeClient=live;true'); }
  await page('realtimeActive=false;realtimeClient=null;webAckLang=null;voiceRead="";true');
  console.log('ok: a yes is for one question, one recipient and two minutes, and nothing late enters another turn');
  // Without an AI the card says Google, and only his yes opens it.
  await page(`window.keysBefore=settings.keys;settings.keys={};window.opened=[];window.oldHands=JarvisBrain.connectedBrains;JarvisBrain.connectedBrains=()=>[];true`); await say('procura na internet tênis'); assert.match(await page('pendingConfirm.card.textContent'), /vai para o Google/); assert.equal(await page('pendingConfirm.intent.to'), 'google'); await say('não');
  await page(`settings.keys=keysBefore;JarvisBrain.connectedBrains=oldHands;true`);
  console.log('ok: stopped, recording or on to something else, a late answer is not read, and Google opens only with his yes');

  // His own data arriving late.
  const late = async during => { await page(`window.mailWas=dayMail;dayMail=()=>new Promise(x=>{window.go=()=>x({ok:true,connected:true,importantCount:1,unread:1,important:[{from:'Banco Tardio',subject:'Y'}]})});window.pend=ask('tenho algum email importante?',{voice:true});true`); await wait(300); await page(during); const n = await page('spoken.length'); await page('go();pend.then(()=>true)'); await wait(100); assert.ok(!/Banco Tardio/.test(await page(`document.querySelector('#messages').textContent`))); assert.equal(await page('spoken.length'), n); await page('showcaseState.active=false;dayMail=mailWas;true'); };
  await late('stopSpeaking(); true'); await late('showcaseState.active=true'); await late(`ask('O que eu tenho amanhã?',{}).then(()=>true)`);
  console.log('ok: an answer about his day that comes late is dropped');

  console.log('ok: "na internet" sends the question alone, answers with sources and time, and a question about himself waits for his yes');

  await say('lembra que eu prefiro treinar de manhã'); assert.match(await last(), /Anotei como preferência.*aprovar em Memória/);
  const rows = await page(`mnemonicCall('list').then(r=>r.rows.map(x=>[x.text,x.status]))`); assert.deepEqual(rows, [['Eu prefiro treinar de manhã', 'pending']]);
  console.log('ok: a preference waits for his approval in Memory');

  await page('showcaseState.active=true'); const before = await page('spoken.length'); await say('o que eu tenho amanhã?', true);
  assert.ok(!/Aurora|Dentista/.test(await page(`[...document.querySelectorAll('#messages .msg')].slice(-2).map(x=>x.textContent).join()`) + await page(`spoken.slice(${before}).join()`))); await page('showcaseState.active=false');
  console.log('ok: while he records, nothing of his day is shown or said');

  // His choice of 27 Dec: his usual voice reads these too. The Mac's voice only when it cannot.
  await page(`window.fakeSpeak=speak;speak=realSpeak;window.cloud=[];window.mac=[];window.asks=0;window.confirm=()=>{asks++;return false};settings.interruptible=false;settings.keys={...settings.keys,openai:'sk-invented-invented-invented'};
    window.play=async()=>{};playAudioBuffer=()=>play();speakSystem=async t=>{mac.push(t)};
    JarvisVoice.synthesizeSpeechWithLocalFallback=async o=>{cloud.push([o.text,o.voice]);if(window.broken)throw Object.assign(Error('invented failure'),{status:429});return {audio:new ArrayBuffer(8),contentType:'audio/wav',provider:'openai',modelUsed:'gpt-realtime-mini',usage:null}};true`);
  await say('o que eu tenho amanhã?', true); await say('como eu dormi?', true); await say('tenho algum email importante?', true);
  let read = await page('cloud'); assert.match(read.map(x => x[0]).join(' '), /2 compromissos.*09:30.*5 horas e 30 minutos/); assert.ok(!/Aurora|Dentista|Banco|Contrato/.test(JSON.stringify(read)), 'no title, sender or subject leaves');
  assert.deepEqual([...new Set(read.map(x => x[1]))], [await page('JarvisVoice.normalizeVoiceProfile(settings.realtimeVoiceName)')]); assert.deepEqual(await page('mac'), []); assert.equal(await page('asks'), 0, 'inside the ceiling nothing is asked');
  await page('window.broken=true;cloud=[];true'); await say('como eu dormi?', true); assert.equal((await page('mac')).join(' '), (await page('cloud')).map(x => x[0]).join(' '), 'the Mac reads the same words'); assert.ok((await page('mac')).length);
  await page('window.broken=false;mac=[];play=()=>new Promise(x=>{currentAudioSettle=x});window.pend=ask("como eu dormi?",{voice:true});true'); await wait(500); assert.equal(await page('speakingNow&&readingHis'), true);
  await page('dispatchShowcase({type:"enter"}); true'); await page('pend.then(()=>true)'); assert.equal(await page('speakingNow'), false, 'recording stops it'); assert.deepEqual(await page('mac'), []); await page('dispatchShowcase({type:"exit"});heldTurns.push({his:true,gen:-1});dispatchShowcase({type:"enter"});true'); assert.equal(await page('heldTurns.length'), 0, 'nor is it kept to go on later');
  await page('dispatchShowcase({type:"exit"}); speak=fakeSpeak; true');
  console.log('ok: his usual voice reads his day, without titles or senders; the Mac steps in if it fails, and recording stops it');
  assert.deepEqual(problems, []); console.log('DAY ANSWERS OK'); app.exit(0);
})().catch(e => { console.error('DAY ANSWERS FAILED', e && e.stack || e, problems); app.exit(1); });
