const assert = require('assert');
const I = require('../renderer/intelligence.js');
const brain = require('../renderer/brain.js');

// Retrieval: excerpt around deep match, not note start
const longNote = { path: 'Memory/journal/2026-12-21.md',
  text: 'filler '.repeat(400) + 'Example project delivery in Demo City ' + 'more '.repeat(200) };
const ctx = I.buildContext([
  { path: 'Memory/profile.md', text: 'Synthetic profile: sample librarian in Example City' },
  { path: 'Memory/briefing.md', text: 'Example event tomorrow 10:15' },
  { path: 'Memory/agents.md', text: '- Builder: [working] v0.18' },
  { path: 'Memory/chatgpt/Objetivos.md', text: '# Objetivos\nExample Mountain' },
  longNote,
  { path: 'Templates/x.md', text: 'Example project template' }
], 'when is Example project delivery?');
assert.ok(ctx.notes.some(n => n.kind === 'profile'));
assert.ok(ctx.notes.some(n => n.kind === 'briefing'));
assert.ok(ctx.notes.some(n => n.kind === 'agents'));
assert.ok(ctx.notes.some(n => n.kind === 'index'));
const matched = ctx.notes.find(n => n.path.includes('journal'));
assert.ok(matched && matched.text.includes('Example project delivery'), 'deep excerpt');
assert.ok(!ctx.notes.some(n => n.path.startsWith('Templates/')));
assert.ok(ctx.chars <= 22000, 'context cap');
assert.match(ctx.label, /context: \d+ notes/);
// PT accent-insensitive retrieval
const pt = I.buildContext([{ path: 'Saude.md', text: 'Treinamento para o Example Mountain' }],
  'como esta o treinamento?');
assert.ok(pt.notes.some(n => n.path === 'Saude.md'));
// Cap respected with huge notes
const huge = I.buildContext(Array.from({ length: 30 }, (_, i) =>
  ({ path: 'Memory/n' + i + '.md', text: 'example mountain '.repeat(2000) })), 'example mountain');
assert.ok(huge.chars <= 22000);

// Classification + routing (cheap first)
assert.strictEqual(I.classifyTask('hello'), 'trivial');
assert.strictEqual(I.classifyTask('obrigado'), 'trivial');
assert.strictEqual(I.classifyTask('write code for my app'), 'code');
assert.strictEqual(I.classifyTask('why should I buy the PC now?'), 'reasoning');
assert.strictEqual(I.classifyTask('how is my sleep and training?'), 'personal');
const keys = { anthropic: 'a', openai: 'o', meta: '' };
assert.deepStrictEqual(
  (({ provider, model }) => ({ provider, model }))(I.routeTask('hello', keys, {}, 'auto')),
  { provider: 'openai', model: 'gpt-6-luna' });
assert.strictEqual(I.routeTask('write a video hook', keys, {}, 'auto').provider, 'anthropic');
assert.strictEqual(I.routeTask('write a video hook', keys, {}, 'auto').model, 'claude-sonnet-5-6');
assert.strictEqual(I.routeTask('how is training?', { anthropic: 'a' }, {}, 'auto').model,
  'claude-haiku-5-5', 'no ChatGPT key -> Haiku, not Sonnet');
assert.strictEqual(I.routeTask('hello', keys, { anthropic: 'claude-opus-5-6' }, 'anthropic').model,
  'claude-opus-5-6', 'manual override respected');
assert.strictEqual(I.routeTask('hello', {}, {}, 'auto'), null);

// Cost
assert.strictEqual(I.parseUsage('anthropic',
  { usage: { input_tokens: 1000, output_tokens: 500 } }).inputTokens, 1000);
assert.strictEqual(I.parseUsage('openai',
  { usage: { prompt_tokens: 10, completion_tokens: 5 } }).outputTokens, 5);
assert.ok(Math.abs(I.costFor('gpt-6-luna',
  { inputTokens: 1e5, outputTokens: 1e5 }) - 0.06) < 1e-9);
assert.strictEqual(I.costFor('muse-spark-1.3', { inputTokens: 1, outputTokens: 1 }), null,
  'unknown price stays unknown');
const million = { inputTokens: 1e6, outputTokens: 1e6 };
assert.strictEqual(I.costFor('gpt-6.1-terra', million), 9.5, 'above 272K the long rate');
assert.strictEqual(I.costFor('gpt-6.2-sol', million), 19);
assert.strictEqual(I.costFor('gpt-6-luna', million), 0.95);
assert.ok(Math.abs(I.costFor('gpt-6.1-terra', { inputTokens: 272000, outputTokens: 0 }) - 0.272) < 1e-9, 'the limit itself is the short rate');
assert.strictEqual(I.costFor('claude-haiku-5-5', million), 3, 'long-prompt rate');
assert.ok(Math.abs(I.costFor('claude-haiku-5-5', { inputTokens: 1e5, outputTokens: 1e5 }) - 0.06) < 1e-9);
assert.match(I.formatCost(0.0042), /est\./);
assert.ok(I.estimateMessageCost('gpt-6-luna', 14000, 4000) <
  I.estimateMessageCost('claude-sonnet-5-6', 14000, 4000));

// History trim + summary redaction
const hist = Array.from({ length: 40 }, (_, i) =>
  ({ role: i % 2 ? 'assistant' : 'user', content: 'turn ' + i + ' ' + 'x'.repeat(500) }));
assert.ok(I.trimHistory(hist, 24, 24000).length <= 24);
const summary = I.summariseTurns([
  { role: 'user', content: 'my api key is sk-ant-1234567890abcdef please remember' },
  { role: 'assistant', content: 'Done, pushed v0.18' }
], '2026-12-22');
assert.ok(!summary.includes('sk-ant-1234'), 'secret redacted in summary');
assert.match(summary, /Conversation summary/);

// Local intents
assert.strictEqual(I.detectLocalIntent('what do you remember about Example project?').type, 'remember');
assert.strictEqual(I.detectLocalIntent('What do you remember about me?').arg, 'me');
assert.strictEqual(I.detectLocalIntent('What do you remember about me and my work?').arg, 'me and my work');
assert.strictEqual(I.detectLocalIntent('What do you know about the invented cedar ledger?').arg, 'the invented cedar ledger');
assert.strictEqual(I.detectLocalIntent('o que sabes sobre o Example Mountain?'), null);
assert.strictEqual(I.detectLocalIntent('O que você lembra sobre o Example Mountain?').type, 'remember');
assert.strictEqual(I.detectLocalIntent('O que voce sabe sobre o Example Mountain?'), null);
assert.strictEqual(I.detectLocalIntent('Você se lembra de o Example Mountain?').type, 'remember');
assert.strictEqual(I.detectLocalIntent('Jarvis, o que você lembra sobre o Example Mountain?').type, 'remember');
assert.strictEqual(I.detectLocalIntent('O que você sabe sobre o cata-vento de papel inventado?'), null);
assert.strictEqual(I.detectLocalIntent('Você se lembra de me avisar amanhã?'), null);
assert.strictEqual(I.detectLocalIntent('Você se lembra de enviar o arquivo amanhã?'), null);
assert.strictEqual(I.detectLocalIntent('Você se lembra de molhar a samambaia inventada amanhã?'), null);
assert.strictEqual(I.detectLocalIntent('Você se lembra de não enviar o arquivo amanhã?'), null);
assert.strictEqual(I.detectLocalIntent('Você se lembra do celular inventado?').arg, 'celular inventado');
assert.strictEqual(I.detectLocalIntent('O que você lembra de César?').arg, 'César');
assert.strictEqual(I.detectLocalIntent('O que você lembra sobre o Example Mountain nas minhas notas?').arg, 'o Example Mountain');
assert.strictEqual(I.detectLocalIntent('O que você sabe sobre alocação na memória RAM?'), null);
assert.strictEqual(I.detectLocalIntent('O que você sabe sobre música nas notas musicais?'), null);
assert.strictEqual(I.detectLocalIntent('Jarvis, sync memory'), null);
assert.strictEqual(I.detectLocalIntent('Jarvis, open projects'), null);
assert.strictEqual(I.detectLocalIntent('sync memory').type, 'sync');
assert.strictEqual(I.detectLocalIntent('sincroniza a memória').type, 'sync');
assert.strictEqual(I.detectLocalIntent("today's briefing").type, 'briefing');
assert.strictEqual(I.detectLocalIntent('how much have we spent?').type, 'cost');
assert.strictEqual(I.detectLocalIntent('open projects').arg, 'projects');
assert.strictEqual(I.detectLocalIntent('abre projetos').arg, 'projects');
assert.strictEqual(I.detectLocalIntent('tell me a story about a dragon'), null);
const ans = I.rememberAnswer([{ path: 'Memory/profile.md', text: 'Synthetic profile: sample librarian' },
  { path: 'Projects/Example.md', text: 'Example project delivery 7 May' }],
  'Example project delivery', 'en');
assert.match(ans, /7 May/);
assert.match(I.rememberAnswer([], 'zzz', 'en'), /found nothing/);

// Brain integration: rules+date injected, usage returned
(async () => {
  let seen;
  const r = await brain.callBrainRouted({
    text: 'hello', settings: { mode: 'auto', keys, models: {} },
    history: [{ role: 'user', content: 'hello' }],
    vaultNotes: ctx.notes, contextMeta: ctx,
    fetchImpl: async (url, opts) => { seen = { url, opts };
      return { ok: true, status: 200, json: async () => ({
        choices: [{ message: { content: 'Sir.' } }],
        usage: { prompt_tokens: 2000, completion_tokens: 100 } }) }; }
  });
  assert.strictEqual(r.brain.provider, 'openai');
  assert.strictEqual(r.brain.model, 'gpt-6-luna');
  assert.strictEqual(r.usage.inputTokens, 2500, 'unreported cache writes are assumed');
  assert.ok(r.costUsd > 0 && r.costUsd < 0.001);
  const body = JSON.parse(seen.opts.body);
  assert.match(body.messages[0].content, /goals recorded in private memory/);
  assert.match(body.messages[0].content, /Now: /);
  assert.match(body.messages[0].content, /exact total/);
  console.log('intelligence.test.js: all tests passed');
})().catch(e => { console.error(e); process.exit(1); });

// Senior Dev regressions (v0.18 review)
assert.deepStrictEqual(brain.modelFallbacks('anthropic', 'claude-sonnet-5-6'),
  ['claude-sonnet-5-6', 'claude-haiku-5-5'], 'never silent Opus');
assert.deepStrictEqual(brain.modelFallbacks('anthropic', 'claude-haiku-5-5'),
  ['claude-haiku-5-5']);
assert.deepStrictEqual(brain.modelFallbacks('openai', 'gpt-6-luna'), ['gpt-6-luna']);
const bigSummary = I.summariseTurns(Array.from({ length: 28 }, (_, i) =>
  ({ role: 'user', content: 'ask ' + i + ' ' + 'x'.repeat(400) })), '2026-12-22');
assert.ok(bigSummary.length <= 4500, 'summary under vault cap');
const richCtx = I.buildContext([
  { path: 'Memory/profile.md', text: 'p'.repeat(5000) },
  { path: 'Memory/briefing.md', text: 'b'.repeat(5000) },
  { path: 'Memory/decisions.md', text: 'd'.repeat(3000) },
  { path: 'Memory/agents.md', text: 'a'.repeat(3000) },
  ...Array.from({ length: 12 }, (_, i) =>
    ({ path: 'Memory/chatgpt/Note' + i + '.md', text: '# Note ' + i + ' ' + 't'.repeat(200) })),
  { path: 'Projects/Example.md', text: 'Example project delivery 7 May' }
], 'Example project delivery');
assert.ok(richCtx.notes.some(n => n.path === 'Projects/Example.md'),
  'index does not starve matched retrieval');
assert.match(I.rememberAnswer(
  [{ path: 'Memory/profile.md', text: 'Sample project review is in June' }],
  'sample project review', 'en'), /June/, 'remember reads profile too');
assert.strictEqual(I.parseUsage('openai',
  { usage: { prompt_tokens: 'x', completion_tokens: -5 } }).inputTokens, 0);
console.log('senior dev regressions PASS');

// v0.24.2 memory: synonyms, recency, always-notes, agent context
{
  const notes = [
    { path: 'Memory/profile.md', text: 'Synthetic profile: sample librarian in Example City' },
    { path: 'Memory/training.md', text: 'Updated: 2026-12-22\ncoach plan, Garmin recovery' },
    { path: 'Memory/projects.md', text: 'Updated: 2026-12-22\nFictional computer museum exhibit pending' },
    { path: 'Memory/channel.md', text: 'Updated: 2026-12-22\nDemo videos start in three months' },
    { path: 'Memory/agents.md', text: '- Scout: [ready] standing by\n- Builder: [working] v0.24.2 answer style + memory\n- Senior Dev: [ready] reviews every line' },
    { path: 'Memory/old.md', text: 'Updated: 2025-01-01\nold fictional computer exhibit' }
  ];
  const pc = I.buildContext(notes, 'should I buy the PC?');
  assert.ok(pc.notes.some(n => n.kind === 'projects'), 'PC synonym finds projects');
  assert.ok(pc.notes.some(n => n.kind === 'training'), 'training always in context');
  assert.ok(pc.notes.some(n => n.kind === 'channel'), 'channel always in context');
  const vid = I.buildContext(notes, 'when do videos start?');
  assert.ok(vid.notes.find(n => n.kind === 'channel').text.includes('three months'));
  const ag = I.buildContext(notes, 'what is Builder doing?');
  assert.ok(ag.notes.find(n => n.kind === 'agents').text.includes('v0.24.2'),
    'named agent task excerpted');
  assert.ok(I.expandTokens(['pc']).includes('gaming'));
  assert.ok(I.scoreNote(notes[2], I.expandTokens(['pc'])) >
            I.scoreNote(notes[5], I.expandTokens(['pc'])), 'fresh beats stale');
  assert.ok(pc.chars <= 22000, 'cap kept');
}
console.log('intelligence v0.24.2 memory PASS');
