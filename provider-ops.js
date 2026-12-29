'use strict';
// Named provider operations. The renderer asks for a result. Keys, the live-voice
// secret and the Garmin token stay in this process.
const crypto = require('node:crypto');
const Brain = require('./renderer/brain');
const Voice = require('./renderer/voice');
const Garmin = require('./renderer/garmin');
const Reference = require('./renderer/reference');
const Realtime = require('./renderer/realtime');

const PAID = new Set(['brain-routed', 'brain', 'vision', 'claude', 'transcribe', 'speak', 'youtube']);
const OPS = new Set([...PAID, 'garmin-health', 'garmin-runs', 'garmin-run-file', 'realtime-open', 'realtime-answer', 'realtime-ready', 'realtime-close']);
const AI = ['meta', 'anthropic', 'openai', 'google', 'garmin'];

function configured(values) {
  const v = values || {};
  return { meta: !!v.meta, anthropic: !!v.anthropic, openai: !!v.openai, google: !!v.google, garmin: !!v.garmin };
}
function scrub(text, secrets) {
  let s = Brain.redactSecrets(String(text || ''));
  for (const secret of secrets) if (secret) s = s.split(secret).join('[redacted key]');
  return s.slice(0, 300);
}
function fail(error, extra) { return { ok: false, error, ...extra }; }

function createProviderOps({ loadCredentials, holdOpen, holdUse, spendRoom, fetchImpl, WebSocketImpl } = {}) {
  const sessions = new Map();
  const runs = new Map();
  const fetchFn = fetchImpl || global.fetch;

  async function secrets() {
    const loaded = await loadCredentials();
    return loaded.values;
  }
  function publicError(err, values) {
    return scrub(err && err.message ? err.message : err, AI.map(k => values && values[k]).concat([...(sessions.values())].map(s => s.secret), [...runs.values()].map(r => r.token)));
  }
  async function paid(holdId, op, usd) {
    if (typeof holdId !== 'string' || !holdId) return fail('spend');
    const open = typeof holdOpen === 'function' ? holdOpen(holdId) : null;
    if (!open || open.ok !== true) return fail('spend');
    const room = typeof spendRoom === 'function' ? spendRoom() : { ok: false };
    if (!room || room.ok !== true) return fail('spend');
    if (room.blocked === true) return fail('blocked');
    const declared = typeof usd === 'number' ? usd : open.usd;
    const used = typeof holdUse === 'function' ? holdUse(holdId, op, declared) : null;
    if (!used || used.ok !== true) return fail('spend');
    return null;
  }
  function keyOf(values, name) {
    const key = values && values[name];
    return typeof key === 'string' && key ? key : '';
  }
  // Live voice is priced after the reply. Each step that can start a charge reads the budget again.
  function liveRoom(grant) {
    const room = typeof spendRoom === 'function' ? spendRoom() : { ok: false };
    if (!room || room.ok !== true) return fail('spend');
    if (room.blocked === true) return fail('blocked');
    if (room.left !== null && room.left <= 0 && grant?.over !== true) return fail('ceiling');
    if (room.left === null && grant?.approved !== true) return fail('approval');
    return null;
  }

  async function run(op, payload) {
    if (!OPS.has(op)) return fail('invalid');
    const p = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
    if (PAID.has(op)) {
      const blocked = await paid(p.holdId, op, p.usd);
      if (blocked) return blocked;
    }
    let values;
    try { values = await secrets(); }
    catch { return fail('unavailable'); }
    try {
      if (op === 'brain-routed') {
        const settings = p.settings && typeof p.settings === 'object' ? { ...p.settings, keys: Brain.normalizeKeys(values).keys } : { keys: Brain.normalizeKeys(values).keys };
        const result = await Brain.callBrainRouted({ ...p, settings, fetchImpl: fetchFn });
        return { ok: true, result };
      }
      if (op === 'brain') {
        const provider = p.provider;
        const apiKey = keyOf(values, provider);
        if (!apiKey) return fail('nokey');
        const result = await Brain.callBrain({ ...p, apiKey, fetchImpl: fetchFn });
        return { ok: true, result };
      }
      if (op === 'vision') {
        const result = await Brain.callVision({ ...p, settings: { ...(p.settings || {}), keys: Brain.normalizeKeys(values).keys }, fetchImpl: fetchFn });
        return { ok: true, result };
      }
      if (op === 'claude') {
        const apiKey = keyOf(values, 'anthropic');
        if (!apiKey) return fail('nokey');
        if (!p.body || typeof p.body !== 'object') return fail('invalid');
        const result = await Brain.claudeMessage({ apiKey, body: p.body, fetchImpl: fetchFn });
        return { ok: true, result };
      }
      if (op === 'transcribe') {
        const apiKey = keyOf(values, 'openai');
        if (!apiKey) return fail('nokey');
        if (!p.bytes) return fail('invalid');
        const blob = new Blob([p.bytes], { type: typeof p.type === 'string' ? p.type : 'audio/webm' });
        const result = await Voice.transcribeAudio({ blob, apiKey, timeoutMs: p.timeoutMs, fetchImpl: fetchFn });
        return { ok: true, result };
      }
      if (op === 'speak') {
        const apiKey = keyOf(values, 'openai');
        if (!apiKey) return fail('nokey');
        const result = await Voice.synthesizeSpeech({ ...p, apiKey, fetchImpl: fetchFn, WebSocketImpl });
        return { ok: true, result };
      }
      if (op === 'youtube') {
        const apiKey = keyOf(values, 'google');
        if (!apiKey) return fail('nokey');
        const result = await Reference.watchYoutube({ url: p.url, seconds: p.seconds, lang: p.lang, apiKey, fetchImpl: fetchFn });
        return { ok: true, result };
      }
      if (op === 'garmin-health') {
        const apiKey = keyOf(values, 'garmin');
        if (!apiKey) return fail('nokey');
        const result = await Garmin.fetchHealth(apiKey, { performance: p.performance === true, day: p.day === true, fetchFn });
        return { ok: true, result };
      }
      if (op === 'garmin-runs') {
        const apiKey = keyOf(values, 'garmin');
        if (!apiKey) return fail('nokey');
        const opened = await Garmin.openRuns(apiKey, { fetchFn });
        const id = crypto.randomUUID();
        runs.set(id, opened);
        return { ok: true, result: { id, list: opened.list } };
      }
      if (op === 'garmin-run-file') {
        const opened = runs.get(p.id);
        if (!opened || typeof p.activityId !== 'string') return fail('invalid');
        const file = await opened.file(p.activityId);
        return { ok: true, result: file };
      }
      if (op === 'realtime-open') {
        const apiKey = keyOf(values, 'openai');
        if (!apiKey) return fail('nokey');
        const grant = { over: p.over === true, approved: p.approved === true };
        const denied = liveRoom(grant);
        if (denied) return denied;
        const again = liveRoom(grant);
        if (again) return again;
        const body = Realtime.buildClientSecretBody({
          model: p.model, voice: p.voice, instructions: p.instructions, vad: p.vad, eagerness: p.eagerness,
          noiseReduction: p.noiseReduction, transcriptionModel: p.transcriptionModel, accentSteer: p.accentSteer, tools: p.tools
        });
        const res = await fetchFn(Realtime.CLIENT_SECRETS_URL, { method: 'POST', headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.value) return fail('provider', { status: res.status, detail: scrub(data.error && data.error.message, [apiKey]) });
        const id = crypto.randomUUID();
        sessions.set(id, { secret: data.value, model: p.model, over: grant.over, approved: grant.approved });
        return { ok: true, result: { id, model: typeof p.model === 'string' ? p.model : Realtime.MODELS[0] } };
      }
      if (op === 'realtime-answer') {
        const session = sessions.get(p.id);
        if (!session || typeof p.sdp !== 'string' || !p.sdp) return fail('invalid');
        const denied = liveRoom(session);
        if (denied) { sessions.delete(p.id); return denied; }
        const res = await fetchFn(Realtime.CALLS_URL, { method: 'POST', headers: { authorization: 'Bearer ' + session.secret, 'content-type': 'application/sdp' }, body: p.sdp });
        const answer = await res.text();
        if (!res.ok) return fail('provider', { status: res.status });
        return { ok: true, result: { sdp: answer } };
      }
      if (op === 'realtime-ready') {
        const session = sessions.get(p.id);
        if (!session) return fail('invalid');
        const denied = liveRoom(session);
        if (denied) { sessions.delete(p.id); return denied; }
        return { ok: true };
      }
      if (op === 'realtime-close') {
        sessions.delete(p.id);
        return { ok: true };
      }
      return fail('invalid');
    } catch (err) {
      return fail('provider', { status: err && err.status, detail: publicError(err, values) });
    }
  }

  return { run, configured, scrub };
}

module.exports = { createProviderOps, configured, PAID, OPS };
