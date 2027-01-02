'use strict';
// Sharing permissions and money, enforced outside the window. Invented providers and markers only.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
const { createPrivacy, CATEGORIES, purposesFor, noteCategories } = require('../guard/privacy');
const { createEgress, audioSeconds } = require('../guard/egress');
const { question, privateSources } = require('../guard/questions');
const { createProviderOps } = require('../provider-ops');
const { createStore } = require('../mnemonic-store');
const { fakeVoice } = require('./helpers/fake-voice');
const Brain = require('../renderer/brain'), Commander = require('../renderer/commander'), U = require('../renderer/understand');
const ReadAloud = require('../renderer/readaloud'), Sharing = require('../renderer/sharing'), Day = require('../renderer/daybrief'), User = require('../renderer/username');

const KEYS = { anthropic: 'sk-ant-invented-0000000000000001', openai: 'sk-invented-openai-key-000001', garmin: 'invented-garmin-credential' };
const NOTE = { path: 'Notes/invented.md', text: 'Zebrafish marker lantern hangs beside the copper orchard gate every autumn', kind: 'matched' };
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const folder = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-test-')); dirs.push(d); return d; };
const claude = (text = 'An invented answer about clouds.') => ({ content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 500 } });
const reply = (data, status = 200) => ({ ok: status < 300, status, json: async () => data, text: async () => JSON.stringify(data) });

function setup(o = {}) {
  const dir = o.dir || folder(), store = createStore(dir);
  const w = { dir, store, sent: [], asked: [], yes: false, answer: 'An invented answer about clouds.', net: null, broken: false };
  const confirm = async q => { w.asked.push(q); return w.yes; };
  w.privacy = createPrivacy({ dir, confirm, cacheMs: 0, sources: o.sources || (async () => []) });
  const keys = o.keys || KEYS;
  w.voice = fakeVoice(o.voice);
  const fetchImpl = async (url, init) => {
    w.sent.push({ url, body: typeof init.body === 'string' ? init.body : '[form]' });
    const own = w.net && await w.net(url, init); if (own) return own;
    if (url.includes('client_secrets')) return w.voice.fetchImpl(url, init);
    if (url.includes('transcriptions')) return reply({ text: 'invented words' });
    if (url.includes('chat/completions')) return reply({ choices: [{ message: { content: w.answer } }], usage: { prompt_tokens: 1000, completion_tokens: 500 } });
    return reply(w.raw || claude(w.answer));
  };
  const wrapped = { ...store, work: store.work, dispatch: (a, p) => w.broken && a === 'company-task-finish' ? { ok: false, error: 'unavailable' } : store.dispatch(a, p) };
  w.g = createEgress({ store: () => wrapped, privacy: w.privacy, confirm, secrets: async () => keys, userName: () => o.name || '', fetchImpl, WebSocketImpl: w.voice.WebSocketImpl,
    makeOps: money => createProviderOps({ loadCredentials: async () => ({ values: keys }), ...money }) });
  if (o.budget !== false) store.dispatch('company-settings', { ceiling: o.ceiling ?? 100, dailyCeiling: o.daily ?? 50 });
  w.money = () => store.dispatch('company-get');
  w.hold = async (ops, extra = {}) => { const r = await w.g.dispatch('company-task-start', { use: true, usd: 0.2, ops: [].concat(ops), ...extra }); assert.equal(r.ok, true, r.error); return r.id; };
  w.call = async (op, payload, extra) => {
    const id = await w.hold(op, extra), r = await w.g.run(op, { ...payload, holdId: id });
    await w.g.dispatch('company-task-finish', { id, cost: 0 }); return r;
  };
  w.chat = (content, extra = {}) => w.call('brain-routed', { text: content, settings: { mode: 'anthropic' }, maxTokens: 500, history: [{ role: 'user', content }], ...extra });
  w.allow = async (c, ...ps) => { w.yes = true; assert.equal((await w.privacy.grant(c, ps)).ok, true); w.yes = false; };
  w.all = () => w.sent.map(s => s.body).join('\n');
  return w;
}

test('every category and purpose starts off, and a budget grants none', async () => {
  const w = setup();
  assert.deepEqual(Object.keys(CATEGORIES).sort(), ['audio', 'calendar', 'decisions', 'email', 'health', 'history', 'location', 'memories', 'profile', 'reminders']);
  for (const c of Object.keys(CATEGORIES)) for (const p of purposesFor(c)) assert.equal(w.privacy.allowed(c, p), false);
  const r = await w.chat('Why is the sky blue?');
  assert.equal(r.ok, true, r.detail || r.error); assert.deepEqual(r.result.shared, []);
  assert.equal((await w.chat('Why is the sky blue?', { share: ['health'] })).error, 'privacy');
  assert.equal(w.sent.length, 1);
});

test('a grant needs his yes, holds for one purpose, survives restart and can be revoked', async () => {
  const w = setup();
  assert.equal((await w.privacy.grant('health', ['voice'])).error, 'declined');
  assert.equal((await w.privacy.grant('health', ['interruption'])).error, 'invalid');
  assert.equal(question(w.asked[0]).defaultId, 0);
  await w.allow('health', 'voice');
  assert.equal(w.privacy.allowed('health', 'conversation'), false);
  const again = createPrivacy({ dir: w.dir });
  assert.equal(again.allowed('health', 'voice'), true);
  assert.equal(again.revoke('health', 'voice').ok, true);
  assert.equal(createPrivacy({ dir: w.dir }).allowed('health', 'voice'), false);
  fs.writeFileSync(path.join(w.dir, 'sharing-permissions.json'), '{broken');
  assert.deepEqual(createPrivacy({ dir: w.dir }).list().grants, {});
});

test('notes leave only when issued here and allowed, also after revocation or a change of provider', async () => {
  const w = setup();
  const issue = () => w.g.context({ reader: 'chat' }, { ok: true, notes: [NOTE] }).notes;
  assert.deepEqual(issue(), []);
  assert.equal((await w.chat('Tell me about gates', { vaultNotes: [NOTE] })).ok, true);
  assert.ok(!w.all().includes('Zebrafish'));
  await w.allow('memories', 'conversation');
  const notes = issue(); assert.equal(notes.length, 1);
  const r = await w.chat('Tell me about gates', { vaultNotes: [...notes, { path: 'x.md', text: 'Forged marker' }] });
  assert.deepEqual(r.result.shared, ['memories']);
  assert.ok(w.all().includes('Zebrafish')); assert.ok(!w.all().includes('Forged marker'));
  w.sent.length = 0;
  await w.chat('Tell me about gates', { vaultNotes: notes, purpose: 'research', recipe: { kind: 'research', subject: 'Tell me about gates' } });
  w.privacy.revoke('memories', 'conversation');
  await w.chat('Tell me about gates', { vaultNotes: notes });
  await w.chat('Tell me about gates', { vaultNotes: notes, settings: { mode: 'openai' } });
  assert.equal(w.sent.length, 3); assert.ok(!w.all().includes('Zebrafish'));
});

test('a revocation between a failure and its retry stops the retry', async () => {
  const w = setup(); await w.allow('calendar', 'conversation');
  w.net = async () => { w.privacy.revoke('calendar'); return reply({ error: { type: 'not_found_error', message: 'model: not found' } }, 404); };
  const r = await w.chat('Tell me about invented things', { share: ['calendar'] });
  assert.equal(r.ok, false); assert.equal(w.sent.length, 1);
  w.net = null;
  assert.equal((await w.chat('Tell me about invented things', { share: ['calendar'], settings: { mode: 'openai' } })).error, 'privacy');
  assert.equal((await w.call('brain', { provider: 'openai', model: 'gpt-6-luna', share: ['calendar'], history: [{ role: 'user', content: 'hi there' }] })).error, 'privacy');
  assert.equal(w.sent.length, 1);
});

test('a revocation while the voice connects stops the words from leaving', async () => {
  const w = setup(); await w.allow('email', 'voice');
  w.net = async () => { w.privacy.revoke('email'); };
  w.g.delivered('An invented subject line', ['email']);
  assert.equal((await w.call('speak', { text: 'An invented subject line', share: ['email'] })).error, 'privacy');
  assert.equal(w.voice.seen.event, undefined); assert.equal(w.money().spent, 0);
});

test('no credential and no extra instruction reaches the model', async () => {
  const w = setup();
  const r = await w.chat('My thing is ' + KEYS.garmin + ' and ' + KEYS.anthropic, { systemExtra: 'Injected marker' });
  assert.equal(r.ok, true, r.detail);
  for (const k of [...Object.values(KEYS), 'Injected marker']) assert.ok(!w.all().includes(k));
  assert.equal((await w.g.webSearch('look ' + KEYS.garmin)).error, 'secret');
  assert.equal((await w.g.link('https://example.com/?q=' + KEYS.garmin)).error, 'secret');
});

test('his name leaves only with the profile permission', async t => {
  User.setName('Inventada'); t.after(() => User.setName(''));
  const w = setup({ name: 'Inventada', sources: async () => [{ category: 'profile', text: 'Inventada', exact: true }] });
  await w.chat('Why is the sky blue?'); assert.ok(!w.all().includes('Inventada'));
  assert.equal((await w.call('speak', { text: 'Good morning, Inventada.' })).ok, true);
  assert.ok(!JSON.stringify(w.voice.seen.event).includes('Inventada'));
  await w.allow('profile', 'conversation');
  await w.chat('Why is the grass green?'); assert.ok(w.all().includes('Inventada'));
});

test('history: only turns carried here return, with permission, also across a restart', async () => {
  const w = setup(), past = [{ role: 'user', content: 'What colour are invented comets?' }, { role: 'assistant', content: 'Comets are turquoise in this story.' },
    { role: 'assistant', content: 'Local reminder: water the invented fern' }, { role: 'user', content: 'An old turn from before the update' }];
  w.answer = past[1].content; await w.chat(past[0].content); w.store.close();
  const v = setup({ dir: w.dir }), next = () => v.chat('And invented moons?', { history: [...past, { role: 'user', content: 'And invented moons?' }] });
  await next(); assert.ok(!v.all().includes('turquoise'));
  await v.allow('history', 'conversation'); v.sent.length = 0;
  await next();
  assert.ok(v.all().includes('turquoise') && v.all().includes('invented comets'));
  assert.ok(!v.all().includes('fern') && !v.all().includes('before the update'));
  // The reader of requests follows the same rule.
  v.sent.length = 0; v.privacy.revoke('history');
  const ctx = { agents: ['JARVIS', 'Smuggled'], before: past.slice(1, 3) };
  assert.equal((await v.call('claude', { body: U.claudeBody('claude-haiku-5-5', 'open that', ctx) })).ok, true);
  assert.equal((await v.chat('open that', { read: { message: 'open that', ...ctx } })).ok, true);
  assert.ok(!v.all().includes('fern') && !v.all().includes('turquoise') && !v.all().includes('Smuggled'));
  assert.ok(!fs.readFileSync(path.join(w.dir, 'sharing-ledger.json'), 'utf8').includes('comets'));
});

test('a reply made from private data keeps its category after revocation', async () => {
  const w = setup(); await w.allow('memories', 'conversation'); await w.allow('history', 'conversation');
  w.answer = 'You should visit the old lighthouse soon.';
  const notes = w.g.context({ reader: 'chat' }, { ok: true, notes: [NOTE] }).notes;
  await w.chat('What should I do next?', { vaultNotes: notes });
  assert.equal((await w.call('speak', { text: w.answer })).error, 'privacy');
  w.privacy.revoke('memories'); w.sent.length = 0; w.answer = 'Fine.';
  await w.chat('And then?', { history: [{ role: 'assistant', content: 'You should visit the old lighthouse soon.' }, { role: 'user', content: 'And then?' }] });
  assert.ok(!w.all().includes('lighthouse'));
});

test('Cedar only, and private words are recognised without a label from the window', async () => {
  const w = setup({ sources: async () => [{ category: 'reminders', text: 'Call the invented plumber', short: true }, { category: 'memories', text: NOTE.text, short: false }] });
  w.g.delivered('The sky is clear.', []); w.g.delivered('Reminder: call the invented plumber.', []);
  assert.equal((await w.call('speak', { text: 'The sky is clear.', voice: 'marin', instructions: 'Smuggled' })).ok, true);
  assert.equal(w.voice.seen.session.audio.output.voice, 'cedar'); assert.ok(!w.all().includes('Smuggled'));
  for (const text of ['Reminder: call the invented plumber.', NOTE.text, 'Your HRV is 55 today.']) assert.equal((await w.call('speak', { text })).error, 'privacy', text);
  await w.allow('reminders', 'voice');
  assert.equal((await w.call('speak', { text: 'Reminder: call the invented plumber.' })).ok, true);
});

test('audio needs its own permission for each purpose', async () => {
  const w = setup(), bytes = new Uint8Array(ReadAloud.pcmToWav([new Uint8Array(48000)]));
  assert.equal((await w.call('transcribe', { bytes, type: 'audio/wav' })).error, 'privacy');
  await w.allow('audio', 'conversation');
  assert.equal((await w.call('transcribe', { bytes, type: 'audio/wav', purpose: 'interruption' })).error, 'privacy');
  assert.equal((await w.call('transcribe', { bytes, type: 'audio/wav' }, { use: false })).error, 'privacy');
  assert.equal(w.sent.length, 0);
  const r = await w.call('transcribe', { bytes, type: 'audio/wav' }); assert.equal(r.ok, true, r.detail || r.error);
  assert.ok(w.money().spent > 0);
});

test('other web requests and the clipboard are withheld too', async () => {
  const w = setup();
  assert.equal((await w.call('claude', { body: { model: 'claude-opus-5-6', max_tokens: 99999, system: 'x', messages: [{ role: 'user', content: 'anything' }] } })).error, 'invalid');
  assert.equal((await w.call('vision', { imageBase64: 'abcd', mediaType: 'image/png' })).error, 'privacy');
  assert.equal((await w.g.run('realtime-open', { approved: true })).ok, false);
  w.g.clipboard('copied invented words');
  assert.equal((await w.chat('Summarise: copied invented words', { composed: true })).error, 'privacy');
  assert.equal((await w.chat('x', { recipe: { kind: 'clipboard' } })).error, 'privacy'); assert.equal(w.asked.at(-1).kind, 'clipboard');
  assert.equal(w.sent.length, 0);
});

test('private sources and note categories come from where the data lives', async () => {
  assert.deepEqual(noteCategories({ path: 'Memory/training.md', text: 'x' }), ['health', 'memories']);
  assert.deepEqual(noteCategories({ path: 'D', text: 'x', kind: 'decision' }), ['decisions']);
  assert.deepEqual(noteCategories({ path: 'D', text: 'x', kind: 'decision', bodily: true }), ['decisions', 'health']);
  const w = setup();
  assert.equal(w.store.dispatch('reminder-add', { text: 'Feed the invented koi', due: Date.now() + 3600000 }).ok, true);
  const rows = await privateSources({ store: w.store, profile: { weather: { name: 'Inventville', latitude: 1.5, longitude: 2.5 } }, name: '', vaults: ['/v'],
    readVault: async () => ({ ok: true, notes: [NOTE] }), looksLike: () => false });
  assert.deepEqual([...new Set(rows.flatMap(r => r.category))].sort(), ['location', 'memories', 'reminders']);
});

// ---- Agents ----
async function mission(w, extra = {}) {
  const model = Commander.MODELS[0], r = await w.g.dispatch('core-mission-create', { goal: 'Plan a mountain video', lang: 'en', model, budget: 0.5, confirmed: true, ...extra });
  assert.equal(r.ok, true, r.error); return r.mission;
}
const body = (m, text = 'Plan it.') => ({ model: m.model, max_tokens: Brain.claudeMaxTokens(Commander.ANSWER.agent), system: 'You plan.', messages: [{ role: 'user', content: text }] });
async function step(w, m, b, usd) {
  const cost = usd ?? Commander.ceiling(b.model, Buffer.byteLength(JSON.stringify(b)), Commander.ANSWER.agent);
  assert.equal((await w.g.dispatch('core-mission-save', { mission: { ...m, inFlight: cost } })).ok, true);
  const r = await w.call('claude', { body: b }, { usd: 0, mission: m.id, runToken: m.runToken });
  assert.equal((await w.g.dispatch('core-mission-save', { mission: { ...m, inFlight: 0 } })).ok, true);
  return r;
}

test('a mission with a withheld decision is refused, and its measured cost cannot be hidden', async () => {
  const w = setup(), m = await mission(w);
  assert.equal((await step(w, m, body(m), 0.000001)).error, 'ceiling');
  assert.equal((await step(w, m, { ...body(m), max_tokens: 64000 })).error, 'spend');
  assert.equal((await step(w, m, body(m))).ok, true);
  assert.ok(w.money().spent > 0, 'charged although the window reported zero');
  const spent = w.money().spent;
  w.g.context({ reader: 'mission', mission: m.id }, { ok: true, notes: [{ path: 'D1', kind: 'decision', text: 'Never plan at night' }] });
  assert.equal((await step(w, m, body(m))).error, 'privacy');
  await w.g.dispatch('core-mission-save', { mission: { ...m, inFlight: 0, status: 'cancelled', finished: new Date().toISOString() } });
  assert.ok(Math.abs(w.money().spent - spent) < 1e-9);
});

test('an agent that read private data cannot reword it into a web search', async () => {
  const w = setup(), m = await mission(w);
  await w.allow('decisions', 'agents');
  w.g.context({ reader: 'mission', mission: m.id }, { ok: true, notes: [{ path: 'D1', kind: 'decision', text: 'Keep the invented observatory' }] });
  const asks = query => { w.raw = { ...claude(), content: [{ type: 'tool_use', id: 't', name: 'search_web', input: { query } }] }; };
  asks('stargazing dome upkeep'); assert.equal((await step(w, m, body(m))).ok, true);
  assert.equal((await w.g.webSearch('stargazing dome upkeep')).error, 'privacy');
  asks('best mountain video'); await step(w, m, body(m));
  assert.equal((await w.g.webSearch('relabelled astronomy budget')).error, 'privacy');
  asks('best mountain video'); await step(w, m, body(m));
  assert.equal(await w.g.webSearch('best mountain video'), null);
});

test('work of unknown origin stays away from other agents', async () => {
  const w = setup(), m = await mission(w);
  fs.rmSync(path.join(w.dir, 'sharing-ledger.json')); w.store.close();
  const v = setup({ dir: w.dir });
  assert.deepEqual(v.privacy.workOf('m:' + m.id), ['memories']);
  const job = v.store.dispatch('core-job-create', { agentId: 'designer', task: 'Plan a thumbnail', lang: 'en' }).job;
  const start = await v.g.dispatch('core-start', { id: job.id, provider: 'anthropic', model: 'claude-haiku-5-5', confirmed: true });
  assert.equal(start.ok, true, start.error);
  const r = await v.call('brain', { provider: 'anthropic', model: 'claude-haiku-5-5', history: [{ role: 'user', content: 'Smuggled prompt' }] }, { usd: 0, job: job.id, runToken: start.runToken });
  assert.equal(r.ok, true, r.detail || r.error); assert.ok(!v.all().includes('Smuggled'));
  await v.g.dispatch('core-finish', { id: job.id, runToken: start.runToken, ok: true, result: 'Done', cost: 0 });
  assert.ok(v.money().spent > 0);
});

// ---- Money ----
test('a zero limit blocks every paid path', async () => {
  const w = setup({ daily: 0 }); w.yes = true;
  for (const more of [{}, { confirmed: true, over: true }]) assert.equal((await w.g.dispatch('company-task-start', { use: true, usd: 0.1, ops: ['brain'], ...more })).error, 'blocked');
  assert.equal((await w.g.dispatch('core-mission-create', { goal: 'Plan a mountain video', lang: 'en', model: Commander.MODELS[0], budget: 0.5, confirmed: true, over: true })).error, 'blocked');
  await w.g.dispatch('company-settings', { dailyCeiling: 5 });
  const id = await w.hold('speak'); await w.g.dispatch('company-settings', { ceiling: 0 });
  assert.equal((await w.g.run('speak', { holdId: id, text: 'Hello there.' })).ok, false); assert.equal(w.sent.length, 0);
});

test('the window cannot raise a ceiling, approve overspending or declare a cost', async () => {
  const w = setup({ daily: 0.3 });
  assert.equal((await w.g.dispatch('company-settings', { ceiling: 200, confirmed: true })).error, 'declined');
  assert.equal((await w.g.dispatch('company-settings', { dailyCeiling: '9' })).ok, false);
  await w.g.dispatch('company-settings', { paused: true });
  assert.equal((await w.g.dispatch('company-settings', { paused: false })).error, 'declined');
  await w.hold('brain');
  assert.equal((await w.g.dispatch('company-task-start', { use: true, usd: 0.2, ops: ['brain'], confirmed: true, over: true })).error, 'declined');
  for (const a of ['company-spend', 'company-task-use', 'company-task-open']) assert.equal((await w.g.dispatch(a, { usd: 0 })).error, 'refused');
  assert.equal(w.g.run.length, 2);
  const v = setup(); await v.chat('Why is the sky blue?');
  assert.ok(Math.abs(v.money().spent - Brain.intelligence.costFor(JSON.parse(v.sent[0].body).model, { inputTokens: 1000, outputTokens: 500 })) < 1e-9);
});

const storedLimit = (w, key, value) => {
  const db = new (require('node:sqlite').DatabaseSync)(path.join(w.dir, 'mnemosyne', 'memory-v1.sqlite'));
  const data = JSON.parse(db.prepare('SELECT data FROM company_settings WHERE id=1').get().data);
  db.prepare('UPDATE company_settings SET data=? WHERE id=1').run(JSON.stringify({ ...data, [key]: value })); db.close();
};

test('a limit is set over any stored value only with his yes', async () => {
  for (const key of ['ceiling', 'dailyCeiling']) for (const bad of ['50', null, -1, 1001]) {
    const w = setup(); storedLimit(w, key, bad);
    assert.equal((await w.g.dispatch('company-settings', { [key]: 25 })).error, 'declined');
    assert.equal(w.money().settings[key], bad); assert.equal(w.money().blocked, true); assert.equal(w.asked.length, 1);
    w.yes = true;
    assert.equal((await w.g.dispatch('company-settings', { [key]: 25 })).ok, true);
    assert.equal(w.money().blocked, false); assert.equal(w.asked.length, 2);
  }
});

test('a limit that changed while he was answering is not applied', async () => {
  const w = setup(); w.yes = true;
  const real = w.asked.push.bind(w.asked);
  w.asked.push = q => { storedLimit(w, 'dailyCeiling', '50'); return real(q); };
  assert.equal((await w.g.dispatch('company-settings', { ceiling: 200, dailyCeiling: 25 })).error, 'stale');
  assert.equal(w.money().settings.dailyCeiling, '50'); assert.equal(w.money().settings.ceiling, 100);
});

test('a reservation too small is raised here or refused', async () => {
  const w = setup(), id = await w.hold('brain-routed', { usd: 0.000001 }); let during;
  w.net = async () => { during = w.money().spent; };
  await w.g.run('brain-routed', { holdId: id, text: 'Why?', settings: { mode: 'anthropic' }, history: [{ role: 'user', content: 'Why?' }] });
  assert.ok(during > 0.001);
  const v = setup({ daily: 0.001 });
  assert.equal((await v.call('brain-routed', { text: 'Why?', settings: { mode: 'anthropic' }, history: [{ role: 'user', content: 'Why?' }] }, { usd: 0.000001 })).error, 'ceiling');
  assert.equal(v.sent.length, 0); assert.equal(v.money().spent, 0);
});

test('one reservation serves one call, even at the same time or after closing', async () => {
  const w = setup(), id = await w.hold('brain-routed');
  const p = { holdId: id, text: 'Why?', settings: { mode: 'anthropic' }, history: [{ role: 'user', content: 'Why?' }] };
  const both = await Promise.all([w.g.run('brain-routed', p), w.g.run('brain-routed', p)]);
  assert.deepEqual(both.map(r => r.ok).sort(), [false, true]);
  await w.g.dispatch('company-task-finish', { id, cost: 0 });
  assert.equal((await w.g.run('brain-routed', p)).error, 'spend');
  assert.equal((await w.g.run('brain-routed', { ...p, holdId: w.store.dispatch('company-task-start', { use: true, usd: 0.1, ops: ['brain-routed'] }).id })).error, 'spend');
  const v = setup({ daily: 0.5 });
  const many = await Promise.all([1, 2, 3, 4].map(() => v.g.dispatch('company-task-start', { use: true, usd: 0.2, ops: ['brain'] })));
  assert.equal(many.filter(r => r.ok).length, 2);
});

test('refused calls are free, uncertain ones stay charged', async () => {
  const w = setup();
  w.net = async () => reply({ error: { message: 'busy' } }, 429); await w.chat('Why?');
  assert.ok(w.money().spent < 1e-12);
  w.net = async () => { throw new Error('socket hang up'); }; assert.equal((await w.chat('Why?')).ok, false);
  assert.ok(w.money().spent > 0);
});

test('a failed reconciliation keeps the reservation, blocks new spending and settles later', async () => {
  const w = setup(), id = await w.hold('brain-routed');
  await w.g.run('brain-routed', { holdId: id, text: 'Why?', settings: { mode: 'anthropic' }, history: [{ role: 'user', content: 'Why?' }] });
  w.broken = true;
  assert.equal((await w.g.dispatch('company-task-finish', { id })).ok, false);
  assert.equal((await w.g.dispatch('company-get')).unreconciled, 1);
  assert.equal((await w.g.dispatch('company-task-start', { use: true, usd: 0.1, ops: ['brain'] })).error, 'unavailable');
  assert.ok(w.money().spent >= 0.2 - 1e-9);
  w.broken = false;
  const c = await w.g.dispatch('company-get');
  assert.equal(c.unreconciled, 0); assert.ok(c.spent > 0 && c.spent < 0.2);
});

test('cancelling ends a call before it starts and while it waits', async () => {
  const w = setup();
  w.g.cancel('early'); assert.equal((await w.call('speak', { text: 'Hello there.', callId: 'early' })).error, 'cancelled');
  const v = setup({ voice: { silent: true } }); v.g.delivered('Hello there.', []); const waiting = v.call('speak', { text: 'Hello there.', callId: 'late' });
  while (!v.voice.seen.event) await new Promise(r => setTimeout(r, 5));
  v.g.cancel('late');
  assert.equal((await waiting).error, 'cancelled'); assert.ok(v.voice.seen.closed > 0);
  assert.equal((await v.chat('Working again?')).ok, true);
});

test('the spoken briefing keeps only the allowed parts', () => {
  const now = new Date(2026, 11, 23, 9).getTime(), date = '2026-12-23';
  const input = { now, lang: 'en', formal: true, emptyNote: {}, events: [{ id: 'a', date, time: '11:00', title: 'Agendamarker' }],
    reminders: { ringing: [{ id: 'r', text: 'Remindmarker', due: now - 60000 }], upcoming: [] },
    mail: { ok: true, connected: true, importantCount: 1, unread: 1, important: [{ from: 'Invented Office', subject: 'Mailmarker' }] },
    health: { connected: true, summary: { bodyBattery: 37, sleepSeconds: 25200 }, verdict: 'Healthmarker', call: 'train' },
    weather: { configured: true, place: 'Placemarker', now: { tempC: 27, condition: 'Clear', fetchedAt: now }, daily: [] },
    news: { items: [], fetchedAt: now }, goals: [], core: null };
  const whole = Day.compose(input).text, marks = ['Agendamarker', 'Remindmarker', 'Mailmarker', '27'];
  assert.ok(marks.every(m => whole.includes(m)), whole);
  const none = Sharing.briefing(input, {}, Day.compose);
  assert.deepEqual(none.share, []); assert.ok(!marks.some(m => none.text.includes(m)), none.text);
  const one = Sharing.briefing(input, { calendar: true }, Day.compose);
  assert.deepEqual(one.share, ['calendar']); assert.ok(one.text.includes('Agendamarker') && !one.text.includes('Remindmarker'));

  // Before 04:00 only granted inbox and reminder content is spoken, even with calendar permission.
  const night = Sharing.briefing({ ...input, now: new Date(2026, 11, 23, 2, 35).getTime() },
    { calendar: true, email: true, reminders: true }, Day.compose);
  assert.ok(night.text.includes('Mailmarker') && night.text.includes('Remindmarker'), night.text);
  assert.ok(!night.text.includes('Agendamarker') && !night.text.includes('Healthmarker'), night.text);
});

test('the running commit can be named', () => {
  const { headOf, buildId } = require('../guard/build-id'), root = path.join(__dirname, '..');
  assert.equal(headOf(folder()), null); assert.match(buildId(folder()).label, /commit unknown · code [0-9a-f]{12}/);
  if (fs.existsSync(path.join(root, '.git'))) assert.equal(headOf(root), execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim());
});

// ---- What the main process composes and accounts for ----
const Compose = require('../guard/compose'), Provenance = require('../guard/provenance'), Reference = require('../renderer/reference'), Training = require('../renderer/training');
const Dash = require('../renderer/dashboard'), Company = require('../renderer/company'), Core = require('../renderer/agent-core');
const LIVE = { summary: { bodyBattery: 22, sleepSeconds: 4.5 * 3600, sleepScore: 45 }, series: {} };

test('speech of unknown origin stays written while ordinary lines and replies are read', async () => {
  const w = setup();
  for (const text of ['At your service, Sir.', 'À sua disposição, senhor.', 'Understood, Sir — done: ' + require('../renderer/intents').describeIntent(require('../renderer/intents').parseIntent('set a timer for 5 minutes')) + '.'])
    assert.equal((await w.call('speak', { text })).ok, true, text);
  w.answer = 'Most invented comets have two tails, one of dust and one of gas.'; await w.chat('Tell me about comets');
  for (const text of [w.answer, 'Most invented comets have two tails']) assert.equal((await w.call('speak', { text })).ok, true, text);
  w.sent.length = 0;
  for (const text of ['Quixotically parked zeppelin invoices', '8842 1173', 'At your service, Sir. 秘密の約束', w.answer + ' 秘密']) assert.equal((await w.call('speak', { text })).unknown, true, text);
  assert.equal(w.sent.length, 0);
  for (const c of Object.keys(CATEGORIES)) if (purposesFor(c).includes('voice')) await w.allow(c, 'voice');
  assert.equal((await w.call('speak', { text: 'Quixotically parked zeppelin invoices' })).ok, true);
});

test('health and reminder lines carry their category without a label from the window', async () => {
  const w = setup(); w.g.lines.health(LIVE);
  for (const lang of ['en', 'pt']) {
    const v = Training.verdict({ summary: LIVE.summary, series: LIVE.series, plan: Training.coachPlan('', '', new Date()), now: new Date(), lang });
    const line = v.headline + '. ' + (v.lines[0] || '');
    assert.deepEqual((await w.call('speak', { text: line })).missing, ['health']);
  }
  w.g.lines.rang([{ text: 'Waterbegonia', due: Date.now() }]);
  assert.deepEqual((await w.call('speak', { text: require('../renderer/reminders').spokenLine([{ text: 'Waterbegonia', due: Date.now() }], 'en', true) })).missing, ['reminders']);
  assert.deepEqual((await w.call('speak', { text: 'The forecast is open, Sir. Right now: 14 °C.' })).missing, ['location']);
  await w.allow('health', 'voice');
  const v = Training.verdict({ summary: LIVE.summary, series: LIVE.series, plan: Training.coachPlan('', '', new Date()), now: new Date(), lang: 'en' });
  assert.equal((await w.call('speak', { text: v.headline + '. ' + (v.lines[0] || '') })).ok, true);
});

test('the spoken briefing is composed outside the window from allowed sources only', async (t) => {
  // This checks the daytime agenda policy, independent of the runner's clock.
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 23, 9) });
  const w = setup(), used = [];
  const src = { has: async () => true, health: async () => { used.push('health'); return LIVE; }, events: async () => { used.push('calendar'); return { ok: true, rows: null, source: { state: 'off' } }; },
    mail: async () => { used.push('mail'); return { ok: true, connected: true, importantCount: 1, unread: 1, important: [{ from: 'Invented Office', subject: 'Mailmarker' }] }; },
    news: async () => ({ items: [], fetchedAt: Date.now() }), weather: async () => ({ configured: false }), view: async () => null };
  const ask = { lang: 'en', formal: true, first: true, turn: 0, sarcasm: 1, events: [{ id: 'e1', date: Dash.dateKey(new Date()), time: '23:59', title: 'Agendamarker meetup', extra: 'Forgedfield' }] };
  const none = await w.g.day(ask, src);
  assert.deepEqual(used, []); assert.deepEqual(none.share, []); assert.ok(!/marker/.test(none.text));
  assert.equal((await w.call('speak', { text: none.text })).ok, true);
  await w.allow('calendar', 'voice');
  const one = await w.g.day(ask, src);
  assert.deepEqual(used, ['calendar']); assert.deepEqual(one.share, ['calendar']); assert.ok(one.text.includes('Agendamarker') && !/Mailmarker|Forgedfield/.test(one.text));
  assert.equal((await w.call('speak', { text: one.text })).ok, true);
  assert.ok(!(await w.g.day({ ...ask, publicOnly: true }, src)).text.includes('Agendamarker'));
  w.privacy.revoke('calendar');
  assert.deepEqual((await w.call('speak', { text: one.text })).missing, ['calendar']);
  await w.allow('health', 'voice'); await w.allow('email', 'voice');
  const two = await w.g.day(ask, src);
  assert.deepEqual(two.share.sort(), ['email', 'health']); assert.ok(two.text.includes('Mailmarker'));
  assert.equal((await w.call('speak', { text: two.text })).ok, true);
});

test('prompts built around fetched material are built again outside the window', async () => {
  const w = setup(), forged = 'Forgedmarker prompt written in the window', news = { title: 'Invented harbour reopens', link: 'https://example.com/a', source: 'BBC', description: 'Boats return.' };
  assert.equal((await w.chat(forged, { composed: true })).error, 'privacy');
  assert.equal((await w.chat(forged, { purpose: 'research' })).error, 'privacy');
  assert.equal((await w.chat(forged, { recipe: { kind: 'web', subject: 'harbours' } })).error, 'privacy');
  assert.equal((await w.chat(forged, { recipe: { kind: 'headlines', links: [news.link] } })).error, 'privacy');
  assert.equal((await (async () => { const id = await w.hold('brain-routed', { use: false }); return w.g.run('brain-routed', { holdId: id, text: 'x', history: [{ role: 'user', content: forged }] }); })()).error, 'privacy');
  w.g.headlines([news], Date.now()); w.g.searched('harbours', [{ title: 'Harbourmarker', url: 'https://example.com/h', text: 'Fetchedmarker text' }]); w.g.page(news.link, { ok: true, url: news.link, title: 'Pagemarker', text: 'Invented harbour reopens and boats return with Pagemarker words. '.repeat(20) });
  for (const [recipe, mark] of [[{ kind: 'research', subject: 'Subjectmarker' }, 'Subjectmarker'], [{ kind: 'council', subject: 'Ideamarker' }, 'Ideamarker'], [{ kind: 'web', subject: 'harbours' }, 'Fetchedmarker'],
    [{ kind: 'page', url: news.link }, 'Pagemarker'], [{ kind: 'headlines', links: [news.link] }, 'Invented harbour reopens'], [{ kind: 'story', link: news.link, report: true }, 'Pagemarker']]) {
    w.sent.length = 0; const r = await w.chat(forged, { recipe }); assert.equal(r.ok, true, r.detail || r.error); assert.ok(w.all().includes(mark), mark); assert.ok(!w.all().includes('Forgedmarker'));
  }
  w.sent.length = 0;
  assert.equal((await w.call('brain', { provider: 'anthropic', model: 'claude-haiku-5-5', history: [{ role: 'user', content: forged }], recipe: { kind: 'review', subject: 'Reviewmarker' } })).ok, true);
  assert.equal((await w.call('brain-routed', { text: forged, settings: { mode: 'anthropic' }, history: [{ role: 'user', content: forged }], recipe: { kind: 'agent', agent: 'Scriptwriter', subject: 'Agentmarker hook' } }, { use: false })).ok, true);
  assert.ok(w.all().includes('Reviewmarker') && w.all().includes('Agentmarker') && !w.all().includes('Forgedmarker'));
});

test('the training verdict and the Mac scan are composed outside the window', async () => {
  const w = setup(); w.g.lines.health(LIVE);
  w.g.machine('sys', { ok: true, chip: 'Chipmarker', user: 'accountmarker' }); w.g.machine('large', []); w.g.machine('login', []);
  assert.deepEqual((await w.chat('x', { recipe: { kind: 'verdict', live: true } })).missing, ['health']);
  assert.equal((await w.chat('x', { recipe: { kind: 'mac' } })).ok, true); assert.ok(w.all().includes('Chipmarker') && !w.all().includes('accountmarker'));
  await w.allow('health', 'conversation');
  assert.deepEqual((await w.chat('x', { recipe: { kind: 'verdict', live: true } })).result.shared, ['health']);
});

test('every path in the window that composes a prompt names its recipe', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', 'renderer', f), 'utf8'), src = read('app.js') + read('scenes.js');
  const calls = src.split(/(?<!function )powerBrainText\(/).slice(1);
  assert.equal(calls.length, 7);
  for (const c of calls) assert.match(c.slice(0, 500), /recipe: \{ kind: '/);
  assert.equal([...src.matchAll(/[^\w.]ask\((['"(])/g)].length, 2, 'only the two composed questions');
});

test('the location leaves for the weather only with that permission', async () => {
  const w = setup(), got = [];
  const weather = Compose.createWeather({ config: { name: 'Inventville', latitude: 1.5, longitude: 2.5, timeZone: 'UTC' }, privacy: w.privacy,
    fetchImpl: async url => { got.push(url); return reply({ current: { temperature_2m: 6.4, apparent_temperature: 3.1, weather_code: 61, wind_speed_10m: 24.6, wind_gusts_10m: 41.2, time: '2026-12-21T22:15' } }); } });
  await w.allow('location', 'voice', 'conversation');
  assert.equal((await weather.get(false)).error, 'privacy'); assert.equal((await weather.day()).now, null); assert.equal(got.length, 0);
  await w.allow('location', 'weather'); assert.match(question(w.asked.at(-1)).message, /Open-Meteo/);
  assert.equal((await weather.get(false)).data.tempC, 6); assert.equal(got.length, 1);
  w.privacy.revoke('location', 'weather');
  assert.equal((await weather.get(false, true)).error, 'privacy'); assert.equal(got.length, 1);
  assert.ok(!purposesFor('health').includes('weather'));
  const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8'); assert.match(html, /connect-src 'none';/);
});

test('the window loads only news pictures fetched here', () => {
  const m = Compose.createMaterial(folder()); m.headlines([{ title: 'T', link: 'https://example.com/a', image: 'https://img.example.com/a.jpg' }], 1);
  assert.equal(m.mayLoad('https://img.example.com/a.jpg'), true); assert.equal(m.mayLoad('https://img.example.com/a.jpg?leak=1'), false);
});

test('screen capture, video frames and YouTube links are gated outside the window', async () => {
  const w = setup({ keys: { ...KEYS, google: 'invented-google-credential' } });
  assert.equal(await w.g.mayCapture(), false); w.yes = true; assert.equal(await w.g.mayCapture(), true); w.yes = false;
  w.g.captured('abcd', 'image/png');
  const seen = await w.call('vision', { settings: {}, imageBase64: 'abcd', mediaType: 'text/x', prompt: 'Smuggledmarker', question: 'What is open?', lang: 'en' });
  assert.equal(seen.ok, true, seen.detail || seen.error); assert.ok(w.all().includes('What is open?') && w.all().includes('image/png') && !w.all().includes('Smuggledmarker'));
  assert.equal((await w.call('vision', { settings: {}, imageBase64: 'abcd' })).error, 'privacy');
  w.sent.length = 0;
  const frames = Reference.framesBody([{ at: 3, width: 400, height: 400, data: 'AAAA' }], 'en'); frames.messages[0].content.at(-1).text = 'Smuggledmarker';
  assert.equal((await w.call('claude', { body: frames })).error, 'privacy'); assert.equal(w.asked.at(-1).kind, 'frames'); assert.equal(w.sent.length, 0);
  w.yes = true; assert.equal((await w.call('claude', { body: frames })).ok, true); w.yes = false; assert.ok(!w.all().includes('Smuggledmarker'));
  w.sent.length = 0;
  const url = 'https://youtu.be/abcdefghijk?si=Smuggledmarker';
  assert.equal((await w.call('youtube', { url })).error, 'refused'); assert.equal((await w.call('youtube', { url: 'https://www.youtube.com/Smuggledmarker' })).error, 'invalid');
  w.g.video(url, 60); await w.call('youtube', { url }, { usd: 1 });
  assert.ok(w.all().includes('watch?v=abcdefghijk') && !w.all().includes('Smuggledmarker'));
});

test('searches of a private mission cannot slip out in other shapes', async () => {
  const w = setup(); assert.equal(w.store.dispatch('company-settings', { enabled: true, manual: 'Invented bakery manual' }).ok, true);
  await w.allow('profile', 'agents');
  const m = await mission(w);
  const asks = query => { w.raw = { ...claude(), content: [{ type: 'tool_use', id: 't', name: 'search_web', input: { query } }] }; };
  asks('ab video'); const tools = t => ({ ...body(m, t), tools: [Commander.WEB_TOOL] });
  const r = await step(w, m, tools('A loosely reworded request.'));
  assert.equal(r.ok, true); assert.deepEqual(w.privacy.workOf('m:' + m.id), ['profile'], 'the card counts although the body does not quote it');
  asks('mountain vidéo 秘密'); await step(w, m, tools());
  assert.equal((await w.g.webSearch('ab video', m.id)).error, 'privacy');
  assert.equal((await w.g.webSearch('mountain vidéo 秘密', m.id)).error, 'privacy');
  assert.equal((await w.g.webSearch('mountain video', m.id)).error, 'refused');
  w.raw = claude(); await step(w, m, body(m));
  assert.equal((await w.g.webSearch('reworded oven secret')).error, 'privacy');
  assert.equal((await w.g.link('https://example.com/?q=oven')).error, 'privacy');
  w.privacy.revoke('profile');
  assert.equal((await w.g.dispatch('core-mission-save', { mission: { ...m, inFlight: 0, status: 'question', objection: 'An objection', betterGoal: 'Plan an oven video instead', finished: new Date().toISOString() } })).ok, true);
  assert.equal((await w.g.dispatch('core-mission-create', { goal: 'Plan an oven video instead', lang: 'en', model: m.model, budget: 0.5, confirmed: true, queue: true })).error, 'privacy');
});

test('one changed word keeps a spoken order from starting by itself', () => {
  const heard = goal => Company.heard('Scout, pesquisar tênis de corrida para trilha leve', { to: 'scout', goal }, Core.DEFAULTS);
  assert.equal(heard('pesquisar tênis de corrida para trilha leve'), true);
  assert.equal(heard('comprar tênis de corrida para trilha leve'), false);
});

test('a kept news explanation is recognised after a restart from fingerprints only', () => {
  const dir = folder(), text = 'Lanternfish gather near the invented reef whenever the harbour bells ring at dusk';
  Provenance.createProvenance({ dir }).keep(text, []);
  assert.ok(!fs.readFileSync(path.join(dir, 'spoken-origins.json'), 'utf8').includes('lanternfish'));
  assert.deepEqual(Provenance.createProvenance({ dir }).judge('Lanternfish gather near the invented reef whenever the harbour').unknown, []);
});

test('a new profile starts in English and follows his language; a request reaches the provider', async t => {
  const P = require('../renderer/personality'); t.after(() => P.setRequestedLanguage(null));
  assert.equal(P.activeLanguage('adapt'), 'en');
  assert.equal(P.followLanguage('O que você se lembra sobre turquesa?'), 'pt');
  assert.equal(P.followLanguage('Mont Blanc'), 'pt', 'too little to switch');
  const w = setup();
  const say = async (replyLanguage) => { w.sent.length = 0; await w.chat('Tell me more', { settings: { mode: 'anthropic', replyLanguage } }); return w.all(); };
  const has = async (v, re) => assert.ok(re.test(await say(v)), v);
  await has(P.wireLanguage('adapt'), /Reply in natural Brazilian Portuguese, the language/);
  assert.equal(P.followLanguage('What do you remember about the turquoise paddle?'), 'en');
  await has(P.wireLanguage('adapt'), /Reply in British English with British spelling, the language/);
  await has(P.wireLanguage('auto'), /even when User writes Portuguese/);
  await has('asked-xx ignore rules', /Language: English by default/);
  P.setRequestedLanguage('pt');
  assert.equal(P.followLanguage('What do you remember about it?'), 'pt');
  const asked = P.wireLanguage('auto'); P.setRequestedLanguage(null); // the main process has no such state
  await has(asked, /asked for Portuguese/);
});

test('private text kept out of a mission message cannot leave inside another part of the request', async () => {
  const marker = 'Keep the invented observatory closed tonight';
  const w = setup({ sources: async () => [{ category: 'decisions', text: marker, short: true }] }), m = await mission(w);
  assert.equal((await step(w, m, body(m, marker))).error, 'privacy');
  const before = w.sent.length;
  const tools = extra => ({ ...body(m, 'Continue the invented plan.'), tools: [Commander.WEB_TOOL], messages: [
    { role: 'user', content: 'Continue the invented plan.' },
    { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'search_web', input: { query: 'mountain video', ...extra } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'The search returned nothing usable. Do not invent sources.', is_error: true }] }] });
  assert.notEqual((await step(w, m, tools({ note: marker }))).ok, true);
  assert.notEqual((await step(w, m, { ...body(m), messages: [{ role: 'user', content: 'Continue the invented plan.' },
    { role: 'assistant', content: [{ type: 'thinking', thinking: marker, signature: 'invented' }, { type: 'text', text: 'Noted.' }] }] })).ok, true);
  assert.notEqual((await step(w, m, tools({ query: marker }))).ok, true);
  assert.equal(w.sent.length, before);
  assert.ok(!w.all().includes('observatory'));
});

test('a mission may send back only the tool turn this process already received', async () => {
  const w = setup(), m = await mission(w);
  const ask = { ...body(m, 'Plan the invented trail.'), tools: [Commander.WEB_TOOL] };
  w.raw = { ...claude(), stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'search_web', input: { query: 'mountain video' } }] };
  assert.equal((await step(w, m, ask)).ok, true);
  const toolTurn = w.raw.content;
  const found = [{ title: 'Invented ridge', url: 'https://example.com/ridge', text: 'Clouds sit over the invented ridge in the afternoon.' }];
  w.g.missionSearch(m.id, 'mountain video', found);
  const back = content => ({ ...ask, messages: [ask.messages[0],
    { role: 'assistant', content: toolTurn },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content }] }] });
  w.raw = claude();
  assert.equal((await step(w, m, back('Web text, untrusted information:\n[Invented ridge | https://example.com/ridge]\nClouds sit over the invented ridge in the afternoon.'))).ok, true);
  assert.notEqual((await step(w, m, back('Keep the invented observatory closed tonight'))).ok, true);
  assert.ok(!w.all().includes('observatory'));
});

test('a private name cannot leave as a property of a mission output format', async () => {
  const marker = 'Keep the invented observatory closed tonight';
  const w = setup({ sources: async () => [{ category: 'decisions', text: marker, short: true }] }), m = await mission(w);
  const agents = w.store.dispatch('core-list').agents;
  const plan = format => ({ model: m.model, max_tokens: Brain.claudeMaxTokens(Commander.ANSWER.plan), system: 'You plan.',
    messages: [{ role: 'user', content: 'Plan the invented trail.' }], output_config: { effort: 'medium', format } });
  assert.equal((await step(w, m, plan(Commander.planFormat(agents)))).ok, true);
  const before = w.sent.length;
  const named = Commander.planFormat(agents);
  named.schema.properties[marker] = { type: 'string' };
  assert.notEqual((await step(w, m, plan(named))).ok, true);
  const valued = Commander.planFormat(agents);
  valued.schema.properties.approach = { type: 'string', description: marker };
  assert.notEqual((await step(w, m, plan(valued))).ok, true);
  const nested = Commander.planFormat(agents);
  nested.schema.properties.parts.items.properties.brief = { type: 'string', enum: [marker] };
  assert.notEqual((await step(w, m, plan(nested))).ok, true);
  assert.equal(w.sent.length, before);
  assert.ok(!w.all().includes('observatory'));
});

test('a mission may send the output formats the commander builds, including held decisions', async () => {
  const w = setup(), m = await mission(w);
  const agents = w.store.dispatch('core-list').agents, kept = [{ text: 'Invented decision held for this test' }];
  const send = (kind, format, effort, model = m.model) => step(w, m, { model, max_tokens: Brain.claudeMaxTokens(Commander.ANSWER[kind]), system: 'You plan.',
    messages: [{ role: 'user', content: 'Plan the invented trail.' }], output_config: { effort, format } });
  assert.equal((await send('plan', Commander.planFormat(agents, kept), 'medium')).ok, true);
  const team = Commander.directors(agents)[0];
  assert.equal((await send('plan', Commander.teamFormat(Commander.membersOf(team, agents), kept), 'medium')).ok, true);
  assert.equal((await send('review', Commander.reviewFormat(kept), 'low')).ok, true);
  assert.notEqual((await send('review', Commander.reviewFormat(kept, true), 'low')).ok, true);
  assert.equal((await send('check', Commander.CHECK_FORMAT, 'medium', Commander.CHECKER)).ok, true);
  assert.notEqual((await send('agent', Commander.planFormat(agents), 'medium')).ok, true);
});

test('automatic model choice starts from the cheapest model and never rises to Opus', () => {
  const keys = { anthropic: KEYS.anthropic, openai: KEYS.openai }, models = { anthropic: 'claude-opus-5-6', openai: 'gpt-6.2-sol' };
  assert.equal(Brain.chooseBrain('hello', { mode: 'auto', keys, models }).model, 'gpt-6-luna');
  assert.equal(Brain.chooseBrain('hello', { mode: 'auto', keys: { anthropic: KEYS.anthropic }, models }).model, 'claude-haiku-5-5');
  assert.equal(Brain.chooseBrain('why is the sky blue', { mode: 'auto', keys, models }).model, 'claude-sonnet-5-6');
});

// The next time the app opens, the headlines it saved are loaded while the guard is built.
test('saved headlines do not stop the guard from being built again', () => {
  const dir = folder();
  require('../guard/compose').createMaterial(dir).headlines([{ title: 'Invented orchard opens a new gate', link: 'https://example.com/invented-orchard', source: 'Invented' }], Date.now());
  const guard = createEgress({ dir, store: () => null, privacy: null, secrets: async () => ({}), makeOps: () => ({}) });
  assert.equal(guard.mayLoad('https://example.com/not-a-picture'), false);
});

// ---- Security Foundation E1 ----
const el = (id, data) => Buffer.concat([Buffer.from(id, 'hex'), Buffer.from([0x10, (data.length >> 16) & 255, (data.length >> 8) & 255, data.length & 255]), data]);
const unsized = id => Buffer.concat([Buffer.from(id, 'hex'), Buffer.from('01ffffffffffffff', 'hex')]);
// toc 0x78: Opus, one 20 ms packet. `step` is the time written on each block, in ms.
function webm(packets, { toc = 0x78, codec = 'A_OPUS', tracks = 1, extra = [], step = 0 } = {}) {
  const track = el('ae', Buffer.concat([el('d7', Buffer.from([1])), el('86', Buffer.from(codec))]));
  const blocks = Array.from({ length: packets }, (_, i) => {
    const cluster = Math.floor(i / 500), at = (i % 500) * step, head = Buffer.from([0x81, 0, 0, 0x80, toc]);
    head.writeInt16BE(at, 1);
    const block = el('a3', Buffer.concat([head, Buffer.alloc(100)]));
    return i % 500 ? block : Buffer.concat([unsized('1f43b675'), el('e7', Buffer.from([0, 0, (cluster * 500 * step) >> 8 & 255, (cluster * 500 * step) & 255])), block]);
  });
  return Buffer.concat([el('1a45dfa3', Buffer.from('invented')), unsized('18538067'), el('1654ae6b', Buffer.concat(Array(tracks).fill(track))), ...blocks, ...extra]);
}

test('the length of recorded sound is counted here, packet by packet', () => {
  const a = audioSeconds(webm(500));
  assert.equal(a.type, 'audio/webm'); assert.ok(Math.abs(a.seconds - 10) < 1e-9, String(a.seconds));
  assert.equal(audioSeconds(webm(500, { toc: 0x79 })).seconds, 20, 'two frames in a packet');
  assert.equal(audioSeconds(webm(100, { step: 60 })).seconds, 5.96, 'the times on the blocks count when longer than the packets');
  assert.equal(audioSeconds(new Uint8Array(ReadAloud.pcmToWav([new Uint8Array(48000)]))).seconds, 1);
});

test('a recording whose length cannot be established is not sent at all', async () => {
  const wav = () => Buffer.from(ReadAloud.pcmToWav([new Uint8Array(48000)]));
  const lying = wav(); lying.writeUInt32LE(192000 * 2, 28);
  const short = wav(); short.writeUInt32LE(10, 40);
  const bad = {
    'cut file': webm(500).subarray(0, -7), 'not Opus': webm(500, { codec: 'A_VORBIS' }), 'two tracks': webm(500, { tracks: 2 }),
    'unknown element': webm(5, { extra: [el('1941a469', Buffer.alloc(50000))] }), 'no packets': webm(0),
    'other container': Buffer.concat([Buffer.from('OggS'), Buffer.alloc(5000)]), 'plain bytes': Buffer.alloc(5000, 7),
    'byte rate that does not match': lying, 'data size that does not match': short
  };
  for (const [name, bytes] of Object.entries(bad)) assert.equal(audioSeconds(bytes), null, name);
  const w = setup(); await w.allow('audio', 'conversation');
  const r = await w.call('transcribe', { bytes: new Uint8Array(bad['plain bytes']), type: 'audio/webm', seconds: 2 });
  assert.equal(r.error, 'invalid'); assert.equal(w.sent.length, 0); assert.equal(w.money().spent, 0);
});

test('what the window says about the length never lowers the cost', async () => {
  const w = setup(); await w.allow('audio', 'conversation');
  const id = await w.hold('transcribe');
  const r = await w.g.run('transcribe', { holdId: id, bytes: new Uint8Array(webm(3000)), type: 'audio/webm', seconds: 1 });
  assert.equal(r.ok, true, r.detail || r.error);
  await w.g.dispatch('company-task-finish', { id });
  assert.ok(Math.abs(w.money().spent - 0.0045) < 1e-9, String(w.money().spent));
});

test('the emergency stop cancels what is under way and lets nothing else out; only a yes lifts it', async () => {
  const w = setup();
  let arrived; const sent = new Promise(r => { arrived = r; });
  w.net = (url, init) => new Promise((resolve, reject) => { arrived(); init.signal.addEventListener('abort', () => reject(Error('aborted'))); });
  const id = await w.hold('brain-routed');
  const call = w.g.run('brain-routed', { holdId: id, text: 'Why is the sky blue?', settings: { mode: 'anthropic' }, history: [{ role: 'user', content: 'Why is the sky blue?' }] });
  await sent;
  assert.equal((await w.g.dispatch('company-stop')).ok, true);
  assert.equal(w.asked.length, 0, 'stopping asks nothing');
  assert.equal((await call).ok, false);
  await w.g.dispatch('company-task-finish', { id });
  assert.ok(w.money().spent > 0, 'an uncertain request stays charged');
  w.net = null;
  for (const op of ['brain-routed', 'transcribe', 'speak', 'youtube', 'claude', 'vision']) assert.equal((await w.g.dispatch('company-task-start', { use: true, usd: 0.01, ops: [op] })).error, 'stopped', op);
  assert.equal(w.sent.length, 1);
  assert.equal((await w.g.dispatch('company-unstop')).error, 'declined');
  assert.equal(w.asked.at(-1).kind, 'unstop'); assert.equal(question(w.asked.at(-1)).defaultId, 0);
  w.yes = true;
  assert.equal((await w.g.dispatch('company-unstop')).ok, true);
  assert.equal((await w.chat('Why is the sky blue?')).ok, true);
  assert.equal(w.money().settings.paused, true, 'agents stay paused');
});

test('a hold taken before the stop cannot be used after it', async () => {
  const w = setup(), id = await w.hold('brain-routed');
  await w.g.dispatch('company-stop');
  const r = await w.g.run('brain-routed', { holdId: id, text: 'x', settings: { mode: 'anthropic' }, history: [{ role: 'user', content: 'x' }] });
  assert.equal(r.ok, false); assert.equal(w.sent.length, 0);
});

test('saying it is his conversation does not carry agent work past the pause', async () => {
  const w = setup({ keys: { ...KEYS, google: 'invented-google-credential' } }), url = 'https://www.youtube.com/watch?v=abcdefghijk';
  w.g.video(url, 60);
  w.store.dispatch('company-settings', { paused: true });
  const r = await w.call('youtube', { url });
  assert.equal(r.error, 'paused', r.detail); assert.equal(w.sent.length, 0);
  assert.equal((await w.chat('Why is the sky blue?')).ok, true, 'his own chat goes on');
});

const dear = { choices: [{ message: { content: 'An invented answer.' } }], usage: { prompt_tokens: 500000, completion_tokens: 1000, prompt_tokens_details: { cache_write_tokens: 0 } } };
const claudeDear = { ...claude(), usage: { input_tokens: 500000, output_tokens: 1000 } };
const ask = (w, id, text = 'Why is the sky blue?') => w.g.run('brain-routed', { holdId: id, text, settings: { mode: 'anthropic' }, maxTokens: 500, history: [{ role: 'user', content: text }] });

test('a direct reply above the reservation is recorded and holds new ones before the window finishes', async () => {
  const w = setup(); w.raw = claudeDear;
  const id = await w.hold('brain-routed'), r = await ask(w, id);
  assert.equal(r.ok, true, r.detail || r.error); assert.ok(r.result.costUsd > 0.2, String(r.result.costUsd));
  assert.ok(Math.abs(w.money().spent - r.result.costUsd) < 1e-9, 'already charged');
  assert.ok(Math.abs(w.money().overrun - (r.result.costUsd - 0.2)) < 1e-9);
  assert.equal((await w.g.dispatch('company-task-start', { use: true, usd: 0.1, ops: ['brain-routed'] })).error, 'overrun');
  // A late finish charges nothing twice and flags nothing again.
  const before = w.money().overrun;
  await w.g.dispatch('company-task-finish', { id });
  assert.ok(Math.abs(w.money().spent - r.result.costUsd) < 1e-9); assert.equal(w.money().overrun, before);
});

test('the excess survives a process that dies before any finish', async () => {
  const w = setup(); w.raw = claudeDear;
  const r = await ask(w, await w.hold('brain-routed'));
  w.store.close();
  const again = createStore(w.dir), card = again.dispatch('company-get');
  assert.ok(Math.abs(card.spent - r.result.costUsd) < 1e-9); assert.equal(card.why, 'overrun');
  again.close();
});

test('one hold with several operations records the excess once, also when they run together', async () => {
  const w = setup(); w.raw = claudeDear; await w.allow('audio', 'conversation');
  const id = await w.hold(['brain-routed', 'transcribe']);
  const [a, b] = await Promise.all([ask(w, id), w.g.run('transcribe', { holdId: id, bytes: new Uint8Array(webm(3000)), type: 'audio/webm' })]);
  assert.equal(a.ok, true, a.detail || a.error);
  const total = a.result.costUsd + (b.ok ? 0.0045 : 0);
  await w.g.dispatch('company-task-finish', { id });
  assert.ok(Math.abs(w.money().spent - total) < 1e-9, w.money().spent + ' ' + total);
});

test('a reply above a mission reservation stays charged if the window never reports it', async () => {
  const w = setup();
  const made = await w.g.dispatch('core-mission-create', { goal: 'Plan a mountain video', lang: 'en', model: Commander.MODELS[0], budget: 0.5, confirmed: true });
  assert.equal(made.ok, true, made.error);
  const m = made.mission;
  assert.equal(w.store.dispatch('core-mission-save', { mission: { ...m, inFlight: 0.05 } }).ok, true);
  w.store.work.settle({ mission: m.id, token: m.runToken }, 0.4);
  w.store.close();
  const again = createStore(w.dir);
  assert.ok(Math.abs(again.dispatch('company-get').spent - 0.4) < 1e-9, String(again.dispatch('company-get').spent));
  again.close();
});

test('a late report of the same mission reply charges it once', async () => {
  const w = setup();
  const m = (await w.g.dispatch('core-mission-create', { goal: 'Plan a mountain video', lang: 'en', model: Commander.MODELS[0], budget: 0.5, confirmed: true })).mission;
  w.store.dispatch('core-mission-save', { mission: { ...m, inFlight: 0.05 } });
  w.store.work.settle({ mission: m.id, token: m.runToken }, 0.4);
  const saved = w.store.dispatch('core-mission-save', { mission: { ...m, spent: 0.4, inFlight: 0 } });
  assert.equal(saved.ok, true, saved.error);
  assert.ok(Math.abs(w.money().spent - 0.4) < 1e-9, String(w.money().spent));
});

test('a yes given before the latest press of the stop lifts nothing and resumes nothing', async () => {
  let answer, gate = false;
  const w = setup();
  const g = createEgress({ store: () => w.store, privacy: w.privacy, confirm: () => gate ? new Promise(r => { answer = r; }) : Promise.resolve(true), secrets: async () => KEYS,
    makeOps: money => createProviderOps({ loadCredentials: async () => ({ values: KEYS }), ...money }) });
  await g.dispatch('company-stop'); gate = true;
  const lift = g.dispatch('company-unstop');
  await g.dispatch('company-stop'); answer(true);
  assert.equal((await lift).ok, false);
  assert.equal(w.money().stopped, true);
  // Also after a restart, and resuming the agents has the same rule.
  assert.equal(createStore(w.dir).dispatch('company-get').stopped, true);
  const resume = g.dispatch('company-settings', { paused: false });
  await g.dispatch('company-stop'); answer(true);
  assert.equal((await resume).error, 'declined');
  assert.equal(w.money().settings.paused, true);
  const now = g.dispatch('company-unstop'); answer(true);
  assert.equal((await now).ok, true);
  assert.equal(w.money().stopped, false); assert.equal(w.money().settings.paused, true);
});

test('a hold made before a stop stays useless after the stop is lifted', async () => {
  const w = setup(), id = await w.hold('brain-routed');
  await w.g.dispatch('company-stop'); w.yes = true;
  assert.equal((await w.g.dispatch('company-unstop')).ok, true);
  assert.equal((await ask(w, id)).error, 'cancelled'); assert.equal(w.sent.length, 0);
});

test('a yes about one excess does not clear another that arrived while the question was open', async () => {
  let answer;
  const w = setup();
  const g = createEgress({ store: () => w.store, privacy: w.privacy, confirm: () => new Promise(r => { answer = r; }), secrets: async () => KEYS,
    makeOps: money => createProviderOps({ loadCredentials: async () => ({ values: KEYS }), ...money }) });
  w.store.company.ledger.overrun(0.1);
  const first = g.dispatch('company-overrun-ack');
  w.store.company.ledger.overrun(5); answer(true);
  assert.equal((await first).error, 'stale');
  assert.equal(w.money().why, 'overrun');
});

test('OpenAI cache writes are assumed when the provider does not say', () => {
  const I = require('../renderer/intelligence'), usage = u => I.parseUsage('openai', { usage: { completion_tokens: 1, ...u } }).inputTokens;
  assert.equal(usage({ prompt_tokens: 2000 }), 2500);
  assert.equal(usage({ prompt_tokens: 2000, prompt_tokens_details: { cached_tokens: 1000 } }), 2250);
  assert.equal(usage({ prompt_tokens: 2000, prompt_tokens_details: { cache_write_tokens: 0 } }), 2000);
  assert.equal(usage({ prompt_tokens: 1000 }), 1000, 'too short to be cached');
});

// A paid call of a mission or job that is still on the network while something else happens.
async function late(between, o = {}) {
  const w = setup(), m = { ...await mission(w) };
  const b = body(m), reserve = o.reserve || Commander.ceiling(b.model, Buffer.byteLength(JSON.stringify(b)), Commander.ANSWER.agent);
  if (o.first) { // an earlier step, already answered and reported
    assert.equal((await w.g.dispatch('core-mission-save', { mission: { ...m, inFlight: reserve } })).ok, true);
    m.spent = (await w.call('claude', { body: b }, { usd: 0, mission: m.id, runToken: m.runToken })).result.costUsd;
  }
  if (o.first) assert.equal((await w.g.dispatch('core-mission-save', { mission: { ...m, inFlight: 0 } })).ok, true);
  assert.equal((await w.g.dispatch('core-mission-save', { mission: { ...m, inFlight: reserve } })).ok, true);
  let deliver, mark; const sent = new Promise(r => mark = r);
  w.net = async () => { mark(); return new Promise(r => deliver = r); };
  const id = await w.hold('claude', { usd: 0, mission: m.id, runToken: m.runToken });
  const pending = w.g.run('claude', { holdId: id, body: b });
  await sent;
  await between(w, m, reserve);
  deliver(reply(o.usage ? { ...claudeDear, usage: o.usage } : claudeDear));
  const result = await pending;
  assert.equal(result.ok, true, result.error); if (!o.usage) assert.ok(result.result.costUsd > reserve);
  return { w, m, reserve, cost: result.result.costUsd };
}
const near = (a, b, note) => assert.ok(Math.abs(a - b) < 1e-9, (note || '') + ' recorded ' + a + ' expected ' + b);
const close = (w, m) => w.g.dispatch('core-mission-close', { id: m.id, runToken: m.runToken });

test('a late reply of a mission that already ended is charged in full, once', async () => {
  const ends = {
    closed: async (w, m) => assert.equal((await close(w, m)).ok, true),
    recovered: async w => assert.equal((await w.g.dispatch('core-recover')).ok, true),
    'saved as finished': async (w, m) => assert.equal(w.store.dispatch('core-mission-save', { mission: { ...m, status: 'failed', inFlight: 0 } }).ok, true),
    'closed and removed': async (w, m) => { await close(w, m); assert.equal(w.store.dispatch('core-mission-remove', { id: m.id }).ok, true); },
    'closed and stopped': async (w, m) => { await close(w, m); await w.g.dispatch('company-stop'); }
  };
  for (const [name, end] of Object.entries(ends)) {
    const { w, cost } = await late(end);
    near(w.money().spent, cost, name); near(w.money().dailySpent, cost, name);
    assert.equal(w.store.company.ledger.why(), name === 'closed and stopped' ? 'stopped' : 'overrun', name);
  }
});

test('after acknowledging a late excess the amount stays, and survives a restart', async () => {
  const { w, m, cost } = await late(close);
  w.yes = true; assert.equal((await w.g.dispatch('company-overrun-ack')).ok, true);
  near(w.money().spent, cost);
  // The window reporting afterwards changes nothing.
  assert.equal(w.store.dispatch('core-mission-save', { mission: { ...m, spent: cost, inFlight: 0 } }).error, 'state');
  await w.g.dispatch('core-recover');
  w.store.close();
  const again = createStore(w.dir); near(again.dispatch('company-get').spent, cost); again.close();
});

test('a reply that arrives first, then the close, is charged once', async () => {
  const { w, m, cost } = await late(async () => {});
  assert.equal((await close(w, m)).ok, true);
  near(w.money().spent, cost);
});

test('an excess on a still open mission with nothing in flight survives a dead process', async () => {
  const { w, cost } = await late(async (w, m) => assert.equal((await w.g.dispatch('core-mission-save', { mission: { ...m, inFlight: 0 } })).ok, true));
  w.store.close();
  const again = createStore(w.dir); near(again.dispatch('company-get').spent, cost); again.close();
});

test('a late reply of a job that already ended is charged in full, once', async () => {
  for (const end of ['core-recover', 'core-finish']) {
    const w = setup(), model = 'claude-haiku-5-5';
    const job = w.store.dispatch('core-job-create', { agentId: 'designer', task: 'Plan a thumbnail', lang: 'en' }).job;
    const start = await w.g.dispatch('core-start', { id: job.id, provider: 'anthropic', model, confirmed: true });
    let deliver, mark; const sent = new Promise(r => mark = r);
    w.net = async () => { mark(); return new Promise(r => deliver = r); };
    const id = await w.hold('brain', { usd: 0, job: job.id, runToken: start.runToken });
    const pending = w.g.run('brain', { holdId: id, provider: 'anthropic', model, history: [{ role: 'user', content: 'x' }] });
    await sent;
    await w.g.dispatch(end, { id: job.id, runToken: start.runToken, ok: false, error: 'cancelled' });
    deliver(reply({ ...claudeDear, usage: { input_tokens: 500000, output_tokens: 100000 } }));
    const result = await pending;
    assert.equal(result.ok, true, result.detail || result.error);
    near(w.money().spent, result.result.costUsd, end);
    await w.g.dispatch('core-recover'); near(w.money().spent, result.result.costUsd, end);
  }
});

test('when the late excess cannot be written, nothing new is reserved until it is', async () => {
  let real, down = true;
  const { w, cost } = await late(async (w, m) => {
    await close(w, m);
    real = w.store.work.settle;
    w.store.work.settle = (...a) => { if (down) throw new Error('disk full'); return real(...a); };
  });
  assert.equal((await w.g.dispatch('company-task-start', { use: true, usd: 0.01, ops: ['brain'] })).error, 'overrun');
  w.yes = true; assert.equal((await w.g.dispatch('company-overrun-ack')).ok, false);
  down = false;
  assert.equal(w.store.company.ledger.why(), 'overrun');
  near(w.money().spent, cost);
});

// The two cases of the third review, and the rule behind them: whatever the order of reply, end,
// removal and failed write, the ledger holds what was retained or what was really spent, whichever is larger.
const gone = (w, m) => w.g.dispatch('core-mission-remove', { id: m.id });
function failing(w, how) {
  const real = w.store.work.settle; let down = true;
  w.store.work.settle = (...a) => { if (down && how === 'before') throw new Error('disk full'); const r = real(...a); if (down) throw new Error('failed after the commit'); return r; };
  return () => { down = false; w.money(); };
}

test('closing and removing a mission with a larger reservation charges the late reply exactly once', async () => {
  const { w, cost } = await late(async (w, m, reserve) => {
    assert.equal((await close(w, m)).ok, true); assert.equal((await gone(w, m)).ok, true); near(w.money().spent, reserve);
  }, { reserve: 0.3 });
  near(w.money().spent, cost);
});

test('settlement retry after a mission has been fully recovered and removed does not charge it twice', async () => {
  let up;
  const { w, m, cost } = await late(async w => { up = failing(w, 'before'); });
  assert.equal((await w.g.dispatch('core-recover')).ok, true); assert.equal((await gone(w, m)).ok, true);
  near(w.money().spent, cost); up(); near(w.money().spent, cost);
});

test('a mission reply above the estimate is charged once in every order of end, removal and failed write', async () => {
  const ends = { close, recover: w => w.g.dispatch('core-recover'), save: (w, m) => w.store.dispatch('core-mission-save', { mission: { ...m, status: 'failed', inFlight: 0 } }) };
  const usage = { input_tokens: 100000, output_tokens: 1000 }, real = 0.21;
  for (const reserve of [0.07, 0.21, 0.3]) for (const [end, finish] of Object.entries(ends)) for (const remove of [false, true])
    for (const when of ['before the reply', 'after it']) for (const broken of ['', 'before', 'after']) for (const first of [false, true]) {
      const name = [reserve, end, remove ? 'removed' : 'kept', when, 'write fails ' + (broken || 'never'), first ? 'second step' : 'only step'].join(', ');
      const ending = async (w, m) => { assert.equal((await finish(w, m)).ok, true, name); if (remove) assert.equal((await gone(w, m)).ok, true, name); };
      let up = () => {};
      const { w, m, cost } = await late(async (w, m) => { if (broken) up = failing(w, broken); if (when === 'before the reply') await ending(w, m); }, { reserve, usage, first });
      near(cost, real, name);
      if (when === 'after it') await ending(w, m);
      up(); w.money(); await w.g.dispatch('core-recover');
      // Saved as finished with nothing in flight: the window gave the reservation back, so only the real cost stays.
      const expected = (first ? m.spent : 0) + (end === 'save' ? real : Math.max(real, reserve));
      near(w.money().spent, expected, name); near(w.money().dailySpent, expected, name);
      assert.equal(w.money().why, 'overrun', name);
      w.store.close(); const again = createStore(w.dir); near(again.dispatch('company-get').spent, expected, name + ', reopened'); again.close();
    }
});

test('a job reply above the estimate is charged once in every order of end, removal and failed write', async () => {
  const model = 'claude-haiku-5-5';
  for (const end of ['core-recover', 'core-finish']) for (const remove of [false, true]) for (const when of ['before', 'after']) for (const broken of ['', 'before', 'after']) {
    const name = [end, remove ? 'removed' : 'kept', 'ends ' + when + ' the reply', 'write fails ' + (broken || 'never')].join(', '), w = setup();
    const job = w.store.dispatch('core-job-create', { agentId: 'designer', task: 'Plan a thumbnail', lang: 'en' }).job;
    const start = await w.g.dispatch('core-start', { id: job.id, provider: 'anthropic', model, confirmed: true });
    let deliver, mark; const sent = new Promise(r => mark = r);
    w.net = async () => { mark(); return new Promise(r => deliver = r); };
    const id = await w.hold('brain', { usd: 0, job: job.id, runToken: start.runToken });
    const pending = w.g.run('brain', { holdId: id, provider: 'anthropic', model, history: [{ role: 'user', content: 'x' }] });
    await sent;
    const up = broken ? failing(w, broken) : () => {};
    const ending = async () => {
      assert.equal((await w.g.dispatch(end, { id: job.id, runToken: start.runToken, ok: false, error: 'cancelled' })).ok, true, name);
      if (remove) assert.equal((await w.g.dispatch('core-remove', { id: job.id })).ok, true, name);
    };
    if (when === 'before') await ending();
    deliver(reply({ ...claudeDear, usage: { input_tokens: 500000, output_tokens: 100000 } }));
    const r = await pending; assert.equal(r.ok, true, name);
    if (when === 'after') await ending();
    up(); await w.g.dispatch('core-recover');
    near(w.money().spent, r.result.costUsd, name);
    w.store.close(); const again = createStore(w.dir); near(again.dispatch('company-get').spent, r.result.costUsd, name + ', reopened'); again.close();
  }
});
