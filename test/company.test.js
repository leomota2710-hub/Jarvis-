'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const P = require('../renderer/company'), Core = require('../renderer/agent-core'), M = require('../mnemonic-store'), HQ = require('../renderer/hq'), V = require('../renderer/voice-tools');
const agents = [...Core.DEFAULTS, { id: 'c1', name: 'Tradutor de Vídeo', builtin: false }, { id: 'c2', name: 'Social Media', builtin: false }];
const to = text => { const o = P.parseOrder(text, agents); return o && (o.type === 'order' ? o.to + '|' + o.goal : o.type); };

test('every specialist has one team, and every agent and director answers in the chat', () => {
  for (const a of Core.DEFAULTS) if (a.id !== 'chief') assert.equal(P.TEAMS.filter(t => t.members.includes(a.id)).length, 1, a.id);
  for (const t of P.TEAMS) for (const id of t.members) assert.ok(Core.DEFAULTS.some(a => a.id === id), id);
  for (const a of agents) for (const form of [a.name + ': faça o resumo', '@' + a.name + ' faça o resumo', 'peça ao ' + a.name + ' para fazer o resumo', 'ask ' + a.name + ' to do the summary', a.name + ', faça o resumo', 'quero que o ' + a.name + ' faça o resumo'])
    assert.equal(P.parseOrder(form, agents)?.to, a.id === 'chief' ? '' : a.id, form);
  for (const t of P.TEAMS) for (const form of [t.lead.pt + ': faça o resumo', t.lead.en + ': do the summary', 'peça à equipe de ' + t.pt + ' para fazer o resumo', 'ask the ' + t.en + ' team to do it all'])
    assert.equal(P.parseOrder(form, agents)?.to, 'team:' + t.id, form);
});
test('orders in his own words, and ordinary chat left alone', () => {
  assert.equal(to('Jarvis, manda o Editor cortar o vídeo'), 'editor|cortar o vídeo');
  assert.equal(to('peça ao agente de treino para ver a semana'), 'training|ver a semana');
  assert.equal(to('Comandante: pesquisar três ideias'), '|pesquisar três ideias');
  assert.equal(to('Scout: linha um\nlinha dois'), 'scout|linha um\nlinha dois');
  assert.match(to('Reel: o desejo e a capacidade'), /^\|Prepare a complete Reel.*o desejo e a capacidade$/);
  assert.equal(to('pare a missão'), 'stop'); assert.equal(to('stop the mission'), 'stop'); assert.equal(to('status da missão'), 'status');
  for (const t of ['entregas', 'mostra as entregas', 'Jarvis, abre os resultados dos agentes', 'show the results']) assert.equal(to(t), 'deliveries', t);
  for (const chat of ['agents are cool: really', 'manda o email para o João', 'Training, I did legs', 'get training data', 'tell me about security', 'What is finance: a definition', 'bom dia', 'agents', 'pede ao Muse para enviar', 'stop', 'open the editor', 'usa a sugestão', 'add to inbox: buy milk', 'Scout:', ''])
    assert.equal(to(chat), null, chat);
});
test('the work comes in the language of the order', () => {
  for (const g of ['escreva um gancho sobre disciplina', 'três ideias de vídeo', 'criar uma capa para o canal', 'versão mais curta', 'analisa esse vídeo', 'analisa https://youtu.be/x', 'analize esse video https://www.youtube.com/shorts/x']) assert.equal(P.orderLang(g, 'en'), 'pt', g);
  for (const g of ['find who talks about philosophy', 'write a hook about the mountain', 'do a plan as a table', 'watch https://www.youtube.com/a and https://www.youtube.com/o']) assert.equal(P.orderLang(g, 'en'), 'en', g);
  const linked = P.parseOrder('argos analize esse video https://www.youtube.com/shorts/dQw4w9WgXcQ', Core.DEFAULTS);
  assert.deepEqual([linked.to, linked.sure, linked.goal], ['argos', true, 'analize esse video https://www.youtube.com/shorts/dQw4w9WgXcQ']);
  assert.equal(P.parseOrder('argos não analisa https://youtu.be/dQw4w9WgXcQ', Core.DEFAULTS), null); assert.equal(P.parseOrder('argos was a dog', Core.DEFAULTS), null);
  assert.equal(P.orderLang('anything', 'pt'), 'pt');
});
test('card text, leaks and ceiling', () => {
  const card = { enabled: true, items: [{ kind: 'about', scope: 'all', text: 'Works in Springfield as a baker' }, { kind: 'about', scope: 'health', text: 'Slept badly' }], projects: ['Finish the long mountain race'], manual: 'Hook in three seconds always first' };
  assert.match(P.manualText(card), /Brazilian Portuguese, never European/); assert.doesNotMatch(P.cardText(card, ''), /Slept/); assert.match(P.cardText(card, 'performance'), /Slept/); assert.equal(P.cardText({ ...card, enabled: false }, ''), '');
  assert.equal(P.leaks('bakers of Springfield', card, 'find bakers'), true); assert.equal(P.leaks('bakers of Springfield', card, 'find bakers in Springfield'), false);
  assert.equal(P.leaks('finish the long mountain race', card, 'x'), true); assert.equal(P.leaks('mountain race training', card, 'x'), false);
  assert.deepEqual([P.meter(0, 5).state, P.meter(0, 0).left, P.meter(100, 10).state, P.meter(100, 81).state, P.meter(100, 100).state], ['full', 0, 'ok', 'near', 'full']); assert.equal(P.meter(100, 130).left, 0);
});
test('storage: private import once, never replacing what he wrote', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'company-test-')), file = path.join(dir, 'company.json'), db = M.createStore(dir), c = (...a) => db.dispatch(...a);
  try {
    assert.equal(c('company-context').card.enabled, false, 'off until he turns it on');
    assert.equal(c('company-settings', { manual: 'mine' }).ok, true);
    fs.writeFileSync(file, JSON.stringify({ enabled: true, ceiling: 100, manual: 'other', items: [{ kind: 'priority', text: 'Three videos a week' }, { kind: 'nope', text: 'x' }, { kind: 'rule', text: 'password: hunter2' }] }));
    assert.equal(db.company.importFile(file).added, 1); assert.equal(db.company.importFile(file).skipped, 'done');
    const other = fs.mkdtempSync(path.join(os.tmpdir(), 'company-test-')), fresh = M.createStore(other); fs.writeFileSync(file, JSON.stringify({ manual: ['line one', 'line two'] }));
    try { fresh.company.importFile(file); assert.equal(fresh.dispatch('company-get').settings.manual, 'line one\nline two'); } finally { fresh.close(); fs.rmSync(other, { recursive: true, force: true }); }
    const got = c('company-get'); assert.equal(got.settings.manual, 'mine'); assert.equal(got.settings.ceiling, 100); assert.equal(got.settings.dailyCeiling, 0); assert.equal(got.blocked, true); assert.equal(got.left, 0); assert.equal(got.items.length, 1);
    assert.equal(c('company-item-save', { kind: 'rule', text: 'three videos a week' }).error, 'duplicate'); assert.equal(c('company-settings', { ceiling: -1 }).error, 'invalid');
    assert.equal(c('company-item-save', { ...got.items[0], share: false }).ok, true); assert.equal(c('company-context').card.items.length, 0);
    assert.equal(c('company-item-remove', { id: got.items[0].id }).ok, true); assert.ok(db.exportData().tables.company_items);
  } finally { db.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
test('the building shows who really works, and voice orders are checked', () => {
  const person = id => ({ agent: Core.DEFAULTS.find(a => a.id === id) }), m = { status: 'running', step: 'agent', lead: 'content', tasks: [{ ...person('scout'), status: 'accepted', finished: 'x' }, { ...person('editor'), team: 'content', status: 'running' }] };
  assert.deepEqual([HQ.live([m]).at, HQ.live([m]).person], ['content', 'editor']);
  m.step = 'review'; m.tasks[1].status = 'review'; assert.equal(HQ.live([m]).person, 'team:content'); m.step = 'team'; assert.equal(HQ.live([m]).person, 'team:content'); m.step = 'plan'; assert.equal(HQ.live([m]).person, '');
  assert.equal(HQ.live([{ status: 'done', tasks: [] }]).mission, null); assert.notEqual(HQ.errorText('ceiling', 'pt'), HQ.errorText('x', 'pt'));
  assert.deepEqual(V.checkArgs('order_agents', { to: 'Scout:', task: 'find it' }).args, { to: 'Scout', task: 'find it' }); assert.equal(V.checkArgs('order_agents', { to: '', task: 'x' }).ok, false);
});
test('a mission whose worker broke is closed, so the queue goes on', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'company-test-')), db = M.createStore(dir), c = (...a) => db.dispatch(...a);
  try {
    c('company-settings', { ceiling: 100 , dailyCeiling: 100});
    const order = { goal: 'write a short script', lang: 'en', to: 'writer', model: 'claude-sonnet-5-6', budget: 0.5, confirmed: true, queue: true };
    const { mission } = c('core-mission-create', order), next = c('core-mission-create', order).mission;
    assert.equal(next.status, 'queued'); assert.equal(c('core-mission-close', { id: mission.id, runToken: 'x' }).ok, false);
    const closed = c('core-mission-close', { id: mission.id, runToken: mission.runToken }).mission;
    assert.deepEqual([closed.status, closed.error, closed.runToken], ['failed', 'internal', undefined]); assert.ok(closed.finished);
    assert.equal(c('core-mission-start', { id: next.id, confirmed:true }).ok, true);
  } finally { db.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
const BUSINESS = { offer: 'OFFER text', client: 'Builders in Springfield', price: 'PRICE 297,00', voice: 'VOICE text', tools: 'TOOLS text', projects: 'PROJECTS text' };
test('each business field reaches only its teams, and the price only a direct order', () => {
  const card = { enabled: true, items: [], business: BUSINESS }, reads = (who, audience = '') => Object.keys(BUSINESS).filter(id => P.cardText(P.forMission(card, audience), who).includes(BUSINESS[id])).join(' ');
  assert.equal(reads('jarvis'), 'offer client voice tools projects'); assert.equal(reads('content'), 'offer client voice tools projects'); assert.equal(reads('research'), 'offer client projects');
  assert.equal(reads('performance'), ''); assert.equal(reads('performance', 'performance'), ''); assert.equal(reads('operations'), 'tools projects'); assert.equal(reads('technology'), 'tools projects'); assert.equal(reads(''), 'offer client voice');
  assert.equal(reads('business'), 'offer client voice tools projects'); assert.equal(reads('business', 'business'), 'offer client price voice tools projects'); assert.equal(reads('jarvis', 'business'), 'offer client voice tools projects');
  assert.equal(P.cardText({ ...card, enabled: false }, 'business'), '');
  assert.equal(P.leaks('what builders in springfield want', card, 'x'), true); assert.equal(P.leaks('is 297,00 expensive', card, 'x'), true); assert.equal(P.leaks('video editing tools', card, 'x'), false);
});
test('business fields: local, one at a time, no keys, filled once from the private file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'company-test-')), file = path.join(dir, 'company.json'), db = M.createStore(dir), c = (...a) => db.dispatch(...a);
  try {
    assert.deepEqual(c('company-get').settings.business, P.emptyBusiness());
    assert.equal(c('company-settings', { business: { offer: 'Mine\nin two lines' } }).ok, true); assert.equal(c('company-settings', { business: { voice: 'Calm' } }).settings.business.offer, 'Mine\nin two lines');
    for (const business of [{ other: 'x' }, { price: 5 }, { tools: 'key sk-ant-abcdefgh12345678' }, { offer: 'x'.repeat(P.LIMITS.field + 1) }, 'x', null]) assert.equal(c('company-settings', { business }).error, 'invalid');
    fs.writeFileSync(file, JSON.stringify({ enabled: true, business: BUSINESS })); assert.equal(db.company.importFile(file).ok, true);
    assert.deepEqual(c('company-context').card.business, { ...BUSINESS, offer: 'Mine\nin two lines', voice: 'Calm' });
    assert.equal(c('company-settings', { business: { offer: '' } }).settings.business.offer, '');
  } finally { db.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
test('the public template of the card is empty', () => {
  const t = require('../company-template.json');
  assert.deepEqual(t.business, P.emptyBusiness()); assert.deepEqual([t.enabled, t.ceiling, t.items, t.manual], [false, 0, [], '']);
});
