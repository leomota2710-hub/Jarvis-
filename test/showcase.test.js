'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const S = require('../renderer/showcase.js');
const P = require('../renderer/personality.js');
const R = require('../renderer/rituals.js');

// --- command parsing EN + PT ---
assert.deepStrictEqual(S.detectCommand('showcase mode'), { type: 'enter', lang: 'en' });
assert.deepStrictEqual(S.detectCommand('Jarvis, cinema mode'), { type: 'enter', lang: 'en' });
assert.deepStrictEqual(S.detectCommand('modo cinema'), { type: 'enter', lang: 'pt' });
assert.deepStrictEqual(S.detectCommand('modo apresentação'), { type: 'enter', lang: 'pt' });
assert.deepStrictEqual(S.detectCommand('entra no modo cinema'), { type: 'enter', lang: 'pt' });
assert.deepStrictEqual(S.detectCommand('exit showcase'), { type: 'exit', lang: 'en' });
assert.deepStrictEqual(S.detectCommand('sair do modo cinema'), { type: 'exit', lang: 'pt' });
assert.deepStrictEqual(S.detectCommand('sai do modo apresentação'), { type: 'exit', lang: 'pt' });
assert.strictEqual(S.detectCommand('9:16 guide').type, 'guide');
assert.strictEqual(S.detectCommand('mostra a guia vertical').type, 'guide');
assert.deepStrictEqual(S.detectCommand('Rise, Jarvis'), { type: 'wake', lang: 'en' });
assert.deepStrictEqual(S.detectCommand('Acorda, Jarvis'), { type: 'wake', lang: 'pt' });
assert.deepStrictEqual(S.detectCommand('Good night, Jarvis'), { type: 'goodnight', lang: 'en' });
assert.deepStrictEqual(S.detectCommand('Boa noite, Jarvis'), { type: 'goodnight', lang: 'pt' });
assert.strictEqual(S.detectCommand('where do you live?').type, 'lore');
assert.strictEqual(S.detectCommand('Jarvis, onde vives?').type, 'lore');
assert.strictEqual(S.detectCommand('demo script').type, 'demo');
assert.strictEqual(S.detectCommand('roteiro de demonstração').type, 'demo');
assert.strictEqual(S.detectCommand('next line').type, 'demo-next');
assert.strictEqual(S.detectCommand('próxima linha').type, 'demo-next');
assert.strictEqual(S.detectCommand('linha anterior').type, 'demo-prev');
// ordinary chat is not hijacked; bare "boa noite" stays the briefing
assert.strictEqual(S.detectCommand('boa noite'), null);
assert.strictEqual(R.detectCommand('boa noite').type, 'briefing');
assert.strictEqual(S.detectCommand('acorda'), null); // wake needs Jarvis
assert.strictEqual(S.detectCommand('I watched a film at the cinema mode theatre'), null);
assert.strictEqual(S.detectCommand('what is showcase mode in retail?'), null);
assert.strictEqual(S.detectCommand('next'), null);
assert.strictEqual(S.detectCommand(''), null);
assert.strictEqual(S.detectCommand(null), null);

// --- mode toggle logic (pure reducer) ---
let st = S.reduce(null, { type: 'enter' });
assert.strictEqual(st.active, true); assert.strictEqual(st.dimmed, false);
st = S.reduce(st, { type: 'guide' }); assert.strictEqual(st.guide, true);
st = S.reduce(st, { type: 'guide' }); assert.strictEqual(st.guide, false);
st = S.reduce(st, { type: 'exit' });
assert.deepStrictEqual(st, Object.assign({}, S.INITIAL_STATE)); // nothing half-hidden
st = S.reduce(st, { type: 'toggle' }); assert.strictEqual(st.active, true);
st = S.reduce(st, { type: 'toggle' }); assert.strictEqual(st.active, false);
assert.strictEqual(S.reduce(st, { type: 'guide' }).guide, false); // guide needs showcase
st = S.reduce(st, { type: 'wake' });
assert.strictEqual(st.active, true); assert.strictEqual(st.materialising, true);
st = S.reduce(st, { type: 'materialised' }); assert.strictEqual(st.materialising, false);
st = S.reduce(st, { type: 'goodnight' });
assert.strictEqual(st.active, true); assert.strictEqual(st.dimmed, true); // closing shot holds
st = S.reduce(st, { type: 'wake' }); assert.strictEqual(st.dimmed, false);
assert.strictEqual(S.reduce(st, { type: 'nonsense' }).active, true); // unknown = unchanged
assert.strictEqual(S.reduce(undefined, null).active, false);

// demo teleprompter state clamps at both ends
st = S.reduce(st, { type: 'demo', lang: 'pt' });
assert.strictEqual(st.demoOpen, true); assert.strictEqual(st.demoLang, 'pt');
assert.strictEqual(st.demoStep, 0);
for (let i = 0; i < 20; i++) st = S.reduce(st, { type: 'demo-next' });
assert.strictEqual(st.demoStep, S.DEMO_SCRIPT.pt.length - 1);
for (let i = 0; i < 20; i++) st = S.reduce(st, { type: 'demo-prev' });
assert.strictEqual(st.demoStep, 0);
st = S.reduce(st, { type: 'demo-exit' });
assert.strictEqual(st.demoOpen, false); assert.strictEqual(st.active, true);

// --- REC status words ---
assert.strictEqual(S.statusLabel('listening'), 'LISTENING');
assert.strictEqual(S.statusLabel('thinking'), 'THINKING');
assert.strictEqual(S.statusLabel('speaking'), 'SPEAKING');
assert.strictEqual(S.statusLabel('idle'), 'READY');
assert.strictEqual(S.statusLabel('idle', 'Voice error'), 'ERROR');

// --- privacy redaction ---
const dirty = 'key sk-ant-api03-abcdefgh12345678 and sk-proj-abcdefgh12345678, ' +
  'mail leo.example@gmail.com, vault /Users/leo/Documents/JarvisVault/Memory, ' +
  'home ~/Documents/JarvisVault, api_key: hunter2hunter2, Bearer abcdefgh12345678';
const clean = S.redactForShowcase(dirty);
for (const leak of ['sk-ant', 'sk-proj', 'gmail.com', '/Users/', '~/Documents', 'hunter2'])
  assert.ok(!clean.includes(leak), 'redaction leaked: ' + leak + ' in ' + clean);
assert.ok(clean.includes('[key hidden]') && clean.includes('[email hidden]') &&
  clean.includes('[path hidden]'));
assert.strictEqual(S.redactForShowcase('Good evening, Sir. What do you need?'),
  'Good evening, Sir. What do you need?'); // ordinary speech untouched
assert.strictEqual(S.redactForShowcase(null), '');
const cap = S.captionForShowcase('assistant', dirty);
assert.ok(cap.startsWith('Jarvis: ') && !cap.includes('sk-'));
assert.ok(S.captionForShowcase('user', 'x'.repeat(500)).length <= 230);
// hidden chrome + personal-panel gate
for (const id of ['header', 'settings', 'messages', 'brainBar', 'rail', 'drawer', 'menuBtn', 'memoryPanel', 'modeBadge'])
  assert.strictEqual(S.panelVisibleInShowcase(id, true), false, id + ' must hide');
// Leo 2026-12-21: type box + Talk stay visible/clickable in showcase
for (const id of ['composer', 'chatPanel', 'talkBtn', 'input'])
  assert.strictEqual(S.panelVisibleInShowcase(id, true), true, id + ' must stay');
assert.strictEqual(S.panelVisibleInShowcase('panelView', false), false);
assert.strictEqual(S.panelVisibleInShowcase('panelView', true), true);

// --- ritual lines + lore (original, fiction labelled) ---
const evening = new Date(2026, 11, 21, 21, 0);
assert.strictEqual(S.wakeLine(evening, 'en', true),
  'Rising now, Sir. Good evening. What do you need, Sir?');
assert.strictEqual(S.wakeLine(new Date(2026, 11, 21, 8, 0), 'pt', true),
  'A levantar-me, senhor. Bom dia. O que precisa, senhor?');
assert.ok(S.wakeLine(evening, 'en', false).includes('Leo'));
assert.ok(!S.wakeLine(evening, 'en', false).includes('Sir'));
assert.ok(S.goodNightLine('en', true).startsWith('Good night, Sir.'));
assert.ok(S.goodNightLine('pt', true).startsWith('Boa noite, senhor.'));
assert.ok(!/sanctum|hundred eyes|lights low/i.test(S.goodNightLine('en', true)),
  'closing line must be original, not copied');
assert.strictEqual(S.LORE.fictional, true);
assert.ok(/temple of green stone/.test(S.loreLine('en', true)) && /Mont Blanc/.test(S.loreLine('en', true)) && /Entirely invented/.test(S.loreLine('en', true)));
assert.ok(/invent/i.test(S.loreLine('en', true)), 'lore keeps its fiction label');
assert.ok(/ficção/.test(S.loreLine('pt', true)) && /inventado/.test(S.loreLine('pt', true)));
// personality config carries the same lore, in every prompt flavour
assert.strictEqual(P.DEFAULTS.lore.en, S.LORE.en);
assert.strictEqual(P.DEFAULTS.lore.pt, S.LORE.pt);
assert.ok(P.buildSystemPrompt().includes('temple of green stone on a mountain ridge'));
assert.ok(P.buildVoiceInstructions().includes('temple of green stone on a mountain ridge'));
assert.ok(/never fact/i.test(P.buildSystemPrompt()));

// --- demo script integrity ---
for (const lang of ['en', 'pt']) {
  const steps = S.DEMO_SCRIPT[lang];
  const total = S.demoTotalSeconds(lang);
  assert.ok(total >= 60 && total <= 90, lang + ' script is ' + total + 's, want 60-90');
  assert.deepStrictEqual(steps.map(s => s.id),
    ['hook', 'wake', 'system-check', 'agents', 'watchtower', 'briefing-teaser', 'lore', 'closing']);
  for (const step of steps) {
    assert.ok(step.leo && step.expected && step.note && step.seconds > 0,
      lang + '/' + step.id + ' incomplete');
    assert.ok(!/sk-|@gmail|\/Users\//.test(step.leo + step.expected + step.note),
      lang + '/' + step.id + ' carries a secret shape');
  }
  assert.ok(/personal data|dados pessoais/.test(
    steps.find(s => s.id === 'briefing-teaser').note),
    lang + ' briefing teaser must warn about personal data');
  const wt = steps.find(s => s.id === 'watchtower');
  assert.ok(/counts only|só contagens/.test(wt.expected) &&
    /not connected|ainda não ligado/.test(wt.note),
    lang + ' watchtower step must promise counts-only + honest empty state');
  assert.strictEqual(S.demoStep(lang, 99).index, steps.length - 1);
  assert.strictEqual(S.demoStep(lang, -3).index, 0);
}
// markdown twin on disk matches the data (regenerate, never hand-edit)
const mdPath = path.join(__dirname, '..', 'SHOWCASE-SCRIPT.md');
assert.strictEqual(fs.readFileSync(mdPath, 'utf8'), S.demoScriptMarkdown(),
  'SHOWCASE-SCRIPT.md drifted from showcase.js — regenerate it');
assert.ok(/Nothing publishes without Leo/.test(S.demoScriptMarkdown()));

// --- wiring present in the app shell (static checks; no live Mac here) ---
const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
for (const id of ['showcaseBtn', 'showcaseBackdrop', 'showcaseCaption', 'showcaseStatus',
                  'frameGuide', 'demoPanel', 'showcase.js'])
  assert.ok(html.includes(id), 'index.html missing ' + id);
const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
assert.ok(/body\.showcase header/.test(css) && /prefers-reduced-motion/.test(css));
// Mountain-temple scene + composer/Talk always available in showcase
assert.ok(css.includes('Mountain-temple scene') && !css.includes('olympus.webp'), 'temple scene wired, golden backdrop gone');
assert.ok(/body\.showcase #chatPanel\{display:block!important/.test(css),
  'composer container visible in showcase');
assert.ok(/body\.showcase #brainBar,body\.showcase #messages\{display:none!important\}/.test(css),
  'chat history + brain bar stay hidden in showcase');
assert.ok(/body\.showcase #talkBtn\{[^}]*opacity:1;z-index:60;pointer-events:auto/.test(css),
  'Talk opaque, topmost, clickable in showcase');
assert.ok(/#showcaseBackdrop,#frameGuide,#showcaseCaption,#showcaseStatus\{pointer-events:none\}/.test(css),
  'backdrop/guide/caption never block clicks');
// Top bar: Settings pinned outside the scrolling chip row (Leo 2026-12-21)
assert.ok(html.indexOf('id="settingsBtn"') < html.indexOf('id="drawer"'),
  'v0.15: Settings in header, chips inside hidden drawer');
assert.ok(/#chips\{display:flex;flex-direction:column/.test(css),
  'chips stack vertically in the drawer');
assert.ok(/#menuBtn,#settingsBtn\{flex:0 0 auto/.test(css),
  'Menu + Settings pinned in header, never shrink away');
const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
assert.ok(app.includes('JarvisShowcase.detectCommand'), 'app.js must parse showcase commands');
assert.ok(app.indexOf('JarvisShowcase.detectCommand') < app.indexOf('JarvisRituals.detectCommand'),
  'showcase parsing must run before rituals (boa noite closing vs briefing)');
assert.ok(/Escape/.test(app), 'Esc must exit showcase');

// --- Senior Dev regression fixes (v0.5.0 review) ---
assert.strictEqual(S.detectCommand('good night'), null); // bare greeting, no surprise dim
assert.strictEqual(S.detectCommand('Good night!'), null);
assert.deepStrictEqual(S.detectCommand('Good night, Jarvis'), { type: 'goodnight', lang: 'en' });
assert.strictEqual(S.detectCommand('guide'), null); // bare noun is chat
assert.strictEqual(S.detectCommand('guia'), null);
assert.strictEqual(S.detectCommand('a guia'), null);
assert.strictEqual(S.detectCommand('hide guide').type, 'guide');
assert.strictEqual(S.detectCommand('guia vertical').type, 'guide');
assert.strictEqual(S.statusLabel('idle', 'No errors'), 'READY');
for (const leak of ['hunter2', '4242', 'AIBK', 'JarvisVault', 'abcdef123456'])
  assert.ok(!S.redactForShowcase(
    'password is hunter2 card 4242 4242 4242 4242 IBAN IE29 AIBK 9311 5212 3456 78 ' +
    'Documents/JarvisVault/Memory/profile.md https://x.example/?key=abcdef123456').includes(leak),
    'redaction leaked ' + leak);
assert.ok(!S.redactForShowcase('api key abcdefgh1').includes('abcdefgh1'));
assert.strictEqual(S.redactForShowcase('86s demo at 22:20 on 2026-12-21, 8 of 8 checks'),
  '86s demo at 22:20 on 2026-12-21, 8 of 8 checks'); // no over-redaction
assert.strictEqual(S.captionForShowcase('user', 'hello', NaN), 'Leo: hello');
// local-voice fallback note must not put the private IP on camera
assert.ok(!S.redactForShowcase(
  'Local voice failed (unreachable at http://192.168.1.20:3900/v1), so I used the OpenAI voice instead.')
  .includes('192.168'));
assert.ok(app.includes('!showcaseState.demoOpen'),
  'demo navigation must not swallow ordinary chat when teleprompter closed');
assert.ok(app.includes('showcaseState.active') && app.includes('details off camera'),
  'vault agent reports must stay off camera in showcase');
assert.ok(/next line/.test(P.buildVoiceInstructions()),
  'realtime must not read the teleprompter aloud');

console.log('showcase.test.js PASS');
