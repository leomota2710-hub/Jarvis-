'use strict';
// One version, one source: package.json. Everything else that shows it is written from there.
//   node scripts/version.js check                         is every file on the version of package.json?
//   node scripts/version.js 0.51.2.2 notas/some-note.md   move every file to a version, with the texts of its note
// All the new texts are built and verified in memory first. If one file is not as expected, nothing is written.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { execFileSync } = require('node:child_process'), { isDeepStrictEqual: same } = require('node:util');

const FILES = ['package.json', 'package-lock.json', 'renderer/index.html', 'renderer/panels.js', 'renderer/changelog.js', 'CHANGELOG.md'];
const V = String.raw`\d+(?:\.\d+){2,3}`, SECTION = new RegExp(`^## v(${V}) `, 'gm');
const BADGE = new RegExp(`(<span class="buildVersion">v)(${V})(</span>)`, 'g');
const STAGE = new RegExp(String.raw`(detail: ')v(${V}): ((?:[^'\\\n]|\\.)*)(')`, 'g');
const FIRST = 'const CHANGELOG = [\n';

const compare = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const versionOf = title => (new RegExp(`v(${V})`).exec(title) || [])[1];
function only(file, text, pattern) {
  const found = [...text.matchAll(pattern)];
  if (found.length !== 1) throw new Error(`${file}: expected the version in one place, found ${found.length}`);
  return found[0];
}
// Runs a browser file that also exports itself for Node, from its text.
function load(file, text) {
  const module = { exports: {} };
  try { vm.runInNewContext(text, { module }, { filename: file }); } catch (e) { throw new Error(`${file}: ${e.message}`); }
  return JSON.parse(JSON.stringify(module.exports));
}
const entriesOf = text => { const list = load('renderer/changelog.js', text).CHANGELOG; if (!Array.isArray(list) || !list.length) throw new Error('renderer/changelog.js: no entries'); return list; };
const json = (file, text) => { try { return JSON.parse(text); } catch (e) { throw new Error(`${file}: ${e.message}`); } };
const read = root => Object.fromEntries(FILES.map(f => { try { return [f, fs.readFileSync(path.join(root, f), 'utf8')]; } catch { throw new Error(`${f}: cannot be read`); } }));

// The panel shows the version in its one current stage. Anywhere else it would be history.
function currentStage(text) {
  const now = (load('renderer/panels.js', text).JARVIS_STAGES || []).filter(s => s.status === 'current');
  if (now.length !== 1) throw new Error(`renderer/panels.js: expected one current stage, found ${now.length}`);
  return now[0];
}

function shown(text) {
  const lock = json('package-lock.json', text['package-lock.json']), md = [...text['CHANGELOG.md'].matchAll(SECTION)][0];
  return {
    'package-lock.json': lock.version,
    'package-lock.json (packages)': lock.packages?.['']?.version,
    'renderer/index.html': only('renderer/index.html', text['renderer/index.html'], BADGE)[2],
    'renderer/panels.js': only('renderer/panels.js', text['renderer/panels.js'], STAGE) && (new RegExp(`^v(${V}): `).exec(currentStage(text['renderer/panels.js']).detail) || [])[1],
    'renderer/changelog.js': versionOf(entriesOf(text['renderer/changelog.js'])[0].title),
    'CHANGELOG.md': md && md[1]
  };
}
function check(root) {
  const text = read(root), version = json('package.json', text['package.json']).version;
  return { version, wrong: Object.entries(shown(text)).filter(([, v]) => v !== version).map(([file, v]) => `${file} shows ${v || 'no version'}, package.json says ${version}`) };
}

// The part of the note between "## Texto da versão" and the next "## ".
function parseNote(text) {
  const part = text.split(/^## Texto da versão[^\n]*\n/m)[1]?.split(/^## /m)[0];
  if (!part) throw new Error('note: "## Texto da versão" is missing');
  const field = name => { const v = new RegExp(`^${name}: (.+)$`, 'm').exec(part)?.[1].trim(); if (!v) throw new Error(`note: "${name}:" is missing`); return v; };
  const note = { date: field('Data'), who: field('Quem'), app: field('App'), stage: field('Estágio'), body: part.split('\n').filter(l => /^(- |  +\S)/.test(l)).join('\n') };
  const day = new Date(note.date + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(note.date) || isNaN(day) || day.toISOString().slice(0, 10) !== note.date) throw new Error('note: "Data:" must be a real day, as 2026-12-31');
  if (!note.body) throw new Error('note: the list of changes is missing');
  return note;
}

function build(text, version, note) {
  if (!new RegExp(`^${V}$`).test(version)) throw new Error('version: use three or four numbers, as 0.51.2.2');
  const quote = s => s.replace(/[\\']/g, '\\$&'), out = {};
  const old = entriesOf(text['renderer/changelog.js']), top = versionOf(old[0].title), again = top === version;
  if (!again && (!top || compare(version, top) <= 0)) throw new Error(`version: ${version} is not after ${top}`);
  shown(text);

  // package.json and the lock: only the version may differ afterwards.
  const swap = (file, pattern, times) => {
    const found = [...text[file].matchAll(pattern)].length;
    if (found !== times) throw new Error(`${file}: expected the version in ${times} place(s), found ${found}`);
    out[file] = text[file].replace(pattern, (_, a, b) => a + version + b);
    const before = json(file, text[file]), after = json(file, out[file]);
    before.version = version; if (times === 2) before.packages[''].version = version;
    if (!same(before, after)) throw new Error(`${file}: more than the version would change`);
  };
  swap('package.json', /^(  "version": ")[^"]*(")/gm, 1);
  swap('package-lock.json', /(^\{\n  "name": "[^"]*",\n  "version": "|^    "": \{\n      "name": "[^"]*",\n      "version": ")[^"]*(")/gm, 2);

  out['renderer/index.html'] = text['renderer/index.html'].replace(BADGE, (_, a, b, c) => a + version + c);
  out['renderer/panels.js'] = text['renderer/panels.js'].replace(STAGE, (_, a, b, c, d) => `${a}v${version}: ${quote(note.stage)}${d}`);
  if (currentStage(out['renderer/panels.js']).detail !== `v${version}: ${note.stage}`) throw new Error('renderer/panels.js: the version is not in the current stage');

  // The two changelogs: one entry at the top. The same version again rewrites only its own entry.
  const app = text['renderer/changelog.js'], at = app.indexOf(FIRST) + FIRST.length;
  if (at < FIRST.length) throw new Error('renderer/changelog.js: the list was not found');
  const entry = { date: note.date, title: `v${version} ${note.app}` }, rest = again ? app.indexOf('\n', at) + 1 : at;
  out['renderer/changelog.js'] = `${app.slice(0, at)}    { date: '${entry.date}', title: '${quote(entry.title)}' },\n${app.slice(rest)}`;
  if (!same(entriesOf(out['renderer/changelog.js']), [entry, ...old.slice(again ? 1 : 0)])) throw new Error('renderer/changelog.js: an old entry would change');

  const md = text['CHANGELOG.md'], sections = [...md.matchAll(SECTION)];
  if (!sections.length || sections[0][1] !== top) throw new Error(`CHANGELOG.md: the first section is not v${top}`);
  const keep = again ? (sections[1] ? sections[1].index : md.length) : sections[0].index;
  out['CHANGELOG.md'] = `${md.slice(0, sections[0].index)}## v${version} — ${note.date.split('-').reverse().join('/')} (${note.who})\n\n${note.body}\n\n${md.slice(keep)}`;
  return out;
}

// `delivered` is the version already on main: its entries are history and are not written again.
function set(root, version, noteText, delivered) {
  if (delivered && compare(version, delivered) <= 0) throw new Error(`version: ${delivered} is already on main`);
  const text = read(root), out = build(text, version, parseNote(noteText));
  const wrong = Object.entries(shown(out)).filter(([, v]) => v !== version);
  if (wrong.length) throw new Error(`${wrong[0][0]}: would still show ${wrong[0][1]}`);
  const changed = FILES.filter(f => out[f] !== text[f]);
  for (const f of changed) fs.writeFileSync(path.join(root, f + '.new'), out[f]);
  for (const f of changed) fs.renameSync(path.join(root, f + '.new'), path.join(root, f));
  return changed;
}

function onMain(root) {
  try { return JSON.parse(execFileSync('git', ['show', 'origin/main:package.json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).version; } catch { throw new Error('version: origin/main cannot be read. Run git fetch origin main first'); }
}

module.exports = { FILES, check, set, compare, versionOf, entriesOf, SECTION };
if (require.main === module) {
  const root = path.join(__dirname, '..'), [what, note] = process.argv.slice(2);
  try {
    if (what === 'check') {
      const { version, wrong } = check(root);
      if (wrong.length) throw new Error(wrong.join('\n'));
      console.log(`v${version} in every file`);
    } else if (what && note) console.log(`v${what}: ${set(root, what, fs.readFileSync(note, 'utf8'), onMain(root)).join(', ') || 'nothing to change'}`);
    else throw new Error('use: node scripts/version.js check | <version> <note.md>');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
