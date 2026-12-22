// v0.15.0 right rail: Galway weather (Open-Meteo), BBC/G1 news,
// agents card, drawer header, collapsed memory panel.
// Honesty: real data only, source+age labelled, unavailable stated.
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = require('../renderer/rail.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('renderer/index.html');
const css = read('renderer/styles.css');
const app = read('renderer/app.js');
const main = read('main.js');
const preload = read('preload.js');

// --- weather parsing ---
assert.ok(R.WEATHER_URL.startsWith('https://api.open-meteo.com/v1/forecast?'));
assert.ok(R.WEATHER_URL.includes('latitude=53.2707') &&
  R.WEATHER_URL.includes('longitude=-9.0568'), 'Galway coordinates');
assert.ok(!/api[_-]?key/i.test(R.WEATHER_URL), 'no API key');
const w = R.parseWeather({ current: {
  temperature_2m: 6.4, apparent_temperature: 3.1, weather_code: 61,
  wind_speed_10m: 24.6, wind_gusts_10m: 41.2,
  time: '2026-12-21T22:15' } }, 1000);
assert.deepStrictEqual(
  [w.place, w.tempC, w.feelsC, w.condition, w.windKmh, w.gustsKmh, w.source],
  ['Galway', 6, 3, 'Light rain', 25, 41, 'Open-Meteo']);
assert.strictEqual(R.parseWeather(null), null);
assert.strictEqual(R.parseWeather({ current: { weather_code: 0 } }), null,
  'missing temp/wind is unavailable, never invented');
assert.strictEqual(R.conditionLabel(0), 'Clear sky');
assert.strictEqual(R.conditionLabel(95), 'Thunderstorm');
assert.strictEqual(R.conditionLabel(12345), 'Conditions unknown');

// --- RSS parsing: real items only, https only, entities decoded ---
const rss = `<rss><channel>
<item><title>World &amp; markets &#8212; live</title>
<link>https://www.bbc.co.uk/news/articles/abc</link>
<pubDate>Mon, 21 Dec 2026 21:00:00 GMT</pubDate></item>
<item><title><![CDATA[Brasil: economia cresce]]></title>
<link>https://g1.globo.com/economia/noticia/x.ghtml</link>
<pubDate>Mon, 21 Dec 2026 22:00:00 GMT</pubDate></item>
<item><title>Insecure link dropped</title>
<link>http://example.com/x</link></item>
<item><title></title><link>https://example.com/y</link></item>
</channel></rss>`;
const items = R.parseRss(rss, 'BBC World', 5);
assert.strictEqual(items.length, 1,
  'G1 link inside a BBC-labelled parse is dropped (host allowlist)');
assert.strictEqual(R.parseRss(rss, 'G1 Brasil', 5).length, 1);
assert.ok(R.linkAllowed('https://www.bbc.co.uk/news/x', 'BBC World'));
assert.ok(!R.linkAllowed('https://bbc.co.uk.evil.example/x', 'BBC World'));
assert.ok(!R.linkAllowed('https://g1.globo.com/x', 'BBC World'));
assert.strictEqual(items[0].title, 'World & markets — live');
assert.strictEqual(items[0].source, 'BBC World');
assert.ok(Number.isFinite(items[0].publishedAt));
assert.deepStrictEqual(R.parseRss('not xml', 'X'), []);
assert.deepStrictEqual(R.parseRss(null, 'X'), []);

// merge: dedupe, newest first, undated last, capped
const merged = R.mergeHeadlines([
  [{ title: 'old', link: 'https://a/1', source: 'A', publishedAt: 100 },
   { title: 'undated', link: 'https://a/2', source: 'A', publishedAt: null }],
  [{ title: 'new', link: 'https://b/1', source: 'B', publishedAt: 200 },
   { title: 'dupe', link: 'https://a/1', source: 'B', publishedAt: 300 }]
]);
assert.deepStrictEqual(merged.map(i => i.title), ['new', 'old', 'undated']);
assert.strictEqual(R.mergeHeadlines([items], 1).length, 1);
// merge guarantees a slot per source (G1 not crowded out)
const fair = R.mergeHeadlines([
  [{ title: 'bbc1', link: 'https://www.bbc.co.uk/1', source: 'BBC World', publishedAt: 900 },
   { title: 'bbc2', link: 'https://www.bbc.co.uk/2', source: 'BBC World', publishedAt: 800 }],
  [{ title: 'g1', link: 'https://g1.globo.com/1', source: 'G1 Brasil', publishedAt: 100 }]
], 2);
assert.deepStrictEqual(fair.map(i => i.title), ['bbc1', 'g1']);

// feed allowlist is fixed and https-only
assert.ok(R.NEWS_FEEDS.length >= 3);
for (const f of R.NEWS_FEEDS) assert.ok(f.url.startsWith('https://'), f.url);
assert.ok(R.NEWS_FEEDS.some(f => /bbc/.test(f.url)) &&
  R.NEWS_FEEDS.some(f => /g1\.globo\.com/.test(f.url)),
  'BBC + G1 Brasil feeds');

// age + staleness labels
assert.strictEqual(R.agoLabel(1000, 1000), 'just now');
assert.strictEqual(R.agoLabel(0, 12 * 60000), '12 min ago');
assert.strictEqual(R.agoLabel(0, 3 * 3600000), '3h ago');
assert.strictEqual(R.agoLabel(null), '');
assert.strictEqual(R.isStale(Date.now(), Date.now()), false);
assert.strictEqual(R.isStale(0, R.REFRESH_MS + 1), true);
assert.strictEqual(R.isStale(null), true);

// --- shell wiring ---
// Header: brand + memory pill + Menu + Settings; chips in drawer.
assert.ok(html.includes('id="menuBtn"') && html.includes('id="drawer"'));
assert.ok(html.indexOf('id="drawer"') < html.indexOf('id="chips"'),
  'chips live inside the drawer');
assert.ok(html.indexOf('id="drawer"') < html.indexOf('id="brainBar"') &&
  html.indexOf('id="brainBar"') < html.indexOf('<main>'),
  'brain selector lives in the drawer, not over the chat');
assert.ok(html.indexOf('id="macCard"') < html.indexOf('<main>'),
  'Mac health lives in the drawer');
// All chips survive (14 data-chip incl. v0.22 Training agent + mini/connections/showcase).
assert.strictEqual((html.match(/data-chip=/g) || []).length, 14);
for (const id of ['miniBtn', 'connectionsBtn', 'showcaseBtn'])
  assert.ok(html.includes('id="' + id + '"'), id + ' kept');
// Dead demo/design cards gone from the DOM.
assert.ok(!html.includes('id="designCards"') && !html.includes('id="cards"'),
  'dead cards removed');
assert.ok(!/demo data/i.test(html), 'no demo data in shell');
// Single status word: no STATUS line element.
assert.ok(!html.includes('particleStatus'));
// Right rail cards present, rail.js loaded before app.js.
for (const id of ['rail', 'railWeather', 'railNews', 'railAgents',
                  'galwayClock', 'railMemory'])
  assert.ok(html.includes('id="' + id + '"'), 'rail id ' + id);
assert.ok(html.indexOf('rail.js') < html.indexOf('app.js'));
// CSP allows Open-Meteo only as the new host.
assert.ok(html.includes('https://api.open-meteo.com'));
assert.ok(!/connect-src[^"]*feeds\.bbci|connect-src[^"]*globo/.test(html),
  'news hosts stay out of renderer CSP (main-process fetch)');

// CSS: rail hides narrow/showcase/mini; drawer hidden state; one accent.
assert.ok(/@media\(max-width:1120px\)\{#rail\{display:none\}/.test(css));
assert.ok(/body\.showcase #drawer,body\.showcase #rail/.test(css));
assert.ok(/body\.mini[^{]*#rail\{display:none!important\}/.test(css));
assert.ok(/#drawer\[hidden\]\{display:none\}/.test(css));
assert.ok(/#memoryPanel\[hidden\]\{display:none\}/.test(css));
assert.ok(!css.includes('#designCards') && !css.includes('backdrop-filter'),
  'no dead-card CSS, no backdrop blur (Intel light)');

// app.js: drawer toggle, memory collapse, rail fetch/cache/honesty.
assert.ok(app.includes('function setDrawer'));
assert.ok(app.includes('panel.hidden = connected && !memoryExpanded'),
  'memory panel collapses once connected');
assert.ok(app.includes('memoryExpanded = !memoryExpanded'),
  'memory pill toggles the panel');
assert.ok(app.includes('JarvisRail.WEATHER_URL'));
assert.ok(app.includes('railCache') && app.includes('offline — showing last update'),
  'cached rail data labelled when offline');
assert.ok(app.includes('Weather unavailable') &&
  app.includes('Headlines unavailable'), 'honest unavailable states');
assert.ok(app.includes('renderRailAgents') &&
  app.includes('JarvisOffice.composeOffice'),
  'agents card from the honest office roster');
assert.ok(app.includes('nobody') || app.includes('Roster only'),
  'agents honesty note present');
assert.ok(/setInterval\(\(\) => refreshRail\(false\), 30 \* 60 \* 1000\)/.test(app),
  '30-minute rail refresh, no hammering');

// main/preload: fixed allowlist fetch, sender-checked, no renderer URL.
assert.ok(main.includes("ipcMain.handle('rail:news'"));
assert.ok(main.includes('rail.NEWS_FEEDS.map(fetchFeed)'));
assert.ok(main.includes('isOurSender(e)'), 'news IPC sender-checked');
assert.ok(preload.includes('railNews'));

// version + changelog + README
const pkg = JSON.parse(read('package.json'));
assert.strictEqual(pkg.version, '0.22.0');
assert.ok(pkg.scripts.test.includes('test/rail.test.js'));
const changelog = require('../renderer/changelog.js').CHANGELOG;
assert.ok(/Safe hands \+ Training agent/.test(changelog[0].title) && /v0\.22\.0/.test(changelog[0].title));
assert.ok(/v0\.21\.0 Garmin live graphics/.test(changelog[1].title));
assert.ok(/Gargantua reference black hole \(v0\.20\.0/.test(changelog[2].title));
assert.ok(/Event Horizon black hole \(v0\.19\.0/.test(changelog[3].title));
assert.ok(/Actually smart \+ ancient black hole \(v0\.18\.0/.test(changelog[4].title));
assert.ok(/Black hole \+ clean shot \+ real charts \(v0\.17\.0/.test(changelog[5].title));
assert.ok(/Living orb \(v0\.16\.0/.test(changelog[6].title));
assert.ok(/Clean front end \+ right rail \(v0\.15\.0/.test(changelog[7].title));
assert.ok(/Morning identity \+ verdict ritual \(v0\.14\.0/.test(changelog[8].title));
assert.ok(/Clean front end \+ right rail \(v0\.15\.0\)/.test(read('README.md')));

console.log('rail.test.js PASS');
