const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const D = require('../renderer/stardust.js'), Fig = require('../renderer/figure.js'), Life = require('../renderer/life-scenes.js'), Loud = require('../renderer/loudness.js');
const Company = require('../renderer/company.js'), HQ = require('../renderer/hq.js'), Core = require('../renderer/agent-core.js'), VT = require('../renderer/voice-tools.js'), U = require('../renderer/understand.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('stardust takes the shape of what he does and of the subject', () => {
  const idle = D.shapeOf('idle', 'neural'), talk = D.shapeOf('speaking', 'globe'), hill = D.shapeOf('speaking', 'health');
  assert.notDeepEqual(idle, talk); assert.notDeepEqual(talk, hill);
  let s = D.start(); for (let i = 0; i < 60; i++) s = D.step(s, 'speaking', null, .05, 'globe') || s;
  for (const v of Object.values(s)) if (typeof v === 'number') assert.ok(Number.isFinite(v));
  assert.equal(D.quality('eco', false).fps, 0);
  assert.ok(D.quality('cinematic', true).share >= D.quality('balanced', true).share);
});
test('the light of the voice stays between 0 and 1', () => {
  const b = D.bandsFrom(new Uint8Array(128).fill(255)); for (const v of [].concat(...Object.values(b).map(x => typeof x === 'number' ? x : [...x]))) assert.ok(v >= 0 && v <= 1.0001);
  assert.ok(Loud.rhythm(1.2)); 
});
test('the humanoid mode answers to its name and to nothing else', () => {
  for (const t of ['modo humanoide', 'Jarvis, ativa o modo humanoide', 'humanoid mode', 'show me your humanoid form', 'turn on humanoid mode please', 'liga o modo humanoide']) assert.equal(Fig.asks(t), 'on', t);
  for (const t of ['sai do modo humanoide', 'exit humanoid mode', 'desliga o modo humanoide', 'humanoid mode off']) assert.equal(Fig.asks(t), 'off', t);
  for (const t of ['what is a humanoid robot?', 'pesquisa sobre robôs humanoides', 'human rights news', 'back to stardust', 'natureza humana', '']) assert.equal(Fig.asks(t), null, t);
  assert.equal(Fig.asks('back to stardust', true), 'off');
});
test('the figure comes only from a file he chooses, never from the project', () => {
  const own = ['renderer/figure.js', 'renderer/presence.js', 'renderer/index.html'].map(read).join('\n');
  assert.doesNotMatch(own, /data:image\/(?:png|jpe?g|webp);base64|figure\.(?:png|jpe?g|webp)/);
  assert.match(read('main.js'), /'figure:choose'[\s\S]{0,120}isOurSender/); assert.match(read('main.js'), /'figure:read'[\s\S]{0,60}isOurSender/);
});
test('goals and agents open when he asks to see them', () => {
  for (const t of ['show my goals', 'mostra minhas metas', 'Jarvis, me mostra os meus objetivos', 'mostra as montanhas das minhas metas', 'open the goals']) assert.equal(Life.asks(t), 'goals', t);
  for (const t of ['show me the agents', 'mostra os agentes', 'mostra a empresa de agentes', 'show my company of agents']) assert.equal(Life.asks(t), 'agents', t);
  for (const t of ['pede pro Scout pesquisar metas', 'what are goals?', 'stop the agents', 'show me the news', 'para os agentes', 'cria uma meta nova', 'show agents of chaos trailer']) assert.equal(Life.asks(t), null, t);
});
test('the goal he hears named comes to the front', () => {
  const names = ['First half marathon', 'Alpine expedition', 'First video online'];
  assert.equal(Life.named('Your half marathon is on course.', names), 0); assert.equal(Life.named('The expedition still needs a guide', names), 1);
  assert.equal(Life.named('Good evening, sir.', names), -1); assert.equal(Life.named('That comes first.', names), -1);
  assert.equal(Life.climbed({ status: 'active', milestones: [{ done: true }, { done: false }] }), .5);
  assert.equal(Life.climbed({ status: 'active', milestones: [] }), 0); assert.equal(Life.climbed({ status: 'completed', milestones: [] }), 1);
});
test('the constellation shows only work that is really running', () => {
  const agents = [...Core.DEFAULTS, { id: 'mine', name: 'Mine', builtin: false }], idle = Life.crew(agents, [], Company, HQ.live);
  assert.equal(idle.mission, null); assert.ok(idle.nodes.every(n => !n.busy && n.people.every(p => !p.busy))); assert.equal(idle.nodes.at(-1).id, 'custom');
  assert.equal(idle.nodes.reduce((n, t) => n + t.people.length, 0), agents.length - 1);
  const scout = agents.find(a => a.id === 'scout'), on = Life.crew(agents, [{ status: 'running', step: 'agent', lead: 'research', tasks: [{ status: 'running', agent: scout }] }], Company, HQ.live);
  assert.deepEqual(on.nodes.filter(n => n.busy).map(n => n.id), ['research']); assert.deepEqual(on.nodes.flatMap(n => n.people).filter(p => p.busy).map(p => p.id), ['scout']);
});
test('voice and natural requests reach the new scenes', () => {
  assert.ok(VT.PANELS.includes('goals')); assert.ok(VT.NAMES.includes ? VT.NAMES.includes('humanoid_mode') : VT.NAMES.has('humanoid_mode'));
  assert.deepEqual(VT.checkArgs('humanoid_mode', { on: false }), { ok: true, args: { on: false } });
  assert.deepEqual(VT.checkArgs('show_panel', { panel: 'goals' }), { ok: true, args: { panel: 'goals' } });
});
test('light is written so that macOS can show it, and an empty picture is noticed', () => {
  // Colour without opacity vanished on the founder's Mac: every shader states both.
  for (const f of ['renderer/stardust.js', 'renderer/figure.js']) for (const m of read(f).match(/gl_FragColor=vec4\([^;]+;/g)) assert.match(m, /max\(c\.r,max\(c\.g,c\.b\)\)/, f + ' ' + m);
  const p = read('renderer/presence.js'); assert.match(p, /D\.create\(chip,/); assert.match(p, /JarvisFigure\.create\(chipFigure,/); assert.equal((p.match(/if \(!lit\(/g) || []).length, 2);
});
test('the processor can draw every shape with sane numbers', () => {
  const spots = D.places(400, () => true), s = D.start(); let drawn = 0;
  const ctx = { canvas: { width: 800, height: 500 }, clearRect() {}, createRadialGradient: () => ({ addColorStop() {} }), fillRect(x, y, w) { assert.ok(Number.isFinite(x + y + w)); drawn++; } };
  for (const [state, topic] of [['idle', 'neural'], ['listening', 'neural'], ['thinking', 'neural'], ['speaking', 'globe'], ['speaking', 'health']]) { for (let i = 0; i < 40; i++) D.step(s, state, null, .1, topic); drawn = 0; D.flat(ctx, spots, s, .7, 400); assert.ok(drawn > 150, state + ' ' + topic + ' ' + drawn); }
});
