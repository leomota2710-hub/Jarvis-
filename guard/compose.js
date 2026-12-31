'use strict';
// Text that used to be put together in the window and is now put together here: the
// prompts built around material this process fetched, the weather request, and the
// spoken day. The window names what it wants; the words come from this side.
const fs = require('node:fs'), path = require('node:path');
const load = n => require('../renderer/' + n);
const Brain = load('brain'), Power = load('power'), Story = load('news-story'), Cinema = load('cinema'), Rituals = load('rituals');
const Council = load('council'), Dispatch = load('dispatch'), Intents = load('intents'), Rail = load('rail');
const Day = load('daybrief'), Sharing = load('sharing'), Training = load('training'), Dash = load('dashboard');
const SentinelView = load('sentinel-view'), Watchtower = load('watchtower'), Personality = load('personality'), User = load('username');
const P = require('./privacy');

const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
const langOf = v => v === 'pt' ? 'pt' : 'en';
const bounded = (map, k, v, max) => { map.delete(k); map.set(k, v); while (map.size > max) map.delete(map.keys().next().value); };
const href = u => Intents.validateUrl(u) || String(u);

// Public material this process fetched itself.
function createMaterial(dir) {
  const file = dir ? path.join(dir, 'public-headlines.json') : null;
  const news = new Map(), pages = new Map(), found = new Map(), pictures = new Set();
  let latest = { items: [], fetchedAt: 0 };
  const imgKey = u => { try { return new URL(u).href; } catch { return ''; } };
  const picture = u => { const k = typeof u === 'string' && imgKey(u); if (!k) return; pictures.add(k); if (pictures.size > 1500) pictures.delete(pictures.values().next().value); };
  const add = items => { for (const i of items) if (i && typeof i.link === 'string' && typeof i.title === 'string') { bounded(news, i.link, i, 200); picture(i.image); } };
  let shots = [];
  if (file) try { const v = JSON.parse(fs.readFileSync(file, 'utf8')); if (Array.isArray(v.items)) { latest = { items: v.items.slice(0, 40), fetchedAt: Number(v.fetchedAt) || 0 }; add(v.older || []); add(latest.items); shots = (v.shots || []).slice(-300); shots.forEach(picture); } } catch {}
  const save = () => { if (file) try { fs.writeFileSync(file, JSON.stringify({ ...latest, older: [...news.values()].slice(-80), shots: shots.slice(-300) }), { mode: 0o600 }); } catch {} };
  return {
    headlines(items, fetchedAt) { if (!items.length) return; latest = { items, fetchedAt }; add(items); save(); },
    latest: () => latest,
    headline: link => news.get(link),
    page(asked, page) {
      bounded(pages, href(asked), page, 40);
      const pics = (page.images || []).map(p => p?.url).filter(u => typeof u === 'string');
      if (pics.length) { pics.forEach(picture); shots.push(...pics); shots = shots.slice(-300); save(); }
    },
    searched(query, sources) { bounded(found, query, sources, 40); },
    pageOf: u => pages.get(href(u)) || null,
    foundFor: q => found.get(String(q).trim().slice(0, 300)) || [],
    // Any other address the window asks the network for is refused.
    mayLoad: u => pictures.has(imgKey(u))
  };
}

// A prompt rebuilt from its named parts. `subject` is the part he gave himself.
function recipe(r, m, { clip = '', video = null, verdict = null, mac = null } = {}) {
  const lang = langOf(r?.lang), safe = Brain.redactSecrets, subject = str(r?.subject, 4000).trim();
  switch (r?.kind) {
    case 'research': return subject ? { text: Rituals.researchPrompt(subject, lang), subject, kind: r.kind } : null;
    case 'council': return subject ? { text: Council.councilPrompt(subject, lang), subject, purpose: 'conversation', kind: r.kind } : null;
    case 'review': return str(r.subject, 8000).trim() ? { text: (lang === 'pt' ? 'Revise independentemente esta tarefa; indique riscos e um próximo passo. ' : 'Independently review this task; give risks and a next step. ') + str(r.subject, 8000), subject: str(r.subject, 8000), purpose: 'conversation' } : null;
    case 'verdict': return verdict ? { subject: '', purpose: 'conversation', cats: ['health'], kind: r.kind,
      text: (lang === 'pt' ? 'Explica este veredito de treino em linguagem simples e diz o que fazias hoje, sem contradizer o treinador: ' : 'Explain this training verdict in plain language and say what you would do today, without contradicting the coach: ') + verdict(lang, r.live === true) } : null;
    case 'mac': return mac ? { subject: '', purpose: 'conversation', kind: r.kind,
      text: 'Here is a read-only scan of my Mac. Give me short recommendations to improve it, biggest wins first. ' + mac() } : null;
    case 'clipboard': return clip.trim() ? { text: Power.summarisePrompt('clipboard', lang) + '\n\n---\n' + safe(clip).slice(0, 6000), subject: '', clip: true } : null;
    case 'web': {
      const q = safe(str(r.subject, 300)), rows = m.foundFor(q);
      if (!q || !rows.length) return null;
      return { text: Power.researchPrompt(q, rows.map(s => ({ title: safe(s.title || ''), url: safe(s.url || ''), snippet: safe(s.snippet || ''), text: safe(s.text || '') })), lang), subject: q };
    }
    case 'page': {
      const page = m.pageOf(str(r.url, 2048));
      return page ? { text: Power.summarisePrompt('page', lang) + '\n\nSource: ' + safe(page.url) + '\nTitle: ' + safe(page.title || '') + '\n\n---\n' + safe(page.text).slice(0, 6000), subject: '' } : null;
    }
    case 'headlines': {
      const items = (Array.isArray(r.links) ? r.links : []).slice(0, 40).map(l => m.headline(l));
      return items.length && items.every(Boolean) ? { text: safe(Cinema.briefPrompt(items, lang)), subject: '' } : null;
    }
    case 'story': {
      const item = m.headline(r.link); if (!item) return null;
      const page = m.pageOf(item.link), sources = r.others === true ? m.foundFor(item.title) : [];
      const mat = r.report === true ? Story.reportMaterial(item, page, sources) : Story.material(item, page, Story.hasArticle(page, item) ? [] : sources);
      return { text: safe(Story.storyPrompt(item, mat, lang, r.report === true ? { report: true } : undefined)), subject: '', kind: 'story' };
    }
    case 'agent': {
      const note = r.video === 'picked' && video ? '\nVideo: ' + video.name + (video.duration ? ' (' + video.duration + 's)' : '') + (video.ffmpeg ? '; ffmpeg available (' + video.version + ')' : '; ffmpeg NOT found on this Mac — render via Muse')
        : r.video === 'none' ? '\nNo video file picked yet — User to choose the file.' : '';
      const text = subject && Dispatch.agentPrompt(str(r.agent, 60), safe(subject) + note, lang);
      return text ? { text, subject } : null;
    }
    default: return null;
  }
}

// The weather leaves only from here, and only with his permission for this use.
function createWeather({ config, privacy, fetchImpl }) {
  Rail.configureWeather(config);
  const got = {}, flying = {};
  async function get(full, fresh) {
    const url = full ? Rail.WEATHER_FULL_URL : Rail.WEATHER_URL, k = full ? 'full' : 'now';
    if (!url) return { ok: false, error: 'unconfigured' };
    if (!privacy.allowed('location', 'weather')) return { ok: false, error: 'privacy' };
    if (!fresh && got[k] && !Rail.isStale(got[k].fetchedAt, Date.now())) return { ok: true, data: got[k] };
    return flying[k] ||= (async () => {
      try {
        const res = await (fetchImpl || global.fetch)(url, { signal: AbortSignal.timeout(10000), redirect: 'error' });
        if (!res.ok) return { ok: false, error: 'unavailable' };
        const body = await res.json(), data = full ? Rail.parseWeatherFull(body, Date.now()) : Rail.parseWeather(body, Date.now());
        if (!data) return { ok: false, error: 'unavailable' };
        got[k] = data; return { ok: true, data };
      } catch { return { ok: false, error: 'unavailable' }; }
    })().finally(() => { flying[k] = null; });
  }
  async function day() {
    if (!Rail.WEATHER_FULL_URL) return { configured: false };
    const [now, full] = await Promise.all([get(false), get(true)]);
    return { configured: true, place: Rail.location?.name, now: now.data || null, daily: full.data?.daily || [] };
  }
  return { get, day };
}

const within = (ms, work) => { let t; return Promise.race([Promise.resolve().then(work).catch(() => null), new Promise(r => { t = setTimeout(r, ms, null); })]).finally(() => clearTimeout(t)); };
const DAY_PARTS = ['location', 'health', 'email', 'calendar', 'reminders', 'memories', 'profile'];

// The spoken briefing. src: {get(action), has(key), health(), mail(), events(), news(), weather(), view(purpose, vault), name(), recording()}
async function spokenDay(ask, privacy, src) {
  const lang = langOf(ask.lang), publicOnly = ask.publicOnly === true || src.recording(), memory = ask.memory !== false && !publicOnly;
  const may = Object.fromEntries(DAY_PARTS.map(c => [c, !publicOnly && privacy.allowed(c, 'voice')]));
  const withNote = may.calendar && may.memories && may.email && may.health && may.location;
  const vault = async purpose => { if (ask.memory === false || !ask.vault) return null; const v = await within(6000, () => src.view(purpose, str(ask.vault, 1000))); return v?.ok ? v : null; };
  const get = a => { try { const r = src.get(a); return r?.ok ? r : null; } catch { return null; } };
  const garmin = may.health && await src.has('garmin');
  const [weather, news, live, note, plan, mail, cal] = await Promise.all([
    may.location ? within(12000, src.weather) : null, within(10000, src.news), garmin ? within(14000, src.health) : null,
    withNote ? vault('briefing') : null, may.health ? vault('training') : null,
    may.email ? within(18000, src.mail) : null, may.calendar ? within(5000, src.events) : null]);
  let health = null;
  if (may.health) {
    if (!garmin) health = { connected: false };
    else if (live?.error) health = { connected: true, error: live.error };
    else if (!live) health = { connected: true, error: lang === 'pt' ? 'tempo esgotado' : 'timed out' };
    else {
      const v = Training.verdict({ summary: live.summary, series: live.series, plan: ask.memory !== false ? plan?.plan || Training.coachPlan('', '', new Date()) : null, now: new Date(), lang });
      health = { connected: true, summary: live.summary, series: live.series, performance: live.performance, pain: v.pain, call: v.verdict, verdict: v.verdict === 'unknown' ? '' : v.headline };
    }
  }
  // The calendar kept in the window: every word of it counts as calendar.
  let events = [];
  if (may.calendar) {
    const own = Dash.localEvents(ask.events).map(({ id, date, time, title }) => ({ id, date, time, title })), today = Dash.dateKey(new Date());
    events = [...own, ...SentinelView.newTo(SentinelView.calendarRows(cal?.rows, cal?.source?.at), Dash.localEvents(own))].filter(e => e.date >= today);
  }
  const input = { now: Date.now(), lang, formal: ask.formal !== false, publicOnly, emptyNote: Rituals.parseBriefingNote(''), note: note?.note || null, watchtower: Watchtower,
    events, googleStatus: may.calendar ? cal?.source || { state: 'unavailable' } : undefined,
    weather: weather || (may.location ? { configured: !!Rail.WEATHER_FULL_URL } : null), health,
    first: ask.first === true, turn: Number.isInteger(ask.turn) && ask.turn >= 0 ? ask.turn % 1000 : 0, sarcasm: Personality.normalizeTraits({ sarcasm: ask.sarcasm }).sarcasm,
    mail: may.email ? mail || { ok: false, error: 'timeout' } : null, core: memory && may.memories ? get('core-list') : null, about: null,
    goals: memory && may.memories ? get('strategy-list')?.goals || null : null, reminders: may.reminders ? get('reminder-list') : null,
    news: news?.items?.length ? { items: news.items, fetchedAt: news.fetchedAt } : { items: [], fetchedAt: undefined } };
  const before = global.JarvisUser?.name();
  let out;
  // Only for this synchronous moment, so nothing else in this process starts using his name.
  try { User.setName(may.profile ? src.name() : ''); out = Sharing.briefing(input, may, Day.compose); }
  finally { User.setName(before === 'User' ? '' : before); }
  return { ...out, text: Brain.redactSecrets(out.text), share: P.uniq(out.share) };
}

module.exports = { createMaterial, createWeather, recipe, spokenDay };
