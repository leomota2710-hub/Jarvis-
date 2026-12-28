'use strict';
// Tool calls over a fake data channel; no paid or live calls.
const assert = require('node:assert/strict');
const R = require('../renderer/realtime.js');
const tick = () => new Promise(r => setImmediate(r));
function setup(extra) {
  const dc = { readyState: 'open', sent: [], send(s) { this.sent.push(JSON.parse(s)); }, close() {} };
  const c = new R.RealtimeVoiceClient(Object.assign({ apiKey: 'k', fetchImpl: async () => { throw new Error('no network'); } }, extra));
  c._dc = dc; c._closed = false;
  return { c, dc, emit: ev => c._onMessage(JSON.stringify(ev)), types: () => dc.sent.map(e => e.type) };
}
const call = (id, over) => ({ type: 'response.done', response: Object.assign({ id, status: 'completed',
  output: [{ type: 'function_call', status: 'completed', call_id: 'c' + id, name: 'list_news', arguments: '{"topic":""}' }] }, over) });
(async () => {
  const tools = [{ type: 'function', name: 'list_news' }];
  const s = R.buildSessionConfig({ tools, sessionExtra: { tools: ['evil'], tool_choice: 'required' } });
  assert.deepEqual(s.tools, tools); assert.equal(s.tool_choice, 'auto');
  assert.ok(!('tools' in R.buildSessionConfig({})));

  // The result goes back before the model is asked to speak.
  const seen = []; let x = setup({ onToolCall: async (n, a) => { seen.push([n, a]); return { ok: true, stories: 2 }; } });
  x.emit({ type: 'response.created', response: { id: 'r1' } }); x.emit(call('r1')); await tick(); await tick();
  assert.deepEqual(seen, [['list_news', { topic: '' }]]);
  assert.deepEqual(x.types(), ['conversation.item.create', 'response.create']);
  assert.deepEqual(x.dc.sent[0].item, { type: 'function_call_output', call_id: 'cr1', output: '{"ok":true,"stories":2}' });

  // An interrupted reply never runs its half-written call.
  x = setup({ onToolCall: () => assert.fail('must not run') });
  x.emit(call('r2', { status: 'cancelled' })); await tick(); assert.deepEqual(x.dc.sent, []);

  // Failures and bad JSON are reported to the model as failures.
  x = setup({ onToolCall: async () => { throw new Error('offline'); } });
  x.emit(call('r3')); await tick(); await tick(); assert.match(x.dc.sent[0].item.output, /"ok":false.*offline/);
  const bad = call('r4'); bad.response.output[0].arguments = '{'; x = setup({ onToolCall: () => assert.fail('must not run') });
  x.emit(bad); await tick(); await tick(); assert.match(x.dc.sent[0].item.output, /not valid JSON/);

  // He speaks while the tool runs: the result is delivered, his turn answers.
  let done; x = setup({ onToolCall: () => new Promise(r => { done = r; }) });
  x.emit(call('r5')); await tick(); x.emit({ type: 'input_audio_buffer.speech_started' }); x.emit({ type: 'input_audio_buffer.speech_stopped' });
  done({ ok: true }); await tick(); await tick(); assert.deepEqual(x.types(), ['conversation.item.create']);
  // A reply is already running: ask again only when it ends.
  x = setup({ onToolCall: () => new Promise(r => { done = r; }) });
  x.emit(call('r6')); await tick(); x.emit({ type: 'response.created', response: { id: 'r7' } });
  done({ ok: true }); await tick(); await tick(); assert.deepEqual(x.types(), ['conversation.item.create']);
  x.emit({ type: 'response.done', response: { id: 'r7', status: 'completed', output: [] } });
  assert.deepEqual(x.types(), ['conversation.item.create', 'response.create']);
  // The late end of an interrupted reply does not close the newer one.
  x = setup({}); x.emit({ type: 'response.created', response: { id: 'new' } });
  x.emit({ type: 'response.done', response: { id: 'old', status: 'cancelled' } }); assert.equal(x.c._activeResponseId, 'new');

  // No endless paid loop.
  x = setup({ onToolCall: async () => ({ ok: true }) });
  for (let i = 0; i < R.MAX_TOOL_ROUNDS; i++) { x.emit(call('l' + i)); await tick(); await tick(); }
  assert.deepEqual(x.dc.sent.at(-1), { type: 'response.create', response: { tool_choice: 'none' } });

  // A dropped session does not know the call: it is told nothing, and nothing is kept for it.
  x = setup({ onToolCall: () => new Promise(r => { done = r; }) });
  x.emit(call('r8')); await tick(); const next = setup({}).dc; x.c._dc = next; done({ ok: true }); await tick(); await tick();
  assert.equal(next.sent.length, 0); assert.deepEqual(x.c.history, []);

  // Language change reaches the open session.
  x = setup({}); assert.ok(x.c.updateInstructions('Speak Portuguese. British.'));
  assert.deepEqual(x.dc.sent[0], { type: 'session.update', session: { type: 'realtime', instructions: 'Speak Portuguese. British.' } });

  // Cost from the usage report, cached tokens at their own price.
  const usage = { input_tokens: 3000, output_tokens: 600, input_token_details: { text_tokens: 2000, audio_tokens: 1000, cached_tokens: 1500, cached_tokens_details: { text_tokens: 1000, audio_tokens: 500 } }, output_token_details: { text_tokens: 100, audio_tokens: 500 } };
  const want = (1000 * .6 + 1000 * .06 + 500 * 10 + 500 * .3 + 100 * 2.4 + 500 * 20) / 1e6;
  assert.ok(Math.abs(R.costForUsage('gpt-realtime-2.1-mini', usage) - want) < 1e-12);
  assert.equal(R.costForUsage('unknown', usage), null); assert.equal(R.costForUsage('gpt-realtime-2.1', { input_tokens: 5 }), null);
  const costs = []; x = setup({ onUsage: (u, m, c) => costs.push([m, c]) });
  x.emit({ type: 'response.done', response: { id: 'u', status: 'completed', usage } }); assert.equal(costs[0][0], 'gpt-realtime-2.1-mini'); assert.ok(costs[0][1] > 0);
  console.log('realtime-tools.test.js PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
// Called by name: the sentence heard before the session counts like one said into it.
(async () => {
  const heard = []; const x = setup({ startMuted: true, onUserTranscript: (t, m) => heard.push([t, m.done]) });
  assert.equal(x.c.hear('  '), false);
  assert.equal(x.c.hear('Jarvis, the news.'), true);
  assert.deepEqual(heard, [['Jarvis, the news.', true]]);
  assert.deepEqual(x.types(), ['conversation.item.create', 'response.create']);
  assert.equal(x.dc.sent[0].item.content[0].text, 'Jarvis, the news.');
  assert.equal(x.c._muted, true); const track = { enabled: false }; x.c._mic = { getTracks: () => [track] };
  x.c.setMuted(false); assert.equal(track.enabled, true); assert.equal(x.c._muted, false);
})().catch(err => { console.error(err); process.exitCode = 1; });
