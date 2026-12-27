'use strict';
// The one check of a reading aloud (renderer/voice-check.js), and what the reader does with it.
// All texts are invented. Nothing goes to the network.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { check, languageOf } = require('../renderer/voice-check.js'), V = require('../renderer/voice.js'), RA = require('../renderer/readaloud.js');
const { fakeVoice, output } = require('./helpers/fake-voice');
const ok = (a, b, o) => check(a, b, o).ok;

// The same thing, written and said in two ways.
const SAME = [
  ['Você correu 10 km em 52 minutos.', 'Você correu dez quilômetros em cinquenta e dois minutos.'],
  ['A reunião será às 14h', 'A reunião será às catorze horas'],
  ['A reunião será às 14h30.', 'A reunião será às catorze e trinta.'],
  ['A reunião será às 14:30.', 'A reunião será às duas e meia da tarde.'],
  ['Transferência de R$ 1.200,50 hoje', 'Transferência de mil e duzentos reais e cinquenta centavos hoje'],
  ['Transferência de R$ 1.200 para você', 'Transferência de mil e duzentos reais para você'],
  ['The transfer of $1,200.50 is done', 'The transfer of one thousand two hundred dollars and fifty cents is done'],
  ['The transfer of €5 million is done', 'The transfer of five million euros is done'],
  ['Foram 5 milhões de euros em vendas', 'Foram €5.000.000 em vendas'],
  ['Custou US$ 0,20 de voz', 'Custou vinte centavos de dólar de voz'],
  ['Subiu 12,5% em dezembro', 'Subiu doze vírgula cinco por cento em dezembro'],
  ['It rose 3.14% in May', 'It rose three point one four percent in May'],
  ['São -5 °C na montanha', 'São menos cinco graus Celsius na montanha'],
  ['Sleep 7h 34m, score 82', 'Sleep seven hours and thirty-four minutes, score eighty-two'],
  ['Dormiu 7h34 e acordou bem', 'Dormiu sete horas e trinta e quatro minutos e acordou bem'],
  ['Reunião em 27/12/2026 com a equipe', 'Reunião em vinte e sete de dezembro de dois mil e vinte e seis com a equipe'],
  ['It is due on December 27, 2026.', 'It is due on the twenty-seventh of December, twenty twenty-six.'],
  ['Desde 1 de janeiro', 'Desde primeiro de janeiro'],
  ['A versão 0.51.2.3 está pronta', 'A versão zero ponto cinquenta e um ponto dois ponto três está pronta'],
  ['A v0.50 está pronta', 'A versão 0.50 está pronta'],
  ['HRV 46 ms, resting HR 58 bpm', 'H R V forty-six milliseconds, resting HR fifty-eight beats per minute'],
  ['VO₂ max 51', 'VO2 max fifty-one'],
  ["Don't send it.", 'Do not send it.'],
  ['HRV acima de 40', 'HRV acima de quarenta'],
  ['Às 8:05 tem reunião', 'Às oito e cinco tem reunião'],
  ['Call at 8:15 am.', 'Call at eight fifteen AM.'],
  ['Call at 8:00 am', 'Call at eight a.m.'],
  ['Pace 5:30/km today', 'Pace five minutes thirty seconds per kilometre today'],
  ['6 x 400 m', 'six x four hundred metres'],
  ['10–12 km de corrida', 'dez a doze quilômetros de corrida'],
  ['1º lugar para você', 'Primeiro lugar para você'],
  ['O Sr. Silva ligou', 'O senhor Silva ligou'],
  ['Olá 👋 senhor', 'Olá, senhor'],
  ['Foram 1.200.000 passos e 3 mil saltos', 'Foram um milhão e duzentos mil passos e três mil saltos'],
  ['In 2026 we ship', 'In twenty twenty-six we ship'],
  ['A chave é 0071', 'A chave é zero zero sete um'],
  ['Velocidade 12 km/h', 'Velocidade doze quilômetros por hora'],
  ['Tens 1 mensagem', 'Tens uma mensagem'],
  ['São 2 mil e 5 euros', 'São 2.005 euros'],
  ['vinte e cinco por cento', '25%'],
  ['At 12:00 pm you rest', 'At twelve pm you rest'],
  ['Saldo: -R$ 5', 'Saldo: menos cinco reais'],
  ['05 Oct · 08:15 for you', 'five October, eight fifteen for you'],
  ['Ganhou €1,50 hoje, senhor', 'Ganhou um euro e cinquenta hoje, senhor'],
  ['5 minutos e 30 segundos', 'cinco minutos e trinta segundos'],
  ['Between 1 and 2 seconds', 'Between one and two seconds']
];
// Close enough to pass by mistake, and wrong.
const DIFFERENT = [
  ['Body Battery 72', 'Body Battery 27'],
  ['Body Battery 72', ''],
  ['O valor não foi confirmado.', 'O valor foi confirmado.'],
  ['Transferência de 120 euros', 'Transferência de 210 euros'],
  ['A reunião será às 14h', 'A reunião será às 18h'],
  ['A reunião será às 14:30.', 'A reunião será às duas e meia.'],
  ['Transferência de R$ 1.200 para você', 'Transferência de um vírgula dois reais para você'],
  ['Custou US$ 0,20 de voz', 'Custou dois dólares de voz'],
  ['Subiu 12,5% em dezembro', 'Subiu cento e vinte e cinco por cento em dezembro'],
  ['It rose 3.05% in May', 'It rose three point five percent in May'],
  ['São -5 °C na montanha', 'São cinco graus Celsius na montanha'],
  ['Reunião em 27/12/2026 com a equipe', 'Reunião em vinte e seis de dezembro de dois mil e vinte e sete com a equipe'],
  ['A versão 0.50 está pronta', 'A versão zero ponto cinco está pronta'],
  ["Don't send it.", 'Do send it.'],
  ['Não, confirmo.', 'Não confirmo.'],
  ['Ana ligou para Rui', 'Rui ligou para Ana'],
  ['Primeiro A, depois B', 'Primeiro B, depois A'],
  ['Compre 20, 26 e 30', 'Compre 2026 e 30'],
  ['HRV > 40', 'HRV 40'],
  ['Call at 8:15 am.', 'Call at eight fifteen PM.'],
  ['Meeting at 5:30 today', 'Meeting at five minutes thirty today'],
  ['45m de prancha', '45 metros de prancha'],
  ['10–12 km de corrida', 'dez doze quilômetros de corrida'],
  ['1º lugar para você', 'Segundo lugar para você'],
  ['Preço 1.200', 'Preço 1.2'],
  ['Vou lá.', 'Vou lá. E mais uma coisa.'],
  ['Vou lá. Depois volto.', 'Vou lá.'],
  ['Está pronto?', 'Está pronto.'],
  ['A chave é 0071', 'A chave é 71'],
  ['Sim → não', 'Sim não'],
  ['Velocidade 12 km/h', 'Velocidade doze quilômetros'],
  ['Tomou 5 mg', 'Tomou cinco gramas'],
  ['Tens 1 mensagem', 'Tens onze mensagem'],
  ['vinte e cinco', '20 e 5'],
  ['Saldo de €-5 hoje', 'Saldo de €5 hoje'],
  ['Saldo: - 5 euros', 'Saldo: 5 euros']
];
test('a faithful reading passes, however its numbers, dates, times, money and units are written', () => {
  for (const [a, b] of SAME) { assert.ok(ok(a, b), a + ' | ' + b); assert.ok(ok(a, a), a); }
});
test('a changed number, order, sign, unit or negation never passes', () => {
  for (const [a, b] of DIFFERENT) { assert.ok(!ok(a, b), a + ' | ' + b); if (b) assert.ok(ok(b, b), b); }
});

const U = 'zero um dois três quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezesseis dezessete dezoito dezenove'.split(' '), T = ',,vinte,trinta,quarenta,cinquenta,sessenta,setenta,oitenta,noventa'.split(','), H = ',cento,duzentos,trezentos,quatrocentos,quinhentos,seiscentos,setecentos,oitocentos,novecentos'.split(',');
const pt = n => n < 20 ? U[n] : n < 100 ? T[Math.floor(n / 10)] + (n % 10 ? ' e ' + U[n % 10] : '') : n === 100 ? 'cem' : n < 1000 ? H[Math.floor(n / 100)] + (n % 100 ? ' e ' + pt(n % 100) : '')
  : (n < 2000 ? 'mil' : pt(Math.floor(n / 1000)) + ' mil') + (n % 1000 ? (n % 1000 < 100 || n % 100 === 0 ? ' e ' : ' ') + pt(n % 1000) : '');
const u = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), t = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
const en = n => n < 20 ? u[n] : n < 100 ? t[Math.floor(n / 10)] + (n % 10 ? '-' + u[n % 10] : '') : n < 1000 ? u[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + en(n % 100) : '')
  : en(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? (n % 1000 < 100 ? ' and ' : ', ') + en(n % 1000) : '');
test('numbers written with digits and said in words are the same number, and no other', () => {
  for (const [say, before, after, dot] of [[pt, 'O total é de ', ' passos hoje', '.'], [en, 'The total is ', ' steps today', ',']]) for (let n = 0; n < 60000; n += n < 1300 ? 1 : 397) {
    const s = x => before + x + after, grouped = String(n).replace(/\B(?=(\d{3})+$)/g, dot);
    assert.ok(ok(s(grouped), s(say(n))) && ok(s(say(n)), s(n)), say(n));
    for (const m of [n + 1, n + 10, n * 10, n + 1000, Number([...String(n)].reverse().join(''))]) if (m !== n) assert.ok(!ok(s(grouped), s(say(m))), n + ' | ' + say(m));
  }
});
test('no hour is taken for another', () => {
  for (let h = 0; h < 24; h++) for (const m of [0, 1, 8, 15, 30, 45]) {
    const s = `A reunião é às ${h}:${String(m).padStart(2, '0')} hoje`, said = (a, b) => `A reunião é às ${pt(a)}${b ? ' e ' + pt(b) : ' horas'} hoje`;
    // "vinte e oito" could be 20:08 or 28: refused, so the Mac voice reads it.
    assert.equal(ok(s, said(h, m)), !(h === 20 && m > 0 && m < 10), s);
    for (let other = 0; other < 24; other++) if (other !== h) assert.ok(!ok(s, said(other, m)), s + ' | ' + said(other, m));
  }
});
test('a word left out, added or moved never passes', () => {
  const s = 'Senhor, o agente de pesquisa terminou o relatório e aguarda a sua revisão antes das 18h.', w = s.split(' ');
  for (let i = 0; i < w.length; i++) {
    assert.ok(!ok(s, w.filter((_, k) => k !== i).join(' ')), w[i]);
    assert.ok(!ok(s, [...w.slice(0, i), 'talvez', ...w.slice(i)].join(' ')), w[i]);
    if (i) assert.ok(!ok(s, [...w.slice(0, i - 1), w[i], w[i - 1], ...w.slice(i + 1)].join(' ')), w[i]);
  }
});
test('the language of the text decides what a dot means; without one, the form must be the same', () => {
  assert.deepEqual([languageOf('O valor não foi pago'), languageOf('The value is not paid'), languageOf('Total 1.200'), languageOf('Total 1.200', 'pt-BR')], ['pt', 'en', '', 'pt']);
  assert.ok(ok('Total 1.200', 'Total 1.200')); assert.ok(!ok('Total 1.200', 'Total mil e duzentos')); assert.ok(ok('Total 1.200', 'Total mil e duzentos', { lang: 'pt-BR' }));
  assert.ok(!ok('Due 05/06 for you', 'Due the fifth of June for you')); // day or month first?
});
test('nothing said, or nothing to compare, is refused', () => {
  for (const x of ['', '  ', null, undefined]) assert.equal(check('Sim, senhor.', x).reason, 'no-transcript');
  assert.equal(check('…', '…').reason, 'nothing-to-compare');
});

// ---------- The reader ----------
const read = (text, o, more) => V.synthesizeSpeech({ text, apiKey: 'k', ...more, ...fakeVoice(o) });
const refused = p => assert.rejects(p, e => e.code === 'unfaithful' && !/72|27/.test(e.message));
test('the reader hands over no audio that was not confirmed', async () => {
  await refused(read('Body Battery 72', { transcript: 'Body Battery 27' }));
  await refused(read('Body Battery 72', { transcript: '' }));
  assert.ok((await read('Body Battery 72', { transcript: 'Body Battery seventy-two' })).audio.byteLength);
});
// A socket that plays the events it is given.
const events = list => class { constructor() { setTimeout(() => this.onopen(), 0); } close() {} send() { for (const e of list) this.onmessage({ data: JSON.stringify(e) }); } };
const audio = { type: 'response.output_audio.delta', item_id: 'item_1', delta: 'AAEC' }, end = (...said) => ({ type: 'response.done', response: { status: 'completed', output: said.length ? output(...said) : undefined } });
const part = (transcript, content_index = 0) => ({ type: 'response.output_audio_transcript.done', item_id: 'item_1', output_index: 0, content_index, transcript });
const play = list => RA.readAloud({ text: 'O valor não foi confirmado.', apiKey: 'k', model: 'm', voice: 'cedar', instructions: '', WebSocketImpl: events(list), fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ value: 'ek' }) }) });
test('a repeated event is not said twice, parts are joined, and the end of the reply can carry the text', async () => {
  const good = 'O valor não foi confirmado.';
  assert.ok((await play([audio, part(good), part(good), end(good)])).audio);
  assert.ok((await play([audio, { ...audio, content_index: 1 }, part('O valor não'), part('foi confirmado.', 1), end('O valor não', 'foi confirmado.')])).audio);
  assert.ok((await play([audio, end(good)])).audio);
  await refused(play([audio, end()]));
  await refused(play([audio, end('O valor foi confirmado.')]));
  await refused(play([audio, part('O valor'), end()]));
});
test('a refused reading is not paid a second time, and he is told why in both languages', () => {
  assert.equal(V.worthRetry(Object.assign(new Error('x'), { code: 'unfaithful' }), 900), false);
  assert.match(V.macVoiceReason('unfaithful', '', true), /voz do Mac.*não a toquei.*original permanece na tela/); assert.match(V.macVoiceReason('unfaithful', '', false), /voice of the Mac.*did not play it/);
});
test('signs that change the meaning reach the voice', () => {
  for (const [a, b] of [['HRV > 40', 'HRV > 40'], ['> uma citação', 'uma citação'], ['~5 km', '~5 km'], ['5 * 3', '5 × 3'], ['5*3', '5 × 3'], ['o item #5', 'o item #5'], ['## Título', 'Título'], ['**b** e ~~c~~', 'b e (riscado: c)']]) assert.equal(V.cleanForSpeech(a), b);
});
test('one check only: the reader keeps no copy, and the page loads it first', () => {
  const file = f => fs.readFileSync(path.join(__dirname, '../renderer', f), 'utf8'), page = file('index.html');
  assert.ok(page.indexOf('voice-check.js') > 0 && page.indexOf('voice-check.js') < page.indexOf('"readaloud.js"'));
  assert.match(file('readaloud.js'), /JarvisVoiceCheck/); assert.doesNotMatch(file('voice-check.js'), /fetch\(|WebSocket|localStorage|console\./);
});
