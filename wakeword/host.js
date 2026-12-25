'use strict';
// Owns the listening process. fork() and tell() come from main.js, so this file
// needs neither Electron nor a microphone to be tested.
// The sound is only passed on in memory: nothing here writes or sends it.
const SENSITIVITIES = ['low', 'normal', 'high'], MAX_SAMPLES = 16000 * 2;
function createWakeHost({ fork, tell, waitMs = 8000 }) {
  let child = null, starting = null;
  function drop(c) { if (child === c) { child = null; starting = null; } }
  function start(options) {
    const sensitivity = SENSITIVITIES.includes(options?.sensitivity) ? options.sensitivity : 'normal';
    if (!child) {
      const c = child = fork();
      c.on('exit', () => { const was = child === c; drop(c); if (was) tell({ type: 'stopped' }); });
    }
    const c = child;
    starting = new Promise(done => {
      const timer = setTimeout(() => finish(false), waitMs), finish = ok => { clearTimeout(timer); c.off('message', on); c.off('exit', gone); done({ ok }); };
      const on = m => { if (m?.type === 'ready') { c.off('message', forward); c.on('message', forward); finish(true); } }, gone = () => finish(false);
      c.on('message', on); c.on('exit', gone);
    });
    c.postMessage({ type: 'start', sensitivity });
    return starting;
  }
  function forward(m) { if (m?.type === 'heard') tell({ type: 'heard', score: Number(m.score) || 0 }); }
  return {
    start,
    sound(samples) {
      if (child && samples instanceof Float32Array && samples.length && samples.length <= MAX_SAMPLES) child.postMessage({ type: 'sound', samples });
    },
    stop() { const c = child; drop(c); c?.kill(); return { ok: true }; }
  };
}
module.exports = { createWakeHost };
