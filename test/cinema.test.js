'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const P = require('../renderer/places.js'), G = require('../renderer/globe.js'), C = require('../renderer/cinema.js');
const S = require('../renderer/stage.js'), N = require('../renderer/news-story.js'), W = require('../renderer/power.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('a light on the globe needs a place that the story names', () => {
  const ids = s => P.inText(s).map(p => p.id);
  assert.equal(P.ofStory({ title: 'Trump says no', description: '' }).length, 0);
  assert.equal(P.ofStory({ title: 'Turkey dinner prices rise', description: '' }).length, 0);
  assert.equal(P.ofStory({ title: 'Tell us more about it', description: '' }).length, 0);
  assert.equal(ids('US and China agree').length, 2);
  assert.equal(ids('South Sudan famine').length, 1);
  const g = P.group([{ title: 'Japan votes' }, { title: 'Nothing here' }, { title: 'Storm hits Japan' }]);
  assert.equal(g.length, 1); assert.deepEqual(g[0].stories, [0, 2]);
});
test('globe: the wanted place turns to the centre by the short way', () => {
  assert.equal(G.shortest(170, -170), 20);
  assert.ok(G.points().n > 3000);
  // Places west of Greenwich once gave the light a negative size.
  for (const p of P.PLACES) assert.ok((p.lon * .013 + 10) % 1 >= 0);
});
test('the scene follows the sentence, and only a clear match', () => {
  const items = [{ title: 'Japan raises interest rates again', source: 'BBC' }, { title: 'Brazil opens new railway to the Amazon', source: 'CNN' }];
  assert.equal(C.follow('Brazil has opened a railway into the Amazon.', items), 1);
  assert.equal(C.follow('And that is all for now, Sir.', items), -1);
  assert.equal(C.follow('Money is dearer.', items, [{ index: 0, text: 'Money is dearer. Again.' }]), 0);
  assert.deepEqual(C.sentences('The U.S. economy grew strongly this year. Prices fell a little too.').length, 2);
});
test('spoken summary: only numbered lines of real stories', () => {
  assert.deepEqual(C.readBrief('Sure!\n2 | Two happened.\n9 | Invented.\n2 | Again.\n1 | One happened.', 3).map(x => x.index), [1, 0]);
  assert.match(C.briefPrompt([{ title: 'A', source: 'BBC' }], 'pt'), /Brazilian Portuguese/);
});
test('figures: shown only when their exact words are in the text', () => {
  const text = 'Exports rose 12% in Chile and 7.5% in Peru. The plant cost $1.2 billion, officials said.';
  const f = N.checkFigures(['Exports | Chile | 12 | % | Exports rose 12% in Chile', 'Exports | Peru | 7.5 | % | 7.5% in Peru',
    'Cost | Plant | 1200000000 | USD | The plant cost $1.2 billion', 'Exports | Bolivia | 9 | % | 9% in Bolivia', 'Cost | Plant | 3 | USD | The plant cost $1.2 billion'].join('\n'), text);
  assert.deepEqual(f.map(x => x.value), [12, 7.5, 1200000000]);
  const c = N.charts(f); assert.equal(c.bars.length, 1); assert.equal(c.bars[0].rows.length, 2); assert.equal(c.tiles.length, 1);
  assert.deepEqual(N.parseReport('SUMMARY:\nA.\nEXPLANATION:\nB.\nFIGURES:\nnone', text), { summary: 'A.', explanation: 'B.', figures: [] });
});
test('report sources are the pages that were read', () => {
  const item = { title: 'Lisbon harbour bridge reopens after repairs', source: 'BBC', link: 'https://www.bbc.co.uk/news/1', description: '' };
  const body = 'The Lisbon harbour bridge reopened on Thursday after months of repairs. '.repeat(10);
  const m = N.reportMaterial(item, { ok: true, text: body, url: item.link }, [{ title: 'Bridge', url: 'https://b.example/x', text: body }, { title: 'Pasta', url: 'https://c.example', text: 'Recipe. '.repeat(90) }]);
  assert.deepEqual(m.used.map(u => u.original), [true, false]);
  assert.deepEqual(N.reportMaterial(item, null, []).used, []);
});
test('article pictures come from the page itself, over https', () => {
  const out = W.extractImages('<meta property="og:image" content="https://i.example/a.jpg"><img src="javascript:alert(1)"><img src="http://x.example/b.jpg">', 'https://i.example/story');
  assert.ok(out.every(i => i.url.startsWith('https://')));
  assert.ok(out.some(i => i.url === 'https://i.example/a.jpg'));
});
test('stage: names open scenes, back returns, a late scene does not take over', async () => {
  const s = S.createStage(), seen = [];
  s.define('home', () => { seen.push('home'); }); s.define('news', () => { seen.push('news'); return { ok: true }; });
  let free; s.define('story', () => new Promise(r => { free = () => r({ ok: true }); }));
  assert.equal((await s.go('nowhere')).ok, false);
  await s.go('news'); const late = s.go('story', { number: 1 }); await s.go('news'); free(); await late;
  assert.equal(s.current().name, 'news');
  const st = s.go('story'); free(); await st; assert.equal(s.current().name, 'story');
  await s.go('back'); assert.equal(s.current().name, 'news');
  s.note('home'); assert.equal(s.canGoBack(), false);
  assert.equal(S.detect('volta'), 'back'); assert.equal(S.detect('próxima notícia'), 'next'); assert.equal(S.detect('close the deal'), null);
});
test('choosing a story from the list on screen', () => {
  for (const [t, w] of [['explain the second one', '2'], ['Espera, analisa a primeira', '1'], ['me fala mais sobre a do Japão', 'japao'], ['analyse number 3', '3'], ['explica essa', 'this'], ['tell me more about Brazil', 'brazil'], ['the second one', '2'], ['a segunda', '2'], ['número 3', '3'], ['the last story', '-1'], ['segunda', null], ['a 2', null], ['a corrida', null], ['how are you', null], ['what time is it', null]]) assert.equal(S.pick(t), w, t);
});
test('page: the scenes load in order and stay within the content policy', () => {
  const html = read('renderer/index.html'), at = f => html.indexOf('src="' + f + '"');
  for (const f of ['world-grid.js', 'places.js', 'globe.js', 'stage.js', 'cinema.js', 'lockin.js']) assert.ok(at(f) > 0 && at(f) < at('app.js'), f);
  assert.ok(at('scenes.js') > at('app.js'));
  assert.doesNotMatch(read('renderer/cinema.js') + read('renderer/lockin.js') + read('renderer/scenes.js'), /innerHTML|insertAdjacentHTML/);
});

test('the scene opens however the live voice hears the request, and no figure is said on camera', () => {
  const app = require('node:fs').readFileSync(require('node:path').join(__dirname, '../renderer/app.js'), 'utf8');
  assert.match(app, /voiceOnce\('news', 'transcript', \(\) => JarvisStage\.go\('news'/);
  const health = app.slice(app.indexOf('async function showHealth('), app.indexOf('async function showHealth(') + 700);
  assert.ok(health.indexOf('showcaseState.active') > 0 && health.indexOf('showcaseState.active') < health.indexOf('weeksLine'));
});
