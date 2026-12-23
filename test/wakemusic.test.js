'use strict';
const assert = require('assert');
const W = require('../renderer/wakemusic.js');

let n = 0;
function ok(cond, msg) { assert(cond, msg); n++; }

// Settings normalisation
assert.deepStrictEqual(W.normalizeWakeMusic(undefined), { enabled: true, volume: 35 }); n++;
assert.deepStrictEqual(W.normalizeWakeMusic({ enabled: false, volume: 80 }), { enabled: false, volume: 80 }); n++;
assert.deepStrictEqual(W.normalizeWakeMusic({ enabled: 'yes', volume: 250 }), { enabled: true, volume: 100 }); n++;
assert.deepStrictEqual(W.normalizeWakeMusic({ volume: -5 }), { enabled: true, volume: 0 }); n++;
assert.deepStrictEqual(W.normalizeWakeMusic({ volume: 'loud' }), { enabled: true, volume: 35 }); n++;
assert.deepStrictEqual(W.normalizeWakeMusic([1, 2]), { enabled: true, volume: 35 }); n++;
ok(W.normalizeWakeMusic({ volume: 33.6 }).volume === 34, 'volume rounds');

// Gain mapping: silent at 0, capped recording-safe at 100, monotonic
ok(W.gainForVolume(0) === 0, 'zero volume is silent');
ok(W.gainForVolume(100) === 0.5, 'full volume capped at 0.5');
ok(W.gainForVolume(35) > 0 && W.gainForVolume(35) < W.gainForVolume(70), 'gain monotonic');
ok(W.gainForVolume('junk') === W.gainForVolume(35), 'corrupt volume uses default gain');

// Composition: original generated notes only, bounded, sane
const notes = W.schedule();
ok(notes.length >= 8, 'a real piece, not a beep');
for (const note of notes) {
  ok(note.freq > 40 && note.freq < 2000, 'freq in musical range: ' + note.freq);
  ok(note.start >= 0 && note.dur > 0, 'note timing sane');
  ok(note.start + note.dur <= W.DURATION_SECONDS + 0.001, 'note ends within piece');
  ok(note.gain > 0 && note.gain <= 0.5, 'note gain bounded');
  ok(note.attack > 0 && note.attack < note.dur, 'attack inside duration');
  ok(['sine', 'triangle'].includes(note.type), 'soft oscillator only');
}
ok(Math.max(...notes.map(x => x.start + x.dur)) >= 14, 'piece breathes (~16s)');
// schedule() returns copies
notes[0].freq = 1;
ok(W.schedule()[0].freq !== 1, 'composition cannot be mutated by callers');

// Ritual gating
ok(W.shouldPlay('wake', { enabled: true, volume: 35 }), 'wake plays');
ok(!W.shouldPlay('wake', { enabled: false, volume: 35 }), 'toggle off silences wake');
ok(!W.shouldPlay('wake', { enabled: true, volume: 0 }), 'volume 0 silences wake');
ok(W.shouldPlay('wake', undefined), 'defaults play (User asked for music)');
for (const t of ['goodnight', 'exit', 'enter', 'guide', 'demo', 'lore', null, undefined])
  ok(!W.shouldPlay(t, { enabled: true, volume: 35 }), 'no music for ' + t);
ok(W.shouldStop('goodnight') && W.shouldStop('exit'), 'goodnight/exit stop music');
ok(!W.shouldStop('wake') && !W.shouldStop('demo'), 'wake/demo do not stop music');
ok(W.DUCK_FACTOR > 0 && W.DUCK_FACTOR < 0.5, 'ducking is real but not mute');

// Player is inert and honest without WebAudio (Node)
(async () => {
  let starts=0; const opening=W.createOpeningStarter({play:async()=>{starts++;return true;}},()=>({enabled:true,volume:35}));
  ok(await opening()==='playing','opening starts independently of wake');
  ok(await opening()==='already'&&starts===1,'opening only plays once');
  ok(await W.createOpeningStarter({play:async()=>false},()=>({enabled:true,volume:35}))()==='blocked','opening reports blocked audio');
  ok(await W.createOpeningStarter({play:async()=>{throw Error('must not play');}},()=>({enabled:false}))()==='disabled','opening respects disabled setting');
  const p = W.createPlayer({});
  ok(await p.play({ enabled: true, volume: 35 }) === false, 'no WebAudio -> honest false');
  ok(p.isPlaying() === false, 'not playing');
  p.stop(); p.duck(true); p.setVolume(10); // must not throw
  ok(await p.play({ enabled: false, volume: 35 }) === false, 'disabled -> false');

  // Fake WebAudio: verify scheduling, duck, stop without a browser
  const made = { osc: 0, gains: [], oscStops: 0, disconnects: 0 };
  class FakeParam {
    constructor() { this.value = 0; this.ramps = []; }
    setValueAtTime(v) { this.value = v; }
    linearRampToValueAtTime(v) { this.ramps.push(v); this.value = v; }
    cancelScheduledValues() {}
  }
  class FakeCtx {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    createGain() { const g = { gain: new FakeParam(), connect() {}, disconnect() { made.disconnects++; } }; made.gains.push(g); return g; }
    createBiquadFilter() { return { type: '', frequency: new FakeParam(), connect() {} }; }
    createOscillator() {
      made.osc++;
      return { type: '', frequency: new FakeParam(), connect() {},
        disconnect() { made.disconnects++; }, start() {}, stop() { made.oscStops++; } };
    }
    async resume() { this.state = 'running'; }
  }
  const p2 = W.createPlayer({ AudioContext: FakeCtx });
  ok(await p2.play({ enabled: true, volume: 40 }) === true, 'plays with WebAudio');
  ok(p2.isPlaying() === true, 'playing state');
  ok(made.osc === W.schedule().length, 'every composed note scheduled');
  p2.duck(true); p2.duck(false); p2.setVolume(60);
  ok(await p2.play({ enabled: true, volume: 40 }) === true, 're-Rise restarts cleanly');
  const stopsBeforeFade = made.oscStops;
  p2.stop(0.1);
  ok(p2.isPlaying() === false, 'stop fades out');
  ok(p2.isFading() === true, 'fading state during fade');
  p2.stop(0.1); // second stop must not chop the fade
  ok(made.oscStops === stopsBeforeFade, 'second stop does not teardown mid-fade');
  await new Promise(r => setTimeout(r, 400));
  ok(p2.isFading() === false, 'fade completes to teardown');
  ok(made.disconnects >= W.schedule().length * 2, 'oscillators AND gain nodes disconnected');
  p2.setVolume(undefined); p2.setVolume(null); p2.setVolume('junk'); // no-ops, no throw
  n += 3;

  // Pending-resume race: stop() during resume cancels the start
  let releaseResume;
  class SlowCtx extends FakeCtx {
    constructor() { super(); this.state = 'suspended'; }
    resume() { return new Promise(r => { releaseResume = () => { this.state = 'running'; r(); }; }); }
  }
  const p3 = W.createPlayer({ AudioContext: SlowCtx });
  const pending = p3.play({ enabled: true, volume: 40 });
  p3.stop(0.1); // good-night while resuming
  releaseResume();
  ok(await pending === false, 'music does not start after stop during resume');
  ok(p3.isPlaying() === false, 'still silent after cancelled resume');

  // Disabled play cancels a pending start and stops current music
  const p6 = W.createPlayer({ AudioContext: SlowCtx });
  const pending2 = p6.play({ enabled: true, volume: 40 });
  ok(await p6.play({ enabled: false, volume: 40 }) === false, 'disabled play returns false');
  releaseResume();
  ok(await pending2 === false, 'disabled play cancelled the pending start');
  ok(p6.isPlaying() === false, 'silent after disabled cancel');
  ok(W.normalizeWakeMusic({ volume: '' }).volume === 35, 'empty-string volume uses default');

  // Duck held before play: swell ramps to ducked target, refcounted
  const p4 = W.createPlayer({ AudioContext: FakeCtx });
  p4.duck(true); // Jarvis already speaking
  ok(await p4.play({ enabled: true, volume: 100 }) === true, 'plays under speech');
  const master = made.gains[made.gains.length - 1 - W.schedule().length];
  ok(master.gain.value <= 0.5 * W.DUCK_FACTOR + 0.001, 'ramped to ducked gain, not full');
  p4.duck(true); p4.duck(false); // one owner releases, other still holds
  ok(master.gain.value <= 0.5 * W.DUCK_FACTOR + 0.001, 'refcount: still ducked');
  p4.duck(false);
  ok(master.gain.value > 0.4, 'all owners released: music rises');
  p4.stop(0.1);

  // Closed context is recreated, not bricked
  let ctxCount = 0;
  class ClosingCtx extends FakeCtx { constructor() { super(); ctxCount++; if (ctxCount === 1) this.state = 'closed'; } }
  const p5 = W.createPlayer({ AudioContext: ClosingCtx });
  ok(await p5.play({ enabled: true, volume: 40 }) === true, 'closed ctx recreated');
  p5.stop(0.1);
  console.log('wakemusic.test.js: ' + n + ' assertions passed');
})().catch(e => { console.error(e); process.exit(1); });
