// Jarvis right rail (v0.15.0): Galway weather + news headlines.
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

  // Galway, Ireland. Fixed: Leo asked for Galway weather; no
  // geolocation permission, no location tracking.
  const GALWAY = { name: 'Galway', latitude: 53.2707, longitude: -9.0568 };
  const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast' +
    '?latitude=' + GALWAY.latitude + '&longitude=' + GALWAY.longitude +
    '&current=temperature_2m,apparent_temperature,weather_code,' +
    'wind_speed_10m,wind_gusts_10m' +
    '&timezone=Europe%2FDublin';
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
      place: GALWAY.name,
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

  // Fixed allowlist — main process fetches exactly these, nothing
  // the renderer asks for. `take` caps items per feed so no single
  // source floods the rail; merged list is newest-first, capped.
  const NEWS_FEEDS = [
    { source: 'BBC World', take: 3, hosts: ['bbc.co.uk', 'bbc.com'],
      url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
    { source: 'BBC Business', take: 2, hosts: ['bbc.co.uk', 'bbc.com'],
      url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
    { source: 'BBC Technology', take: 2, hosts: ['bbc.co.uk', 'bbc.com'],
      url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' },
    { source: 'G1 Brasil', take: 2, hosts: ['g1.globo.com', 'globo.com'],
      url: 'https://g1.globo.com/rss/g1/' },
    { source: 'NYT World', take: 2, hosts: ['nytimes.com'],
      url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' }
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
        publishedAt: Number.isFinite(when) ? when : null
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
    // One slot per source first (G1 Brasil must not be crowded out
    // by faster feeds), then newest fill the rest.
    const picked = [], pickedLinks = new Set();
    for (const item of sorted) {
      if (picked.length >= cap) break;
      if (picked.some(p => p.source === item.source)) continue;
      picked.push(item); pickedLinks.add(item.link);
    }
    for (const item of sorted) {
      if (picked.length >= cap) break;
      if (pickedLinks.has(item.link)) continue;
      picked.push(item); pickedLinks.add(item.link);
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
    GALWAY, WEATHER_URL, WEATHER_SOURCE, NEWS_FEEDS, NEWS_MAX,
    REFRESH_MS, conditionLabel, parseWeather, parseRss,
    mergeHeadlines, agoLabel, isStale, linkAllowed
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisRail = api;
})(typeof window !== 'undefined' ? window : globalThis);
