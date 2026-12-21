'use strict';
const assert = require('assert');
const P = require('../renderer/particles.js');

// states + status line (reel-style STATUS: LISTENING)
assert.deepStrictEqual(P.STATES, ['idle', 'listening', 'thinking', 'speaking', 'error']);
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
assert.strictEqual(P.pointInSilhouette(0.32, 0.3), true); // long hair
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
