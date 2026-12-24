const assert = require('assert');
const brain = require('../renderer/brain.js');

(async () => {
  // Demo mode (no key)
  const demo = await brain.callBrain({ provider: 'anthropic', apiKey: '', model: 'x', history: [{ role: 'user', content: 'hello Jarvis' }] });
  assert.strictEqual(demo.demo, true);
  assert.match(demo.text, /demo mode/i);

  // Relevant notes keyword match
  const notes = [
    { path: 'Training/Training.md', text: 'Example Mountain a recorded goal coach plan' },
    { path: 'Money/Money.md', text: 'Klarna Humm credit register' }
  ];
  const rel = brain.relevantNotes(notes, 'how is Example Mountain training going?');
  assert.strictEqual(rel.length, 1);
  assert.strictEqual(rel[0].path, 'Training/Training.md');
  assert.strictEqual(brain.relevantNotes(notes, 'zzz qqq').length, 0);

  // Anthropic request shape (mock fetch)
  let seen;
  const mockAnthropic = async (url, opts) => {
    seen = { url, opts };
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'At your service, User.' }] }) };
  };
  const r1 = await brain.callBrain({ provider: 'anthropic', apiKey: 'test-key', model: 'claude-sonnet-5-6', history: [{ role: 'user', content: 'hi' }], vaultNotes: rel, fetchImpl: mockAnthropic });
  assert.strictEqual(r1.text, 'At your service, User.');
  assert.strictEqual(seen.url, 'https://api.anthropic.com/v1/messages');
  assert.strictEqual(seen.opts.headers['x-api-key'], 'test-key');
  assert.match(JSON.parse(seen.opts.body).system, /private Obsidian vault/);

  // Meta OpenAI-compatible shape (mock fetch)
  const mockMeta = async (url, opts) => {
    seen = { url, opts };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Systems online.' } }] }) };
  };
  const r2 = await brain.callBrain({ provider: 'meta', apiKey: 'k2', model: 'muse-spark-1.3', history: [{ role: 'user', content: 'hi' }], fetchImpl: mockMeta });
  assert.strictEqual(r2.text, 'Systems online.');
  assert.strictEqual(seen.url, 'https://api.meta.ai/v1/chat/completions');
  assert.strictEqual(seen.opts.headers.authorization, 'Bearer k2');

  // Error surfaces clearly
  const mockErr = async () => ({ ok: false, status: 401, json: async () => ({ error: { message: 'bad key' } }) });
  await assert.rejects(
    brain.callBrain({ provider: 'openai', apiKey: 'bad', model: 'gpt-5-mini', history: [], fetchImpl: mockErr }),
    /ChatGPT rejected that key \(401\)/
  );

  // Router: Auto picks per task
  const allKeys = { mode: 'auto', keys: { meta: 'm', anthropic: 'a', openai: 'o' }, models: {} };
  assert.strictEqual(brain.chooseBrain('write code for my app', allKeys).provider, 'anthropic');
  assert.strictEqual(brain.chooseBrain('review this and find the bug', allKeys).provider, 'openai');
  // v0.18 cheap-first: personal/trivial -> cheapest brain (Luna),
  // protecting small credits; Claude only for reasoning/writing/code.
  assert.strictEqual(brain.chooseBrain('how is my Example Mountain training?', allKeys).provider, 'openai');
  assert.strictEqual(brain.chooseBrain('how is my Example Mountain training?', allKeys).model, 'gpt-6-luna');
  assert.strictEqual(brain.chooseBrain('hello', allKeys).model, 'gpt-6-luna');
  assert.strictEqual(brain.chooseBrain('why should I buy the PC?', allKeys).provider, 'anthropic');
  // Manual override beats Auto
  assert.strictEqual(brain.chooseBrain('write code', { ...allKeys, mode: 'openai' }).provider, 'openai');
  // Fallback when chosen brain has no key
  const noClaude = { mode: 'auto', keys: { meta: 'm', anthropic: '', openai: 'o' }, models: {} };
  const fb = brain.chooseBrain('write code for my app', noClaude);
  assert.strictEqual(fb.provider, 'openai');
  assert.match(fb.reason, /fallback/);
  // No keys at all -> demo
  assert.strictEqual(brain.chooseBrain('hi', { mode: 'auto', keys: {}, models: {} }).demo, true);
  // Routed call labels the brain
  const routed = await brain.callBrainRouted({
    text: 'review this plan', settings: allKeys,
    history: [{ role: 'user', content: 'review this plan' }],
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Reviewed.' } }] }) })
  });
  assert.strictEqual(routed.brain.label, 'ChatGPT');
  assert.strictEqual(routed.text, 'Reviewed.');

  // Shared memory: profile+decisions always, relevant journal included
  const memNotes = [
    { path: 'Memory/profile.md', text: 'Synthetic profile: sample librarian in Example City' },
    { path: 'Memory/decisions.md', text: 'Approval gates exact total' },
    { path: 'Memory/journal/2026-12-20.md', text: 'Example note records a sample writing exercise' },
    { path: 'Money/Money.md', text: 'Klarna Humm' }
  ];
  const ctx = brain.memoryContext(memNotes, 'what about the test video hook?');
  assert.deepStrictEqual(ctx.map(n => n.path),
    ['Memory/profile.md', 'Memory/decisions.md', 'Memory/journal/2026-12-20.md']);
  // Fact extraction + journal entry format
  const facts = brain.extractFacts('Remember I prefer morning training. The weather is nice. Decidi filmar amanhã.');
  assert.strictEqual(facts.length, 2);
  const entry = brain.journalEntry({ dateISO: '2026-12-20', time: '23:30', user: 'hi', assistant: 'hello User', brainLabel: 'Muse', facts });
  assert.match(entry, /## 23:30 · Muse/);
  assert.match(entry, /- Facts: Remember I prefer morning training/);

  // Vision brain choice: Anthropic first, cost downgrades, key normalisation
  const visKeys = { keys: { anthropic: 'sk-ant-visiontest123456', openai: 'sk-visiontest123456789' }, models: {} };
  assert.deepStrictEqual(brain.chooseVisionBrain(visKeys),
    { provider: 'anthropic', model: 'claude-sonnet-5-6', label: 'Claude', demo: false });
  assert.strictEqual(brain.chooseVisionBrain(
    { ...visKeys, models: { anthropic: 'claude-opus-4-5' } }).model, 'claude-sonnet-5-6');
  assert.strictEqual(brain.chooseVisionBrain(
    { ...visKeys, models: { anthropic: 'claude-haiku-4-5' } }).model, 'claude-haiku-5-5');
  const openaiOnly = { keys: { openai: 'sk-visiontest123456789' }, models: {} };
  assert.strictEqual(brain.chooseVisionBrain(openaiOnly).provider, 'openai');
  assert.strictEqual(brain.chooseVisionBrain(openaiOnly).model, 'gpt-6.1-terra');
  assert.strictEqual(brain.chooseVisionBrain(
    { ...openaiOnly, models: { openai: 'gpt-6.2-sol' } }).model, 'gpt-6.1-terra');
  assert.strictEqual(brain.chooseVisionBrain(
    { ...openaiOnly, models: { openai: 'gpt-6-luna' } }).model, 'gpt-6-luna');
  // Keys pasted in the wrong field are normalised before choosing
  assert.strictEqual(brain.chooseVisionBrain(
    { keys: { openai: 'sk-ant-visiontest123456' }, models: {} }).provider, 'anthropic');
  assert.strictEqual(brain.chooseVisionBrain(
    { keys: { anthropic: 'sk-visiontest123456789' }, models: {} }).provider, 'openai');
  // Meta key alone / no keys -> demo (no Meta vision route)
  assert.deepStrictEqual(brain.chooseVisionBrain({ keys: { meta: 'm' }, models: {} }),
    { provider: null, model: null, label: 'Demo', demo: true });

  // Vision: Anthropic payload shape (mock fetch)
  const tinyPng = 'iVBORw0KGgo=';
  const visAnthropic = await brain.callVision({
    settings: { ...visKeys, models: { anthropic: 'claude-opus-4-5' } },
    imageBase64: tinyPng, mediaType: 'image/png', prompt: 'What is this?',
    fetchImpl: async (url, opts) => {
      seen = { url, opts };
      return { ok: true, status: 200, json: async () => ({
        content: [{ type: 'text', text: 'A small test image.' }],
        usage: { input_tokens: 1000, output_tokens: 100 } }) };
    }
  });
  assert.strictEqual(visAnthropic.text, 'A small test image.');
  assert.strictEqual(visAnthropic.demo, false);
  assert.strictEqual(visAnthropic.brain.provider, 'anthropic');
  assert.strictEqual(visAnthropic.brain.model, 'claude-sonnet-5-6');
  assert.deepStrictEqual(visAnthropic.usage, { inputTokens: 1000, outputTokens: 100 });
  assert.ok(Math.abs(visAnthropic.costUsd - 0.003) < 1e-9); // Sonnet 5.6 $2/$10
  assert.strictEqual(seen.url, 'https://api.anthropic.com/v1/messages');
  assert.strictEqual(seen.opts.headers['x-api-key'], 'sk-ant-visiontest123456');
  const anthBody = JSON.parse(seen.opts.body);
  assert.strictEqual(anthBody.model, 'claude-sonnet-5-6');
  assert.match(anthBody.system, /only what is visibly present/);
  assert.match(anthBody.system, /facial recognition/);
  assert.deepStrictEqual(anthBody.messages[0].content[0],
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: tinyPng } });
  assert.deepStrictEqual(anthBody.messages[0].content[1], { type: 'text', text: 'What is this?' });

  // Vision: OpenAI payload shape, Sol downgraded to Terra (mock fetch)
  const visOpenai = await brain.callVision({
    settings: { ...openaiOnly, models: { openai: 'gpt-6.2-sol' } },
    imageBase64: tinyPng, mediaType: 'image/webp',
    fetchImpl: async (url, opts) => {
      seen = { url, opts };
      return { ok: true, status: 200, json: async () => ({
        choices: [{ message: { content: 'A webp test image.' } }],
        usage: { prompt_tokens: 2000, completion_tokens: 50 } }) };
    }
  });
  assert.strictEqual(visOpenai.text, 'A webp test image.');
  assert.strictEqual(visOpenai.brain.model, 'gpt-6.1-terra');
  assert.deepStrictEqual(visOpenai.usage, { inputTokens: 2000, outputTokens: 50 });
  assert.ok(visOpenai.costUsd > 0);
  assert.strictEqual(seen.url, 'https://api.openai.com/v1/chat/completions');
  assert.strictEqual(seen.opts.headers.authorization, 'Bearer sk-visiontest123456789');
  const oaiBody = JSON.parse(seen.opts.body);
  assert.strictEqual(oaiBody.model, 'gpt-6.1-terra');
  assert.match(oaiBody.messages[0].content, /guess anyone's identity/);
  assert.deepStrictEqual(oaiBody.messages[1].content[1],
    { type: 'image_url', image_url: { url: 'data:image/webp;base64,' + tinyPng } });
  assert.strictEqual(oaiBody.messages[1].content[0].type, 'text');

  // Vision demo: honest, fetch never called
  let visFetched = false;
  const visDemo = await brain.callVision({
    settings: { keys: {}, models: {} }, imageBase64: tinyPng, mediaType: 'image/jpeg',
    fetchImpl: async () => { visFetched = true; throw new Error('must not fetch'); }
  });
  assert.strictEqual(visDemo.demo, true);
  assert.match(visDemo.text, /cannot see the image yet/);
  assert.strictEqual(visFetched, false);

  // Vision validation: media type, empty, bad base64, size cap
  await assert.rejects(brain.callVision({ settings: visKeys, imageBase64: tinyPng, mediaType: 'image/gif' }),
    e => e.status === 400 && /PNG, JPEG or WebP/.test(e.message));
  await assert.rejects(brain.callVision({ settings: visKeys, imageBase64: '', mediaType: 'image/png' }),
    e => e.status === 400 && /No image data/.test(e.message));
  await assert.rejects(brain.callVision({ settings: visKeys, imageBase64: '!!!not-base64!!!', mediaType: 'image/png' }),
    e => e.status === 400 && /not valid base64/.test(e.message));
  await assert.rejects(brain.callVision({ settings: visKeys,
      imageBase64: 'A'.repeat(brain.VISION_MAX_BASE64_CHARS + 4), mediaType: 'image/png' }),
    e => e.status === 400 && /too large/.test(e.message));

  // Vision provider error: status carried, key never leaks into message
  const visErr = await brain.callVision({
    settings: openaiOnly, imageBase64: tinyPng, mediaType: 'image/png',
    fetchImpl: async () => ({ ok: false, status: 500,
      json: async () => ({ error: { message: 'failed for sk-visiontest123456789 badly', code: 'server_error' } }) })
  }).then(() => null, e => e);
  assert.strictEqual(visErr.status, 500);
  assert.strictEqual(visErr.code, 'server_error');
  assert.ok(!visErr.message.includes('sk-visiontest123456789'), 'key leaked: ' + visErr.message);

  // Redaction: JWT / PEM / URL userinfo / cloud keys / bare token
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturepart';
  assert.ok(!brain.redactSecrets('auth ' + jwt).includes('eyJ'));
  assert.ok(!brain.redactSecrets(
    '-----BEGIN PRIVATE KEY-----\nabc123\n-----END PRIVATE KEY-----')
    .includes('abc123'));
  assert.ok(!brain.redactSecrets('https://user:pass123@example.com/x')
    .includes('pass123'));
  assert.ok(!brain.redactSecrets('key AKIAIOSFODNN7EXAMPLE end')
    .includes('AKIA'));
  assert.ok(!brain.redactSecrets('token abcdef1234567890')
    .includes('abcdef1234567890'));
  console.log('brain.test.js: all tests passed');
})().catch(e => { console.error(e); process.exit(1); });
