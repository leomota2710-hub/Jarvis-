// JARVIS as stardust: one cloud of points of light that takes the shape of what
// is going on. A galaxy at rest, a sphere when a voice is heard, a whirl while he
// thinks, the Earth for the news, a mountain for training. The graphics chip
// moves the points; the processor only sends a few numbers per picture.
// step(), bandsFrom(), quality() and shapeOf() are pure; create() owns a canvas.
(function (global) {
  'use strict';
  const BANDS = 8, POINTS = 15000, SHAPES = ['ball', 'disc', 'whirl', 'earth', 'hill'];
  const POSE = {
    asleep:    { open: 0,  turn: .25, swirl: 0 },
    idle:      { open: 1,  turn: .6,  swirl: 0 },
    listening: { open: .9, turn: .5,  swirl: 0 },
    thinking:  { open: .95, turn: 1.1, swirl: 1 },
    speaking:  { open: 1,  turn: 1,   swirl: 0 },
    error:     { open: .4, turn: .2,  swirl: 0 }
  };
  const pose = state => POSE[state] || POSE.idle;
  // The subject shows while he rests or speaks; his listening and thinking always look the same.
  function shapeOf(state, topic) {
    if (state === 'listening') return 'ball';
    if (state === 'thinking' || state === 'working') return 'whirl';
    if (topic === 'globe') return 'earth';
    if (topic === 'health') return 'hill';
    return state === 'speaking' ? 'ball' : 'disc';
  }
  const start = () => ({ open: 0, turn: .25, swirl: 0, slow: 0, time: 0, voice: 0, ear: 0, flash: 0, earthAge: 0, bands: new Float32Array(BANDS), shape: { ball: 0, disc: 1, whirl: 0, earth: 0, hill: 0 } });
  const ease = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  // One step of time. sound: {voice, ear, bands}, all 0 to 1. The light rises
  // quickly with a syllable and falls slowly.
  function step(s, state, sound, dt, topic) {
    dt = Math.min(.1, Math.max(0, Number(dt) || 0)); const to = pose(state), v = sound || {};
    if (to.open > .5 && s.open < .06 && !s.waking) { s.waking = true; s.flash = 1; }
    if (to.open < .1) s.waking = false;
    s.open = ease(s.open, to.open, 1.5, dt); s.turn = ease(s.turn, to.turn, 2.6, dt); s.swirl = ease(s.swirl, to.swirl, 2.6, dt);
    const voice = state === 'speaking' ? v.voice || 0 : 0, ear = state === 'listening' ? v.ear || 0 : 0;
    s.voice = ease(s.voice, voice, voice > s.voice ? 16 : 5, dt); s.ear = ease(s.ear, ear, ear > s.ear ? 14 : 4, dt);
    for (let i = 0; i < BANDS; i++) { const b = state === 'speaking' && v.bands ? v.bands[i] || 0 : 0; s.bands[i] = ease(s.bands[i], b, b > s.bands[i] ? 18 : 5.5, dt); }
    s.flash = ease(s.flash, 0, 1.15, dt); s.slow += dt * s.turn; s.time += dt;
    const want = shapeOf(state, topic), pace = dt * 1.05;
    for (const k of SHAPES) { const gap = (k === want ? 1 : 0) - s.shape[k]; s.shape[k] += Math.max(-pace, Math.min(pace, gap)); }
    s.earthAge = s.shape.earth > .01 ? s.earthAge + dt : 0;
    return s;
  }
  // The spectrum of a voice (0 to 255 for each frequency) in a few bands of equal weight to the ear.
  function bandsFrom(data, rate, size) {
    const out = new Float32Array(BANDS), hz = rate / size; let sum = 0;
    for (let i = 0; i < BANDS; i++) {
      const a = Math.max(1, Math.floor(110 * Math.pow(52, i / BANDS) / hz)), b = Math.max(a + 1, Math.floor(110 * Math.pow(52, (i + 1) / BANDS) / hz)); let m = 0;
      for (let k = a; k < b && k < data.length; k++) m = Math.max(m, data[k]);
      out[i] = Math.min(1, Math.pow(m / 255, 2.2) * (1 + i * .12)); sum += out[i];
    }
    return { bands: out, level: Math.min(1, sum / BANDS * 1.7) };
  }
  // Points, sharpness and pictures a second by the performance chosen in Settings.
  const quality = (mode, busy) => mode === 'eco' ? { share: .45, sharp: 1, fps: busy ? 15 : 0 }
    : mode === 'cinematic' ? { share: 1, sharp: 2, fps: busy ? 60 : 30 } : { share: .75, sharp: 1.5, fps: busy ? 30 : 20 };

  // Where every point stands in every shape. land(lat, lon) says where there is ground.
  function places(count, land) {
    let seed = 9; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const ball = new Float32Array(count * 3), disc = new Float32Array(count * 3), earth = new Float32Array(count * 4), hill = new Float32Array(count * 3), luck = new Float32Array(count * 2);
    const peak = (x, z, c, d, s, h) => h * Math.max(0, 1 - Math.hypot(x - c, (z - d) * 1.1) / s);
    const height = (x, z) => peak(x, z, .05, 0, 1, 1.35) + peak(x, z, -.75, .2, .62, .62) + peak(x, z, .85, .15, .6, .7) + .12 * Math.abs(Math.sin(x * 5.3 + z * 3)) * Math.max(0, 1.3 - Math.abs(x)) + .05 * Math.abs(Math.sin(x * 11 - z * 7));
    // A walk with a stride that shares no factor with the count, so that the first
    // few thousand points already cover every shape evenly.
    let stride = Math.floor(count * .618) | 1; const gcd = (a, b) => b ? gcd(b, a % b) : a; while (gcd(stride, count) > 1) stride += 2;
    for (let n = 0; n < count; n++) {
      const i = (n * stride) % count, y = 1 - 2 * (i + .5) / count, r = Math.sqrt(1 - y * y), a = i * 2.3999632;
      ball.set([Math.cos(a) * r, y, Math.sin(a) * r], n * 3);
      const q = .05 + 1.5 * Math.pow(rnd(), .85), th = Math.floor(rnd() * 3) * 2.094 + q * 2.6 + (rnd() + rnd() + rnd() - 1.5) * 1.15 / (q + .45);
      disc.set([Math.cos(th) * q, (rnd() - .5) * .16 * Math.exp(-q), Math.sin(th) * q], n * 3);
      let lat = Math.asin(rnd() * 2 - 1), lon = rnd() * 2 * Math.PI - Math.PI, ground = 0;
      const deg = 180 / Math.PI;
      if (n % 8) for (let t = 0; t < 40 && !(ground = land(lat * deg, lon * deg) ? 1 : 0); t++) { lat = Math.asin(rnd() * 2 - 1); lon = rnd() * 2 * Math.PI - Math.PI; }
      earth.set([Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon), ground], n * 4);
      const x = rnd() * 3.4 - 1.7, z = Math.round((rnd() * 1.7 - .9) * 20) / 20;
      hill.set([x, height(x, z) - .62 - z * .22, z * .8], n * 3); luck.set([rnd(), rnd()], n * 2);
    }
    return { ball, disc, earth, hill, luck };
  }

  const GOLD = 'vec3(1.,.66,.28)', PALE = 'vec3(1.,.90,.70)', BLUE = 'vec3(.34,.62,1.)';
  const DUST = `precision highp float;
attribute vec3 ball,disc,hill;attribute vec4 earth;attribute vec2 k;varying vec3 col;
uniform float asp,H,slow,time,open,voice,ear,flash,zoom,spin,wBall,wDisc,wWhirl,wEarth,wHill;uniform float band[${BANDS}];
vec3 roll(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);}
vec3 lean(vec3 p){const float c=.913,s=.408;return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
float own(float w){return smoothstep(k.x*.55,k.x*.55+.45,w);}
float bandAt(float u){float x=clamp(u,0.,1.)*7.,v=0.;for(int i=0;i<${BANDS};i++)v+=band[i]*max(0.,1.-abs(x-float(i)));return v;}
void main(){
 vec3 n=ball;float wave=sin(n.x*3.+slow*.9)*sin(n.y*4.-slow*.7)*sin(n.z*3.+slow*.5);
 float b=bandAt(abs(n.y)),ripple=sin(length(n.xy-vec2(0.,-.2))*11.-time*10.);
 vec3 sphere=roll(n,slow*.12)*(.80+.05*wave+.30*b*(.5+.5*ripple)+.10*voice)*(1.+.05*(k.x-.5));
 if(k.y>.86)sphere*=.35+.75*k.x;
 vec3 galaxy=roll(disc,-slow*.22/(length(disc)+.25));galaxy.y+=.03*sin(slow+disc.x*5.);
 float vr=.25+1.05*fract(k.x-time*.16),va=k.y*18.85+5./(vr+.25)-time*1.6;vec3 whirl=vec3(cos(va)*vr,(k.y-.5)*.34*vr,sin(va)*vr);
 vec3 world=roll(earth.xyz,spin)*.95;
 float a=own(wBall),c=own(wDisc),e=own(wEarth),m=own(wHill),v=own(wWhirl),all=a+c+e+m+v+.0001;
 vec3 p=(sphere*a+lean(galaxy)*c+world*e+hill*m+lean(whirl)*v)/all;
 float between=1.-max(max(max(a,c),max(e,m)),v)/all;p+=between*.9*vec3(sin(k.x*40.+time),cos(k.y*37.-time*.8),sin(k.x*23.+k.y*31.));
 float born=smoothstep(k.x*.7,k.x*.7+.3,open*1.4);p=mix(normalize(ball+.001)*(2.6+k.y*2.)*vec3(1.2,.6,1.),p,born);
 p=mix(p,roll(p,time*.05),1.-min(1.,e+m));
 float near=4.2/(4.2-p.z);gl_Position=vec4(p.x*near*zoom/asp,p.y*near*zoom,0.,1.);
 float depth=smoothstep(-1.,1.,p.z),big=step(.965,fract(k.y*57.3));
 float seen=mix(1.,smoothstep(-.05,.35,p.z)*(earth.w>.5?1.7:.35),e/all);
 gl_PointSize=H/900.*near*zoom/.6*(2.6+2.6*k.x+big*7.+1.6*voice*a/all);
 vec3 tone=mix(${GOLD}*.72,${PALE},depth*.5+big*.4);
 float light=(.26+.52*depth*depth)*(.8+.45*voice+.35*b*max(0.,ripple))*seen*(.35+.65*born)+big*.18;
 float below=smoothstep(.9,-.9,p.y);tone=mix(tone,${BLUE},clamp(ear*1.2*below,0.,.95));light*=1.+ear*1.1*below;
 col=tone*light*smoothstep(0.,.25,open)+${PALE}*flash*flash*.4*exp(-length(p)*1.4);}`;
  const DOT = 'precision mediump float;varying vec3 col;void main(){vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);if(r>1.)discard;vec3 c=min(vec3(1.),col*(exp(-r*9.)+.16*(1.-r)*(1.-r)));gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}';
  // The living core: a small warm sun and the haze around it.
  const HAZE = 'attribute vec2 a;uniform float asp,zoom;varying vec2 p;void main(){p=a;gl_Position=vec4(a.x*2.6*zoom/asp,a.y*2.6*zoom,0.,1.);}';
  const SUN = `precision mediump float;varying vec2 p;uniform float open,voice,ear,flash,core,pulse;
float h(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
void main(){float r=length(p);if(r>1.)discard;float g=pow(1.-r,2.6),o=max(0.,1.-r*1.9);
 vec3 c=mix(vec3(1.,.56,.2),vec3(.25,.5,1.),ear*.8)*g*(.055+.16*voice+.05*ear)*open+vec3(1.,.8,.5)*flash*flash*(g*.35+.02/(r*r*8.+.03)*(1.-r));
 c+=mix(vec3(1.,.74,.40),vec3(.55,.76,1.),ear*.7)*(.0065/(r*r+.012)*core*(.55+1.1*voice+.35*ear+.25*pulse)*o*o)*open;
 c=clamp(c+(h(gl_FragCoord.xy)-.5)/200.*step(.004,c.r+c.b),0.,1.);gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}`;

  // The same cloud drawn by the processor, with fewer points, for a Mac whose
  // graphics chip gives back an empty picture. ctx: 2D; s: the state of step().
  function flat(ctx, spots, s, zoom, count) {
    const W = ctx.canvas.width, H = ctx.canvas.height, w = s.shape, n = Math.min(count, spots.luck.length / 2), half = H / 2 * zoom, t = s.time, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
    const sun = 1 - .85 * Math.max(w.earth, w.hill), glow = (r, c, a) => { const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r); g.addColorStop(0, 'rgba(' + c + ',' + a + ')'); g.addColorStop(.35, 'rgba(' + c + ',' + a * .3 + ')'); g.addColorStop(1, 'rgba(' + c + ',0)'); ctx.fillStyle = g; ctx.fillRect(W / 2 - r, H / 2 - r, r * 2, r * 2); };
    const tone = s.ear > .4 ? '120,170,255' : '255,170,80'; glow(half * 1.5, tone, (.10 + .25 * s.voice) * s.open); glow(half * .34, s.ear > .4 ? '190,215,255' : '255,214,150', Math.min(1, (.75 + .4 * s.voice) * sun * s.open)); if (s.flash > .02) glow(half * 1.8, '255,225,170', s.flash * s.flash * .8);
    const own = (x, k) => sm(k * .55, k * .55 + .45, x), turn = s.slow * .12, spin = .5 - s.earthAge * .16, c12 = Math.cos(turn), s12 = Math.sin(turn), ce = Math.cos(spin), se = Math.sin(spin), cr = Math.cos(t * .05), sr = Math.sin(t * .05), LEVELS = 12;
    const lists = Array.from({ length: LEVELS * 2 }, () => []);
    for (let i = 0; i < n; i++) {
      const j = i * 3, k = spots.luck[i * 2], l = spots.luck[i * 2 + 1], a = own(w.ball, k), c = own(w.disc, k), e = own(w.earth, k), m = own(w.hill, k), v = own(w.whirl, k), all = a + c + e + m + v + .0001; let x = 0, y = 0, z = 0;
      if (a) { const bx = spots.ball[j], by = spots.ball[j + 1], bz = spots.ball[j + 2], b = s.bands[Math.min(BANDS - 1, Math.floor(Math.abs(by) * BANDS))], ring = .5 + .5 * Math.sin(Math.hypot(bx, by + .2) * 11 - t * 10); let r = .80 + .05 * Math.sin(bx * 3 + s.slow * .9) * Math.sin(by * 4 - s.slow * .7) * Math.sin(bz * 3 + s.slow * .5) + .30 * b * ring + .10 * s.voice; if (l > .86) r *= .35 + .75 * k; x += (bx * c12 + bz * s12) * r * a; y += by * r * a; z += (bz * c12 - bx * s12) * r * a; }
      if (c) { const dx = spots.disc[j], dy = spots.disc[j + 1], dz = spots.disc[j + 2], q = -s.slow * .22 / (Math.hypot(dx, dy, dz) + .25), cq = Math.cos(q), sq = Math.sin(q), gx = dx * cq + dz * sq, gz = dz * cq - dx * sq, gy = dy + .03 * Math.sin(s.slow + dx * 5); x += gx * c; y += (gy * .913 - gz * .408) * c; z += (gy * .408 + gz * .913) * c; }
      if (v) { const vr = .25 + 1.05 * ((k - t * .16) % 1 + 1) % 1, va = l * 18.85 + 5 / (vr + .25) - t * 1.6, gx = Math.cos(va) * vr, gy = (l - .5) * .34 * vr, gz = Math.sin(va) * vr; x += gx * v; y += (gy * .913 - gz * .408) * v; z += (gy * .408 + gz * .913) * v; }
      let seen = 1; if (e) { const q = i * 4, ex = spots.earth[q], ey = spots.earth[q + 1], ez = spots.earth[q + 2], wz = (ez * ce - ex * se) * .95; x += (ex * ce + ez * se) * .95 * e; y += ey * .95 * e; z += wz * e; seen = 1 + (sm(-.05, .35, wz) * (spots.earth[q + 3] > .5 ? 1.7 : .35) - 1) * e / all; }
      if (m) { x += spots.hill[j] * m; y += spots.hill[j + 1] * m; z += spots.hill[j + 2] * m; }
      x /= all; y /= all; z /= all; const loose = (1 - Math.max(a, c, e, m, v) / all) * .9; if (loose > .01) { x += loose * Math.sin(k * 40 + t); y += loose * Math.cos(l * 37 - t * .8); z += loose * Math.sin(k * 23 + l * 31); }
      const born = sm(k * .7, k * .7 + .3, s.open * 1.4); if (born < 1) { const far = 2.6 + l * 2; x = spots.ball[j] * far * 1.2 * (1 - born) + x * born; y = spots.ball[j + 1] * far * .6 * (1 - born) + y * born; z = spots.ball[j + 2] * far * (1 - born) + z * born; }
      if (e + m < .5) { const ox = x; x = x * cr + z * sr; z = z * cr - ox * sr; }
      const near = 4.2 / (4.2 - z), depth = sm(-1, 1, z), big = l * 57.3 % 1 > .965, light = Math.min(1, ((.34 + .66 * depth * depth) * (.85 + .45 * s.voice) * seen * (.35 + .65 * born) + (big ? .3 : 0)) * sm(0, .25, s.open)); if (light < .04) continue;
      lists[Math.min(LEVELS - 1, Math.floor(light * LEVELS)) + (s.ear > .15 && y < .2 ? LEVELS : 0)].push(W / 2 + x * near * half, H / 2 - y * near * half, H / 900 * near * (big ? 3.4 : 1.35 + .95 * k));
    }
    lists.forEach((list, i) => { if (!list.length) return; const u = (i % LEVELS + 1) / LEVELS, blue = i >= LEVELS; ctx.fillStyle = blue ? 'rgba(' + Math.round(110 + 110 * u) + ',' + Math.round(165 + 70 * u) + ',255,' + u + ')' : 'rgba(255,' + Math.round(165 + 75 * u) + ',' + Math.round(72 + 130 * u) + ',' + u + ')'; for (let p = 0; p < list.length; p += 3) { const r = list[p + 2]; ctx.fillRect(list[p] - r / 2, list[p + 1] - r / 2, r, r); } });
    ctx.globalCompositeOperation = 'source-over';
  }

  // Returns null where the graphics chip cannot draw it; the caller then uses flat().
  function create(canvas, options) {
    const o = options || {}, count = o.count || POINTS;
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: o.keep === true });
    if (!gl) return null;
    let dust = null, haze = null;
    function program(vertex, fragment) {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
      const uniforms = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); uniforms[name] = gl.getUniformLocation(p, name); }
      return { p, uniforms };
    }
    const feed = (prog, name, data, size) => { const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return { at: gl.getAttribLocation(prog.p, name), buffer, size }; };
    const spots = places(count, o.land || (() => true));
    function build() {
      dust = program(DUST, DOT); dust.feeds = [['ball', 3], ['disc', 3], ['earth', 4], ['hill', 3]].map(([k, n]) => feed(dust, k, spots[k], n)).concat(feed(dust, 'k', spots.luck, 2));
      haze = program(HAZE, SUN); haze.feeds = [feed(haze, 'a', new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), 2)];
    }
    try { build(); } catch (err) { console.warn('The stardust cannot be drawn here:', err.message); return null; }
    const s = start(); let share = 1;
    function use(prog, v) {
      gl.useProgram(prog.p);
      for (const k in prog.uniforms) if (k === 'band') gl.uniform1fv(prog.uniforms.band, s.bands); else gl.uniform1f(prog.uniforms[k], v[k] || 0);
      for (let i = 0; i < 5; i++) gl.disableVertexAttribArray(i);
      for (const f of prog.feeds) { if (f.at < 0) continue; gl.bindBuffer(gl.ARRAY_BUFFER, f.buffer); gl.enableVertexAttribArray(f.at); gl.vertexAttribPointer(f.at, f.size, gl.FLOAT, false, 0, 0); }
    }
    function draw(zoom) {
      if (gl.isContextLost()) return;
      const W = canvas.width, H = canvas.height, w = s.shape;
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      const v = { asp: W / H, H, slow: s.slow, time: s.time, open: s.open, voice: s.voice, ear: s.ear, flash: s.flash, zoom: zoom || .6, spin: .5 - s.earthAge * .16, core: 1 - .85 * Math.max(w.earth, w.hill), pulse: .5 + .5 * Math.sin(s.time * (1.3 + 3 * s.swirl)), wBall: w.ball, wDisc: w.disc, wWhirl: w.whirl, wEarth: w.earth, wHill: w.hill };
      use(haze, v); gl.drawArrays(gl.TRIANGLES, 0, 6);
      use(dust, v); gl.drawArrays(gl.POINTS, 0, Math.floor(count * share));
    }
    return { state: s, draw, share: n => { share = Math.min(1, Math.max(.1, n)); }, size: (w, h) => { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }, step: (state, sound, dt, topic) => step(s, state, sound, dt, topic), rebuild: build, gl };
  }
  const api = { BANDS, POINTS, SHAPES, pose, shapeOf, start, step, bandsFrom, quality, places, flat, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisStardust = api;
})(typeof window !== 'undefined' ? window : globalThis);
