// v0.22 on-screen timers: pure state machine, injected clock.
const assert = require('assert');
const T = require('../renderer/timers');

const t0 = 1000000;
const timer = T.createTimer({ seconds: 600, label: 'pasta', now: t0 });
assert.ok(timer && timer.state === 'running' && timer.label === 'pasta');
assert.strictEqual(T.remainingMs(timer, t0), 600000);
assert.strictEqual(T.remainingMs(timer, t0 + 61000), 539000);
assert.strictEqual(T.formatClock(T.remainingMs(timer, t0)), '10:00');
assert.strictEqual(T.progress(timer, t0), 0);
assert.strictEqual(T.progress(timer, t0 + 300000), 0.5);

// pause freezes, resume continues from the frozen remainder
assert.strictEqual(T.pause(timer, t0 + 60000), true);
assert.strictEqual(T.remainingMs(timer, t0 + 999999), 540000);
assert.strictEqual(T.tick(timer, t0 + 999999), false, 'paused never fires');
assert.strictEqual(T.resume(timer, t0 + 1000000), true);
assert.strictEqual(T.remainingMs(timer, t0 + 1000000), 540000);

// tick fires exactly once, on transition to done
assert.strictEqual(T.tick(timer, t0 + 1000000 + 539999), false);
assert.strictEqual(T.tick(timer, t0 + 1000000 + 540000), true);
assert.strictEqual(timer.state, 'done');
assert.strictEqual(T.tick(timer, t0 + 2000000), false, 'alarm fires once');
assert.strictEqual(T.remainingMs(timer, t0 + 2000000), 0);
assert.strictEqual(T.progress(timer, t0 + 2000000), 1);
assert.strictEqual(T.pause(timer, t0), false, 'done cannot pause');

// multiple timers are independent
const a = T.createTimer({ seconds: 60, label: 'a', now: t0 });
const b = T.createTimer({ seconds: 120, label: 'b', now: t0 });
assert.notStrictEqual(a.id, b.id);
T.pause(a, t0 + 30000);
assert.strictEqual(T.tick(b, t0 + 120000), true);
assert.strictEqual(a.state, 'paused');

// validation + clock formatting
assert.strictEqual(T.createTimer({ seconds: 3, now: t0 }), null);
assert.strictEqual(T.createTimer({ seconds: 99999, now: t0 }), null);
assert.strictEqual(T.createTimer({ seconds: 'x', now: t0 }), null);
assert.strictEqual(T.formatClock(0), '0:00');
assert.strictEqual(T.formatClock(59000), '0:59');
assert.strictEqual(T.formatClock(61000), '1:01');
assert.strictEqual(T.formatClock(3661000), '1:01:01');
assert.ok(/pasta/.test(T.doneLine(timer, 'en')));
assert.ok(/terminado/.test(T.doneLine(timer, 'pt')));

console.log('timers tests passed');
