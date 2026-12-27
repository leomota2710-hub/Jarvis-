// v0.15.0 right rail: Example City weather (Open-Meteo), BBC/G1 news,
// agents card, drawer header, collapsed memory panel.
// Honesty: real data only, source+age labelled, unavailable stated.
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = require('../renderer/rail.js');
assert.strictEqual(R.WEATHER_URL,null);
R.configureWeather({name:'Example City',latitude:12.3456,longitude:-23.4567,timeZone:'UTC'});
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('renderer/index.html');
const css = read('renderer/styles.css');
const app = read('renderer/app.js');
const main = read('main.js');
const preload = read('preload.js');

// --- weather parsing ---
assert.ok(R.WEATHER_URL.startsWith('https://api.open-meteo.com/v1/forecast?'));
assert.ok(R.WEATHER_URL.includes('latitude=12.3456') &&
  R.WEATHER_URL.includes('longitude=-23.4567'), 'Example City coordinates');
assert.ok(!/api[_-]?key/i.test(R.WEATHER_URL), 'no API key');
const w = R.parseWeather({ current: {
  temperature_2m: 6.4, apparent_temperature: 3.1, weather_code: 61,
  wind_speed_10m: 24.6, wind_gusts_10m: 41.2,
  time: '2026-12-21T22:15' } }, 1000);
assert.deepStrictEqual(
  [w.place, w.tempC, w.feelsC, w.condition, w.windKmh, w.gustsKmh, w.source],
  ['Example City', 6, 3, 'Light rain', 25, 41, 'Open-Meteo']);
assert.strictEqual(R.parseWeather(null), null);
assert.strictEqual(R.parseWeather({ current: { weather_code: 0 } }), null,
  'missing temp/wind is unavailable, never invented');
assert.strictEqual(R.conditionLabel(0), 'Clear sky');
assert.strictEqual(R.conditionLabel(95), 'Thunderstorm');
assert.strictEqual(R.conditionLabel(12345), 'Conditions unknown');

// --- full weather: URL shape + parse fixture ---
for (const part of [
  'https://api.open-meteo.com/v1/forecast?', 'latitude=12.3456',
  'longitude=-23.4567',
  'current=temperature_2m,apparent_temperature,relative_humidity_2m,' +
    'weather_code,wind_speed_10m,wind_gusts_10m,pressure_msl',
  'hourly=temperature_2m,apparent_temperature,' +
    'precipitation_probability,precipitation,weather_code,' +
    'wind_speed_10m,wind_gusts_10m,relative_humidity_2m',
  'daily=weather_code,temperature_2m_max,temperature_2m_min,' +
    'apparent_temperature_max,apparent_temperature_min,sunrise,sunset,' +
    'precipitation_sum,precipitation_probability_max,' +
    'wind_speed_10m_max,wind_gusts_10m_max',
  'timezone=UTC', 'forecast_days=7'
]) assert.ok(R.WEATHER_FULL_URL.includes(part), 'full URL: ' + part);
assert.ok(!/api[_-]?key/i.test(R.WEATHER_FULL_URL), 'no API key (full)');

// 72 hourly slots from 2026-12-22T00:00; current observed 02:15,
// so the next-48 window starts at index 2 (02:00).
const isoHour = i => new Date(Date.UTC(2026, 11, 22) + i * 3600000)
  .toISOString().slice(0, 16);
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const fullFixture = {
  current: {
    time: '2026-12-22T02:15', temperature_2m: 6.44,
    apparent_temperature: 3.16, relative_humidity_2m: 81.4,
    weather_code: 61, wind_speed_10m: 24.6, wind_gusts_10m: 41.2,
    pressure_msl: 1003.6
  },
  hourly: {
    time: seq(72, isoHour),
    temperature_2m: seq(72, i => i + 0.25),
    apparent_temperature: seq(72, i => i - 2.25),
    precipitation_probability: seq(72, i => (i === 3 ? null : i)),
    precipitation: seq(72, i => (i === 2 ? 0.44 : 0)),
    weather_code: seq(72, i => (i === 2 ? 63 : 3)),
    wind_speed_10m: seq(72, () => 20.4),
    wind_gusts_10m: seq(72, () => null),
    relative_humidity_2m: seq(72, () => 80)
  },
  daily: {
    time: seq(7, i => '2026-12-' + (22 + i)),
    weather_code: [61, 3, 0, 80, 95, 71, null],
    temperature_2m_max: [9.94, 8, 7, 6, 5, 4, 3],
    temperature_2m_min: [4.06, 3, 2, 1, 0, -1, -2],
    apparent_temperature_max: [6.5, 5, 4, 3, 2, 1, 0],
    apparent_temperature_min: [1.5, 0, -1, -2, -3, -4, null],
    sunrise: seq(7, () => '2026-12-22T08:47'),
    sunset: seq(7, i => (i === 6 ? null : '2026-12-22T16:22')),
    precipitation_sum: [3.26, 0, 0, 1.1, 5, 2, null],
    precipitation_probability_max: [90, 20, 10, 60, 100, 70, null],
    wind_speed_10m_max: [35.5, 30, 25, 28, 40, 22, null],
    wind_gusts_10m_max: [58.4, 50, 45, 48, 70, 40, null]
  }
};
const full = R.parseWeatherFull(fullFixture, 2000);
assert.strictEqual(full.place, 'Example City');
assert.strictEqual(full.source, 'Open-Meteo');
assert.strictEqual(full.fetchedAt, 2000);
assert.deepStrictEqual(full.current, {
  tempC: 6.4, feelsC: 3.2, humidity: 81, condition: 'Light rain',
  windKmh: 25, gustsKmh: 41, pressureHpa: 1004,
  observedAt: '2026-12-22T02:15'
});
assert.strictEqual(full.hourly.length, 48, 'next 48 hours');
assert.deepStrictEqual(full.hourly[0], {
  time: '2026-12-22T02:00', tempC: 2.3, feelsC: -0.2, rainProb: 2,
  rainMm: 0.4, condition: 'Rain', windKmh: 20, gustsKmh: null,
  humidity: 80
}, 'starts at current hour; missing gusts stay null, never 0');
assert.strictEqual(full.hourly[1].rainProb, null,
  'null rain probability stays null');
assert.strictEqual(full.hourly[47].time, isoHour(49));
assert.strictEqual(full.daily.length, 7);
assert.deepStrictEqual(full.daily[0], {
  date: '2026-12-22', condition: 'Light rain', maxC: 9.9, minC: 4.1,
  feelsMaxC: 6.5, feelsMinC: 1.5, sunrise: '2026-12-22T08:47',
  sunset: '2026-12-22T16:22', rainMm: 3.3, rainProb: 90,
  windKmh: 36, gustsKmh: 58
});
assert.deepStrictEqual(
  [full.daily[6].condition, full.daily[6].feelsMinC,
   full.daily[6].sunset, full.daily[6].rainMm,
   full.daily[6].rainProb, full.daily[6].windKmh,
   full.daily[6].gustsKmh],
  ['Conditions unknown', null, null, null, null, null, null],
  'missing daily readings are honest nulls');
// unusable payloads -> null; partial payload keeps honest empties
assert.strictEqual(R.parseWeatherFull(null), null);
assert.strictEqual(R.parseWeatherFull({}), null);
assert.strictEqual(R.parseWeatherFull(
  { current: { temperature_2m: null } }), null,
  'null temp is unavailable, never 0');
const partial = R.parseWeatherFull(
  { current: { temperature_2m: 5 } }, 3000);
assert.deepStrictEqual([partial.current.tempC, partial.current.feelsC,
  partial.current.humidity, partial.current.windKmh,
  partial.current.pressureHpa, partial.current.observedAt],
  [5, null, null, null, null, null]);
assert.deepStrictEqual([partial.hourly, partial.daily], [[], []]);

// --- chart points: scaling, nulls, flat series ---
assert.deepStrictEqual(R.weatherChartPoints([0, 10], 100, 50, 10),
  [{ x: 10, y: 40, value: 0 }, { x: 90, y: 10, value: 10 }]);
assert.deepStrictEqual(R.weatherChartPoints([5, null, 5], 100, 50, 10),
  [{ x: 10, y: 25, value: 5 }, { x: 90, y: 25, value: 5 }],
  'nulls ignored with index spacing kept; flat series centred');
assert.deepStrictEqual(R.weatherChartPoints([7], 100, 50, 10),
  [{ x: 50, y: 25, value: 7 }], 'single point centred');
assert.deepStrictEqual(R.weatherChartPoints([null, NaN, 'x'], 100, 50, 10), []);
assert.deepStrictEqual(R.weatherChartPoints([], 100, 50, 10), []);
assert.deepStrictEqual(R.weatherChartPoints(null, 100, 50, 10), []);
assert.deepStrictEqual(R.weatherChartPoints([1, 2], 0, 50, 10), []);
assert.ok(R.weatherChartPoints([3, 3, 3], 80, 40, 4)
  .every(p => Number.isFinite(p.x) && Number.isFinite(p.y)),
  'flat series never NaN');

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
assert.strictEqual(R.parseRss(rss, 'G1 Brasil (secondary)', 5).length, 1);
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
const fair = R.mergeHeadlines([
  [{ title: 'bbc1', link: 'https://www.bbc.co.uk/1', source: 'BBC World', publishedAt: 900 },
   { title: 'bbc2', link: 'https://www.bbc.co.uk/2', source: 'BBC World', publishedAt: 800 }],
  [{ title: 'g1', link: 'https://g1.globo.com/1', source: 'G1 Brasil (secondary)', publishedAt: 100 }]
], 2);
assert.deepStrictEqual(fair.map(i => i.title), ['bbc1', 'bbc2'], 'primary fills first');
assert.ok(R.NEWS_FEEDS.filter(f => f.primary).every(f => /BBC|CNN|Fox/.test(f.source)));
assert.ok(R.NEWS_FEEDS.filter(f => !f.primary).every(f => /secondary/.test(f.source)));

// feed allowlist is fixed and https-only
assert.ok(R.NEWS_FEEDS.length >= 3);
for (const f of R.NEWS_FEEDS) assert.ok(f.url.startsWith('https://'), f.url);
for (const f of R.NEWS_FEEDS) assert.ok((f.feedHosts || f.hosts)
  .some(h => new URL(f.url).hostname === h || new URL(f.url).hostname.endsWith('.' + h)),
  'feed host allowlisted: ' + f.source);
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
// All chips survive (15 data-chip incl. Sentinel, v0.22 Training agent + mini/connections/showcase).
assert.strictEqual((html.match(/data-chip=/g) || []).length, 15);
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
                  'localClock', 'railMemory'])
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
assert.ok(app.includes('panel.hidden = connected || !memoryExpanded'),
  'unverified setup stays collapsed until opened; verified setup stays hidden');
assert.ok(app.includes('memoryExpanded = !memoryExpanded'),
  'unverified memory pill toggles setup');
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
assert.strictEqual(pkg.version, '0.51.2.1');
assert.ok(pkg.scripts.test.includes('test/*.test.js'));
const changelog = require('../renderer/changelog.js').CHANGELOG;
assert.ok(/v0\.51\.2\.1/.test(changelog[0].title));
assert.ok(/v0\.51\.2/.test(changelog[1].title));
assert.ok(/v0\.51\.1/.test(changelog[2].title));
assert.ok(/v0\.50\.1/.test(changelog[3].title));
assert.ok(/v0\.50\.0/.test(changelog[4].title));
assert.ok(/v0\.49\.6/.test(changelog[5].title));
assert.ok(/v0\.49\.5/.test(changelog[6].title));
assert.ok(/v0\.49\.4/.test(changelog[7].title));
assert.ok(/v0\.49\.3/.test(changelog[8].title));
assert.ok(/v0\.49\.2/.test(changelog[9].title));
assert.ok(/v0\.49\.1/.test(changelog[10].title));
assert.ok(/v0\.49\.0/.test(changelog[11].title));
assert.ok(/v0\.48\.2/.test(changelog[12].title));
assert.ok(/v0\.48\.1/.test(changelog[13].title));
assert.ok(/v0\.48\.0/.test(changelog[14].title));
assert.ok(/v0\.47\.0/.test(changelog[15].title));
assert.ok(/v0\.46\.0/.test(changelog[16].title));
assert.ok(/v0\.45\.0/.test(changelog[17].title));
assert.ok(/v0\.43\.0/.test(changelog[18].title));
assert.ok(/v0\.42\.1/.test(changelog[19].title));
assert.ok(/v0\.42\.0/.test(changelog[20].title));
assert.ok(/v0\.41\.0/.test(changelog[21].title));
assert.ok(/v0\.40\.1/.test(changelog[22].title));
assert.ok(/v0\.38\.2/.test(changelog[23].title));
assert.ok(/v0\.39\.0/.test(changelog[24].title));
assert.ok(/v0\.38\.1/.test(changelog[25].title));
assert.ok(/v0\.38\.0/.test(changelog[26].title));
assert.ok(/v0\.37\.0/.test(changelog[27].title));
assert.ok(/v0\.36\.0/.test(changelog[28].title));
assert.ok(/v0\.35\.0/.test(changelog[29].title));
assert.ok(/v0\.34\.0/.test(changelog[30].title));
assert.ok(/v0\.33\.1/.test(changelog[31].title));
assert.ok(/v0\.33\.0/.test(changelog[32].title));
assert.ok(/v0\.32\.0/.test(changelog[33].title));
assert.ok(/v0\.31\.0/.test(changelog[34].title));
assert.ok(/v0\.30\.0/.test(changelog[35].title));
assert.ok(/v0\.29\.2/.test(changelog[36].title));
assert.ok(/v0\.29\.1/.test(changelog[37].title));
assert.ok(/v0\.29\.0/.test(changelog[38].title));
assert.ok(/v0\.28\.5/.test(changelog[39].title));
assert.ok(/v0\.28\.4/.test(changelog[40].title));
assert.ok(/v0\.28\.3/.test(changelog[41].title));
assert.ok(/v0\.28\.2/.test(changelog[42].title));
assert.ok(/v0\.28\.1/.test(changelog[43].title));
assert.ok(/v0\.28\.0/.test(changelog[44].title));
assert.ok(/v0\.27\.0/.test(changelog[45].title));
assert.ok(/Jarvis → Muse bridge \(v0\.26\.0/.test(changelog[46].title));
assert.ok(/Agent dispatch/.test(changelog[47].title) && /BBC\/CNN\/Fox/.test(changelog[47].title));
assert.ok(/Answer like Jarvis \(v0\.24\.2/.test(changelog[48].title));
assert.ok(/Boot hotfix \(v0\.24\.1/.test(changelog[49].title) && /scoutTask/.test(changelog[49].title));
assert.ok(/Eyes \+ research \+ power/.test(changelog[50].title) && /v0\.24\.0/.test(changelog[50].title));
assert.ok(/v0\.21\.0 Garmin live graphics/.test(changelog[53].title));
assert.ok(/Gargantua reference black hole \(v0\.20\.0/.test(changelog[54].title));
assert.ok(/Event Horizon black hole \(v0\.19\.0/.test(changelog[55].title));
assert.ok(/Actually smart \+ ancient black hole \(v0\.18\.0/.test(changelog[56].title));
assert.ok(/Black hole \+ clean shot \+ real charts \(v0\.17\.0/.test(changelog[57].title));
assert.ok(/Living orb \(v0\.16\.0/.test(changelog[58].title));
assert.ok(/Clean front end \+ right rail \(v0\.15\.0/.test(changelog[59].title));
assert.ok(/Morning identity \+ verdict ritual \(v0\.14\.0/.test(changelog[60].title));
assert.ok(/Clean front end \+ right rail \(v0\.15\.0\)/.test(read('README.md')));

// Senior Dev v0.24: corrupt dates never reach the panel.
{
  const bad = R.parseWeatherFull({
    current: { temperature_2m: 5, time: 'not-a-date' },
    hourly: { time: ['garbage', '2026-12-22T03:00'],
      temperature_2m: [1, 2] },
    daily: { time: ['2026-02-30', '2026-12-22'],
      sunrise: ['junk', '2026-12-22T08:47'],
      sunset: ['2026-12-22T25:99', '2026-12-22T16:22'] }
  }, 4000);
  assert.strictEqual(bad.current.observedAt, null);
  assert.strictEqual(bad.hourly.length, 1);
  assert.strictEqual(bad.daily.length, 1);
  assert.strictEqual(bad.daily[0].date, '2026-12-22');
}
console.log('rail.test.js PASS');
