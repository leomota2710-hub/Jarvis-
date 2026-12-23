// v0.28: original procedural visual language. No external assets or data.
// Decorative particles never count as memories; note markers use verified notes.
(function(global){
'use strict';
const TAU=Math.PI*2,W=800,H=500;
const rand=i=>{const x=Math.sin(21+i*12.9898)*43758.5453;return x-Math.floor(x)};
const kinds=['neural','health','finance','globe','memory'];
function topic(text){
 const s=String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 if(/\b(garmin|health|saude|treino|training|ironman|corrida|running|alpine|sono|sleep|hrv|triathlon)\b/.test(s))return 'health';
 if(/\b(financas?|finance|financial|money|dinheiro|poupanca|savings|budget|mercados?|markets?)\b/.test(s))return 'finance';
 if(/\b(news|noticias?|world|mundo|global|geopolitica)\b/.test(s))return 'globe';
 if(/\b(memory|memoria|memorias|obsidian|vault|notas?)\b/.test(s))return 'memory';
 return 'neural';
}
function point(i,t,mode){
 const a=rand(i*7+1)*TAU+t*(.15+rand(i*7+4)*.14),b=rand(i*7+2)*2-1,r=.2+.8*Math.pow(rand(i*7+3),.42),f=Math.sqrt(1-b*b);
 let x,y,z;
 if(mode==='globe'){x=Math.cos(a)*f;z=Math.sin(a)*f;y=b;}
 else if(mode==='health'){x=b*1.35;y=.48-(.98*Math.exp(-Math.pow((b+.12)*3.2,2))+.43*Math.exp(-Math.pow((b-.43)*4.5,2)))*(.4+r*.65)+.08*Math.sin(b*23+a);z=rand(i+44)-.5;}
 else if(mode==='finance'){x=b*1.4;y=.27-.65*(b+1)/2+.14*Math.sin(b*13)+.10*Math.sin(b*22)+.12*(r-.5)+.018*Math.sin(a);z=rand(i+44)-.5;}
 else{const side=i%2?-1:1,twist=a+.55*Math.sin(b*5+t*.4);x=side*.39+Math.cos(twist)*f*r*.72;y=b*r*.99+.1*Math.sin(a*3+b*4);z=Math.sin(twist)*f*r;if(i%11===0){x*=1.33;y*=1.22}}
 const perspective=.85+.15*z;return {x:400+x*255*perspective,y:245+y*205*perspective,z,opacity:.10+rand(i+120)*.68,size:.45+rand(i+22)*.95};
}
function dot(c,x,y,r,color,alpha){c.globalAlpha=alpha;c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.globalAlpha=1;}
function link(c,a,b,color,alpha){c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=.65;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();c.globalAlpha=1;}

// A volumetric neural sculpture: irregular paired clouds, flowing cortical
// filaments, a soft central seam and moving signal junctions. No literal anatomy.
const strands=Array.from({length:76},(_,i)=>({side:i%2?1:-1,lat:rand(i*19+3)*1.94-.97,phase:rand(i*17+2)*TAU,bend:rand(i+74),size:rand(i+31),seed:i}));
const dust=Array.from({length:1100},(_,i)=>({side:i%2?1:-1,a:rand(i*11+2)*TAU,b:rand(i*11+3)*2-1,r:.64+.36*rand(i*11+4),light:rand(i*11+5),size:rand(i*11+6)}));
function sculpturePoint(side,a,b,r,t){
 const wave=1+.09*Math.sin(a*5+b*6+t*.36)+.045*Math.cos(a*9-b*4),f=Math.sqrt(Math.max(0,1-b*b)),z=Math.sin(a)*f*r;
 const x=side*137+(Math.cos(a)*f*r*161*wave)+side*12*Math.sin(b*5+a*2);
 const y=b*r*181*wave+15*Math.sin(a*2+b*4);
 const tilt=.12*Math.sin(t*.14),perspective=.88+.16*z;
 return {x:400+(x*Math.cos(tilt)-y*Math.sin(tilt))*perspective,y:245+(x*Math.sin(tilt)+y*Math.cos(tilt))*perspective,z};
}
function filament(s,u,t){
 const a=s.phase+u*TAU*(.7+s.bend*.72)+t*(.09+s.size*.10),
 b=Math.max(-.99,Math.min(.99,s.lat*.62+.48*Math.sin(u*TAU*(.7+s.size*.55)+s.phase)+.10*Math.sin(u*TAU*3+s.seed)));
 return sculpturePoint(s.side,a,b,.85+.14*s.size,t);
}
function sculpture(c,t,active=false,appearance=1){
 c.clearRect(0,0,W,H);
 // Low cost diffuse ambient light, no shadowBlur or per-pixel processing.
 const g=c.createRadialGradient(400,245,30,400,245,340);
 g.addColorStop(0,'rgba(118,77,25,.07)');g.addColorStop(.55,'rgba(124,76,23,.045)');g.addColorStop(1,'rgba(0,0,0,0)');
 c.fillStyle=g;c.fillRect(0,0,W,H);
 const energy=(active?1.22:1)*appearance;
 for(const d of dust){
  const p=sculpturePoint(d.side,d.a+t*(.07+d.light*.13),d.b,d.r,t);
  const a=(.16+.68*d.light)*(.80+.20*p.z)*energy;
  dot(c,p.x,p.y,.45+d.size*.95,d.light>.83?'#fff3d4':'#d6a86a',Math.min(1,a));
 }
 for(const s of strands){
  c.beginPath();let previous=null;
  for(let k=0;k<=52;k++){let p=filament(s,k/52,t);if(previous===null)c.moveTo(p.x,p.y);else c.quadraticCurveTo(previous.x,previous.y,(p.x+previous.x)/2,(p.y+previous.y)/2);previous=p;}
  c.globalAlpha=(.08+s.size*.24)*energy;c.strokeStyle=s.size>.72?'#f4d293':'#b28a52';c.lineWidth=.55+s.size*.7;c.stroke();c.globalAlpha=1;
  if(s.seed%2===0){const u=(t*.075+s.phase/TAU)%1,p=filament(s,u,t);dot(c,p.x,p.y,3.8,'#e1ae65',.13*appearance);dot(c,p.x,p.y,1.9,'#e1ae65',.45*appearance);dot(c,p.x,p.y,.85,'#fff5d5',.95*appearance);}
 }
 // Sparse cross-hemisphere bundles, curved rather than mechanical straight lines.
 for(let i=0;i<13;i++){const y=245+(i-6)*16+11*Math.sin(t*.44+i),p={x:296+22*Math.sin(i*1.6),y},q={x:504+19*Math.cos(i*1.3),y:y+23*Math.sin(i*2)};
 c.beginPath();c.moveTo(p.x,p.y);c.bezierCurveTo(365,p.y-40*Math.sin(i),435,q.y+32*Math.cos(i),q.x,q.y);
 c.strokeStyle='#e2bc7d';c.lineWidth=.6;c.globalAlpha=(.075+.055*Math.sin(i+t*.45)**2)*appearance;c.stroke();c.globalAlpha=1;}
}
function homeNotes(c,t,data){
 for(let i=0;i<data.nodes.length;i++){const n=data.nodes[i],a=i*2.399963+t*(.09+n.category*.009),r=245+rand(i+910)*72;
 const x=400+Math.cos(a)*r,y=245+Math.sin(a)*r*.60;dot(c,x,y,2.1,'#a9834d',.25);dot(c,x,y,1.05,'#fff0c8',.8);}
}

function paint(c,t,mode='neural',gold=true,active=false){
 if(gold&&(mode==='neural'||mode==='memory'))return sculpture(c,t,active);
 c.clearRect(0,0,W,H);const color=gold?'#d8b16c':'#d7d7d7',highlight=gold?'#fff1c8':'#fff';const nodes=[];
 for(let i=0;i<1000;i++){const p=point(i,t,mode);dot(c,p.x,p.y,p.size*(active?1.13:1),i%19===0?highlight:color,p.opacity);if(i%15===0)nodes.push(p);}
 if(mode==='neural'||mode==='memory'||mode==='globe')for(let i=0;i<nodes.length;i++){let count=0;for(let j=i+1;j<nodes.length&&count<3;j++){const a=nodes[i],b=nodes[j],d=Math.hypot(a.x-b.x,a.y-b.y);if(d<65){link(c,a,b,color,.16*(1-d/65));count++;}}}
}
function notePoint(n,t=0){const area=n.category%3,side=n.category<3?-1:1,a=n.index*2.399963+n.category*.75+t*.12,r=22+36*rand(n.index*13+n.category*89);return{x:400+side*(95+Math.cos(a)*r),y:250+(area-1)*100+Math.sin(a)*r,category:n.category,index:n.index};}
function notes(c,t,data,gold=false){const color=gold?'#fff1c8':'#fff',p=data.nodes.map(n=>notePoint(n,t));for(let i=0;i<p.length;i++){let a=p[i],best=null,dist=Infinity;for(let j=0;j<i;j++){let b=p[j],d=Math.hypot(a.x-b.x,a.y-b.y);if(a.category===b.category&&d<dist){best=b;dist=d;}}if(best)link(c,a,best,color,.4);dot(c,a.x,a.y,3.3+Math.sin(t*2+i)*.6,color,.94);}return p;}
// A single original activation sequence; the settled sculpture is the same as Home.
const WAKE_MS=4200;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
function wake(c,progress,t){
 const p=clamp(progress);
 if(p>=1){sculpture(c,t,true);return;}
 const assemble=smooth((p-.08)/.69);
 sculpture(c,t,false,smooth((p-.18)/.63));
 const fade=1-smooth((p-.73)/.27);
 for(let i=0;i<420;i++){
  const d=dust[i],target=sculpturePoint(d.side,d.a+t*.12,d.b,d.r,t);
  const a=rand(i+110)*TAU+(1-assemble)*2.7,r=240+rand(i+230)*205;
  const x=400+Math.cos(a)*r*(1-assemble)+ (target.x-400)*assemble;
  const y=245+Math.sin(a)*r*.58*(1-assemble)+(target.y-245)*assemble;
  dot(c,x,y,.55+d.size*1.35,d.light>.72?'#fff5db':'#c6a066',fade*(.2+.65*d.light));
  if(i%7===0&&assemble<.97)link(c,{x,y},{x:x+Math.sin(a)*12*(1-assemble),y:y-Math.cos(a)*8*(1-assemble)},'#c6a066',.22*fade);
 }
 const ring=smooth((p-.64)/.36),alpha=Math.sin(ring*Math.PI)*.24;
 if(alpha>0){c.beginPath();c.ellipse(400,245,80+270*ring,50+145*ring,-.09,0,TAU);c.strokeStyle='#e7c68b';c.lineWidth=1.1;c.globalAlpha=alpha;c.stroke();c.globalAlpha=1;}
}
// Original alpine relief: not a real elevation map. Fixed geometry, moving
// contour scan and wind; precomputed surface avoids expensive frame noise.
function terrainHeight(x,z){
 const summit=1.05*Math.exp(-Math.abs(x+.12)*7.4-Math.abs(z+.22)*2.7);
 const massif=.61*Math.exp(-((x+.10)**2*10+(z+.19)**2*3.2));
 const east=.57*Math.exp(-((x-.37)**2*25+(z+.33)**2*5));
 const west=.47*Math.exp(-((x+.64)**2*31+(z+.05)**2*5));
 const ridges=.06*Math.sin(x*31+z*13)+.043*Math.cos(x*47-z*18)+.035*Math.sin(x*19-z*29);
 return Math.max(0,(summit+massif+east+west)*.72+ridges*Math.min(1,(massif+east+west)*2));
}
const terrain=Array.from({length:43},(_,j)=>Array.from({length:85},(_,i)=>{
 const x=i/84*2-1,z=j/42*2-1;return{x,z,y:terrainHeight(x,z)};
}));
function mountain(c,t,w=600,h=240){
 c.clearRect(0,0,w,h);c.fillStyle='#050505';c.fillRect(0,0,w,h);
 const glow=c.createRadialGradient(w*.49,h*.46,0,w*.49,h*.46,w*.44);
 glow.addColorStop(0,'#1c1c1c');glow.addColorStop(1,'#050505');c.fillStyle=glow;c.fillRect(0,0,w,h);
 const project=p=>({x:w*.50+(p.x+p.z*.22)*w*.36,y:h*.74+p.z*h*.105-p.y*h*.51});
 const grid=terrain.map(row=>row.map(project));
 // Occlude the back rows with each foreground surface strip.
 for(let j=1;j<grid.length;j++){
  const a=grid[j-1],b=grid[j];
  c.beginPath();c.moveTo(a[0].x,a[0].y);for(const q of a)c.lineTo(q.x,q.y);
  for(let i=b.length-1;i>=0;i--)c.lineTo(b[i].x,b[i].y);c.closePath();
  c.fillStyle=j%3===0?'#111111':'#0b0b0b';c.fill();
  // Crisp contour ribbon, brighter at the mountain ridges.
  c.beginPath();for(let i=0;i<b.length;i++){const q=b[i];if(i===0)c.moveTo(q.x,q.y);else c.lineTo(q.x,q.y);}
  const scan=Math.exp(-((j/42-(.5+.5*Math.sin(t*.65)))**2)*105);
  c.strokeStyle='#eeeeee';c.globalAlpha=.42+scan*.45;c.lineWidth=.8;c.stroke();c.globalAlpha=1;
  for(let i=1;i<b.length;i+=2){
    const q=b[i],r=a[i],height=terrain[j][i].y;
    link(c,q,r,'#d9d9d9',.23+scan*.19+height*.18);
    if(height>.09){const light=Math.min(.93,.22+height*.38+scan*.30);
      dot(c,q.x,q.y,.37+height*.35,'#f4f4f4',light);
      for(let k=0;k<2;k++){
        const seed=j*173+i*5+k,u=rand(seed+777),v=rand(seed+878);
        const n=b[i-1],front={x:n.x+(q.x-n.x)*u,y:n.y+(q.y-n.y)*u};
        const back={x:a[i-1].x+(r.x-a[i-1].x)*u,y:a[i-1].y+(r.y-a[i-1].y)*u};
        dot(c,front.x+(back.x-front.x)*v,front.y+(back.y-front.y)*v,.27+height*.22,'#fff',light*.65);
      }
    }
  }
 }
 // Sparse snow moves independently of the static topography.
 for(let i=0;i<120;i++){const x=((rand(i+400)*w+t*(9+rand(i+340)*15))%w+w)%w,y=h*(.12+rand(i+500)*.58);
  const alpha=(.05+rand(i+600)*.23)*Math.sin(Math.PI*x/w);dot(c,x,y,.35+rand(i+100)*.6,'#eee',alpha);}
 const scanY=h*(.37+.24*Math.sin(t*.65));
 c.beginPath();c.moveTo(w*.08,scanY);c.lineTo(w*.92,scanY);c.strokeStyle='#aaa';c.globalAlpha=.08;c.lineWidth=.5;c.stroke();c.globalAlpha=1;
}
const api={topic,point,paint,notes,notePoint,mountain,terrainHeight,wake,WAKE_MS,kinds,sculpture,sculpturePoint,homeNotes};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisVoid=api;
})(typeof window!=='undefined'?window:globalThis);
