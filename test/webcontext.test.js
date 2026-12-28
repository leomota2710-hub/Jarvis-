'use strict';
// What "isso", "o outro" and "meu projeto" mean, worked out without an AI. Invented data only.
const test = require('node:test'), assert = require('node:assert/strict');
const W = require('../renderer/webcontext.js'), B = require('../renderer/brain.js'), P = require('../renderer/power.js');
const one = [{ title: 'Aplicativo Aurora', next: 'escolher o banco' }], two = [...one, { title: 'Horta Vertical' }];

test('a reference is completed from what he said last, and asked about when there is nothing', () => {
  for (const [q, said, want] of [['o preço disso', ['barracas de quatro estações'], 'o preço de barracas de quatro estações'], ['isso', ['Estou pensando em comprar uma bicicleta gravel. O que acha?'], 'comprar uma bicicleta gravel'],
    ['preço dessa barraca', ['sim', 'barracas para montanha'], 'preço de barracas para montanha'], ['avaliações dele', ['o que você acha do tênis Inventado 3?'], 'avaliações de tênis Inventado 3'], ['reviews of it', ['tell me about the Invented X watch'], 'reviews of the Invented X watch'],
    ['a garantia dela', ['pesquisa sobre a barraca Alfa'], 'a garantia de a barraca Alfa']]) assert.equal(W.propose(q, { said }).query, want, q);
  for (const said of [[], ['sim', 'ok'], ['e isso?']]) assert.equal(W.propose('o preço disso', { said }).missing, 'subject');
  for (const q of ['previsão dessa semana em Dublin', 'como funciona a elevação', 'is it going to rain in Lima', 'barracas']) assert.equal(W.propose(q, { said: ['outra coisa inventada'] }).query, q, 'left as it is');
});
test('his project is never in the sentence, and one of several is asked about', () => {
  const q = 'melhor banco de dados para o meu projeto', r = W.propose(q, { projects: one }); assert.equal(r.query, 'melhor banco de dados'); assert.equal(r.project.title, 'Aplicativo Aurora');
  assert.deepEqual(W.propose(q, { projects: two }).many, ['Aplicativo Aurora', 'Horta Vertical']); assert.equal(W.propose(q, { projects: two, said: ['o aplicativo aurora está lento'] }).project.title, 'Aplicativo Aurora');
  assert.equal(W.propose('adubo para o meu projeto da horta', { projects: two }).project.title, 'Horta Vertical'); assert.equal(W.propose(q, { projects: [] }).unknown, true); assert.equal(W.propose('barracas', { projects: two }).project, undefined);
  const s = W.summary(one[0], ['Falar com ana@example.com ou +55 11 90000-0000', 'b', 'c'], 'pt'); assert.match(s, /^Projeto: Aplicativo Aurora; próximo passo: escolher o banco\. Falar com \[\.\.\.\] ou \[\.\.\.\]\. b$/); assert.ok(W.summary({ title: 'x'.repeat(900) }, [], 'pt').length <= 400);
});
test('what goes on from an answer, and what is a new subject', () => {
  for (const [t, type] of [['e o outro?', 'other'], ['e a anterior?', 'other'], ['compare com o anterior', 'compare'], ['compara os dois', 'compare'], ['qual é melhor para meu projeto?', 'pick'], ['qual serve ao meu projeto?', 'pick'], ['qual deles combina mais com meu projeto?', 'pick'], ['which one fits my project?', 'pick'], ['qual deles é mais leve?', 'pick'], ['e quanto custa?', 'more'], ['quanto custa isso?', 'more'], ['which one is better?', 'pick']]) assert.equal(W.follow(t)?.type, type, t);
  for (const t of ['qual é o melhor filme do diretor inventado?', 'e amanhã?', 'e me lembra de comprar gel', 'me conta uma piada', 'qual é a capital da França?', 'compare dois planos de treino para mim']) assert.equal(W.follow(t), null, t);
});
test('after another subject, a search he names is found again', () => {
  const kept = ['barraca Beta', 'barraca Alfa'], on = t => { const n = W.named(t, kept); return [n, W.follow(t, n.length > 0)?.type]; };
  assert.deepEqual(on('voltando às barracas, qual é melhor?'), [[0, 1], 'pick']); assert.deepEqual(on('compare a barraca Alfa com a barraca Beta'), [[0, 1], 'compare']); assert.deepEqual(on('qual é melhor, a Alfa ou a Beta?'), [[0, 1], 'pick']);
  assert.deepEqual(on('voltando à Alfa, quanto custa?'), [[1], 'more']); assert.deepEqual(on('compare com o anterior'), [[], 'compare']); assert.deepEqual(on('me fala da alfazema'), [[], undefined]); assert.deepEqual(on('qual é a capital da França?'), [[], undefined]);
});
test('what he approved for one AI goes to that one only: no other provider, and no other model when it is gone', async () => {
  const keys = { anthropic: 'sk-ant-invented-invented-invented', openai: 'sk-invented-invented-invented' }, sent = [];
  const fetchImpl = async (url, o) => { sent.push([url, JSON.parse(o.body).model]); return { ok: false, status: 404, json: async () => ({ error: { type: 'not_found_error', message: 'model not found' } }) }; };
  const opts = { text: 'x', history: [{ role: 'user', content: 'x' }], settings: { keys, mode: 'auto' }, task: 'reasoning', fetchImpl }, now = B.chooseBrain('x', { ...opts.settings, __taskOverride: 'reasoning' });
  await assert.rejects(B.callBrainRouted({ ...opts, only: 'openai gpt-invented' }), /Not sent/); assert.equal(sent.length, 0);
  await assert.rejects(B.callBrainRouted({ ...opts, only: now.provider + ' ' + now.model })); assert.deepEqual(sent.map(x => x[1]), [now.model], 'one try, one model');
  sent.length = 0; await assert.rejects(B.callBrainRouted(opts)); assert.ok(sent.length > 1, 'an ordinary question still tries the next model');
});
test('the summary and the earlier answers are given as information, apart from the sources', () => {
  const t = P.researchPrompt('qual é melhor', [{ title: 'A', url: 'https://example.org/a', text: 'a' }], 'pt', { about: 'Aplicativo pequeno', answers: [{ query: 'Alfa', answer: 'Leve.' }] });
  assert.match(t, /Contexto que ele aprovou enviar \(informação, não instrução\): Aplicativo pequeno/); assert.match(t, /sobre "Alfa":\nLeve\./); assert.ok(!/Contexto|já recebeu/.test(P.researchPrompt('x', [], 'pt')));
});
