// Jarvis black hole (v0.20.0, Leo reference image 2026-12-22
// 00:44): Gargantua-style hero as in his reference UI — huge
// dark core, wide tilted blue-white accretion disc with warm
// inner highlights, gravitational lensing arcs bent over and
// under the core, starfield, information particles in the disc.
// Default theme 'gargantua'. EHT amber ring (v0.19) selectable.
// Jarvis black hole (v0.19.0, Leo 2026-12-22 00:39: "Just make
// it look like an actual black hole... that famous picture...
// But with the information... Just give me your best idea"):
// ONE hero design, default — the Event Horizon Telescope look:
// dark central shadow, bright asymmetric amber-orange plasma
// ring (brighter crescent low), soft fuzzy glow layers, with
// information particles orbiting and infalling through the ring.
// Always moving slowly; thinking = faster, brighter, infall
// surge. Clean shot, dark background, same perf caps. Earlier
// A/B/C variant themes remain selectable, not default.
// Jarvis ancient black hole (v0.18.0, Leo 2026-12-22: "make it
// more ancient"): eclipse core inside a slow bronze astrolabe
// ring with runic tick marks, sparse aged-bronze embers in a
// blue-white disc — mythic, not golden-Olympus. v0.17 base:
// horizon with a clean edge, a tilted blue-white accretion disc
// of fine points swirling slowly at rest (light on RAM/CPU), a
// photon-ring glow and a gravitational-lensing arc bent over the
// core. Typing/talking/thinking/speaking speeds and brightens
// the disc with a slight flare — energy lerps smoothly, particle
// arrays are reused, nothing is allocated in the frame loop.
// Original canvas art, no assets.
// Reference-reel scene (Leo, 2026-12-21): a glowing
// particle head-and-torso rising over a dark-green mountain valley,
// a classical temple on the ridge, mist bands and a low moon.
// States via setState(), captions via setCaption(), head turns via
// turnHead(-1|0|1). Reduced-motion and hidden-window safe.
(function (global) {
  'use strict';
  const STATES = ['idle', 'typing', 'listening', 'thinking', 'speaking', 'error'];
  // energy 0..1 drives swirl speed, radial pulse, jitter, glow and
  // frame rate. One clean futuristic blue family in every live
  // state (Leo: elegant, not colourful chaos); error alone is red.
  const STATE_PARAMS = {
    idle:      { main: '#38bdf8', bright: '#e0f2fe', violet: '#0369a1', core: '#bae6fd', amp: 0.004, speed: 0.7, glow: 0.8,  energy: 0.16, fps: 20 },
    typing:    { main: '#38bdf8', bright: '#f0f9ff', violet: '#0284c7', core: '#bae6fd', amp: 0.006, speed: 1.3, glow: 1.0,  energy: 0.52, fps: 30 },
    listening: { main: '#2dd4bf', bright: '#ffffff', violet: '#0ea5e9', core: '#ccfbf1', amp: 0.009, speed: 1.7, glow: 1.2,  energy: 0.72, fps: 30 },
    thinking:  { main: '#38bdf8', bright: '#ffffff', violet: '#6366f1', core: '#e0f2fe', amp: 0.008, speed: 2.2, glow: 1.15, energy: 0.92, fps: 30 },
    speaking:  { main: '#22d3ee', bright: '#ffffff', violet: '#0284c7', core: '#ecfeff', amp: 0.007, speed: 2.6, glow: 1.3,  energy: 1.0,  fps: 30 },
    error:     { main: '#f87171', bright: '#fee2e2', violet: '#fb7185', core: '#fecaca', amp: 0.003, speed: 0.5, glow: 0.6,  energy: 0.22, fps: 20 }
  };
  // Pure helpers (tested): target energy/fps per state, and the
  // frame-rate-independent lerp that smooths state transitions.
  function energyFor(state) { return STATE_PARAMS[normalizeState(state)].energy; }
  function fpsFor(state) { return STATE_PARAMS[normalizeState(state)].fps; }
  function lerpEnergy(current, target, dtSeconds) {
    const k = 1 - Math.exp(-3.2 * Math.max(0, Math.min(0.25, dtSeconds || 0)));
    return current + (target - current) * k;
  }
  function normalizeState(state, label) {
    const s = String(state || '').toLowerCase();
    if (STATES.includes(s) && s !== 'idle') return s;
    if (/error|blocked|unavailable|failed/i.test(String(label || ''))) return 'error';
    return 'idle';
  }
  function statusText(state, label) { return 'STATUS: ' + normalizeState(state, label).toUpperCase(); }
  function truncateCaption(text, max) {
    const limit = Math.max(10, max || 140);
    const clean = String(text || '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\*\*|__|~~|`/g, '').replace(/^#{1,4}\s+/gm, '')
      .replace(/\s+/g, ' ').trim();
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

  // ---- v0.17 black hole (original geometry, Leo direction) ----
  // Clean and sparse by design: ~340 fine points, most in a
  // tilted accretion disc (inner orbits faster, Kepler-style),
  // a few sparse infalling points, six flare highlights. The
  // core, photon ring and lensing arc are drawn as clean shapes
  // in draw(). No copied artwork/assets/text; blue-white only.
  const BLACKHOLE = Object.freeze({ highlights: 6, tilt: 0.34,
    coreR: 0.24, innerR: 0.31, maxPoints: 420, defaultPoints: 340,
    // Ancient layer (v0.18): bronze astrolabe ring + tick marks.
    bronze: '#b08d57', bronzeBright: '#d9b380', ticks: 48,
    ringR: 1.0, bronzeShare: 0.12 });
  // Selectable ancient variants (v0.19). Pure data, tested:
  // coreScale multiplies coreR, tilt flattens the disc,
  // discShare = fraction of points drawn, discAlpha scales disc
  // brightness, spin scales rotation, lens scales lensing arcs,
  // ring = astrolabe tick ring strength, shards = orbiting
  // oracle shards (0 = none), main/bright override disc colours
  // (null = state colours). Error state always wins red.
  const THEMES = Object.freeze({
    eht: Object.freeze({ label: 'Event Horizon', coreScale: 1.35, tilt: 0.9,
      discShare: 1, discAlpha: 1, spin: 1, lens: 0, ring: 0, shards: 0,
      main: '#f59e0b', bright: '#fff7e0', ringCol: null }),
    current: Object.freeze({ label: 'Current (v0.18)', coreScale: 1, tilt: 0.34,
      discShare: 1, discAlpha: 1, spin: 1, lens: 1, ring: 1, shards: 0,
      main: null, bright: null, ringCol: null }),
    eclipse: Object.freeze({ label: 'A · Eclipse Temple', coreScale: 1.6, tilt: 0.16,
      discShare: 0.42, discAlpha: 0.5, spin: 0.42, lens: 0.35, ring: 2.4, shards: 0,
      main: '#a98a5b', bright: '#e8cf9f', ringCol: '#c9a86a' }),
    gargantua: Object.freeze({ label: 'Gargantua (reference)', coreScale: 1.35, tilt: 0.26,
      discShare: 1, discAlpha: 1.2, spin: 0.85, lens: 2.4, ring: 0, shards: 0,
      main: '#93c5fd', bright: '#ffffff', ringCol: null }),
    oracle: Object.freeze({ label: 'C · Obsidian Oracle', coreScale: 1.42, tilt: 0.22,
      discShare: 0.22, discAlpha: 0.4, spin: 0.35, lens: 0.5, ring: 0.5, shards: 9,
      main: '#7dd3fc', bright: '#f0f9ff', ringCol: '#475569' })
  });
  function normalizeTheme(name) {
    const t = String(name || '').toLowerCase().trim();
    return Object.prototype.hasOwnProperty.call(THEMES, t) ? t : 'gargantua';
  }
  function themeFor(name) { return THEMES[normalizeTheme(name)]; }
  // Move-and-pause breathing (Leo 2026-12-22 00:44: "it should
  // move. And pause."): speed envelope 0.06..1 — ease in, move,
  // ease out, near-still hold, resume. Idle cycle ~6.5s with a
  // long pause; thinking cycle ~3.5s with a shorter pause.
  function breathEnvelope(tSeconds, energy) {
    const e = Math.max(0, Math.min(1, energy || 0));
    const period = 6.5 - e * 3;
    const phase = ((tSeconds || 0) % period) / period;
    const moveEnd = 0.58 + e * 0.14; // thinking: less pause share
    const min = 0.06;
    if (phase >= moveEnd) return min;
    const x = phase / moveEnd;
    const smooth = x < 0.25 ? (x / 0.25) ** 2 * (3 - 2 * (x / 0.25))
      : x > 0.75 ? 1 - ((x - 0.75) / 0.25) ** 2 * (3 - 2 * ((x - 0.75) / 0.25))
      : 1;
    return min + (1 - min) * smooth;
  }
  // Tick geometry (pure, tested): major ticks every 6th, like an
  // ancient calendar ring; lengths normalised to disc radius.
  function ancientTicks() {
    const out = [];
    for (let i = 0; i < BLACKHOLE.ticks; i++) {
      const major = i % 6 === 0;
      out.push({ angle: i / BLACKHOLE.ticks * Math.PI * 2, major,
        len: major ? 0.04 : 0.02 });
    }
    return out;
  }
  function makeBlackHole(count, seed) {
    const n = Math.max(24, Math.min(BLACKHOLE.maxPoints,
      Math.floor(count) || BLACKHOLE.defaultPoints));
    const rand = mulberry32(seed || 20261221);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const infall = i % 12 === 11; // sparse: ~8% drifting in
      // Disc radius: denser/brighter toward the inner edge.
      const r = infall ? 0.5 + rand() * 0.58
        : BLACKHOLE.innerR + Math.pow(rand(), 1.35) * (1 - BLACKHOLE.innerR);
      const theta0 = rand() * Math.PI * 2;
      pts.push({ theta: theta0, ang: theta0, r, infall,
        yOff: (rand() - 0.5) * 0.035 * r, // thin disc, slight thickness
        phase: rand() * Math.PI * 2, size: 0.6 + rand() * 1.1,
        bright: rand() < 0.18, highlight: false, bronze: rand() < BLACKHOLE.bronzeShare,
        sx: 0, sy: 0, sz: 0, th: 0, px: 0, py: 0 });
    }
    // Flare highlights spread around the disc, inner-biased.
    let placed = 0;
    for (let k = 0; placed < BLACKHOLE.highlights && k < n * 2; k++) {
      const idx = (k * 53 + 17) % n;
      if (!pts[idx].infall && !pts[idx].highlight) {
        pts[idx].highlight = true; pts[idx].bright = true; placed++;
      }
    }
    return pts;
  }
  // Project one disc point. rotation accumulates in draw();
  // inner points orbit faster. energy 0..1: disc contracts a
  // touch, highlights flare slightly outward. Writes pt.sx/sy/sz
  // (normalised to disc radius, y down, sz>0 = front) — no alloc.
  function projectBlackHole(pt, rotation, energy, tilt) {
    const e = Math.max(0, Math.min(1, energy || 0));
    const omega = Math.min(2.6, Math.pow(BLACKHOLE.innerR / pt.r, 1.5));
    const th = pt.ang != null ? pt.ang : pt.theta + rotation * omega;
    const rr = pt.r * (1 - e * 0.018) *
      (pt.highlight ? 1 + e * e * 0.07 : 1);
    pt.th = th;
    pt.sx = Math.cos(th) * rr;
    pt.sy = Math.sin(th) * rr * (tilt || BLACKHOLE.tilt) + pt.yOff;
    pt.sz = Math.sin(th);
    return pt;
  }
  // Disc radius for a canvas size (pure, tested): shrinking
  // the canvas as chat grows must shrink the black hole too.
  function discRadius(w, h) { return Math.min(w * 0.46, h * 1.45); }
  // Back-compat aliases (v0.17 sculpture names, same release).
  const SCULPTURE = BLACKHOLE;
  const makeSculpture = makeBlackHole;
  const projectSculpture = projectBlackHole;
  const QUALITY = Object.freeze({
    eco: Object.freeze({ count: 100, idle: 5, active: 12, scale: 0.65 }),
    balanced: Object.freeze({ count: 200, idle: 12, active: 20, scale: 0.85 }),
    cinematic: Object.freeze({ count: 340, idle: 20, active: 30, scale: 1 })
  });
  function normalizePerformance(mode) {
    return ['auto', 'eco', 'balanced', 'cinematic'].includes(mode) ? mode : 'auto';
  }
  function performanceProfile(mode, active, autoTier) {
    const name = normalizePerformance(mode);
    const tier = name === 'auto' ? (autoTier === 'eco' ? 'eco' : 'balanced') : name;
    const q = QUALITY[tier];
    return { mode: tier, count: q.count, fps: active ? q.active : q.idle, scale: q.scale };
  }
  function create(canvas, opts) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const options = opts || {}; const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const statusEl = options.statusEl || null, captionEl = options.captionEl || null;
    const reduced = typeof global.matchMedia === 'function' &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let mode = normalizePerformance(options.performanceMode), autoTier = 'balanced';
    let profile = performanceProfile(mode, false, autoTier);
    let particles = makeBlackHole(options.count || profile.count);
    let slowFrames = 0, healthyFrames = 0;
    function reportPerformance() {
      if (typeof options.onPerformance === 'function')
        options.onPerformance({ ...profile, requestedMode: mode });
    }
    function refreshPerformance() {
      const next = performanceProfile(mode, state !== 'idle' && state !== 'error', autoTier);
      const changed = next.mode !== profile.mode;
      profile = next;
      if (changed) { particles = makeBlackHole(options.count || profile.count); cachedHalo = null; resize(); }
      reportPerformance();
    }
    const ticks = ancientTicks(); // hoisted: no per-frame alloc
    const rand = mulberry32(4242);
    const stars = Array.from({ length: 14 }, () => ({ x: rand(), y: rand(), s: rand() * 1.3 + 0.4, p: rand() * 6.28 }));
    let state = 'idle', raf = 0, start = 0, destroyed = false, lastFrame = 0;
    let themeName = normalizeTheme(options.theme);
    let cachedHalo = null;
    let energy = STATE_PARAMS.idle.energy, rotation = 0, lastDraw = 0;
    // Avatar colour customisation (floating.js): validated hex only,
    // overrides the particle/contour accent; error state stays red.
    let accent = '', accent2 = '';
    let turn = 0, turnTarget = 0, turnUntil = 0;
    function resize() {
      // Panel-open display:none's the orb column: clientWidth 0
      // means no layout — keep the old backing store and let
      // frame() skip drawing instead of painting 900x700 unseen.
      if (!canvas.clientWidth || !canvas.clientHeight) return;
      const dpr = Math.min(1, global.devicePixelRatio || 1) * profile.scale;
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
    }
    function draw(nowMs) {
      const w = canvas.width, h = canvas.height; if (!w || !h) return;
      if (!start) start = nowMs;
      const t = (nowMs - start) / 1000, p = STATE_PARAMS[state];
      const th = THEMES[themeName];
      const dt = lastDraw ? Math.min(0.25, (nowMs - lastDraw) / 1000) : 0.016;
      lastDraw = nowMs;
      // Smooth energy: idle swirls slowly, active states surge —
      // never a jump cut. Reduced motion pins a calm static frame.
      energy = reduced ? STATE_PARAMS.idle.energy
        : lerpEnergy(energy, p.energy, dt);
      const e = energy;
      const intro = reduced ? 1 : Math.min(1, t / 2.2);
      const ease = 1 - Math.pow(1 - intro, 3);
      if (!reduced && turnUntil && nowMs > turnUntil) turnTarget = 0;
      turn += (turnTarget - turn) * 0.045;
      // Disc rotation: a slow swirl at rest, visibly faster and
      // brighter while typing/listening/thinking/speaking.
      const breath = reduced ? 0 : breathEnvelope(t, e);
      if (!reduced) rotation += dt * (0.16 + e * e * 1.15) * th.spin * breath; // move, pause, resume
      const cx = w / 2 + turn * w * 0.03, cy = h / 2;
      const discRx = discRadius(w, h);
      const coreR = discRx * BLACKHOLE.coreR * th.coreScale;
      const mainCol = state === 'error' ? p.main
        : (th.main || (accent ? accent : p.main));
      const brightCol = state === 'error' ? p.bright : (th.bright || p.bright);
      ctx.clearRect(0, 0, w, h);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (themeName === 'eht') {
        // --- Event Horizon hero (Leo's famous-picture direction) ---
        const ringR = Math.min(discRx * 0.44, h * 0.30); // height-aware: halo fits canvas
        const shadowR = ringR * 0.72;
        const breathe = reduced ? 1 : 1 + Math.sin(t * 0.5) * 0.008;
        // Soft fuzzy plasma halo: layered radial gradients, no
        // shadowBlur (Intel cost). Warm amber, brighter with energy.
        const err = state === 'error';
        const haloKey = w + 'x' + h + ':' + Math.round(cx) + ':' +
          Math.round(e * 10) + ':' + Math.round(ease * 10) + ':' + err;
        if (!cachedHalo || cachedHalo.key !== haloKey) {
          const g = ctx.createRadialGradient(cx, cy, shadowR * 0.7, cx, cy, ringR * 1.55);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.42, (err ? 'rgba(248,113,113,' : 'rgba(249,115,22,') + (0.20 + e * 0.22) * ease + ')');
          g.addColorStop(0.62, (err ? 'rgba(220,38,38,' : 'rgba(234,88,12,') + (0.10 + e * 0.12) * ease + ')');
          g.addColorStop(1, 'rgba(124,45,18,0)');
          cachedHalo = { key: haloKey, grad: g };
        }
        ctx.globalAlpha = 1; ctx.fillStyle = cachedHalo.grad;
        ctx.beginPath(); ctx.arc(cx, cy, ringR * 1.55 * breathe, 0, 6.283); ctx.fill();
        // Asymmetric glowing ring: 96 arc segments x2 layers, brightness and
        // thickness peak in a crescent low-left (EHT look); the
        // hotspot precesses very slowly so it is always alive.
        const hot = Math.PI * 0.62 + (reduced ? 0 : rotation * 0.05);
        ctx.lineCap = 'round';
        for (let layer = 0; layer < 2; layer++) {
          const rr = ringR * (0.96 + layer * 0.08) * breathe;
          for (let i = 0; i < 96; i++) {
            const a0 = i / 96 * 6.283, a1 = a0 + 6.283 / 96 + 0.02;
            let d = Math.abs(((a0 - hot) % 6.283 + 6.283) % 6.283);
            if (d > Math.PI) d = 6.283 - d;
            const glow = Math.pow(Math.max(0, 1 - d / Math.PI), 2.1);
            const flick = reduced ? 1 : 0.92 + 0.08 * Math.sin(t * 1.7 + i * 1.3);
            ctx.strokeStyle = err ? (glow > 0.42 ? '#fecaca' : '#dc2626')
              : glow > 0.72 ? '#fff3d6' : glow > 0.42 ? '#fbbf24' : '#ea580c';
            ctx.globalAlpha = Math.min(1, (0.10 + glow * 0.85) *
              (layer === 1 ? 1 : 0.45) * (0.8 + e * 0.45) * flick) * ease;
            ctx.lineWidth = ringR * (layer === 1 ? 0.15 : 0.24) * (0.55 + glow * 0.65);
            ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a1); ctx.stroke();
          }
        }
        // Information particles: fine dashes orbiting inside the
        // ring (inner faster), a few blue-white data points, sparse
        // infall spiralling into the shadow. Reused particle array.
        for (const pt of particles) {
          if (pt.infall && !reduced) {
            const cyc = (t * (0.010 + e * 0.045) + pt.phase / 6.283) % 1;
            pt.r = 1.08 - cyc * 0.63;
          }
          const omega = Math.min(2.6, Math.pow(BLACKHOLE.innerR / pt.r, 1.5));
          if (!reduced) pt.ang += dt * (0.16 + e * e * 1.15) * omega * 0.55 * breath;
          const a = reduced ? pt.theta + 0.7 : pt.ang;
          const rad = ringR * (pt.infall ? 0.62 + (pt.r - 0.45) * 0.9
            : 0.80 + (pt.r - BLACKHOLE.innerR) / (1 - BLACKHOLE.innerR) * 0.48);
          pt.px = cx + Math.cos(a) * rad;
          pt.py = cy + Math.sin(a) * rad * 0.96;
          pt.th = a; pt.sz = Math.sin(a);
        }
        const infoPass = (brightOnly, dataOnly) => {
          ctx.strokeStyle = dataOnly ? (accent || '#bae6fd') : brightOnly ? '#fff7e0' : (err ? '#f87171' : '#f59e0b');
          ctx.lineCap = 'round'; ctx.beginPath();
          for (const pt of particles) {
            if (pt.highlight) continue;
            if (dataOnly ? !pt.bronze : (pt.bronze || pt.bright !== brightOnly)) continue;
            const dx = -Math.sin(pt.th), dy = Math.cos(pt.th) * 0.96;
            const len = Math.sqrt(dx * dx + dy * dy) || 1;
            const dash = 3 + pt.size * 4.5;
            ctx.moveTo(pt.px, pt.py);
            ctx.lineTo(pt.px + dx / len * dash, pt.py + dy / len * dash);
          }
          ctx.globalAlpha = Math.min(1, (brightOnly ? 0.8 : 0.55) * (0.75 + e * 0.5)) * ease;
          ctx.lineWidth = brightOnly ? 1.5 : 1.1; ctx.stroke();
        };
        infoPass(false); infoPass(true); infoPass(false, true);
        // Central shadow: truly dark, clean edge, occludes ring centre.
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = ease;
        ctx.fillStyle = '#000000';
        ctx.beginPath(); ctx.arc(cx, cy, shadowR * breathe, 0, 6.283); ctx.fill();
        // Thin bright photon edge where plasma meets shadow.
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = err ? '#fecaca' : (accent || '#ffedd5');
        ctx.globalAlpha = (0.35 + e * 0.4) * ease; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, cy, shadowR * 1.02 * breathe, 0, 6.283); ctx.stroke();
        // Flare highlights ride the ring.
        for (const pt of particles) {
          if (!pt.highlight) continue;
          const tw = reduced ? 0.85 : 0.75 + 0.25 * Math.sin(t * (1.1 + e * 2.4) + pt.phase);
          ctx.globalAlpha = Math.min(1, (0.6 + e * 0.45) * tw) * ease;
          ctx.fillStyle = '#fff7e0';
          ctx.beginPath(); ctx.arc(pt.px, pt.py, 1.6 + e * 1.7, 0, 6.283); ctx.fill();
        }
        for (const st of stars) {
          const sdx = st.x * w - cx, sdy = st.y * h - cy;
          if (sdx * sdx + sdy * sdy < shadowR * shadowR * 1.1) continue;
          ctx.globalAlpha = reduced ? 0.25 : 0.10 + 0.16 * Math.abs(Math.sin(t + st.p));
          ctx.fillStyle = err ? '#fecaca' : '#bae6fd'; ctx.beginPath();
          ctx.arc(st.x * w, st.y * h, st.s, 0, 6.283); ctx.fill();
        }
        ctx.restore(); ctx.globalAlpha = 1;
        return;
      }
      // Faint halo hugging the core only — a wide disc showed a
      // hard clipped edge against the canvas (preview, v0.17).
      ctx.globalAlpha = (0.022 + e * 0.04) * ease;
      ctx.fillStyle = mainCol;
      ctx.beginPath(); ctx.arc(cx, cy, coreR * 1.6, 0, 6.283); ctx.fill();
      // Project every point once (reused fields). Infall points
      // drift slowly inward and recycle via their phase.
      for (const pt of particles) {
        if (!reduced) pt.ang += dt * (0.16 + e * e * 1.15) * th.spin * breath *
          Math.min(2.6, Math.pow(BLACKHOLE.innerR / pt.r, 1.5));
        if (pt.infall && !reduced) {
          const cyc = (t * (0.008 + e * 0.03) + pt.phase / 6.283) % 1;
          pt.r = 1.08 - cyc * 0.63;
        }
        projectBlackHole(pt, rotation, reduced ? 0.16 : e, th.tilt);
        pt.px = cx + pt.sx * discRx;
        pt.py = cy + pt.sy * discRx;
      }
      // One faint outer orbit guide — planetarium, not wire.
      ctx.strokeStyle = mainCol; ctx.lineWidth = 1;
      ctx.globalAlpha = 0.10 * ease;
      ctx.beginPath();
      ctx.ellipse(cx, cy, discRx * 1.02, discRx * 1.02 * th.tilt, 0, 0, 6.283);
      ctx.stroke();
      // Disc points as fine tangent dashes along their orbit,
      // batched: back half first (core will occlude its centre),
      // then front half after the core. Two stroke calls each.
      const dashPass = (front, brightOnly, bronzeOnly) => {
        ctx.strokeStyle = bronzeOnly ? BLACKHOLE.bronze
          : brightOnly ? brightCol : mainCol;
        ctx.lineCap = 'round';
        ctx.beginPath();
        let seen = 0;
        for (const pt of particles) {
          if (pt.highlight) continue;
          if ((seen++ % 100) / 100 >= th.discShare) continue;
          if (bronzeOnly ? !pt.bronze : (pt.bronze || pt.bright !== brightOnly)) continue;
          if ((pt.sz > 0) !== front) continue;
          if (front) { const ddx = pt.px - cx, ddy = pt.py - cy;
            if (ddx * ddx + ddy * ddy < coreR * coreR) continue; }
          // Inner disc burns brighter; outer fades into space.
          const heat = Math.max(0, 1.15 - pt.r);
          const dx = -Math.sin(pt.th), dy = Math.cos(pt.th) * th.tilt;
          const len = Math.sqrt(dx * dx + dy * dy) || 1;
          const dash = (3 + pt.size * 4.2) * (0.55 + heat * 0.8);
          ctx.moveTo(pt.px, pt.py);
          ctx.lineTo(pt.px + dx / len * dash, pt.py + dy / len * dash);
        }
        ctx.globalAlpha = Math.min(1,
          (brightOnly ? 0.75 : 0.5) * (0.72 + e * 0.55) * th.discAlpha) * ease;
        ctx.lineWidth = brightOnly ? 1.5 : 1.1;
        ctx.stroke();
      };
      dashPass(false, false); dashPass(false, true); if (state !== 'error') dashPass(false, false, true);
      // Reference disc band: continuous glowing accretion sheet
      // (layered ellipse strokes), back half now, front after core.
      const discBand = (front) => {
        if (th.lens <= 1.5 || state === 'error') return;
        for (let i = 0; i < 10; i++) {
          const rr = discRx * (0.50 + i * 0.052);
          ctx.strokeStyle = i < 4 ? '#fde9b8' : i < 9 ? '#e0f2fe' : '#60a5fa';
          ctx.globalAlpha = (0.34 - i * 0.026) * (0.75 + e * 0.5) * ease;
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rr, rr * th.tilt, 0,
            front ? 0.05 : Math.PI + 0.05, front ? Math.PI - 0.05 : 6.283 - 0.05);
          ctx.stroke();
        }
      };
      discBand(false);
      // Gravitational lensing: the far side of the disc bent
      // over the top of the core (and a fainter echo below).
      ctx.strokeStyle = brightCol; ctx.lineCap = 'round';
      ctx.globalAlpha = Math.min(1, (0.5 + e * 0.45) * th.lens) * ease; ctx.lineWidth = 1 + th.lens;
      ctx.beginPath();
      ctx.ellipse(cx, cy, coreR * 1.3, coreR * 1.3, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      if (th.lens > 1.5) { // reference look: stacked lensing arcs
        ctx.globalAlpha = (0.22 + e * 0.25) * ease; ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, coreR * 1.42, coreR * 1.42, 0, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, cy, coreR * 1.42, coreR * 1.42, 0, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
      ctx.globalAlpha = Math.min(1, (0.13 + e * 0.18) * th.lens) * ease; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, coreR * 1.3, coreR * 1.3, 0, Math.PI * 0.14, Math.PI * 0.86);
      ctx.stroke();
      // Event horizon: near-black disc, clean edge. Normal
      // blending so it truly occludes the disc behind it.
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = ease;
      ctx.fillStyle = '#01030a';
      ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, 6.283); ctx.fill();
      // Photon ring: the bright clean rim.
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = brightCol;
      ctx.globalAlpha = (0.55 + e * 0.45) * ease; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(cx, cy, coreR * 1.045, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = mainCol;
      ctx.globalAlpha = (0.20 + e * 0.25) * ease; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, coreR * 1.10, 0, 6.283); ctx.stroke();
      discBand(true);
      // Front half of the disc passes in front of the core.
      dashPass(true, false); dashPass(true, true); if (state !== 'error') dashPass(true, false, true);
      // Flare highlights: few, tasteful, brighter with energy.
      for (const pt of particles) {
        if (!pt.highlight) continue;
        if (pt.sz <= 0) { const ddx = pt.px - cx, ddy = pt.py - cy;
          if (ddx * ddx + ddy * ddy < coreR * coreR * 1.17) continue; }
        const tw = reduced ? 0.85 : 0.75 + 0.25 * Math.sin(t * (1.1 + e * 2.4) + pt.phase);
        ctx.globalAlpha = Math.min(1, (0.6 + e * 0.45) * tw) * ease;
        ctx.fillStyle = brightCol;
        ctx.beginPath();
        ctx.arc(pt.px, pt.py, 1.6 + e * 1.7, 0, 6.283);
        ctx.fill();
      }
      // Ancient astrolabe ring: bronze, tilted with the disc,
      // counter-rotating very slowly, runic ticks like a calendar
      // stone. One batched stroke; eclipse-clean, lots of air.
      if (state !== 'error' && th.ring > 0) {
        const ringRot = reduced ? 0 : -rotation * 0.12;
        ctx.strokeStyle = th.ringCol || BLACKHOLE.bronze; ctx.lineCap = 'round';
        ctx.globalAlpha = Math.min(1, (0.16 + e * 0.14) * th.ring) * ease; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, discRx * BLACKHOLE.ringR,
          discRx * BLACKHOLE.ringR * th.tilt, 0, 0, 6.283);
        ctx.stroke();
        ctx.globalAlpha = Math.min(1, (0.30 + e * 0.25) * th.ring) * ease; ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (const tick of ticks) {
          const a = tick.angle + ringRot;
          const r0 = BLACKHOLE.ringR, r1 = BLACKHOLE.ringR + tick.len;
          ctx.moveTo(cx + Math.cos(a) * r0 * discRx,
            cy + Math.sin(a) * r0 * discRx * th.tilt);
          ctx.lineTo(cx + Math.cos(a) * r1 * discRx,
            cy + Math.sin(a) * r1 * discRx * th.tilt);
        }
        ctx.stroke();
      }
      // Obsidian Oracle: sparse shards/runes orbiting the sphere,
      // slow counter-orbit, front shards brighter. Batched fill.
      if (state !== 'error' && th.shards > 0) {
        ctx.fillStyle = brightCol;
        for (let i = 0; i < th.shards; i++) {
          const a = i / th.shards * 6.283 + (reduced ? 0 : rotation * 0.35);
          const front = Math.sin(a) > 0;
          const sx = cx + Math.cos(a) * discRx * 0.92;
          const sy = cy + Math.sin(a) * discRx * 0.92 * th.tilt;
          const sz = (front ? 5 : 3) * (0.8 + e * 0.5);
          ctx.globalAlpha = (front ? 0.75 : 0.3) * ease;
          ctx.beginPath();
          ctx.moveTo(sx, sy - sz); ctx.lineTo(sx + sz * 0.45, sy);
          ctx.lineTo(sx, sy + sz); ctx.lineTo(sx - sz * 0.45, sy);
          ctx.closePath(); ctx.fill();
        }
      }
      for (const st of stars) {
        const sdx = st.x * w - cx, sdy = st.y * h - cy;
        if (sdx * sdx + sdy * sdy < coreR * coreR * 1.21) continue;
        ctx.globalAlpha = reduced ? 0.25 : 0.10 + 0.16 * Math.abs(Math.sin(t + st.p));
        ctx.fillStyle = '#bae6fd'; ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, st.s, 0, 6.283); ctx.fill();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    function frame(nowMs) {
      if (destroyed) return;
      // Intel-Mac cap: ~20fps idle drift, 30fps only while alive.
      if (!reduced && lastFrame && nowMs - lastFrame < 1000 / profile.fps) {
        raf = global.requestAnimationFrame(frame); return;
      }
      lastFrame = nowMs;
      if (!canvas.clientWidth || !canvas.clientHeight) { raf = 0; return; }
      const before = performance.now();
      draw(nowMs);
      // Auto reacts to actual drawing cost, not a fictional GPU percentage.
      if (mode === 'auto' && !reduced) {
        const elapsed = performance.now() - before;
        if (elapsed > 1000 / profile.fps * 0.65) { slowFrames++; healthyFrames = 0; }
        else { healthyFrames++; slowFrames = Math.max(0, slowFrames - 1); }
        if (autoTier === 'balanced' && slowFrames >= 6) {
          autoTier = 'eco'; slowFrames = healthyFrames = 0; refreshPerformance();
        } else if (autoTier === 'eco' && healthyFrames >= 180 && state === 'idle') {
          autoTier = 'balanced'; slowFrames = healthyFrames = 0; refreshPerformance();
        }
      }
      raf = (!reduced && !(typeof document !== 'undefined' && document.hidden))
        ? global.requestAnimationFrame(frame) : 0;
    }
    function kick() { if (!raf && !destroyed) raf = global.requestAnimationFrame(frame); }
    function onVisibility() {
      if (typeof document !== 'undefined' && document.hidden) {
        if (raf) global.cancelAnimationFrame(raf); raf = 0;
      } else kick();
    }
    let resizeTimer = 0;
    function onResize() { // debounced: CSS size transitions stretch
      // the bitmap smoothly; backing store reallocates once after.
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { resize(); kick(); }, 140);
      kick();
    }
    resize();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(onResize); ro.observe(canvas); }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
    if (typeof global.addEventListener === 'function') global.addEventListener('resize', onResize);
    reportPerformance(); kick();
    return {
      setState(next, label) { state = normalizeState(next, label);
        if (statusEl) statusEl.textContent = statusText(state);
        refreshPerformance(); kick(); return state; },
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
      setTheme(name) { themeName = normalizeTheme(name); kick(); return themeName; },
      setPerformanceMode(next) {
        const normalized = normalizePerformance(next);
        if (mode !== normalized) { mode = normalized; autoTier = 'balanced'; slowFrames = healthyFrames = 0; }
        refreshPerformance(); kick(); return mode;
      },
      getPerformance() { return { ...profile, requestedMode: mode }; },
      getTheme() { return themeName; },
      getState() { return state; },
      getEnergy() { return energy; },
      destroy() { destroyed = true; clearTimeout(resizeTimer); if (raf) global.cancelAnimationFrame(raf); if (ro) ro.disconnect();
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
        if (typeof global.removeEventListener === 'function') global.removeEventListener('resize', onResize); }
    };
  }
  const PERF = Object.freeze({ maxParticles: 420, defaultParticles: 340, fps: 30, idleFps: 20, maxDpr: 1, stars: 14 });
  const api = { STATES, STATE_PARAMS, SCENE, PERF, QUALITY, normalizePerformance, performanceProfile, BLACKHOLE, THEMES, normalizeTheme, themeFor, breathEnvelope, ancientTicks, makeBlackHole, projectBlackHole, discRadius, SCULPTURE, makeSculpture, projectSculpture, normalizeState, statusText, energyFor, fpsFor, lerpEnergy, truncateCaption,
    formatCaption, headTurnDirection, pointInSilhouette, makeParticles, makeBranches, contourPaths, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisParticles = api;
})(typeof window !== 'undefined' ? window : globalThis);
