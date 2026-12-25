'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../renderer/lockin.js');
const { createSpotify, toUri } = require('../spotify.js'), { createQuiet, ON, OFF } = require('../quiet.js');
const LINK = 'https://open.spotify.com/playlist/37i9dQZF1DWWEJlAGA9gs0?si=abc', URI = 'spotify:playlist:37i9dQZF1DWWEJlAGA9gs0';

test('lock in: how he says it, in both languages', () => {
  for (const t of ['lock in', 'JARVIS, lock in.', 'lock-in mode', "let's lock in", 'modo lock in', 'ativa o lock in', 'vamos dar lock in', 'modo foco']) assert.equal(L.detect(t)?.action, 'start', t);
  assert.equal(L.detect('lock in for 50 minutes').minutes, 50);
  assert.equal(L.detect('lock in por uma hora e meia').minutes, 90);
  assert.equal(L.detect('lock in para escrever o roteiro').task, 'Escrever o roteiro');
  for (const t of ['lock in the price at 50', 'what is lock in mode?', 'I will lock in my choice', 'terminei']) assert.equal(L.detect(t), null, t);
  for (const t of ['sair do lock in', 'exit lock in', 'lock out']) assert.equal(L.detect(t)?.action, 'stop', t);
  assert.equal(L.detect('terminei', { active: true }).action, 'stop');
});
test('lock in: the summary says only what was held', () => {
  const s = L.begin({ now: 0, minutes: 25 }); assert.ok(L.active()); assert.equal(L.left(60000), 24 * 60000);
  L.hold('reminders', 'ligar para o banco'); assert.equal(L.end(25 * 60000), s); assert.equal(L.active(), false); assert.equal(L.hold('agents', 'x'), false);
  const pt = L.summary({ ms: s.ms, reminders: s.reminders, headlines: [], emails: null }, 'pt');
  assert.match(pt, /25 minutos/); assert.match(pt, /ligar para o banco/); assert.doesNotMatch(pt, /e-mail|manchete/);
  assert.match(L.summary({ ms: 6e6 }, 'en'), /Nothing reached JARVIS/);
  assert.doesNotMatch(L.summary({ ms: 6e6, task: 'Secret', reminders: ['Bank'], hidden: true }, 'en'), /Secret|Bank/);
});
test('lock in settings keep a sane volume and playlist', () => {
  assert.deepEqual(L.settings(null), L.DEFAULTS); assert.equal(L.settings({ volume: 900 }).volume, 100); assert.ok(toUri(L.PLAYLIST));
});

function mac(reply) { const calls = []; return { calls, execFile: (cmd, args, o, cb) => { calls.push(args); const r = reply(args) || {}; cb(r.err || null, r.out || '', r.stderr || ''); } }; }
const make = m => createSpotify({ execFile: m.execFile, platform: 'darwin', exists: () => true, wait: async () => {} });
test('spotify: only Spotify links, passed as arguments', () => {
  assert.equal(toUri(LINK), URI); assert.equal(toUri('https://evil.example/playlist/37i9dQZF1DWWEJlAGA9gs0'), null); assert.equal(toUri('" & do shell script "x'), null);
});
test('spotify: plays, then puts the volume and shuffle back', async () => {
  const m = mac(() => ({ out: 'playing\n70\nfalse\nGoldberg Variations\nBach\n' })), s = make(m);
  const r = await s.play({ uri: LINK, volume: 40 });
  assert.equal(r.ok, true); assert.equal(r.track, 'Goldberg Variations'); assert.ok(m.calls.some(a => a.includes(URI) && a.includes('40')));
  await s.rest(); assert.deepEqual(m.calls.at(-1).slice(-2), ['70', 'false']);
  const n = m.calls.length; await s.rest(); assert.equal(m.calls.length, n);
});
test('spotify: a refusal and a missing app are named', async () => {
  assert.equal((await make(mac(() => ({ err: new Error('x'), stderr: 'Not authorized to send Apple events (-1743)' }))).play({ uri: LINK })).error, 'permission');
  assert.equal((await createSpotify({ execFile: () => {}, platform: 'darwin', exists: () => false }).play({ uri: LINK })).error, 'missing');
  assert.equal((await make(mac(() => ({}))).play({ uri: 'nope' })).error, 'link');
});
test('quiet: his own reminders stay visible and silent; recording holds everything', () => {
  const sent = [], q = createQuiet({ notify: n => { sent.push(n); return true; }, platform: 'linux' });
  q.gate({ body: 'a' }); q.set('lockin', true); q.gate({ body: 'b' }); q.gate({ body: 'c' }, 'reminder');
  assert.deepEqual(sent.map(n => [n.body, !!n.silent]), [['a', false], ['c', true]]);
  q.set('recording', true); q.gate({ body: 'd' }, 'reminder'); assert.equal(sent.length, 2);
  assert.equal(q.set('recording', false).held, 2); assert.equal(q.set('other', true).ok, false);
});
test('quiet: Do Not Disturb only through both of his own shortcuts', async () => {
  const m = mac(a => ({ out: a[0] === 'list' ? ON + '\n' : '' })), q = createQuiet({ notify() {}, execFile: m.execFile, platform: 'darwin' });
  assert.equal((await q.macFocus(true)).error, 'missing'); assert.equal(m.calls.length, 1);
  const both = mac(a => ({ out: a[0] === 'list' ? ON + '\n' + OFF + '\n' : '' })), q2 = createQuiet({ notify() {}, execFile: both.execFile, platform: 'darwin' });
  assert.equal((await q2.macFocus(true)).ok, true); assert.deepEqual(both.calls.at(-1), ['run', ON]);
  await q2.macFocus(false); assert.deepEqual(both.calls.at(-1), ['run', OFF]);
});

test('what he says unasked keeps the chosen voice, and never opens a question about money', () => {
  const read = f => require('node:fs').readFileSync(require('node:path').join(__dirname, '../renderer', f), 'utf8');
  const app = read('app.js');
  assert.doesNotMatch(app + read('scenes.js'), /systemOnly/);
  assert.match(app, /if\(unasked&&room==='approval'&&!inVoiceSession\)paidOff=true;\s+else if\(room==='approval'/);
});
