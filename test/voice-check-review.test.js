'use strict';
// Second and third rounds of the check of a reading aloud, after ChatGPT's reviews of 90562ea
// and 4ee00e1. Every text
// is invented and nothing goes to the network. Good readings that are still refused are
// listed too, so that nobody takes them for solved.
const test = require('node:test'), assert = require('node:assert/strict');
const { check } = require('../renderer/voice-check.js'), V = require('../renderer/voice.js'), RA = require('../renderer/readaloud.js');
const { output } = require('./helpers/fake-voice.js');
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
  ['Faz 5°C em Lisboa, senhor', 'Faz cinco graus em Lisboa, senhor'], ['Subiu de 10% para 12% em um mês', 'Subiu de dez para doze por cento em um mês'],
  // An hour that may be of either half of the day, and a list whose dashes may be minus signs.
  ['Reunião às 8:00 com a equipe', 'Reunião às oito da manhã com a equipe'], ['At 12:00 you rest', 'At noon you rest'],
  ['- 3 ovos\n- 2 pães', '3 ovos. 2 pães']
];
test('money, signs, precision, fractions and hours keep their meaning', () => { for (const [a, b] of REFUSED) { assert.ok(!ok(a, b), a + ' | ' + b); assert.ok(ok(a, a), a); } });
test('usual ways of saying the same thing pass', () => { for (const [a, b] of ACCEPTED) assert.ok(ok(a, b), a + ' | ' + b); });

// ---------- Third round: ranges, parts of the day, signs in lists ----------
const THIRD_REFUSED = [
  // a sum is not a range, going up or not
  ['A conta é 10-12', 'A conta é 10 a 12'], ['A conta é 10–12 hoje', 'A conta é 10 até 12 hoje'], ['O resultado de 10-12 km', 'O resultado de 10 a 12 km'], ['Placar 2-3 hoje', 'Placar 2 a 3 hoje'], ['Comprou 10 – 12 dias depois', 'Comprou 10 a 12 dias depois'],
  ['R$ 8-R$ 5 hoje', 'R$ 8 a R$ 5 hoje'], ['Faça 3x5-7 km', 'Faça 3 vezes 5 a 7 km'], ['Leva 5km-3km', 'Leva 5 km 3 km'], ['A conta é 10 a 12 km', 'A conta é 10-12 km'],
  ['The result is 10-12', 'The result is 10 to 12'], ['Calculate 3-5 now', 'Calculate 3 to 5 now'], ['The sum is 3-5 = -2', 'The sum is 3 to 5 equals minus 2'], ['The score is 2-3 today', 'The score is 2 to 3 today'], ['It is 10-12-15 km', 'It is 10 to 12-15 km'], ['Quanto é 10-12 km?', 'Quanto é 10 a 12 km?'], ['Some 10-12 kg e -2 kg', 'Some 10 a 12 kg e -2 kg'], ['Se x-5 km for menor', 'Se x 5 km for menor'], ['What is 10-12 km?', 'What is 10 to 12 km?'], ['The difference is 10-12 days', 'The difference is 10 through 12 days'],
  // the part of the day is not said twice, changed or invented
  ['Reunião às 14h da manhã', 'Reunião às duas da tarde da manhã'], ['Reunião às 8h da noite', 'Reunião às oito da manhã da noite'], ['Hoje à noite às 09:00', 'Hoje à noite às nove da manhã'], ['Reunião às 12h da noite', 'Reunião ao meio dia da noite'], ['Às 12h da noite você sai', 'Às meio dia da noite você sai'],
  ['Meeting at 14:00 am', 'Meeting at 2 pm am'], ['Meeting at 14:00 pm', 'Meeting at 2 pm'], ['Meeting at 8:00 pm', 'Meeting at eight in the morning pm'], ['Meeting at 12:00 am', 'Meeting at noon am'], ['Meeting at 9:00 tonight', 'Meeting at nine in the morning tonight'],
  ['Meeting at 12:30 am', 'Meeting at twelve thirty in the afternoon am'], ['Meeting at 5:00 with you', 'Meeting at five in the morning with you'], ['Meeting at 2:00 am', 'Meeting at 2:00 pm']
];
const THIRD_ACCEPTED = [
  ['Leva 10-12 dias', 'Leva dez a doze dias'], ['Leva 10–12 semanas', 'Leva dez a doze semanas'], ['Leia as páginas 10-12 hoje', 'Leia as páginas dez a doze hoje'], ['Aberto das 9h-18h', 'Aberto das nove às dezoito horas'], ['Custa R$ 5-R$ 8 hoje', 'Custa cinco reais a oito reais hoje'], ['Subiu 10%-12% para você', 'Subiu dez por cento a doze por cento para você'],
  ['It takes 10-12 days', 'It takes ten to twelve days'], ['Read pages 10-12 today', 'Read pages ten to twelve today'], ['A conta é 10-12', 'A conta é 10-12'],
  ['Reunião às 8h da noite', 'Reunião às oito da noite'], ['Reunião às 14:00 com a equipe', 'Reunião às duas da tarde com a equipe'], ['Meeting at 2:00 pm', 'Meeting at two pm'], ['Good morning. Meeting at 14:00 with the team', 'Good morning. Meeting at two pm with the team'], ['Meeting at 08:00 with the team', 'Meeting at eight in the morning with the team']
];
test('a sum is not a range, and an hour keeps the part of the day of the text', () => {
  for (const [a, b] of THIRD_REFUSED) { assert.ok(!ok(a, b), a + ' | ' + b); assert.ok(ok(a, a), a); }
  for (const [a, b] of THIRD_ACCEPTED) assert.ok(ok(a, b), a + ' | ' + b);
});
test('a sign before a figure is never taken for decoration, in any line', () => {
  for (const [a, b] of [['- 5\n- 3', '- 5. - 3'], ['+ 5\n+ 3', '+ 5. + 3'], ['Saldo:\n- 5\n- 3', 'Saldo: - 5. - 3'], ['- item\n- 5', 'item. - 5'], ['- 5 a\n\n- 3', '- 5 a. - 3'], ['- **5** itens\n- (3)', '- 5 itens. - (3)'], ['- .5\n- -3', '- .5. - -3'], ['- € 5\n- R$ 3', '- € 5. - R$ 3'],
    ['> 40\n> 50', '> 40. > 50'], ['> **40**\n> texto', '> 40 texto'], ['# 5\n# 6', '# 5. # 6'], ['10\n- 5', '10. - 5'], ['* 5 itens\n* 3 itens', '5 itens. 3 itens'], ['- um item\n- outro item', 'um item. outro item'], ['- *5*\n- `3`', '- 5. - 3']]) {
    const said = V.cleanForSpeech(a, 'pt'); assert.equal(said, b); assert.equal(V.cleanForSpeech(said, 'pt'), said, 'cleaned twice');
  }
  for (const [a, b] of [['- 5\n- 3', '5. 3'], ['- 5 points\n- 3 points', '5 points. 3 points'], ['+ 5 pontos\n- 3 pontos', '5 pontos. 3 pontos'], ['Balance:\n- 5\n- 3', 'Balance: five. Three']]) assert.ok(!ok(V.cleanForSpeech(a), b), a);
});
test('known good readings that are still refused', () => { for (const [a, b] of STILL_REFUSED) assert.ok(!ok(a, b), 'now accepted, move it: ' + a + ' | ' + b); });

test('what goes to the voice keeps what the screen says', () => {
  for (const [a, b] of [['> 40 ms', '> 40 ms'], ['- 5 °C', '- 5 °C'], ['# 5', '# 5'], ['5_000', '5000'], ['- 5 °C\n- 3 °C', '- 5 °C. - 3 °C'], ['- 3 ovos\n- 2 pães', '- 3 ovos. - 2 pães'], ['> uma citação', 'uma citação'],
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
const end = (...said) => ({ type: 'response.done', response: { status: 'completed', output: said.length ? output(...said) : undefined } });
const reader = { text: GOOD, apiKey: 'k', model: 'm', voice: 'cedar', instructions: '', fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ value: 'ek' }) }) };
const play = list => RA.readAloud({ ...reader, WebSocketImpl: socket(list) });
test('the events and the end of the reply agree, complete and in order: played', async () => {
  for (const list of [
    [audio(), part(GOOD), end(GOOD)], [audio(), end(GOOD)], [audio(), part(GOOD), part(GOOD), end(GOOD)], [audio(), piece('O valor não '), piece('foi confirmado.'), part(GOOD), end(GOOD)],
    [audio(1), audio(), part('foi confirmado.', 1), part('O valor não'), end('O valor não', 'foi confirmado.')]
  ]) assert.ok((await play(list)).audio.byteLength > 44);
  const wav = Buffer.from((await play([audio(1), audio(), end('O valor não', 'foi confirmado.')])).audio);
  assert.deepEqual([...wav.subarray(44)], [0, 1, 2, 3, 4, 5], 'the sound follows the order of the parts, not of arrival');
});
test('any disagreement, missing part or extra part: refused', async () => {
  for (const [why, list] of [
    ['no words', [audio(), end()]], ['complete events, but no final list', [audio(), part(GOOD), end()]], ['half', [audio(), part('O valor'), end()]], ['wrong at the end only', [audio(), end(BAD)]],
    ['right event, wrong end', [audio(), part(GOOD), end(BAD)]], ['wrong event, right end', [audio(), part(BAD), end(GOOD)]],
    ['an extra part at the end', [audio(), part(GOOD), end(GOOD, 'Mas agora foi confirmado.')]], ['sound without words', [audio(), audio(1), part(GOOD), end(GOOD)]],
    ['wrong order', [audio(), audio(1), part('O valor não', 1), part('foi confirmado.', 0), end('foi confirmado.', 'O valor não')]],
    ['a part missing at the end', [audio(), audio(1), part('O valor não'), part('foi confirmado.', 1), end('O valor não')]],
    ['the same part twice, different', [audio(), part(BAD), part(GOOD), end()]], ['pieces unlike the whole', [audio(), piece(BAD), part(GOOD), end(GOOD)]]
  ]) await assert.rejects(play(list), e => e.code === 'unfaithful', why);
});
// The events of a real reply, as documented, with everything the reader does not use.
const real = (o = {}) => {
  const id = { response_id: 'resp_1' }, spot = { ...id, item_id: 'item_1', output_index: 0, content_index: 0 }; let n = 0;
  return [{ type: 'session.created' }, { type: 'response.created', response: { id: 'resp_1', status: 'in_progress', output: [] } }, { type: 'response.output_item.added', ...id, output_index: 0, item: { id: 'item_1', type: 'message', status: 'in_progress', role: 'assistant', content: [] } },
    { type: 'response.content_part.added', ...spot, part: { type: 'audio', transcript: '' } }, { ...piece(GOOD.slice(0, 9)), ...spot }, { ...audio(), ...spot }, { ...piece(GOOD.slice(9)), ...spot }, { type: 'response.output_audio.done', ...spot }, { ...part(GOOD), ...spot },
    { type: 'response.content_part.done', ...spot, part: { type: 'audio', transcript: GOOD } }, { type: 'response.output_item.done', ...id, output_index: 0, item: output(GOOD)[0] },
    { type: 'response.done', response: { id: 'resp_1', object: 'realtime.response', status: 'completed', ...o.response, output: 'output' in o ? o.output : output(GOOD), usage: { total_tokens: 9 } } }].map(e => ({ event_id: 'e' + n++, ...e })).map(o.change || (e => e));
};
test('the documented format is played; a final list that is missing, incomplete or of another type is not', async () => {
  assert.ok((await play(real())).audio.byteLength > 44);
  const [item] = output(GOOD), said = item.content[0], call = { id: 'item_2', type: 'function_call', status: 'completed', name: 'x', arguments: '{}' };
  for (const [why, list] of Object.entries({
    missing: undefined, 'null': null, empty: [], 'not a list': { 0: item }, 'an empty place': [null], 'no content': [{ ...item, content: undefined }], 'empty content': [{ ...item, content: [] }], 'empty part': [{ ...item, content: [null] }],
    'no transcript': [{ ...item, content: [{ type: 'output_audio' }] }], 'null transcript': [{ ...item, content: [{ type: 'output_audio', transcript: null }] }], 'blank transcript': [{ ...item, content: [{ type: 'output_audio', transcript: ' ' }] }],
    'text, not sound': [{ ...item, content: [{ type: 'output_text', text: GOOD }] }], 'text with a transcript': [{ ...item, content: [{ type: 'output_text', transcript: GOOD }] }], 'no type': [{ ...item, content: [{ transcript: GOOD }] }],
    'text beside the sound': [{ ...item, content: [said, { type: 'output_text', text: 'Mas foi confirmado.' }] }], 'a part without sound': [{ ...item, content: [said, said] }], 'a function call only': [call], 'a function call too': [item, call],
    'unfinished item': [{ ...item, status: 'incomplete' }], 'the words of the user': [{ ...item, role: 'user' }], 'another kind of item': [{ ...item, type: 'reasoning' }], 'another item': [{ ...item, id: 'item_9' }], 'an extra item': [item, { ...item, id: 'item_2' }]
  })) await assert.rejects(play(real({ output: list })), e => e.code === 'unfaithful' && !V.worthRetry(e, 100), why);
});
test('once the events name the reply and the item, a missing or different name is refused', async () => {
  const [item] = output(GOOD), { id, ...nameless } = item, only = type => key => e => { if (e.type !== type) return e; const { [key]: _, ...rest } = e; return rest; };
  const without = [['no item id at the end', { output: [nameless] }], ['null item id at the end', { output: [{ ...item, id: null }] }], ['empty item id at the end', { output: [{ ...item, id: '' }] }], ['another item id', { output: [{ ...item, id: 'item_9' }] }],
    ['no reply id at the end', { response: { id: undefined } }], ['null reply id at the end', { response: { id: null } }], ['empty reply id at the end', { response: { id: '' } }]];
  for (const type of ['response.output_audio.delta', 'response.output_audio_transcript.delta', 'response.output_audio_transcript.done']) for (const key of ['item_id', 'response_id']) without.push([type + ' without ' + key, { change: only(type)(key) }]);
  for (const [why, o] of without) await assert.rejects(play(real(o)), e => e.code === 'unfaithful' && !V.worthRetry(e, 100), why);
  // Two items: the second one loses its name.
  const two = [item, { ...item, id: 'item_2', content: [{ type: 'output_audio', transcript: 'Mais.' }] }];
  const list = last => { const all = real({ output: [two[0], last] }), spot = { response_id: 'resp_1', item_id: 'item_2', output_index: 1, content_index: 0 }; all.splice(-1, 0, { ...audio(), ...spot }, { ...part('Mais.'), ...spot }); return all; };
  const say = l => RA.readAloud({ ...reader, text: GOOD + ' Mais.', WebSocketImpl: socket(l) });
  assert.ok((await say(list(two[1]))).audio); await assert.rejects(say(list({ ...two[1], id: undefined })), e => e.code === 'unfaithful');
});
test('a repeated event counts once, and another reply is never mixed in', async () => {
  const mine = { response_id: 'mine' }, other = { response_id: 'other' }, done = end(GOOD); done.response.id = 'mine';
  const r = await play([{ type: 'response.created', response: { id: 'mine' } }, audio(0, { ...mine, event_id: 'e1' }), audio(0, { ...mine, event_id: 'e1' }), audio(0, other), part(BAD, 0, other),
    { type: 'response.done', response: { id: 'other', status: 'completed', output: output(BAD) } }, part(GOOD, 0, mine), done]);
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
