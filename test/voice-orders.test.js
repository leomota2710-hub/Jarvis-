'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../renderer/company'), Core = require('../renderer/agent-core'), V = require('../renderer/voice-tools');
const agents = Core.DEFAULTS, order = (to, goal) => ({ type: 'order', to, goal });
const heard = (said, to, goal) => P.heard(said, order(to, goal), agents);

test('the order the model wrote is compared with what he said', () => {
  for (const [said, to, goal] of [
    ['vê com o Scout quais criadores de finanças estão crescendo', 'scout', 'ver quais criadores de finanças estão crescendo'],
    ['eu tava pensando, o Scott podia dar uma olhada em tênis de corrida', 'scout', 'dar uma olhada em tênis de corrida'],
    ['seria bom o Roteirista escrever três ideias sobre disciplina', 'roteirista', 'escrever 3 ideias sobre disciplina'],
    ['Jarvis, prepara um plano de conteúdo pro canal', '', 'preparar um plano de conteúdo pro canal'],
    ['I would like the Editor to look at the intro without music', 'editor', 'look at the intro without music']
  ]) assert.equal(heard(said, to, goal), true, said);
  for (const [said, to, goal, why] of [
    ['vê com o Scout quais criadores estão crescendo', 'editor', 'ver quais criadores estão crescendo', 'recipient'],
    ['vê com o Scout quais criadores estão crescendo', '', 'ver quais criadores estão crescendo', 'whole company'],
    ['Jarvis, vê com o Scout quais criadores estão crescendo', '', 'ver quais criadores estão crescendo', 'whole company, by name'],
    ['vê com o Scout quais criadores estão crescendo', 'scout', 'comprar passagens baratas para Chamonix', 'task'],
    ['vê com o Scout tênis de corrida até 500 reais', 'scout', 'ver tênis de corrida', 'lost limit'],
    ['vê com o Scout tênis de corrida até 500 reais', 'scout', 'ver tênis de corrida até 900 reais', 'number'],
    ['vê com o Scout tênis de corrida sem marca cara', 'scout', 'ver tênis de corrida marca cara', 'lost negation'],
    ['não quero que o Scout pesquise criadores', 'scout', 'pesquisar criadores', 'refusal'],
    ['faz isso com o Scout', 'scout', 'pesquisar criadores de finanças', 'nothing to compare'],
    ['', 'scout', 'pesquisar criadores', 'no transcript']
  ]) assert.equal(heard(said, to, goal), false, why);
});

function desk() {
  const d = { t: 0, started: [], asked: [], card: false };
  d.o = V.createOrders({ now: () => d.t, waitMs: 20, heard: (s, x) => P.heard(s, x, agents), named: (s, to) => P.named(s, to, agents),
    confirms: s => /^(?:sim|não)$/.test(s), asking: () => d.card,
    start: async x => { d.started.push(x.to + '|' + x.goal); return { ok: true, n: d.started.length }; },
    ask: async x => { d.asked.push(x.to + '|' + x.goal); d.card = true; return { ok: false, waiting_for_confirmation: true }; } });
  d.say = (id, said) => { d.o.speech(id); d.o.replying(); return said === undefined ? null : d.o.transcript(id, said); };
  return d;
}
test('one spoken order runs once, whichever side comes first', async () => {
  const d = desk(), turn = d.say('a', 'Scout: pesquisar tênis');
  const mine = d.o.spoken(turn, order('scout', 'pesquisar tênis'));
  assert.deepEqual(await d.o.tool(order('scout', 'outra coisa')), await mine);
  assert.deepEqual(d.started, ['scout|pesquisar tênis'], 'his own words, not the model\'s');
  d.o.speech('b'); d.o.replying();
  const early = d.o.tool(order('editor', 'cortar a abertura'));
  d.o.spoken(d.o.transcript('b', 'Editor: cortar a abertura'), order('editor', 'cortar a abertura')); await early;
  assert.equal(d.started.length, 2); assert.equal(d.asked.length, 0);
});
test('two different orders close together both run', async () => {
  const d = desk();
  await d.o.spoken(d.say('a', 'Scout: pesquisar tênis'), order('scout', 'pesquisar tênis')); d.t = 5000;
  d.say('b', 'o Scout podia ver mochilas de montanha também'); await d.o.tool(order('scout', 'ver mochilas de montanha'));
  d.t = 8000; d.say('c', 'o Scout podia ver relógios e o Editor cortar a abertura');
  await Promise.all([d.o.tool(order('scout', 'ver relógios')), d.o.tool(order('editor', 'cortar a abertura'))]);
  await d.o.tool(order('scout', 'ver relógios'));
  assert.equal(d.started.length, 4); assert.equal(d.asked.length, 0);
});
test('a different order waits for a yes, once', async () => {
  const d = desk(); d.say('a', 'o Scout podia ver mochilas de montanha');
  const wrong = order('scout', 'comprar passagens para Paris');
  assert.equal((await d.o.tool(wrong)).waiting_for_confirmation, true); await d.o.tool(wrong);
  d.t = 5000; d.say('b', 'sim'); assert.equal((await d.o.tool(wrong)).ok, true);
  assert.equal(d.started.length, 0); assert.equal(d.asked.length, 1);
  d.t = 60000; d.say('c'); await d.o.tool(order('editor', 'cortar a abertura'));
  assert.equal(d.asked.length, 2, 'no transcript in time');
});
test('an extra order he never gave is refused beside his own', async () => {
  const d = desk(); await d.o.spoken(d.say('a', 'Scout: pesquisar tênis'), order('scout', 'pesquisar tênis'));
  assert.equal((await d.o.tool(order('editor', 'pesquisar tênis'))).ok, false);
  assert.equal(d.started.length, 1); assert.equal(d.asked.length, 0);
});
test('a pause in the middle, or a word after it, does not repeat or lose the order', async () => {
  const d = desk(); d.say('a', 'pede pro Scout'); d.t = 2000; d.say('b', 'ver mochilas de montanha');
  await d.o.tool(order('scout', 'ver mochilas de montanha')); assert.equal(d.started.length, 1);
  d.t = 60000; await d.o.spoken(d.say('c', 'Scout: pesquisar tênis'), order('scout', 'pesquisar tênis'));
  d.t = 62000; d.say('d', 'hum'); await d.o.tool(order('scout', 'pesquisar tênis'));
  assert.equal(d.started.length, 2); assert.equal(d.asked.length, 0);
});
test('a tool call belongs to the reply that made it, not to newer speech', async () => {
  const d = desk(); d.say('a', 'o Scout podia ver mochilas de montanha'); d.o.speech('b');
  await d.o.tool(order('scout', 'ver mochilas de montanha')); assert.equal(d.started.length, 1);
});
