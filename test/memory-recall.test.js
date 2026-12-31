'use strict';
// Brazilian Portuguese recall questions, with invented phrases only.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const I = require('../renderer/intelligence.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const hit = text => I.detectLocalIntent(text);
const remember = (text, arg) => {
  const got = hit(text);
  assert.equal(got && got.type, 'remember', text);
  if (arg) assert.equal(got.arg, arg, text);
  return got;
};

test('Portuguese recall questions are recognised, with and without accents', () => {
  for (const [text, arg] of [
    ['O que você lembra sobre o remo turquesa?', 'o remo turquesa'],
    ['O que voce lembra sobre o remo turquesa?', 'o remo turquesa'],
    ['Você se lembra de o remo turquesa?', 'o remo turquesa'],
    ['voce se lembra de o remo turquesa?', 'o remo turquesa'],
    ['Você se lembra do remo turquesa?', 'remo turquesa'],
    ['o que lembras sobre o remo turquesa', 'o remo turquesa'],
    ['lembras-te de o remo turquesa?', 'o remo turquesa'],
    ['Jarvis, o que você lembra sobre o remo turquesa?', 'o remo turquesa'],
    ['Jarvis, você se lembra do remo turquesa?', 'remo turquesa']
  ]) {
    const got = remember(text, arg);
    assert.equal(got.lang, 'pt', text);
  }
});

test('clear personal-memory questions keep the original subject, including proper names', () => {
  for (const [text, arg] of [
    ['O que você lembra de César?', 'César'],
    ['O que voce lembra de Cesar?', 'Cesar'],
    ['O que você lembra sobre Lina Inventada?', 'Lina Inventada'],
    ['O que você lembra de Lina Inventada?', 'Lina Inventada'],
    ['Você se lembra do caderno inventado?', 'caderno inventado'],
    ['Você se lembra da pasta inventada?', 'pasta inventada'],
    ['Você se lembra de o farol inventado?', 'o farol inventado']
  ]) {
    const got = remember(text, arg);
    assert.equal(got.lang, 'pt', text);
  }
  const nfd = 'O que voce lembra de Ce\u0301sar?';
  const arg = remember(nfd).arg;
  assert.equal(arg.normalize('NFC'), 'César');
  assert.ok(arg.includes('\u0301') || arg.includes('é'), arg);
});

test('existing English and older Portuguese commands still recall', () => {
  assert.equal(remember('what do you remember about Example project?', 'Example project').lang, 'en');
  assert.equal(remember('what do you know about rowing?').lang, 'en');
  assert.equal(remember('What do you remember about me?', 'me').lang, 'en');
  assert.equal(remember('What do you remember about me and my work?', 'me and my work').lang, 'en');
  assert.equal(remember('What do you know about the invented cedar ledger?', 'the invented cedar ledger').lang, 'en');
  remember('o que lembras sobre o Example Mountain?', 'o Example Mountain');
});

test('ambiguous "sabe sobre" questions go to conversation, unless he names his notes', () => {
  assert.equal(hit('O que você sabe sobre o cata-vento de papel inventado?'), null);
  assert.equal(hit('O que voce sabe sobre o cata-vento de papel inventado?'), null);
  assert.equal(hit('O que você sabe sobre X e como funciona?'), null);
  assert.equal(hit('o que sabes sobre o Example Mountain?'), null);
  assert.equal(hit('O que voce sabe sobre o Example Mountain?'), null);
  const named = remember('O que você sabe sobre o remo turquesa nas minhas notas?', 'o remo turquesa');
  assert.equal(named.lang, 'pt');
  remember('O que você lembra sobre o remo turquesa nas minhas notas?', 'o remo turquesa');
  assert.equal(hit('O que você sabe sobre alocação na memória RAM?'), null);
});

test('general knowledge and generic "notas" stay in conversation', () => {
  for (const text of [
    'O que você sabe sobre o cata-vento de papel inventado?',
    'O que você sabe sobre alocação na memória RAM?',
    'O que você sabe sobre música nas notas musicais?',
    'O que voce sabe sobre musica nas notas musicais?',
    'O que você sabe sobre o índice nas notas de rodapé?'
  ]) assert.equal(hit(text), null, text);
});

test('a reminder or future action phrased as "se lembra" does not search notes', () => {
  for (const text of [
    'Você se lembra de me avisar amanhã?',
    'voce se lembra de me avisar amanha?',
    'Você se lembra de me lembrar às 9?',
    'Você se lembra de enviar o arquivo amanhã?',
    'voce se lembra de enviar o arquivo amanha?',
    'Você se lembra de molhar a samambaia inventada amanhã?',
    'voce se lembra de molhar a samambaia inventada amanha?',
    'Você se lembra de não enviar o arquivo amanhã?',
    'voce se lembra de nao enviar o arquivo amanha?',
    'Você se lembra de comprar pão?',
    'Você se lembra de ligar para a clínica inventada?'
  ]) assert.equal(hit(text), null, text);
  remember('Você se lembra do celular inventado?', 'celular inventado');
  remember('Você se lembra do radar inventado?', 'radar inventado');
});

test('the Jarvis prefix applies only to memory recall, not to other local commands', () => {
  remember('Jarvis, what do you remember about Example project?', 'Example project');
  remember('Jarvis, o que você lembra sobre o remo turquesa?', 'o remo turquesa');
  assert.equal(hit('Jarvis, sync memory'), null);
  assert.equal(hit('Jarvis, open projects'), null);
  assert.equal(hit('Jarvis, today\'s briefing'), null);
  assert.equal(hit('sync memory').type, 'sync');
  assert.equal(hit('open projects').arg, 'projects');
});

test('recall keeps accents, including decomposed Unicode', () => {
  assert.equal(remember('O que você lembra sobre a fotossíntese inventada?', 'a fotossíntese inventada').arg, 'a fotossíntese inventada');
  const nfd = 'O que voce lembra sobre a fotoss' + 'i\u0301' + 'ntese inventada?';
  const arg = remember(nfd).arg;
  assert.equal(arg.normalize('NFC'), 'a fotossíntese inventada');
  assert.ok(arg.includes('\u0301') || arg.includes('í'), arg);
  const tail = remember('O que voce lembra sobre o cafe\u0301?').arg;
  assert.equal(tail.normalize('NFC'), 'o café');
  assert.ok(tail.includes('\u0301') || tail.includes('é'), tail);
});

test('ordinary questions are not taken for a memory lookup', () => {
  for (const text of [
    'tell me a story about a dragon',
    'o que voce sabe fazer?',
    'O que você sabe sobre o cata-vento de papel inventado?',
    'O que você sabe sobre X e como funciona?',
    'Você se lembra de me avisar amanhã?',
    'Você se lembra de enviar o arquivo amanhã?',
    'Você se lembra de molhar a samambaia inventada amanhã?',
    'Você se lembra de não enviar o arquivo amanhã?',
    'O que você sabe sobre alocação na memória RAM?',
    'O que você sabe sobre música nas notas musicais?',
    'você fala português?',
    'voce fala portugues?',
    'traduza isto para português',
    'translate this to Portuguese',
    'lembra que eu prefiro remar de manhã',
    'remember that I like short answers',
    'o que você lembra sobre porque o céu é azul?',
    'Você se lembra de comprar pão?',
    'do you speak Portuguese?',
    ''
  ]) assert.equal(hit(text), null, text);
});

test('the live voice transcript still does not search notes by itself', () => {
  const app = read('renderer/app.js');
  const live = app.slice(app.indexOf("ev.type === 'conversation.item.input_audio_transcription.completed'"), app.indexOf('} else if (text) {'));
  assert.ok(live.length > 200, 'live transcript handler missing');
  assert.doesNotMatch(live, /detectLocalIntent/);
  assert.doesNotMatch(live, /notesCall\('search'/);
  assert.match(app, /notesCall\('search',\{query:li\.arg,recall:true,voice:!!opts\?\.voice\}\)/);
});
