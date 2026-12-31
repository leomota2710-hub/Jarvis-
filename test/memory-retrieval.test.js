'use strict';
// Memory retrieval contract. Invented notes only. Reproduction cases fail on 86c1284;
// preservation cases already pass there and must keep passing.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createNotes } = require('../notes');
const { readVault } = require('../vault-read');
const { createPresence } = require('../cortex/identity');
const { looksLike } = require('../cortex/decisions');
const M = require('../mnemonic-store');
const I = require('../renderer/intelligence');

const day = n => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};

const BASE = {
  'Memory/profile.md': '# Profile\nInvented person PROFILEMARK who rows.',
  'Memory/briefing.md': `Updated: ${day(0)}\n# Inbox\n- Reply to the invented rowing club\n# Channel\n- Video about invented boats\n`,
  'Memory/tasks.md': `# Tasks\n- look for kayaks ${day(0)}\n- book the invented boat\n`,
  'Memory/agents.md': '- Scout: checking invented kayaks\n',
  'Memory/training.md': '# Plan\n- today: easy run\n',
  ['Memory/journal/' + day(-1) + '.md']: '## 09:00\n- An invented question\n',
  'Sport/Rowing.md': '# Rowing\nThe turquoise paddle is in the shed.\n',
  'Home/Shed.md': '# Shed\nBehind the door, a violet kettle. Back to Rowing.\n',
  'Money/Savings.md': '# Savings\nAn invented jar with 12 coins.\n',
  'Notes/MontBlanc.md': '# Mont Blanc\nInvented climb notes for Mont Blanc.\n',
  'Notes/YouTube.md': '# YouTube\nInvented channel notes for YouTube.\n'
};

function writeVault(files) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-retrieval-')));
  for (const [rel, text] of Object.entries(files)) {
    const f = path.join(root, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  }
  return root;
}

function setup(t, files = BASE, over = {}) {
  const root = writeVault(files);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const s = { root, rec: false, allowed: true, at: 1e6 };
  const key = createPresence({ now: () => s.at, typed: 5000, talk: 120000 });
  s.key = () => key.touch();
  s.n = createNotes({
    resolve: async p => s.allowed && p === root ? root : null,
    read: async r => over.read ? over.read(r) : readVault(r),
    hidden: looksLike,
    recording: () => s.rec,
    clicked: () => false,
    typed: v => key.take(v),
    ...over.notes
  });
  s.do = (what, p) => s.n[what]({ vaultPath: root, ...p });
  s.recall = async query => {
    s.key();
    return s.do('search', { query, recall: true });
  };
  s.paths = r => (r.rows || []).map(n => (n.folder ? n.folder + '/' : '') + n.title + '.md');
  return s;
}

function answerOf(rows, query) {
  return I.rememberAnswer((rows || []).map(n => ({
    path: (n.folder ? n.folder + '/' : '') + n.title + '.md',
    text: n.excerpt || n.snippet || '',
    score: n.score
  })), query, 'en');
}

test('1 reproduction: fictional rowing query returns nothing', async t => {
  const s = setup(t);
  const r = await s.recall('o remo turquesa inventado');
  assert.equal(r.ok, true);
  assert.deepEqual(s.paths(r), []);
  assert.match(answerOf(r.rows, 'o remo turquesa inventado'), /found nothing/);
});

test('2 reproduction: nonexistent query with a generic exact term returns nothing irrelevant', async t => {
  const s = setup(t);
  const r = await s.recall('festival quasar invented');
  assert.equal(r.ok, true);
  assert.deepEqual(s.paths(r), []);
});

test('3 preservation or recovery: Portuguese rowing query finds Sport/Rowing.md', async t => {
  const s = setup(t);
  const r = await s.recall('o remo turquesa');
  assert.deepEqual(s.paths(r), ['Sport/Rowing.md']);
});

test('4 preservation: English paddle query finds Sport/Rowing.md', async t => {
  const s = setup(t);
  const r = await s.recall('turquoise paddle');
  assert.deepEqual(s.paths(r), ['Sport/Rowing.md']);
});

test('5 reproduction: two weak prefixes return nothing', async t => {
  const s = setup(t);
  const r = await s.recall('inventado turquesa');
  assert.deepEqual(s.paths(r), []);
});

test('6 reproduction: recent weak note does not outrank the older relevant note', async t => {
  const s = setup(t, {
    ...BASE,
    'Notes/RecentWeak.md': `Updated: ${day(0)}\n# Recent\nA turquoise lantern, unrelated.\n`
  });
  const r = await s.recall('turquoise paddle');
  assert.deepEqual(s.paths(r), ['Sport/Rowing.md']);
  assert.ok(!s.paths(r).includes('Notes/RecentWeak.md'));
});

test('7 reproduction: English profile question returns the invented profile', async t => {
  const s = setup(t);
  const r = await s.recall('me');
  assert.deepEqual(s.paths(r), ['Memory/profile.md']);
  assert.match(answerOf(r.rows, 'me'), /PROFILEMARK/);
});

test('8 reproduction: Portuguese profile question returns the invented profile', async t => {
  const s = setup(t);
  const r = await s.recall('mim');
  assert.deepEqual(s.paths(r), ['Memory/profile.md']);
  assert.match(answerOf(r.rows, 'mim'), /PROFILEMARK/);
});

test('9 vault without a profile reports absence', async t => {
  const files = { ...BASE };
  delete files['Memory/profile.md'];
  const s = setup(t, files);
  const r = await s.recall('me');
  assert.equal(r.ok, true);
  assert.deepEqual(s.paths(r), []);
  assert.notEqual(r.error, 'vault');
  assert.notEqual(r.error, 'unavailable');
  assert.match(answerOf(r.rows, 'me'), /found nothing/);
});

test('10 preservation: profile search without a key or click is blocked and returns no content', async t => {
  const s = setup(t);
  const r = await s.do('search', { query: 'me', recall: true });
  assert.deepEqual(r, { ok: false, error: 'person' });
  assert.doesNotMatch(JSON.stringify(r), /PROFILEMARK/);
});

test('11 preservation: classic authorization, block, then recovery after a new key', async t => {
  const s = setup(t);
  s.key();
  const first = await s.do('search', { query: 'turquoise paddle', recall: true, voice: true });
  assert.equal(first.ok, true);
  assert.deepEqual(s.paths(first), ['Sport/Rowing.md']);
  const second = await s.do('search', { query: 'turquoise paddle', recall: true, voice: true });
  assert.equal(second.error, 'person');
  s.key();
  const third = await s.do('search', { query: 'turquoise paddle', recall: true, voice: true });
  assert.equal(third.ok, true);
  assert.deepEqual(s.paths(third), ['Sport/Rowing.md']);
});

test('12 preservation: panel search for violet kettle and rowing stays as before', async t => {
  const s = setup(t);
  s.key();
  const kettle = await s.do('search', { query: 'violet kettle' });
  assert.equal(kettle.rows[0].title, 'Shed');
  s.key();
  const rowing = await s.do('search', { query: 'rowing' });
  assert.ok(rowing.rows.some(n => n.title === 'Rowing'));
});

test('13 preservation: empty or whitespace profile reports absence', async t => {
  for (const text of ['', '   \n\t  ']) {
    const s = setup(t, { ...BASE, 'Memory/profile.md': text });
    const r = await s.recall('me');
    assert.equal(r.ok, true);
    assert.deepEqual(s.paths(r), []);
    assert.match(answerOf(r.rows, 'me'), /found nothing/);
  }
});

test('14 unavailable vault or read error stays distinct from an empty profile', async t => {
  const missing = setup(t);
  missing.allowed = false;
  missing.key();
  const gone = await missing.do('search', { query: 'me', recall: true });
  assert.deepEqual(gone, { ok: false, error: 'vault' });

  const broken = setup(t, BASE, { read: async () => ({ ok: false }) });
  broken.key();
  const failed = await broken.do('search', { query: 'me', recall: true });
  assert.equal(failed.ok, false);
  assert.equal(failed.error, 'unavailable');
});

test('15 reproduction: myself returns the invented profile', async t => {
  const s = setup(t);
  const r = await s.recall('myself');
  assert.deepEqual(s.paths(r), ['Memory/profile.md']);
  assert.match(answerOf(r.rows, 'myself'), /PROFILEMARK/);
});

test('16 preservation: me and my work stays a topic search and does not open the profile', async t => {
  const s = setup(t, { ...BASE, 'Work/Desk.md': '# Desk\nInvented notes about daily work.\n' });
  const r = await s.recall('me and my work');
  assert.ok(!s.paths(r).includes('Memory/profile.md'));
  assert.ok(s.paths(r).includes('Work/Desk.md'));
});

test('17 natural accessory words still find Sport/Rowing.md', async t => {
  const s = setup(t);
  for (const query of ['o remo turquesa que eu uso', 'turquoise paddle that I use']) {
    const r = await s.recall(query);
    assert.deepEqual(s.paths(r), ['Sport/Rowing.md'], query);
  }
});

test('18 reproduction: training does not match a note that only says train', async t => {
  const s = setup(t, {
    'Notes/TrainOnly.md': '# Session\nPlease train indoors today.\n'
  });
  const r = await s.recall('training');
  assert.deepEqual(s.paths(r), []);
});

test('19 recording refuses a profile query', async t => {
  const s = setup(t);
  s.rec = true;
  s.key();
  const r = await s.do('search', { query: 'me', recall: true });
  assert.deepEqual(r, { ok: false, error: 'recording' });
  assert.doesNotMatch(JSON.stringify(r), /PROFILEMARK/);
});

test('20 preservation: unauthorized profile query leaks no personal content to the result or the log', async t => {
  const s = setup(t);
  const r = await s.do('search', { query: 'mim', recall: true, voice: true });
  assert.equal(r.error, 'person');
  assert.doesNotMatch(JSON.stringify(r), /PROFILEMARK|Invented person/);
  const log = await s.n.log();
  assert.doesNotMatch(JSON.stringify(log), /PROFILEMARK|profile|Memory/);
  assert.ok(log.rows.every(row => Object.keys(row).sort().join() === 'at,count,purpose,refused'));
});

test('21 reproduction: explicit recall retrieve does not restore a rejected note', async t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-retrieve-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let db;
  try { require('node:sqlite'); } catch { t.skip('SQLite unavailable'); return; }
  db = M.createStore(dir);
  t.after(() => db.close());
  db.dispatch('preferences', { learn: true, context: true });
  const weak = db.ledger.add({ type: 'personal', text: 'Prefiro invented lantern stories' });
  assert.equal(weak.ok, true);
  const recalled = db.dispatch('retrieve-recall', { query: 'o remo turquesa inventado' });
  assert.equal(recalled.ok, true);
  assert.deepEqual(recalled.notes, []);
});

test('22 preservation: chat retrieve keeps the previous behaviour', async t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-retrieve-chat-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let db;
  try { require('node:sqlite'); } catch { t.skip('SQLite unavailable'); return; }
  db = M.createStore(dir);
  t.after(() => db.close());
  db.dispatch('preferences', { learn: true, context: true });
  const added = db.ledger.add({ type: 'personal', text: 'Prefiro voz grave' });
  assert.equal(added.ok, true);
  assert.equal(db.dispatch('retrieve', { query: 'voz grave' }).notes.length, 1);
  assert.equal(db.dispatch('retrieve', { query: 'astronomia' }).notes.length, 0);
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(src, /ask\('retrieve', \{ query, maxChars: 2400 \}\)/);
  assert.doesNotMatch(src, /ask\('retrieve-recall'/);
});

test('23 terms split across notes return nothing', async t => {
  const s = setup(t);
  const r = await s.recall('turquoise kettle');
  assert.deepEqual(s.paths(r), []);
});

test('24 reproduction: a single generic term matching more than four notes returns absence', async t => {
  const s = setup(t);
  const r = await s.recall('invented');
  assert.equal(r.ok, true);
  assert.deepEqual(s.paths(r), []);
  assert.equal(r.ambiguous, true);
});

test('25 preservation: a single distinctive term finds Sport/Rowing.md', async t => {
  const s = setup(t);
  const r = await s.recall('turquoise');
  assert.deepEqual(s.paths(r), ['Sport/Rowing.md']);
  assert.notEqual(r.ambiguous, true);
});

test('26 invented Mont Blanc and YouTube notes are recovered', async t => {
  const s = setup(t);
  const mountain = await s.recall('Mont Blanc');
  assert.deepEqual(s.paths(mountain), ['Notes/MontBlanc.md']);
  const tube = await s.recall('YouTube');
  assert.deepEqual(s.paths(tube), ['Notes/YouTube.md']);
});

test('27 reproduction: an unknown extra term returns nothing', async t => {
  const s = setup(t);
  const r = await s.recall('remo turquesa xyzzy');
  assert.deepEqual(s.paths(r), []);
});

test('28 reproduction: a query left with no required terms returns absence', async t => {
  const s = setup(t, { ...BASE, 'Notes/Use.md': '# Use\nPlease use the invented rope.\n' });
  const r = await s.recall('use');
  assert.equal(r.ok, true);
  assert.deepEqual(s.paths(r), []);
  assert.match(answerOf(r.rows, 'use'), /found nothing/);
});

test('29 a single term with exactly four strong matches stays eligible', async t => {
  const files = {
    'A/One.md': '# One\nalpha marker\n',
    'A/Two.md': '# Two\nalpha marker\n',
    'A/Three.md': '# Three\nalpha marker\n',
    'A/Four.md': '# Four\nalpha marker\n'
  };
  const s = setup(t, files);
  const r = await s.recall('alpha');
  assert.notEqual(r.ambiguous, true);
  assert.equal(r.rows.length, 4);
});

test('30 reproduction: a single term with five strong matches returns absence and marks ambiguity', async t => {
  const files = {
    'A/One.md': '# One\nalpha marker\n',
    'A/Two.md': '# Two\nalpha marker\n',
    'A/Three.md': '# Three\nalpha marker\n',
    'A/Four.md': '# Four\nalpha marker\n',
    'A/Five.md': '# Five\nalpha marker\n'
  };
  const s = setup(t, files);
  const r = await s.recall('alpha');
  assert.equal(r.ok, true);
  assert.deepEqual(s.paths(r), []);
  assert.equal(r.ambiguous, true);
});

test('31 reproduction: recall retrieve filters before the old size cut', async t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-retrieve-cut-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let db;
  try { require('node:sqlite'); } catch { t.skip('SQLite unavailable'); return; }
  db = M.createStore(dir);
  t.after(() => db.close());
  db.dispatch('preferences', { learn: true, context: true });
  const weakTexts = [
    'Invented note: train beside the river',
    'Invented note: train before breakfast',
    'Invented note: train after the meeting',
    'Invented note: train near the harbour',
    'Invented note: train under the awning'
  ];
  for (const text of weakTexts) assert.equal(db.ledger.insert({ text, kind: 'episodic' }, 'approved', 'manual').ok, true, text);
  const legit = db.ledger.insert({ text: 'Invented note: training plan for the climb', kind: 'episodic' }, 'approved', 'manual');
  assert.equal(legit.ok, true);
  const previous = db.dispatch('retrieve', { query: 'training', maxChars: 2400 });
  assert.equal(previous.notes.length, 5);
  const recalled = db.dispatch('retrieve-recall', { query: 'training', maxChars: 2400 });
  assert.equal(recalled.ok, true);
  assert.equal(recalled.notes.length, 1);
  assert.match(recalled.notes[0].text, /training plan for the climb/);
  assert.doesNotMatch(recalled.notes.map(n => n.text).join('\n'), /\btrain\b/);
});

test('32 reproduction: translation can recover a note the old score leaves at zero', async t => {
  const note = { path: 'Sport/Rowing.md', text: '# Rowing\nThe crew met at dawn.\n' };
  assert.equal(I.scoreNote(note, I.tokenize('remo')), 0);
  const s = setup(t, { 'Sport/Rowing.md': note.text });
  const r = await s.recall('remo');
  assert.deepEqual(s.paths(r), ['Sport/Rowing.md']);
  assert.match(I.rememberAnswer([{ path: note.path, text: note.text, score: 0 }], 'remo', 'en'), /Rowing/);
});

test('33 reproduction: authorized profile query returns only Memory/profile.md', async t => {
  const s = setup(t, {
    ...BASE,
    'Memory/profile.md': '# Profile\nInvented person PROFILEMARK who rows.',
    'Notes/Other.md': '# Other\nPROFILEMARK appears here too, with rowing notes.\n'
  });
  const r = await s.recall('me');
  assert.deepEqual(s.paths(r), ['Memory/profile.md']);
  const mixed = I.rememberAnswer([
    { path: 'Memory/profile.md', text: '# Profile\nInvented person PROFILEMARK who rows.' },
    { path: 'Notes/Other.md', text: '# Other\nPROFILEMARK appears here too, with rowing notes.' },
    { path: 'Mnemosyne (local)/personal/abcd', text: 'User approved · personal · updated 2026-12-28\nPrefiro remar' }
  ], 'me', 'en');
  assert.match(mixed, /Memory\/profile\.md/);
  assert.doesNotMatch(mixed, /Notes\/Other\.md|Mnemosyne|Prefiro remar/);
});

function quotedOf(rows, voice) {
  return (rows || []).map(n => ({
    path: (n.folder ? n.folder + '/' : '') + n.title + '.md',
    text: voice ? (n.snippet || '') : (n.excerpt || n.snippet || ''),
    score: n.score,
    eligible: true
  }));
}

test('B1 reproduction: truncated voice snippet keeps a note already eligible on the original text', async t => {
  const s = setup(t, {
    'Sport/Rowing.md': '# Rowing\nThe turquoise light is on. ' + 'pad '.repeat(50) + 'The paddle is in the shed.\n'
  });
  s.key();
  const r = await s.do('search', { query: 'turquoise paddle', recall: true, voice: true });
  assert.deepEqual(s.paths(r), ['Sport/Rowing.md']);
  assert.ok((r.rows[0].snippet || '').length <= 160);
  assert.doesNotMatch(r.rows[0].snippet || '', /paddle/);
  const answer = I.rememberAnswer(quotedOf(r.rows, true), 'turquoise paddle', 'en');
  assert.match(answer, /Sport\/Rowing\.md/);
  assert.doesNotMatch(answer, /found nothing/);
  assert.ok(answer.length < 400);
});

test('B1 reproduction: a translated term after 900 characters still keeps the eligible note', async t => {
  const s = setup(t, {
    'Notes/Late.md': '# Late\n' + 'pad '.repeat(250) + 'rowing later\n'
  });
  const r = await s.recall('remo');
  assert.deepEqual(s.paths(r), ['Notes/Late.md']);
  assert.match(r.rows[0].excerpt || '', /rowing/);
  const answer = I.rememberAnswer(quotedOf(r.rows, false), 'remo', 'en');
  assert.match(answer, /Notes\/Late\.md/);
  assert.match(answer, /rowing/);
  assert.doesNotMatch(answer, /found nothing/);
  assert.ok((r.rows[0].excerpt || '').length <= 900);
});

test('B2 reproduction: only the vault-root Memory/profile.md is the profile source', async t => {
  const s = setup(t, {
    'Archive/Memory/profile.md': '# Profile\nARCHIVED PROFILEMARK must stay closed.',
    'Memory/profile.md': '# Profile\nInvented person PROFILEMARK who rows.'
  });
  const r = await s.recall('me');
  assert.deepEqual(s.paths(r), ['Memory/profile.md']);
  const answer = I.rememberAnswer([
    { path: 'Archive/Memory/profile.md', text: '# Profile\nARCHIVED PROFILEMARK must stay closed.' },
    { path: 'Memory/profile.md', text: '# Profile\nInvented person PROFILEMARK who rows.' }
  ], 'me', 'en');
  assert.match(answer, /PROFILEMARK who rows/);
  assert.doesNotMatch(answer, /ARCHIVED PROFILEMARK/);
});

test('B3 reproduction: helmet use keeps use as a required term', async t => {
  const s = setup(t, {
    'Gear/Helmet.md': '# Helmet\nThe invented helmet is on the shelf.\n'
  });
  const r = await s.recall('helmet use');
  assert.deepEqual(s.paths(r), []);
  assert.match(answerOf(r.rows, 'helmet use'), /found nothing/);
});

test('B4 reproduction: vault ambiguity is not covered by a local memory', async t => {
  const files = {
    'A/One.md': '# One\nalpha marker\n',
    'A/Two.md': '# Two\nalpha marker\n',
    'A/Three.md': '# Three\nalpha marker\n',
    'A/Four.md': '# Four\nalpha marker\n',
    'A/Five.md': '# Five\nalpha marker\n'
  };
  const s = setup(t, files);
  const vault = await s.recall('alpha');
  assert.equal(vault.ambiguous, true);
  assert.deepEqual(s.paths(vault), []);
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-retrieve-amb-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let db;
  try { require('node:sqlite'); } catch { t.skip('SQLite unavailable'); return; }
  db = M.createStore(dir);
  t.after(() => db.close());
  db.dispatch('preferences', { learn: true, context: true });
  assert.equal(db.ledger.insert({ text: 'Invented alpha marker local', kind: 'episodic' }, 'approved', 'manual').ok, true);
  const local = db.dispatch('retrieve-recall', { query: 'alpha', maxChars: 2400 });
  assert.equal(local.ok, true);
  assert.equal(local.notes.length, 1);
  const answer = I.recallAssemble(vault, local, 'alpha', 'en');
  assert.match(answer, /specify|more precisely|mais precisão|assunto/i);
  assert.doesNotMatch(answer, /found nothing|Não encontrei nada/);
  assert.doesNotMatch(answer, /alpha marker local|Mnemosyne/);
});

test('B4 reproduction: retrieve-recall distinguishes ambiguity from absence', async t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-retrieve-flag-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let db;
  try { require('node:sqlite'); } catch { t.skip('SQLite unavailable'); return; }
  db = M.createStore(dir);
  t.after(() => db.close());
  db.dispatch('preferences', { learn: true, context: true });
  const empty = db.dispatch('retrieve-recall', { query: 'xyzzy', maxChars: 2400 });
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.notes, []);
  assert.equal(empty.ambiguous, false);
  for (let i = 0; i < 5; i++) {
    assert.equal(db.ledger.insert({ text: 'Invented alpha marker ' + i, kind: 'episodic' }, 'approved', 'manual').ok, true);
  }
  const many = db.dispatch('retrieve-recall', { query: 'alpha', maxChars: 2400 });
  assert.equal(many.ok, true);
  assert.deepEqual(many.notes, []);
  assert.equal(many.ambiguous, true);
});

test('B5 reproduction: artificial mnemonic path is not relevance evidence', async t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-retrieve-meta-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let db;
  try { require('node:sqlite'); } catch { t.skip('SQLite unavailable'); return; }
  db = M.createStore(dir);
  t.after(() => db.close());
  db.dispatch('preferences', { learn: true, context: true });
  assert.equal(db.ledger.insert({ text: 'Prefiro voz grave', kind: 'episodic' }, 'approved', 'manual').ok, true);
  const recalled = db.dispatch('retrieve-recall', { query: 'mnemosyne', maxChars: 2400 });
  assert.equal(recalled.ok, true);
  assert.deepEqual(recalled.notes, []);
  assert.equal(I.recallEligible({ path: 'Mnemosyne/abc', text: 'Prefiro voz grave', local: true }, 'mnemosyne'), false);
});

test('B4 preservation: the remember path assembles vault and local results together', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
  assert.match(src, /JarvisIntelligence\.recallAssemble\(r, recalled, li\.arg, li\.lang/);
  assert.doesNotMatch(src, /rememberAnswer\(\s*settings\.useVault && !showcaseState\.active \? \[\.\.\.recalled, \.\.\.quoted\]/);
});

test('B1 reproduction: voice assembly keeps local memory within 160 characters', () => {
  const local = {
    path: 'Mnemosyne (local)/episodic/abcd',
    text: 'User approved · episodic · updated 2026-12-28\n' + 'Invented local rowing memory '.repeat(12),
    kind: 'approved-local'
  };
  const answer = I.recallAssemble(
    { ok: true, rows: [], total: 0, ambiguous: false },
    { ok: true, notes: [local], total: 1, ambiguous: false },
    'rowing',
    'en',
    true
  );
  const quoted = answer.split('**Mnemosyne (local)/episodic/abcd**\n')[1] || '';
  assert.match(answer, /rowing/);
  assert.ok(quoted.length <= 160, 'quoted length ' + quoted.length);
});

test('B3 reproduction: the eight authorized accessory suffixes still find Sport/Rowing.md', async t => {
  const s = setup(t);
  const queries = [
    'o remo turquesa que eu uso',
    'o remo turquesa que voce usa',
    'turquoise paddle that I use',
    'turquoise paddle that you use',
    'turquoise paddle that I am using',
    'turquoise paddle that you are using',
    'turquoise paddle that I used',
    'turquoise paddle that you used'
  ];
  for (const query of queries) {
    const r = await s.recall(query);
    assert.deepEqual(s.paths(r), ['Sport/Rowing.md'], query);
  }
});

test('B3 reproduction: an accessory expression outside the end of the query stays required', async t => {
  const s = setup(t);
  const r = await s.recall('that I use turquoise paddle');
  assert.deepEqual(s.paths(r), []);
});

test('additional: archived profile alone is absence', async t => {
  const s = setup(t, {
    'Archive/Memory/profile.md': '# Profile\nARCHIVED PROFILEMARK must stay closed.'
  });
  const r = await s.recall('me');
  assert.equal(r.ok, true);
  assert.deepEqual(s.paths(r), []);
  assert.match(answerOf(r.rows, 'me'), /found nothing/);
});

test('additional: four strong matches across vault and local memory stay eligible', async t => {
  const s = setup(t, {
    'A/One.md': '# One\nalpha marker\n',
    'A/Two.md': '# Two\nalpha marker\n',
    'A/Three.md': '# Three\nalpha marker\n'
  });
  const vault = await s.recall('alpha');
  assert.equal(vault.rows.length, 3);
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-retrieve-four-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let db;
  try { require('node:sqlite'); } catch { t.skip('SQLite unavailable'); return; }
  db = M.createStore(dir);
  t.after(() => db.close());
  db.dispatch('preferences', { learn: true, context: true });
  assert.equal(db.ledger.insert({ text: 'Invented alpha marker local', kind: 'episodic' }, 'approved', 'manual').ok, true);
  const local = db.dispatch('retrieve-recall', { query: 'alpha', maxChars: 2400 });
  const answer = I.recallAssemble(vault, local, 'alpha', 'en');
  assert.match(answer, /A\/One\.md/);
  assert.match(answer, /alpha marker local/);
  assert.doesNotMatch(answer, /found nothing/);
});

test('additional: five strong matches across vault and local memory return absence', async t => {
  const s = setup(t, {
    'A/One.md': '# One\nalpha marker\n',
    'A/Two.md': '# Two\nalpha marker\n',
    'A/Three.md': '# Three\nalpha marker\n',
    'A/Four.md': '# Four\nalpha marker\n'
  });
  const vault = await s.recall('alpha');
  assert.equal(vault.rows.length, 4);
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-retrieve-five-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let db;
  try { require('node:sqlite'); } catch { t.skip('SQLite unavailable'); return; }
  db = M.createStore(dir);
  t.after(() => db.close());
  db.dispatch('preferences', { learn: true, context: true });
  assert.equal(db.ledger.insert({ text: 'Invented alpha marker local', kind: 'episodic' }, 'approved', 'manual').ok, true);
  const local = db.dispatch('retrieve-recall', { query: 'alpha', maxChars: 2400 });
  const answer = I.recallAssemble(vault, local, 'alpha', 'en');
  assert.match(answer, /specify|more precisely|mais precisão|assunto/i);
  assert.doesNotMatch(answer, /found nothing|Não encontrei nada/);
  assert.doesNotMatch(answer, /A\/One\.md|alpha marker local/);
});

test('ambiguous recall asks for the subject instead of denying that memories exist', () => {
  const answer = I.recallAssemble(
    { ok: true, rows: [], total: 5, ambiguous: true },
    { ok: true, notes: [], total: 0, ambiguous: false },
    'alpha', 'pt');
  assert.match(answer, /assunto|precis/i);
  assert.doesNotMatch(answer, /Não encontrei nada|found nothing/);
});

test('recall excerpt finds an accented term after decomposed Unicode', () => {
  const text = 'a\u0301'.repeat(40) + ' O marcador inventado fica aqui. ' + 'cauda '.repeat(30);
  const excerpt = I.recallExcerpt({ path: 'Notes/Accent.md', text }, 'marcador', 36);
  assert.match(excerpt, /marcador inventado/);
  assert.ok(excerpt.length <= 36);
  const foldedQuery = I.recallExcerpt({ path: 'Notes/Cafe.md', text: 'inicio '.repeat(20) + 'O café inventado está na mesa. ' + 'fim '.repeat(20) }, 'cafe', 28);
  assert.match(foldedQuery, /café inventado/);
});

test('private recall turns stay out of summaries sent onward', () => {
  const summary = I.summariseTurns([
    { role: 'user', content: 'O que você lembra sobre o marcador inventado?', private: true },
    { role: 'assistant', content: 'Da memória partilhada: marcador inventado.', private: true },
    { role: 'user', content: 'What time is the invented meeting?' }
  ], '2026-12-29');
  assert.match(summary, /invented meeting/);
  assert.doesNotMatch(summary, /marcador inventado|lembra sobre/);
});

test('the window keeps a local recall query out of provider history, summaries and voice', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
  assert.match(src, /private:\s*li\.type === 'remember'|private:\s*true/);
  assert.match(src, /shareableHistory/);
  assert.match(src, /history: brainHistory\(\)/);
  assert.match(src, /summariseTurns/);
});
