// The holographic Earth: real land from world-grid.js, one light for each place
// a headline names. Canvas 2D, drawn only while it is on screen, at a frame rate
// that follows the graphics setting and drops by itself on a slow machine.
(function (global) {
  'use strict';
  const Grid = global.JarvisWorldGrid || (typeof require === 'function' ? require('./world-grid.js') : null);
  const RAD = Math.PI / 180, TAU = Math.PI * 2, SHADES = 7;
  // Frames a second while it turns by itself, dots kept, and pixel density.
  const TIERS = { cinematic: { fps: 30, step: 1, dpr: 2 }, balanced: { fps: 24, step: 1, dpr: 1.5 }, eco: { fps: 0, step: 2, dpr: 1 } };
  const tier = name => TIERS[name] || TIERS.balanced;

  let land = null;
  // Evenly spread points over the land: [x, y, z, country] in flat arrays.
  function points() {
    if (land) return land;
    const x = [], y = [], z = [], c = [];
    for (let lat = -84; lat <= 84; lat += 1.5) {
      const ring = Math.max(1, Math.round(240 * Math.cos(lat * RAD)));
      for (let i = 0; i < ring; i++) {
        const lon = -180 + (i + .5) * 360 / ring, country = Grid.at(lat, lon);
        if (!country) continue;
        const k = Math.cos(lat * RAD);
        x.push(k * Math.sin(lon * RAD)); y.push(Math.sin(lat * RAD)); z.push(k * Math.cos(lon * RAD)); c.push(country);
      }
    }
    land = { n: x.length, x: Float32Array.from(x), y: Float32Array.from(y), z: Float32Array.from(z), c: Uint8Array.from(c) };
    return land;
  }
  const vector = (lat, lon) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
  // Turns v so that (lat, lon) faces the viewer; z > 0 is the visible side.
  function turn(v, lat, lon) {
    const a = lon * RAD, b = lat * RAD, x = v[0] * Math.cos(a) - v[2] * Math.sin(a), z = v[0] * Math.sin(a) + v[2] * Math.cos(a);
    return [x, v[1] * Math.cos(b) - z * Math.sin(b), v[1] * Math.sin(b) + z * Math.cos(b)];
  }
  const shortest = (from, to) => ((to - from) % 360 + 540) % 360 - 180;

  // opts: {marks: [{id, label, lat, lon, grid, count}], pick(id), performance(): name, label}
  function create(canvas, opts) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const still = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    const marks = opts.marks || [], P = points();
    const view = { lat: 18, lon: marks.length ? marks[0].lon - 50 : 0, zoom: .82, shown: 0 };
    const aim = { lat: 18, lon: view.lon, zoom: 1, drift: true };
    let active = null, raf = 0, last = 0, clock = 0, dead = false, w = 0, h = 0, k = 1, base = null, hits = [], slow = 0, limit = 0, moving = 0;
    const countries = new Map(marks.filter(m => m.grid).map(m => [Grid.NAMES.indexOf(m.grid) + 1, m.id]));
    const quality = () => { const t = tier(opts.performance ? opts.performance() : 'balanced'); return { fps: t.fps, step: Math.max(t.step, limit > 1 ? 2 : 1), dpr: limit > 0 ? 1 : t.dpr }; };

    function size() {
      const q = quality(), cw = canvas.clientWidth, ch = canvas.clientHeight, nk = Math.min(q.dpr, global.devicePixelRatio || 1);
      if (!cw || !ch) return false;
      if (cw === w && ch === h && nk === k && base) return true;
      w = cw; h = ch; k = nk; canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
      // The air and the body of the planet never change: painted once, then copied.
      const r = Math.min(w, h) * .4; base = document.createElement('canvas');
      base.width = base.height = Math.max(2, Math.round(r * 2.8 * k)); base.r = r;
      const b = base.getContext('2d'), m = base.width / 2, R = r * k;
      const air = b.createRadialGradient(m, m, R * .9, m, m, R * 1.36);
      air.addColorStop(0, 'rgba(90,160,255,0)'); air.addColorStop(.22, 'rgba(110,178,255,.36)'); air.addColorStop(.36, 'rgba(80,145,240,.13)'); air.addColorStop(1, 'rgba(60,120,230,0)');
      b.fillStyle = air; b.fillRect(0, 0, base.width, base.height);
      const body = b.createRadialGradient(m - R * .35, m - R * .4, R * .1, m, m, R);
      body.addColorStop(0, '#0d2140'); body.addColorStop(.7, '#060f20'); body.addColorStop(1, '#0c2347');
      b.fillStyle = body; b.beginPath(); b.arc(m, m, R, 0, TAU); b.fill();
      b.strokeStyle = 'rgba(160,205,255,.55)'; b.lineWidth = 1.1 * k; b.beginPath(); b.arc(m, m, R, 0, TAU); b.stroke();
      return true;
    }

    function draw() {
      const q = quality(), R = base.r * view.zoom, cx = w / 2, cy = h / 2;
      ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = view.shown;
      const s = base.width / k * view.zoom; ctx.drawImage(base, cx - s / 2, cy - s / 2, s, s);
      const a = view.lon * RAD, b = view.lat * RAD, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      // Meridians and parallels, one path.
      ctx.strokeStyle = 'rgba(134,182,234,.13)'; ctx.lineWidth = .7; ctx.beginPath();
      const line = (lat0, lon0, dLat, dLon, n) => {
        let on = false;
        for (let i = 0; i <= n; i++) {
          const p = turn(vector(lat0 + dLat * i, lon0 + dLon * i), view.lat, view.lon);
          if (p[2] <= 0) { on = false; continue; }
          const X = cx + p[0] * R, Y = cy - p[1] * R; if (on) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); on = true;
        }
      };
      for (let lat = -60; lat <= 60; lat += 30) line(lat, -180, 0, 10, 36);
      for (let lon = -180; lon < 180; lon += 30) line(-80, lon, 10, 0, 16);
      ctx.stroke();
      // Land, sorted into a few shades so each one is a single fill.
      const shades = Array.from({ length: SHADES }, () => []), lit = [], litActive = [];
      for (let i = 0; i < P.n; i += q.step) {
        const x = P.x[i] * ca - P.z[i] * sa, z0 = P.x[i] * sa + P.z[i] * ca, z = P.y[i] * sb + z0 * cb;
        if (z <= .02) continue;
        const X = cx + x * R, Y = cy - (P.y[i] * cb - z0 * sb) * R;
        if (X < -2 || Y < -2 || X > w + 2 || Y > h + 2) continue;
        const id = countries.get(P.c[i]);
        if (id !== undefined) (id === active ? litActive : lit).push(X, Y);
        else shades[Math.min(SHADES - 1, z * SHADES | 0)].push(X, Y);
      }
      const dot = Math.max(1, R * .0072) * (q.step > 1 ? 1.35 : 1);
      const fill = (list, colour, d) => { if (!list.length) return; ctx.fillStyle = colour; ctx.beginPath(); for (let i = 0; i < list.length; i += 2) ctx.rect(list[i] - d / 2, list[i + 1] - d / 2, d, d); ctx.fill(); };
      shades.forEach((list, i) => fill(list, 'rgba(126,176,236,' + (.14 + .5 * (i + 1) / SHADES).toFixed(2) + ')', dot));
      fill(lit, 'rgba(196,224,255,.9)', dot * 1.15);
      fill(litActive, '#ffffff', dot * 1.4);
      // One light for each place, taller where more stories name it.
      hits = [];
      const boxes = [], order = marks.slice().sort((m, n) => (n.id === active) - (m.id === active) || n.count - m.count);
      ctx.font = "600 13px 'Mona Sans',sans-serif"; ctx.textBaseline = 'middle';
      for (const m of order) {
        const v = vector(m.lat, m.lon), p = turn(v, view.lat, view.lon); if (p[2] < .06) continue;
        const on = m.id === active, top = 1.05 + Math.min(4, m.count) * .035 + (on ? .07 : 0), pulse = still.matches ? .5 : (clock * .55 + m.lon * .013 + 10) % 1;
        const X = cx + p[0] * R, Y = cy - p[1] * R, TX = cx + p[0] * R * top, TY = cy - p[1] * R * top, near = Math.min(1, p[2] * 3);
        ctx.globalAlpha = view.shown * near;
        ctx.strokeStyle = on ? '#fff' : 'rgba(190,220,255,.85)'; ctx.lineWidth = on ? 2 : 1.3; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(TX, TY); ctx.stroke();
        ctx.globalAlpha = view.shown * near * (1 - pulse) * .8; ctx.beginPath(); ctx.ellipse(X, Y, 4 + pulse * (on ? 24 : 13), (4 + pulse * (on ? 24 : 13)) * Math.max(.35, p[2]), 0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = view.shown * near; ctx.fillStyle = 'rgba(150,200,255,.25)'; ctx.beginPath(); ctx.arc(TX, TY, on ? 9 : 6.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(TX, TY, on ? 4 : 2.8, 0, TAU); ctx.fill();
        hits.push({ id: m.id, x: TX, y: TY }, { id: m.id, x: X, y: Y });
        if (opts.labels === false || w < 260) continue;
        const text = m.label + (m.count > 1 ? '  ' + m.count : ''), tw = ctx.measureText(text).width, left = TX > cx + R * .55 && TX + tw + 14 > w, bx = left ? TX - tw - 12 : TX + 12;
        const box = [bx - 4, TY - 10, bx + tw + 4, TY + 10];
        if (!on && boxes.some(o => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue;
        boxes.push(box);
        ctx.fillStyle = 'rgba(3,8,18,.72)'; ctx.fillRect(box[0], box[1], box[2] - box[0], 20);
        ctx.fillStyle = on ? '#fff' : '#cfe2fb'; ctx.fillText(text, bx, TY);
      }
      ctx.globalAlpha = 1;
    }

    const visible = () => canvas.isConnected && !document.hidden && canvas.getClientRects().length > 0;
    // Moves towards the aim; true while there is still something to see move.
    function step(dt) {
      const jump = still.matches, e = jump ? 1 : 1 - Math.exp(-dt * 2.6);
      if (aim.drift && !jump && quality().fps) { aim.lon += dt * 4; }
      const dl = shortest(view.lon, aim.lon);
      view.lon += dl * e; view.lat += (aim.lat - view.lat) * e; view.zoom += (aim.zoom - view.zoom) * e; view.shown += (1 - view.shown) * (jump ? 1 : 1 - Math.exp(-dt * 4));
      return Math.abs(dl) > .05 || Math.abs(aim.lat - view.lat) > .05 || Math.abs(aim.zoom - view.zoom) > .002 || view.shown < .99;
    }
    function tick(now) {
      raf = 0; if (dead) return;
      if (!canvas.isConnected) return stop();
      if (!visible()) return;
      const q = quality(), fps = q.fps || 20, gap = 1000 / fps;
      if (last && now - last < gap - 3) { raf = requestAnimationFrame(tick); return; }
      const dt = Math.min(.1, last ? (now - last) / 1000 : 1 / fps); last = now; clock += dt;
      const going = step(dt);
      if (size()) {
        const t0 = performance.now(); draw(); const cost = performance.now() - t0;
        // Twenty heavy frames in a row: fewer pixels first, then fewer dots.
        slow = cost > gap * .45 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 20 && limit < 2) { limit++; slow = 0; }
        stats.frames++; stats.ms += cost;
      }
      moving = going;
      if (going || (q.fps && !still.matches)) raf = requestAnimationFrame(tick);
    }
    const stats = { frames: 0, ms: 0 };
    function wake() { if (!dead && !raf && visible()) { last = 0; raf = requestAnimationFrame(tick); } }
    function stop() { dead = true; if (raf) cancelAnimationFrame(raf); raf = 0; seen.disconnect(); sizes.disconnect(); document.removeEventListener('visibilitychange', wake); }
    const at = ev => { const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top; return hits.map(t => ({ t, d: Math.hypot(t.x - x, t.y - y) })).filter(o => o.d < 24).sort((a, b) => a.d - b.d)[0]; };
    canvas.addEventListener('click', ev => { const hit = at(ev); if (hit && opts.pick) opts.pick(hit.t.id); });
    canvas.addEventListener('mousemove', ev => { canvas.style.cursor = at(ev) ? 'pointer' : ''; });
    const seen = new global.IntersectionObserver(wake); seen.observe(canvas);
    const sizes = new global.ResizeObserver(wake); sizes.observe(canvas);
    document.addEventListener('visibilitychange', wake);
    wake();
    return {
      // Turns to one place and holds; null goes back to turning slowly.
      focus(id, zoom) {
        const m = marks.find(x => x.id === id); active = m ? m.id : null;
        aim.drift = !m; aim.zoom = zoom || 1; aim.lat = m ? Math.max(-50, Math.min(60, m.lat * .8)) : 18; if (m) aim.lon = view.lon + shortest(view.lon, m.lon); else aim.lon = view.lon; wake();
      },
      get active() { return active; }, stats, view, stop, moving: () => moving, limit: () => limit
    };
  }
  const api = { create, points, turn, vector, shortest, tier };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisGlobe = api;
})(typeof window !== 'undefined' ? window : globalThis);
