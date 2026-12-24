'use strict';
const assert = require('assert');
const B = require('../renderer/brain.js');
(async () => {
  // defaults current + cheap, deprecated migrated
  assert.strictEqual(B.PROVIDERS.openai.models[0], 'gpt-6-luna');
  assert.strictEqual(B.normalizeModel('openai', 'gpt-5-mini'), 'gpt-6-luna');
  assert.strictEqual(B.normalizeModel('openai', 'gpt-4o'), 'gpt-6-luna');
  assert.strictEqual(B.normalizeModel('openai', 'gpt-6.1-terra'), 'gpt-6.1-terra');
  // v0.18: fallback never upgrades price (no silent Opus/Sol)
  assert.deepStrictEqual(B.modelFallbacks('openai', 'gpt-5-mini'), ['gpt-6-luna']);
  // v0.26.1: retired Sonnet 4.5 / deprecated Opus 4.5 saved ids
  // migrate to same-tier successors, never reach the API
  assert.strictEqual(B.normalizeModel('anthropic', 'claude-sonnet-4-5'), 'claude-sonnet-5-6');
  assert.strictEqual(B.normalizeModel('anthropic', 'claude-opus-4-5'), 'claude-opus-5-6');
  assert.strictEqual(B.normalizeModel('anthropic', 'claude-haiku-4-5'), 'claude-haiku-5-5');
  assert.strictEqual(B.normalizeModel('anthropic', 'claude-sonnet-4-5-20250929'), 'claude-sonnet-5-6');
  assert.strictEqual(B.normalizeModel('anthropic', 'claude-opus-4-5-20251101'), 'claude-opus-5-6');
  assert.strictEqual(B.normalizeModel('anthropic', 'claude-haiku-4-5-20251001'), 'claude-haiku-5-5');
  assert.deepStrictEqual(B.modelFallbacks('anthropic', 'claude-opus-5-6'),
    ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5']);
  assert.deepStrictEqual(B.modelFallbacks('anthropic', 'claude-sonnet-4-5'),
    ['claude-sonnet-5-6', 'claude-haiku-5-5']);
  // saved deprecated model never reaches API
  let c = B.chooseBrain('hey', { mode: 'openai', keys: { openai: 'sk-x'.padEnd(30, 'a') }, models: { openai: 'gpt-5-mini' } });
  assert.strictEqual(c.model, 'gpt-6-luna');
  // no fake Muse claim without a Meta key
  assert.deepStrictEqual(B.connectedBrains({ keys: { openai: 'sk-x'.padEnd(30, 'a') } }), ['openai']);
  assert.deepStrictEqual(B.connectedBrains({ keys: {} }), []);
  assert.deepStrictEqual(B.connectedBrains({ keys: { meta: 'sk-x'.padEnd(30, 'a') } }), ['openai']);
  // 404 on cheapest model -> error surfaces, NEVER retries pricier
  const seen = [];
  const mock = async (url, opts) => {
    const body = JSON.parse(opts.body); seen.push(body.model);
    return { ok: false, status: 404, json: async () => ({ error: { code: 'model_not_found', message: "The model 'gpt-6-luna' has been deprecated" } }) };
  };
  await assert.rejects(B.callBrain({ provider: 'openai', apiKey: 'k', model: 'gpt-6-luna', history: [{ role: 'user', content: 'hey' }], fetchImpl: mock }), /deprecated/);
  assert.deepStrictEqual(seen, ['gpt-6-luna']);
  // 404 on Sonnet -> falls DOWN to Haiku, reports modelUsed
  const seen2 = [];
  const mock2 = async (url, opts) => {
    const body = JSON.parse(opts.body); seen2.push(body.model);
    if (body.model === 'claude-sonnet-5-6')
      return { ok: false, status: 404, json: async () => ({ error: { code: 'model_not_found', message: 'deprecated' } }) };
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'hello User' }] }) };
  };
  const r = await B.callBrain({ provider: 'anthropic', apiKey: 'k', model: 'claude-sonnet-4-5', history: [{ role: 'user', content: 'hey' }], fetchImpl: mock2 });
  assert.deepStrictEqual(seen2, ['claude-sonnet-5-6', 'claude-haiku-5-5']);
  assert.strictEqual(r.text, 'hello User');
  assert.strictEqual(r.modelUsed, 'claude-haiku-5-5');
  assert.strictEqual(r.fellBackFrom, 'claude-sonnet-4-5');
  // Thinking shares max_tokens with the answer, so it gets its own room.
  for (const [model, maxTokens, content] of [
    ['claude-sonnet-5-6', 1024, [{type:'thinking',thinking:'private'},{type:'text',text:'Partial'}]],
    ['claude-opus-5-6', 700, [{type:'thinking',thinking:'private'}]]
  ]) {
    let count = 0;
    const partial = await B.callBrain({provider:'anthropic',apiKey:'k',model,
      maxTokens,strictModel:true,replyLanguage:'pt-BR',history:[{role:'user',content:'olá'}],
      fetchImpl:async(url,opts)=>{
        count++;
        const body=JSON.parse(opts.body);
        assert.strictEqual(body.model,model);
        assert.strictEqual(body.max_tokens,maxTokens+3072);
        assert.deepStrictEqual(body.thinking,{type:'adaptive'});
        assert.deepStrictEqual(body.output_config,{effort:'low'});
        return {ok:true,json:async()=>({content,stop_reason:'max_tokens',usage:{input_tokens:1000,output_tokens:maxTokens}})};
      }});
    assert.strictEqual(count,1);
    assert.strictEqual(partial.truncated,true);
    assert.match(partial.text,/limite de tokens/);
    assert.doesNotMatch(partial.text,/private/);
    assert.strictEqual(partial.usage.outputTokens,maxTokens);
    assert(partial.costUsd>0);
  }
  const done=await B.callBrain({provider:'anthropic',apiKey:'k',model:'claude-sonnet-5-6',
    history:[{role:'user',content:'hi'}],fetchImpl:async()=>({ok:true,json:async()=>({content:[{type:'text',text:'Complete answer'}],stop_reason:'end_turn',usage:{input_tokens:1000,output_tokens:100}})})});
  assert.strictEqual(done.text,'Complete answer');
  assert.strictEqual(done.truncated,false);
  assert.strictEqual(done.costUsd,0.003);
  // A refusal is explained, never shown as "(empty reply)" or partial text.
  const refused=await B.callBrain({provider:'anthropic',apiKey:'k',model:'claude-haiku-4-5',replyLanguage:'pt-BR',
    history:[{role:'user',content:'oi'}],fetchImpl:async(url,o)=>{assert.deepStrictEqual(JSON.parse(o.body).output_config,{effort:'low'});
      return {ok:true,json:async()=>({content:[{type:'text',text:'Parcial'}],stop_reason:'refusal',usage:{input_tokens:10,output_tokens:1}})};}});
  assert.strictEqual(refused.refused,true);
  assert.match(refused.text,/recusou este pedido/);assert.doesNotMatch(refused.text,/Parcial|empty/);
  // 401 does NOT retry other models
  let calls = 0;
  const mock401 = async () => { calls++; return { ok: false, status: 401, json: async () => ({ error: { message: 'bad key' } }) }; };
  await assert.rejects(B.callBrain({ provider: 'openai', apiKey: 'k', model: 'gpt-6-luna', history: [], fetchImpl: mock401 }), /401/);
  assert.strictEqual(calls, 1);
  console.log('models.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
