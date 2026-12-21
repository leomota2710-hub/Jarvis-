'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const M = require('../renderer/motion.js');
const S = require('../renderer/showcase.js');

// --- easing: endpoints, clamping, monotonic settle ---
for (const name of Object.keys(M.EASINGS)) {
  assert.strictEqual(M.ease(name, 0), 0, name + ' starts at 0');
  assert.ok(Math.abs(M.ease(name, 1) - 1) < 1e-9, name + ' ends at 1');
  assert.strictEqual(M.ease(name, -2), M.ease(name, 0), name + ' clamps low');
  assert.strictEqual(M.ease(name, 5), M.ease(name, 1), name + ' clamps high');
  assert.strictEqual(M.ease(name, NaN), 0, name + ' NaN is safe');
  assert.ok(M.EASING_CSS[name], name + ' has a CSS twin');
}
assert.ok(M.ease('easeOut', 0.5) > 0.5, 'easeOut front-loads');
assert.ok(M.ease('easeIn', 0.5) < 0.5, 'easeIn back-loads');
assert.ok(M.ease('easeOutExpo', 0.5) > 0.9, 'expo settles long');
assert.ok(M.ease('easeOutBack', 0.8) > 1, 'back overshoots slightly');
assert.strictEqual(M.ease('nonsense', 0.5), M.ease('easeOut', 0.5),
  'unknown easing falls back to easeOut');
let prev = -Infinity;
for (let t = 0; t <= 1.0001; t += 0.05) {
  const v = M.ease('easeInOut', t);
  assert.ok(v >= prev, 'easeInOut monotonic');
  prev = v;
}

// --- reduced motion signal handling ---
assert.strictEqual(M.prefersReducedMotion(true), true);
assert.strictEqual(M.prefersReducedMotion(false), false);
assert.strictEqual(M.prefersReducedMotion(() => ({ matches: true })), true);
assert.strictEqual(M.prefersReducedMotion(() => { throw new Error('x'); }), false);

// --- split text: PT + EN, punctuation/accents preserved, capped ---
let split = M.splitWords('Às suas ordens, senhor. Bom dia!');
assert.deepStrictEqual(split.words.map(w => w.text),
  ['Às', 'suas', 'ordens,', 'senhor.', 'Bom', 'dia!']);
assert.strictEqual(split.truncated, false);
assert.deepStrictEqual(M.splitWords('  At   your\nservice,  Sir. ').words.map(w => w.text),
  ['At', 'your', 'service,', 'Sir.']);
assert.deepStrictEqual(M.splitWords(''), { words: [], totalWords: 0, truncated: false });
assert.deepStrictEqual(M.splitWords(null).words, []);
const long = Array.from({ length: 80 }, (_, i) => 'word' + i).join(' ');
split = M.splitWords(long);
assert.strictEqual(split.words.length, M.MAX_CAPTION_WORDS, 'word count capped');
assert.strictEqual(split.totalWords, 80);
assert.strictEqual(split.truncated, true);
assert.strictEqual(split.words[split.words.length - 1].text, '…');
assert.strictEqual(M.splitWords(long, { maxWords: 5 }).words.length, 5);

// --- caption reveal plan: stagger, budget, reduced motion ---
let plan = M.captionRevealPlan('At your service, Sir. Good evening.');
assert.strictEqual(plan.animate, true);
assert.strictEqual(plan.words.length, 6);
assert.strictEqual(plan.words[0].delayMs, 0);
assert.ok(plan.words[5].delayMs > plan.words[1].delayMs, 'delays stagger up');
assert.ok(plan.staggerMs >= 100 && plan.staggerMs <= 150,
  'short line staggers near speech pace');
plan = M.captionRevealPlan(long);
assert.ok(plan.totalMs <= 2700, 'long caption still lands in ~2.6s, got ' + plan.totalMs);
assert.ok(plan.staggerMs < 100, 'long line stagger compresses');
plan = M.captionRevealPlan('Boa noite, senhor.', { reducedMotion: true });
assert.strictEqual(plan.animate, false);
assert.ok(plan.words.every(w => w.delayMs === 0 && w.durationMs === 0),
  'reduced motion: no stagger, no duration');
assert.strictEqual(M.captionRevealPlan('').animate, false);

// Redaction happens BEFORE splitting: the split words of a redacted
// caption can never contain the secret (app.js sets the caption from
// captionForShowcase, motion.js only splits what is already safe).
const redacted = S.captionForShowcase('assistant',
  'Your key sk-ant-abcdefgh12345678 is safe, senhor.');
plan = M.captionRevealPlan(redacted);
assert.ok(!plan.words.map(w => w.text).join(' ').includes('sk-ant'),
  'no secret survives into split words');
assert.ok(plan.words.some(w => w.text === '[key'), 'redaction marker is captioned');

// --- parallax: depth ordering, clamping, reduced motion ---
let par = M.parallaxOffsets(1, 0);
assert.ok(Math.abs(par.layers.near.x) > Math.abs(par.layers.far.x),
  'near ridge moves more than far ridge');
assert.ok(par.layers.near.x < 0, 'layers drift against the pointer');
assert.ok(par.layers.glow.x > 0, 'glow drifts opposite for depth');
assert.ok(/translate3d\(-?[\d.]+px,/.test(par.layers.humanoid.transform));
par = M.parallaxOffsets(99, -99);
assert.strictEqual(Math.abs(par.layers.near.x), 14, 'pointer input clamped');
par = M.parallaxOffsets(1, 1, { reducedMotion: true });
assert.ok(Object.values(par.layers).every(l => l.x === 0 && l.y === 0),
  'reduced motion: parallax zeroed');
assert.deepStrictEqual(M.normalisePointer(0, 0, 1000, 500), { x: -1, y: -1 });
assert.deepStrictEqual(M.normalisePointer(500, 250, 1000, 500), { x: 0, y: 0 });
assert.deepStrictEqual(M.normalisePointer(10, 10, 0, 0), { x: 0, y: 0 });
assert.deepStrictEqual(M.normalisePointer(NaN, undefined, 1000, 500), { x: 0, y: 0 },
  'non-finite pointer coords never yield NaN offsets');

// --- pullback: starts close, reveals, wake syncs to materialise ---
let pull = M.pullbackPlan({ trigger: 'wake' });
assert.strictEqual(pull.animate, true);
assert.strictEqual(pull.durationMs, 2200, 'wake pullback matches materialise');
assert.ok(pull.keyframes[0].scale > 1.1, 'starts close');
assert.strictEqual(pull.keyframes[pull.keyframes.length - 1].scale, 1,
  'ends at rest scale');
assert.ok(pull.ridgeScales.far < pull.ridgeScales.near,
  'far ridge pulls back less than near');
assert.strictEqual(M.pullbackPlan({ trigger: 'enter' }).durationMs, 1400);
pull = M.pullbackPlan({ trigger: 'wake', reducedMotion: true });
assert.strictEqual(pull.animate, false);
assert.strictEqual(pull.keyframes[0].scale, 1, 'reduced motion: no pullback');

// --- HUD wipe plan ---
let wipe = M.wipePlan();
assert.strictEqual(wipe.animate, true);
assert.strictEqual(wipe.keyframes[0].clipPath, 'inset(0 0 100% 0)');
assert.strictEqual(wipe.keyframes[1].clipPath, 'inset(0 0 0 0)');
wipe = M.wipePlan({ reducedMotion: true });
assert.strictEqual(wipe.animate, false);
assert.strictEqual(wipe.durationMs, 0);

// --- wiring safety: textContent only, script order, CSS guards ---
const motionSrc = fs.readFileSync(
  path.join(__dirname, '..', 'renderer', 'motion.js'), 'utf8');
assert.ok(!/\.innerHTML\s*=/.test(motionSrc),
  'motion.js never assigns innerHTML (user text stays textContent)');
assert.ok(motionSrc.includes('inner.textContent = word.text'));
assert.ok(motionSrc.includes("getElementById('showcaseCaption')"),
  'wiring observes the showcase caption app.js already redacted');
assert.ok(!motionSrc.includes("mask.setAttribute('aria-hidden'") &&
  !motionSrc.includes("caption.setAttribute('aria-label'"),
  'caption words stay readable by AT; no stale aria-label can outlive a line');
const index = fs.readFileSync(
  path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
assert.ok(index.indexOf('src="motion.js"') > index.indexOf('src="showcase.js"') &&
  index.indexOf('src="motion.js"') < index.indexOf('src="app.js"'),
  'motion.js loads after showcase.js, before app.js');
const css = fs.readFileSync(
  path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
for (const needle of ['.motionWord', 'motionPullback', '.motionGrain',
  'hudWipe', '--par-near-x']) {
  assert.ok(css.includes(needle), 'styles.css has ' + needle);
}
// Anchor to the motion section: other features append their own
// reduced-motion blocks after this one, so lastIndexOf would drift.
const motionCss = css.slice(css.indexOf('/* Motion design (motion.js)'));
const reducedBlock = motionCss.slice(
  motionCss.indexOf('@media(prefers-reduced-motion:reduce)'));
assert.ok(reducedBlock.includes('.motionWordInner') &&
  reducedBlock.includes('motion-pullback') &&
  reducedBlock.includes('#panelView'),
  'reduced-motion block stills the new animations');
assert.ok(!/body\.showcase #orbWrap\{transform:translate3d\(var\(--par-humanoid/.test(css),
  'parallax never moves #orbWrap (the Talk button must not drift)');
assert.ok(css.includes('body.showcase #particleCanvas{transform:translate3d(var(--par-humanoid-x'),
  'humanoid parallax moves the canvas, keeping its base transform');
assert.ok(!css.includes('.motionWordInner{display:inline-block;will-change'),
  'no persistent will-change layers left on caption words');

console.log('motion.test.js PASS');
