'use strict';
// The free scripts of this folder in the real app, a few at a time, with invented data: npm run test:app
// On Linux without a screen: xvfb-run -a npm run test:app
// A script passes only if it ends by itself, without an error, after writing its own last line. Anything else is a failure.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');

// name of the file: the line it writes when it reached its end
const SCRIPTS = {
  'agent-tests-approval': 'APPROVAL OK', 'agent-tests': 'AGENT TESTS OK', ceilings: 'CEILINGS OK', cortex: 'CORTEX OK', decisions: 'DECISIONS OK', 'doubtful-orders': 'DOUBTFUL ORDERS OK', exception: 'EXCEPTION OK', guard: 'GUARD OK',
  'memory-review': 'MEMORY REVIEW OK', mini: 'MINI OK', 'personal-notes': 'PERSONAL NOTES OK', restart: 'RESTART OK', sentinel: 'SENTINEL OK', talk: 'TALK OK', voice: 'VOICE OK'
};
// Not run here, and why. A new file must be in one of the two lists: test/app-run.test.js checks it.
const MANUAL = {
  engine: 'needs two engines and the macOS keychain: engine-mac.yml', 'video-mac': 'needs a Mac: video-mac.yml',
  'try-exception': 'opened by a person: npm run agents:try', 'try-memory': 'opened by a person: npm run memory:try', 'try-notes': 'opened by a person, and paid with "voice": npm run notes:try'
};

// Loaded before every script, so that no native box reaches the screen.
const HARNESS = path.join(__dirname, '..', 'helpers', 'harness.js');
// All at once the load of an 8-thread Mac passes 100 and first pages take more than 20 s. APP_PARALLEL changes it.
// A whole number from 1 up, or nothing runs: zero workers would end with no failure and no test.
function atOnce(asked = process.env.APP_PARALLEL) {
  if (asked === undefined || asked === '') return Math.max(1, Math.floor(os.availableParallelism() / 2));
  if (!/^[1-9]\d*$/.test(asked) || !Number.isSafeInteger(Number(asked))) throw new Error(`APP_PARALLEL must be a whole number from 1 up, not "${asked}": nothing was tested`);
  return Number(asked);
}
// The results in the order of the list, with at most "limit" running.
async function pool(items, limit, work) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error(`cannot run ${limit} at a time: nothing was tested`);
  const results = [], queue = items.entries();
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => { for (const [i, item] of queue) results[i] = await work(item); }));
  return results;
}

function verdict({ code, signal, late, log, line }) {
  if (late) return 'did not end in time';
  if (signal) return `interrupted (${signal})`;
  if (code !== 0) return `ended with error ${code}`;
  return log.split(/\r?\n/).includes(line) ? '' : `ended without "${line}"`;
}

// The failures, after checking that every expected script gave exactly one result.
function judge(names, results) {
  const got = Array.from(results, r => typeof r?.fault === 'string' ? r.name : undefined);
  const off = [...new Set([...names, ...got])].filter(name => names.filter(n => n === name).length !== 1 || got.filter(n => n === name).length !== 1);
  if (!names.length || off.length) throw new Error(`no single result for: ${off.map(n => n || '(nothing)').join(', ') || 'any script'}. The run does not count`);
  return results.filter(r => r.fault);
}

function runOne(engine, args, line, { minutes = 4, folder }) {
  return new Promise(done => {
    let log = '', late = false, ended = false; const start = Date.now();
    const end = (code, signal) => { if (ended) return; ended = true; clearTimeout(clock); done({ fault: verdict({ code, signal, late, log, line }), log, seconds: Math.round((Date.now() - start) / 1000) }); };
    // A group of its own, so that a late script takes its helpers with it.
    const child = spawn(engine, [...args, folder], { stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
    const clock = setTimeout(() => { late = true; try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } }, minutes * 60000);
    for (const out of [child.stdout, child.stderr]) out.on('data', d => { log += d; });
    child.on('error', e => { log += e.message; end(1); });
    child.on('close', end);
  });
}

async function main(scripts = SCRIPTS, { run = pool } = {}) {
  if (!Object.keys(scripts).length) throw new Error('no script to run: nothing was tested');
  const limit = atOnce(); // before anything opens
  const engine = require('electron'), logs = process.env.APP_LOGS || fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-app-logs-'));
  fs.mkdirSync(logs, { recursive: true });
  const results = await run(Object.entries(scripts), limit, async ([name, line]) => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), `jarvis-${name}-`));
    const r = await runOne(engine, [...(process.platform === 'linux' ? ['--no-sandbox'] : []), HARNESS, path.join(__dirname, name + '.js')], line, { folder });
    fs.writeFileSync(path.join(logs, name + '.log'), r.log); fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
    console.log(`${r.fault ? 'FAIL' : 'ok  '} ${name} (${r.seconds} s)${r.fault ? ': ' + r.fault : ''}`);
    return { name, ...r };
  });
  const failed = judge(Object.keys(scripts), results);
  for (const r of failed) console.log(`\n---- ${r.name}: ${r.fault}\n${r.log.split('\n').slice(-40).join('\n')}`);
  console.log(`\n${results.length - failed.length} of ${results.length} scripts passed. Logs: ${logs}`);
  if (failed.length) process.exitCode = 1;
}

module.exports = { SCRIPTS, MANUAL, HARNESS, atOnce, verdict, judge, runOne, pool, main };
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
