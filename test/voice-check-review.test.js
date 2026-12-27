'use strict';
// Second round of the check of a reading aloud, after ChatGPT's review of 90562ea. Every text
// is invented and nothing goes to the network. Good readings that are still refused are
// listed too, so that nobody takes them for solved.
const test = require('node:test'), assert = require('node:assert/strict');
const { check } = require('../renderer/voice-check.js'), V = require('../renderer/voice.js'), RA = require('../renderer/readaloud.js');
const ok = (a, b) => check(a, b).ok;

const REFUSED = [
  // money: the small coin belongs to a currency
  ['Saldo de €0,50', 'Saldo de cinquenta pence'], ['Saldo de €1,50', 'Saldo de um euro e cinquenta pence'], ['It costs £0.50', 'It costs fifty cents'],
  ['It costs €0.50 for you', 'It costs fifty cents for you'], ['Saldo de €0,50', 'Saldo de cinquenta centavos'],
  // a dash that may be a minus
  ['A temperatura é - 5 graus', 'A temperatura é 5 graus'], ['A temperatura é – 5 graus', 'A temperatura é 5 graus'], ['A conta é 10 - 5', 'A conta é 10 a 5'],
  ['A conta é 10-5', 'A conta é 10 a 5'], ['A conta é 10 - 5', 'A conta é 10 5'],
  // precision
  ['It is 0.000000001 million', 'It is 0'], ['It is 1.2345678 million', 'It is 1,234,568'], ['Leve .5 kg para você', 'Leve 5 kg para você'], ['Foram 1e5 passos hoje', 'Foram 1 e 5 passos hoje'],
  // fractions, scores and durations are not days or hours
  ['2/3 dos dados', '2 de março dos dados'], ['O valor é 24/7 hoje', 'O valor é 24 de julho hoje'], ['nota 8/10 para você', 'nota 8 de outubro para você'],
  ['5:30 de corrida', '5 horas e 30 de corrida'], ['Pace 5:30 /km', 'Pace five hours thirty minutes per kilometre'],
  // time of the day
  ['The appointment is at 14:00.', 'The appointment is at two in the morning.'], ['O prazo é 08h.', 'O prazo é oito da noite.'], ['O prazo é 8h de uso', 'O prazo é oito da manhã de uso'],
  ['Às 12h para você', 'Às doze da manhã para você'], ['It rose 12.5%.', 'It rose twelve percent.'],
  // words, state and language
  ['✅ pago', '❌ pago'], ['não (confirmado)', 'não confirmado'], ['"não" confirmado', 'não confirmado'], ['The US team', 'The us team'], ['It may 5 times fail', 'It 5 may times fail'],
  ['a segunda reunião', 'a segundo reunião'], ['Preciso de uma', 'Preciso de um'], ['São cinco dias', 'São five days']
];
const ACCEPTED = [
  ['It costs £0.50', 'It costs fifty pence'], ['Saldo de €0,50', 'Saldo de cinquenta cêntimos'], ['Saldo de R$ 0,50', 'Saldo de cinquenta centavos'], ['Saldo de US$ 0,50', 'Saldo de cinquenta centavos de dólar'],
  ['A temperatura é –5 graus', 'A temperatura é menos cinco graus'], ['It is 0.000000001 million', 'It is 0.001'], ['It is 1.234 thousand dollars', 'It is $1,234'],
  ['The appointment is at 14:00.', 'The appointment is at two in the afternoon.'], ['O prazo é 08h.', 'O prazo é oito da manhã.'], ['It rose 12.5%.', 'It rose twelve and a half percent.'],
  ['Subiu 12,5% para você', 'Subiu doze e meio por cento para você'], ['Às 20:30 para você', 'Às oito e meia da noite para você'], ['Reunião às 14h com a equipe', 'Reunião às duas da tarde com a equipe'],
  ['Reunião das 9h às 12h de hoje', 'Reunião das nove às doze de hoje'], ['Hoje, 27/12, às 14h30 na sala', 'Hoje, vinte e sete de dezembro, às catorze e trinta na sala'], ['Nota 8/10 para você', 'Nota oito de dez para você'],
  ['Meta is worth $1.2M to the firm', 'Meta is worth one point two million dollars to the firm'], ['Custou R$ 5 mi para a empresa', 'Custou cinco milhões de reais para a empresa'],
  ['Faça 3x por semana de treino', 'Faça três vezes por semana de treino'], ['O e-mail do Prof. Silva', 'O email do professor Silva'], ['The S&P 500 fell 2.3% on Friday', 'The S and P five hundred fell two point three percent on Friday'],
  ['Dow at 48,250.75 for the day', 'Dow at forty-eight thousand two hundred and fifty point seven five for the day'], ['O dólar fechou em R$ 5,42 hoje', 'O dólar fechou em cinco reais e quarenta e dois centavos hoje'],
  ['Corrida de 21,1 km em 1:52:30 para você', 'Corrida de vinte e um vírgula um quilômetros em uma hora, cinquenta e dois minutos e trinta segundos para você'],
  ['Corrida de 10 km a 5:30/km para você', 'Corrida de dez quilômetros a cinco e trinta por quilômetro para você'], ['Dormiu 7,5 horas para a prova', 'Dormiu sete horas e meia para a prova'],
  ['Em 1º de janeiro de 2027 você viaja', 'Em primeiro de janeiro de dois mil e vinte e sete você viaja'], ["It's 5 o'clock and you're late", "It's five o'clock and you are late"]
];
// Right, and refused: the Mac voice reads these. Moving one to the list above is an improvement.
const STILL_REFUSED = [
  ['Reunião 9h–18h para você', 'Reunião nove às dezoito horas para você'], ['O dólar fechou em R$ 5,42 hoje', 'O dólar fechou em cinco e quarenta e dois hoje'], ['Meeting at 3 PM with the team', "Meeting at three o'clock PM with the team"],
  ['Faz 5°C em Lisboa, senhor', 'Faz cinco graus em Lisboa, senhor'], ['Subiu de 10% para 12% em um mês', 'Subiu de dez para doze por cento em um mês']
];
test('money, signs, precision, fractions and hours keep their meaning', () => { for (const [a, b] of REFUSED) { assert.ok(!ok(a, b), a + ' | ' + b); assert.ok(ok(a, a), a); } });
test('usual ways of saying the same thing pass', () => { for (const [a, b] of ACCEPTED) assert.ok(ok(a, b), a + ' | ' + b); });
test('known good readings that are still refused', () => { for (const [a, b] of STILL_REFUSED) assert.ok(!ok(a, b), 'now accepted, move it: ' + a + ' | ' + b); });

test('what goes to the voice keeps what the screen says', () => {
  for (const [a, b] of [['> 40 ms', '> 40 ms'], ['- 5 °C', '- 5 °C'], ['# 5', '# 5'], ['5_000', '5000'], ['- 5 °C\n- 3 °C', '- 5 °C - 3 °C'], ['- 3 ovos\n- 2 pães', '3 ovos. 2 pães'], ['> uma citação', 'uma citação'],
    ['x >= 5', 'x ≥ 5'], ['linguagem C# é boa', 'linguagem C# é boa'], ['O total é:\n```\n5\n```', 'O total é: código na tela'], ['Não\nconfirmo', 'Não, confirmo'], ['[ ] pagar a conta', 'por fazer: pagar a conta'],
    ['| dia | nota |\n|---|---|\n| 1 | 8 |', 'dia, nota. 1, 8'], ['~~não~~ sim, senhor', '(riscado: não) sim, senhor']]) {
    assert.equal(V.cleanForSpeech(a, 'pt'), b); assert.equal(V.cleanForSpeech(b, 'pt'), b, 'cleaned twice');
  }
});

// ---------- What the service sends ----------
const GOOD = 'O valor não foi confirmado.', BAD = 'O valor foi confirmado.';
const socket = list => class { constructor() { setTimeout(() => this.onopen(), 0); } close() {} send() { for (const e of list) this.onmessage({ data: JSON.stringify(e) }); } };
const audio = (content_index = 0, more) => ({ type: 'response.output_audio.delta', output_index: 0, content_index, delta: content_index ? 'AwQF' : 'AAEC', ...more });
const part = (transcript, content_index = 0, more) => ({ type: 'response.output_audio_transcript.done', output_index: 0, content_index, transcript, ...more });
const piece = delta => ({ type: 'response.output_audio_transcript.delta', output_index: 0, content_index: 0, delta });
const end = (...said) => ({ type: 'response.done', response: { status: 'completed', output: said.length ? [{ content: said.map(transcript => ({ type: 'output_audio', transcript })) }] : undefined } });
const reader = { text: GOOD, apiKey: 'k', model: 'm', voice: 'cedar', instructions: '', fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ value: 'ek' }) }) };
const play = list => RA.readAloud({ ...reader, WebSocketImpl: socket(list) });
test('the events and the end of the reply agree, complete and in order: played', async () => {
  for (const list of [
    [audio(), part(GOOD), end(GOOD)], [audio(), part(GOOD), end()], [audio(), end(GOOD)], [audio(), part(GOOD), part(GOOD), end(GOOD)], [audio(), piece('O valor não '), piece('foi confirmado.'), part(GOOD), end(GOOD)],
    [audio(1), audio(), part('foi confirmado.', 1), part('O valor não'), end('O valor não', 'foi confirmado.')]
  ]) assert.ok((await play(list)).audio.byteLength > 44);
  const wav = Buffer.from((await play([audio(1), audio(), end('O valor não', 'foi confirmado.')])).audio);
  assert.deepEqual([...wav.subarray(44)], [0, 1, 2, 3, 4, 5], 'the sound follows the order of the parts, not of arrival');
});
test('any disagreement, missing part or extra part: refused', async () => {
  for (const [why, list] of [
    ['no words', [audio(), end()]], ['half', [audio(), part('O valor'), end()]], ['wrong at the end only', [audio(), end(BAD)]],
    ['right event, wrong end', [audio(), part(GOOD), end(BAD)]], ['wrong event, right end', [audio(), part(BAD), end(GOOD)]],
    ['an extra part at the end', [audio(), part(GOOD), end(GOOD, 'Mas agora foi confirmado.')]], ['sound without words', [audio(), audio(1), part(GOOD), end(GOOD)]],
    ['wrong order', [audio(), audio(1), part('O valor não', 1), part('foi confirmado.', 0), end('foi confirmado.', 'O valor não')]],
    ['a part missing at the end', [audio(), audio(1), part('O valor não'), part('foi confirmado.', 1), end('O valor não')]],
    ['the same part twice, different', [audio(), part(BAD), part(GOOD), end()]], ['pieces unlike the whole', [audio(), piece(BAD), part(GOOD), end(GOOD)]]
  ]) await assert.rejects(play(list), e => e.code === 'unfaithful', why);
});
test('a repeated event counts once, and another reply is never mixed in', async () => {
  const mine = { response_id: 'mine' }, other = { response_id: 'other' }, done = end(GOOD); done.response.id = 'mine';
  const r = await play([{ type: 'response.created', response: { id: 'mine' } }, audio(0, { ...mine, event_id: 'e1' }), audio(0, { ...mine, event_id: 'e1' }), audio(0, other), part(BAD, 0, other),
    { type: 'response.done', response: { id: 'other', status: 'completed' } }, part(GOOD, 0, mine), done]);
  assert.equal(r.audio.byteLength, 44 + 3);
});

// Stopped at each moment; afterwards the service still sends everything.
for (const when of ['before the connection opens', 'after the request is sent', 'in the middle of the sound']) test('stopped ' + when + ': the late events change nothing', async () => {
  const stop = new AbortController(), seen = { sent: 0, closed: 0 }; let ws, result = 'waiting';
  class Late { constructor() { ws = this; } close() { seen.closed++; } send() { seen.sent++; } }
  const say = e => ws.onmessage({ data: JSON.stringify(e) });
  const reading = RA.readAloud({ ...reader, signal: stop.signal, timeoutMs: 30, WebSocketImpl: Late }).then(() => { result = 'audio'; }, e => { result = e.name; });
  while (!ws) await new Promise(r => setTimeout(r, 1));
  if (when !== 'before the connection opens') ws.onopen();
  if (when === 'in the middle of the sound') say(audio());
  const sent = seen.sent; stop.abort(); await reading; assert.equal(result, 'AbortError');
  const real = setTimeout; let clocks = 0; global.setTimeout = (...a) => { clocks++; return real(...a); };
  try { ws.onopen(); for (const e of [audio(), part(GOOD), end(GOOD)]) say(e); ws.onerror(); ws.onclose(); } finally { global.setTimeout = real; }
  assert.deepEqual([result, seen.sent, seen.closed, clocks], ['AbortError', sent, 1, 0]);
});
