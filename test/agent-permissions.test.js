'use strict';
// What each agent really receives: his decisions pass through the record, the identity and
// the gate of the app, and the request that would go to Claude is read word for word. The
// tests of the agents hand each one its decision directly, so this is where access is
// proven. Everything is invented and nothing is sent.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createDecisions } = require('../cortex/decisions'), { createGate } = require('../cortex/gate'), { createIdentity } = require('../cortex/identity'), { readVault } = require('../vault-read'), { redactSecrets } = require('../renderer/brain');
const Commander = require('../renderer/commander'), Core = require('../renderer/agent-core'), Company = require('../renderer/company');
const GOAL = 'Prepare the visit to the paper lighthouse: garças, farol, café, robô, feira, moedas';
const MARK = { content: 'KITEMARK', training: 'PEDALMARK', projects: 'ROBOTMARK', routine: 'ALARMMARK', business: 'STALLMARK', health: 'PULSEMARK', money: 'COINSMARK' };
// Different sentences, or the record would ask which one of two similar decisions holds.
const SAYS = { content: 'filmar as garças com câmera de papel KITEMARK', training: 'pedalar até o farol antes do café PEDALMARK', projects: 'montar o robô do lighthouse em madeira ROBOTMARK', routine: 'acordar cedo no dia da visit ALARMMARK', business: 'vender cartões do paper lighthouse na feira STALLMARK', health: 'levar remédio inventado para a visit PULSEMARK', money: 'gastar doze moedas de euro no lighthouse COINSMARK' };
const AREA = { content: 'conteúdo', training: 'treino', projects: 'projetos', routine: 'rotina', business: 'negócios', health: 'saúde', money: 'dinheiro' };
// Written here on purpose, and not read from the code: this is what he approved.
const MAY = { content: ['content'], research: ['content'], performance: ['training'], operations: ['projects', 'routine'], business: ['business'], technology: ['projects'] };
const NOTE = 'DIARYMARK the herons of the paper lighthouse came at dawn';
async function world(t) {
  const dir = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'permissions-'))); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
  const personal = dir(), technical = dir(), state = { missions: [], paused: false, recording: false };
  const d = createDecisions({ technical: async () => technical, redact: redactSecrets, now: () => new Date(2026, 11, 26, 12), writing: () => true, confirm: async () => true });
  for (const area of Object.keys(MARK)) { const r = await d.say({ text: 'Decisão: ' + SAYS[area] + '. Área: ' + AREA[area], vault: personal }); assert.ok(r.ok, area + ' ' + JSON.stringify(r)); }
  fs.mkdirSync(path.join(personal, 'Memory'), { recursive: true }); fs.writeFileSync(path.join(personal, 'Memory', 'profile.md'), NOTE);
  const gate = createGate({ decisions: d, readPersonal: readVault, recording: () => state.recording, identify: createIdentity({ core: () => ({ missions: state.missions, agents: [...Core.DEFAULTS, { id: 'own1', name: 'Mine', builtin: false }] }), paused: () => state.paused }) });
  // As in renderer/app.js: the notes of the gate become the decisions of the mission.
  const sent = async (to, more = {}, req = {}) => {
    const id = 'm-' + (to || 'all'); state.missions = [{ id, to, status: 'running', goal: GOAL, ...more }];
    const r = await gate.context({ reader: 'mission', mission: id, vaultPath: personal, ...req }), decided = r.notes.map(n => n.text).join('\n\n'); let body = '';
    await Commander.run({ mission: { id, goal: GOAL, to: to.startsWith('team:') ? '' : to, lang: 'en', model: Commander.MODELS[0], budget: 1, status: 'running', step: 'plan', approach: '', force: false, objection: '', betterGoal: '', teams: [], tasks: [], report: '', spent: 0, held: 0, inFlight: 0, commandCost: 0, error: '', created: '', started: '', finished: '' },
      agents: Core.DEFAULTS, card: { enabled: false }, decided, wait: async () => {}, now: () => '', save: async () => ({ ok: true }), search: async () => [], request: async b => { body ||= JSON.stringify(b); throw Object.assign(Error('not sent'), { status: 400 }); } });
    assert.ok(body.includes(GOAL), 'a real request'); return { r, body };
  };
  return { state, gate, sent, personal };
}
const seen = body => Object.keys(MARK).filter(a => body.includes(MARK[a])).sort();

test('each of the 25 agents gets the decisions of its areas and of no other, in the request itself', async t => {
  const w = await world(t); assert.equal(Core.DEFAULTS.length, 25);
  for (const a of Core.DEFAULTS) {
    const team = (Company.teamOf(a) || {}).id, { body } = await w.sent(a.id === 'chief' ? '' : a.id);
    assert.deepEqual(seen(body), a.id === 'chief' ? [] : [...MAY[team]].sort(), a.id); assert.ok(!body.includes('DIARYMARK'), a.id + ' gets no diary');
    assert.ok(!body.includes(MARK.health) && !body.includes(MARK.money), a.id);
  }
});
test('a team gets its areas, and an order to everybody or to an agent he made carries none', async t => {
  const w = await world(t);
  for (const team of Company.TEAMS) assert.deepEqual(seen((await w.sent('team:' + team.id)).body), [...MAY[team.id]].sort(), team.id);
  assert.deepEqual(seen((await w.sent('')).body), []);
  w.state.missions = [{ id: 'x', to: 'own1', status: 'running', goal: GOAL }]; assert.deepEqual((await w.gate.context({ reader: 'mission', mission: 'x', vaultPath: w.personal })).notes, []);
});
test('the window cannot widen it: not by a name, an area, another goal or a mission that is not running', async t => {
  const w = await world(t);
  for (const more of [{ areas: Object.keys(MARK) }, { sensitive: true }, { query: Object.values(MARK).join(' ') }, { agent: 'Training' }, { to: 'team:operations' }, { spaces: ['personal', 'technical'] }]) assert.deepEqual(seen((await w.sent('editor', {}, more)).body), ['content'], JSON.stringify(more));
  for (const status of ['queued', 'done', 'failed', 'stopped']) { const { r, body } = await w.sent('editor', { status }); assert.equal(r.error, 'refused', status); assert.deepEqual(seen(body), []); }
  for (const req of [{ mission: 'other' }, { mission: ['m-editor'] }, { reader: 'admin' }, { reader: ['mission'] }]) assert.deepEqual(seen((await w.sent('editor', {}, req)).body), [], JSON.stringify(req));
  w.state.paused = true; assert.equal((await w.sent('editor')).r.error, 'refused'); w.state.paused = false;
  w.state.recording = true; assert.deepEqual(seen((await w.sent('editor')).body), []);
});
test('this test would notice a leak: a gate that ignores who asks fails it', async t => {
  const w = await world(t), d = await w.gate.context({ reader: 'chat', query: GOAL, vaultPath: w.personal });
  const text = d.notes.map(n => n.text).join(' '); assert.ok(text.includes(MARK.health) || text.includes(MARK.money), 'JARVIS itself does see them, so their absence above is the gate at work');
});
