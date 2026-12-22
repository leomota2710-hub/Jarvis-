'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const H = require('../renderer/handsmode.js');
const P = require('../renderer/personality.js');

// --- command parsing EN + PT (anchored) ---
for (const [text, lang] of [
  ['hands mode', 'en'], ['Jarvis, hands mode', 'en'],
  ['computer control', 'en'], ['show me computer control', 'en'],
  ['open the hands mode', 'en'], ['what can you control?', 'en'],
  ['Jarvis, what can you control', 'en'],
  ['what can you control on my Mac?', 'en'],
  ['what can you control on this computer', 'en'],
  ['modo mãos', 'pt'], ['modo maos', 'pt'], ['Jarvis, modo mãos', 'pt'],
  ['controlo do computador', 'pt'], ['controle do computador', 'pt'],
  ['o controlo do computador', 'pt'],
  ['mostra-me o modo mãos', 'pt'], ['abre o controlo do computador', 'pt'],
  ['o que consegues controlar?', 'pt'],
  ['o que você consegue controlar?', 'pt'],
  ['Jarvis, o que consegues controlar', 'pt'],
  ['o que é que consegues controlar?', 'pt'],
  ['o que consegues controlar neste Mac?', 'pt']
]) assert.deepStrictEqual(H.detectCommand(text), { type: 'hands-mode', lang }, text);
// ordinary chat is not hijacked
for (const text of ['hands mode is cool', 'I need hands mode for driving',
  'what can you control in my life?', 'computer control systems are complex',
  'show me the computer control room', 'hands', 'control my computer please',
  'modo mãos livres', 'o que consegues controlar no filme?',
  'controlo do computador da empresa', 'quero o modo mãos agora',
  '', null, undefined, 'watchtower'])
  assert.strictEqual(H.detectCommand(text), null, JSON.stringify(text));

// --- four honest modes, EN ---
let view = H.composeHandsMode({ lang: 'en', formal: true });
assert.deepStrictEqual(view.modes.map(m => m.id),
  ['guide', 'dry-run', 'background', 'drive']);
assert.deepStrictEqual(view.modes.map(m => m.status),
  ['available', 'available', 'not-available', 'not-available']);
assert.deepStrictEqual(view.counts,
  { modes: 4, available: 2, notAvailable: 2, gates: 5 });
const byId = Object.fromEntries(view.modes.map(m => [m.id, m]));
assert.ok(/explains|explain/i.test(byId.guide.detail) &&
  /ONE screenshot when you ask and confirm/.test(byId.guide.detail) && /never continuously/.test(byId.guide.detail), 'guide: gated one-shot eyes only');
assert.ok(/act on nothing/.test(byId['dry-run'].detail), 'dry-run acts on nothing');
assert.ok(/NOT AVAILABLE on this Intel Mac/.test(byId.background.detail) &&
  /Apple silicon/.test(byId.background.detail) &&
  /not built/.test(byId.background.detail), 'background: Intel/not-built reason');
assert.ok(/NOT AVAILABLE/.test(byId.drive.detail) &&
  /does not click/.test(byId.drive.detail) &&
  /one confirmed screenshot is the limit/.test(byId.drive.detail), 'drive: no click/type, one-shot eyes limit');
// never claim the unavailable modes work, anywhere in the view
assert.ok(!/background is available|drive is available/i.test(JSON.stringify(view)));

// --- safety gates: all five, EN ---
assert.deepStrictEqual(view.gates.map(g => g.id),
  ['confirm-first', 'esc-stop', 'trash-only', 'exact-target', 'screen-one-shot']);
const gateText = view.gates.map(g => g.label).join(' | ');
assert.ok(/sent, deleted, paid for/.test(gateText) && /credential/.test(gateText));
assert.ok(/Esc/.test(gateText) && /Trash only/.test(gateText));
assert.ok(/Exact-target confirmation/.test(gateText));
assert.ok(/one screenshot only/.test(gateText) && /never saved/.test(gateText));
// sections mirror modes/gates/today; summary is honest + addressed
assert.deepStrictEqual(view.sections.map(s => s.id), ['modes', 'gates', 'today']);
assert.ok(view.sections[0].lines.some(l => /Background — NOT AVAILABLE/.test(l)));
assert.ok(view.sections[2].lines.some(l => /Read-only Mac scans/.test(l)));
assert.ok(/Hands mode, sir:/.test(view.summary) &&
  /Background and drive are NOT available/.test(view.summary) &&
  /Intel/.test(view.summary) && /only look at one screenshot when you ask and confirm/.test(view.summary));
// formal off -> Leo, never sir
view = H.composeHandsMode({ lang: 'en', formal: false });
assert.ok(/Hands mode, Leo:/.test(view.summary) && !/sir/.test(view.summary));

// --- PT view ---
view = H.composeHandsMode({ lang: 'pt', formal: true });
assert.deepStrictEqual(view.modes.map(m => m.status),
  ['available', 'available', 'not-available', 'not-available']);
assert.ok(/NÃO DISPONÍVEL neste Mac Intel/.test(
  view.modes.find(m => m.id === 'background').detail));
assert.ok(/não transmito|não clica/.test(
  view.modes.find(m => m.id === 'drive').detail));
assert.ok(/Modo mãos, senhor:/.test(view.summary) &&
  /NÃO estão disponíveis/.test(view.summary));
assert.ok(view.gates.some(g => /Lixo/.test(g.label)) &&
  view.gates.some(g => /uma captura única/.test(g.label)));
// unknown lang falls back to EN, never crashes
assert.strictEqual(H.composeHandsMode({ lang: 'fr' }).lang, 'en');
assert.strictEqual(H.composeHandsMode().lang, 'en');
assert.strictEqual(H.composeHandsMode(null).counts.modes, 4);

// --- showcase: counts/labels only, whole view sanitised ---
view = H.composeHandsMode({ lang: 'en', formal: true, showcase: true });
assert.ok(view.modes.every(m => m.detail === null && m.label && m.status),
  'showcase keeps mode labels/status, drops details');
assert.ok(view.gates.every(g => g.label === null), 'showcase drops gate details');
assert.deepStrictEqual(view.today, []);
const shown = JSON.stringify(view);
for (const leak of ['Apple silicon', 'Intel Mac: working', 'exact path',
                    'delete app 3', 'Mac health card', 'mouse or keyboard',
                    'credential is used', 'recoverable'])
  assert.ok(!shown.includes(leak), 'showcase leaked detail: ' + leak);
assert.ok(view.sections[0].lines.some(l => /Background — NOT AVAILABLE/.test(l)),
  'showcase still labels availability honestly');
assert.ok(/2 of 4 modes available/.test(view.summary) &&
  /Details hidden in showcase mode/.test(view.summary));
view = H.composeHandsMode({ lang: 'pt', showcase: true });
assert.ok(/2 de 4 modos disponíveis/.test(view.summary) &&
  /Detalhes escondidos no modo cinema/.test(view.summary));

// --- personality prompts carry the honest limits (brain + realtime) ---
assert.ok(/what can you control/.test(P.buildSystemPrompt()) &&
  /Background and Drive are NOT available/.test(P.buildSystemPrompt()) &&
  /never claim you can stream\/watch the screen continuously/i.test(P.buildSystemPrompt()) &&
  /ONE screenshot/.test(P.buildSystemPrompt()));
assert.ok(/modo mãos/.test(P.buildVoiceInstructions()) &&
  /NOT available on this Intel Mac/.test(P.buildVoiceInstructions()));

// --- wiring present in the app shell (static checks; no live Mac here) ---
const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
assert.ok(html.includes('data-chip="hands"') && html.includes('handsmode.js'));
assert.ok(html.indexOf('src="rituals.js"') < html.indexOf('src="handsmode.js"') &&
  html.indexOf('src="handsmode.js"') < html.indexOf('src="app.js"'),
  'handsmode.js must load after rituals, before app.js');
const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
assert.ok(app.includes('JarvisHandsMode.detectCommand') && app.includes('runHandsMode'));
assert.ok(app.includes("runHandsMode(hm.lang, { quiet: true })"),
  'realtime voice renders the Hands HUD quietly');
assert.ok(app.includes('showcase: showcaseState.active'),
  'hands mode must compose counts/labels-only while showcase is active');
// Esc/stop gate is real: Esc closes an open HUD outside showcase
// (and un-floats mini mode since v0.9.0)
assert.ok(/Escape' && \(showcaseState\.active \|\| miniMode \|\| !\$\('#panelView'\)\.hidden\)/.test(app));
// this slice adds NO screen capture / clicking / typing automation
const mod = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'handsmode.js'), 'utf8');
for (const banned of ['getDisplayMedia', 'desktopCapturer', 'capturePage',
                      'robotjs', 'nut.js', 'osascript', 'sendInput'])
  assert.ok(!mod.includes(banned) && !app.includes(banned),
    'no screen/click automation may be added: ' + banned);
const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
assert.ok(/\.modeCard\.not-available/.test(css));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
assert.strictEqual(pkg.version, '0.24.0'); // fetch-binding hotfix on second brain 0.10.0
assert.ok(pkg.scripts.test.includes('test/handsmode.test.js'));
const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
assert.ok(/Hands — computer control \(v0\.7\.0\)/.test(readme) &&
  /NOT AVAILABLE on this Intel Mac/.test(readme));
assert.ok(/Previous working version is v0\.10\.0/.test(readme),
  'rollback must name v0.10.0 as the previous version');

console.log('handsmode.test.js PASS');
