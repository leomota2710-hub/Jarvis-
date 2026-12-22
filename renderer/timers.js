// Jarvis on-screen timers (v0.22.0, Leo 2026-12-22: "set up an
// actual timer so once I say set a timer it will appear on my
// screen. It won't be there forever. Just when I say set a
// timer."). Pure state machine — no DOM, no clock of its own:
// every function takes `now` (ms) so tests are deterministic and
// app.js drives it with one 250ms interval only while a timer is
// on screen. Timers live in memory only (honest: quitting Jarvis
// clears them; they are not system alarms).
// Works in renderer (window.JarvisTimers) and Node (tests).
(function (global) {
  'use strict';

  let nextId = 1;

  function createTimer(opts) {
    const o = opts || {};
    const seconds = Math.round(Number(o.seconds));
    if (!Number.isFinite(seconds) || seconds < 5 || seconds > 43200)
      return null;
    const now = Number(o.now) || Date.now();
    return {
      id: nextId++,
      label: String(o.label || '').slice(0, 60),
      totalMs: seconds * 1000,
      endsAt: now + seconds * 1000,
      remainingWhenPausedMs: null,
      state: 'running' // running | paused | done
    };
  }

  function remainingMs(timer, now) {
    if (!timer) return 0;
    if (timer.state === 'paused')
      return Math.max(0, timer.remainingWhenPausedMs || 0);
    if (timer.state === 'done') return 0;
    return Math.max(0, timer.endsAt - (Number(now) || Date.now()));
  }

  // Advance a timer to `now`; returns true exactly once, on the
  // transition into done, so the alarm/announcement fires once.
  function tick(timer, now) {
    if (!timer || timer.state !== 'running') return false;
    if (remainingMs(timer, now) > 0) return false;
    timer.state = 'done';
    return true;
  }

  function pause(timer, now) {
    if (!timer || timer.state !== 'running') return false;
    timer.remainingWhenPausedMs = remainingMs(timer, now);
    timer.state = 'paused';
    return true;
  }

  function resume(timer, now) {
    if (!timer || timer.state !== 'paused') return false;
    timer.endsAt = (Number(now) || Date.now()) +
      Math.max(0, timer.remainingWhenPausedMs || 0);
    timer.remainingWhenPausedMs = null;
    timer.state = 'running';
    return true;
  }

  // 0..1 elapsed fraction for the countdown ring/bar.
  function progress(timer, now) {
    if (!timer || !timer.totalMs) return 1;
    const left = remainingMs(timer, now);
    return Math.min(1, Math.max(0, 1 - left / timer.totalMs));
  }

  // "9:59", "1:04:09" — ceil so 9:59.2 still reads 10:00 at start
  // and 0:01 until the final second actually elapses.
  function formatClock(ms) {
    const totalSec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const h = Math.floor(totalSec / 3600);
    const min = Math.floor((totalSec % 3600) / 60);
    const sec = totalSec % 60;
    const mm = h ? String(min).padStart(2, '0') : String(min);
    return (h ? h + ':' : '') + mm + ':' + String(sec).padStart(2, '0');
  }

  function doneLine(timer, lang) {
    const pt = lang === 'pt';
    const label = timer && timer.label ? ' — ' + timer.label : '';
    return pt ? 'Timer terminado' + label + ', senhor.'
              : 'Timer done' + label + ', Sir.';
  }

  const api = { createTimer, remainingMs, tick, pause, resume,
    progress, formatClock, doneLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisTimers = api;
})(typeof window !== 'undefined' ? window : globalThis);
