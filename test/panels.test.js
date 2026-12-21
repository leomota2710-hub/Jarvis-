// v0.15.0 in-app panels (Leo: nav clicks open a panel/screen,
// never copy a message into chat). Projects panel = building
// Jarvis itself, honest stages. Topic panels = vault lines only.
const fs = require('fs'), path = require('path'), assert = require('assert');
const P = require('../renderer/panels.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('renderer/index.html');
const css = read('renderer/styles.css');
const app = read('renderer/app.js');

// --- Jarvis build stages: honest, ordered, exactly one current ---
const stages = P.JARVIS_STAGES;
assert.ok(stages.length >= 5);
assert.strictEqual(stages.filter(s => s.status === 'current').length, 1);
assert.ok(stages.some(s => s.status === 'done'));
assert.ok(stages.some(s => s.status === 'next'));
for (const s of stages) {
  assert.ok(s.id && s.title && s.detail, 'stage complete: ' + s.id);
  assert.ok(['done', 'current', 'next'].includes(s.status));
  assert.ok(!/%/.test(s.title + s.detail),
    'no invented percentage in stage ' + s.id);
}
const current = stages.find(s => s.status === 'current');
assert.ok(/v0\.17/.test(current.detail), 'current stage is the v0.17 build');
const summary = P.stageSummary(stages);
assert.strictEqual(summary.total, stages.length);
assert.ok(/Stage \d+ of \d+/.test(summary.label));
assert.ok(!/%/.test(summary.label), 'stage label, not a percentage');
assert.ok(P.JARVIS_NEXT_STEPS.length >= 3);
for (const step of P.JARVIS_NEXT_STEPS)
  assert.ok(step.who && step.text, 'next step labelled with owner');

// --- vault topic extraction ---
const note = [
  '# Briefing', 'Updated: 2026-12-21', '',
  '## Health and training', '- Long run Sunday 18km', '- Sleep 7h12', '',
  '## Commitments', '- Brother flight Dublin to Olbia, not booked yet',
  '- Snus: strength 3, taper plan', '',
  '## Channel', '- Test video script ready, awaiting filming', '',
  '> - Template example that must not leak', '',
  '<!--', '## Snus', '- Commented template line', '-->'
].join('\n');
assert.deepStrictEqual(P.topicLines(note, 'training'),
  ['Long run Sunday 18km', 'Sleep 7h12']);
assert.deepStrictEqual(P.topicLines(note, 'flights'),
  ['Brother flight Dublin to Olbia, not booked yet']);
assert.deepStrictEqual(P.topicLines(note, 'snus'),
  ['Snus: strength 3, taper plan']);
assert.deepStrictEqual(P.topicLines(note, 'channel'),
  ['Test video script ready, awaiting filming']);
assert.deepStrictEqual(P.topicLines('', 'flights'), []);
assert.deepStrictEqual(P.topicLines(null, 'snus'), []);
assert.ok(/No Flights data in the vault yet/.test(P.emptyState('flights', 'en')));
assert.ok(/Sem dados/.test(P.emptyState('training', 'pt')));

// --- shell + CSS wiring ---
for (const id of ['panelView', 'panelTitle', 'panelBody', 'panelBack', 'panelClose'])
  assert.ok(html.includes('id="' + id + '"'), 'panel id ' + id);
assert.ok(html.indexOf('panels.js') < html.indexOf('app.js'));
assert.ok(!html.includes('id="hudPanel"'), 'old HUD overlay replaced by panel screen');
assert.ok(/body\.panel-open #left,body\.panel-open #messages/.test(css),
  'panel swaps the centre area');
assert.ok(/#panelView\[hidden\]\{display:none\}/.test(css));
assert.ok(/\.chartGrid\{/.test(css) && /\.chartCard\{/.test(css),
  'projects charts styled');
assert.ok(/body\.showcase #panelView\{max-height:42vh/.test(css),
  'explicitly requested panel shows below orb in showcase, Talk stays');
assert.ok(app.includes("if (!showcaseState.active) document.body.classList.add('panel-open')"),
  'panel-open (orb-hiding) never applied in showcase');
assert.ok(app.includes('if (on) { closePanel(); setDrawer(false); }'),
  'mini mode closes panel+drawer (no blank floating window)');
assert.ok(/body\.mini[^{]*#panelView/.test(css), 'panel hidden in mini');

// --- app routing: chips open panels, never ask()/copy a message ---
assert.ok(!app.includes('chipPrompts'), 'message-copy chip prompts removed');
for (const fn of ['renderProjectsPanel', 'renderBriefingPanel',
                  'renderTopicPanel', 'renderMemoryPanel',
                  'openPanel', 'closePanel'])
  assert.ok(app.includes('function ' + fn), fn + ' defined');
assert.ok(app.includes("chip === 'channel') renderProjectsPanel"));
assert.ok(app.includes("chip === 'briefing') renderBriefingPanel"));
assert.ok(app.includes("chip === 'training') renderTopicPanel('training'"));
assert.ok(app.includes("chip === 'flights') renderTopicPanel('flights'"));
assert.ok(app.includes("chip === 'snus') renderTopicPanel('snus'"));
assert.ok(app.includes("chip === 'vault') renderMemoryPanel"));
assert.ok(app.includes("chip === 'chat') { closePanel()"),
  'Início returns to chat');
assert.ok(app.includes('panel = { quiet: true, panel: true }'),
  'panel clicks do not speak or post chat summaries');
// showHud views (agents/office/watchtower/second brain/hands/
// system/connections/council/research) open in the panel screen.
assert.ok(app.includes('function showHud(title) { return openPanel(title); }'));
// Projects graphic rendered from panels.js data.
assert.ok(app.includes('JarvisPanels.JARVIS_STAGES') &&
  app.includes('renderProjectsCharts') && app.includes('JARVIS_NEXT_STEPS'));
assert.ok(app.includes('overall percentage is an estimate'));
// Topic panels honest empty state + single-source note.
assert.ok(app.includes('JarvisPanels.emptyState(topic, lang)'));
assert.ok(app.includes('Single source: Memory/briefing.md'));

// package test chain
const pkg = JSON.parse(read('package.json'));
assert.strictEqual(pkg.version, '0.17.0');
assert.ok(pkg.scripts.test.includes('test/panels.test.js'));
assert.ok(/Projetos|Projects panel/.test(read('README.md')));

console.log('panels.test.js PASS');

// DOM id audit: every $('#id') in app.js exists in index.html.
// Catches stale-id crashes like the v0.15 #cards showcase throw
// that string assertions alone passed.
{
  const idsInHtml = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
  const idsUsed = new Set([...app.matchAll(/\$\('#([A-Za-z0-9_-]+)'\)/g)].map(m => m[1]));
  const missing = [...idsUsed].filter(id => !idsInHtml.has(id));
  assert.deepStrictEqual(missing, [],
    'app.js references missing DOM ids: ' + missing.join(', '));
  assert.ok(!app.includes("$('#cards')"), 'no stale #cards reference');
}
console.log('panels id-audit PASS');

// --- v0.17 projects charts: derived, labelled, honest ---
assert.strictEqual(P.stageProgress({status:'done'}), 1);
assert.strictEqual(P.stageProgress({status:'current'}), 0.5);
assert.strictEqual(P.stageProgress({status:'next'}), 0);
const overall = P.overallProgress(stages);
assert.ok(overall > 0 && overall < 1, 'overall derived from stages');
assert.ok(Math.abs(overall - (1 + 0.5) / stages.length) < 1e-9,
  'done full + current half, nothing invented');
const slices = P.donutSlices(stages);
assert.strictEqual(slices.length, stages.length, 'one donut slice per stage');
assert.ok(Math.abs((slices[slices.length-1].end - slices[0].start) - Math.PI*2) < 1e-9,
  'donut slices tile the full circle');
assert.ok(P.VERSION_HISTORY[P.VERSION_HISTORY.length-1].versions === 16,
  'v0.2-v0.17 = 16 versions built');
const lp = P.linePoints(P.VERSION_HISTORY, 320, 170, 30);
assert.ok(lp[0].y > lp[lp.length-1].y, 'line rises with versions built');
assert.deepStrictEqual(
  P.agentStatusCounts([{status:'working'},{status:'ready'},{status:'ready'},{status:'needs-ok'},{status:'bogus'}]),
  { working: 1, ready: 2, 'needs-ok': 1 }, 'agent status counts, unknown ignored');
console.log('projects charts PASS');
