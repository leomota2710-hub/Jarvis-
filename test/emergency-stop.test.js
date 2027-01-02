'use strict';
// E1 of the Security Foundation: the emergency stop, and the money gaps closed with it.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const M = require('../mnemonic-store');
const I = require('../renderer/intelligence'), Brain = require('../renderer/brain'), Voice = require('../renderer/voice');

async function fixture(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-stop-'));
  let at = new Date('2027-03-10T12:00:00Z'), s = M.createStore(dir, () => at);
  const app = {
    c: (a, p) => s.dispatch(a, p),
    get ledger() { return s.company.ledger; },
    clock: d => { at = new Date(d); },
    reopen: () => { s.close(); s = M.createStore(dir, () => at); },
    start: p => s.dispatch('company-task-start', { use: true, usd: 0.1, ...p })
  };
  app.c('company-settings', { ceiling: 10, dailyCeiling: 1 });
  try { await run(app); } finally { s.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}

test('the emergency stop blocks every paid start, survives a restart and pauses the agents', () => fixture(app => {
  assert.equal(app.start().ok, true);
  assert.equal(app.ledger.stop().ok, true);
  assert.equal(app.start().error, 'stopped');
  assert.equal(app.start({ use: false }).error, 'paused');
  assert.equal(app.c('company-get').stopped, true);
  app.reopen();
  assert.equal(app.start().error, 'stopped');
  // Resuming the agents does not take the stop off.
  app.c('company-settings', { paused: false });
  assert.equal(app.start().error, 'stopped');
  app.ledger.unstop(app.ledger.generation());
  assert.equal(app.start().ok, true);
}));

test('a real cost above the reservation holds new reservations until it is acknowledged', () => fixture(app => {
  const h = app.start();
  app.c('company-task-finish', { id: h.id, cost: 0.4 });
  assert.equal(app.start().error, 'overrun');
  app.reopen();
  assert.equal(app.start().error, 'overrun');
  assert.ok(Math.abs(app.c('company-get').overrun - 0.3) < 1e-9);
  app.ledger.acknowledge(app.ledger.overrunSeq());
  assert.equal(app.start().ok, true);
}));

test('setting the clock or the time zone back does not open a new day', () => fixture(app => {
  assert.equal(app.start({ usd: 0.9 }).ok, true);
  app.clock('2027-03-09T12:00:00Z');
  assert.equal(app.start({ usd: 0.5 }).error, 'ceiling');
  assert.equal(app.c('company-get').clockBack, true);
  app.clock('2027-03-11T12:00:00Z');
  assert.equal(app.start({ usd: 0.5 }).ok, true);
}));

test('a yes about an earlier excess does not clear a newer one', () => fixture(app => {
  const a = app.start(), b = app.start();
  app.c('company-task-finish', { id: a.id, cost: 0.2 });
  const asked = app.ledger.overrunSeq();
  app.c('company-task-finish', { id: b.id, cost: 0.2 });
  assert.equal(app.ledger.acknowledge(asked).error, 'stale');
  assert.equal(app.start().error, 'overrun');
}));

test('spending recorded before the update is not handed out again under Dublin\'s date', () => {
  // A Mac west of Ireland: 22:00 there is already the next day in Dublin.
  const { DatabaseSync } = require('node:sqlite'), { createCompany } = require('../company-store');
  const tz = process.env.TZ; process.env.TZ = 'America/Sao_Paulo';
  try {
    const db = new DatabaseSync(':memory:'), at = () => new Date('2027-04-01T01:00:00Z');
    db.exec('CREATE TABLE company_spend(month TEXT PRIMARY KEY, usd REAL NOT NULL); CREATE TABLE company_day_spend(day TEXT PRIMARY KEY, usd REAL NOT NULL);' +
      "INSERT INTO company_spend VALUES('2027-03',4); INSERT INTO company_day_spend VALUES('2027-03-31',0.9);");
    const sources = { allowed: () => true, projects: () => [] }, company = createCompany(db, x => x, sources, at);
    company.dispatch('company-settings', { ceiling: 5, dailyCeiling: 1 });
    let card = company.dispatch('company-get');
    assert.ok(Math.abs(card.dailySpent - 0.9) < 1e-9, String(card.dailySpent));
    assert.ok(Math.abs(card.spent - 4) < 1e-9, String(card.spent));
    // Opened again: carried once only.
    card = createCompany(db, x => x, sources, at).dispatch('company-get');
    assert.ok(Math.abs(card.dailySpent - 0.9) < 1e-9); assert.ok(Math.abs(card.spent - 4) < 1e-9);
    db.close();
  } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});

test('a day already recorded later than today is not left behind, and nothing moves it back', () => fixture(app => {
  app.clock('2027-03-20T12:00:00Z');
  assert.equal(app.start({ usd: 0.9 }).ok, true);
  app.clock('2027-03-10T12:00:00Z'); app.reopen();
  assert.equal(app.start({ usd: 0.5 }).error, 'ceiling');
  assert.equal(app.ledger.resetDay, undefined);
}));

test('a commit that fails leaves the reservation in memory equal to the record', () => {
  const { DatabaseSync } = require('node:sqlite'), { createCompany } = require('../company-store');
  const db = new DatabaseSync(':memory:'), exec = db.exec.bind(db); let down = false;
  db.exec = sql => { if (down && sql === 'COMMIT') throw new Error('disk full'); return exec(sql); };
  const company = createCompany(db, x => x, { allowed: () => true, projects: () => [] }, () => new Date('2027-03-10T12:00:00Z'));
  const c = company.dispatch, spent = () => c('company-get').spent, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ' + b);
  c('company-settings', { ceiling: 10, dailyCeiling: 5 });
  const a = c('company-task-start', { use: true, usd: 0.1 }), b = c('company-task-start', { use: true, usd: 0.1 });
  down = true;
  assert.equal(company.ledger.raise(b.id, 0.5).ok, false);
  company.ledger.over(a.id, 0.4);
  down = false;
  near(spent(), 0.5); near(spent(), 0.5); // the excess landed once; the refused raise charged nothing
  c('company-task-finish', { id: a.id, cost: 0.4 }); c('company-task-finish', { id: b.id, cost: 0 });
  near(spent(), 0.4);
  db.close();
});

test('the spending day is Dublin\'s, also in summer time', () => fixture(app => {
  app.clock('2027-07-10T22:30:00Z'); // 23:30 in Dublin
  assert.equal(app.start({ usd: 0.9 }).ok, true);
  app.clock('2027-07-10T23:30:00Z'); // 00:30 on the 11th in Dublin
  assert.equal(app.start({ usd: 0.9 }).ok, true);
}));

test('a model with no verifiable price cannot be reserved, even with a yes', () => fixture(app => {
  const r = app.c('company-task-start', { use: true, model: 'muse-spark-1.3', inputTokens: 10, outputTokens: 10, confirmed: true });
  assert.equal(r.error, 'unpriced');
}));

test('every model the app can be charged for has an official price source', () => {
  for (const url of Object.values(I.PRICE_SOURCES)) assert.match(url, /^https:\/\//);
  assert.match(I.PRICE_CHECKED, /^\d{4}-\d{2}-\d{2}$/);
  for (const p of ['openai', 'anthropic']) for (const m of Brain.PROVIDERS[p].models) assert.ok(I.priced(m), m);
  for (const m of Brain.PROVIDERS.meta.models) assert.equal(I.priced(m), false, m);
  assert.ok(Voice.TRANSCRIBE_MODELS.every(m => m === 'gpt-transcribe'));
});

test('the router leaves a brain without a price aside and says so', () => {
  const r = I.routeTask('hello', { meta: 'k', openai: 'k' }, {}, 'meta');
  assert.equal(r.provider, 'openai'); assert.match(r.reason, /no verifiable price/);
  assert.equal(I.routeTask('hello', { meta: 'k' }, {}, 'auto'), null);
  const only = Brain.chooseBrain('hello', { keys: { meta: 'invented' } });
  assert.equal(only.unpriced, true);
});

test('cached tokens are counted, never dropped', () => {
  const a = I.parseUsage('anthropic', { usage: { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 1 } });
  assert.equal(a.inputTokens, 1210);
  const o = I.parseUsage('openai', { usage: { prompt_tokens: 100, completion_tokens: 1, prompt_tokens_details: { cache_write_tokens: 40 } } });
  assert.equal(o.inputTokens, 110);
});

test('the voice log masks the key shapes of every provider', () => {
  const { add, NAME } = require('../voice-log'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-log-'));
  const secrets = ['sk-invented-openai-000000', 'sk-ant-invented-000000', 'AIzaInvented00000000000', 'invented0garmin0credential0000000'];
  add(dir, { cause: 'failed', version: '1', detail: 'gpt-realtime-2.1-mini said ' + secrets.join(' and ') });
  const s = fs.readFileSync(path.join(dir, NAME), 'utf8');
  fs.rmSync(dir, { recursive: true, force: true });
  for (const k of secrets) assert.ok(!s.includes(k), k);
  assert.ok(s.includes('gpt-realtime-2.1-mini'));
});

test('a saved key can be removed from Settings', () => {
  const app = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8'), html = fs.readFileSync(path.join(__dirname, '../renderer/index.html'), 'utf8');
  for (const name of ['meta', 'anthropic', 'openai', 'google', 'garmin']) assert.ok(html.includes('id="drop-' + name + '"'), name);
  assert.match(app, /clear\[name\] = true/);
});

test('a mission stopped here is not reported as an account without credits', () => {
  const src = fs.readFileSync(path.join(__dirname, '../renderer/commander.js'), 'utf8');
  const a = src.indexOf('function reasonOf'), reasonOf = Function(src.slice(a, src.indexOf('class Stop', a)) + 'return reasonOf;')();
  for (const code of ['stopped', 'overrun', 'paused']) assert.equal(reasonOf({ code, status: 402 }), code);
  assert.equal(reasonOf({ status: 402 }), 'credit');
});
