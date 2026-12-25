'use strict';
// Runs in a process of its own, so listening never slows the window down.
// Sound comes in from host.js and only a yes with its score goes out.
const { Detector } = require('./net');
let detector = null;
process.parentPort.on('message', ({ data }) => {
  if (data.type === 'start') {
    if (!detector) detector = new Detector(data.sensitivity); else { detector.setSensitivity(data.sensitivity); detector.reset(); }
    process.parentPort.postMessage({ type: 'ready' });
  } else if (data.type === 'sound' && detector) {
    const r = detector.push(data.samples);
    if (r.heard) process.parentPort.postMessage({ type: 'heard', score: r.score });
  }
});
