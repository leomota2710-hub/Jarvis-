'use strict';
// The paid round. It asks only what is missing or out of date, saves each answer as soon as
// it is paid for, and never starts a request that could go over the limit he agreed to.
const Engine = require('./engine'), Commander = require('../renderer/commander'), Brain = require('../renderer/brain');
const { keyOf } = Engine, bytes = v => Buffer.byteLength(JSON.stringify(v));
const cost = (model, inputTokens, outputTokens) => Brain.intelligence.costFor(model, { inputTokens, outputTokens });
// More tokens than real text uses, as in commander.js, so the real price cannot be higher.
const most = body => cost(body.model, Math.ceil(bytes(body) / 2) + 1500, body.max_tokens);

// again: also what is up to date. Each job is one case: 'answer' (and its judge) or only 'judge'.
async function jobsFor({ ids = Engine.AGENTS.map(a => a.id), book = Engine.load(), again = false, model = Engine.MODELS[0] } = {}) {
  const jobs = [], { agents } = await Engine.report(book);
  for (const a of agents.filter(x => ids.includes(x.id))) for (const c of a.cases) {
    const need = again || ['missing', 'stale'].includes(c.status) ? 'answer' : c.quality.state !== 'judged' && c.answer ? 'judge' : '';
    if (need) jobs.push({ id: a.id, kind: c.kind, need, size: need === 'answer' ? bytes(await Engine.firstRequest(a.id, c.kind, model)) : 0 });
  }
  return jobs;
}
// Typical spend, thinking included. An estimate until the first round is measured.
function estimate(jobs, model) {
  const sum = (out, rounds, judge) => jobs.reduce((n, j) => {
    const input = j.size / 3.6, turns = Engine.caseOf(j.id, j.kind).pages ? rounds : 1;
    return n + (j.need === 'answer' ? cost(model, input * turns + (turns - 1) * 1200, out + (turns - 1) * 200) : 0) + cost(Engine.JUDGE, 2500, judge);
  }, 0);
  const low = sum(700, 2, 300), high = sum(2000, 3, 1000);
  return { low, high, limit: Math.min(20, Math.max(0.25, Math.ceil(high * 1.3 * 100) / 100)) };
}

// request(body) -> {data, costUsd}. hold(usd) -> {ok, id | error} and settle(id, cost) keep the
// monthly ceiling of the app: what is held stays charged when nobody knows the real price.
async function round({ jobs, model = Engine.MODELS[0], limit, request, hold, settle, book, save, say = () => {}, signal, wait = ms => new Promise(r => setTimeout(r, ms)), now = () => new Date().toISOString(), parallel = 3 }) {
  if (!Engine.MODELS.includes(model) || !(limit > 0 && limit <= 20)) throw Error('invalid');
  const stop = new AbortController(), out = { done: 0, failed: [], spent: 0, stopped: '', detail: '' }; let held = 0, broken = 0;
  const halt = (why, detail = '') => { if (!out.stopped) { out.stopped = why; out.detail = String(detail).slice(0, 300); } stop.abort(); };
  if (signal) { if (signal.aborted) halt('cancelled'); else signal.addEventListener('abort', () => halt('cancelled'), { once: true }); }
  async function pay(body) {
    const top = most(body);
    for (let attempt = 0; ; attempt++) {
      if (stop.signal.aborted) throw Object.assign(Error('stopped'), { status: 400 });
      if (out.spent + held + top > limit + 1e-9) { halt('limit'); throw Object.assign(Error('limit'), { status: 400 }); }
      const h = hold(top);
      if (!h?.ok) { halt(h?.error || 'unavailable'); throw Object.assign(Error('held'), { status: 400 }); }
      held += top;
      let r, failure = null;
      try { r = await request(body); } catch (e) { failure = e || Error('failed'); }
      held -= top;
      if (!failure) { const known = Number.isFinite(r?.costUsd) && r.costUsd >= 0; settle(h.id, known ? r.costUsd : null); const paid = known ? r.costUsd : top; out.spent += paid; return { data: r.data, costUsd: paid }; }
      // Refused before any work: nothing was billed. Anything else may have been.
      const free = failure.status > 0 && failure.status < 500;
      settle(h.id, free ? 0 : null); if (!free) out.spent += top;
      if (failure.status === 429 && attempt < 3) { await wait([5000, 15000, 30000][attempt]); continue; }
      if (free) halt(failure.status === 429 ? 'rate' : [401, 403].includes(failure.status) ? 'key' : failure.status === 402 || /credit balance/i.test(failure.detail || '') ? 'credit' : 'request', failure.detail || '');
      throw failure;
    }
  }
  async function one(j) {
    const key = keyOf(j.id, j.kind); let paid = 0;
    const ask = async body => { const r = await pay(body); paid += r.costUsd; return r; };
    if (j.need === 'answer') {
      const print = await Engine.fingerprint(j.id, j.kind), r = await Engine.perform(j.id, j.kind, { model, request: ask, signal: stop.signal });
      if (r.failed) { if (!stop.signal.aborted) { out.failed.push(key); say({ key, failed: r.failed }); if (++broken >= 3) halt('provider', r.detail); } return; }
      broken = 0;
      book.cases[key] = { model, at: now(), print, error: r.error, answer: r.answer, ...(r.plan ? { plan: r.plan } : {}), searches: r.searches, cost: paid, quality: null }; save(book);
    }
    const rec = book.cases[key];
    if (rec.answer) {
      const before = paid; let items = null;
      try { items = Engine.readJudge(j.id, j.kind, (await ask(Engine.judgeRequest(j.id, j.kind, rec.answer))).data); } catch { /* the answer is kept, without a judge */ }
      if (items) rec.quality = { model: Engine.JUDGE, at: now(), print: Engine.judgePrint(j.id, j.kind, rec.answer), items }; else if (!stop.signal.aborted) out.failed.push(key + ' (judge)');
      rec.cost = (j.need === 'answer' ? 0 : rec.cost) + (j.need === 'answer' ? paid : paid - before); save(book);
    }
    out.done++; say({ key, done: out.done, of: jobs.length, spent: out.spent });
  }
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, async () => { while (queue.length && !stop.signal.aborted) await one(queue.shift()); }));
  return { ...out, left: jobs.length - out.done };
}
module.exports = { jobsFor, estimate, most, round };
