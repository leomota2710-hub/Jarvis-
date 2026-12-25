// The figure: a picture that he chose, standing in light. The picture is never
// part of JARVIS; it is read from one file on this Mac. That file has three
// parts side by side: the picture on black, a map (red depth, green eyes, blue
// jaw) and the loose sparks around it. This module gives it depth, breath, a
// voice, and dust to appear from and return to.
// read() and move() are pure; create() owns a canvas.
(function (global) {
  'use strict';
  const GRAINS = 42000, STREAM = 2400, UNIT = .3082; // UNIT: one unit of depth, as a share of the picture's height
  const random = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  // From the pixels of the file to grains of light. pixels: RGBA of the three parts, each w by h.
  function read(pixels, w, h, options) {
    const o = options || {}, rnd = random(5), at = (part, x, y) => (y * w * 3 + part * w + x) * 4;
    const total = new Float64Array(w * h); let sum = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at(0, x, y), l = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]); sum += l > 9 ? Math.pow(l / 255, .8) : 0; total[y * w + x] = sum; }
    if (!(sum > 50)) return null;
    const pick = () => { const want = rnd() * sum; let a = 0, b = total.length - 1; while (a < b) { const m = (a + b) >> 1; if (total[m] < want) a = m + 1; else b = m; } return a; };
    const count = o.grains || GRAINS, place = [], shade = [], luck = [];
    const put = (x, y, kind, light, lx, ly) => { const m = at(1, clamp(Math.round(x), 0, w - 1), clamp(Math.round(y), 0, h - 1)); place.push(x / w, y / h, pixels[m] / 255, pixels[m + 2] / 255); shade.push(light, kind, lx || 0, ly || 0); luck.push(rnd(), rnd(), rnd(), rnd()); };
    for (let n = 0; n < count; n++) { const p = pick(), x = p % w, y = (p - x) / w, i = at(0, x, y); put(x + rnd() - .5, y + rnd() - .5, 0, Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) / 255); }
    // Each spark of the picture keeps its place on average and flies away from the head.
    const bright = [], eyes = [[0, 0, 0], [0, 0, 0]]; let middle = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (pixels[at(1, x, y) + 1] > 150) { bright.push([x, y]); middle += x; }
    middle /= bright.length || 1; for (const [x, y] of bright) { const e = eyes[x < middle ? 0 : 1]; e[0] += x; e[1] += y; e[2]++; }
    const eye = eyes.map((e, i) => e[2] ? [e[0] / e[2] / w, e[1] / e[2] / h] : [i ? .7 : .4, .4]);
    const sparks = [], reach = Math.max(1, Math.round(h / 700));
    for (let y = reach; y < h - reach; y++) for (let x = reach; x < w - reach; x++) {
      const v = pixels[at(2, x, y)]; if (v < 16) continue; let top = true;
      for (let b = -reach; b <= reach && top; b++) for (let a = -reach; a <= reach; a++) { const q = pixels[at(2, x + a, y + b)]; if (q > v || (q === v && (b < 0 || (b === 0 && a < 0)))) { top = false; break; } }
      if (top) sparks.push([x, y, v / 255]);
    }
    const fly = (x, y, v, kind) => { const left = x < w * .5, sx = (left ? eye[0][0] - .06 : eye[1][0] - .10) * w, sy = (left ? eye[0][1] - .01 : eye[1][1] + .03) * h, d = Math.hypot(x - sx, y - sy) || 1; put(x, y, kind, v, (x - sx) / d, (y - sy) / d); };
    for (const [x, y, v] of sparks.slice(0, 2500)) fly(x, y, v, 1);
    if (sparks.length) for (let n = 0; n < (o.stream == null ? STREAM : o.stream); n++) { const [x, y] = sparks[Math.floor(rnd() * sparks.length)]; fly(x + (rnd() - .5) * w * .05, y + (rnd() - .5) * h * .05, .16 + .7 * Math.pow(rnd(), 2.5), 2); }
    return { count: place.length / 4, place: new Float32Array(place), shade: new Float32Array(shade), luck: new Float32Array(luck), sparks: sparks.length, eyes: eye };
  }

  const start = () => ({ time: 0, gather: 0, voice: 0, ear: 0, gold: 0, think: 0, yaw: 0, pitch: 0, roll: 0 });
  const ease = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  // She turns only a little: a picture has no other side.
  function move(s, state, sound, dt, present) {
    dt = clamp(Number(dt) || 0, 0, .1); s.time += dt; const v = sound || {}, t = s.time, talks = state === 'speaking', hears = state === 'listening';
    s.gather = clamp(s.gather + (present === false ? -dt / 2.4 : dt / 3.4), 0, 1);
    const voice = talks ? v.voice || 0 : 0, ear = hears ? .25 + .75 * (v.ear || 0) : 0;
    s.voice = ease(s.voice, voice, voice > s.voice ? 15 : 6, dt); s.ear = ease(s.ear, ear, 5, dt); s.gold = ease(s.gold, talks ? 1 : 0, 3, dt); s.think = ease(s.think, state === 'thinking' ? 1 : 0, 3, dt);
    s.yaw = ease(s.yaw, .062 * Math.sin(t * .37) + .02 * Math.sin(t * .91) - (hears ? .05 : 0), 1.6, dt);
    s.pitch = ease(s.pitch, .028 * Math.sin(t * .29 + 1) + (hears ? .025 : 0) + .02 * s.voice, 1.6, dt); s.roll = ease(s.roll, .012 * Math.sin(t * .23), 1.6, dt);
    return s;
  }

  const HEAD = `precision highp float;uniform float time,voice,ear,gold,think,gather,yaw,pitch,roll,asp,shape,zoom,H;
vec2 eyeA=vec2(EYEA),eyeB=vec2(EYEB);
// The picture's own coordinates (0 to 1, from its top left) with a depth, turned about the neck.
vec3 stand(vec2 u,float d){float up=smoothstep(.93,.60,u.y);vec3 p=vec3((u.x-.46)*shape,.62-u.y,(d*1.6-.4-.35)*${UNIT});p.y-=.006*(1.-up)*(1.-sin(time*1.15));p.x*=1.+.005*(1.-up)*sin(time*1.15);
 float a=yaw*up,s=sin(a),c=cos(a);p.xz=vec2(p.x*c+p.z*s,p.z*c-p.x*s);a=pitch*up;s=sin(a);c=cos(a);p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c);a=roll*up;s=sin(a);c=cos(a);return vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z);}
vec4 place(vec3 p){float k=2.6/(2.6-p.z);return vec4((p.x+(.46-.5)*shape)*k*zoom*2./asp,(p.y-.12)*k*zoom*2.,0.,1.);}
float ripple(vec2 u){float d=min(length((u-eyeA)*vec2(shape,1.)),length((u-eyeB)*vec2(shape,1.)));return voice*pow(max(0.,sin(d*42.-time*8.)),3.)*exp(-d*3.2)+think*.8*pow(max(0.,sin(u.y*14.+time*3.)),10.);}
`;
  const SKIN_V = `attribute vec4 m;varying vec2 u;void main(){u=m.xy;vec3 p=stand(m.xy,m.z);p.y-=m.w*voice*.0075;gl_Position=place(p);}`;
  const SKIN_F = `varying vec2 u;uniform sampler2D picture,map;void main(){
 vec3 c=texture2D(picture,u).rgb;float e=texture2D(map,u).g,l=max(c.r,max(c.g,c.b));
 float d=min(length((u-eyeA)*vec2(shape,1.3)),length((u-eyeB)*vec2(shape,1.3))),near=exp(-d*d*42.);
 float grain=fract(sin(dot(floor(u*vec2(460.*shape,460.)),vec2(12.9898,78.233)))*43758.5453),alive=1.+.13*sin(time*(.8+2.2*grain)+grain*40.)*smoothstep(.75,.25,l);
 vec3 warm=vec3(1.,.72,.36),blue=vec3(.42,.68,1.);
 float room=1.-.85*smoothstep(.35,.95,l);c*=alive*(1.+(1.1*voice*near+1.2*ripple(u))*room);
 c=mix(c,l*mix(warm,vec3(1.,.95,.84),smoothstep(.55,1.,l)),gold*clamp(near*1.15,0.,1.)*.85);c=mix(c,l*mix(blue,vec3(.90,.97,1.),smoothstep(.6,1.,l)),min(1.,ear*1.1)*.75);
 c+=e*mix(vec3(.75,.88,1.),vec3(1.,.72,.34),gold)*(.42*voice+.14*ear);
 c=clamp(c*smoothstep(.72,1.,gather),0.,1.);gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}`;
  const DUST_V = `attribute vec4 q,w,k;varying vec3 col;void main(){
 vec2 u=q.xy;float g=smoothstep(k.x*.5,k.x*.5+.5,gather),kind=w.y,life=0.,light=w.x,size;
 vec3 p=stand(u,q.z);p.y-=q.w*voice*.0075;
 if(kind<.5){light*=(.24+.6*k.y*k.y)*(1.-.9*smoothstep(.35,.85,w.x));light*=(.4+.6*sin(time*(.7+2.*k.z)+k.w*40.))*step(.55,k.z);p.z+=.012*k.y*sin(time*.7+k.w*30.);size=1.5+1.2*k.y;light=mix(.34+.5*w.x,light,smoothstep(.75,1.,gather));light+=.5*ripple(u)*w.x;}
 else{life=fract(k.x+time*(.055+.075*k.y)*(1.+.8*voice));float far=(life-.5)*(kind<1.5?.10:.22);p.xy+=vec2(w.z*shape,-w.w)*far*(.6+k.z)+.012*vec2(sin(time*.9+k.w*30.),cos(time*.7+k.z*30.))*life;
  light*=min(1.,3.*min(life,1.-life))*(kind<1.5?1.9:1.1+.9*voice);size=(1.6+3.*w.x)*(.75+.5*k.z);}
 // Before and after, she is the globe of dust that JARVIS is at rest.
 float hy=1.-2.*k.y,r=.30*sqrt(1.-hy*hy),a=k.x*251.3+time*.2;vec3 home=vec3(cos(a)*r+.04*shape,hy*.30+.12,sin(a)*r);
 p=mix(home,p,g)+sin(g*3.1416)*.10*vec3(sin(k.z*40.+time),cos(k.w*30.-time*.7),.3);
 gl_Position=place(p);gl_PointSize=max(1.,H/900.*size*zoom*2.6/(2.6-p.z));
 vec3 cold=mix(vec3(.62,.78,1.),vec3(1.),w.x),dust=mix(vec3(1.,.66,.28),vec3(1.,.90,.70),k.w);float d=min(length((u-eyeA)*vec2(shape,1.)),length((u-eyeB)*vec2(shape,1.)));
 cold=mix(cold,vec3(1.,.80,.48),gold*exp(-d*d*30.));cold=mix(cold,vec3(.45,.72,1.),ear*.7);
 col=mix(dust*(.22+.5*k.z*k.z),cold*light,smoothstep(.2,.9,g))*smoothstep(0.,.06,gather);}`;
  const DUST_F = 'precision mediump float;varying vec3 col;void main(){float r=length(gl_PointCoord-.5);vec3 c=clamp(col*smoothstep(.5,.12,r),0.,1.);gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}';

  // The figure without the graphics chip: the picture itself, breathing, with her
  // light and sparks over it. Used when the chip gives back an empty picture.
  function simple(source, options) {
    const o = options || {}, W = Math.floor((source.naturalWidth || source.width) / 3), H = source.naturalHeight || source.height; if (!(W > 60 && H > 60)) return null;
    const h = Math.min(H, 850), w = Math.round(W * h / H), all = document.createElement('canvas'); all.width = w * 3; all.height = h; const a = all.getContext('2d', { willReadFrequently: true }); a.imageSmoothingQuality = 'high'; a.drawImage(source, 0, 0, W * 3, H, 0, 0, w * 3, h);
    const image = a.getImageData(0, 0, w * 3, h), grains = read(image.data, w, h, { grains: 7000, stream: 500 }); if (!grains) return null;
    const make = colour => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), out = x.createImageData(w, h); for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) { const i = (y * w * 3 + k) * 4, q = (y * w + k) * 4, l = Math.max(image.data[i], image.data[i + 1], image.data[i + 2]); if (!l) continue; for (let d = 0; d < 3; d++) out.data[q + d] = colour ? colour[d] : image.data[i + d] * 255 / l; out.data[q + 3] = l; } x.putImageData(out, 0, 0); return c; };
    const skin = make(null), blue = make([125, 185, 255]), s = start();
    function draw(ctx, zoom) {
      const cw = ctx.canvas.width, ch = ctx.canvas.height, t = s.time, tall = ch * zoom, wide = tall * w / h, cx = cw / 2 + (.46 - .5) * wide, cy = ch / 2 + .12 * tall, g = s.gather, solid = clamp((g - .72) / .28, 0, 1), breath = 1 + .004 * Math.sin(t * 1.15);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, cw, ch); ctx.save(); ctx.translate(cx, cy + .31 * tall); ctx.rotate(s.roll * 1.4); ctx.transform(breath, 0, s.yaw * .30, breath, 0, 0); ctx.translate(-.46 * wide, -.93 * tall); ctx.globalCompositeOperation = 'lighter';
      if (solid) {
        ctx.globalAlpha = solid; ctx.drawImage(skin, 0, 0, wide, tall); if (s.ear > .03) { ctx.globalAlpha = solid * s.ear * .55; ctx.drawImage(blue, 0, 0, wide, tall); }
        if (s.gold > .03) for (const e of grains.eyes) { const r = tall * (.10 + .05 * s.voice), x = e[0] * wide, y = e[1] * tall, f = ctx.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, 'rgba(255,176,84,.9)'); f.addColorStop(1, 'rgba(255,150,60,0)'); ctx.globalAlpha = solid * s.gold * (.22 + .38 * s.voice); ctx.fillStyle = f; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
      }
      const P = grains.place, S = grains.shade, K = grains.luck;
      for (let i = 0; i < grains.count; i++) {
        const j = i * 4, kind = S[j + 1]; if (kind < .5 && solid >= 1) continue; let x = P[j] * wide, y = P[j + 1] * tall, light = S[j];
        if (kind > .5) { const life = (K[j] + t * (.055 + .075 * K[j + 1])) % 1, far = (life - .5) * (kind < 1.5 ? .10 : .22) * (.6 + K[j + 2]) * tall; x += S[j + 2] * far; y += S[j + 3] * far; light *= Math.min(1, 3 * Math.min(life, 1 - life)) * 1.5; } else light = (.4 + .6 * light) * (1 - solid);
        const u = clamp((g - K[j] * .5) / .5, 0, 1), e = u * u * (3 - 2 * u); if (e < 1) { const hy = 1 - 2 * K[j + 1], r = .30 * tall * Math.sqrt(1 - hy * hy), b = K[j] * 251.3 + t * .2; x = x * e + (.5 * wide + Math.cos(b) * r) * (1 - e); y = y * e + (.5 - .30 * hy) * tall * (1 - e); light = light * e + .4 * (1 - e); }
        if (light < .05) continue; ctx.globalAlpha = Math.min(1, light * (kind < .5 ? 1.7 : 1)) * clamp(g * 14, 0, 1); ctx.fillStyle = e < .5 ? '#ffd592' : '#dcebff'; const z = Math.max(1, ch / 900 * (1.4 + 1.3 * K[j + 1])); ctx.fillRect(x, y, z, z);
      }
      ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    return { state: s, draw, grains, share() {}, step: (state, sound, dt, present) => move(s, state, sound, dt, present) };
  }

  // source: an image element of the file, already loaded. Returns null when it cannot be shown.
  function create(canvas, source, options) {
    const o = options || {}, W = Math.floor((source.naturalWidth || source.width) / 3), H = source.naturalHeight || source.height;
    if (!(W > 60 && H > 60)) return null;
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: o.keep === true });
    if (!gl) return null;
    const sheet = (part, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(source, part * W, 0, W, H, 0, 0, w, h); return c; };
    const h = Math.min(H, 850), w = Math.round(W * h / H), all = document.createElement('canvas'); all.width = w * 3; all.height = h;
    const a = all.getContext('2d', { willReadFrequently: true }); for (let i = 0; i < 3; i++) a.drawImage(sheet(i, w, h), i * w, 0);
    // The middle part of a prepared file is a map of depth, not a picture.
    const pixels = a.getImageData(0, 0, w * 3, h).data, grains = read(pixels, w, h, o); if (!grains) return null;
    const head = HEAD.replace('EYEA', grains.eyes[0].map(n => n.toFixed(4)).join(',')).replace('EYEB', grains.eyes[1].map(n => n.toFixed(4)).join(','));
    const NX = 110, NY = 155, mesh = new Float32Array(NX * NY * 4), index = new Uint16Array((NX - 1) * (NY - 1) * 6);
    for (let y = 0, i = 0; y < NY; y++) for (let x = 0; x < NX; x++, i += 4) { const u = x / (NX - 1), v = y / (NY - 1), m = (Math.min(h - 1, Math.round(v * h)) * w * 3 + w + Math.min(w - 1, Math.round(u * w))) * 4; mesh.set([u, v, pixels[m] / 255, pixels[m + 2] / 255], i); }
    for (let y = 0, i = 0; y < NY - 1; y++) for (let x = 0; x < NX - 1; x++, i += 6) { const p = y * NX + x; index.set([p, p + 1, p + NX, p + NX, p + 1, p + NX + 1], i); }
    let skin, dust, tall = 0, pictures = [];
    const program = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); const names = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name; names[k] = gl.getUniformLocation(p, k); } return { p, names, feeds: [] }; };
    const feed = (g, name, data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); g.feeds.push([gl.getAttribLocation(g.p, name), b]); };
    function texture(slot, part, tw, th) { gl.deleteTexture(pictures[slot]); pictures[slot] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, pictures[slot]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, sheet(part, tw, th)); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
    let elements = null;
    function build() {
      skin = program(head + SKIN_V, head + SKIN_F); feed(skin, 'm', mesh); elements = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      dust = program(head + DUST_V, DUST_F); feed(dust, 'q', grains.place); feed(dust, 'w', grains.shade); feed(dust, 'k', grains.luck); pictures = []; tall = 0;
    }
    try { build(); } catch (err) { console.warn('The figure cannot be drawn here:', err.message); return null; }
    const s = start(); let share = 1;
    function use(g, v) { gl.useProgram(g.p); for (const k in g.names) if (k === 'picture') gl.uniform1i(g.names[k], 0); else if (k === 'map') gl.uniform1i(g.names[k], 1); else gl.uniform1f(g.names[k], v[k] || 0); for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); for (const [at, b] of g.feeds) { if (at < 0) continue; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 0, 0); } }
    function draw(zoom) {
      if (gl.isContextLost()) return; const cw = canvas.width, ch = canvas.height, z = zoom || 1;
      // The picture is made exactly as tall as it is shown: its fine lines would shimmer otherwise.
      const want = Math.min(H, Math.max(200, Math.round(ch * z / 40) * 40)); if (want !== tall) { tall = want; texture(0, 0, Math.round(W * want / H), want); texture(1, 1, Math.round(W * 400 / H), 400); }
      gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      const v = Object.assign({}, s, { asp: cw / ch, shape: W / H, zoom: z, H: ch });
      if (s.gather > .72) { use(skin, v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements); gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0); }
      use(dust, v); const loose = grains.count - (o.grains || GRAINS); gl.drawArrays(gl.POINTS, 0, Math.floor((o.grains || GRAINS) * share)); gl.drawArrays(gl.POINTS, o.grains || GRAINS, loose);
    }
    return { state: s, draw, grains, share: n => { share = clamp(n, .1, 1); }, size: (cw, ch) => { if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } }, step: (state, sound, dt, present) => move(s, state, sound, dt, present), rebuild: build, gl };
  }
  // "Modo humanoide", "humanoid mode off": 'on', 'off' or null for ordinary talk.
  function asks(text, isOn) {
    const t = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^(?:(?:hey|ok|jarvis|please|por favor|agora|now|quero|pode|you can|can you|i want) )+/, '').replace(/(?: (?:jarvis|please|por favor|sir|agora|now))+$/, '');
    const NAME = '(?:(?:the|a|o|no|do|de|to|in|your|seu|sua) )*(?:(?:modo|mode|forma|form|versao) )?(?:humanoide?|humana)(?: (?:mode|form|modo))?';
    if (new RegExp('^(?:(?:exit|leave|close|end|stop|turn off|deactivate|hide|sai|sair|fecha|fechar|desliga|desligar|desativa|desative|desativar|encerra|encerrar|esconde) )' + NAME + '$|^' + NAME + ' (?:off|desligado)$').test(t)) return 'off';
    if (new RegExp('^(?:(?:enter|start|open|show|show me|activate|turn on|switch to|go|ativa|ative|ativar|liga|ligue|ligar|entra|entrar|abre|abra|abrir|mostra|mostre|mostrar|vira|vire|muda para|mude para|usa|use) )?' + NAME + '(?: on| ligado)?$').test(t) && /human(?:oide?|a) mod|mod[eo] human|humanoid|form[a]? human|human form/.test(t)) return 'on';
    if (isOn && /^(?:(?:go )?back to (?:the )?(?:stardust|normal)|volta(?:r)? (?:ao normal|para (?:a )?poeira(?: de estrelas)?))$/.test(t)) return 'off';
    return null;
  }
  const api = { GRAINS, asks, read, start, move, simple, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisFigure = api;
})(typeof window !== 'undefined' ? window : globalThis);
