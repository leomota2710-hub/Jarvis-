'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const W = require('../renderer/watchtower.js');
const P = require('../renderer/personality.js');

// --- command parsing EN + PT ---
for (const [text, lang] of [
  ['operation view', 'en'], ['Jarvis, watchtower', 'en'],
  ['show me the operation view', 'en'], ['open the watchtower', 'en'],
  ['what have you noticed?', 'en'], ['Jarvis, what did you notice', 'en'],
  ['anything I should know?', 'en'],
  ['torre de vigia', 'pt'], ['vista da operação', 'pt'],
  ['o que você percebeu?', 'pt'], ['Jarvis, o que você percebeu', 'pt'],
  ['o que percebeste?', 'pt'], ['o que notaste', 'pt'],
  ['mostra a torre de vigia', 'pt']
]) assert.deepStrictEqual(W.detectCommand(text), { type: 'watchtower', lang }, text);
// PT clitic + EN show-me variants
for (const [text, lang] of [
  ['show-me the watchtower', 'en'], ['show me watchtower', 'en'],
  ['show the operation view', 'en'], ['open watchtower', 'en'],
  ['show me what you noticed', 'en'], ["show me what you've noticed", 'en'],
  ['tell me what you noticed', 'en'],
  ['mostra-me a torre de vigia', 'pt'], ['mostre-me a torre de vigia', 'pt'],
  ['mostra me a operação', 'pt'], ['abre-me a torre de vigia', 'pt'],
  ['abra-me a vista da operação', 'pt'], ['mostrar a torre de vigia', 'pt'],
  ['diz-me o que percebeste', 'pt'], ['o que é que percebeste?', 'pt'],
  ['Jarvis, mostra-me a torre de vigia', 'pt']
]) assert.deepStrictEqual(W.detectCommand(text), { type: 'watchtower', lang }, text);
// ordinary chat is not hijacked
for (const text of ['what have you noticed about my training?',
  'I climbed a watchtower in Lisbon', 'operation view in retail is hard',
  'show me the watchtower in Lisbon', 'mostra-me a torre de vigia de Lisboa',
  'o que você percebeu no filme?', '', null, 'watchtowers are cool'])
  assert.strictEqual(W.detectCommand(text), null, JSON.stringify(text));

// --- timed-line parser ---
const now = new Date(2026, 11, 21, 8, 0); // Monday 21 Dec 2026
let b = W.parseTimedLine('2026-12-22 14:00-22:20 Shift', now);
assert.strictEqual(b.startMin, 14 * 60); assert.strictEqual(b.endMin, 22 * 60 + 20);
assert.strictEqual(b.date.getDate(), 22); assert.strictEqual(b.assumedDate, false);
assert.strictEqual(b.assumedEnd, false);
b = W.parseTimedLine('22/12/2026 das 14h às 22h30 turno', now);
assert.strictEqual(b.startMin, 840); assert.strictEqual(b.endMin, 1350);
assert.strictEqual(b.date.getDate(), 22);
b = W.parseTimedLine('tomorrow 9am dentist', now);
assert.strictEqual(b.date.getDate(), 22); assert.strictEqual(b.startMin, 540);
assert.strictEqual(b.assumedEnd, true); // single time = assumed 60 min
b = W.parseTimedLine('amanhã 09:00 dentista', now);
assert.strictEqual(b.date.getDate(), 22);
b = W.parseTimedLine('Tuesday 18:30 run', now); // next Tuesday = 22nd
assert.strictEqual(b.date.getDate(), 22);
b = W.parseTimedLine('terça-feira 18h30 corrida', now);
assert.strictEqual(b.date.getDate(), 22); assert.strictEqual(b.startMin, 18 * 60 + 30);
b = W.parseTimedLine('22:00-06:00 night shift', now); // overnight
assert.strictEqual(b.overnight, true); assert.strictEqual(b.end - b.start, 8 * 60);
assert.strictEqual(b.assumedDate, true); // no date = today, flagged
// not times: bare numbers, counts, invalid clocks, plain text
for (const text of ['3 important emails', 'reply to 3-4 emails', '25:00 party',
  'decide on the flight today', 'Body Battery 72', ''])
  assert.strictEqual(W.parseTimedLine(text, now), null, text);

// durations are not clock times (health lines!), clock cues still are
for (const text of ['slept 7h', '7h sleep', 'Slept 6h40, Body Battery 72',
  'dormi 7h', '7h de sono', 'worked for 8h', 'ran for 2h', 'sono de 7h30'])
  assert.strictEqual(W.parseTimedLine(text, now), null, text);
b = W.parseTimedLine('sleep at 23h', now); assert.strictEqual(b.startMin, 23 * 60);
b = W.parseTimedLine('dormir às 23h', now); assert.strictEqual(b.startMin, 23 * 60);
b = W.parseTimedLine('slept until 7:00', now); assert.strictEqual(b.startMin, 7 * 60);
b = W.parseTimedLine('booked for 2pm', now); assert.strictEqual(b.startMin, 14 * 60);
b = W.parseTimedLine('slept 7h then gym 18:00', now);
assert.strictEqual(b.startMin, 18 * 60); // later real time still counts
// meridiem inheritance in ranges
for (const [text, start, end] of [
  ['2-3pm gym', 14 * 60, 15 * 60], ['2:30-3pm gym', 14 * 60 + 30, 15 * 60],
  ['11-1pm gym', 11 * 60, 13 * 60], ['12-1pm lunch', 12 * 60, 13 * 60],
  ['2pm-3 gym', 14 * 60, 15 * 60], ['11pm-1 shift', 23 * 60, 1 * 60],
  ['10-6am shift', 22 * 60, 6 * 60], ['9-5pm work', 9 * 60, 17 * 60]
]) {
  b = W.parseTimedLine(text, now);
  assert.strictEqual(b.startMin, start, text);
  assert.strictEqual(b.endMin, end, text);
  assert.strictEqual(b.end - b.start, ((end - start) + 1440) % 1440 || 1440, text);
}
// weekday: earliest mention wins; abbreviations stand alone only
b = W.parseTimedLine('Friday prep for Monday 18:00', now);
assert.strictEqual(b.date.getDate(), 25); // Friday, not Monday
b = W.parseTimedLine('Monday not tomorrow 18:00', now);
assert.strictEqual(b.date.getDate(), 21);
b = W.parseTimedLine('tomorrow not Monday 18:00', now);
assert.strictEqual(b.date.getDate(), 22);
b = W.parseTimedLine('Sat 18:00 gym', now); assert.strictEqual(b.date.getDate(), 26);
b = W.parseTimedLine('sáb 18h corrida', now); assert.strictEqual(b.date.getDate(), 26);
b = W.parseTimedLine('sex 18h turno', now); assert.strictEqual(b.date.getDate(), 25);
for (const text of ['sat-nav drive 18:00', 'satisfaction survey 18:00',
  'sunny run 18:00', 'wedding venue 18:00']) {
  b = W.parseTimedLine(text, now);
  assert.strictEqual(b.assumedDate, true, text); // no weekday smuggled in
  assert.strictEqual(b.date.getDate(), 21, text);
}
b = W.parseTimedLine('25:00-26:00 party, gym 18:00', now);
assert.strictEqual(b.startMin, 18 * 60); // invalid range skipped, later time counts
// explicit invalid dates never fall back to today/weekday
for (const text of ['2026-13-40 18:00 gym', '32/13 18:00 gym',
  '2026-02-30 18:00 gym', '31/02/2026 18:00 gym', 'Monday 2026-13-01 18:00 gym'])
  assert.strictEqual(W.parseTimedLine(text, now), null, text);

// --- conflict detection ---
let r = W.detectConflicts([
  { text: '2026-12-22 14:00-22:20 Shift', source: 'calendar' },
  { text: '2026-12-22 18:00-19:00 Gym with a friend', source: 'tasks' },
  { text: '2026-12-22 09:00-10:00 Coffee', source: 'calendar' },
  { text: '2026-12-23 15:00-16:00 Other day, no clash', source: 'calendar' }
], now, 'en');
assert.strictEqual(r.blocks.length, 4);
assert.strictEqual(r.conflicts.length, 1);
assert.strictEqual(r.conflicts[0].overlapMin, 60);
assert.ok(/Possible conflict/.test(r.conflicts[0].label));
// back-to-back is not a conflict; identical copied lines dedupe
r = W.detectConflicts([
  { text: 'today 09:00-10:00 A' }, { text: 'today 10:00-11:00 B' },
  { text: 'today 09:00-10:00 A' }
], now, 'en');
assert.strictEqual(r.blocks.length, 2); assert.strictEqual(r.conflicts.length, 0);
// overnight block clashes with an early next-day block
r = W.detectConflicts([
  { text: '2026-12-21 22:00-06:00 Night shift' },
  { text: '2026-12-22 05:30-06:30 Early run' }
], now, 'en');
assert.strictEqual(r.conflicts.length, 1);
assert.strictEqual(r.conflicts[0].overlapMin, 30);

// --- compose: full vault data ---
const briefing = [
  'updated: 2026-12-21 07:35', '',
  '## Agenda', '- 2026-12-22 14:00-22:20 Shift at work', '- 2026-12-22 18:00-19:00 Dinner plan', '',
  '## Health', '- Slept well, readiness good', '',
  '## Inbox', '- 12 emails, 2 important', '',
  '## Commitments', '- Decide on the ticket today', '- Reply to the landlord'
].join('\n');
const agents = '- Scout: [ready] checked repos\n- Publisher: [needs-ok] draft waiting\n- Inbox: [needs-ok] triage done';
let view = W.composeWatchtower({ now, lang: 'en', formal: true,
  briefingText: briefing, agentsText: agents, hasVault: true });
assert.deepStrictEqual(view.sections.map(s => s.id),
  ['calendar', 'tasks', 'inbox', 'memory', 'conflicts', 'approvals']);
assert.deepStrictEqual(view.counts,
  { calendar: 2, tasks: 2, inbox: 1, memory: 14, conflicts: 1, approvals: 5, timedBlocks: 2 });
assert.ok(view.sections[0].lines[0].includes('Shift at work'));
assert.ok(/Possible conflict/.test(view.sections[4].lines[0]));
assert.ok(view.summary.includes('1 possible conflict'));
assert.ok(/nothing is sent, booked or bought/.test(view.summary));
// cards: conflict first, then tasks, then agents waiting; capped at 5
assert.deepStrictEqual(view.cards.map(c => c.kind),
  ['conflict', 'task', 'task', 'agent', 'agent']);
assert.ok(view.cards.every(c => c.status === 'pending' && c.title && c.detail));
// decisions are pure + local: new list, unknown id/decision = unchanged
const decided = W.decideApproval(view.cards, view.cards[0].id, 'approved');
assert.strictEqual(decided[0].status, 'approved');
assert.strictEqual(view.cards[0].status, 'pending'); // original untouched
assert.strictEqual(W.decideApproval(view.cards, 'nope', 'approved')[0].status, 'pending');
assert.strictEqual(W.decideApproval(view.cards, view.cards[0].id, 'send-it')[0].status, 'pending');
const applied = W.composeWatchtower({ now, lang: 'en', briefingText: briefing,
  agentsText: agents, hasVault: true,
  decisions: { [view.cards[0].id]: 'dismissed', bogus: 'approved' } });
assert.strictEqual(applied.cards[0].status, 'dismissed');
assert.strictEqual(applied.counts.approvals, 4);
// card ids carry no personal text
for (const c of view.cards)
  assert.ok(!/shift|ticket|landlord|dinner/i.test(c.id), 'card id leaks text: ' + c.id);

// --- compose: honest not-connected states ---
view = W.composeWatchtower({ now, lang: 'en', formal: true, hasVault: false });
assert.strictEqual(view.hasBriefing, false); assert.strictEqual(view.hasAgents, false);
assert.ok(view.sections.every(s => s.connected === false));
assert.ok(view.sections.every(s => /not connected/.test(s.lines[0])));
assert.ok(/not connected|no vault data/.test(view.summary));
assert.ok(/will not invent/.test(view.summary));
assert.strictEqual(view.cards.length, 0);
// briefing only: memory honestly not connected, rest real
view = W.composeWatchtower({ now, lang: 'pt', formal: true,
  briefingText: briefing, agentsText: '', hasVault: true });
assert.strictEqual(view.sections.find(s => s.id === 'memory').connected, false);
assert.ok(/ainda não ligado/.test(view.sections.find(s => s.id === 'memory').lines[0]));
assert.ok(view.summary.startsWith('O que percebi, senhor:'));
assert.ok(/nada é enviado, marcado ou comprado/.test(view.summary));
// connected but empty sections say so, not "not connected"
view = W.composeWatchtower({ now, lang: 'en', hasVault: true,
  briefingText: '## Agenda\n- Coffee sometime\n', agentsText: agents });
assert.ok(/nothing recorded/.test(view.sections.find(s => s.id === 'inbox').lines[0]));
assert.ok(/No dated\/timed lines/.test(view.sections.find(s => s.id === 'conflicts').lines[0]));

// default roster needs-ok invents no waiting cards: agents.md exists
// but Publisher/Inbox have no explicit report/status there
view = W.composeWatchtower({ now, lang: 'en', hasVault: true,
  briefingText: '', agentsText: '- Scout: [ready] checked repos' });
assert.strictEqual(view.cards.length, 0);
assert.strictEqual(view.counts.approvals, 0);
assert.ok(view.sections.find(x => x.id === 'memory').lines
  .some(l => /Publisher \[no vault report yet\]/.test(l)));
// a report without an explicit status is not a waiting card either
view = W.composeWatchtower({ now, lang: 'en', hasVault: true, briefingText: '',
  agentsText: '- Publisher: draft waiting\n- Inbox: triage done' });
assert.strictEqual(view.cards.length, 0);
// explicit [needs-ok] in the vault still produces the card
view = W.composeWatchtower({ now, lang: 'en', hasVault: true, briefingText: '',
  agentsText: '- Publisher: [needs-ok] draft waiting' });
assert.deepStrictEqual(view.cards.map(c => c.kind), ['agent']);
// agents-only summary: unconnected briefing sources are named, not zeroed
assert.ok(/calendar, tasks, inbox and conflicts not connected/.test(view.summary));
assert.ok(!/0 calendar|0 pending|0 inbox|0 possible/.test(view.summary));
view = W.composeWatchtower({ now, lang: 'pt', hasVault: true, briefingText: '',
  agentsText: '- Publisher: [needs-ok] rascunho à espera' });
assert.ok(/ainda não ligados/.test(view.summary));
assert.ok(!/0 na agenda|0 tarefas|0 possíveis/.test(view.summary));
// briefing-only summary names the unconnected memory source too
view = W.composeWatchtower({ now, lang: 'en', hasVault: true,
  briefingText: briefing, agentsText: '' });
assert.ok(/memory\/agents not connected/.test(view.summary));
// Memory 'updated' stamp only when memory is connected + off camera
const memLines = v => v.sections.find(x => x.id === 'memory').lines.join(' ');
assert.ok(!/Vault briefing updated/.test(memLines(view))); // briefing only
view = W.composeWatchtower({ now, lang: 'en', hasVault: true,
  briefingText: briefing, agentsText: agents });
assert.ok(/Vault briefing updated 2026-12-21 07:35/.test(memLines(view)));
view = W.composeWatchtower({ now, lang: 'en', hasVault: true, showcase: true,
  briefingText: briefing, agentsText: agents });
assert.ok(!/updated/.test(memLines(view)));

// --- approval-state polish: prune cap, strong ids, fresh counts ---
const many = {};
for (let i = 0; i < 250; i++) many['card-' + i] = i % 2 ? 'approved' : 'dismissed';
many.bogus = 'send-it';
let pruned = W.pruneDecisions(many);
assert.strictEqual(Object.keys(pruned).length, 200);
assert.strictEqual(pruned['card-249'], many['card-249']); // newest kept
assert.strictEqual(pruned['card-0'], undefined); // oldest dropped
assert.strictEqual(pruned.bogus, undefined); // invalid values dropped
pruned = W.pruneDecisions(many, 200, ['card-0']); // on-screen id retained
assert.strictEqual(Object.keys(pruned).length, 200);
assert.strictEqual(pruned['card-0'], many['card-0']);
assert.deepStrictEqual(W.pruneDecisions(null), {});
assert.deepStrictEqual(W.pruneDecisions(['approved']), {});
assert.strictEqual(W.MAX_STORED_DECISIONS, 200);
// card ids: deterministic, long, collision-free over similar texts
assert.strictEqual(W.cardId('task', 'Reply to the landlord'),
  W.cardId('task', 'reply to the landlord'));
assert.ok(W.cardId('task', 'x').length >= 'task-'.length + 32);
const ids = new Set();
for (let i = 0; i < 5000; i++) ids.add(W.cardId('task', 'pending step number ' + i));
assert.strictEqual(ids.size, 5000);
// a fresh agent report is a fresh card, not covered by an old OK
const agentCard = report => W.buildApprovalCards(
  { conflicts: [], tasks: [], agentsWaiting: [{ name: 'Publisher', lastReport: report }] },
  'en')[0];
assert.notStrictEqual(agentCard('draft A').id, agentCard('draft B').id);
// refreshApprovals: pending count + section line never go stale
view = W.composeWatchtower({ now, lang: 'en', hasVault: true,
  briefingText: briefing, agentsText: agents });
assert.strictEqual(view.counts.approvals, 5);
for (const c of [...view.cards])
  view.cards = W.decideApproval(view.cards, c.id, 'approved');
assert.strictEqual(W.refreshApprovals(view), 0);
assert.strictEqual(view.counts.approvals, 0);
const appr = view.sections.find(x => x.id === 'approvals');
assert.strictEqual(appr.count, 0);
assert.ok(/Nothing waiting/.test(appr.lines[0]));

// --- showcase: counts only, no personal details anywhere ---
view = W.composeWatchtower({ now, lang: 'en', formal: true, showcase: true,
  briefingText: briefing, agentsText: agents, hasVault: true });
// WHOLE view: conflicts/cards/sections/summary/counts — nothing raw
const shown = JSON.stringify(view);
for (const leak of ['Shift at work', 'Dinner plan', 'landlord', 'ticket',
                    '12 emails', 'checked repos', 'draft waiting', 'triage done',
                    '14:00', '22:20', '18:00', '19:00', '07:35', '2026',
                    'Scout', 'Publisher', 'Possible conflict', 'overlap'])
  assert.ok(!shown.includes(leak), 'showcase leaked: ' + leak);
assert.strictEqual(view.conflicts.length, 1); // count preserved…
assert.deepStrictEqual(Object.keys(view.conflicts[0]).sort(),
  ['assumed', 'redacted']); // …but redacted, no text/times/label
assert.ok(/details hidden in showcase/.test(view.sections[0].lines[0]));
assert.ok(view.cards.every(c => c.title === null && c.detail === null));
assert.ok(view.summary.includes('Details hidden in showcase mode'));
// secret shapes in vault lines are redacted even off camera
view = W.composeWatchtower({ now, lang: 'en', hasVault: true,
  briefingText: '## Commitments\n- rotate key sk-ant-api03-abcdefgh12345678 today\n',
  agentsText: '' });
assert.ok(!JSON.stringify(view.sections).includes('sk-ant'));
assert.ok(!JSON.stringify(view.cards).includes('sk-ant'));

// --- personality prompts know the local-only rule ---
assert.ok(/o que você percebeu/.test(P.buildSystemPrompt()));
assert.ok(/counts only/.test(P.buildVoiceInstructions()));

// --- wiring present in the app shell (static checks; no live Mac here) ---
const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
assert.ok(html.includes('data-chip="watchtower"') && html.includes('watchtower.js'));
assert.ok(html.indexOf('src="rituals.js"') < html.indexOf('src="watchtower.js"') &&
  html.indexOf('src="watchtower.js"') < html.indexOf('src="app.js"'),
  'watchtower.js must load after rituals/showcase, before app.js');
const app = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
assert.ok(app.includes('JarvisWatchtower.detectCommand'));
assert.ok(app.includes('runWatchtower') && app.includes('watchtowerDecisions'));
assert.ok(app.includes('showcase: showcaseState.active'),
  'watchtower must compose counts-only while showcase is active');
assert.ok(app.includes('!view.showcase && view.cards.length'),
  'approval buttons must not render in showcase');
assert.ok(app.includes('pruneDecisions') && app.includes('MAX_STORED_DECISIONS'),
  'stored decisions must be pruned in app.js');
assert.ok(app.includes('refreshApprovals(view)'),
  'pending count must refresh after a decide click');
const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
assert.ok(/\.approvalCard/.test(css));
assert.ok(/\.approvalBtn:focus-visible/.test(css), 'approval buttons need a focus ring');
const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
assert.ok(/previous local v0\.32 installation/.test(readme),
  'rollback must name the previous local v0.32 installation');

console.log('watchtower.test.js PASS');
