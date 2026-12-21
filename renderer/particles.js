// Jarvis humanoid interface: original canvas art, no assets.
// Reference-reel scene (Leo, 2026-12-21): a glowing
// particle head-and-torso rising over a dark-green mountain valley,
// a classical temple on the ridge, mist bands and a low moon.
// States via setState(), captions via setCaption(), head turns via
// turnHead(-1|0|1). Reduced-motion and hidden-window safe.
(function (global) {
  'use strict';
  const STATES = ['idle', 'listening', 'thinking', 'speaking', 'error'];
  const STATE_PARAMS = {
    idle:      { main: '#38bdf8', bright: '#e0f2fe', violet: '#0369a1', core: '#bae6fd', amp: 0.004, speed: 0.7, glow: 0.8 },
    listening: { main: '#2dd4bf', bright: '#ffffff', violet: '#059669', core: '#ccfbf1', amp: 0.009, speed: 1.6, glow: 1.2 },
    thinking:  { main: '#6ee7b7', bright: '#ecfdf5', violet: '#14b8a6', core: '#d1fae5', amp: 0.008, speed: 2.1, glow: 1.05 },
    speaking:  { main: '#4ade80', bright: '#ffffff', violet: '#0d9488', core: '#f0fdf4', amp: 0.007, speed: 2.6, glow: 1.3 },
    error:     { main: '#f87171', bright: '#fee2e2', violet: '#fb7185', core: '#fecaca', amp: 0.003, speed: 0.5, glow: 0.6 }
  };
  function normalizeState(state, label) {
    const s = String(state || '').toLowerCase();
    if (STATES.includes(s) && s !== 'idle') return s;
    if (/error|blocked|unavailable|failed/i.test(String(label || ''))) return 'error';
    return 'idle';
  }
  function statusText(state, label) { return 'STATUS: ' + normalizeState(state, label).toUpperCase(); }
  function truncateCaption(text, max) {
    const limit = Math.max(10, max || 140);
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    return clean.length > limit ? clean.slice(0, limit - 1).trimEnd() + '…' : clean;
  }
  function formatCaption(role, text, max) {
    const clean = truncateCaption(text, max);
    return clean ? (role === 'user' ? 'Leo: ' : 'Jarvis: ') + clean : '';
  }
  // "turn your head to the right/left", PT: "vira a cabeça para a direita/esquerda"
  function headTurnDirection(text) {
    const s = String(text || '').toLowerCase().trim();
    if (!/^(please )?(turn|vira|look|olha|move|mexe)\b/.test(s)) return null;
    if (!/\b(head|cabe[çc]a)\b/.test(s)) return null;
    if (/\b(right|direita)\b/.test(s)) return 1;
    if (/\b(left|esquerda)\b/.test(s)) return -1;
    if (/\b(centre|center|centro|frente)\b/.test(s)) return 0;
    return null;
  }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Silhouette, normalised: x [-1,1], y [-1,1] down. Head, mantle, torso.
  const HEAD = { x: 0, y: -0.62, rx: 0.20, ry: 0.27 };
  // Cloak/aura behind the shoulders (not long hair): narrow at the
  // neck, falling wide behind the torso like a god's mantle.
  const HAIR = [[-0.16,-0.34],[0.16,-0.34],[0.52,-0.10],[0.78,0.34],[0.84,1.02],[-0.84,1.02],[-0.78,0.34],[-0.52,-0.10]];
  const TORSO = [[-0.13,-0.28],[-0.55,-0.08],[-0.72,0.18],[-0.62,1.0],[0.62,1.0],[0.72,0.18],[0.55,-0.08],[0.13,-0.28],[0,-0.16]];
  function pointInPolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function pointInSilhouette(x, y) {
    const dx = (x - HEAD.x) / HEAD.rx, dy = (y - HEAD.y) / HEAD.ry;
    return dx * dx + dy * dy <= 1 || pointInPolygon(x, y, HAIR) || pointInPolygon(x, y, TORSO);
  }
  function makeParticles(count, seed) {
    const n = Math.max(1, Math.min(2000, Math.floor(count) || 650));
    const rand = mulberry32(seed || 20261221); const out = []; let guard = 0;
    while (out.length < n && guard++ < n * 80) {
      const x = rand() * 1.7 - 0.85, y = rand() * 2 - 1;
      if (!pointInSilhouette(x, y)) continue;
      out.push({ x, y, phase: rand() * Math.PI * 2, size: 0.6 + rand() * 1.5,
        bright: rand() < 0.25, outline: false, gold: false });
    }
    return out;
  }
  // Hair strands as segments (kept for API compatibility).
  function makeBranches(seed) {
    const rand = mulberry32(seed || 777); const segs = [];
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1, x = side * (0.16 + rand() * 0.16);
      segs.push([x, -0.85 + rand() * 0.2, x + side * 0.05, 0.35 + rand() * 0.25, 1]);
    }
    return segs;
  }
  // Cubic bezier sampler -> polyline points.
  function bez(p0, p1, p2, p3, n) {
    const pts = [];
    for (let i = 0; i <= (n || 36); i++) {
      const t = i / (n || 36), u = 1 - t;
      pts.push([u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0],
                u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1]]);
    }
    return pts;
  }
  function mirror(pts) { return pts.map(([x, y]) => [-x, y]).reverse(); }
  function contourPaths() {
    const paths = [];
    const add = (pts, w, a) => { paths.push({ pts, w: w || 1, a: a == null ? 1 : a }); };
    const addPair = (pts, w, a) => { add(pts, w, a); add(mirror(pts), w, a); };
    // Laurel wreath arcs + mantle edges falling behind the shoulders
    addPair(bez([0,-0.98],[0.24,-0.96],[0.34,-0.78],[0.32,-0.52]), 1.4, 0.95);
    addPair(bez([0.06,-0.94],[0.22,-0.88],[0.28,-0.72],[0.26,-0.50]), 0.8, 0.6);
    addPair(bez([0.16,-0.34],[0.50,-0.12],[0.76,0.30],[0.84,1.02]), 1.5, 0.9);
    addPair(bez([0.30,-0.22],[0.58,0.06],[0.70,0.48],[0.72,1.02]), 0.8, 0.55);
    // Faceless head oval + jaw/neck
    const head = [];
    for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2;
      head.push([Math.cos(a) * HEAD.rx, HEAD.y + Math.sin(a) * HEAD.ry]); }
    add(head, 1.5);
    addPair(bez([0.10,-0.42],[0.09,-0.30],[0.08,-0.24],[0.13,-0.16]), 1.0, 0.9);
    add(bez([-0.13,-0.16],[-0.05,-0.08],[0.05,-0.08],[0.13,-0.16]), 0.9, 0.8);
    // Shoulders, arms, torso sides
    addPair(bez([0.13,-0.16],[0.38,-0.10],[0.58,0.02],[0.68,0.22]), 1.6);
    addPair(bez([0.68,0.22],[0.72,0.55],[0.64,0.85],[0.60,1.02]), 1.3, 0.9);
    addPair(bez([0.52,0.10],[0.58,0.45],[0.52,0.80],[0.48,1.02]), 0.8, 0.6);
    // Chest / armour seams
    addPair(bez([0,-0.06],[0.20,0.02],[0.36,0.14],[0.44,0.34]), 0.9, 0.75);
    addPair(bez([0,0.38],[0.14,0.20],[0.32,0.18],[0.46,0.36]), 1.2, 0.95);
    addPair(bez([0,0.34],[0.10,0.55],[0.12,0.80],[0.10,1.02]), 0.9, 0.8);
    addPair(bez([0.46,0.32],[0.40,0.58],[0.34,0.82],[0.32,1.02]), 0.8, 0.65);
    add(bez([-0.44,0.30],[-0.20,0.48],[0.20,0.48],[0.44,0.30]), 0.7, 0.55);
    add(bez([0,-0.10],[0.02,0.12],[-0.02,0.22],[0,0.34]), 1.0, 0.9);
    return paths;
  }

  // Deterministic landscape geometry (normalised), exported for tests.
  const SCENE = {
    ridgeFar: [[0,0.62],[0.10,0.44],[0.20,0.58],[0.32,0.38],[0.44,0.56],[0.56,0.42],[0.68,0.58],[0.80,0.40],[0.90,0.54],[1,0.46]],
    ridgeMid: [[0,0.74],[0.12,0.56],[0.24,0.70],[0.38,0.50],[0.52,0.68],[0.66,0.54],[0.78,0.60],[0.90,0.52],[1,0.64]],
    ridgeNear: [[0,0.88],[0.16,0.72],[0.30,0.84],[0.46,0.68],[0.62,0.82],[0.78,0.70],[1,0.84]],
    temple: { x: 0.42, y: 0.62 }
  };
  Object.values(SCENE).forEach(v => { if (Array.isArray(v)) v.forEach(p => Object.freeze(p)); Object.freeze(v); });
  Object.freeze(SCENE);
  function create(canvas, opts) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const options = opts || {}; const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const statusEl = options.statusEl || null, captionEl = options.captionEl || null;
    const reduced = typeof global.matchMedia === 'function' &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const particles = makeParticles(Math.min(options.count || 220, 260));
    const paths = contourPaths();
    const rand = mulberry32(4242);
    const stars = Array.from({ length: 48 }, () => ({ x: rand(), y: rand(), s: rand() * 1.6 + 0.4, p: rand() * 6.28 }));
    let state = 'idle', raf = 0, start = 0, destroyed = false, lastFrame = 0;
    const FRAME_MS = 1000 / 24; // Intel-Mac cap: static backdrop carries the scene
    // Avatar colour customisation (floating.js): validated hex only,
    // overrides the particle/contour accent; error state stays red.
    let accent = '', accent2 = '';
    let turn = 0, turnTarget = 0, turnUntil = 0;
    function resize() {
      const dpr = Math.min(1, global.devicePixelRatio || 1);
      canvas.width = Math.round((canvas.clientWidth || 900) * dpr);
      canvas.height = Math.round((canvas.clientHeight || 700) * dpr);
    }
    function draw(nowMs) {
      const w = canvas.width, h = canvas.height; if (!w || !h) return;
      if (!start) start = nowMs;
      const t = (nowMs - start) / 1000, p = STATE_PARAMS[state];
      const intro = reduced ? 1 : Math.min(1, t / 2.2);
      const ease = 1 - Math.pow(1 - intro, 3);
      if (!reduced && turnUntil && nowMs > turnUntil) turnTarget = 0;
      turn += (turnTarget - turn) * 0.045;
      const sway = reduced ? 0 : Math.sin(t * 0.45) * 0.12;
      const headTurn = turn + sway * 0.35;
      // v0.12: static WebP backdrop carries the mountain-god scene;
      // canvas is a transparent sparkle overlay only (light, Intel Mac).
      ctx.clearRect(0, 0, w, h);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const pt of particles) {
        const px = (0.5 + pt.x * 0.42) * w + (reduced ? 0 : Math.sin(t * p.speed + pt.phase) * 3);
        const py = (0.5 + pt.y * 0.42) * h + (reduced ? 0 : Math.cos(t * p.speed + pt.phase) * 3);
        ctx.globalAlpha = (pt.bright ? 0.8 : 0.35) * ease;
        ctx.fillStyle = pt.bright ? p.bright : (accent && state !== 'error' ? accent : p.main);
        ctx.beginPath(); ctx.arc(px, py, Math.max(0.6, pt.size), 0, 6.283); ctx.fill();
      }
      for (const st of stars) {
        ctx.globalAlpha = reduced ? 0.4 : 0.2 + 0.3 * Math.abs(Math.sin(t + st.p));
        ctx.fillStyle = '#fde68a'; ctx.beginPath();
        ctx.arc(st.x * w, st.y * h * 0.6, st.s, 0, 6.283); ctx.fill();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    function frame(nowMs) {
      if (destroyed) return;
      if (!reduced && lastFrame && nowMs - lastFrame < FRAME_MS) {
        raf = global.requestAnimationFrame(frame); return;
      }
      lastFrame = nowMs; draw(nowMs);
      raf = (!reduced && !(typeof document !== 'undefined' && document.hidden))
        ? global.requestAnimationFrame(frame) : 0;
    }
    function kick() { if (!raf && !destroyed) raf = global.requestAnimationFrame(frame); }
    function onVisibility() {
      if (typeof document !== 'undefined' && document.hidden) {
        if (raf) global.cancelAnimationFrame(raf); raf = 0;
      } else kick();
    }
    function onResize() { resize(); if (reduced) kick(); }
    resize();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(onResize); ro.observe(canvas); }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
    if (typeof global.addEventListener === 'function') global.addEventListener('resize', onResize);
    kick();
    return {
      setState(next, label) { state = normalizeState(next, label);
        if (statusEl) statusEl.textContent = statusText(state);
        if (reduced) kick(); return state; },
      setCaption(role, text) { if (captionEl) captionEl.textContent = formatCaption(role, text); },
      turnHead(dir) { turnTarget = Math.max(-1, Math.min(1, Number(dir) || 0));
        turnUntil = turnTarget ? performance.now() + 2600 : 0; if (reduced) { turn = turnTarget; kick(); if (turnTarget) setTimeout(() => { turnTarget = 0; turn = 0; kick(); }, 2600); }
        return turnTarget; },
      setAccent(nextAccent, nextAccent2) {
        const hex = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) ? v : '';
        accent = hex(nextAccent); accent2 = hex(nextAccent2);
        if (reduced) kick();
        return { accent, accent2 };
      },
      getState() { return state; },
      destroy() { destroyed = true; if (raf) global.cancelAnimationFrame(raf); if (ro) ro.disconnect();
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
        if (typeof global.removeEventListener === 'function') global.removeEventListener('resize', onResize); }
    };
  }
  const PERF = Object.freeze({ maxParticles: 260, defaultParticles: 220, fps: 24, maxDpr: 1, stars: 48 });
  const api = { STATES, STATE_PARAMS, SCENE, PERF, normalizeState, statusText, truncateCaption,
    formatCaption, headTurnDirection, pointInSilhouette, makeParticles, makeBranches, contourPaths, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisParticles = api;
})(typeof window !== 'undefined' ? window : globalThis);
