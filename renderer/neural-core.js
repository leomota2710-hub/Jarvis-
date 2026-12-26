// The Neural Constellation: spatial points and a fixed topology, projected
// onto the visible canvas. It is an artistic presence, not a map of memory
// or network activity. No timers, data sources, assets or GPU dependency.
(function (global) {
  'use strict';
  const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  function random(seed) {
    return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const dist = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
  // The screen has 256 steps of opacity, so each colour needs at most 256 texts.
  // Writing a new one for every point of every picture was a large part of the cost.
  const inks = new Map();
  function rgb(colour, alpha) {
    let row = inks.get(colour); if (!row) inks.set(colour, row = []);
    const i = Math.round(clamp(alpha) * 255);
    return row[i] || (row[i] = 'rgba(' + colour.join(',') + ',' + i / 255 + ')');
  }
  const COLD = [144, 196, 246], WHITE = [236, 248, 255], GOLD = [237, 199, 144], DARK = [65, 103, 158];

  // Volumetric, deliberately irregular outer and inner clusters. Each point's
  // connectivity is calculated once, not searched again while drawing.
  function createGraph(seed = 20261226) {
    const rnd = random(seed), bell = () => rnd() + rnd() + rnd() - 1.5;
    const hubs = [], nodes = [], edges = [], keys = new Set(), groups = [];
    const shells = 21;
    for (let i = 0; i < shells; i++) {
      const y = 1 - 2 * (i + .5) / shells, r = Math.sqrt(1 - y * y), a = i * 2.39996323;
      const radius = .72 + .26 * rnd();
      hubs.push({ x: Math.cos(a) * r * radius * 1.14, y: y * radius * .9, z: Math.sin(a) * r * radius, warm: i % 6 === 0, phase: rnd() * TAU });
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39996323, y = (i - 3) / 7, r = i ? .29 + rnd() * .24 : .06;
      hubs.push({ x: Math.cos(a) * r, y: y * .55, z: Math.sin(a) * r, warm: i === 3, phase: rnd() * TAU });
    }
    function add(a, b, main = false) {
      if (a === b) return;
      const key = Math.min(a, b) + ':' + Math.max(a, b);
      if (keys.has(key)) return;
      keys.add(key); edges.push({ a, b, main, phase: rnd() });
    }
    for (let g = 0; g < hubs.length; g++) {
      const h = hubs[g], indices = [];
      const root = nodes.length; h.index = root;
      nodes.push({ ...h, size: 2.5, hub: true, phase: h.phase, fine: 0 });
      indices.push(root);
      // The centre is more substantial than the outer filaments.
      const count = g < shells ? 48 : 76;
      for (let i = 0; i < count; i++) {
        const spread = g < shells ? .29 : .25;
        const x = h.x + bell() * spread, y = h.y + bell() * spread, z = h.z + bell() * spread;
        indices.push(nodes.length);
        nodes.push({ x, y, z, warm: h.warm && rnd() < .32, phase: rnd() * TAU,
          size: .8 + rnd() ** 2 * 1.65, hub: false, fine: rnd() });
      }
      groups.push(indices);
      for (const i of indices) {
        const near = indices.filter(j => i !== j).map(j => [dist(nodes[i], nodes[j]), j]).sort((a, b) => a[0] - b[0]);
        for (const [d, j] of near.slice(0, i === root ? 5 : 3)) if (d < .17) add(i, j);
      }
    }
    for (let i = 0; i < hubs.length; i++) {
      const a = hubs[i], near = hubs.map((b, j) => [dist(a, b), j]).filter(x => x[1] !== i).sort((a, b) => a[0] - b[0]);
      for (const [, j] of near.slice(0, i < shells ? 3 : 5)) {
        add(a.index, hubs[j].index, true);
        // A couple of bridges between the local filaments break up the sphere's silhouette.
        add(groups[i][1 + Math.floor(rnd() * (groups[i].length - 1))], groups[j][1 + Math.floor(rnd() * (groups[j].length - 1))]);
      }
    }
    const dust = [];
    for (let i = 0; i < 650; i++) {
      const a = rnd() * TAU, y = rnd() * 2 - 1, r = .40 + .88 * rnd() ** .66, k = Math.sqrt(1 - y * y);
      dust.push({ x: k * Math.cos(a) * r * 1.12, y: y * r * .93, z: k * Math.sin(a) * r, warm: rnd() < .09, phase: rnd() * TAU, size: .54 + rnd() ** 2 * 1.05, fine: rnd(), hub: false });
    }
    return { nodes, edges, dust, hubs };
  }

  // A true 3D model projected with perspective. Time, sound and the existing
  // stardust state control rotation and pulse, not the contents of the graph.
  function camera(w, h, s, zoom) {
    const t = Number.isFinite(s.time) ? s.time : 0, slow = Number.isFinite(s.slow) ? s.slow : t, voice = clamp(s.voice || 0), ear = clamp(s.ear || 0);
    // The existing smoothed loudness and pose values are our animation envelope.
    // The shape also covers 'working', whose original pose has no swirl.
    const think = clamp(Math.max(s.swirl || 0, s.shape?.whirl || 0));
    const speech = smooth(0, .66, voice);
    const thoughtPulse = .5 + .5 * Math.sin(t * 2.4);
    // Real spatial compression, not a CSS zoom: all nodes, dust and their
    // connected lines move inward together. Overlapping states cannot stack
    // into an excessively small core. Silence/idle naturally releases it.
    const contraction = Math.max(.29 * speech, think * (.18 + .09 * thoughtPulse));
    const radius = 1 - contraction;
    const yaw = slow * .23 + t * .035, pitch = -.22 + .15 * Math.sin(t * .17), roll = -.14 + .07 * Math.sin(t * .23);
    const extent = Math.min(w * .345, h * .405, Math.min(w, h) * .49 * clamp((zoom || .7) / .70, .5, 1.15));
    return { w, h, t, voice, ear, think, speech, contraction, radius, extent, cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch), cr: Math.cos(roll), sr: Math.sin(roll) };
  }
  // out: a point to write into, so that a picture does not leave 2,000 objects behind.
  function project(p, c, out = {}) {
    const breath = c.radius * (1 + .023 * Math.sin(c.t * 1.4 + p.phase) + .013 * c.speech * Math.sin(c.t * 5 + p.phase));
    const x = p.x * breath, y = p.y * breath, z = p.z * breath;
    const x1 = x * c.cy + z * c.sy, z1 = z * c.cy - x * c.sy, y1 = y * c.cp - z1 * c.sp, z2 = z1 * c.cp + y * c.sp;
    const xx = x1 * c.cr - y1 * c.sr, yy = x1 * c.sr + y1 * c.cr;
    const perspective = 3.65 / (3.65 - clamp(z2, -1.6, 1.6)), depth = smooth(-1.3, 1.3, z2);
    out.x = c.w / 2 + xx * c.extent * perspective; out.y = c.h / 2 - yy * c.extent * perspective;
    out.z = z2; out.depth = depth; out.perspective = perspective;
    return out;
  }
  // The other poses still render the original Earth and mountain. Thinking
  // remains the network, with the thinking state accelerating pulses.
  function weight(s) {
    const w = s.shape || {};
    return smooth(.05, .95, clamp((w.ball || 0) + (w.whirl || 0)));
  }
  function glow(ctx, x, y, r, color, a) {
    if (r <= .1 || a <= .001) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgb(color, a)); g.addColorStop(.21, rgb(color, a * .38)); g.addColorStop(1, rgb(color, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const placed = new WeakMap(), grain = {}; // the points of each graph, used again in every picture

  // Render on the same canvas and in the caller's existing frame. At reduced
  // quality we keep hubs and their links, dropping only the fine details.
  function draw(ctx, graph, s, options = {}) {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    if (w < 2 || h < 2) return;
    const strength = clamp(options.alpha == null ? 1 : options.alpha) * smooth(0, .8, s.open == null ? 1 : s.open);
    if (strength <= .001) return;
    const c = camera(w, h, s, options.zoom), share = clamp(options.share == null ? .75 : options.share, .3, 1);
    const fineCut = share < .55 ? .52 : share < .82 ? .78 : 1;
    const pixel = clamp(c.extent / 205, .45, 2.3);
    let pts = placed.get(graph); if (!pts) placed.set(graph, pts = graph.nodes.map(() => ({})));
    for (let i = 0; i < pts.length; i++) project(graph.nodes[i], c, pts[i]);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = strength;
    glow(ctx, w / 2, h / 2, c.extent * 1.35 * c.radius, DARK, .18 + c.voice * .08);
    // Outer and inner layers of light. No opaque ball or circular wire shell.
    glow(ctx, w / 2, h / 2, c.extent * .52 * c.radius, COLD, .24 + c.ear * .10 + c.voice * .10 + c.contraction * .24);
    const layers = Array.from({ length: 10 }, () => []);
    for (const e of graph.edges) {
      const na = graph.nodes[e.a], nb = graph.nodes[e.b];
      if (!e.main && (na.fine > fineCut || nb.fine > fineCut)) continue;
      const a = pts[e.a], b = pts[e.b], d = (a.depth + b.depth) / 2;
      layers[(e.main ? 5 : 0) + Math.min(4, Math.floor(d * 5))].push(e);
    }
    for (let i = 0; i < layers.length; i++) {
      if (!layers[i].length) continue;
      const main = i >= 5, depth = (i % 5 + .5) / 5;
      ctx.strokeStyle = rgb(COLD, (main ? .10 : .045) + depth * (main ? .20 : .17) + c.ear * .025);
      ctx.lineWidth = Math.max(.45, pixel * (main ? .95 : .67));
      ctx.beginPath();
      for (const e of layers[i]) { const a = pts[e.a], b = pts[e.b]; ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
      ctx.stroke();
    }
    // Real projected depth sets front-to-back luminosity. Light is added here
    // ('lighter'), so the order of drawing changes nothing and needs no sorting.
    for (let i = 0; i < pts.length; i++) {
      const n = graph.nodes[i], p = pts[i]; if (!n.hub && n.fine > fineCut) continue;
      const wave = .4 + .6 * Math.sin(c.t * (1.3 + c.think * 1.4) + n.phase) ** 2;
      const col = n.warm ? GOLD : n.hub ? WHITE : COLD;
      const alpha = (.23 + .66 * p.depth) * (.70 + .30 * wave) * (1 + c.voice * .45);
      if (n.hub) glow(ctx, p.x, p.y, pixel * (10 + 13 * p.depth + 5 * c.voice), n.warm ? GOLD : COLD, (.20 + .44 * p.depth) * (.75 + .25 * wave));
      const size = pixel * n.size * (.72 + .6 * p.depth) * p.perspective * (n.hub ? 1.08 : 1);
      ctx.fillStyle = rgb(col, alpha); ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    // Soft peripheral grains make the network feel substantial without a
    // dense solid surface. Update only a fixed-size subset.
    for (const n of graph.dust) {
      if (n.fine > fineCut) continue;
      const p = project(n, c, grain), a = (.13 + .39 * p.depth) * (.6 + .4 * Math.sin(c.t * 1.1 + n.phase) ** 2), size = Math.max(.35, pixel * n.size * p.perspective);
      ctx.fillStyle = rgb(n.warm ? GOLD : COLD, a); ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    // A restrained number of traveling impulses along the same 3D connections.
    // These are animated visual signals, not fabricated agent/task events.
    for (const e of graph.edges) {
      if (!e.main || e.phase > (.25 + .45 * Math.max(c.voice, c.ear, c.think))) continue;
      const a = pts[e.a], b = pts[e.b], u = (e.phase + c.t * (.13 + c.voice * .45 + c.think * .23)) % 1;
      const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u, p = a.depth * (1 - u) + b.depth * u;
      const fade = Math.sin(Math.PI * u), hue = graph.nodes[e.b].warm ? GOLD : WHITE;
      const r = pixel * (1.2 + p + c.voice * 1.5);
      if (e.phase < .20) glow(ctx, x, y, r * 3.2, hue, .25 * fade);
      ctx.fillStyle = rgb(hue, (.44 + .48 * p) * fade); ctx.fillRect(x - r / 2, y - r / 2, r, r);
    }
    ctx.restore();
  }

  const api = { createGraph, camera, project, weight, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisNeuralCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
