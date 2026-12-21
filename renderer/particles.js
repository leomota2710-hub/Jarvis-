// Jarvis humanoid interface: original canvas art, no assets.
// Full-screen royal-blue nebula with a glowing contour-line female bust:
// long hair, faceless head, luminous torso seams, sparkle interior.
// States via setState(), captions via setCaption(), head turns via
// turnHead(-1|0|1). Reduced-motion and hidden-window safe.
(function (global) {
  'use strict';
  const STATES = ['idle', 'listening', 'thinking', 'speaking', 'error'];
  const STATE_PARAMS = {
    idle:      { main: '#7dd3fc', bright: '#ffffff', violet: '#a78bfa', core: '#c4b5fd', amp: 0.004, speed: 0.7, glow: 0.75 },
    listening: { main: '#22d3ee', bright: '#ffffff', violet: '#818cf8', core: '#e0e7ff', amp: 0.009, speed: 1.6, glow: 1.15 },
    thinking:  { main: '#60a5fa', bright: '#eff6ff', violet: '#c084fc', core: '#ddd6fe', amp: 0.008, speed: 2.1, glow: 1.0 },
    speaking:  { main: '#38bdf8', bright: '#ffffff', violet: '#a78bfa', core: '#f5f3ff', amp: 0.007, speed: 2.6, glow: 1.25 },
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
  // Silhouette, normalised: x [-1,1], y [-1,1] down. Long hair + torso.
  const HEAD = { x: 0, y: -0.62, rx: 0.20, ry: 0.27 };
  const HAIR = [[-0.10,-0.92],[0.10,-0.92],[0.30,-0.78],[0.36,-0.40],[0.34,0.05],[0.40,0.55],[0.30,0.62],[0.24,0.10],[-0.24,0.10],[-0.30,0.62],[-0.40,0.55],[-0.34,0.05],[-0.36,-0.40],[-0.30,-0.78]];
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
    // Hair outer + inner strands (long, past shoulders)
    addPair(bez([0,-0.96],[0.34,-0.95],[0.42,-0.55],[0.38,-0.05]), 1.6);
    addPair(bez([0.38,-0.05],[0.36,0.30],[0.46,0.48],[0.40,0.82]), 1.3, 0.9);
    addPair(bez([0.05,-0.93],[0.26,-0.88],[0.30,-0.45],[0.27,0.05]), 0.8, 0.65);
    addPair(bez([0.27,0.05],[0.26,0.35],[0.33,0.52],[0.28,0.72]), 0.7, 0.55);
    addPair(bez([0.14,-0.90],[0.24,-0.70],[0.22,-0.30],[0.20,0.18]), 0.6, 0.45);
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

  function create(canvas, opts) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const options = opts || {}; const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const statusEl = options.statusEl || null, captionEl = options.captionEl || null;
    const reduced = typeof global.matchMedia === 'function' &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const particles = makeParticles(options.count || 650);
    const paths = contourPaths();
    const rand = mulberry32(4242);
    const blobs = Array.from({ length: 26 }, () => ({ x: rand(), y: rand(), r: 0.12 + rand() * 0.34, h: rand() }));
    const stars = Array.from({ length: 140 }, () => ({ x: rand(), y: rand(), s: rand() * 1.6 + 0.4, p: rand() * 6.28 }));
    let state = 'idle', raf = 0, start = 0, destroyed = false;
    // Avatar colour customisation (floating.js): validated hex only,
    // overrides the particle/contour accent; error state stays red.
    let accent = '', accent2 = '';
    let turn = 0, turnTarget = 0, turnUntil = 0;
    function resize() {
      const dpr = Math.min(1.5, global.devicePixelRatio || 1);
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
      // Nebula background
      const bg = ctx.createRadialGradient(w*0.42, h*0.42, 0, w*0.42, h*0.42, Math.max(w,h)*0.85);
      bg.addColorStop(0, '#0626b8'); bg.addColorStop(0.45, '#03157e'); bg.addColorStop(1, '#00042e');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x*w, b.y*h, 0, b.x*w, b.y*h, b.r*Math.max(w,h));
        g.addColorStop(0, b.h > 0.6 ? 'rgba(59,90,246,0.20)' : 'rgba(14,40,160,0.24)');
        g.addColorStop(1, 'rgba(0,0,40,0)'); ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      // Sweeping light streaks
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = 'rgba(147,197,253,' + (0.10 + i * 0.03) + ')';
        ctx.lineWidth = Math.max(1, h * 0.0016);
        ctx.beginPath();
        const y0 = h * (0.18 + i * 0.17) + (reduced ? 0 : Math.sin(t*0.3+i)*6);
        ctx.moveTo(-w*0.05, y0 + h*0.10);
        ctx.bezierCurveTo(w*0.3, y0 - h*0.12, w*0.65, y0 + h*0.08, w*1.05, y0 - h*0.06);
        ctx.stroke();
      }
      for (const s of stars) {
        ctx.globalAlpha = reduced ? 0.6 : 0.35 + 0.4 * Math.abs(Math.sin(t + s.p));
        ctx.fillStyle = '#dbeafe'; ctx.beginPath();
        ctx.arc(s.x*w, s.y*h, s.s, 0, 6.283); ctx.fill();
      }
      ctx.restore(); ctx.globalAlpha = 1;
      // Figure geometry: dominant, centred left of chat panel
      const scale = Math.min(h * 0.50, w * 0.34) * (0.92 + 0.08 * ease);
      const cssW = canvas.clientWidth || w; const cx = cssW > 900 ? w * 0.36 : w * 0.5, cy = h * 0.52;
      const breathe = reduced ? 1 : 1 + Math.sin(t * p.speed) * 0.008;
      const X = (x, y) => {
        const headWeight = Math.max(0, Math.min(1, (-0.05 - y) / 0.7));
        return cx + (x * breathe + headTurn * 0.085 * headWeight) * scale;
      };
      const Y = (y) => cy + y * scale * breathe;
      // Translucent body fill
      ctx.save(); ctx.globalAlpha = 0.55 * ease;
      const fill = ctx.createLinearGradient(cx, cy - scale, cx, cy + scale);
      fill.addColorStop(0, 'rgba(96,140,255,0.20)'); fill.addColorStop(1, 'rgba(10,20,120,0.34)');
      ctx.fillStyle = fill;
      for (const poly of [HAIR, TORSO]) {
        ctx.beginPath();
        poly.forEach(([x,y], i) => i ? ctx.lineTo(X(x,y), Y(y)) : ctx.moveTo(X(x,y), Y(y)));
        ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.ellipse(X(0, HEAD.y), Y(HEAD.y), HEAD.rx*scale, HEAD.ry*scale, 0, 0, 6.283); ctx.fill();
      ctx.restore();
      // Sparkles inside silhouette (vortex in during intro)
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const pt of particles) {
        let x = pt.x, y = pt.y;
        if (!reduced) {
          x += Math.sin(t * p.speed + pt.phase) * p.amp;
          y += Math.cos(t * p.speed * 0.9 + pt.phase) * p.amp;
          if (state === 'speaking') y += Math.sin(pt.x*7 - t*11) * 0.006;
          if (ease < 1) { const a = (1-ease)*3.2 + pt.phase, r = (1-ease)*0.9;
            x += Math.cos(a)*r; y += Math.sin(a)*r*0.65; }
        }
        ctx.globalAlpha = (pt.bright ? 0.95 : 0.5) * ease;
        ctx.fillStyle = pt.bright ? p.bright : (accent && state !== 'error' ? accent : p.main);
        ctx.beginPath(); ctx.arc(X(x,y), Y(y), Math.max(0.5, pt.size * scale/420), 0, 6.283); ctx.fill();
      }
      // Glowing contour lines, layered for bloom
      const pulse = reduced ? 1 : 0.88 + 0.12 * Math.sin(t * (1 + p.speed));
      for (const pass of [[5,0.10],[2.6,0.28],[1.15,0.95]]) {
        for (const path of paths) {
          ctx.globalAlpha = pass[1] * path.a * ease * pulse;
          ctx.strokeStyle = pass[0] > 2
            ? (accent2 && state !== 'error' ? accent2 : p.violet) : p.bright;
          ctx.lineWidth = Math.max(0.7, path.w * pass[0] * scale / 520 * p.glow);
          ctx.shadowBlur = 0;
          ctx.beginPath();
          path.pts.forEach(([x,y], i) => i ? ctx.lineTo(X(x,y), Y(y)) : ctx.moveTo(X(x,y), Y(y)));
          ctx.stroke();
        }
      }
      ctx.restore(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
    function frame(nowMs) {
      if (destroyed) return; draw(nowMs);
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
  const api = { STATES, STATE_PARAMS, normalizeState, statusText, truncateCaption,
    formatCaption, headTurnDirection, pointInSilhouette, makeParticles, makeBranches, contourPaths, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisParticles = api;
})(typeof window !== 'undefined' ? window : globalThis);
