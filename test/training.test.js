// v0.22 Training agent: deterministic verdict rules. The coach
// is the authority — no rule here may cancel a coach session.
const assert = require('assert');
const T = require('../renderer/training');

const now = new Date('2026-12-22T08:00:00'); // Tuesday
const green = { bodyBattery: 85, sleepSeconds: 8 * 3600, sleepScore: 88 };
const red = { bodyBattery: 22, sleepSeconds: 4.5 * 3600, sleepScore: 45 };
const amber = { bodyBattery: 42, sleepSeconds: 7 * 3600, sleepScore: 80 };
const V = (o) => T.verdict(Object.assign({ now, lang: 'en', series: {} }, o));

// command detection EN/PT, ordinary chat untouched
assert.strictEqual(T.detectCommand('should I train today?').lang, 'en');
assert.strictEqual(T.detectCommand('devo treinar hoje?').lang, 'pt');
assert.strictEqual(T.detectCommand('training agent').type, 'training');
assert.strictEqual(T.detectCommand('what is training like in Example City'), null);

// green + coach easy -> train as written
let v = V({ summary: green, coachText: '- Today: 6km Z2 leve' });
assert.strictEqual(v.verdict, 'train');
assert.strictEqual(v.coach, 'easy');
assert.strictEqual(v.conflict, false);

// red + coach hard -> modify + conflict, NEVER rest/cancel
v = V({ summary: red, coachText: '## Today\n- Intervalos 6x800m forte' });
assert.strictEqual(v.verdict, 'modify');
assert.strictEqual(v.coach, 'hard');
assert.strictEqual(v.band, 'red');
assert.strictEqual(v.conflict, true);
assert.ok(/message the coach/i.test(v.lines.join(' ')));
assert.ok(!/cancel the coach/i.test(v.lines[0].replace('will not cancel', '')));

// amber + coach hard -> modify (trim), still conflict-flagged
v = V({ summary: amber, coachText: '- Hoje: tiros de limiar' });
assert.strictEqual(v.verdict, 'modify');
assert.strictEqual(v.conflict, true);

// coach rest beats a green watch: coach is the authority
v = V({ summary: green, coachText: '- Today: rest day / folga' });
assert.strictEqual(v.verdict, 'rest');
assert.strictEqual(v.coach, 'rest');

// no coach + red -> rest; no coach + green -> train with caveat
v = V({ summary: red, coachText: '' });
assert.strictEqual(v.verdict, 'rest');
assert.ok(/coach portal/.test(v.lines.join(' ')), 'honest about where the plan lives');
v = V({ summary: green, coachText: '' });
assert.strictEqual(v.verdict, 'train');

// nothing at all -> unknown, honest empty state, no invention
v = V({ summary: {}, coachText: '', briefingText: '' });
assert.strictEqual(v.verdict, 'unknown');
assert.ok(/no coach portal or email access/.test(v.lines.join(' ')));
assert.ok(/never cancels/.test(v.sources.join(' ')));

// pain/illness routes to coach/professional, no diagnosis
v = V({ summary: green, coachText: '- Today: 10km corrida\n- dor no joelho desde ontem' });
assert.strictEqual(v.verdict, 'modify');
assert.ok(/not medical advice/.test(v.lines.join(' ')));

// coach lines: today only, tomorrow excluded
assert.deepStrictEqual(
  T.coachTodayLines('- Tomorrow: longao 20km\n- Today: 6km Z2', now),
  ['Today: 6km Z2']);
assert.deepStrictEqual(
  T.coachTodayLines('- 2026-12-22: 6km Z2\n- 2026-12-23: Intervalos', now),
  ['2026-12-22: 6km Z2']);
assert.strictEqual(T.classifyCoach(['descanso, sem treino']), 'rest');
assert.strictEqual(T.classifyCoach(['longao 18km']), 'hard');
assert.strictEqual(T.classifyCoach(['rodagem leve Z2']), 'easy');
assert.strictEqual(T.classifyCoach([]), 'none');

// briefing fallback counts as coach source, labelled as such
v = V({ summary: green, coachText: '',
  briefingText: '## Health\n- Coach today: 6km Z2 leve' });
assert.strictEqual(v.coachSource, 'briefing.md');
assert.strictEqual(v.verdict, 'train');

// HRV dip vs own week median adds an amber signal
const series = { hrv: [{ hrv: 60 }, { hrv: 62 }, { hrv: 58 }, { hrv: 40 }],
  daily: [] };
const rec = T.recoveryBand({ bodyBattery: 80, hrvMs: 40 }, series);
assert.strictEqual(rec.band, 'amber');
assert.ok(/HRV 40/.test(rec.reasons.map(r => r.en).join(' ')));
assert.strictEqual(T.recoveryBand({}, {}).band, 'unknown');

// PT verdict speaks Portuguese
v = T.verdict({ now, lang: 'pt', summary: green, series: {},
  coachText: '- Hoje: corrida 6km Z2 leve' });
assert.strictEqual(v.headline, 'Treina, senhor');
assert.ok(/treinador/.test(v.lines.join(' ')));

// note finder
assert.strictEqual(
  T.findTrainingNote([{ path: 'Memory/training.md', text: 'x' }]).text, 'x');
assert.strictEqual(T.findTrainingNote([]), null);

assert.strictEqual(T.classifyCoach(['descanso ativo 30min']), 'easy');
assert.ok(/5h00/.test(T.recoveryBand({ sleepSeconds: 17999 }, {}).reasons[0].en));
console.log('training tests passed');
