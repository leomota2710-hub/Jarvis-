'use strict';
// Questions about his own day, with invented data.
const test = require('node:test'), assert = require('node:assert/strict');
const A = require('../renderer/dayanswers.js'), I = require('../renderer/intents.js');
const T = require('../renderer/training.js');
const now = new Date(2026, 11, 27, 10, 0).getTime(); // a Sunday
const local = { notes: 'ok', reminders: 'ok' }, hours = (date, prob, from = 0) => Array.from({ length: 24 - from }, (_, i) => ({ time: date + 'T' + String(from + i).padStart(2, '0') + ':00', rainProb: prob(from + i) }));
// Without the last line, which names the source.
const ask = (text, input, after) => { const a = full(text, input, after); return { ...a, show: a.show.replace(/\n_(?:Fonte|Source): .*_$/, '') }; };
const full = (text, input, after) => { const q = A.read(text, now, after); assert.ok(q, 'not read: ' + text); return A.answer(q, { now, lang: 'pt', sir: ', senhor', local, ...input }); };
const type = (text, after) => (A.read(text, now, after) || {}).type || null;

test('everyday questions are read, in Portuguese and English', () => {
  for (const [want, list] of Object.entries({
    agenda: ['O que eu tenho amanhã?', 'o que tenho hoje', 'Jarvis, o que eu tenho na sexta-feira?', 'e o que eu tenho amanhã?', 'tenho reunião hoje?', 'tenho algo marcado para amanhã?', 'qual é a minha agenda de hoje?', 'como está minha agenda amanhã?', 'o que tem na agenda hoje?', 'o que eu tenho essa semana?', 'What do I have tomorrow?', "what's on my calendar today?"],
    next: ['qual é o meu próximo compromisso?', 'que horas é minha próxima reunião?', "what's my next meeting?"],
    sleep: ['como eu dormi?', 'Como dormi essa noite?', 'como foi meu sono hoje?', 'dormi bem?', 'quantas horas eu dormi?', 'how did I sleep last night?'],
    recovery: ['como está minha recuperação?', 'qual meu body battery?', 'estou recuperado?'],
    why: ['por que eu dormi mal?', 'por que estou tão cansado hoje?', 'why am I so tired?'],
    weather: ['vai chover hoje?', 'será que vai chover amanhã?', 'preciso de guarda-chuva?', 'como vai estar o tempo no sábado?', 'vai chover hoje à tarde?', 'vai chover amanhã de manhã?', 'will it rain tomorrow?', 'will it rain this afternoon?'],
    train: ['posso treinar forte hoje?', 'dá para correr hoje?', 'can I train hard today?'],
    mail: ['tenho algum e-mail importante?', 'chegou email novo?', 'tenho emails pendentes', 'do I have any important emails?']
  })) for (const said of list) assert.equal(type(said), want, said);
});
test('a sentence that says anything more is left to whoever answered it before', () => {
  for (const said of ['', 'o que eu tenho que fazer para melhorar?', 'o que eu tenho amanhã de importante para o projeto do canal?', 'como dormi mal vou treinar leve', 'tenho reunião hoje e preciso de um resumo', 'não vai chover hoje', 'marca uma reunião amanhã', 'manda um email', 'como dormir melhor?', 'por que o céu é azul?', 'e por que isso?', 'vai chover dinheiro hoje', 'Scout: o que eu tenho amanhã?', 'x'.repeat(200)]) assert.equal(type(said), null, said);
  assert.equal(type('e por que isso?', 'sleep'), 'why'); assert.equal(type('e por que isso?', 'agenda'), null);
});
test('days are counted from today', () => {
  const day = t => { const d = A.read(t, now).day; return [d.from, d.to]; };
  assert.deepEqual(day('o que eu tenho hoje?'), ['2026-12-27', '2026-12-27']); assert.deepEqual(day('o que eu tenho depois de amanhã?'), ['2026-12-29', '2026-12-29']);
  assert.deepEqual(day('o que eu tenho na sexta?'), ['2027-01-01', '2027-01-01']); assert.deepEqual(day('o que eu tenho essa semana?'), ['2026-12-27', '2026-12-27']);
  const monday = new Date(2026, 11, 28, 9).getTime(); assert.equal(A.read('o que eu tenho essa semana?', monday).day.to, '2027-01-03');
});
const sources = [[{ date: '2026-12-28', time: '15:00', title: 'Dentista inventado' }, { date: '2026-12-28', time: '09:30', title: 'Reunião Aurora' }, { date: '2026-12-27', time: '08:00', title: 'Corrida' }],
  [{ date: '2026-12-28', time: '09:30', title: '2026-12-28 09:30 Reunião Aurora' }], [{ date: '2026-12-28', time: '18:00', title: 'Comprar gel', reminder: true }]];
test('the agenda shows the titles and says only counts and times', () => {
  const a = ask('o que eu tenho amanhã?', { sources, google: { state: 'ok' } });
  assert.match(a.show, /^Amanhã você tem 2 compromissos e 1 lembrete, senhor\.\n• 09:30 · Reunião Aurora\n• 15:00 · Dentista inventado\n• 18:00 · Comprar gel \(lembrete\)$/);
  assert.equal(a.say, 'Amanhã você tem 2 compromissos e 1 lembrete, senhor. O primeiro é às 09:30. Os detalhes estão na tela.');
  for (const secret of ['Aurora', 'Dentista', 'gel', '09:30']) assert.ok(!a.keep.includes(secret));
  const n = ask('qual é o meu próximo compromisso?', { sources, google: { state: 'ok' } });
  assert.match(n.show, /amanhã às 09:30: Reunião Aurora/); assert.ok(!/Aurora/.test(n.say + n.keep));
});
test('an empty or unread calendar is said as it is', () => {
  assert.equal(ask('o que eu tenho amanhã?', { sources: [], google: { state: 'ok' } }).show, 'Nada registrado amanhã, senhor.');
  assert.match(ask('o que eu tenho amanhã?', { sources: [], google: { state: 'off' } }).say, /Google Calendar não está conectado/);
  assert.match(ask('o que eu tenho amanhã?', { sources, google: { state: 'error' } }).say, /pode faltar algo/);
  assert.match(ask('o que eu tenho amanhã?', { sources: [] }).say, /pode faltar algo/);
  assert.match(ask('o que eu tenho hoje?', { sources, google: { state: 'ok' } }).say, /já passou/);
  // Any source that was not read: "I did not find", never "nothing recorded".
  for (const [input, why] of [[{ google: { state: 'ok' }, local: { notes: 'error', reminders: 'ok' } }, /notas/], [{ google: { state: 'ok' }, local: { notes: 'ok', reminders: 'error' } }, /lembretes/], [{ google: { state: 'ok' }, local: { notes: 'off', reminders: 'ok' } }, /desligada/], [{ google: { state: 'ok', skipped: 1 } }, /./], [{ google: { state: 'stale', at: now } }, /salva/], [{ google: { state: 'error' } }, /./], [{ google: { state: 'ok' }, local: undefined }, /./]])
    for (const said of ['o que eu tenho amanhã?', 'qual é o meu próximo compromisso?']) { const { say } = ask(said, { sources: [], ...input }); assert.match(say, /[Nn]ão encontrei.*não li todas as fontes/); assert.ok(!/registrado/.test(say)); assert.match(say, why); }
});
const night = (date, seconds, more) => ({ date, seconds, score: 61, ...more });
const health = { connected: true, call: 'modify', summary: { bodyBattery: 42, restingHr: 51 }, series: { sleep: [night('2026-12-23', 27000), night('2026-12-24', 27000), night('2026-12-25', 27000),
  night('2026-12-27', 19800, { deep: 1800, ideal: { deep: [3600, 7200] }, awake: 2400 })], hrv: [{ date: '2026-12-27', hrv: 38, balancedLow: 45, balancedUpper: 60 }] } };
test('sleep is answered with the figures of that night, against the nights before', () => {
  const a = ask('como eu dormi?', { health });
  assert.equal(a.show, 'Na última noite você dormiu 5h30, nota 61 de 100. 2h00 a menos que a média das últimas 3 noites.');
  assert.match(a.say, /5 horas e 30 minutos.* 2 horas a menos/); assert.ok(!/\d/.test(a.keep));
  const why = A.answer(A.read('e por que isso?', now, 'sleep', ask('como eu dormi?', { health }).night), { now, lang: 'pt', sir: '', health }).show;
  for (const part of [/2h00 a menos/, /sono profundo de 30 minutos, abaixo dos 60/, /40 minutos acordado/, /HRV de 38 ms, abaixo/, /não um diagnóstico/]) assert.match(why, part);
  // Each figure of the recovery has its own day.
  const daily = rows => ({ ...health, series: { ...health.series, daily: rows } });
  assert.match(ask('como está minha recuperação?', { health: daily([{ date: '2026-12-27', bodyBattery: 42, restingHr: 51 }]) }).show, /^Body Battery 42; HRV 38 ms, abaixo da sua faixa; FC em repouso 51\.$/);
  assert.match(ask('como está minha recuperação?', { health: daily([{ date: '2026-12-25', bodyBattery: 42, restingHr: 51 }]) }).show, /^Body Battery 42 \(de sex 25\/12\);.*FC em repouso 51 \(de sex 25\/12\)\.$/);
  assert.match(ask('como está minha recuperação?', { health }).show, /51 \(data não informada\)/);
});
test('"ontem" is never answered with another night', () => {
  const two = { ...health, series: { ...health.series, sleep: [night('2026-12-26', 25200), night('2026-12-27', 19800)] } };
  assert.equal(ask('como eu dormi ontem?', { health: two }).show, 'De ontem para hoje (dom 27/12): 5h30, nota 61 de 100. Na noite anterior (sáb 26/12): 7h00, nota 61 de 100.');
  assert.match(ask('como eu dormi ontem?', { health }).show, /Na noite anterior \(sáb 26\/12\): sem registro no Garmin/);
  // The follow-up keeps the night of the answer, also when the day has turned.
  const old = { ...health, series: { sleep: [night('2026-12-25', 19800)], hrv: [] } }, first = ask('como eu dormi?', { health: old }); assert.equal(first.night, '2026-12-25');
  const why = q => A.answer(q, { now, lang: 'pt', sir: '', health: old }).show, q = A.read('e por que isso?', now, 'sleep', first.night);
  assert.equal(q.night, '2026-12-25'); assert.ok(!/não tem o registro/.test(why(q)));
  assert.match(why(A.read('por que eu dormi mal?', now)), /não tem o registro dessa noite \(dom 27\/12\)/);
});
test('after two nights, "por que isso?" explains both, and the night he picks is kept', () => {
  const two = { ...health, series: { sleep: [night('2026-12-23', 27000), night('2026-12-24', 27000), night('2026-12-25', 27000), night('2026-12-26', 14400, { score: 40 }), night('2026-12-27', 28800, { score: 90 })], hrv: [] } };
  const say = (text, last) => A.answer(A.read(text, now, 'sleep', last), { now, lang: 'pt', sir: '', health: two }), both = ask('como eu dormi ontem?', { health: two });
  const why = say('e por que isso?', both.night); assert.match(why.show, /Nada fora do normal.*\(noite de dom 27\/12\)[\s\S]*\(noite de sáb 26\/12\): dormiu \d/); assert.deepEqual(why.night, both.night);
  const one = say('e a anterior?', both.night); assert.match(one.show, /sáb 26\/12/); assert.ok(!/27\/12/.test(one.show)); assert.equal(one.night, '2026-12-26');
  assert.match(say('e por que isso?', one.night).show, /sáb 26\/12/); assert.match(say('e a de sexta?', both.night).show, /sex 25\/12/);
  // Nothing says which night: he is asked, never told about another.
  const lost = say('e por que isso?'); assert.match(lost.show, /^De qual noite/); assert.ok(!/12/.test(lost.show));
});
test('an old night is never called last night, and a missing one is never filled in', () => {
  const old = { ...health, series: { sleep: [night('2026-12-25', 27000)], hrv: [] } };
  assert.match(ask('como eu dormi?', { health: old }).show, /ainda não chegou do Garmin\. A mais recente é de sex 25\/12: 7h30/);
  assert.match(ask('como eu dormi?', { health: { connected: true, summary: {}, series: { sleep: [] } } }).show, /ainda não tem registro/);
  assert.match(ask('como eu dormi?', { health: { connected: false } }).show, /não está conectado/); assert.match(ask('como eu dormi?', { health: { connected: true, error: 'x' } }).show, /não respondeu/);
});
test('rain comes from the forecast of that day, or not at all', () => {
  const weather = { configured: true, fetchedAt: now, daily: [{ date: '2026-12-27', rainProb: 80, minC: 4, maxC: 9 }, { date: '2026-12-28', rainProb: 10 }], hourly: hours('2026-12-27', h => h === 9 ? 95 : h === 15 ? 75 : 20) };
  assert.equal(ask('vai chover hoje?', { weather }).show, 'Sim, deve chover hoje, daqui até a meia-noite, senhor: chance de até 75%, maior às 15:00. No dia, de 4 a 9 graus.');
  assert.match(ask('vai chover amanhã?', { weather }).show, /^Não deve chover amanhã, senhor: chance de 10%\.$/);
  assert.match(ask('vai chover na sexta?', { weather }).show, /Não tenho a previsão/); assert.match(ask('vai chover hoje?', { weather: { configured: false } }).show, /não está configurado/);
  for (const failed of [{ configured: true, failed: true }, { configured: true, daily: [] }]) assert.match(ask('vai chover hoje?', { weather: failed }).show, /Não consegui ler a previsão/);
  assert.match(ask('vai chover hoje?', { weather: { ...weather, hourly: [] } }).show, /chance de 80% no dia inteiro, contando as horas que já passaram/);
  assert.match(ask('vai chover hoje?', { weather: { ...weather, fetchedAt: undefined } }).show, /Não sei de quando/);
  assert.match(ask('vai chover hoje?', { weather: { ...weather, fetchedAt: now - 5 * 3600000 } }).show, /previsão antiga/);
});
test('email: senders and subjects on the screen only, and a failure is not an empty inbox', () => {
  const mail = { ok: true, connected: true, importantCount: 1, unread: 4, important: [{ from: 'Banco Inventado', subject: 'Contrato' }] };
  const a = ask('tenho algum email importante?', { mail });
  assert.match(a.show, /Banco Inventado: Contrato/); assert.ok(!/Banco|Contrato/.test(a.say + a.keep)); assert.match(a.say, /^1 e-mail não lido com a marca de importante ou estrela, dos últimos três dias, senhor\. Os detalhes estão na tela\. Há mais 3 não lidos dos últimos dois dias\./);
  assert.match(ask('tenho e-mail urgente?', { mail }).say, /não me diz o que é urgente/); assert.match(ask('tenho emails pendentes?', { mail }).say, /Não sei quais esperam uma resposta/);
  assert.match(full('tenho algum email importante?', { mail: { ...mail, checkedAt: now } }).show, /Fonte: Gmail, só leitura, lido 27\/12 às 10:00/);
  assert.match(ask('tenho algum email importante?', { mail: { ok: false, connected: true, error: 'offline' } }).show, /não sei se há/); assert.match(ask('tenho algum email importante?', { mail: { connected: false } }).show, /não está conectado/);
});
test('"na internet" asks for an answer; a plain search and a first result stay as they were', () => {
  for (const [said, query] of [['procura na internet o melhor tênis para trilha', 'o melhor tênis para trilha'], ['pesquisa na internet sobre o Mont Blanc', 'o Mont Blanc'], ['procure tênis de trilha na internet', 'tênis de trilha'], ['busca online: tênis', 'tênis'], ['procura na internet por que o céu é azul', 'por que o céu é azul'], ['search online for trail shoes', 'trail shoes']]) {
    const r = I.parseIntent(said); assert.equal(r.type, 'research', said); assert.equal(r.query, query); }
  assert.equal(I.parseIntent('procura tênis').type, 'search'); assert.equal(I.parseIntent('procura tênis no google').type, 'search');
  assert.equal(I.parseIntent('procura tênis na internet e abre o primeiro resultado').type, 'search-open-first');
});
test('what changes by the hour is offered as a search, and nothing else is', () => {
  for (const said of ['qual o preço do bitcoin hoje?', 'quanto está o dólar?', 'qual a cotação do euro agora?', 'quem ganhou o jogo do time inventado ontem?', 'what is the price of gold today?']) assert.equal((A.current(said) || {}).type, 'research', said);
  for (const said of ['quanto está o meu treino?', 'qual o preço da minha hora?', 'o que é bitcoin?', 'quem ganhou a Copa de 1970?', 'quanto é dois mais dois?']) assert.equal(A.current(said), null, said);
});
test('a preference is a memory to approve; a task and a reminder stay what they were', () => {
  for (const [said, text] of [['lembra que eu prefiro treinar de manhã', 'Eu prefiro treinar de manhã'], ['Jarvis, lembre que não gosto de reunião cedo.', 'Não gosto de reunião cedo'], ['remember that I like short answers', 'I like short answers']]) assert.deepEqual([I.parseIntent(said).type, I.parseIntent(said).text], ['remember-preference', text], said);
  assert.equal(I.parseIntent('lembra que eu preciso comprar gel').type, 'remember-task'); assert.equal(I.parseIntent('lembra que eu gosto de quê?')?.type === 'remember-preference', false);
  assert.equal(I.tierFor(I.parseIntent('lembra que eu prefiro treinar de manhã')), 'auto');
  assert.equal(I.parseIntent('lembra que eu tenho que pagar a conta amanhã').due, 'amanhã');
});
test('what he asks to keep waits for his approval, even with guessing off', t => {
  const fs = require('node:fs'), folder = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'jarvis-asked-')), store = require('../mnemonic-store.js').createStore(folder);
  t.after(() => { store.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  assert.equal(store.dispatch('list').prefs.learn, false); assert.equal(store.dispatch('suggest', { text: 'Prefiro voz calma' }).skipped, true);
  assert.equal(store.dispatch('suggest', { text: 'Prefiro voz calma', asked: true }).ok, true);
  assert.deepEqual(store.dispatch('list').rows.map(r => r.status), ['pending']); assert.deepEqual(store.dispatch('retrieve', { query: 'voz calma' }).notes, []);
});
test('a part of the day has its own hours, or no answer', () => {
  const weather = { configured: true, place: 'Cidade', fetchedAt: now, daily: [{ date: '2026-12-27', rainProb: 90 }], hourly: hours('2026-12-27', h => ({ 11: 90, 12: 85, 16: 40 })[h] || 10) };
  const at = (h, w = weather, said = 'vai chover hoje à tarde?') => { const when = new Date(2026, 11, 27, h).getTime(); return A.answer(A.read(said, when), { now: when, lang: 'pt', sir: '', weather: w }).show; };
  // At 15:00 the rain of noon is over and does not count; the hours still to come do.
  assert.match(at(15), /^Pode chover hoje à tarde, daqui até 18h: chance de até 40%, maior às 16:00\./); assert.match(at(17), /^Não deve chover hoje à tarde, daqui até 18h: chance de até 10%/); assert.match(at(10), /chance de até 85%, maior às 12:00/);
  assert.match(at(15, { ...weather, hourly: hours('2026-12-27', () => 10).slice(0, 17) }), /Só tenho a previsão de parte dessas horas/);
  // The hours are those of the place: at 20:00 in Dublin it is already the 28th in Tokyo.
  const utc = Date.UTC(2026, 11, 27, 20), far = { configured: true, fetchedAt: utc, timeZone: 'Asia/Tokyo', daily: [{ date: '2026-12-28', rainProb: 60 }], hourly: hours('2026-12-28', h => h === 7 ? 60 : h === 4 ? 99 : 0) };
  assert.match(A.answer(A.read('vai chover hoje?', utc), { now: utc, lang: 'pt', sir: '', weather: far }).show, /chance de até 60%, maior às 07:00/);
  assert.match(ask('vai chover amanhã à tarde?', { weather }).show, /Não tenho a previsão por hora amanhã à tarde/);
  const late = A.answer(A.read('vai chover hoje à tarde?', now), { now: new Date(2026, 11, 27, 20).getTime(), lang: 'pt', weather }); assert.match(late.show, /já passou/);
});
test('advice about training needs the reading of today, and keeps what the training agent warns about', () => {
  const plan = (lines, pain = false) => ({ coachLines: lines, coachSource: lines.length ? 'x' : '', pain });
  const advice = (series, p = plan([])) => { const h = { connected: true, summary: { bodyBattery: 90, restingHr: 48, hrvMs: 60 }, series: { sleep: [], hrv: [], daily: [], ...series } };
    return ask('posso treinar forte hoje?', { health: h, verdict: T.verdict({ summary: A.todayOnly(h, now), series: h.series, plan: p, now: new Date(now), lang: 'pt' }) }).show; };
  const slept = [night('2026-12-27', 28800, { score: 85 })], day = [{ date: '2026-12-27', bodyBattery: 90, restingHr: 48 }], old = [{ date: '2026-12-26', bodyBattery: 90, restingHr: 48 }];
  for (const [what, series] of [['nothing', {}], ['sleep alone', { sleep: slept }], ['no sleep', { daily: day }], ['old sleep', { sleep: [night('2026-12-26', 28800)], daily: day }], ['old figures', { sleep: slept, daily: old }]]) assert.match(advice(series), /dados suficientes de hoje.*não dá para dizer/, what);
  const good = advice({ sleep: slept, daily: day }); assert.match(good, /não mostram nada contra, senhor\. Hoje: sono 8h00, nota 85; FC em repouso 48; Body Battery 90\./); assert.match(good, /Sem leitura de hoje: HRV/); assert.match(good, /Não encontrei o treino de hoje nas suas notas/); assert.match(good, /O plano do seu treinador vem primeiro/);
  assert.match(advice({ sleep: slept, daily: day }, plan([], true)), /dor ou doença.*não recomendo treinar forte/); assert.match(advice({}, plan([], true)), /dor ou doença/);
});
test('around midnight the day is the one on the Mac clock, in any zone', () => {
  const { execFileSync } = require('node:child_process');
  for (const TZ of ['America/Sao_Paulo', 'Europe/Dublin', 'Pacific/Kiritimati']) assert.equal(execFileSync(process.execPath, ['-e', `const A=require('./renderer/dayanswers.js'),d=(h,m)=>new Date(2026,11,27,h,m).getTime();process.stdout.write([A.read('o que eu tenho hoje?',d(23,59)).day.from,A.read('o que eu tenho amanhã?',d(0,1)).day.from].join())`], { cwd: require('node:path').join(__dirname, '..'), env: { ...process.env, TZ } }).toString(), '2026-12-27,2026-12-28', TZ);
});
test('the source is named on the screen, and a saved calendar says from when', () => {
  assert.match(full('o que eu tenho amanhã?', { sources, google: { state: 'stale', at: new Date(2026, 11, 26, 21, 5).getTime() } }).show, /última leitura salva, de 26\/12 às 21:05\.\n_Fonte: calendário e lembretes do JARVIS, Google Calendar_$/);
  assert.ok(!/Fonte/.test(full('o que eu tenho amanhã?', { sources, google: { state: 'ok' } }).say));
});
test('every question for the internet waits for his yes', () => {
  for (const said of ['procura na internet por que meu HRV está em 38', 'procura na internet leo@example.com', 'search online for my symptoms', 'procura na internet o melhor tênis para trilha', 'procura na internet quem ganhou o jogo de ontem', 'procura na internet a doença da Fulana Inventada']) assert.equal(I.tierFor(I.parseIntent(said)), 'confirm', said);
});
test('only the forecast is not private', () => {
  assert.equal(full('vai chover hoje?', { weather: { configured: false } }).private, false);
  for (const [said, input] of [['o que eu tenho amanhã?', { sources }], ['como eu dormi?', { health }], ['posso treinar forte hoje?', { health }], ['tenho algum email importante?', { mail: { ok: true, connected: true } }]]) assert.equal(full(said, input).private, true, said);
});
test('asked again: a waiting, a kept and a refused preference are not written twice', t => {
  const fs = require('node:fs'), folder = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'jarvis-asked-')), store = require('../mnemonic-store.js').createStore(folder);
  t.after(() => { store.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  const say = () => store.dispatch('suggest', { text: 'Prefiro voz calma', asked: true }), rows = () => store.dispatch('list').rows;
  assert.equal(say().ok, true); say(); assert.equal(rows().length, 1); assert.equal(rows()[0].status, 'pending');
  assert.equal(store.ledger.remove(store.ledger.list()[0]).ok, true);
  assert.equal(say().skipped, true); assert.equal(rows().filter(r => r.status === 'pending').length, 0);
});
