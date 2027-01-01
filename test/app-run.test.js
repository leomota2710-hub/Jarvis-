'use strict';
// What counts as "the app was tested": the list of scripts, the verdict of each one, and the last word on GitHub.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process');
const { SCRIPTS, MANUAL, runOne, pool, main } = require('./e2e/run'), { all, mac } = require('../scripts/ci-verdict');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
function folder(t, files) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-run-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text); return dir; }

test('every script of test/e2e runs on GitHub or says why it does not', () => {
  const there = fs.readdirSync(path.join(__dirname, 'e2e')).filter(f => f.endsWith('.js') && f !== 'run.js').map(f => f.slice(0, -3)).sort();
  assert.deepEqual([...Object.keys(SCRIPTS), ...Object.keys(MANUAL)].sort(), there);
  for (const [name, line] of Object.entries(SCRIPTS)) assert.ok(read(`test/e2e/${name}.js`).includes(line), name);
});

test('the nine scripts of reference stay, and an empty list is not a pass', async () => {
  for (const name of ['agent-tests-approval', 'agent-tests', 'cortex', 'decisions', 'exception', 'memory-review', 'personal-notes', 'sentinel', 'voice']) assert.ok(SCRIPTS[name], name);
  await assert.rejects(main({}), /nothing was tested/);
});

test('a script passes only when it reaches its own end', async t => {
  const dir = folder(t, {
    'good.js': "console.log('GOOD OK')", 'broken.js': "console.log('GOOD OK'); throw new Error('x')", 'skipped.js': "console.log('nothing to do')",
    'almost.js': "console.log('NOT GOOD OK yet')", 'killed.js': "console.log('GOOD OK'); process.kill(process.pid, 'SIGTERM'); setTimeout(() => {}, 5000)", 'stuck.js': "console.log('GOOD OK'); setInterval(() => {}, 1000)"
  });
  const run = async (name, minutes) => (await runOne(process.execPath, [path.join(dir, name + '.js')], 'GOOD OK', { folder: dir, minutes })).fault;
  assert.equal(await run('good'), '');
  assert.match(await run('broken'), /ended with error 1/); assert.match(await run('skipped'), /ended without/); assert.match(await run('almost'), /ended without/);
  assert.match(await run('killed'), /interrupted/); assert.match(await run('stuck', 0.02), /did not end in time/);
  assert.match((await runOne(path.join(dir, 'no-engine'), [], 'GOOD OK', { folder: dir })).fault, /error/);
});

test('on GitHub, only a success of every job is an approval', () => {
  const needs = (test, app) => ({ test: { result: test }, app: { result: app } });
  assert.equal(all(needs('success', 'success'), ['test', 'app']).ok, true);
  for (const bad of ['failure', 'cancelled', 'skipped', undefined, '']) { assert.equal(all(needs('success', bad), ['test', 'app']).ok, false); assert.equal(all(needs(bad, 'success'), ['test', 'app']).ok, false); }
  assert.equal(all({}, ['test', 'app']).ok, false); assert.equal(all({}, []).ok, false);
  const areas = (result, engine) => ({ areas: { result, outputs: { engine } } });
  assert.equal(mac({ ...areas('success', 'false'), update: { result: 'skipped' } }, 'update', 'engine').ok, true);
  for (const bad of ['failure', 'cancelled', 'skipped', undefined]) assert.equal(mac({ ...areas('success', 'true'), update: { result: bad } }, 'update', 'engine').ok, false);
  assert.equal(mac({ ...areas('success', 'true'), update: { result: 'success' } }, 'update', 'engine').ok, true);
  // Not knowing whether the Mac is needed is not "not needed".
  for (const n of [{}, areas('failure', 'false'), areas('success', undefined)]) assert.equal(mac(n, 'update', 'engine').ok, false);
  for (const NEEDS of ['', 'x', '{}']) assert.equal(spawnSync(process.execPath, [path.join(root, 'scripts/ci-verdict.js'), 'test', 'app'], { env: { ...process.env, NEEDS } }).status, 1);
});

test('the workflows end in that verdict, whatever happened before', () => {
  for (const [file, job, args] of [['test.yml', 'resultado', 'test app'], ['engine-mac.yml', 'resultado-mac', '--mac update engine'], ['video-mac.yml', 'resultado-mac', '--mac edit video']]) {
    const text = read('.github/workflows/' + file), last = text.slice(text.indexOf(`\n  ${job}:\n`));
    assert.ok(last.length > 1 && /\n    if: always\(\)\n/.test(last), file); assert.ok(last.includes('node scripts/ci-verdict.js ' + args), file);
    assert.ok(last.includes('NEEDS: ${{ toJSON(needs) }}'), file); assert.ok(!/continue-on-error/.test(text), file);
  }
  assert.ok(/needs: \[test, app\]/.test(read('.github/workflows/test.yml')));
});

test('npm test fails when a test is skipped, left as todo or cancelled, when none ran, or when a file checks nothing', t => {
  // The real command of package.json, with other files.
  const flags = require('../package.json').scripts.test.split(' ').slice(1, -1);
  assert.ok(flags.includes('--test-reporter=./test/helpers/nothing-skipped.mjs') && flags.includes('--import=./test/helpers/something-checked.mjs'));
  const dir = folder(t, {
    'good.js': "require('node:test')('a',()=>require('node:assert/strict').equal(1,1))", 'plain.js': "require('assert').ok(true)", 'direct.js': "require('assert')(true)",
    'comment.js': '// nothing', 'nothing.js': '', 'only-prints.js': "console.log('PASS')", 'no-check.js': "require('node:test')('a',()=>{})", 'skip.js': "require('node:test')('a',t=>{t.skip()})", 'inner.js': "require('node:test')('a',async t=>{await t.test('b',{skip:'later'},()=>{})})",
    'todo.js': "require('node:test')('a',{todo:true},()=>{})", 'cancelled.js': "require('node:test')('a',()=>new Promise(()=>{}))"
  });
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const run = f => spawnSync(process.execPath, [...flags, path.join(dir, f)], { cwd: root, env, encoding: 'utf8' });
  for (const f of ['good.js', 'plain.js', 'direct.js']) assert.equal(run(f).status, 0, f);
  for (const f of ['comment.js', 'nothing.js', 'only-prints.js', 'no-check.js']) { const r = run(f); assert.notEqual(r.status, 0, f); assert.match(r.stdout + r.stderr, /checked nothing/, f); }
  for (const f of ['skip.js', 'inner.js', 'todo.js', 'cancelled.js', 'absent.js']) assert.notEqual(run(f).status, 0, f);
  assert.match(run('inner.js').stderr, /b \(skip: later\)/);
});

test('the slow-open warning and unanswered boxes never reach the screen in the app scripts', async () => {
  assert.match(read('test/e2e/run.js'), /HARNESS, path\.join\(__dirname, name \+ '\.js'\)/);
  const said = [], exits = [], asked = [];
  const dialog = {}, app = { on() {}, exit: code => exits.push(code) };
  require('./helpers/harness').install({ app, dialog }, line => said.push(line));
  // What memory-review does: its own dialog, counted.
  const fallback = dialog.showMessageBox; dialog.showMessageBox = async o => { asked.push(o); return { response: 1 }; };
  let reloads = 0; const win = { once() {}, isDestroyed: () => false, webContents: { once() {}, reload: () => reloads++ } };
  require('../slow-start').watch(win, o => dialog.showMessageBox(o), { after: 1 });
  await new Promise(done => setTimeout(done, 30));
  win.isDestroyed = () => true;
  assert.deepEqual([asked.length, reloads], [0, 0]); assert.match(said.join('\n'), /slow start/);
  await fallback({ message: 'invented question' }); assert.deepEqual(exits, [4]); assert.match(said.join('\n'), /unanswered dialog: invented question/);
});

test('the app scripts run a few at a time, all of them, in the order of the list', async () => {
  let now = 0, most = 0;
  const out = await pool([30, 5, 20, 1, 10], 2, async ms => { most = Math.max(most, ++now); await new Promise(done => setTimeout(done, ms)); now--; return ms; });
  assert.deepEqual(out, [30, 5, 20, 1, 10]); assert.equal(most, 2);
});
