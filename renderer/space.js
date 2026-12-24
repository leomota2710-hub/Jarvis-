// Space behind JARVIS on the home screen. Drawn once for the size of the
// window and then left alone: no loop, so it costs nothing while he works.
(function(global){
'use strict';
const TAU=Math.PI*2,SCENES=['orbit','galaxy','moon'];
const scene=v=>SCENES.includes(v)?v:SCENES[0];
// The same sky every time: positions come from a fixed sequence.
function sequence(seed){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
const INK=['#ffffff','#dbe8ff','#b9d0ff','#fff0dc'];
function stars(c,w,h,count,next,floor=h){
 for(let i=0;i<count;i++){
  const x=next()*w,y=next()*h,m=Math.pow(next(),7),r=.35+m*1.25;if(y>floor)continue;
  c.globalAlpha=.16+.5*next()*next()+m*.4;c.fillStyle=INK[Math.floor(next()*INK.length)];
  c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
  if(m>.86){const g=c.createRadialGradient(x,y,0,x,y,7);g.addColorStop(0,'rgba(190,215,255,.5)');g.addColorStop(.25,'rgba(190,215,255,.12)');g.addColorStop(1,'rgba(190,215,255,0)');c.globalAlpha=1;c.fillStyle=g;c.fillRect(x-7,y-7,14,14);}
 }
 c.globalAlpha=1;
}
// The night side of a planet, with the first light along its edge.
function orbit(c,w,h,next){
 const R=Math.max(w*1.15,h*1.5),cx=w*.5,cy=h*.79+R,sun=w*.72;
 stars(c,w,h,Math.round(w*h/2300),next,h*.86);
 const air=c.createRadialGradient(cx,cy,R*.985,cx,cy,R*1.075);
 air.addColorStop(0,'rgba(60,130,235,0)');air.addColorStop(.166,'rgba(96,165,255,.5)');air.addColorStop(.3,'rgba(48,110,220,.17)');air.addColorStop(1,'rgba(20,50,120,0)');
 c.fillStyle=air;c.fillRect(0,0,w,h);
 const ground=c.createRadialGradient(cx,cy,R*.86,cx,cy,R);
 ground.addColorStop(0,'#010204');ground.addColorStop(.8,'#03070f');ground.addColorStop(1,'#0a1a33');
 c.fillStyle=ground;c.beginPath();c.arc(cx,cy,R,0,TAU);c.fill();
 // Clouds and lights far below, pressed flat towards the edge.
 c.save();c.beginPath();c.arc(cx,cy,R,0,TAU);c.clip();
 for(let i=0;i<110;i++){const x=next()*w,d=Math.pow(next(),1.7)*h*.2+3,y=cy-Math.sqrt(R*R-(x-cx)**2)+d,l=20+next()*120;
  c.globalAlpha=.025+.05*next();c.fillStyle='#7fb0f0';c.beginPath();c.ellipse(x,y,l,1+d*.045,(x-cx)/R,0,TAU);c.fill();}
 for(let i=0;i<26;i++){const x=next()*w,d=12+next()*h*.18,y=cy-Math.sqrt(R*R-(x-cx)**2)+d;
  for(let k=0;k<16;k++){c.globalAlpha=.12+.45*next();c.fillStyle='#d9e6ff';c.fillRect(x+(next()-.5)*(26+d*.5),y+(next()-.5)*(3+d*.09),.9,.9);}}
 c.restore();c.globalAlpha=1;
 // The edge is brightest where the sun is about to rise.
 const edge=c.createLinearGradient(0,0,w,0);edge.addColorStop(0,'rgba(90,150,240,.12)');edge.addColorStop(.45,'rgba(130,185,255,.5)');edge.addColorStop(.72,'rgba(240,248,255,1)');edge.addColorStop(1,'rgba(110,170,250,.28)');
 c.strokeStyle=edge;c.lineWidth=1.6;c.beginPath();c.arc(cx,cy,R,Math.PI,TAU);c.stroke();
 const sy=cy-Math.sqrt(R*R-(sun-cx)**2);c.save();c.translate(sun,sy);c.rotate((sun-cx)/R);c.scale(1,.2);
 const glow=c.createRadialGradient(0,0,0,0,0,w*.3);glow.addColorStop(0,'rgba(225,240,255,.8)');glow.addColorStop(.12,'rgba(150,200,255,.36)');glow.addColorStop(1,'rgba(70,130,240,0)');
 c.fillStyle=glow;c.fillRect(-w*.3,-w*.3,w*.6,w*.6);c.restore();
}
function galaxy(c,w,h,next){
 stars(c,w,h,Math.round(w*h/1900),next);
 const len=Math.hypot(w,h),wide=h*.17,bell=()=>(next()+next()+next()-1.5)/1.5;
 c.save();c.translate(w*.5,h*.52);c.rotate(-.5);
 for(let i=0;i<90;i++){const x=(next()-.5)*len,y=bell()*wide*.7,r=wide*(.35+next()*.7),g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,['rgba(96,130,205,.05)','rgba(130,110,190,.04)','rgba(170,190,230,.045)'][i%3]);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
 for(let i=0;i<Math.round(w*h/260);i++){const x=(next()-.5)*len,y=bell()*wide;c.globalAlpha=.1+.38*next()*next();c.fillStyle=INK[i%4];const r=.5+.6*next();c.fillRect(x,y,r,r);}
 c.globalAlpha=1;
 for(let i=0;i<70;i++){const x=(next()-.5)*len,y=Math.sin(x*.006)*wide*.16+bell()*wide*.22,r=wide*(.12+next()*.3),g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba(2,3,7,.34)');g.addColorStop(1,'rgba(2,3,7,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
 c.restore();
}
function moon(c,w,h,next){
 stars(c,w,h,Math.round(w*h/2300),next,h*.84);
 // The Earth, small and far, lit from the left.
 const ex=w*.86,ey=h*.2,er=Math.min(w,h)*.045,halo=c.createRadialGradient(ex,ey,er*.9,ex,ey,er*2.4);
 halo.addColorStop(0,'rgba(90,150,245,.3)');halo.addColorStop(1,'rgba(90,150,245,0)');c.fillStyle=halo;c.fillRect(ex-er*3,ey-er*3,er*6,er*6);
 c.save();c.beginPath();c.arc(ex,ey,er,0,TAU);c.clip();
 const sea=c.createLinearGradient(ex-er,ey,ex+er*.6,ey);sea.addColorStop(0,'#8fc2ff');sea.addColorStop(.45,'#2a62b8');sea.addColorStop(1,'#030812');c.fillStyle=sea;c.fillRect(ex-er,ey-er,er*2,er*2);
 for(let i=0;i<14;i++){c.globalAlpha=.4*next();c.fillStyle='#fff';c.beginPath();c.ellipse(ex-er*.5+(next()-.5)*er*1.2,ey+(next()-.5)*er*1.7,er*(.15+.35*next()),er*.06,-.3,0,TAU);c.fill();}
 c.restore();c.globalAlpha=1;
 const phase=next()*9,top=x=>h*.82+h*.03*Math.sin(x/w*4.2+phase)+h*.012*Math.sin(x/w*13+phase*2)+h*.004*Math.sin(x/w*47);
 c.beginPath();c.moveTo(0,h);for(let x=0;x<=w+4;x+=4)c.lineTo(x,top(x));c.lineTo(w,h);c.closePath();
 const soil=c.createLinearGradient(0,h*.79,0,h);soil.addColorStop(0,'#59606c');soil.addColorStop(.2,'#2c313a');soil.addColorStop(1,'#0b0d11');c.fillStyle=soil;c.fill();c.save();c.clip();
 for(let i=0;i<150;i++){const d=Math.pow(next(),1.5),x=next()*w,y=top(x)+4+d*h*.2,r=(2+d*46)*(.3+next()*.7),flat=.16+d*.16;
  c.globalAlpha=.5;c.fillStyle='rgba(5,7,10,.75)';c.beginPath();c.ellipse(x,y,r,r*flat,0,0,TAU);c.fill();
  c.strokeStyle='rgba(168,178,196,.55)';c.lineWidth=1;c.beginPath();c.ellipse(x,y,r,r*flat,0,.1*Math.PI,.8*Math.PI);c.stroke();}
 for(let i=0;i<w*2;i++){const x=next()*w,d=next();c.globalAlpha=.16*next();c.fillStyle=next()>.5?'#c4ccd9':'#000';c.fillRect(x,top(x)+d*h*.2,1.2,.8);}
 c.restore();c.globalAlpha=1;
}
function draw(c,w,h,name){
 c.globalAlpha=1;c.fillStyle='#010206';c.fillRect(0,0,w,h);
 ({orbit,galaxy,moon})[scene(name)](c,w,h,sequence(20261224));
}
let canvas=null,current=SCENES[0],timer=0;
function render(){
 if(!canvas||!canvas.isConnected)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const k=Math.min(2,global.devicePixelRatio||1),key=[w,h,k,current].join();if(canvas.dataset.drawn===key)return;
 const c=canvas.getContext('2d');if(!c)return;
 canvas.width=Math.round(w*k);canvas.height=Math.round(h*k);c.setTransform(k,0,0,k,0,0);draw(c,w,h,current);canvas.dataset.drawn=key;
}
function mount(node,name){
 canvas=node;current=scene(name);render();
 new global.ResizeObserver(()=>{clearTimeout(timer);timer=setTimeout(render,120);}).observe(node);
}
function show(name){current=scene(name);render();}
const api={SCENES,scene,draw,mount,show};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
global.JarvisSpace=api;
})(typeof window!=='undefined'?window:globalThis);
