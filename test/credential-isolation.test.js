'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createCredentialStore } = require('../credentials');
const { migrateCredentials, residueOf, stripSecrets } = require('../credential-migrate');
const { createProviderOps } = require('../provider-ops');
const M = require('../mnemonic-store');

const FAKE = {
  meta: 'meta-fictional-key-0000000001',
  anthropic: 'sk-ant-fictional-key-00000001',
  openai: 'sk-fictional-openai-key-000001',
  google: 'google-fictional-key-00000001',
  garmin: 'garmin-fictional-key-0000001'
};

function fakeStorage() {
  const key = crypto.randomBytes(32);
  return {
    isEncryptionAvailable: () => true,
    encryptString: text => {
      const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([c.update(text), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), data]);
    },
    decryptString: bytes => {
      const d = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
      d.setAuthTag(bytes.subarray(12, 28));
      return Buffer.concat([d.update(bytes.subarray(28)), d.final()]).toString();
    }
  };
}

test('credential status and provider replies never include the saved secret', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const store = createCredentialStore(fakeStorage(), dir);
  await store.save(FAKE);
  const loaded = await store.load();
  const status = { ok: true, configured: require('../provider-ops').configured(loaded.values) };
  const text = JSON.stringify(status);
  for (const value of Object.values(FAKE)) assert.equal(text.includes(value), false);
  assert.deepEqual(status.configured, { meta: true, anthropic: true, openai: true, google: true, garmin: true });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('migration keeps unrelated settings and deletes residue only after the vault confirms it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const store = createCredentialStore(fakeStorage(), dir);
  const raw = { mode: 'auto', speakReplies: true, keys: { openai: FAKE.openai }, googleKey: FAKE.google, garminKey: FAKE.garmin, apiKey: '' };
  const residue = residueOf(raw);
  await assert.rejects(() => migrateCredentials({ load: async () => { throw Error('vault closed'); }, save: async () => {} }, residue), /vault closed/);
  assert.equal(raw.keys.openai, FAKE.openai);
  const moved = await migrateCredentials(store, residue);
  assert.equal(moved.ok, true);
  const saved = await store.load();
  assert.equal(saved.values.openai, FAKE.openai);
  assert.equal(saved.values.google, FAKE.google);
  const cleaned = stripSecrets(raw);
  assert.equal(cleaned.speakReplies, true);
  assert.equal(cleaned.mode, 'auto');
  assert.equal(cleaned.keys, undefined);
  assert.equal(cleaned.googleKey, undefined);
  assert.equal(JSON.stringify(moved).includes(FAKE.openai), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('paid provider calls need an open spend hold, and mocked chat still answers', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const creds = createCredentialStore(fakeStorage(), dir);
  await creds.save(FAKE);
  const memory = M.createStore(dir);
  memory.dispatch('company-settings', { ceiling: 5, dailyCeiling: 5 });
  const seen = [];
  const ops = createProviderOps({
    loadCredentials: () => creds.load(),
    holdOpen: id => memory.dispatch('company-task-open', { id }),
    holdUse: (id, op, usd) => memory.dispatch('company-task-use', { id, op, usd }),
    spendRoom: () => ({ ok: true, left: 5 }),
    fetchImpl: async (url, init) => {
      seen.push({ url: String(url), auth: init.headers.authorization || init.headers['x-api-key'] || '' });
      return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'mocked reply' }], usage: { input_tokens: 3, output_tokens: 2 }, choices: [{ message: { content: 'mocked reply' } }] }) };
    }
  });
  try {
    const denied = await ops.run('brain', { provider: 'anthropic', model: 'claude-sonnet-5-6', history: [{ role: 'user', content: 'hello' }] });
    assert.equal(denied.error, 'spend');
    assert.equal(seen.length, 0);
    const hold = memory.dispatch('company-task-start', { use: true, usd: 0.01, ops: ['brain'] });
    assert.equal(hold.ok, true);
    const answered = await ops.run('brain', { holdId: hold.id, provider: 'anthropic', model: 'claude-sonnet-5-6', history: [{ role: 'user', content: 'hello' }] });
    assert.equal(answered.ok, true);
    assert.equal(answered.result.text, 'mocked reply');
    assert.equal(JSON.stringify(answered).includes(FAKE.anthropic), false);
    assert.equal(seen[0].url, 'https://api.anthropic.com/v1/messages');
    assert.equal(seen[0].auth, FAKE.anthropic);
    const unknown = await ops.run('fetch', { url: 'https://example.com' });
    assert.equal(unknown.error, 'invalid');
    memory.dispatch('company-task-finish', { id: hold.id, cost: 0.01 });
    const reused = await ops.run('brain', { holdId: hold.id, provider: 'anthropic', model: 'claude-sonnet-5-6', history: [{ role: 'user', content: 'again' }] });
    assert.equal(reused.error, 'spend');
  } finally { memory.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('one open reservation authorizes only its operation, once, and a zero mission hold cannot buy another call', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const creds = createCredentialStore(fakeStorage(), dir);
  await creds.save(FAKE);
  const memory = M.createStore(dir);
  memory.dispatch('company-settings', { ceiling: 5, dailyCeiling: 5 });
  let calls = 0;
  const ops = createProviderOps({
    loadCredentials: () => creds.load(),
    holdOpen: id => memory.dispatch('company-task-open', { id }),
    holdUse: (id, op, usd) => memory.dispatch('company-task-use', { id, op, usd }),
    spendRoom: () => ({ ok: true, left: 5, blocked: false }),
    fetchImpl: async () => {
      calls++;
      return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'mocked reply' }], usage: { input_tokens: 3, output_tokens: 2 } }) };
    }
  });
  try {
    const unbound = memory.dispatch('company-task-start', { use: true, usd: 0.01 });
    assert.equal(unbound.ok, true);
    const loose = await ops.run('brain', { holdId: unbound.id, provider: 'anthropic', model: 'claude-sonnet-5-6', history: [{ role: 'user', content: 'hello' }] });
    assert.equal(loose.error, 'spend');
    assert.equal(calls, 0);
    const hold = memory.dispatch('company-task-start', { use: true, usd: 0.01, ops: ['brain'] });
    assert.equal(hold.ok, true);
    const first = await ops.run('brain', { holdId: hold.id, provider: 'anthropic', model: 'claude-sonnet-5-6', history: [{ role: 'user', content: 'hello' }] });
    assert.equal(first.ok, true);
    assert.equal(calls, 1);
    const again = await ops.run('brain', { holdId: hold.id, provider: 'anthropic', model: 'claude-sonnet-5-6', history: [{ role: 'user', content: 'again' }] });
    assert.equal(again.error, 'spend');
    const other = await ops.run('speak', { holdId: hold.id, text: 'Hello Sir.', voice: 'cedar' });
    assert.equal(other.error, 'spend');
    assert.equal(calls, 1);
    const dear = memory.dispatch('company-task-start', { use: true, usd: 0.01, ops: ['brain'] });
    const over = await ops.run('brain', { holdId: dear.id, usd: 0.05, provider: 'anthropic', model: 'claude-sonnet-5-6', history: [{ role: 'user', content: 'costly' }] });
    assert.equal(over.error, 'spend');
    assert.equal(calls, 1);
    const mission = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['claude'] });
    assert.equal(mission.ok, false);
    assert.equal(mission.error, 'spend');
    const spoken = await ops.run('speak', { holdId: mission.id, text: 'Hello Sir.', voice: 'cedar' });
    assert.equal(spoken.error, 'spend');
    assert.equal(calls, 1);
    const kept = await ops.run('claude', { holdId: mission.id, body: { model: 'claude-sonnet-5-6', max_tokens: 16, messages: [{ role: 'user', content: 'hello' }] } });
    assert.equal(kept.error, 'spend');
    assert.equal(calls, 1);
  } finally { memory.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('mocked Garmin, Google and live-voice opening stay in the main process', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const creds = createCredentialStore(fakeStorage(), dir);
  await creds.save(FAKE);
  const calls = [];
  const ops = createProviderOps({
    loadCredentials: () => creds.load(),
    holdOpen: () => ({ ok: true }),
    holdUse: () => ({ ok: true, usd: 1 }),
    spendRoom: () => ({ ok: true, left: null, blocked: false }),
    fetchImpl: async (url, init) => {
      calls.push(String(url));
      const href = String(url);
      if (href.includes('personal-api-key/token')) return { ok: true, status: 200, text: async () => 'garmin-access-token-fictional' };
      if (href.includes('garmin.com')) return { ok: true, status: 200, text: async () => '[]', json: async () => [] };
      if (href.includes('generativelanguage.googleapis.com')) return { ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"speech":"","scenes":"a room"}' }] } }], usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2, promptTokensDetails: [{ modality: 'VIDEO', tokenCount: 4 }] } }) };
      if (href.includes('realtime/client_secrets')) return { ok: true, status: 200, json: async () => ({ value: 'ephemeral-fictional-secret' }) };
      if (href.includes('realtime/calls')) {
        assert.equal(init.headers.authorization, 'Bearer ephemeral-fictional-secret');
        return { ok: true, status: 200, text: async () => 'v=0 mocked-answer' };
      }
      return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
    }
  });
  try {
    const health = await ops.run('garmin-health', { performance: false });
    assert.equal(health.ok, true);
    assert.equal(JSON.stringify(health).includes(FAKE.garmin), false);
    assert.equal(JSON.stringify(health).includes('garmin-access-token-fictional'), false);
    const hold = 'hold-youtube';
    const watched = await ops.run('youtube', { holdId: hold, url: 'https://www.youtube.com/watch?v=fictional', seconds: 12, lang: 'en' });
    assert.equal(watched.ok, true);
    assert.equal(JSON.stringify(watched).includes(FAKE.google), false);
    const refused = await ops.run('realtime-open', { model: 'gpt-realtime-2.1-mini', voice: 'cedar', instructions: 'hello' });
    assert.equal(refused.error, 'approval');
    const opened = await ops.run('realtime-open', { model: 'gpt-realtime-2.1-mini', voice: 'cedar', instructions: 'hello', approved: true });
    assert.equal(opened.ok, false);
    assert.equal(opened.error, 'unavailable');
    assert.equal(JSON.stringify(opened).includes('ephemeral-fictional-secret'), false);
    assert.equal(calls.some(url => url.includes('realtime/')), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a provider error is returned without the key', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const creds = createCredentialStore(fakeStorage(), dir);
  await creds.save(FAKE);
  const ops = createProviderOps({
    loadCredentials: () => creds.load(),
    holdOpen: () => ({ ok: true }),
    holdUse: () => ({ ok: true, usd: 1 }),
    spendRoom: () => ({ ok: true, left: 5, blocked: false }),
    fetchImpl: async () => { throw new Error('upstream failed for ' + FAKE.openai); }
  });
  try {
    const result = await ops.run('transcribe', { holdId: 'hold', bytes: new Uint8Array([1, 2, 3]), type: 'audio/wav' });
    assert.equal(result.ok, false);
    assert.equal(JSON.stringify(result).includes(FAKE.openai), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('mocked voice, vision and Garmin runs stay in the main process', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const creds = createCredentialStore(fakeStorage(), dir);
  await creds.save(FAKE);
  const { fakeVoice } = require('./helpers/fake-voice');
  const voice = fakeVoice();
  const ops = createProviderOps({
    loadCredentials: () => creds.load(),
    holdOpen: () => ({ ok: true }),
    holdUse: () => ({ ok: true, usd: 1 }),
    spendRoom: () => ({ ok: true, left: 5, blocked: false }),
    fetchImpl: async (url, init) => {
      const href = String(url);
      if (href.includes('realtime/client_secrets')) return voice.fetchImpl(url, init);
      if (href.includes('personal-api-key/token')) return { ok: true, status: 200, text: async () => 'garmin-access-token-fictional' };
      if (href.includes('activitylist-service')) return { ok: true, status: 200, text: async () => '[]' };
      if (href.includes('download-service/files/activity/')) return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
      if (href.includes('api.anthropic.com')) return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'a small picture' }], usage: { input_tokens: 4, output_tokens: 3 } }) };
      return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
    },
    WebSocketImpl: voice.WebSocketImpl
  });
  try {
    const spoken = await ops.run('speak', { holdId: 'hold', text: 'Hello Sir.', voice: 'cedar' });
    assert.equal(spoken.ok, true);
    assert.equal(JSON.stringify(spoken).includes(FAKE.openai), false);
    assert.equal(JSON.stringify(spoken).includes('ek_test'), false);
    assert.equal(voice.seen.auth, 'Bearer ' + FAKE.openai);
    const seen = await ops.run('vision', { holdId: 'hold', settings: { models: { anthropic: 'claude-sonnet-5-6' } }, imageBase64: 'iVBORw0KGgo=', mediaType: 'image/png', prompt: 'What is this?' });
    assert.equal(seen.ok, true);
    assert.equal(JSON.stringify(seen).includes(FAKE.anthropic), false);
    const runs = await ops.run('garmin-runs', {});
    assert.equal(runs.ok, true);
    assert.equal(JSON.stringify(runs).includes(FAKE.garmin), false);
    assert.equal(JSON.stringify(runs).includes('garmin-access-token-fictional'), false);
    const file = await ops.run('garmin-run-file', { id: runs.result.id, activityId: '42' });
    assert.equal(file.ok, true);
    assert.equal(JSON.stringify(file).includes('garmin-access-token-fictional'), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a zero hold authorizes a paid call only for a running mission or job that already reserved it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const creds = createCredentialStore(fakeStorage(), dir);
  await creds.save(FAKE);
  const memory = M.createStore(dir);
  const Commander = require('../renderer/commander');
  const Brain = require('../renderer/brain');
  memory.dispatch('company-settings', { ceiling: 5, dailyCeiling: 5 });
  let calls = 0;
  const ops = createProviderOps({
    loadCredentials: () => creds.load(),
    holdOpen: id => memory.dispatch('company-task-open', { id }),
    holdUse: (id, op, usd) => memory.dispatch('company-task-use', { id, op, usd }),
    spendRoom: () => ({ ok: true, left: 5, blocked: false }),
    fetchImpl: async () => {
      calls++;
      return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'mocked reply' }], usage: { input_tokens: 3, output_tokens: 2 }, choices: [{ message: { content: 'mocked reply' } }] }) };
    }
  });
  try {
    const loose = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['claude'] });
    assert.equal(loose.ok, false);
    const invented = await ops.run('claude', { holdId: loose.id, body: { model: 'claude-sonnet-5-6', max_tokens: 16, messages: [{ role: 'user', content: 'hello' }] } });
    assert.equal(invented.error, 'spend');
    assert.equal(calls, 0);
    const model = 'claude-sonnet-5-6';
    const made = memory.dispatch('core-mission-create', { goal: 'Write a short fictional script', to: 'writer', lang: 'en', model, budget: Commander.budgetsFor(model)[0], confirmed: true });
    assert.equal(made.ok, true);
    assert.equal(made.mission.status, 'running');
    const early = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['claude'], mission: made.mission.id, runToken: made.mission.runToken });
    assert.equal(early.ok, false);
    assert.equal(memory.dispatch('core-mission-save', { mission: { ...made.mission, inFlight: 0.05 } }).ok, true);
    const wrong = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['claude'], mission: made.mission.id, runToken: 'not-the-run' });
    assert.equal(wrong.ok, false);
    const bound = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['claude'], mission: made.mission.id, runToken: made.mission.runToken });
    assert.equal(bound.ok, true);
    const paid = await ops.run('claude', { holdId: bound.id, body: { model, max_tokens: 16, messages: [{ role: 'user', content: 'hello' }] } });
    assert.equal(paid.ok, true);
    assert.equal(calls, 1);
    const job = memory.dispatch('core-job-create', { agentId: 'editor', task: 'Plan a fictional video', lang: 'en' }).job;
    assert.equal(memory.dispatch('core-mission-save', { mission: { ...made.mission, status: 'done', inFlight: 0, spent: 0.01 } }).ok, true);
    const provider = 'openai', jobModel = Brain.PROVIDERS.openai.models[0];
    const started = memory.dispatch('core-start', { id: job.id, provider, model: jobModel, confirmed: true });
    assert.equal(started.ok, true);
    const jobHold = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['brain'], job: job.id, runToken: started.runToken });
    assert.equal(jobHold.ok, true);
    const brain = await ops.run('brain', { holdId: jobHold.id, provider, model: jobModel, history: [{ role: 'user', content: 'hello' }] });
    assert.equal(brain.ok, true);
    assert.equal(calls, 2);
    const forged = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['brain'], job: job.id, runToken: 'not-the-run' });
    assert.equal(forged.ok, false);
    assert.equal(calls, 2);
  } finally { memory.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the same effective reservation cannot authorize two calls', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const creds = createCredentialStore(fakeStorage(), dir);
  await creds.save(FAKE);
  const memory = M.createStore(dir);
  const Commander = require('../renderer/commander');
  const Brain = require('../renderer/brain');
  memory.dispatch('company-settings', { ceiling: 5, dailyCeiling: 5 });
  let calls = 0;
  const ops = createProviderOps({
    loadCredentials: () => creds.load(),
    holdOpen: id => memory.dispatch('company-task-open', { id }),
    holdUse: (id, op, usd) => memory.dispatch('company-task-use', { id, op, usd }),
    spendRoom: () => ({ ok: true, left: 5, blocked: false }),
    fetchImpl: async () => {
      calls++;
      return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'mocked reply' }], usage: { input_tokens: 3, output_tokens: 2 }, choices: [{ message: { content: 'mocked reply' } }] }) };
    }
  });
  try {
    const model = 'claude-sonnet-5-6';
    const made = memory.dispatch('core-mission-create', { goal: 'Write a short fictional script', to: 'writer', lang: 'en', model, budget: Commander.budgetsFor(model)[0], confirmed: true });
    assert.equal(made.ok, true);
    assert.equal(memory.dispatch('core-mission-save', { mission: { ...made.mission, inFlight: 0.05 } }).ok, true);
    const first = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['claude'], mission: made.mission.id, runToken: made.mission.runToken });
    const second = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['claude'], mission: made.mission.id, runToken: made.mission.runToken });
    assert.equal(first.ok, true);
    const paid = await ops.run('claude', { holdId: first.id, body: { model, max_tokens: 16, messages: [{ role: 'user', content: 'hello' }] } });
    assert.equal(paid.ok, true);
    assert.equal(calls, 1);
    if (second.ok) {
      const again = await ops.run('claude', { holdId: second.id, body: { model, max_tokens: 16, messages: [{ role: 'user', content: 'hello' }] } });
      assert.equal(again.ok, false);
    } else assert.equal(second.error, 'spend');
    assert.equal(calls, 1);
    assert.equal(memory.dispatch('core-mission-save', { mission: { ...made.mission, inFlight: 0, spent: 0.01 } }).ok, true);
    assert.equal(memory.dispatch('core-mission-save', { mission: { ...made.mission, inFlight: 0.05, spent: 0.01 } }).ok, true);
    const next = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['claude'], mission: made.mission.id, runToken: made.mission.runToken });
    assert.equal(next.ok, true);
    const step = await ops.run('claude', { holdId: next.id, body: { model, max_tokens: 16, messages: [{ role: 'user', content: 'hello' }] } });
    assert.equal(step.ok, true);
    assert.equal(calls, 2);
    assert.equal(memory.dispatch('core-mission-save', { mission: { ...made.mission, status: 'done', inFlight: 0, spent: 0.02 } }).ok, true);
    const job = memory.dispatch('core-job-create', { agentId: 'editor', task: 'Plan a fictional video', lang: 'en' }).job;
    const provider = 'openai', jobModel = Brain.PROVIDERS.openai.models[0];
    const started = memory.dispatch('core-start', { id: job.id, provider, model: jobModel, confirmed: true });
    assert.equal(started.ok, true);
    const jobFirst = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['brain'], job: job.id, runToken: started.runToken });
    const jobSecond = memory.dispatch('company-task-start', { use: true, usd: 0, confirmed: true, ops: ['brain'], job: job.id, runToken: started.runToken });
    assert.equal(jobFirst.ok, true);
    const brain = await ops.run('brain', { holdId: jobFirst.id, provider, model: jobModel, history: [{ role: 'user', content: 'hello' }] });
    assert.equal(brain.ok, true);
    assert.equal(calls, 3);
    if (jobSecond.ok) {
      const again = await ops.run('brain', { holdId: jobSecond.id, provider, model: jobModel, history: [{ role: 'user', content: 'hello' }] });
      assert.equal(again.ok, false);
    } else assert.equal(jobSecond.error, 'spend');
    assert.equal(calls, 3);
  } finally { memory.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a vault value and a different local value are both kept until he chooses', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const store = createCredentialStore(fakeStorage(), dir);
  await store.save({ ...FAKE, openai: 'sk-fictional-openai-vault-0001' });
  const residue = { openai: 'sk-fictional-openai-local-0001' };
  const moved = await migrateCredentials(store, residue);
  assert.equal(moved.ok, false);
  assert.equal(moved.error, 'conflict');
  assert.deepEqual(moved.conflicts, ['openai']);
  assert.equal(JSON.stringify(moved).includes('sk-fictional-openai-vault-0001'), false);
  assert.equal(JSON.stringify(moved).includes('sk-fictional-openai-local-0001'), false);
  const kept = await store.load();
  assert.equal(kept.values.openai, 'sk-fictional-openai-vault-0001');
  assert.equal(residue.openai, 'sk-fictional-openai-local-0001');
  const vault = await require('../credential-migrate').resolveCredentialConflict(store, residue, { openai: 'vault' });
  assert.equal(vault.ok, true);
  assert.equal((await store.load()).values.openai, 'sk-fictional-openai-vault-0001');
  const local = await require('../credential-migrate').resolveCredentialConflict(store, residue, { openai: 'local' });
  assert.equal(local.ok, true);
  assert.equal((await store.load()).values.openai, 'sk-fictional-openai-local-0001');
  assert.equal(JSON.stringify(local).includes('sk-fictional-openai-local-0001'), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('resolving one conflict still migrates and confirms a second key that exists only locally', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-cred-'));
  const store = createCredentialStore(fakeStorage(), dir);
  await store.save({ ...FAKE, openai: 'sk-fictional-openai-vault-0001', anthropic: '' });
  const residue = { openai: 'sk-fictional-openai-local-0001', anthropic: 'sk-ant-fictional-local-only-0001' };
  const moved = await migrateCredentials(store, residue);
  assert.equal(moved.error, 'conflict');
  const resolved = await require('../credential-migrate').resolveCredentialConflict(store, residue, { openai: 'vault' });
  const saved = await store.load();
  assert.equal(resolved.ok, true);
  assert.equal(saved.values.openai, 'sk-fictional-openai-vault-0001');
  assert.equal(saved.values.anthropic, 'sk-ant-fictional-local-only-0001');
  assert.equal(JSON.stringify(resolved).includes('sk-ant-fictional-local-only-0001'), false);
  assert.equal(JSON.stringify(resolved).includes('sk-fictional-openai-local-0001'), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a failed vault write keeps the residue and does not report the secret', async () => {
  const residue = { openai: FAKE.openai, google: FAKE.google };
  const raw = { mode: 'auto', keys: { openai: FAKE.openai }, googleKey: FAKE.google, speakReplies: true };
  await assert.rejects(() => migrateCredentials({
    load: async () => ({ exists: false, values: {} }),
    save: async () => { throw Error('disk full'); }
  }, residue), /disk full/);
  assert.equal(raw.keys.openai, FAKE.openai);
  assert.equal(raw.googleKey, FAKE.google);
  assert.equal(raw.speakReplies, true);
});

test('renderer sources no longer read saved credential values', () => {
  const app = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8');
  const main = fs.readFileSync(path.join(__dirname, '../main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(__dirname, '../preload.js'), 'utf8');
  assert.equal(main.includes('return { ok: true, exists, values }'), false);
  assert.match(main, /credentialStatus/);
  assert.match(main, /ipcMain\.handle\('credentials:load'[\s\S]{0,180}isOurSender/);
  assert.match(main, /ipcMain\.handle\('credentials:save'[\s\S]{0,180}isOurSender/);
  assert.match(main, /ipcMain\.handle\('credentials:migrate'[\s\S]{0,180}isOurSender/);
  assert.match(main, /ipcMain\.handle\('provider:do'[\s\S]{0,220}isOurSender/);
  assert.match(main, /credentialsBlocked/);
  assert.equal(app.includes('result.values'), false);
  assert.equal(app.includes("apiKey: key"), false);
  assert.match(app, /providerCall\('brain-routed'/);
  assert.match(app, /company-task-finish',\{id:start\.id,cost:0\}/);
  const ask = app.slice(app.indexOf('async function ask('), app.indexOf('\nlet typingTimer'));
  assert.match(ask, /selected\.demo\s*\?\s*JarvisBrain\.callBrainRouted/);
  assert.match(ask, /holdId: hold\.id/);
  const speak = app.slice(app.indexOf('async function speak('), app.indexOf('async function ask('));
  assert.match(speak, /providerCall\('speak'/);
  assert.match(speak, /holdId: paid\.id/);
  assert.equal(speak.includes('holdId: hold.id'), false);
  assert.match(speak, /room==='blocked'/);
  assert.match(speak, /noteBlockedVoice\(\)/);
  assert.equal(speak.includes('speakSystem('), false);
  assert.match(preload, /provider: \(op, payload\) => ipcRenderer\.invoke\('provider:do', op, payload\)/);
  assert.equal(preload.includes('provider:do'), true);
  assert.equal(/ipcRenderer\.invoke\('fetch'/.test(preload), false);
});
