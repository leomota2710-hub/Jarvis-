const assert = require('assert');
const brain = require('../renderer/brain.js');

(async () => {
  // Demo mode (no key)
  const demo = await brain.callBrain({ provider: 'anthropic', apiKey: '', model: 'x', history: [{ role: 'user', content: 'hello Jarvis' }] });
  assert.strictEqual(demo.demo, true);
  assert.match(demo.text, /demo mode/i);

  // Relevant notes keyword match
  const notes = [
    { path: 'Training/Training.md', text: 'Mont Blanc September 2027 coach plan' },
    { path: 'Money/Money.md', text: 'Klarna Humm credit register' }
  ];
  const rel = brain.relevantNotes(notes, 'how is Mont Blanc training going?');
  assert.strictEqual(rel.length, 1);
  assert.strictEqual(rel[0].path, 'Training/Training.md');
  assert.strictEqual(brain.relevantNotes(notes, 'zzz qqq').length, 0);

  // Anthropic request shape (mock fetch)
  let seen;
  const mockAnthropic = async (url, opts) => {
    seen = { url, opts };
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'At your service, Leo.' }] }) };
  };
  const r1 = await brain.callBrain({ provider: 'anthropic', apiKey: 'test-key', model: 'claude-sonnet-4-5', history: [{ role: 'user', content: 'hi' }], vaultNotes: rel, fetchImpl: mockAnthropic });
  assert.strictEqual(r1.text, 'At your service, Leo.');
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
  assert.strictEqual(brain.chooseBrain('how is my Mont Blanc training?', allKeys).provider, 'openai');
  assert.strictEqual(brain.chooseBrain('how is my Mont Blanc training?', allKeys).model, 'gpt-6-luna');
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
    { path: 'Memory/profile.md', text: 'Leo chef Galway Mont Blanc' },
    { path: 'Memory/decisions.md', text: 'Approval gates exact total' },
    { path: 'Memory/journal/2026-12-20.md', text: 'Leo filmed test video hook pobre' },
    { path: 'Money/Money.md', text: 'Klarna Humm' }
  ];
  const ctx = brain.memoryContext(memNotes, 'what about the test video hook?');
  assert.deepStrictEqual(ctx.map(n => n.path),
    ['Memory/profile.md', 'Memory/decisions.md', 'Memory/journal/2026-12-20.md']);
  // Fact extraction + journal entry format
  const facts = brain.extractFacts('Remember I prefer morning training. The weather is nice. Decidi filmar amanhã.');
  assert.strictEqual(facts.length, 2);
  const entry = brain.journalEntry({ dateISO: '2026-12-20', time: '23:30', user: 'hi', assistant: 'hello Leo', brainLabel: 'Muse', facts });
  assert.match(entry, /## 23:30 · Muse/);
  assert.match(entry, /- Facts: Remember I prefer morning training/);

  console.log('brain.test.js: all tests passed');
})().catch(e => { console.error(e); process.exit(1); });
