'use strict';
// Phase 04: a future order must not start early. Invented phrases and a frozen clock only.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../renderer/company');
const Core = require('../renderer/agent-core');
const M = require('../mnemonic-store');
const os = require('node:os');

const agents = Core.DEFAULTS;
const now = new Date(2026, 11, 28, 9, 0); // Monday 09:00, local clock
const goal = text => { const o = P.parseOrder(text, agents); return o && o.goal || text; };
const hold = (text, opt) => P.scheduleHold(goal(text), now, Object.assign({ lang: 'pt' }, opt));

test('deferred phrases are not immediate authorization, and a subject date still is', () => {
  for (const t of ['Scout: Pesquise tênis, não agora.', 'Scout: Research shoes, not now.', 'Scout: Pesquise tênis quando eu confirmar.', 'Scout: Pesquise tênis daqui a pouco.', 'Scout: Pesquise tênis na próxima semana.', 'Scout: Pesquise tênis amanhã, quando puder.']) {
    assert.notEqual(P.scheduleOf(goal(t), now).kind, 'now', t);
    assert.equal(hold(t).start, false, t);
  }
  assert.equal(P.scheduleOf(goal('Scout: pesquise o clima de amanhã'), now).kind, 'now');
  assert.equal(hold('Scout: pesquise o clima de amanhã').start, true);
});

test('immediate orders still start, including a subject that only mentions tomorrow', () => {
  for (const t of ['Scout: pesquise tênis', 'Scout: pesquise o clima de amanhã', 'Scout: pesquise os jogos de amanhã às 10', 'Scout: pesquise tênis, depois resuma', 'Scout: research shoes', 'Scout: find out what opens tomorrow', 'Scout: pesquise o que muda daqui a 2 horas']) {
    assert.equal(P.scheduleOf(goal(t), now).kind, 'now', t);
    assert.equal(hold(t).start, true, t);
  }
});

test('future orders do not start before the scheduled time, even after a yes', () => {
  const cases = [
    ['Scout: pesquise tênis amanhã às 10', new Date(2026, 11, 29, 10, 0).getTime()],
    ['Scout: research shoes tomorrow at 10', new Date(2026, 11, 29, 10, 0).getTime()],
    ['Scout: pesquise tênis daqui a 2 horas', new Date(2026, 11, 28, 11, 0).getTime()],
    ['Scout: research shoes in 2 hours', new Date(2026, 11, 28, 11, 0).getTime()],
    ['Scout: pesquise tênis às 18', new Date(2026, 11, 28, 18, 0).getTime()],
    ['Scout: research shoes at 6pm', new Date(2026, 11, 28, 18, 0).getTime()]
  ];
  for (const [t, at] of cases) {
    const asked = hold(t);
    assert.equal(asked.start, false, t);
    assert.equal(asked.when.at, at, t);
    assert.match(asked.line, /não está disponível|not available/);
    assert.match(asked.line, /\d{2}\/\d{2}\/\d{4}/);
    // A later clock still refuses. "amanhã" is read from the clock of that check, and nothing starts.
    assert.equal(P.scheduleHold(goal(t), new Date(at - 60000), { lang: 'pt' }).start, false, t);
    assert.equal(P.scheduleHold(goal(t), new Date(at), { lang: 'pt', decision: 'yes' }).start, false, t);
    assert.equal(hold(t, { decision: 'yes' }).start, false, t);
  }
});

test('ambiguous times ask for a clock and start nothing', () => {
  for (const t of ['Scout: pesquisa tênis depois do almoço', 'Scout: research shoes after lunch', 'Scout: pesquise tênis só amanhã', 'Scout: research shoes tomorrow', 'Scout: faz isso depois', 'Scout: research shoes later', 'Scout: do the shoe research, not before 6']) {
    const asked = hold(t);
    assert.equal(asked.start, false, t);
    assert.equal(asked.reason, 'ask-time', t);
    assert.match(asked.line, /ambíguo|ambiguous/);
  }
  const answered = hold('Scout: pesquisa tênis depois do almoço', { timeReply: '14:00' });
  assert.equal(answered.start, false);
  assert.equal(answered.reason, 'unavailable');
  assert.equal(answered.when.at, new Date(2026, 11, 28, 14, 0).getTime());
  assert.match(answered.line, /14:00/);
});

test('cancelled tasks are not executed', () => {
  for (const t of ['Scout: pesquise tênis amanhã às 10', 'Scout: pesquisa tênis depois do almoço', 'Scout: pesquise tênis']) {
    const cancelled = hold(t, { decision: 'no' });
    assert.equal(cancelled.start, false, t);
    assert.equal(cancelled.reason, 'cancelled', t);
  }
  assert.equal(hold('Scout: pesquisa tênis depois do almoço', { timeReply: 'não' }).reason, 'cancelled');
  assert.equal(hold('Scout: pesquise tênis amanhã às 10', { decision: 'yes' }).start, false);
  assert.equal(hold('Scout: pesquise tênis amanhã às 10', { decision: 'yes' }).start, false);
});

test('the app refuses a future order before it creates a mission', () => {
  const app = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8');
  const run = app.slice(app.indexOf('async function runOrder'), app.indexOf('async function beginLine'));
  const give = app.slice(app.indexOf('async function giveOrder'), app.indexOf('async function startLine'));
  assert.ok(run.indexOf('scheduleHold') >= 0 && run.indexOf('scheduleHold') < run.indexOf('giveOrder'));
  assert.ok(give.indexOf('scheduleHold') >= 0 && give.indexOf('scheduleHold') < give.indexOf('core-mission-create'));
  assert.match(app, /pendingSchedule/);
  assert.doesNotMatch(app, /reminder-scheduler|createScheduler/);
});

test('phases 01 to 03 still hold: a zero daily limit blocks paid work, and a future goal is not stored', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-schedule-'));
  const s = M.createStore(dir), c = (...a) => s.dispatch(...a);
  try {
    c('company-settings', { ceiling: 1, dailyCeiling: 0 });
    assert.equal(c('company-task-start', { use: true, usd: 0.01, confirmed: true, over: true }).error, 'blocked');
    assert.equal(c('core-list').missions.length, 0);
    assert.equal(hold('Scout: pesquise tênis amanhã às 10').start, false);
    assert.equal(c('core-list').missions.length, 0);
  } finally { s.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
