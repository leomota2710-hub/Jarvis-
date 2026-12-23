'use strict';
const assert = require('assert');
const R = require('../renderer/rituals.js');
const { CHANGELOG } = require('../renderer/changelog.js');
const Brain = require('../renderer/brain.js');

(async () => {
  // --- command detection EN/PT ---
  assert.deepStrictEqual(R.detectCommand('Bom dia, Jarvis'), { type: 'briefing', lang: 'pt' });
  assert.deepStrictEqual(R.detectCommand('bom dia jarvis!'), { type: 'briefing', lang: 'pt' });
  assert.deepStrictEqual(R.detectCommand('Good morning Jarvis'), { type: 'briefing', lang: 'en' });
  assert.deepStrictEqual(R.detectCommand('Jarvis, morning briefing'), { type: 'briefing', lang: 'en' });
  assert.strictEqual(R.detectCommand('system check').type, 'system-check');
  assert.strictEqual(R.detectCommand('Jarvis, verificação do sistema').type, 'system-check');
  assert.strictEqual(R.detectCommand('verificacao do sistema').lang, 'pt');
  assert.strictEqual(R.detectCommand('split up').type, 'agents');
  assert.strictEqual(R.detectCommand('dividam-se').type, 'agents');
  assert.strictEqual(R.detectCommand('mostra os agentes').type, 'agents');
  const res = R.detectCommand('Jarvis, research creatine for runners');
  assert.strictEqual(res.type, 'research'); assert.strictEqual(res.topic, 'creatine for runners');
  const resPt = R.detectCommand('pesquisa sobre botas de montanhismo');
  assert.strictEqual(resPt.type, 'research'); assert.strictEqual(resPt.lang, 'pt');
  assert.strictEqual(resPt.topic, 'botas de montanhismo');
  assert.strictEqual(R.detectCommand('pesquise preços de voos').topic, 'preços de voos');
  // ordinary chat is not hijacked
  assert.strictEqual(R.detectCommand('research shows sleep matters'), null);
  assert.strictEqual(R.detectCommand('bom dia, como estás? dormi mal'), null);
  assert.strictEqual(R.detectCommand('what is a system check in aviation?'), null);
  assert.strictEqual(R.detectCommand(''), null);
  // polite forms work; trailing please/Jarvis never pollutes the topic
  assert.strictEqual(R.detectCommand('system check please').type, 'system-check');
  assert.strictEqual(R.detectCommand('Jarvis, split up please').type, 'agents');
  assert.strictEqual(R.detectCommand('dividam-se por favor').type, 'agents');
  assert.strictEqual(R.detectCommand('research creatine please').topic, 'creatine');
  assert.strictEqual(R.detectCommand('research creatine, Jarvis').topic, 'creatine');
  assert.strictEqual(R.detectCommand('research papers are expensive').type, 'research'); // anchored verb = command
  assert.strictEqual(R.detectCommand('research is expensive'), null);

  // --- improvements: honest counts from the shipped changelog ---
  const tonight = new Date(2026, 11, 22, 22, 0);
  const imp = R.improvementsSummary(CHANGELOG, tonight);
  assert.strictEqual(imp.scope, 'since-yesterday');
  assert.strictEqual(imp.count,
    CHANGELOG.filter(e => e.date >= '2026-12-21' && e.date <= '2026-12-22').length); // future-dated entries excluded
  const later = R.improvementsSummary(CHANGELOG, new Date(2027, 0, 10, 8, 0));
  assert.strictEqual(later.scope, 'total'); // none recent -> labelled total, never fake "since yesterday"
  assert.strictEqual(R.improvementsSummary([], tonight).count, 0);
  assert.strictEqual(R.improvementsSummary([{ date: 'bad', title: 'x' }], tonight).count, 0);
  assert.strictEqual(R.improvementsSummary([{ date: '2027-06-01', title: 'future' }], tonight).count, 0);
  assert.strictEqual(R.improvementsSummary([{ date: '2026-12-21' }], tonight).count, 0);

  // --- briefing note parser (EN + PT headings, template noise skipped) ---
  const note = R.parseBriefingNote([
    '# Briefing', 'updated: 2026-12-22 07:35', '',
    '## Caixa de entrada', '- 23 emails, 3 importantes', '> example ignored',
    '## Pendências', '- [ ] decidir voo', '- encomenda amanhã',
    '## Tempo', '- Galway 9°C, chuva às 15:00',
    '## Notícias', '- AI: modelo novo',
    '## Agenda', '- Turno 14:00-22:20',
    '## Random', '- not a known section'
  ].join('\n'));
  assert.deepStrictEqual(note.inbox, ['23 emails, 3 importantes']);
  assert.deepStrictEqual(note.commitments, ['decidir voo', 'encomenda amanhã']);
  assert.strictEqual(note.weather.length, 1);
  assert.strictEqual(note.news.length, 1);
  assert.strictEqual(note.agenda.length, 1);
  assert.strictEqual(note.updated, '2026-12-22 07:35');
  assert.strictEqual(R.parseBriefingNote('').found, false);
  assert.deepStrictEqual(
    R.parseBriefingNote('## Inbox\n<!-- note\nsecret line -->\n- real item').inbox, ['real item']);
  const found = R.findBriefingNote([
    { path: 'briefing.md', text: 'a' }, { path: 'Memory/briefing.md', text: 'b' }]);
  assert.strictEqual(found.text, 'b'); // Memory/briefing.md preferred
  assert.strictEqual(R.findBriefingNote([{ path: 'Memory/facts.md', text: 'f' }]).text, 'f');
  assert.strictEqual(R.findBriefingNote([]), null);

  // --- briefing composition: honest placeholders, formal persona ---
  const morning = new Date(2026, 11, 22, 8, 0); // Tue 22 Dec 2026
  const b = R.composeBriefing({ now: morning, lang: 'pt', formal: true, changelog: CHANGELOG, briefingText: '' });
  assert.ok(b.text.startsWith('Bom dia, senhor.'));
  assert.ok(b.text.includes('melhorias desde ontem'));
  assert.ok(b.text.includes('ainda não ligado a esta app')); // inbox/commitments honest
  assert.ok(!/emails|°C/.test(b.text)); // no invented inbox/weather numbers
  assert.strictEqual(b.needsBrainAddendum, true);
  const b2 = R.composeBriefing({ now: morning, lang: 'en', formal: false, changelog: CHANGELOG,
    briefingText: '## Inbox\n- 5 emails, 1 important\n## Weather\n- Galway 9C rain later\n## News\n- Markets up' });
  assert.ok(b2.text.startsWith('Good morning, Leo.'));
  assert.ok(b2.text.includes('5 emails, 1 important') && b2.text.includes('Galway 9C'));
  assert.strictEqual(b2.needsBrainAddendum, false);
  assert.ok(R.briefingBrainPrompt('en').includes('Never invent weather'));

  // --- morning verdict + identity ritual (reel DfcPxrCR68s, honest) ---
  assert.strictEqual(b.verdict.state, 'unknown'); // no note: no all-clear claim
  assert.ok(!/Sem desvios relevantes/.test(b.text));
  assert.strictEqual(b2.verdict.state, 'attention');
  assert.strictEqual(b2.verdict.attention, 1);
  const agendaOnly = R.composeBriefing({ now: morning, lang: 'pt', formal: true, changelog: [],
    briefingText: '## Agenda\n- Folga hoje\n## Tempo\n- Galway 8C' });
  assert.strictEqual(agendaOnly.verdict.state, 'unknown'); // absent inbox/commitments is not all-clear
  const stale = R.composeBriefing({ now: morning, lang: 'pt', formal: true, changelog: [],
    briefingText: 'updated: 2026-01-01\n## Inbox\n## Pendências' });
  assert.strictEqual(stale.verdict.state, 'unknown'); // stale note is not all-clear
  const clear = R.composeBriefing({ now: morning, lang: 'pt', formal: true, changelog: [],
    briefingText: 'updated: 2026-12-22\n## Inbox\n- nada novo\n## Pendências\n- nada pendente\n## Agenda\n- Folga hoje' });
  assert.strictEqual(clear.verdict.state, 'clear');
  assert.ok(clear.text.includes('Sem desvios relevantes'));
  assert.strictEqual(clear.sections[0].id, 'verdict');
  const mixed = R.composeBriefing({ now: morning, lang: 'pt', formal: true, changelog: [],
    briefingText: 'updated: 2026-12-22\n## Inbox\n- Nada pendente, mas o voo vence hoje\n## Pendências\n- nada pendente' });
  assert.strictEqual(mixed.verdict.state, 'attention'); // mixed negative line must not hide items
  const future = R.composeBriefing({ now: morning, lang: 'pt', formal: true, changelog: [],
    briefingText: 'updated: 2026-12-23\n## Inbox\n- nada novo\n## Pendências\n- nada pendente' });
  assert.strictEqual(future.verdict.state, 'unknown'); // tomorrow-dated note is not fresh
  const identPt = R.identityCheck('pt'), identEn = R.identityCheck('en');
  assert.ok(identPt.confirmed.includes('sem câmera') && identPt.labelStandby === 'Em espera' && identPt.labelSpeaking === 'Falando');
  assert.ok(identEn.confirmed.includes('no facial recognition') && identEn.labelStandby === 'Standby');

  // --- system check aggregation: all-clear only when everything passes ---
  const pass = (label) => ({ label, status: 'pass', detail: 'ok' });
  const okCheck = R.aggregateSystemCheck([pass('Mic'), pass('Brain')], { lang: 'en' });
  assert.strictEqual(okCheck.allClear, true);
  assert.ok(okCheck.summary.includes('All clear'));
  const warnCheck = R.aggregateSystemCheck([pass('Mic'), { label: 'Vault', status: 'warn', detail: 'not set' }], { lang: 'en' });
  assert.strictEqual(warnCheck.allClear, false);
  assert.ok(!warnCheck.summary.includes('All clear') && warnCheck.summary.includes('Vault'));
  const ptCheck = R.aggregateSystemCheck([{ label: 'Microfone', status: 'fail', detail: 'denied' }], { lang: 'pt', formal: true });
  assert.ok(ptCheck.summary.includes('senhor') && ptCheck.summary.includes('0 de 1'));
  assert.strictEqual(R.aggregateSystemCheck([], {}).allClear, false);

  // --- agents roster + reports ---
  const roster = R.agentRoster(R.parseAgentReports(
    '- Scout: [working] checking repos (2026-12-21)\n- Publisher: [needs-ok] draft waiting\n- Nobody: [ready] x'));
  assert.strictEqual(roster.length, 14);
  assert.strictEqual(roster.find(a => a.id === 'scout').status, 'working');
  assert.ok(roster.find(a => a.id === 'scout').lastReport.includes('checking repos'));
  assert.strictEqual(roster.find(a => a.id === 'publisher').status, 'needs-ok');
  assert.strictEqual(roster.find(a => a.id === 'inbox').status, 'needs-ok'); // default gate
  assert.strictEqual(roster.find(a => a.id === 'editor').lastReport, null);

  // --- timeline / next job (Mon 21 Dec 2026) ---
  const mon = new Date(2026, 11, 21, 9, 0);
  assert.strictEqual(mon.getDay(), 1);
  const jobsMon = R.jobsOnDay(mon);
  assert.ok(jobsMon.some(j => j.id === 'pc-watch'));       // Monday-only job present
  assert.ok(!jobsMon.some(j => j.id === 'podcast'));       // Saturday-only absent
  assert.strictEqual(R.nextJob(mon).id, 'pc-watch');       // 11:04 next after 09:00
  assert.strictEqual(R.nextJob(new Date(2026, 11, 21, 0, 30)).id, 'snus-nudge'); // 01:30
  const late = R.nextJob(new Date(2026, 11, 21, 23, 30));
  assert.strictEqual(late.id, 'snus-nudge'); assert.strictEqual(late.tomorrow, true);
  const sat = new Date(2026, 11, 26, 18, 0);
  assert.strictEqual(sat.getDay(), 6);
  assert.strictEqual(R.nextJob(sat).id, 'podcast');        // Sat 19:27
  assert.ok(jobsMon.every(j => j.dayPercent >= 0 && j.dayPercent <= 100));

  // --- research parsing: counts only from actual content ---
  const report = R.parseResearchReport([
    '# Creatine basics', '## What it does', '- Helps strength', '- Well studied',
    '## Dose', '- 3-5g daily', '## Sources', '- https://example.com/study', '- https://example.com/study'
  ].join('\n'), 'creatine');
  assert.strictEqual(report.title, 'Creatine basics');
  assert.strictEqual(report.blockCount, 2);
  assert.strictEqual(report.sourceCount, 1); // deduped, real URLs only
  const noSrc = R.parseResearchReport('Just a paragraph.\n- a point', 'x');
  assert.strictEqual(noSrc.sourceCount, 0);
  assert.ok(R.researchSpokenSummary(noSrc, 'en', false).includes('no source links'));
  assert.ok(R.researchSpokenSummary(report, 'pt', true).includes('senhor'));
  assert.ok(R.researchPrompt('x', 'en').includes('never invent a URL'));
  assert.ok(R.researchSpokenSummary(report, 'en', false).includes('unverified'));

  // --- personality beats ---
  assert.ok(R.silenceLine('pt', true).includes('senhor'));
  assert.strictEqual(R.lateNightLine(new Date(2026, 11, 21, 14, 0), 'en', false), null);
  assert.ok(R.lateNightLine(new Date(2026, 11, 22, 2, 5), 'pt', true).includes('02:05'));

  // --- formal persona reaches the brain system prompt ---
  let seenBody;
  await Brain.callBrainRouted({
    text: 'hello', settings: { mode: 'openai', keys: { openai: 'sk-test' }, models: {} },
    history: [{ role: 'user', content: 'hello' }], systemExtra: 'Address Leo as sir.',
    fetchImpl: async (url, opts) => {
      seenBody = JSON.parse(opts.body);
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'hi' } }] }) };
    }
  });
  assert.ok(seenBody.messages[0].content.includes('Address Leo as sir.'));

  // One formal rule everywhere: only explicit false is off
  assert.strictEqual(R.address('en', false), 'Leo');
  assert.strictEqual(R.address('en', undefined), 'sir');
  assert.strictEqual(R.address('pt', undefined), 'senhor');

  console.log('rituals.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });

assert.deepStrictEqual(R.detectCommand('Jarvis, walk me through all of my agents'), { type: 'agents', lang: 'en', walkthrough: true });
assert.strictEqual(R.detectCommand('can you walk me through your agents').walkthrough, true);
assert.strictEqual(R.detectCommand('apresenta-me todos os agentes').walkthrough, true);
assert.strictEqual(R.detectCommand('I walked through my agents list yesterday'), null);
const wl = R.agentsWalkthroughLine(R.agentRoster({}), 'en', true);
assert.ok(wl.includes('14 agents') && wl.includes('Scout') && wl.includes('Senior Dev') && wl.includes('wait for your OK'));
console.log('agents walkthrough PASS');
