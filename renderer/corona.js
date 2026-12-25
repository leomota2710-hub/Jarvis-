// JARVIS on the stage: a total eclipse. The dark disc is him, the gold light
// around it is his voice, and the blue light that falls on the disc is the voice
// of the person in front of him. Drawn by the graphics chip in one small pass.
// step(), bandsFrom() and quality() are pure; create() owns the canvas.
(function (global) {
  'use strict';
  const BANDS = 8;
  // What each state asks of the light. swell: how far the corona reaches; turn:
  // how fast it streams; swirl: thinking bends the rays; bead: a point of sun on the edge.
  const POSE = {
    asleep:    { open: 0,  swell: .10, turn: .25, swirl: 0,  bead: 0, face: 0 },
    idle:      { open: 1,  swell: .62, turn: .6,  swirl: 0,  bead: 0, face: .12 },
    listening: { open: .8, swell: .3, turn: .4,  swirl: 0,  bead: 0, face: .5 },
    thinking:  { open: .9, swell: .46, turn: 1.1, swirl: 1,  bead: 1, face: .1 },
    speaking:  { open: 1,  swell: .66, turn: 1,   swirl: 0,  bead: 0, face: .08 },
    error:     { open: .4, swell: .16, turn: .2,  swirl: 0,  bead: 0, face: 0 }
  };
  const pose = state => POSE[state] || POSE.idle;
  const start = () => ({ open: 0, swell: .1, turn: .25, swirl: 0, bead: 0, face: 0, time: 0, angle: .9, voice: 0, ear: 0, flash: 0, bands: new Float32Array(BANDS) });
  const ease = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  // One step of time. sound: {voice, ear, bands}, all 0 to 1. The light rises
  // quickly with a syllable and falls slowly, as light does.
  function step(s, state, sound, dt) {
    dt = Math.min(.1, Math.max(0, dt)); const to = pose(state), v = sound || {};
    if (to.open > .5 && s.open < .06 && !s.waking) { s.waking = true; s.flash = 1; }
    if (to.open < .1) s.waking = false;
    for (const k of ['open', 'swell', 'turn', 'swirl', 'bead', 'face']) s[k] = ease(s[k], to[k], k === 'open' ? 1.5 : 2.6, dt);
    const voice = state === 'speaking' ? v.voice || 0 : 0, ear = state === 'listening' ? v.ear || 0 : 0;
    s.voice = ease(s.voice, voice, voice > s.voice ? 16 : 5, dt); s.ear = ease(s.ear, ear, ear > s.ear ? 14 : 4, dt);
    for (let i = 0; i < BANDS; i++) { const b = state === 'speaking' && v.bands ? v.bands[i] || 0 : 0; s.bands[i] = ease(s.bands[i], b, b > s.bands[i] ? 18 : 5.5, dt); }
    s.flash = ease(s.flash, 0, 1.15, dt); s.time += dt * s.turn; s.angle -= dt * (.35 + 1.5 * s.swirl);
    return s;
  }
  // The spectrum of a voice in a few bands of equal weight to the ear.
  function bandsFrom(data, rate, size) {
    const out = new Float32Array(BANDS), hz = rate / size; let sum = 0;
    for (let i = 0; i < BANDS; i++) {
      const a = Math.max(1, Math.floor(110 * Math.pow(52, i / BANDS) / hz)), b = Math.max(a + 1, Math.floor(110 * Math.pow(52, (i + 1) / BANDS) / hz)); let m = 0;
      for (let k = a; k < b && k < data.length; k++) m = Math.max(m, data[k]);
      out[i] = Math.min(1, Math.pow(m / 255, 2.2) * (1 + i * .12)); sum += out[i];
    }
    return { bands: out, level: Math.min(1, sum / BANDS * 1.7) };
  }
  // Pixels and pictures a second by the performance chosen in Settings.
  const quality = (mode, busy) => mode === 'eco' ? { scale: .4, fps: busy ? 15 : 5 } : mode === 'cinematic' ? { scale: .85, fps: busy ? 40 : 24 } : { scale: .6, fps: busy ? 30 : 15 };

  const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAGMENT = `precision highp float;
uniform vec2 size,centre;uniform float radius,T,open,swell,swirl,bead,face,angle,voice,ear,flash,seed;uniform float band[${BANDS}];
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
// Bowls with one lit wall: the light comes from below, from the person watching.
float crater(vec2 p){vec2 i=floor(p),f=fract(p);float v=0.;
 for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){vec2 c=vec2(float(a),float(b)),k=h2(i+c),o=c+k*.8+.1-f;float m=.14+.30*k.x*k.y,e=length(o)/m;
  v+=(smoothstep(1.35,1.,e)*smoothstep(.55,1.,e)*.5*(1.+1.4*o.y/m/1.2)-smoothstep(1.,.2,e)*(.22-.30*o.y/m))*step(.35,k.y);}return v;}
float voiceAt(vec2 d){float u=(1.-abs(atan(d.x,-d.y))/3.14159265)*${BANDS - 1}.;float v=0.;
 for(int i=0;i<${BANDS};i++)v+=band[i]*max(0.,1.-abs(u-float(i)));return v;}
void main(){
 vec2 p=(gl_FragCoord.xy-centre)/radius;float r=length(p);vec2 d=p/max(r,.0001);
 vec3 col=vec3(0.);float alpha=0.,px=1.5/radius;
 float x=max(r-1.,0.),edge=smoothstep(1.-px,1.+px,r);
 vec2 sun=vec2(cos(angle),sin(angle));float near=dot(d,sun);
 if(r>.985){
  float w=swirl*(1.1*x+.25*sin(T*.7)),c=cos(w),s=sin(w);vec2 q=mat2(c,-s,s,c)*d;
  float low=n(vec3(q*1.25+3.,T*.10)),mid=n(vec3(q*3.4+9.,T*.16)),v=voiceAt(d);
  float reach=swell*(.12+2.1*low*low*low*(.5+1.1*mid)+.25*mid)+.50*v*(.40+.80*mid)+.05;
  float ray=n(vec3(q*8.,x*.9-T*.32)),fine=n(vec3(q*27.,x*1.5-T*.45));
  float strand=(.30+.95*ray*ray)*(.62+.62*fine);
  float outer=exp(-x/max(reach,.02))*smoothstep(3.1,1.,x)*strand*(.85+.9*v),halo=.20*(swell+.35*voice)/(1.+5.*x*x+3.5*x)*smoothstep(2.9,.6,x);
  float rim=exp(-x*(26.-9.*voice))*(.75+.8*voice+.35*mid);
  float dawn=mix(pow(max(0.,near),18.)*1.2,1.,smoothstep(.05,.8,open));
  float I=(outer*1.25+halo+rim)*dawn*smoothstep(0.,.5,open+.35*pow(max(0.,near),6.)*step(.001,open));
  col=vec3(1.,.55,.20)*I*.62+vec3(1.,.80,.50)*I*I*.62+vec3(1.,.95,.84)*rim*dawn*open*.75;
  // Drops of fire that stand on the edge.
  float fire=smoothstep(.60,.86,n(vec3(d*5.5+20.,T*.12)))*exp(-x*13.)*smoothstep(.25,.7,n(vec3(d*17.,x*9.-T*.4)));
  col+=vec3(1.,.38,.14)*fire*open*.9;
  col*=edge;
 }
 if(r<1.01){
  // The face: a dark world, lit from the front by whoever speaks to him.
  float z=sqrt(max(0.,1.-r*r));vec3 g=vec3(p,z);
  float light=face*.10+ear*.95;
  if(light>.004){
   // Pressed flat from the pole, so craters shorten towards the edge as on a real globe.
   vec2 f=g.xy/(1.+z)*1.7+vec2(T*.004,0.);float relief=.30*crater(f*2.1+2.)+.20*crater(f*4.7+4.)+.75*(n(g*9.)-n(g*9.+vec3(0.,.4,0.)))+.5*(n(g*23.)-n(g*23.+vec3(0.,.4,0.)));
   float sea=smoothstep(.36,.66,n(g*2.1+4.)*.7+n(g*5.3+1.)*.3),grain=n(g*38.);
   float lit=pow(max(0.,dot(g,normalize(vec3(.12,-.80,.58)))),1.25);
   vec3 blue=mix(vec3(.09,.19,.42),vec3(.52,.72,1.),sea*.72+.16*grain);
   col+=blue*lit*light*max(0.,.66+.9*relief+.2*(grain-.5))*(1.-edge);
   col+=vec3(.45,.68,1.)*pow(1.-z,3.)*max(0.,-p.y)*(ear*.8+face*.1)*(1.-edge);
  }
  alpha=1.-edge;
 }
 // The diamond: the first light when he wakes, a bead that runs while he thinks.
 float power=flash*flash*2.4+bead*.42;
 if(power>.002){vec2 o=p-sun*1.004;float e=length(o);
  col+=vec3(1.,.90,.72)*power*(.020/(e*e+.012)+.10*exp(-e*3.2))*smoothstep(3.2,.4,e);
 }
 col=1.-exp(-col*1.35);
 col+=(h(vec3(gl_FragCoord.xy,seed))-.5)/170.*smoothstep(0.,.012,max(col.r,col.b));
 gl_FragColor=vec4(max(col,0.),alpha);
}`;

  function create(canvas, options) {
    const o = options || {}, gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: o.keep === true });
    if (!gl) return null;
    let at = null;
    function build() {
      const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const prog = gl.createProgram(); gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAGMENT)); gl.linkProgram(prog); gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
      at = {}; for (const k of ['size', 'centre', 'radius', 'T', 'open', 'swell', 'swirl', 'bead', 'face', 'angle', 'voice', 'ear', 'flash', 'seed', 'band']) at[k] = gl.getUniformLocation(prog, k);
    }
    try { build(); } catch (err) { console.warn('The eclipse cannot be drawn here:', err.message); return null; }
    const s = start(); let place = { x: .5, y: .44, r: .225 }, scale = 1;
    function size(w, h, k) { scale = k; canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k)); }
    function draw() {
      if (!at || gl.isContextLost()) return;
      const w = canvas.width, h = canvas.height; gl.viewport(0, 0, w, h);
      gl.uniform2f(at.size, w, h); gl.uniform2f(at.centre, w * place.x, h * (1 - place.y)); gl.uniform1f(at.radius, h * place.r);
      gl.uniform1f(at.T, s.time); gl.uniform1f(at.seed, s.time % 7);
      for (const k of ['open', 'swell', 'swirl', 'bead', 'face', 'angle', 'voice', 'ear', 'flash']) gl.uniform1f(at[k], s[k]);
      gl.uniform1fv(at.band, s.bands); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return { state: s, size, draw, place: p => { place = Object.assign(place, p); }, get at() { return place; }, step: (state, sound, dt) => step(s, state, sound, dt), rebuild: build, gl };
  }
  const api = { BANDS, POSE, pose, start, step, bandsFrom, quality, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisCorona = api;
})(typeof window !== 'undefined' ? window : globalThis);
