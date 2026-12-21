// Jarvis particle humanoid: an original canvas visualisation (no assets).
// Blue particles coalesce into a head/shoulders/torso silhouette with a
// warm core at the face and golden branching lines at the neck. It reacts
// to the app's existing orb states via setState(), shows a STATUS line and
// a live caption of the last utterance. Performance-safe: capped particle
// count and device-pixel ratio, pauses while the window is hidden, and
// renders a single static frame when the user prefers reduced motion.
// Pure helpers are exported for Node tests (same pattern as voice.js).
(function (global) {
  'use strict';

  const STATES = ['idle', 'listening', 'thinking', 'speaking', 'error'];

  // Per-state look/motion. amp = drift amplitude (normalised units),
  // speed = animation tempo, core = face-core glow strength.
  const STATE_PARAMS = {
    idle:      { main: '#38bdf8', bright: '#bae6fd', gold: '#d9a441', core: '#f59e0b', amp: 0.006, speed: 0.7, corePulse: 0.35, branchAlpha: 0.35 },
    listening: { main: '#22d3ee', bright: '#ecfeff', gold: '#fbbf24', core: '#fb923c', amp: 0.012, speed: 1.6, corePulse: 0.9,  branchAlpha: 0.6 },
    thinking:  { main: '#60a5fa', bright: '#dbeafe', gold: '#f59e0b', core: '#f59e0b', amp: 0.010, speed: 2.2, corePulse: 0.6,  branchAlpha: 0.95 },
    speaking:  { main: '#38bdf8', bright: '#e0f2fe', gold: '#fbbf24', core: '#fb923c', amp: 0.009, speed: 2.6, corePulse: 1.0,  branchAlpha: 0.55 },
    error:     { main: '#f87171', bright: '#fecaca', gold: '#b45309', core: '#ef4444', amp: 0.004, speed: 0.5, corePulse: 0.25, branchAlpha: 0.2 }
  };

  // The app calls setOrb('idle', 'Error — check Settings') and similar, so
  // an error-flavoured label wins over a plain idle state.
  function normalizeState(state, label) {
    const s = String(state || '').toLowerCase();
    if (STATES.includes(s) && s !== 'idle') return s;
    if (/error|blocked|unavailable|failed/i.test(String(label || ''))) return 'error';
    return 'idle';
  }

  function statusText(state, label) {
    const s = normalizeState(state, label);
    return 'STATUS: ' + s.toUpperCase();
  }

  // One caption line: collapse whitespace, cap length with an ellipsis.
  function truncateCaption(text, max) {
    const limit = Math.max(10, max || 140);
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    return clean.length > limit ? clean.slice(0, limit - 1).trimEnd() + '…' : clean;
  }

  function formatCaption(role, text, max) {
    const clean = truncateCaption(text, max);
    if (!clean) return '';
    return (role === 'user' ? 'Leo: ' : 'Jarvis: ') + clean;
  }

  // Deterministic RNG so the silhouette is stable between launches/tests.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Silhouette in normalised space: x in [-1, 1], y in [-1, 1] (down is +).
  const HEAD = { x: 0, y: -0.52, rx: 0.27, ry: 0.35 };
  const TORSO = [
    [-0.16, -0.20], [-0.72, -0.02], [-0.88, 0.24], [-0.66, 0.96],
    [0.66, 0.96], [0.88, 0.24], [0.72, -0.02], [0.16, -0.20], [0, -0.10]
  ];

  function pointInPolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function pointInSilhouette(x, y) {
    const dx = (x - HEAD.x) / HEAD.rx;
    const dy = (y - HEAD.y) / HEAD.ry;
    return dx * dx + dy * dy <= 1 || pointInPolygon(x, y, TORSO);
  }

  function sampleOutline(rand) {
    if (rand() < 0.42) { // head outline
      const a = rand() * Math.PI * 2;
      return [HEAD.x + Math.cos(a) * HEAD.rx, HEAD.y + Math.sin(a) * HEAD.ry];
    }
    // torso outline: pick a segment, then a point along it
    const i = Math.floor(rand() * TORSO.length);
    const [x1, y1] = TORSO[i];
    const [x2, y2] = TORSO[(i + 1) % TORSO.length];
    const t = rand();
    return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
  }

  function makeParticles(count, seed) {
    const n = Math.max(1, Math.min(2000, Math.floor(count) || 850));
    const rand = mulberry32(seed || 20261221);
    const particles = [];
    let guard = 0;
    while (particles.length < n && guard++ < n * 60) {
      let x, y, outline = false;
      if (rand() < 0.55) {
        [x, y] = sampleOutline(rand);
        outline = true;
        x += (rand() - 0.5) * 0.02;
        y += (rand() - 0.5) * 0.02;
      } else {
        x = rand() * 1.9 - 0.95;
        y = rand() * 1.95 - 0.95;
        if (!pointInSilhouette(x, y)) continue;
      }
      const nearNeck = Math.abs(x) < 0.38 && y > -0.28 && y < 0.18;
      particles.push({
        x, y, outline,
        phase: rand() * Math.PI * 2,
        size: outline ? 1.1 + rand() * 1.3 : 0.7 + rand() * 1.0,
        gold: nearNeck && rand() < 0.45,
        bright: rand() < 0.12
      });
    }
    return particles;
  }

  // Golden branching lines fanning from the neck (deterministic).
  function makeBranches(seed) {
    const rand = mulberry32(seed || 777);
    const segments = [];
    function grow(x, y, angle, length, depth) {
      if (depth === 0 || length < 0.03) return;
      const nx = x + Math.cos(angle) * length;
      const ny = y + Math.sin(angle) * length;
      segments.push([x, y, nx, ny, depth]);
      const spread = 0.35 + rand() * 0.3;
      grow(nx, ny, angle - spread, length * 0.72, depth - 1);
      grow(nx, ny, angle + spread, length * 0.72, depth - 1);
    }
    grow(0, -0.12, -Math.PI / 2, 0.16, 4);          // up into the head
    grow(0, -0.06, Math.PI * 0.82, 0.20, 4);        // down-left shoulder
    grow(0, -0.06, Math.PI * 0.18, 0.20, 4);        // down-right shoulder
    grow(0, 0.02, Math.PI / 2, 0.18, 4);            // down the torso
    return segments;
  }

  // ---- Canvas renderer (browser/Electron only) ----
  function create(canvas, opts) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const options = opts || {};
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const statusEl = options.statusEl || null;
    const captionEl = options.captionEl || null;
    const reduced = typeof global.matchMedia === 'function' &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const particles = makeParticles(options.count || 850);
    const branches = makeBranches();
    let state = 'idle';
    let raf = 0;
    let start = 0;
    let destroyed = false;

    function resize() {
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      const w = canvas.clientWidth || 340;
      const h = canvas.clientHeight || 380;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    function draw(nowMs) {
      const w = canvas.width;
      const h = canvas.height;
      if (!w || !h) return;
      if (!start) start = nowMs;
      const t = (nowMs - start) / 1000;
      const p = STATE_PARAMS[state];
      // Intro: particles swirl in and coalesce over ~2.4s (skipped if reduced).
      const intro = reduced ? 1 : Math.min(1, t / 2.4);
      const ease = 1 - Math.pow(1 - intro, 3);
      const scale = Math.min(w, h) * 0.46;
      const cx = w / 2;
      const cy = h / 2;
      const breathe = reduced ? 1 : 1 + Math.sin(t * p.speed) * 0.012;

      ctx.clearRect(0, 0, w, h);

      // Faint HUD rings behind the figure.
      ctx.strokeStyle = 'rgba(56,189,248,0.16)';
      ctx.lineWidth = Math.max(1, scale * 0.004);
      for (const r of [1.02, 1.14]) {
        ctx.beginPath();
        ctx.arc(cx, cy, scale * r, t * 0.05 * (r > 1.1 ? -1 : 1),
          t * 0.05 * (r > 1.1 ? -1 : 1) + Math.PI * 1.5);
        ctx.stroke();
      }

      // Golden neck branches.
      ctx.strokeStyle = p.gold;
      ctx.globalAlpha = p.branchAlpha * ease;
      for (const [x1, y1, x2, y2, depth] of branches) {
        ctx.lineWidth = Math.max(0.6, depth * scale * 0.0022);
        ctx.beginPath();
        ctx.moveTo(cx + x1 * scale, cy + y1 * scale);
        ctx.lineTo(cx + x2 * scale, cy + y2 * scale);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Warm core at the face.
      const corePulse = reduced ? 0.6 :
        0.6 + 0.4 * Math.sin(t * (1.5 + p.speed * 2)) * p.corePulse;
      const coreR = scale * 0.16 * (0.8 + 0.35 * corePulse) * ease;
      if (coreR > 1) {
        const grad = ctx.createRadialGradient(
          cx + HEAD.x * scale, cy + HEAD.y * scale, 0,
          cx + HEAD.x * scale, cy + HEAD.y * scale, coreR);
        grad.addColorStop(0, 'rgba(255,237,213,0.95)');
        grad.addColorStop(0.35, p.core);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx + HEAD.x * scale, cy + HEAD.y * scale, coreR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Particles.
      for (const pt of particles) {
        let x = pt.x * breathe;
        let y = pt.y * breathe;
        if (!reduced) {
          const drift = p.amp;
          x += Math.sin(t * p.speed + pt.phase) * drift;
          y += Math.cos(t * p.speed * 0.9 + pt.phase) * drift;
          if (state === 'listening') { // ripple travelling inward
            const d = Math.hypot(pt.x, pt.y + 0.2) || 0.001;
            const ripple = Math.sin(d * 9 - t * 7) * 0.008;
            x += (pt.x / d) * ripple;
            y += ((pt.y + 0.2) / d) * ripple;
          } else if (state === 'thinking') { // slow swirl around the core
            const swirl = Math.sin(t * 1.8 + pt.phase) * 0.012;
            x += -pt.y * swirl;
            y += pt.x * swirl;
          } else if (state === 'speaking') { // voice wave through the figure
            y += Math.sin(pt.x * 7 - t * 11 + pt.phase * 0.3) * 0.008;
          } else if (state === 'error') {
            x += Math.sin(t * 28 + pt.phase * 7) * 0.0035;
          }
          if (ease < 1) { // scattered spiral -> silhouette
            const scatter = (1 - ease) * 0.85;
            const angle = (1 - ease) * 2.4 + pt.phase;
            x += Math.cos(angle) * scatter;
            y += Math.sin(angle) * scatter * 0.7;
          }
        }
        const twinkle = reduced ? 0.85 : 0.65 + 0.35 * Math.sin(t * 2 + pt.phase * 3);
        ctx.globalAlpha = Math.max(0.12, twinkle) * (pt.outline ? 1 : 0.72);
        ctx.fillStyle = pt.gold ? p.gold : (pt.bright ? p.bright : p.main);
        const r = pt.size * (scale / 170) * (pt.outline ? 1.15 : 1);
        ctx.beginPath();
        ctx.arc(cx + x * scale, cy + y * scale, Math.max(0.5, r), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function frame(nowMs) {
      if (destroyed) return;
      draw(nowMs);
      if (!reduced && !(typeof document !== 'undefined' && document.hidden))
        raf = global.requestAnimationFrame(frame);
      else raf = 0;
    }
    function kick() {
      if (!raf && !destroyed) raf = global.requestAnimationFrame(frame);
    }
    function onVisibility() {
      if (typeof document !== 'undefined' && document.hidden) {
        if (raf) global.cancelAnimationFrame(raf);
        raf = 0;
      } else kick();
    }
    function onResize() { resize(); if (reduced) kick(); }

    resize();
    if (typeof document !== 'undefined')
      document.addEventListener('visibilitychange', onVisibility);
    if (typeof global.addEventListener === 'function')
      global.addEventListener('resize', onResize);
    kick();

    return {
      setState(next, label) {
        state = normalizeState(next, label);
        if (statusEl) statusEl.textContent = statusText(state);
        if (reduced) kick(); // one static frame in the new colours
        return state;
      },
      setCaption(role, text) {
        if (captionEl) captionEl.textContent = formatCaption(role, text);
      },
      getState() { return state; },
      destroy() {
        destroyed = true;
        if (raf) global.cancelAnimationFrame(raf);
        if (typeof document !== 'undefined')
          document.removeEventListener('visibilitychange', onVisibility);
        if (typeof global.removeEventListener === 'function')
          global.removeEventListener('resize', onResize);
      }
    };
  }

  const api = {
    STATES, STATE_PARAMS, normalizeState, statusText,
    truncateCaption, formatCaption, pointInSilhouette,
    makeParticles, makeBranches, create
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisParticles = api;
})(typeof window !== 'undefined' ? window : globalThis);
