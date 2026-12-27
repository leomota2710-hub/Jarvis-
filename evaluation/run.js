'use strict';
// The paid round. It asks only what is missing or out of date, saves each answer as soon as
// it is paid for, and starts no request whose reserve does not fit in the limit he agreed to.
// The reserve is a calculation, not a guarantee: a price above it is charged in full, named
// in the result, and ends the round.
const Engine = require('./engine'), Validation = require('./validation'), Commander = require('../renderer/commander'), Brain = require('../renderer/brain');
const { keyOf } = Engine, bytes = v => Buffer.byteLength(JSON.stringify(v));
const cost = (model, inputTokens, outputTokens) => Brain.intelligence.costFor(model, { inputTokens, outputTokens });
// A token never holds less than one byte of the text, so one token per byte is the ceiling of
// what we send. OVERHEAD is for what the service adds around it (tools, output format).
const OVERHEAD = 3000;
// The judge thinks before it answers, and a list cut in the middle is no judgement.
const JUDGE_ROOM = [1600, 4000];
const most = body => cost(body.model, bytes(body) + OVERHEAD, body.max_tokens);

// again: also what is up to date. Each job is one case: 'answer' (and its judge) or only 'judge'.
async function jobsFor({ ids = Engine.AGENTS.map(a => a.id), book = Engine.load(), again = false, model = Engine.MODELS[0] } = {}) {
  const jobs = [], { agents } = await Engine.report(book, { model });
  for (const a of agents.filter(x => ids.includes(x.id))) for (const c of a.cases) {
    const need = again || ['missing', 'stale'].includes(c.status) ? 'answer' : c.quality.state !== 'judged' && c.answer ? 'judge' : '';
    if (!need) continue;
    const body = need === 'answer' ? await Engine.firstRequest(a.id, c.kind, model) : Engine.judgeRequest(a.id, c.kind, c.answer);
    jobs.push({ id: a.id, kind: c.kind, need, size: need === 'answer' ? bytes(body) : 0, top: most(body) });
  }
  return jobs;
}
// The small round: the checks of validation.js that are missing or out of date, and the answers whose
// judgement is out of date. It never asks an agent again.
async function checksFor({ book = Engine.load(), again = false, model = Engine.MODELS[0] } = {}) {
  const jobs = (await jobsFor({ book, model })).filter(j => j.need === 'judge');
  for (const r of await Validation.results(book, model)) if (again || ['missing', 'stale'].includes(r.status)) {
    const bodies = await Validation.requests(r.id, model), sum = out => bodies.reduce((n, b) => n + cost(b.model, bytes(b) / 3.6, Math.min(b.max_tokens, out)), 0);
    jobs.push({ id: 'check', kind: r.id, need: 'check', low: sum(250), high: sum(1500), top: Math.max(...bodies.map(most)) });
  }
  return jobs;
}
// Typical spend, thinking included. An estimate until the first round is measured.
function estimate(jobs, model) {
  const sum = (out, rounds, judge) => jobs.reduce((n, j) => {
    if (j.need === 'check') return n + (out > 1000 ? j.high : j.low);
    const input = j.size / 3.6, turns = Engine.caseOf(j.id, j.kind).pages ? rounds : 1;
    return n + (j.need === 'answer' ? cost(model, input * turns + (turns - 1) * 1200, out + (turns - 1) * 200) : 0) + 2 * cost(Engine.JUDGE, 2500, judge) * (out > 1000 ? 1.5 : 1);
  }, 0);
  const low = sum(700, 2, 300), high = sum(2000, 3, 1000);
  // Room for one whole reserve on top, or the last requests could never start.
  const top = Math.max(0, ...jobs.map(j => j.top || 0));
  return { low, high, limit: Math.min(20, Math.max(0.25, Math.ceil((high * 1.3 + top) * 100) / 100)) };
}

// request(body) -> {data, costUsd}. hold(usd) -> {ok, id | error} and settle(id, cost) keep the
// monthly ceiling of the app: what is held stays charged when nobody knows the real price.
async function round({ jobs, model = Engine.MODELS[0], limit, request, hold, settle, book, save, say = () => {}, signal, wait = ms => new Promise(r => setTimeout(r, ms)), now = () => new Date().toISOString(), parallel = 3 }) {
  if (!Engine.MODELS.includes(model) || !(limit > 0 && limit <= 20)) throw Error('invalid');
  const stop = new AbortController(), out = { done: 0, failed: [], spent: 0, stopped: '', detail: '', overruns: [] }; let held = 0, broken = 0, waiting = [];
  const wake = () => { const list = waiting; waiting = []; for (const go of list) go(); };
  // A stopped round starts nothing new. What is already on its way is paid for, so it is
  // waited for and kept; only his own Ctrl+C cuts it.
  const halt = (why, detail = '') => { if (!out.stopped) { out.stopped = why; out.detail = String(detail).slice(0, 300); } if (why === 'cancelled') stop.abort(); wake(); };
  const refuse = why => Object.assign(Error(why), { status: 400 });
  if (signal) { if (signal.aborted) halt('cancelled'); else signal.addEventListener('abort', () => halt('cancelled'), { once: true }); }
  async function reserve(top) {
    for (;;) {
      if (out.stopped) throw refuse('stopped');
      let why = 'limit';
      if (out.spent + held + top <= limit + 1e-9) { const h = hold(top); if (h?.ok) { held += top; return h.id; } why = h?.error || 'unavailable'; }
      // Only the reserves of requests on their way are in the way: their real price frees room.
      if (['limit', 'ceiling'].includes(why) && held > 1e-9) { await new Promise(go => waiting.push(go)); continue; }
      halt(why); throw refuse(why);
    }
  }
  async function pay(body, key) {
    const top = most(body); if (!(top > 0)) { halt('unpriced'); throw refuse('unpriced'); }
    for (let attempt = 0; ; attempt++) {
      const id = await reserve(top);
      let r, failure = null;
      try { r = await request(body); } catch (e) { failure = e || Error('failed'); }
      held = Math.max(0, held - top);
      if (!failure) {
        // No price, or a price of zero for a real answer, is unknown: the reserve stays charged.
        const known = Number.isFinite(r?.costUsd) && r.costUsd > 0, paid = known ? r.costUsd : top;
        settle(id, known ? paid : null); out.spent += paid;
        if (!known) halt('unpriced');
        else if (paid > top + 1e-9) { out.overruns.push({ key, reserved: top, paid }); halt('overrun'); }
        wake(); return { data: r.data, costUsd: paid };
      }
      // Refused before any work: nothing was billed. Anything else may have been.
      const free = failure.status > 0 && failure.status < 500;
      settle(id, free ? 0 : null); if (!free) out.spent += top;
      wake();
      if (failure.status === 429 && attempt < 3) { await wait([5000, 15000, 30000][attempt]); continue; }
      if (free) halt(failure.status === 429 ? 'rate' : [401, 403].includes(failure.status) ? 'key' : failure.status === 402 || /credit balance/i.test(failure.detail || '') ? 'credit' : 'request', failure.detail || '');
      throw failure;
    }
  }
  async function one(j) {
    const key = j.need === 'check' ? 'check:' + j.kind : keyOf(j.id, j.kind, model); let paid = 0;
    const ask = async body => { const r = await pay(body, key); paid += r.costUsd; return r; };
    if (j.need === 'check') {
      const r = await Validation.perform(j.kind, { model, request: ask });
      if (r.failed) { if (!out.stopped) { out.failed.push(key); say({ key, failed: r.failed }); if (++broken >= 3) halt('provider'); } return; }
      broken = 0; (book.checks ||= {})[j.kind] = { at: now(), calls: r.calls, cost: Number(paid.toFixed(6)) }; save(book);
      out.done++; say({ key, done: out.done, of: jobs.length, spent: out.spent }); return;
    }
    if (j.need === 'answer') {
      const print = await Engine.fingerprint(j.id, j.kind, model), r = await Engine.perform(j.id, j.kind, { model, request: ask, signal: stop.signal });
      if (r.failed) { if (!out.stopped) { out.failed.push(key); say({ key, failed: r.failed }); if (++broken >= 3) halt('provider', r.detail); } return; }
      broken = 0;
      book.cases[key] = { model, at: now(), print, error: r.error, answer: r.answer, ...(r.plan ? { plan: r.plan } : {}), searches: r.searches, opened: r.opened, signals: r.signals, ...(r.served ? { served: r.served } : {}), cost: paid, quality: null }; save(book);
    }
    const rec = book.cases[key];
    if (rec.answer) {
      const before = paid, reads = []; let fault = '';
      // One reading, with one more try and more room when it cannot be read.
      const read = async () => {
        for (const tokens of JUDGE_ROOM) {
          const { data } = await ask(Engine.judgeRequest(j.id, j.kind, rec.answer, tokens)); fault = Engine.faultOf(j.id, j.kind, data);
          if (!fault) { reads.push(Engine.readJudge(j.id, j.kind, data)); return true; }
        }
        return false;
      };
      let whole = false;
      try { whole = await read() && await read() && (Engine.agree(...reads) || await read()); } catch { fault ||= 'provider'; /* the answer is kept, without a judge */ }
      if (whole) { rec.quality = { model: Engine.JUDGE, at: now(), print: Engine.judgePrint(j.id, j.kind, rec.answer), reads: reads.length, items: Engine.settled(reads) }; delete rec.fault; }
      else { if (!out.stopped) { rec.fault = fault; out.failed.push(key + ' (judge: ' + fault + ')'); } if (paid === before) return; }
      rec.cost = (j.need === 'answer' ? 0 : rec.cost) + (j.need === 'answer' ? paid : paid - before); save(book);
    }
    out.done++; say({ key, done: out.done, of: jobs.length, spent: out.spent });
  }
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, async () => { while (queue.length && !out.stopped) await one(queue.shift()); }));
  return { ...out, left: jobs.length - out.done };
}
module.exports = { OVERHEAD, jobsFor, checksFor, estimate, most, round };
