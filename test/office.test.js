'use strict';
const assert = require('assert');
const O = require('../renderer/office.js');

// --- command parsing EN/PT ---
for (const [text, lang] of [
  ['agent office', 'en'], ['Jarvis, office map', 'en'],
  ['mission board', 'en'], ['show me the team', 'en'],
  ['escritório dos agentes', 'pt'], ['mapa do escritório', 'pt'],
  ['quadro de missões', 'pt'], ['mostra a equipe', 'pt'],
  ['mostra-me o escritório', 'pt']
]) assert.deepStrictEqual(O.detectCommand(text), { type: 'office', lang }, text);

for (const [text, lang, goal] of [
  ['team mission: build a Garmin dashboard', 'en', 'build a Garmin dashboard'],
  ['Jarvis, team mission: launch the channel', 'en', 'launch the channel'],
  ['give the team a mission: research wake words', 'en', 'research wake words'],
  ['missão da equipe: criar o canal de vídeos', 'pt', 'criar o canal de vídeos'],
  ['dá uma missão à equipe: melhorar a voz', 'pt', 'melhorar a voz']
]) assert.deepStrictEqual(O.detectCommand(text), { type: 'mission', lang, goal }, text);

// No goal: ask, never invent one.
assert.deepStrictEqual(O.detectCommand('team mission'),
  { type: 'mission', lang: 'en', goal: null });
assert.deepStrictEqual(O.detectCommand('missão da equipe: depois'),
  { type: 'mission', lang: 'pt', goal: null });
assert.ok(/what is the mission/i.test(O.askGoalLine('en', true)));
assert.ok(/qual é a missão/i.test(O.askGoalLine('pt', true)));

// --- hijack guards: ordinary chat passes through ---
for (const text of [
  'the office is closed tomorrow',
  'I left my keys at the office',
  'show me the team photo from work',
  'mission accomplished, well done',
  'a missão foi cumprida ontem',
  'o escritório fica no centro de Example City',
  'mostra a equipe do Example Company no sábado',
  '', '   ', 'hello Jarvis'
]) assert.strictEqual(O.detectCommand(text), null, text);

// --- compose: no vault reports = nobody working, honest counts ---
const empty = O.composeOffice({ reportsText: '', brains: {}, lang: 'en' });
assert.strictEqual(empty.counts.agents, 14);
assert.strictEqual(empty.counts.working, 0);
assert.strictEqual(empty.counts.needsOk, 2); // Publisher + Inbox
assert.strictEqual(empty.counts.brainsConnected, 0);
assert.strictEqual(empty.rooms.length, 5);
assert.ok(empty.brains.every(b => !b.connected));
assert.ok(/no report, nobody is shown working/i.test(empty.honesty));

// --- compose: vault reports drive status; brains by boolean only ---
const view = O.composeOffice({
  reportsText: '- Scout: [working] checking wake-word repos\n' +
    '- Senior Dev: [done] reviewed v0.8\n' +
    '- Publisher: [needs-ok] reel ready to post\n' +
    '- Stranger: [working] not on the roster\n',
  brains: { muse: true, openai: true },
  lang: 'en'
});
assert.strictEqual(view.counts.working, 1);
assert.strictEqual(view.counts.needsOk, 2);
assert.strictEqual(view.counts.brainsConnected, 2);
const scout = view.rooms[0].agents.find(a => a.id === 'scout');
assert.strictEqual(scout.status, 'working');
assert.ok(/wake-word/.test(scout.lastReport));
const senior = view.kanban.ready.find(a => a.id === 'senior-dev');
assert.ok(senior, 'done maps back to ready');
assert.ok(!JSON.stringify(view).includes('Stranger'));

// --- showcase strips vault reports entirely ---
const cam = O.composeOffice({
  reportsText: '- Scout: [working] secret personal detail here',
  brains: { muse: true }, lang: 'en', showcase: true
});
assert.ok(!JSON.stringify(cam).includes('secret personal detail'));
assert.strictEqual(cam.counts.working, 1); // counts still honest

// --- PT roles/rooms/summary ---
const pt = O.composeOffice({ reportsText: '', brains: { muse: true }, lang: 'pt' });
assert.strictEqual(pt.rooms[0].name, 'Pesquisa');
assert.ok(/Escritório aberto/.test(O.officeSummary(pt, 'pt', true)));
assert.ok(/Office open/.test(O.officeSummary(view, 'en', true)));

// --- mission plan: research/build/review/approve, brain routing ---
const plan = O.missionPlan('build a Garmin dashboard', 'en',
  { muse: true, claude: true, openai: true });
assert.deepStrictEqual(plan.steps.map(s => s.id),
  ['research', 'build', 'review', 'approve']);
assert.strictEqual(plan.steps[0].brain, 'ChatGPT');
assert.strictEqual(plan.steps[1].brain, 'Claude');
assert.strictEqual(plan.steps[3].agent, 'You');
assert.ok(/plan, not execution/i.test(plan.honesty));

// Visual goals add the Designer step.
const visual = O.missionPlan('launch my YouTube channel videos', 'en',
  { muse: true });
assert.deepStrictEqual(visual.steps.map(s => s.id),
  ['research', 'build', 'design', 'review', 'approve']);
// Fallback routing: no ChatGPT/Claude keys -> Muse, never invented.
assert.ok(visual.steps.slice(0, 4).every(s => s.brain === 'Muse'));

// No brains at all: labelled, not faked.
const none = O.missionPlan('anything', 'en', {});
assert.ok(none.steps.slice(0, 3).every(s => s.brain === 'no brain connected'));

// PT plan + showcase summary hides the goal chain details.
const plano = O.missionPlan('criar vídeos do canal', 'pt', { muse: true });
assert.strictEqual(plano.steps[0].title, 'Pesquisar');
assert.ok(/Missão dividida/.test(O.missionSummary(plano, 'pt', true, {})));
const camSummary = O.missionSummary(plano, 'pt', true, { showcase: true });
assert.ok(/passos/.test(camSummary) && !/Pesquisar/.test(camSummary));

// --- Senior Dev fixes: punctuation/"please" voice transcripts ---
for (const [text, lang] of [
  ['agent office.', 'en'], ['Agent office!', 'en'],
  ['Jarvis, agent office, please.', 'en'],
  ['show me the team please', 'en'], ['please, office map.', 'en'],
  ['mostra a equipe.', 'pt'], ['mostra a equipe, por favor.', 'pt'],
  ['Jarvis, escritório dos agentes!', 'pt'],
  ['quadro de missões?', 'pt']
]) assert.deepStrictEqual(O.detectCommand(text), { type: 'office', lang }, text);
assert.deepStrictEqual(
  O.detectCommand('team mission: build the dashboard please.'),
  { type: 'mission', lang: 'en', goal: 'build the dashboard' });
assert.deepStrictEqual(
  O.detectCommand('missão da equipe: melhorar a voz, por favor.'),
  { type: 'mission', lang: 'pt', goal: 'melhorar a voz' });
assert.deepStrictEqual(O.detectCommand('team mission.'),
  { type: 'mission', lang: 'en', goal: null });
assert.deepStrictEqual(O.detectCommand('team mission:'),
  { type: 'mission', lang: 'en', goal: null });

// --- mission hijack guard: explicit syntax required ---
for (const text of [
  'team mission accomplished, well done',
  'team mission complete',
  'team mission build a dashboard', // no separator = ordinary chat
  'missão da equipe cumprida, parabéns',
  'missão da equipe concluída ontem'
]) assert.strictEqual(O.detectCommand(text), null, text);
// Explicit give/assign forms still work.
assert.deepStrictEqual(
  O.detectCommand('assign the team to research wake words'),
  { type: 'mission', lang: 'en', goal: 'research wake words' });
assert.deepStrictEqual(
  O.detectCommand('give the team a mission to fix the voice'),
  { type: 'mission', lang: 'en', goal: 'fix the voice' });
assert.deepStrictEqual(
  O.detectCommand('dá uma missão à equipe para melhorar a voz'),
  { type: 'mission', lang: 'pt', goal: 'melhorar a voz' });

// --- brain fallback chains to ANY connected brain ---
const claudeOnly = O.missionPlan('launch my YouTube channel videos', 'en',
  { claude: true });
assert.ok(claudeOnly.steps.slice(0, 4).every(s => s.brain === 'Claude'),
  'Claude-only: every step routes to Claude');
const chatgptOnly = O.missionPlan('launch my YouTube channel videos', 'en',
  { openai: true });
assert.ok(chatgptOnly.steps.slice(0, 4).every(s => s.brain === 'ChatGPT'),
  'ChatGPT-only: every step routes to ChatGPT');
const ptNone = O.missionPlan('qualquer coisa', 'pt', {});
assert.ok(ptNone.steps.slice(0, 3).every(s => s.brain === 'sem cérebro ligado'));

// --- showcase caption leak: goal never in caption helpers ---
const secretGoal = 'team mission: my private launch plan details';
const parsed = O.detectCommand(secretGoal);
assert.strictEqual(parsed.goal, 'my private launch plan details');
for (const cap of [O.showcaseUserCaption('en'), O.showcaseAckCaption('en'),
                   O.showcaseUserCaption('pt'), O.showcaseAckCaption('pt')]) {
  assert.ok(!cap.includes('private launch'), cap);
  assert.ok(/off camera|fora de câmara/.test(cap), cap);
}
// Partial transcripts suppress early, even before the colon/goal.
assert.strictEqual(O.missionCaptionLang('team mission'), 'en');
assert.strictEqual(O.missionCaptionLang('Jarvis, team mission: my priv'), 'en');
assert.strictEqual(O.missionCaptionLang('missão da equipe: o meu'), 'pt');
// Politeness prefixes (either order) must not leak the goal on a
// partial realtime transcript.
assert.strictEqual(O.missionCaptionLang('please, team mission: my priv'), 'en');
assert.strictEqual(O.missionCaptionLang('please team mission'), 'en');
assert.strictEqual(O.missionCaptionLang('Jarvis, please, team mission: my priv'), 'en');
assert.strictEqual(O.missionCaptionLang('please, Jarvis, team mission: my priv'), 'en');
assert.strictEqual(O.missionCaptionLang('por favor, missão da equipe: o meu'), 'pt');
assert.strictEqual(O.missionCaptionLang('por favor missão da equipe'), 'pt');
assert.strictEqual(O.missionCaptionLang('Jarvis, por favor, missão da equipe: o meu'), 'pt');
assert.strictEqual(O.missionCaptionLang('please tell me about the office'), null);
assert.strictEqual(O.missionCaptionLang('the office is closed'), null);
assert.strictEqual(O.missionCaptionLang('hello Jarvis'), null);

// --- minors: needs-ok gate, hyphenated ids, frozen rosters,
//     visual word boundaries, key-present wording ---
const gated = O.composeOffice({
  reportsText: '- Publisher: [ready] reel queued\n' +
    '- Inbox: [working] triaging\n' +
    '- Senior-Dev: [working] reviewing lines\n' +
    '- Sound-Designer: [done] levels set\n',
  brains: {}, lang: 'en'
});
assert.strictEqual(gated.counts.needsOk, 2, 'vault cannot lift needs-ok gate');
assert.strictEqual(gated.counts.working, 1, 'hyphenated Senior-Dev parsed');
assert.ok(gated.kanban.ready.some(a => a.id === 'sound-designer'));
assert.ok(Object.isFrozen(O.AGENTS) && Object.isFrozen(O.AGENTS[0]) &&
  Object.isFrozen(O.ROOMS) && Object.isFrozen(O.BRAINS));
assert.deepStrictEqual(
  O.missionPlan('improve channeling focus', 'en', { muse: true })
    .steps.map(s => s.id),
  ['research', 'build', 'review', 'approve'],
  'channeling is not a visual goal');
assert.ok(O.missionPlan('edit the videos', 'en', { muse: true })
  .steps.some(s => s.id === 'design'), 'plural videos is visual');
assert.ok(/key in Settings \(key present, not a live/.test(
  O.officeSummary(view, 'en', true)));

// --- app.js wiring: caption suppression + quiet dedupe + history ---
const fs = require('fs');
const path = require('path');
const app = fs.readFileSync(
  path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
assert.ok(/captionText: JarvisOffice\.showcaseUserCaption/.test(app),
  'mission user line caption suppressed in showcase');
assert.ok(/captionText: JarvisOffice\.showcaseAckCaption/.test(app),
  'mission realtime ack caption suppressed in showcase');
assert.ok(/JarvisOffice\.missionCaptionLang/.test(app),
  'partial mission transcript caption suppressed');
assert.ok(/if \(\(quiet && realtimeActive && !alwaysShow\) \|\| \(opts && opts\.panel\)\) return;/.test(app),
  'quiet office/mission summary must not duplicate the realtime ack');
assert.ok(/brainLabel: 'Agent Office'/.test(app),
  'mission journalled');
assert.ok(/chip === 'office' && typeof JarvisOffice !== 'undefined'/.test(app),
  'office chip load-guarded');

console.log('office.test.js: all assertions passed');
