'use strict';
const assert = require('assert');
const P = require('../renderer/particles.js');

// states + status line (reel-style STATUS: LISTENING)
assert.deepStrictEqual(P.STATES, ['idle', 'typing', 'listening', 'thinking', 'speaking', 'error']);
assert.strictEqual(P.statusText('listening'), 'STATUS: LISTENING');
assert.strictEqual(P.statusText('speaking'), 'STATUS: SPEAKING');
assert.strictEqual(P.statusText('nonsense'), 'STATUS: IDLE');
assert.strictEqual(P.normalizeState('thinking', 'Transcribing…'), 'thinking');
// app reports failures as setOrb('idle', 'Error — …') -> error state
assert.strictEqual(P.normalizeState('idle', 'Error — check Settings'), 'error');
assert.strictEqual(P.normalizeState('idle', 'Mic blocked — see steps above'), 'error');
assert.strictEqual(P.normalizeState('idle', 'Systems online'), 'idle');
assert.strictEqual(P.normalizeState('idle', 'Demo mode'), 'idle');

// every state has distinct motion/colour params
for (const s of P.STATES) {
  const p = P.STATE_PARAMS[s];
  assert.ok(p && p.main && p.core && p.amp > 0 && p.speed > 0, s);
}
assert.notStrictEqual(P.STATE_PARAMS.listening.main, P.STATE_PARAMS.error.main);
assert.ok(P.STATE_PARAMS.speaking.speed > P.STATE_PARAMS.idle.speed);

// captions: role prefix, whitespace collapse, truncation, empty
assert.strictEqual(P.formatCaption('user', '  hey   Jarvis '), 'Leo: hey Jarvis');
assert.strictEqual(P.formatCaption('assistant', 'Voice test received.'), 'Jarvis: Voice test received.');
assert.strictEqual(P.formatCaption('user', '   '), '');
const long = P.truncateCaption('word '.repeat(60), 50);
assert.ok(long.length <= 50 && long.endsWith('…'));

// silhouette: head centre + torso inside, far corners outside
assert.strictEqual(P.pointInSilhouette(0, -0.62), true);
assert.strictEqual(P.pointInSilhouette(0.32, 0.3), true); // mantle/torso
assert.strictEqual(P.pointInSilhouette(0, 0.6), true);
assert.strictEqual(P.pointInSilhouette(-0.95, -0.95), false);
assert.strictEqual(P.pointInSilhouette(0.95, 0.95), false);

// particles: exact count, bounded, deterministic, some gold near neck
const a = P.makeParticles(850);
const b = P.makeParticles(850);
assert.strictEqual(a.length, 850);
assert.deepStrictEqual(a.slice(0, 5), b.slice(0, 5));
assert.ok(a.every(p => Math.abs(p.x) <= 1.05 && Math.abs(p.y) <= 1.05 && p.size > 0));
assert.ok(a.every(p => !p.gold)); // no orange/gold in MIRA-style look
assert.ok(P.contourPaths().length > 20);
assert.strictEqual(P.headTurnDirection('turn your head to the right'), 1);
assert.strictEqual(P.headTurnDirection('vira a cabeça para a esquerda'), -1);
assert.strictEqual(P.headTurnDirection('hello'), null);
assert.strictEqual(P.headTurnDirection('I bought headphones, right?'), null);
assert.strictEqual(P.headTurnDirection('my head hurts on the right side'), null);
assert.strictEqual(P.makeParticles(99999).length, 2000); // perf cap

// branches: deterministic segments starting near the neck
const br = P.makeBranches();
assert.ok(br.length > 20);
assert.deepStrictEqual(br, P.makeBranches());
assert.ok(br.every(([x1, y1, x2, y2]) =>
  [x1, y1, x2, y2].every(v => Number.isFinite(v) && Math.abs(v) <= 1.2)));

// create() is safe without a real canvas (Node / fallback to orb)
assert.strictEqual(P.create(null), null);
assert.strictEqual(P.create({}), null);

console.log('particles.test.js PASS');

// Mountain-temple scene: deterministic ridges + temple, emerald palette
assert.ok(P.SCENE.ridgeFar.length >= 8 && P.SCENE.ridgeNear.length >= 6);
assert.ok(P.SCENE.temple.x > 0.3 && P.SCENE.temple.x < 0.55 && P.SCENE.temple.y > 0.5 && P.SCENE.temple.y < 0.8, 'temple crop-safe behind figure');
assert.ok(Object.isFrozen(P.SCENE) && Object.isFrozen(P.SCENE.ridgeFar) && Object.isFrozen(P.SCENE.temple));
assert.ok([...P.SCENE.ridgeFar,...P.SCENE.ridgeMid,...P.SCENE.ridgeNear].every(([x,y]) => x>=0 && x<=1 && y>=0 && y<=1));
assert.ok(P.SCENE.ridgeFar.every(([x,y]) => x>=0 && x<=1 && y>=0 && y<=1));
assert.strictEqual(P.STATE_PARAMS.idle.main, '#38bdf8'); // v0.13 clean blue
console.log('temple scene PASS');

// Fake-canvas smoke: create()+draw() runs the whole landscape path
(function () {
  const calls = [];
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, { get: (o, k) => {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
    if (typeof k === 'string') return (...a) => { calls.push(k); };
    return undefined;
  }, set: () => true });
  const canvas = { clientWidth: 1440, clientHeight: 900, width: 0, height: 0,
    getContext: () => ctx };
  let rafCb = null;
  global.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
  global.cancelAnimationFrame = () => {};
  const face = P.create(canvas, {});
  assert.ok(face, 'create with fake canvas');
  rafCb(1000); rafCb(2000); // two frames incl. temple/ridges/mist
  face.setState('speaking'); rafCb(3000);
  assert.ok(calls.includes('clearRect'), 'transparent overlay, backdrop visible');
  assert.ok(!calls.includes('fillRect'), 'no opaque full-canvas paint');
  assert.ok(calls.includes('arc'));
  face.destroy();
  console.log('fake-canvas draw PASS');
})();

// v0.12 light design perf caps (Intel Mac, no freeze)
assert.deepStrictEqual(P.PERF, { maxParticles: 420, defaultParticles: 340, fps: 30, idleFps: 20, maxDpr: 1, stars: 14 });
const fs = require('fs');
const css = fs.readFileSync(__dirname + '/../renderer/styles.css', 'utf8');
assert.ok(!css.includes('data:image'), 'v0.13 from zero: no photo backdrop');
assert.ok(!css.includes('backdrop-filter'), 'no expensive blur');
assert.ok(/body\.showcase #composer\{display:flex\}/.test(css), 'typing always visible in showcase');
assert.ok(fs.statSync(__dirname + '/../renderer/assets/mountain-god.webp').size < 120000, 'backdrop <120KB');
console.log('light design perf PASS');

assert.ok(css.includes('body.mini header'),'mini mode styled from zero');

// v0.16 living orb: energy ladder + smooth lerp + fps caps
assert.ok(P.energyFor('idle') < P.energyFor('typing'));
assert.ok(P.energyFor('typing') < P.energyFor('listening'));
assert.ok(P.energyFor('listening') < P.energyFor('thinking'));
assert.ok(P.energyFor('thinking') <= P.energyFor('speaking'));
assert.strictEqual(P.energyFor('nonsense'), P.energyFor('idle'));
assert.strictEqual(P.fpsFor('idle'), 20);
assert.strictEqual(P.fpsFor('thinking'), 30);
assert.strictEqual(P.normalizeState('typing'), 'typing');
const e0 = P.energyFor('idle'), e1 = P.energyFor('thinking');
const step = P.lerpEnergy(e0, e1, 0.05);
assert.ok(step > e0 && step < e1, 'energy moves part-way, no jump cut');
let e = e0; for (let i = 0; i < 200; i++) e = P.lerpEnergy(e, e1, 0.05);
assert.ok(Math.abs(e - e1) < 0.001, 'energy converges');
assert.strictEqual(P.lerpEnergy(e0, e1, 0), e0);
console.log('living orb PASS');

// v0.17 black hole (Leo: cleaner, "more like a black hole",
// disc visibly moving even at idle): disc geometry + caps
const sc = P.makeBlackHole();
assert.strictEqual(sc.length, 340);
assert.strictEqual(P.makeBlackHole(99999).length, 420, 'hard point cap');
assert.deepStrictEqual(P.makeBlackHole(100).map(p=>[p.theta,p.r]),
  P.makeBlackHole(100).map(p=>[p.theta,p.r]), 'deterministic');
assert.ok(sc.filter(p=>!p.infall).every(p => p.r >= P.BLACKHOLE.innerR && p.r <= 1.001),
  'disc points outside the event horizon');
assert.ok(sc.some(p => p.infall) && sc.filter(p=>p.infall).length < sc.length * 0.15,
  'sparse infalling points');
assert.strictEqual(sc.filter(p => p.highlight).length, P.BLACKHOLE.highlights);
assert.ok(sc.filter(p=>p.highlight).every(p=>!p.infall), 'flares live in the disc');
// projection: flattened disc (tilt), depth varies, rotation moves points
for (const p of sc) P.projectBlackHole(p, 0.7, 0.16);
assert.ok(sc.every(p => Math.abs(p.sx) <= 1.35 && Math.abs(p.sy) <= 0.55),
  'disc is a tilted ellipse, not a sphere');
assert.ok(Math.max(...sc.map(p=>p.sz)) > 0.9 && Math.min(...sc.map(p=>p.sz)) < -0.9,
  'front/back depth for core occlusion');
const probe = { ...sc.find(p=>!p.infall) }; delete probe.ang; // rotation-driven path
P.projectBlackHole(probe, 0, 0.16); const x0 = probe.sx;
P.projectBlackHole(probe, 1.2, 0.16);
assert.ok(Math.abs(probe.sx - x0) > 0.01, 'disc visibly rotates');
// inner orbits faster than outer (Kepler-style swirl)
const inner = { theta: 0, r: P.BLACKHOLE.innerR, yOff: 0, highlight: false, infall: false };
const outer = { theta: 0, r: 1, yOff: 0, highlight: false, infall: false };
P.projectBlackHole(inner, 0.5, 0.16); P.projectBlackHole(outer, 0.5, 0.16);
assert.ok(inner.th > outer.th * 1.8, 'inner disc swirls faster');
// highlights flare slightly outward with energy
const hi = { ...sc.find(p => p.highlight) }; delete hi.ang;
P.projectBlackHole(hi, 0.7, 0.16); const hiIdle = Math.hypot(hi.sx, hi.sy / P.BLACKHOLE.tilt);
P.projectBlackHole(hi, 0.7, 1);
assert.ok(Math.hypot(hi.sx, hi.sy / P.BLACKHOLE.tilt) > hiIdle, 'flare expands when thinking');
assert.strictEqual(P.fpsFor('idle'), 20); assert.strictEqual(P.fpsFor('speaking'), 30);
// idle rotation is clearly alive, not static (Leo 23:44)
const src = require('fs').readFileSync(__dirname + '/../renderer/particles.js', 'utf8');
assert.ok(/rotation \+= dt \* \(0\.16 \+ e \* e \* 1\.15\)/.test(src),
  'ancient heavier idle swirl present within 20fps cap');
// v0.18 ancient layer: bronze astrolabe ticks + sparse bronze embers
assert.strictEqual(P.ancientTicks().length, 48);
assert.strictEqual(P.ancientTicks().filter(t => t.major).length, 8);
const bronze = sc.filter(p => p.bronze).length;
assert.ok(bronze > 10 && bronze < sc.length * 0.25, 'bronze is an accent, not gold wash');
console.log('black hole PASS');

assert.ok(P.discRadius(380,218) > P.discRadius(320,184) &&
  P.discRadius(320,184) > P.discRadius(272,156),
  'black hole actually shrinks as chat grows');
console.log('disc shrink PASS');

// v0.19 themes (Leo rejected v0.18; EHT hero default, variants selectable)
assert.deepStrictEqual(Object.keys(P.THEMES), ['eht', 'current', 'eclipse', 'gargantua', 'oracle']);
assert.strictEqual(P.normalizeTheme('ECLIPSE'), 'eclipse');
assert.strictEqual(P.normalizeTheme('gargantua'), 'gargantua');
assert.strictEqual(P.normalizeTheme('nonsense'), 'gargantua');
assert.strictEqual(P.normalizeTheme(), 'gargantua');
for (const [name, th] of Object.entries(P.THEMES)) {
  assert.ok(th.coreScale >= 1 && th.coreScale <= 2, name + ' core');
  assert.ok(th.tilt > 0.1 && th.tilt <= 0.9, name + ' tilt');
  assert.ok(th.discShare > 0 && th.discShare <= 1, name + ' share');
  assert.ok(th.spin > 0, name + ' always moving');
  assert.ok(Object.isFrozen(th), name + ' frozen');
}
assert.ok(P.THEMES.gargantua.coreScale > 1.3, 'reference huge core');
assert.ok(P.THEMES.eclipse.ring > P.THEMES.current.ring, 'A astrolabe ring strongest');
assert.ok(P.THEMES.gargantua.lens > P.THEMES.eclipse.lens, 'B lensing strongest');
assert.strictEqual(P.THEMES.oracle.shards, 9);
assert.ok(P.THEMES.oracle.discShare < P.THEMES.eclipse.discShare, 'C sparsest');
// theme tilt actually flattens projection
const tp = { theta: Math.PI / 2, r: 1, yOff: 0, highlight: false, infall: false };
P.projectBlackHole(tp, 0, 0.16, P.THEMES.eclipse.tilt); const flatY = Math.abs(tp.sy);
P.projectBlackHole(tp, 0, 0.16, P.THEMES.current.tilt);
assert.ok(flatY < Math.abs(tp.sy), 'eclipse disc flatter than current');
// every theme draws on fake canvas, idle + thinking, setTheme validates
(function () {
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, { get: (o, k) => {
    if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => grad;
    return typeof k === 'string' ? (...a) => {} : undefined;
  }, set: () => true });
  const canvas = { clientWidth: 760, clientHeight: 440, width: 0, height: 0, getContext: () => ctx };
  let rafCb = null;
  global.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
  global.cancelAnimationFrame = () => {};
  const face = P.create(canvas, {});
  assert.strictEqual(face.getTheme(), 'gargantua', 'Gargantua reference is default (Leo 00:44)');
  for (const name of ['eht', 'current', 'eclipse', 'gargantua', 'oracle']) {
    assert.strictEqual(face.setTheme(name), name);
    face.setState('idle'); rafCb(5000); rafCb(6000);
    face.setState('thinking'); rafCb(7000);
    face.setState('error'); rafCb(8000); // error geometry, no crash
  }
  assert.strictEqual(face.setTheme('bogus'), 'gargantua');
  face.destroy();
  console.log('ancient variants PASS');
})();

// EHT hero: warm ring colours, face-on, no astrolabe/shards clutter
assert.strictEqual(P.THEMES.eht.main, '#f59e0b');
assert.strictEqual(P.THEMES.eht.ring, 0);
assert.strictEqual(P.THEMES.eht.shards, 0);
const ehtSrc = require('fs').readFileSync(__dirname + '/../renderer/particles.js', 'utf8');
assert.ok(ehtSrc.includes('Event Horizon hero'), 'EHT draw path present');
assert.ok(!ehtSrc.includes('ctx.shadowBlur'), 'no shadowBlur perf trap');
console.log('eht hero PASS');

// move-and-pause breathing (Leo 00:44)
assert.ok(P.breathEnvelope(0, 0.16) < 0.1, 'starts in pause');
assert.ok(P.breathEnvelope(2, 0.16) > 0.9, 'full move mid-cycle idle');
assert.ok(P.breathEnvelope(5.5, 0.16) < 0.1, 'pause hold late idle cycle');
assert.ok(P.breathEnvelope(1.2, 0.92) > 0.9, 'thinking moves sooner');
for (let t = 0; t < 20; t += 0.1) {
  const v = P.breathEnvelope(t, 0.5);
  assert.ok(v >= 0.06 && v <= 1, 'envelope bounded');
}
console.log('breathing pause PASS');
