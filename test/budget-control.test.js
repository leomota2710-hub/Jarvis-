'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const M = require('../mnemonic-store');
const { createProviderOps } = require('../provider-ops');
const { createCredentialStore } = require('../credentials');
const crypto = require('node:crypto');

function fixture(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-budget-'));
  try { return fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('zero daily or monthly limits block paid reservations, even with confirmation', () => fixture(dir => {
  const s = M.createStore(dir), c = (...a) => s.dispatch(...a);
  try {
    assert.equal(c('company-get').blocked, true);
    assert.equal(c('company-task-start', { use: true, usd: 0.01, confirmed: true, over: true }).error, 'blocked');
    c('company-settings', { ceiling: 1, dailyCeiling: 0 });
    assert.equal(c('company-task-start', { use: true, usd: 0.01, confirmed: true, over: true }).error, 'blocked');
    c('company-settings', { ceiling: 0, dailyCeiling: 1 });
    assert.equal(c('company-task-start', { use: true, usd: 0.01, confirmed: true, over: true }).error, 'blocked');
    assert.equal(c('company-get').spent, 0);
  } finally { s.close(); }
}));

test('invalid limits are refused and unreadable limits fail closed', () => fixture(dir => {
  let s = M.createStore(dir), c = (...a) => s.dispatch(...a);
  try {
    for (const bad of [-1, NaN, '1', 1001, null]) {
      assert.equal(c('company-settings', { ceiling: bad }).error, 'invalid');
      assert.equal(c('company-settings', { dailyCeiling: bad }).error, 'invalid');
    }
    c('company-settings', { ceiling: 2, dailyCeiling: 2 });
    assert.equal(c('company-task-start', { use: true, usd: 0.01 }).ok, true);
  } finally { s.close(); }
  const file = path.join(dir, 'mnemosyne', 'memory-v1.sqlite');
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  db.prepare('UPDATE company_settings SET data=? WHERE id=1').run(JSON.stringify({ ceiling: 'nope', dailyCeiling: 2 }));
  db.close();
  s = M.createStore(dir); c = (...a) => s.dispatch(...a);
  try {
    const got = c('company-get');
    assert.equal(got.ok, true);
    assert.equal(got.limitsOk, false);
    assert.equal(got.blocked, true);
    assert.equal(c('company-task-start', { use: true, usd: 0.01, confirmed: true, over: true }).error, 'blocked');
  } finally { s.close(); }
  const broken = new DatabaseSync(file);
  broken.prepare('UPDATE company_settings SET data=? WHERE id=1').run('{');
  broken.close();
  s = M.createStore(dir); c = (...a) => s.dispatch(...a);
  try {
    assert.equal(c('company-get').ok, false);
    assert.equal(c('company-task-start', { use: true, usd: 0.01, confirmed: true, over: true }).ok, false);
    assert.equal(c('company-get').ok, false);
  } finally { s.close(); }
}));

test('pending reservations count, and two starts cannot both pass a tight limit', () => fixture(dir => {
  const s = M.createStore(dir), c = (...a) => s.dispatch(...a);
  try {
    c('company-settings', { ceiling: 0.1, dailyCeiling: 0.1 });
    const first = c('company-task-start', { use: true, usd: 0.06 });
    assert.equal(first.ok, true);
    assert.ok(c('company-get').spent >= 0.06);
    assert.equal(c('company-task-start', { use: true, usd: 0.06 }).error, 'ceiling');
    assert.equal(c('company-task-finish', { id: first.id, cost: 0.06 }).ok, true);
  } finally { s.close(); }
}));

test('two processes cannot reserve past the daily ceiling', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-budget-'));
  try {
    const s = M.createStore(dir); s.dispatch('company-settings', { ceiling: 10, dailyCeiling: 0.1 }); s.close();
    const { spawn } = require('node:child_process'), store = require.resolve('../company-store'), file = path.join(dir, 'mnemosyne', 'memory-v1.sqlite');
    const run = () => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['-e', 'const {DatabaseSync}=require("node:sqlite");const {createCompany}=require(process.argv[1]);const db=new DatabaseSync(process.argv[2]);db.exec("PRAGMA busy_timeout=3000");const c=createCompany(db,s=>s,{allowed:()=>true,projects:()=>[]});const r=c.dispatch("company-task-start",{use:true,usd:0.06});db.close();process.stdout.write(JSON.stringify(r));', store, file]);
      let out = '', err = ''; child.stdout.on('data', d => out += d); child.stderr.on('data', d => err += d); child.on('error', reject);
      child.on('close', code => code ? reject(Error(err || ('child ' + code))) : resolve(JSON.parse(out)));
    });
    const results = await Promise.all([run(), run()]);
    assert.equal(results.filter(r => r.ok).length, 1);
    const again = M.createStore(dir);
    try { assert.ok(again.dispatch('company-get').dailySpent <= 0.1); } finally { again.close(); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('day and month counters follow the local calendar', () => fixture(dir => {
  let now = new Date(2026, 11, 31, 23, 30);
  const s = M.createStore(dir, () => now), c = (...a) => s.dispatch(...a);
  try {
    c('company-settings', { ceiling: 1, dailyCeiling: 0.2 });
    const hold = c('company-task-start', { use: true, usd: 0.15 });
    assert.equal(hold.ok, true);
    assert.equal(c('company-task-finish', { id: hold.id, cost: 0.15 }).ok, true);
    assert.equal(c('company-task-start', { use: true, usd: 0.1 }).error, 'ceiling');
    now = new Date(2027, 0, 1, 0, 30);
    assert.equal(c('company-get').dailySpent, 0);
    assert.equal(c('company-get').spent, 0);
    assert.equal(c('company-task-start', { use: true, usd: 0.1 }).ok, true);
  } finally { s.close(); }
}));

test('the main process refuses a paid call when the limit is blocked', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-budget-'));
  const key = crypto.randomBytes(32);
  const store = createCredentialStore({
    isEncryptionAvailable: () => true,
    encryptString: text => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); const data = Buffer.concat([c.update(text), c.final()]); return Buffer.concat([iv, c.getAuthTag(), data]); },
    decryptString: bytes => { const d = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12)); d.setAuthTag(bytes.subarray(12, 28)); return Buffer.concat([d.update(bytes.subarray(28)), d.final()]).toString(); }
  }, dir);
  await store.save({ anthropic: 'sk-ant-fictional-budget-key-01', openai: 'sk-fictional-budget-openai-key-01' });
  let called = 0;
  const ops = createProviderOps({
    loadCredentials: () => store.load(),
    holdOpen: () => ({ ok: true }),
    holdUse: () => ({ ok: true, usd: 1 }),
    spendRoom: () => ({ ok: true, left: 0, blocked: true }),
    fetchImpl: async () => { called++; return { ok: true, status: 200, json: async () => ({}) }; }
  });
  try {
    const denied = await ops.run('brain', { holdId: 'hold', provider: 'anthropic', model: 'claude-sonnet-5-6', history: [{ role: 'user', content: 'hello' }] });
    assert.equal(denied.error, 'blocked');
    assert.equal(called, 0);
    const live = await ops.run('realtime-open', { model: 'gpt-realtime-2.1-mini', voice: 'cedar', instructions: 'hello', approved: true, over: true });
    assert.equal(live.error, 'blocked');
    assert.equal(called, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('paid live voice stays closed because an automatic reply or transcript can charge before the budget is checked', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-budget-'));
  const key = crypto.randomBytes(32);
  const store = createCredentialStore({
    isEncryptionAvailable: () => true,
    encryptString: text => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); const data = Buffer.concat([c.update(text), c.final()]); return Buffer.concat([iv, c.getAuthTag(), data]); },
    decryptString: bytes => { const d = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12)); d.setAuthTag(bytes.subarray(12, 28)); return Buffer.concat([d.update(bytes.subarray(28)), d.final()]).toString(); }
  }, dir);
  await store.save({ openai: 'sk-fictional-budget-openai-key-01' });
  const calls = [];
  const ops = createProviderOps({
    loadCredentials: () => store.load(),
    holdOpen: () => ({ ok: true }),
    holdUse: () => ({ ok: true, usd: 1 }),
    spendRoom: () => ({ ok: true, left: 5, blocked: false }),
    fetchImpl: async (url) => { calls.push(String(url)); return { ok: true, status: 200, json: async () => ({ value: 'ephemeral-fictional-secret' }) }; }
  });
  try {
    const semantic = require('../renderer/realtime').buildSessionConfig({ instructions: 'You are Jarvis.' });
    const server = require('../renderer/realtime').buildSessionConfig({ instructions: 'You are Jarvis.', vad: 'server' });
    assert.equal(semantic.audio.input.turn_detection.create_response, true);
    assert.equal(server.audio.input.turn_detection.create_response, true);
    assert.equal(semantic.audio.input.transcription.model, 'gpt-transcribe');
    const opened = await ops.run('realtime-open', { model: 'gpt-realtime-2.1-mini', voice: 'cedar', instructions: 'hello', approved: true });
    assert.equal(opened.ok, false);
    assert.equal(opened.error, 'unavailable');
    assert.equal(calls.length, 0);
    assert.equal(JSON.stringify(opened).includes('ephemeral-fictional-secret'), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('live voice rechecks the budget before the answer and before the next reply', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-budget-'));
  const key = crypto.randomBytes(32);
  const store = createCredentialStore({
    isEncryptionAvailable: () => true,
    encryptString: text => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); const data = Buffer.concat([c.update(text), c.final()]); return Buffer.concat([iv, c.getAuthTag(), data]); },
    decryptString: bytes => { const d = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12)); d.setAuthTag(bytes.subarray(12, 28)); return Buffer.concat([d.update(bytes.subarray(28)), d.final()]).toString(); }
  }, dir);
  await store.save({ openai: 'sk-fictional-budget-openai-key-01' });
  let room = { ok: true, left: 5, blocked: false };
  const calls = [];
  const ops = createProviderOps({
    loadCredentials: () => store.load(),
    holdOpen: () => ({ ok: true }),
    holdUse: () => ({ ok: true, usd: 1 }),
    spendRoom: () => room,
    fetchImpl: async (url) => {
      calls.push(String(url));
      if (String(url).includes('client_secrets')) return { ok: true, status: 200, json: async () => ({ value: 'ephemeral-fictional-secret' }) };
      return { ok: true, status: 200, text: async () => 'v=0 mocked-answer' };
    }
  });
  try {
    const opened = await ops.run('realtime-open', { model: 'gpt-realtime-2.1-mini', voice: 'cedar', instructions: 'hello', approved: true });
    assert.equal(opened.error, 'unavailable');
    assert.equal(calls.length, 0);
    room = { ok: true, left: 0, blocked: true };
    const blocked = await ops.run('realtime-open', { model: 'gpt-realtime-2.1-mini', voice: 'cedar', instructions: 'hello', approved: true, over: true });
    assert.equal(blocked.error, 'blocked');
    assert.equal(calls.length, 0);
    const answered = await ops.run('realtime-answer', { id: 'missing', sdp: 'v=0 offer' });
    assert.equal(answered.ok, false);
    assert.equal(calls.length, 0);
    const next = await ops.run('realtime-ready', { id: 'missing' });
    assert.equal(next.ok, false);
    assert.equal(calls.length, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
