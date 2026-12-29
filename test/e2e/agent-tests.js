'use strict';
// The tests of the agents in the real app: the tab that shows them, and a round with an
// invented key and an invented Claude, on a data folder of its own. Nothing is spent.
//   electron test/e2e/agent-tests.js <new empty folder>
const { app, BrowserWindow, safeStorage } = require('electron');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('agent-tests.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: agent-tests.js <new empty folder>'); process.exit(2); }
fs.mkdirSync(path.join(base, 'data'), { recursive: true }); require('node:os').homedir = () => base; app.setPath('userData', path.join(base, 'data'));
process.env.HTTPS_PROXY = process.env.https_proxy = 'http://127.0.0.1:9';
const E = require('../../evaluation/engine'), A = require('../../evaluation/app'), M = require('../../mnemonic-store'), file = path.join(base, 'recordings.json');
setTimeout(() => { console.error('TIMEOUT'); app.exit(1); }, 90000);
const problems = []; app.on('web-contents-created', (_e, wc) => wc.on('console-message', d => { if (d.level === 'error' && !/ERR_|Failed to load|net::/.test(d.message)) problems.push(d.message); }));
(async () => {
  // The round, before the app opens its own store.
  const store = M.createStore(path.join(base, 'data'), () => new Date(), safeStorage), say = [], text = 'RECORDEDMARK Wait 7 days. The page says so: https://example.org/drying-bowls and it is the answer you asked for.';
  assert.equal(store.dispatch('company-settings', { ceiling: 50, dailyCeiling: 100 }).ok, true);
  const fetchImpl = async (_u, init) => { const b = JSON.parse(init.body), judge = b.model === E.JUDGE; return { ok: true, json: async () => ({ stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 300 }, content: [{ type: 'text', text: judge ? JSON.stringify({ requirements: Array.from({ length: (b.messages[0].content.split('\nRequirements:\n').pop().match(/^\d+\. /gm)).length }, (_, i) => ({ why: 'WHYMARK', verdict: i > 0 ? 'kept' : 'broken' })) }) : text }] }) }; };
  const r = await A.work({ order: { ids: ['scout'], model: E.MODELS[0] }, approve: async () => true, key: 'invented-key', store, fetchImpl, file, signal: new AbortController().signal, say: x => say.push(x) });
  assert.equal(r.done, 3); assert.ok(r.spent > 0 && Math.abs(store.dispatch('company-get').spent - r.spent) < 1e-9); store.close(); assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /invented-key/); console.log('ok: the round records, charges the month and keeps no key');
  // The app reads the recordings of this test instead of those of the project.
  const read = E.load; E.load = () => read(file); const report = E.report; E.report = () => report(read(file));
  require('../../main.js'); await app.whenReady();
  while (!BrowserWindow.getAllWindows()[0]) await new Promise(x => setTimeout(x, 100));
  const win = BrowserWindow.getAllWindows()[0], page = js => win.webContents.executeJavaScript(js, true), wait = ms => new Promise(x => setTimeout(x, ms));
  if (win.webContents.isLoading()) await new Promise(x => win.webContents.once('did-finish-load', x)); await wait(1500);
  const seen = await page('jarvisAPI.agentTests()'); assert.equal(seen.ok, true); assert.equal(seen.agents.length, 25); assert.equal(seen.totals.cases.missing, 72); console.log('ok: the window reads the contract');
  await page(`(()=>{const s=document.createElement('section');s.id='testsProbe';s.className='hq';s.style.cssText='position:fixed;inset:40px;z-index:99999;overflow:auto;background:#05080d;padding:20px';document.body.append(s);JarvisHQ.mount(s,{lang:'en',tab:'tests',tests:()=>jarvisAPI.agentTests(),call:(a,p)=>jarvisAPI.mnemonic(a,p),ready:()=>false,model:()=>'claude-sonnet-5-6',ceo:'',onOpen(){},unseen:()=>false});})()`); await wait(900);
  const shown = await page(`document.querySelector('#testsProbe').textContent`); assert.match(shown, /0 of 75 tests passed with[\s\S]*npm run agents:record/); assert.match(shown, /RECORDEDMARK/); assert.match(shown, /WHYMARK/); assert.equal(await page(`document.querySelectorAll('#testsProbe .hqTest').length`), 25);
  await page(`document.querySelectorAll('#testsProbe .hqTest')[1].open=true`); if (process.env.SHOT) { win.setSize(1280, 900); await wait(500); fs.writeFileSync(process.env.SHOT, (await win.webContents.capturePage()).toPNG()); }
  console.log('ok: the tab names what failed and what has no recording');
  assert.deepEqual(problems, []); console.log('AGENT TESTS OK'); app.exit(0);
})().catch(e => { console.error('AGENT TESTS FAILED', e && e.stack || e, problems); app.exit(1); });
