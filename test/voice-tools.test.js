'use strict';
const assert = require('node:assert/strict');
const T = require('../renderer/voice-tools.js');
(async () => {
  for (const d of T.DEFINITIONS) {
    assert.equal(d.type, 'function'); assert.ok(d.description.length > 20);
    assert.equal(d.parameters.additionalProperties, false);
    for (const k of d.parameters.required) assert.ok(d.parameters.properties[k]);
  }
  // Untrusted arguments: only known fields of the right type get through.
  assert.deepEqual(T.checkArgs('show_panel', { panel: 'news', x: 1 }), { ok: true, args: { panel: 'news' } });
  for (const [n, a] of [['show_panel', { panel: 'constructor' }], ['explain_story', { number: 0 }], ['explain_story', { number: 1.5 }],
    ['open_article', { number: 'https://evil.example' }], ['research_web', { query: ' ' }], ['mac_action', { command: {} }], ['toString', {}]])
    assert.equal(T.checkArgs(n, a).ok, false, n);
  assert.equal(T.checkArgs('research_web', { query: 'a\n\u0000b' }).args.query, 'a b');
  const run = T.createDispatcher({ list_news: async a => ({ ok: true, a }), get_health: async () => { throw new Error('boom'); }, get_weather: async () => undefined });
  assert.deepEqual(await run('list_news', null), { ok: true, a: { topic: '' } });
  assert.deepEqual(await run('get_health', {}), { ok: false, error: 'boom' });
  assert.equal((await run('get_weather', {})).ok, false);
  assert.equal((await run('mac_action', { command: 'open Spotify' })).ok, false);

  // One spoken request reaches the app twice, in either order: run once.
  let t = 0, n = 0; const once = T.createLedger({ now: () => t }), act = async () => ++n;
  assert.equal(await once('timer', 'transcript', act), 1); assert.equal(await once('timer', 'tool', act), 1);
  assert.equal(await once('timer', 'tool', act), 2); assert.equal(await once('timer', 'transcript', act), 2);
  assert.equal(await once('media', 'transcript', act), 3); assert.equal(await once('media', 'transcript', act), 4); // said twice
  t = 60000; assert.equal(await once('media', 'tool', act), 5); // much later: a new request
  await assert.rejects(once('x', 'tool', async () => { throw new Error('no'); }));

  for (const s of ['mostre as notícias', 'abre as notícias', 'Jarvis, show me the news', "what's the news today?", 'open the news',
    'notícias', 'quais são as notícias de hoje?', "today's headlines", 'me mostra as notícias, por favor'])
    assert.ok(T.detectNewsCommand(s), s);
  for (const s of ['I have good news', 'news about Apple', 'tenho boas notícias', 'what do you think of the news', 'open Spotify', ''])
    assert.ok(!T.detectNewsCommand(s), s);
  console.log('voice-tools.test.js PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
