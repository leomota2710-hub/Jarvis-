(function(global){
'use strict';
const rad=Math.PI/180, TAU=2*Math.PI,W=760,H=430;
const rnd=i=>{const x=Math.sin(i*12.9898+78.233)*43758.5453;return x-Math.floor(x);};
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!=null)n.textContent=t;return n;};
const dot=(c,x,y,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();};
const vector=(lat,lon)=>[Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad),Math.cos(lat*rad)*Math.cos(lon*rad)];
// Generalised continental silhouettes, intentionally illustrative, not political boundaries.
const land=[
[[-168,66],[-149,72],[-126,70],[-105,78],[-83,72],[-66,60],[-57,51],[-76,44],[-81,25],[-94,18],[-105,22],[-116,32],[-125,49],[-140,58]],
[[-98,22],[-85,21],[-83,10],[-76,8],[-79,15],[-88,17]],
[[-81,10],[-66,12],[-52,5],[-35,-7],[-42,-23],[-53,-35],[-65,-55],[-75,-40],[-72,-22],[-81,-5]],
[[-74,60],[-60,82],[-24,83],[-18,68],[-44,59]],
[[-11,36],[-10,52],[5,58],[20,70],[36,68],[44,56],[57,57],[68,70],[90,78],[125,73],[168,65],[178,54],[145,44],[136,35],[121,24],[109,20],[104,7],[92,22],[82,9],[72,20],[62,26],[54,25],[44,12],[36,30],[28,40],[14,38],[5,44]],
[[-17,37],[11,37],[32,31],[43,12],[51,10],[40,-15],[30,-34],[18,-35],[7,-12],[-6,4],[-16,15]],
[[112,-11],[131,-12],[141,-21],[153,-25],[151,-39],[136,-39],[115,-34]],
[[95,5],[108,0],[120,-9],[135,-5],[141,-2],[131,6],[119,10],[108,3]],
[[129,32],[143,44],[145,38],[138,33]],[[47,-13],[50,-16],[46,-25],[43,-23]],[[166,-35],[179,-38],[175,-47],[167,-46]],
[[-180,-72],[-90,-67],[0,-72],[90,-68],[180,-72],[180,-89],[-180,-89]]
];
function inside(x,y,p){let ok=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[d,e]=p[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)ok=!ok;}return ok;}
const surface=[];for(let lat=-86;lat<=86;lat+=2){const step=2/Math.max(.15,Math.cos(lat*rad));for(let lon=-180;lon<180;lon+=step)if(land.some(p=>inside(lon,lat,p)))surface.push({v:vector(lat,lon),lat,lon});}
const cities=[['London',51.5,-.12],['Paris',48.9,2.4],['Dublin',53.35,-6.26],['Berlin',52.5,13.4],['Rome',41.9,12.5],['Madrid',40.4,-3.7],['Moscow',55.8,37.6],['New York',40.7,-74],['Washington',38.9,-77],['Los Angeles',34,-118],['Chicago',41.9,-87.6],['Toronto',43.7,-79.4],['Mexico',19.4,-99],['São Paulo',-23.55,-46.63],['Rio de Janeiro',-22.9,-43.2],['Brasília',-15.8,-47.9],['Buenos Aires',-34.6,-58.4],['Lima',-12,-77],['Cairo',30,31],['Lagos',6.5,3.4],['Johannesburg',-26,28],['Dubai',25.2,55.3],['Delhi',28.6,77.2],['Mumbai',19.1,72.9],['Bangkok',13.7,100.5],['Singapore',1.3,103.8],['Beijing',39.9,116.4],['Shanghai',31.2,121.5],['Tokyo',35.7,139.7],['Seoul',37.5,127],['Sydney',-33.9,151.2],['Melbourne',-37.8,145],['Auckland',-36.8,174.8]];
const cityLights=cities.flatMap(([n,lat,lon],i)=>Array.from({length:10},(_,j)=>vector(lat+(rnd(i*30+j)-.5)*2.2,lon+(rnd(i*30+j+1000)-.5)*2.8)));
function sunVector(date=new Date()){const start=Date.UTC(date.getUTCFullYear(),0,1),day=(date.getTime()-start)/86400000+1,utc=date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600;
const decl=23.44*Math.sin(TAU*(day-80)/365.2422);const b=TAU*(day-81)/364,eq=9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b);
return vector(decl,180-15*(utc+eq/60));}
const locations=[['United States',39,-98,/\b(united states|u\.s\.|usa|washington|america|american)\b/i],['UK',54,-2,/\b(uk|britain|british|london|england)\b/i],['Brazil',-14,-52,/\b(brazil|brasil|brasileir[oa]s?|brasília|são paulo|rio de janeiro)\b/i],['Ukraine',49,31,/\b(ukraine|ukrainian|kyiv|ucrânia)\b/i],['Russia',57,40,/\b(russia|russian|moscow|rússia)\b/i],['China',35,105,/\b(china|chinese|beijing)\b/i],['India',22,79,/\b(india|indian|delhi|índia)\b/i],['France',46,2,/\b(france|french|paris|frança)\b/i],['Germany',51,10,/\b(germany|german|berlin|alemanha)\b/i],['Ireland',53,-8,/\b(ireland|irish|dublin|galway|irlanda)\b/i],['Israel',31,35,/\b(israel|israeli|jerusalem)\b/i],['Gaza',31.4,34.4,/\b(gaza|palestine|palestinian)\b/i],['Iran',32,53,/\b(iran|iranian|tehran|irã)\b/i],['Japan',36,138,/\b(japan|japanese|tokyo|japão)\b/i],['Australia',-25,134,/\b(australia|australian|sydney|austrália)\b/i],['Canada',55,-106,/\b(canada|canadian|canadá)\b/i],['South Africa',-29,25,/\b(south africa|africa do sul)\b/i]];
function regionGroups(items){return locations.map(([name,lat,lon,re])=>({name,v:vector(lat,lon),items:items.filter(i=>re.test(i.title))})).filter(x=>x.items.length);}
function loop(canvas,draw){const c=canvas.getContext('2d');if(!c)return {redraw(){},pause(){}};canvas.width=W;canvas.height=H;
let phase=0,timer=0,paused=false,seen=true,dead=false,obs,io;
const reduced=global.matchMedia?.('(prefers-reduced-motion: reduce)');
function visible(){return canvas.isConnected&&!document.hidden&&seen&&canvas.getClientRects().length&&canvas.closest('#panelView')?.hidden!==true;}
function frame(){if(!canvas.isConnected){dispose();return;}if(!visible())return;draw(c,phase);if(!paused)phase+=.022;}
function sync(){clearInterval(timer);timer=0;if(!canvas.isConnected){dispose();return;}if(!visible())return;frame();if(!paused&&!reduced?.matches&&document.body.dataset.performance!=='eco'&&document.body.dataset.effectivePerformance!=='eco')timer=setInterval(frame,80);}
function dispose(){if(dead)return;dead=true;clearInterval(timer);obs?.disconnect();io?.disconnect();document.removeEventListener('visibilitychange',sync);reduced?.removeEventListener?.('change',sync);}
obs=new MutationObserver(sync);obs.observe(document.body,{attributes:true,attributeFilter:['data-view','data-performance','data-effective-performance','class']});const panel=document.querySelector('#panelBody');if(panel)obs.observe(panel,{childList:true});
if(global.IntersectionObserver){io=new IntersectionObserver(x=>{seen=x[0].isIntersecting;sync();});io.observe(canvas);}
document.addEventListener('visibilitychange',sync);reduced?.addEventListener?.('change',sync);sync();return {redraw:frame,pause(){paused=!paused;sync();return paused;}};
}
function scene(root,lang,label,hint){const pt=lang==='pt',box=el('section','obsScene'),bar=el('div','obsSceneBar'),canvas=el('canvas'),control=el('button','dashButton',pt?'Pausar':'Pause');canvas.setAttribute('aria-label',label);canvas.setAttribute('role','img');bar.append(el('strong','',label),el('span','',hint),control);box.append(bar,canvas);root.append(box);return {box,canvas,control};}
function bindPause(control,anim,pt){control.onclick=()=>{const p=anim.pause();control.textContent=p?(pt?'Animar':'Resume'):(pt?'Pausar':'Pause');};}
function hit(canvas,event,points){const r=canvas.getBoundingClientRect(),scale=Math.min(r.width/W,r.height/H),x=(event.clientX-r.left-(r.width-W*scale)/2)/scale,y=(event.clientY-r.top-(r.height-H*scale)/2)/scale;return points.map(p=>({...p,d:Math.hypot(p.x-x,p.y-y)})).filter(p=>p.d<15).sort((a,b)=>a.d-b.d)[0];}
function mountGlobe(root,items,lang,select){const pt=lang==='pt',s=scene(root,lang,'Global intelligence',pt?'UTC • luz solar aproximada':'UTC • approximate solar light');const regions=regionGroups(items);let points=[];
const anim=loop(s.canvas,(c,t)=>{
c.clearRect(0,0,W,H);const cx=W/2,cy=H/2,r=180,angle=t*.55+.25,ca=Math.cos(angle),sa=Math.sin(angle),sun=sunVector();
function project(v){return {x:cx+r*(v[0]*ca+v[2]*sa),y:cy-r*v[1],z:v[2]*ca-v[0]*sa};}
const halo=c.createRadialGradient(cx,cy,r*.8,cx,cy,r*1.14);halo.addColorStop(0,'#0000');halo.addColorStop(.8,'#86b6ea30');halo.addColorStop(1,'#0000');dot(c,cx,cy,r*1.14,halo);dot(c,cx,cy,r,'#0c1526');
c.strokeStyle='#86b6ea26';c.lineWidth=.65;for(let lat=-75;lat<=75;lat+=15){c.beginPath();let prev=false;for(let lon=-180;lon<=180;lon+=4){const p=project(vector(lat,lon));if(p.z>0){if(prev)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);prev=true;}else prev=false;}c.stroke();}
for(let lon=-180;lon<180;lon+=15){c.beginPath();let prev=false;for(let lat=-90;lat<=90;lat+=3){const p=project(vector(lat,lon));if(p.z>0){if(prev)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);prev=true;}else prev=false;}c.stroke();}
for(const {v} of surface){const p=project(v);if(p.z<0)continue;const d=v[0]*sun[0]+v[1]*sun[1]+v[2]*sun[2],a=(.12+.66*Math.max(0,d))*(.5+.5*p.z);c.fillStyle='rgba(190,214,242,'+a+')';c.fillRect(p.x,p.y,1.35,1.35);}
for(const v of cityLights){const p=project(v),d=v[0]*sun[0]+v[1]*sun[1]+v[2]*sun[2];if(p.z>0&&d<-.05)dot(c,p.x,p.y,1.2,'rgba(226,236,250,'+Math.min(.95,-d+.3)+')');}
c.strokeStyle='#86b6ea80';c.beginPath();c.arc(cx,cy,r,0,TAU);c.stroke();points=[];
for(const region of regions){const p=project(region.v);if(p.z<.05)continue;points.push({...p,region});const k=4+3*(.5+.5*Math.sin(t*5));dot(c,p.x,p.y,k+6,'#a9c9f218');c.strokeStyle='#a9c9f2';c.beginPath();c.arc(p.x,p.y,k,0,TAU);c.stroke();dot(c,p.x,p.y,3,'#ffffff');c.font="12px 'Mona Sans',sans-serif";c.fillStyle='#d6e5fa';c.fillText(region.name,p.x+10,p.y-8);}
c.font="12px 'Mona Sans',sans-serif";c.fillStyle='#93a3bc';c.fillText(new Date().toISOString().slice(11,16)+' UTC',15,24);c.fillStyle='#a9c9f2';c.fillText(pt?'● locais citados nas manchetes':'● locations mentioned in headlines',15,H-16);
});bindPause(s.control,anim,pt);s.canvas.onclick=ev=>{const p=hit(s.canvas,ev,points);if(p)select(p.region);};const buttons=el('div','obsNeurons');for(const region of regions){const b=el('button','',region.name+' · '+region.items.length);b.type='button';b.onclick=()=>select(region);buttons.append(b);}s.box.append(buttons);return s;
}
// Procedural two-hemisphere envelope. Decorative particles are not notes.
function brainCloud(){return Array.from({length:1350},(_,i)=>{const side=i%2?1:-1,a=rnd(i+5)*TAU,z=2*rnd(i+2000)-1,q=Math.sqrt(1-z*z),r=.8+.2*rnd(i+314);return [side*(.52+.47*Math.cos(a)*q*r),.91*z*r,.55*Math.sin(a)*q*r];});}
const cloud=brainCloud();
function mountMemory(root,model,opts){const pt=opts.lang==='pt',s=scene(root,opts.lang,'Neural cortex',pt?'Sinapses • cofre local':'Synapses • local vault');const {nodes,edges}=model;let page=0,active=-1,points=[],query='';const limit=60,tools=el('div','obsNeurons'),search=el('input','dashInput');search.type='search';search.placeholder=pt?'Encontrar uma memória':'Locate a memory';search.setAttribute('aria-label',search.placeholder);
const prev=el('button','dashButton','‹'),next=el('button','dashButton','›'),status=el('span','atlasStatus'),list=el('div','obsNeurons');prev.type=next.type='button';tools.append(prev,next,status,search);s.box.append(tools,list);
let matches=nodes.map((n,i)=>({...n,i}));function visibleNodes(){return matches;}
function selectedNodes(){return visibleNodes().slice(page*limit,(page+1)*limit);}
const anim=loop(s.canvas,(c,t)=>{c.clearRect(0,0,W,H);let angle=Math.sin(t*.55)*.34,ca=Math.cos(angle),sa=Math.sin(angle);const project=v=>({x:W/2+v[0]*ca*190+v[2]*sa*190,y:H/2-v[1]*197,z:v[2]*ca-v[0]*sa});const grad=c.createRadialGradient(W/2,H/2,20,W/2,H/2,245);grad.addColorStop(0,'#86b6ea18');grad.addColorStop(1,'#0000');dot(c,W/2,H/2,245,grad);
for(let i=0;i<cloud.length;i++){const p=project(cloud[i]),a=.12+.34*(p.z+.6)/1.2;c.fillStyle=i%11===0?'rgba(214,229,250,'+a+')':'rgba(158,192,232,'+a+')';c.fillRect(p.x,p.y,1.3,1.3);}
const groups=[...new Set(nodes.map(n=>n.group))],map=new Map();points=selectedNodes().map(n=>{const g=groups.indexOf(n.group),side=g%2?1:-1,band=Math.floor(g/2)-1,a=n.i*2.39996;let v=[side*(.49+Math.cos(a)*.30*rnd(n.i+12)),band*.48+Math.sin(a)*.19, (rnd(n.i+44)-.5)*.8];const p={...project(v),n};map.set(n.i,p);return p;});
for(const e of edges){const a=map.get(e.a),b=map.get(e.b);if(!a||!b)continue;const real=e.kind==='reference',focused=active===e.a||active===e.b;c.strokeStyle=focused?'#dbe9fd':real?'#a9c9f283':'#86b6ea2e';c.lineWidth=focused?1.8:real?1.1:.6;c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(W/2,(a.y+b.y)/2,b.x,b.y);c.stroke();}
for(const p of points){const chosen=active===p.n.i,k=chosen?5:3.1,glow=chosen?'#a9c9f260':p.n.color+'30';dot(c,p.x,p.y,k+6,glow);dot(c,p.x,p.y,k,chosen?'#ffffff':p.n.color);}
c.font="13px 'Mona Sans',sans-serif";c.fillStyle='#93a3bc';c.fillText(nodes.length+' '+(pt?'memórias reais':'real memories'),16,24);c.fillText(pt?'Pontos de fundo decorativos':'Background particles are decorative',16,H-16);
});bindPause(s.control,anim,pt);
function choose(n){active=n.i;paint();opts.select(n.note);}
function paint(){const all=visibleNodes(),xs=selectedNodes();status.textContent=all.length?((page*limit+1)+'–'+(page*limit+xs.length)+' / '+all.length):(pt?'Nenhuma nota':'No notes');prev.disabled=page===0;next.disabled=(page+1)*limit>=all.length;list.replaceChildren();for(const n of xs){const b=el('button','',opts.safe(n.note.path.split('/').at(-1).replace(/\.md$/i,'')));b.type='button';b.title=opts.safe(n.note.path);b.setAttribute('aria-pressed',String(n.i===active));b.onclick=()=>choose(n);list.append(b);}anim.redraw();}
search.oninput=()=>{query=search.value.trim().toLowerCase();matches=nodes.map((n,i)=>({...n,i})).filter(n=>!query||String(n.note.path+' '+(n.note.text||'')).toLowerCase().includes(query));page=0;paint();};prev.onclick=()=>{page--;paint();};next.onclick=()=>{page++;paint();};s.canvas.onclick=ev=>{const p=hit(s.canvas,ev,points);if(p)choose(p.n);};paint();
}
const api={sunVector,regionGroups,mountGlobe,mountMemory};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisObservatory=api;
})(typeof window!=='undefined'?window:globalThis);
