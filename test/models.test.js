'use strict';
const assert = require('assert');
const B = require('../renderer/brain.js');
(async () => {
  // defaults current + cheap, deprecated migrated
  assert.strictEqual(B.PROVIDERS.openai.models[0], 'gpt-6-luna');
  assert.strictEqual(B.normalizeModel('openai', 'gpt-5-mini'), 'gpt-6-luna');
  assert.strictEqual(B.normalizeModel('openai', 'gpt-4o'), 'gpt-6-luna');
  assert.strictEqual(B.normalizeModel('openai', 'gpt-6.1-terra'), 'gpt-6.1-terra');
  assert.deepStrictEqual(B.modelFallbacks('openai', 'gpt-5-mini'),
    ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol']);
  // saved deprecated model never reaches API
  let c = B.chooseBrain('hey', { mode: 'openai', keys: { openai: 'sk-x'.padEnd(30, 'a') }, models: { openai: 'gpt-5-mini' } });
  assert.strictEqual(c.model, 'gpt-6-luna');
  // no fake Muse claim without a Meta key
  assert.deepStrictEqual(B.connectedBrains({ keys: { openai: 'sk-x'.padEnd(30, 'a') } }), ['openai']);
  assert.deepStrictEqual(B.connectedBrains({ keys: {} }), []);
  assert.deepStrictEqual(B.connectedBrains({ keys: { meta: 'sk-x'.padEnd(30, 'a') } }), ['openai']);
  // 404 deprecated -> retry next model, report modelUsed
  const seen = [];
  const mock = async (url, opts) => {
    const body = JSON.parse(opts.body); seen.push(body.model);
    if (body.model === 'gpt-6-luna')
      return { ok: false, status: 404, json: async () => ({ error: { code: 'model_not_found', message: "The model 'gpt-6-luna' has been deprecated" } }) };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'hello Leo' } }] }) };
  };
  const r = await B.callBrain({ provider: 'openai', apiKey: 'k', model: 'gpt-6-luna', history: [{ role: 'user', content: 'hey' }], fetchImpl: mock });
  assert.deepStrictEqual(seen, ['gpt-6-luna', 'gpt-6.1-terra']);
  assert.strictEqual(r.text, 'hello Leo');
  assert.strictEqual(r.modelUsed, 'gpt-6.1-terra');
  assert.strictEqual(r.fellBackFrom, 'gpt-6-luna');
  // 401 does NOT retry other models
  let calls = 0;
  const mock401 = async () => { calls++; return { ok: false, status: 401, json: async () => ({ error: { message: 'bad key' } }) }; };
  await assert.rejects(B.callBrain({ provider: 'openai', apiKey: 'k', model: 'gpt-6-luna', history: [], fetchImpl: mock401 }), /401/);
  assert.strictEqual(calls, 1);
  console.log('models.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
