// Jarvis right rail (v0.15.0): local weather + news headlines.
// Pure logic only — no DOM. Weather is fetched by the renderer from
// Open-Meteo (free, no API key, CORS-enabled; CSP allows exactly
// that host). News is fetched by the Electron main process from the
// fixed NEWS_FEEDS allowlist below (BBC World/Business/Technology
// for geopolitics/markets/AI-tech, G1 for Brazil, NYT World for US/global) so the renderer
// CSP stays locked and no arbitrary URL can ever be fetched.
// Honesty rules: headlines are only ever real feed items with
// source + publication time; weather only real Open-Meteo values.
// Anything unavailable is labelled unavailable — never invented.
// Works in renderer (window.JarvisRail), main process and Node.
(function (global) {
  'use strict';

  let location = null;
  function configureWeather(value) {
    location = value && typeof value.name==='string' && Number.isFinite(value.latitude) && Math.abs(value.latitude)<=90 &&
      Number.isFinite(value.longitude) && Math.abs(value.longitude)<=180 && typeof value.timeZone==='string' ? {...value} : null;
    if(location)try{new Intl.DateTimeFormat('en',{timeZone:location.timeZone});}catch{location=null;}
  }
  function weatherUrl(full=false) {
    if (!location) return null;
    const base = 'https://api.open-meteo.com/v1/forecast?latitude=' + location.latitude + '&longitude=' + location.longitude;
    const tz = '&timezone=' + encodeURIComponent(location.timeZone);
    if (!full) return base + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m' + tz;
    return base + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_gusts_10m,pressure_msl' +
      '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,relative_humidity_2m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max' + tz + '&forecast_days=7';
  }
  const WEATHER_SOURCE = 'Open-Meteo';

  // WMO weather codes (Open-Meteo docs) -> short honest label.
  const CONDITIONS = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Fog',
    51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
    56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
    66: 'Freezing rain', 67: 'Freezing rain',
    71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Light showers', 81: 'Showers', 82: 'Violent showers',
    85: 'Snow showers', 86: 'Snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm with hail',
    97: 'Thunderstorm', 99: 'Thunderstorm with hail'
  };
  function conditionLabel(code) {
    return CONDITIONS[code] || 'Conditions unknown';
  }

  function finiteOrNull(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  // Parse an Open-Meteo forecast response into the rail shape, or
  // null when the payload is not usable (caller shows unavailable).
  function parseWeather(json, fetchedAt) {
    const c = json && json.current;
    if (!c) return null;
    const temp = finiteOrNull(c.temperature_2m);
    const wind = finiteOrNull(c.wind_speed_10m);
    if (temp === null || wind === null) return null;
    return {
      place: location?.name || null,
      tempC: Math.round(temp),
      feelsC: finiteOrNull(c.apparent_temperature) === null
        ? null : Math.round(finiteOrNull(c.apparent_temperature)),
      condition: conditionLabel(c.weather_code),
      windKmh: Math.round(wind),
      gustsKmh: finiteOrNull(c.wind_gusts_10m) === null
        ? null : Math.round(finiteOrNull(c.wind_gusts_10m)),
      observedAt: typeof c.time === 'string' ? c.time : null,
      fetchedAt: fetchedAt || null,
      source: WEATHER_SOURCE
    };
  }

  // Strict numeric read: Open-Meteo uses null for missing values,
  // and Number(null) is 0 — a missing reading must stay null,
  // never become a plausible-looking zero.
  function numOrNull(v) {
    if (v === null || v === undefined || v === '' ||
        typeof v === 'boolean') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function round1(v) {
    const n = numOrNull(v);
    return n === null ? null : Math.round(n * 10) / 10;
  }
  function round0(v) {
    const n = numOrNull(v);
    return n === null ? null : Math.round(n);
  }
  function strOrNull(v) {
    return typeof v === 'string' && v ? v : null;
  }
  // Open-Meteo local ISO shapes only: a corrupt/hand-edited
  // payload or cache must never reach Intl formatting or the
  // panel as an arbitrary string ("Invalid Date" throws).
  function dateOrNull(v) {
    if (typeof v !== 'string') return null;
    const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return dt.getUTCFullYear() === +m[1] &&
      dt.getUTCMonth() === +m[2] - 1 &&
      dt.getUTCDate() === +m[3] ? v : null;
  }
  function dateTimeOrNull(v) {
    if (typeof v !== 'string') return null;
    const m = v.match(
      /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/);
    if (!m || !dateOrNull(m[1]) ||
        +m[2] > 23 || +m[3] > 59) return null;
    return v;
  }
  function at(arr, i) {
    return Array.isArray(arr) ? arr[i] : undefined;
  }

  // Parse the full Open-Meteo forecast (WEATHER_FULL_URL) into
  // current + next-48-hours + 7-day shapes, or null when the
  // payload is not usable (no current temperature — caller shows
  // unavailable). Individual missing readings stay honest nulls;
  // hourly/daily are empty arrays when the payload lacks them.
  function parseWeatherFull(json, fetchedAt) {
    const c = json && json.current;
    if (!c || typeof c !== 'object') return null;
    const temp = round1(c.temperature_2m);
    if (temp === null) return null;
    const observedAt = dateTimeOrNull(c.time);
    const current = {
      tempC: temp,
      feelsC: round1(c.apparent_temperature),
      humidity: round0(c.relative_humidity_2m),
      condition: conditionLabel(c.weather_code),
      windKmh: round0(c.wind_speed_10m),
      gustsKmh: round0(c.wind_gusts_10m),
      pressureHpa: round0(c.pressure_msl),
      observedAt
    };

    // Next 48 hours starting at the current hour. Times are
    // Europe/Dublin local ISO strings, so lexicographic order is
    // chronological order.
    const hourly = [];
    const h = json.hourly;
    if (h && Array.isArray(h.time)) {
      const hourFloor = observedAt && /^\d{4}-\d{2}-\d{2}T\d{2}/.test(observedAt)
        ? observedAt.slice(0, 13) + ':00' : null;
      let start = 0;
      if (hourFloor) {
        start = h.time.findIndex(t => typeof t === 'string' && t >= hourFloor);
        if (start === -1) start = h.time.length; // all in the past
      }
      for (let i = start; i < h.time.length && hourly.length < 48; i++) {
        const time = dateTimeOrNull(h.time[i]);
        if (!time) continue;
        hourly.push({
          time,
          tempC: round1(at(h.temperature_2m, i)),
          feelsC: round1(at(h.apparent_temperature, i)),
          rainProb: round0(at(h.precipitation_probability, i)),
          rainMm: round1(at(h.precipitation, i)),
          condition: conditionLabel(at(h.weather_code, i)),
          windKmh: round0(at(h.wind_speed_10m, i)),
          gustsKmh: round0(at(h.wind_gusts_10m, i)),
          humidity: round0(at(h.relative_humidity_2m, i))
        });
      }
    }

    const daily = [];
    const d = json.daily;
    if (d && Array.isArray(d.time)) {
      for (let i = 0; i < d.time.length && daily.length < 7; i++) {
        const date = dateOrNull(d.time[i]);
        if (!date) continue;
        daily.push({
          date,
          condition: conditionLabel(at(d.weather_code, i)),
          maxC: round1(at(d.temperature_2m_max, i)),
          minC: round1(at(d.temperature_2m_min, i)),
          feelsMaxC: round1(at(d.apparent_temperature_max, i)),
          feelsMinC: round1(at(d.apparent_temperature_min, i)),
          sunrise: dateTimeOrNull(at(d.sunrise, i)),
          sunset: dateTimeOrNull(at(d.sunset, i)),
          rainMm: round1(at(d.precipitation_sum, i)),
          rainProb: round0(at(d.precipitation_probability_max, i)),
          windKmh: round0(at(d.wind_speed_10m_max, i)),
          gustsKmh: round0(at(d.wind_gusts_10m_max, i))
        });
      }
    }

    return {
      place: location?.name || null,
      current, hourly, daily,
      fetchedAt: fetchedAt || null,
      source: WEATHER_SOURCE
    };
  }

  // Map a value series to SVG-style points: x spread across the
  // width by original index (nulls skipped, gaps preserved), y
  // inverted so the max sits at the top pad. Flat series (or a
  // single point) sit on the vertical middle — never NaN.
  function weatherChartPoints(values, width, height, pad) {
    if (!Array.isArray(values)) return [];
    const w = numOrNull(width), hgt = numOrNull(height);
    if (w === null || hgt === null || w <= 0 || hgt <= 0) return [];
    const p = Math.max(0, numOrNull(pad) || 0);
    const padX = Math.min(p, w / 2), padY = Math.min(p, hgt / 2);
    const pts = [];
    let min = Infinity, max = -Infinity;
    values.forEach((v, i) => {
      if (typeof v !== 'number' || !Number.isFinite(v)) return;
      pts.push({ i, value: v });
      if (v < min) min = v;
      if (v > max) max = v;
    });
    if (!pts.length) return [];
    const last = values.length - 1;
    const round2 = n => Math.round(n * 100) / 100;
    return pts.map(({ i, value }) => ({
      x: round2(last === 0 ? w / 2
        : padX + (i / last) * (w - 2 * padX)),
      y: round2(max === min ? hgt / 2
        : padY + (1 - (value - min) / (max - min)) * (hgt - 2 * padY)),
      value
    }));
  }

  const NEWS_FEEDS = [
    { source: 'BBC World', take: 3, primary: true, hosts: ['bbc.co.uk', 'bbc.com'], feedHosts: ['feeds.bbci.co.uk'],
      url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
    { source: 'BBC Business', take: 2, primary: true, hosts: ['bbc.co.uk', 'bbc.com'], feedHosts: ['feeds.bbci.co.uk'],
      url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
    { source: 'BBC Technology', take: 2, primary: true, hosts: ['bbc.co.uk', 'bbc.com'], feedHosts: ['feeds.bbci.co.uk'],
      url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' },
    { source: 'CNN (via Google News)', take: 3, primary: true,
      hosts: ['cnn.com', 'news.google.com'], feedHosts: ['news.google.com'],
      url: 'https://news.google.com/rss/search?q=site:cnn.com+when:1d&hl=en-US&gl=US&ceid=US:en' },
    { source: 'Fox News', take: 3, primary: true, hosts: ['foxnews.com'], feedHosts: ['moxie.foxnews.com'],
      url: 'https://moxie.foxnews.com/google-publisher/latest.xml' },
    { source: 'Fox News World', take: 2, primary: true, hosts: ['foxnews.com'], feedHosts: ['moxie.foxnews.com'],
      url: 'https://moxie.foxnews.com/google-publisher/world.xml' },
    { source: 'G1 Brasil (secondary)', take: 3, hosts: ['g1.globo.com', 'globo.com'], feedHosts: ['g1.globo.com'],
      url: 'https://g1.globo.com/rss/g1/' },
    { source: 'NYT World (secondary)', take: 3, hosts: ['nytimes.com'], feedHosts: ['rss.nytimes.com'],
      url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
    { source: 'The Guardian World (secondary)', take: 3, hosts: ['theguardian.com'], feedHosts: ['www.theguardian.com'],
      url: 'https://www.theguardian.com/world/rss' },
    { source: 'Evening Standard (secondary)', take: 2, hosts: ['standard.co.uk'], feedHosts: ['www.standard.co.uk'],
      url: 'https://www.standard.co.uk/news/rss' }
  ];
  // A headline link may only point at its own source's hosts — a
  // compromised feed or poisoned cache cannot dress a lookalike
  // site in a BBC/G1/NYT label.
  function linkAllowed(link, source) {
    let host;
    try { host = new URL(link).hostname.toLowerCase(); }
    catch { return false; }
    const feed = NEWS_FEEDS.find(f => f.source === source);
    const hosts = feed ? feed.hosts
      : NEWS_FEEDS.flatMap(f => f.hosts);
    return hosts.some(h => host === h || host.endsWith('.' + h));
  }
  const NEWS_MAX = 5; // v0.16: shorter news block under weather/today

  function decodeEntities(s) {
    return String(s || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => safeCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => safeCodePoint(parseInt(d, 10)))
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  function safeCodePoint(n) {
    return (Number.isFinite(n) && n > 0 && n <= 0x10FFFF)
      ? String.fromCodePoint(n) : '';
  }
  function tagText(itemXml, tag) {
    const m = itemXml.match(new RegExp(
      '<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'));
    return m ? decodeEntities(m[1]) : '';
  }
  // Parse RSS 2.0 items. Only https links survive (the rail opens
  // them through the existing approval-gated hands.openUrl, which
  // also enforces https). Titles are length-capped; pubDate kept
  // as epoch ms or null — never guessed.
  const IMAGE_HOSTS={
    BBC:['bbci.co.uk','bbc.co.uk'],CNN:['cnn.com','cnn.io'],Fox:['foxnews.com'],
    G1:['globo.com','glbimg.com'],NYT:['nytimes.com','nyt.com'],
    'The Guardian':['guim.co.uk'],'Evening Standard':['standard.co.uk']
  };
  function imageAllowed(value,source){
    if(typeof value!=='string'||value.length>2000)return false;
    try{const u=new URL(value);const key=Object.keys(IMAGE_HOSTS).find(k=>String(source).startsWith(k));
      return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!!key&&IMAGE_HOSTS[key].some(h=>u.hostname===h||u.hostname.endsWith('.'+h));
    }catch{return false;}
  }
  function rssImage(block,source){
    const tags=block.match(/<(?:media:thumbnail|media:content|enclosure)\b[^>]*>/gi)||[];
    for(const tag of tags){if(/<enclosure/i.test(tag)&&!/type=["']image\//i.test(tag))continue;
      if(/medium=["'](?:video|audio)/i.test(tag))continue;
      const m=tag.match(/\burl\s*=\s*(["'])(.*?)\1/i);const u=m?decodeEntities(m[2]):'';
      if(imageAllowed(u,source))return u;
    }return null;
  }
  function parseRss(xml, source, limit) {
    const items = [];
    if (typeof xml !== 'string') return items;
    const blocks = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
    for (const block of blocks) {
      if (items.length >= (limit || 5)) break;
      const title = tagText(block, 'title').slice(0, 220);
      const link = tagText(block, 'link');
      if (!title || !/^https:\/\//i.test(link) ||
          !linkAllowed(link, source)) continue;
      const when = Date.parse(tagText(block, 'pubDate'));
      items.push({
        title, link, source: String(source || ''),
        publishedAt: Number.isFinite(when) ? when : null, image:rssImage(block,source), description:tagText(block,'description').slice(0,320)
      });
    }
    return items;
  }
  // Merge per-feed lists: dedupe by link, newest first (undated
  // last, feed order kept), cap at NEWS_MAX.
  function mergeHeadlines(lists, max) {
    const cap = max || NEWS_MAX;
    const seen = new Set();
    const all = [];
    for (const list of lists || [])
      for (const item of list || []) {
        if (!item || seen.has(item.link)) continue;
        seen.add(item.link); all.push(item);
      }
    const sorted = all
      .map((item, i) => ({ item, i }))
      .sort((a, b) => {
        const ta = a.item.publishedAt, tb = b.item.publishedAt;
        if (ta === null && tb === null) return a.i - b.i;
        if (ta === null) return 1;
        if (tb === null) return -1;
        return tb - ta || a.i - b.i;
      })
      .map(x => x.item);
    // Primary sources (BBC/CNN/Fox) get slots first; secondary
    // (G1/NYT) only fill what primary leaves. One slot per source
    // first, then newest fill the rest.
    const primary = new Set(NEWS_FEEDS.filter(f => f.primary).map(f => f.source));
    const ordered = [...sorted.filter(i => primary.has(i.source)),
                     ...sorted.filter(i => !primary.has(i.source))];
    const picked = [], pickedLinks = new Set();
    const take = (item) => { picked.push(item); pickedLinks.add(item.link); };
    // 1) one per primary source, 2) primary fill, 3) secondary.
    for (const item of ordered) {
      if (picked.length >= cap) break;
      if (!primary.has(item.source)) continue;
      if (picked.some(p => p.source === item.source)) continue;
      take(item);
    }
    for (const item of ordered) {
      if (picked.length >= cap) break;
      if (!primary.has(item.source) || pickedLinks.has(item.link)) continue;
      take(item);
    }
    for (const item of ordered) {
      if (picked.length >= cap) break;
      if (pickedLinks.has(item.link)) continue;
      take(item);
    }
    return picked.sort((a, b) =>
      (b.publishedAt || 0) - (a.publishedAt || 0));
  }

  // "12 min ago" / "3h ago" / "2d ago"; null in, '' out.
  function agoLabel(epochMs, nowMs) {
    if (!Number.isFinite(epochMs)) return '';
    const mins = Math.max(0, Math.round(((nowMs || Date.now()) - epochMs) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + ' min ago';
    const hours = Math.round(mins / 60);
    if (hours < 48) return hours + 'h ago';
    return Math.round(hours / 24) + 'd ago';
  }
  // Cache is stale once older than the refresh interval; the rail
  // labels it with its fetch time instead of pretending it is live.
  const REFRESH_MS = 30 * 60 * 1000;
  function isStale(fetchedAt, nowMs) {
    return !Number.isFinite(fetchedAt) ||
      ((nowMs || Date.now()) - fetchedAt) > REFRESH_MS;
  }

  const api = {
    configureWeather, get location(){return location;}, get WEATHER_URL(){return weatherUrl();}, get WEATHER_FULL_URL(){return weatherUrl(true);}, WEATHER_SOURCE,
    NEWS_FEEDS, NEWS_MAX,
    REFRESH_MS, conditionLabel, parseWeather, parseWeatherFull,
    weatherChartPoints, parseRss,
    mergeHeadlines, agoLabel, isStale, linkAllowed, imageAllowed
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisRail = api;
})(typeof window !== 'undefined' ? window : globalThis);
