// Procedural gravitational core + neural memory. No image, GIF or WebGL.
// Fixed-size canvas; bounded particles and note markers, pause when hidden.
(function(global){
  'use strict';
  const TAU=Math.PI*2, W=800,H=500;
  const CATEGORIES=['Context','Journal','Projects','Health','Finance','Knowledge'];
  const COLORS=['#fff','#d9d9d9','#bbb','#f0f0f0','#aaa','#ddd'];
  const rng=i=>{const x=Math.sin(9+i*15.3)*41275.4;return x-Math.floor(x);};
  function memoryNodes(groups,max=80) {
    const total=CATEGORIES.reduce((s,k)=>s+(Array.isArray(groups?.[k])?groups[k].length:0),0);
    const nodes=[];
    // Round-robin ensures smaller categories remain represented in large vaults.
    for(let i=0;nodes.length<Math.min(total,max);i++){
      for(let c=0;c<CATEGORIES.length&&nodes.length<Math.min(total,max);c++)
        if(i<(groups?.[CATEGORIES[c]]?.length||0))nodes.push({category:c,index:i});
    }
    return {nodes,total};
  }
  function orbit(n,t) {
    const c=n.category,i=n.index, seed=c*113+i*7;
    const r=210+c*22+rng(seed+3)*18, angle=(i*2.399963+c*1.04)+t*(.22+c*.032);
    // Shared gravity plane, slightly different inclinations rather than atom-like rings.
    const tilt=-.20+(c-2.5)*.045, x=Math.cos(angle)*r,y=Math.sin(angle)*r*(.25+c*.025);
    return {x:x*Math.cos(tilt)-y*Math.sin(tilt),y:x*Math.sin(tilt)+y*Math.cos(tilt),z:Math.sin(angle),r,angle,tilt};
  }
  function circle(ctx,x,y,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();}
  function ellipse(ctx,x,y,rx,ry,angle,start,end,color,line=1){
    ctx.strokeStyle=color;ctx.lineWidth=line;ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,start,end);ctx.stroke();
  }
  function radial(ctx,x,y,r,stops){const g=ctx.createRadialGradient(x,y,0,x,y,r);stops.forEach(([o,c])=>g.addColorStop(o,c));return g;}
  function diskGlow(ctx,rx,ry,stops){
    ctx.save();ctx.scale(1,ry/rx);
    circle(ctx,0,0,rx,radial(ctx,0,0,rx,stops));ctx.restore();
  }
  function drawCore(ctx,t,state,data){
    const active=/speaking|listening|thinking|typing|working/.test(state);
    ctx.clearRect(0,0,W,H);ctx.save();ctx.translate(W/2,H/2);
    // Dispersed light, with no rectangular boundary.
    for(let i=0;i<95;i++){
      const a=i*2.39996,r=165+225*rng(i+9),x=Math.cos(a)*r,y=Math.sin(a)*r*.60;
      circle(ctx,x,y,.35+rng(i+87)*.65,'rgba(151,187,209,'+(.05+rng(i+19)*.18)+')');
    }
    ctx.save();ctx.rotate(-.20);
    diskGlow(ctx,389,126,[[0,'#00000000'],[.27,'#0d151c00'],[.40,'#233c4d48'],[.58,'#5677882a'],[.82,'#1c344b16'],[1,'#00000000']]);
    // The light of the far-side disc is bent up and around the horizon.
    circle(ctx,0,-12,222,radial(ctx,0,-12,222,[[0,'#00000000'],[.52,'#00000000'],[.60,'#2e4658a0'],[.67,'#344e6170'],[.78,'#11243022'],[1,'#00000000']]));
    for(let i=0;i<24;i++){
      const r=144+i*2.45;
      ellipse(ctx,0,0,r,r*.91,-.06,Math.PI,TAU,'rgba(136,181,212,'+(.15*(1-i/25))+')',2.4);
    }
    // Diffuse accretion disk, independently rotating dust and luminous gas.
    for(let i=0;i<38;i++){
      const r=148+i*5.7,th=.105+i*.0017;
      ellipse(ctx,0,0,r,r*th,0,0,TAU,'rgba(169,201,221,'+(.14*(1-i/39))+')',2.6);
    }
    for(let i=0;i<245;i++){
      const r=148+rng(i+320)*212,a=i*2.39996+t*(.40+100/r),y=Math.sin(a)*(r*.15);
      const bright=(.25+.75*Math.max(0,Math.cos(a+.30)))*(1-(r-148)/240);
      const col=i%8===0?'237,206,161':'174,214,238';
      ellipse(ctx,0,0,r,r*.15,0,a,a+.045+rng(i+61)*.1,'rgba('+col+','+(.06+bright*.68)+')',.42+rng(i+111)*1.6);
    }
    ctx.restore();
    // Occlude the rear disk with the black shadow: asymmetric lensed ring.
    circle(ctx,0,0,138,'#000');
    for(let i=0;i<18;i++){
      const r=139+i*1.25, a=.48+t*.055;
      ellipse(ctx,0,0,r,r,0,a,a+TAU,'rgba(132,190,224,'+(.17*(1-i/19))+')',2.5);
    }
    // The bright approaching side and soft receding edge.
    for(let j=0;j<90;j++){
      const a=j*TAU/90, b=.26+.74*Math.max(0,Math.cos(a+.46));
      const w=2+b*3.4, r=139.5+Math.sin(j*.7+t*.2)*.6;
      ellipse(ctx,0,0,r,r,0,a,a+TAU/86,'rgba(222,239,250,'+(.30+.55*b)+')',w);
    }
    for(let j=0;j<16;j++){
      const a=j*.43+t*.19;
      ellipse(ctx,0,0,145+rng(j+40)*8,145+rng(j+40)*8,0,a,a+.07+rng(j+7)*.4,'rgba(243,220,181,.28)',1.3);
    }
    // Rich foreground band: occludes the shadow with a narrow illuminated flow.
    ctx.save();ctx.rotate(-.20);
    for(let i=0;i<37;i++){
      const r=148+i*5.7,ry=r*(.105+i*.0017);
      ellipse(ctx,0,0,r,ry,0,0,Math.PI,'rgba(163,202,225,'+(.20*(1-i/38))+')',2.8);
    }
    for(let i=0;i<190;i++){
      const a=(i*.123+t*(.60+rng(i+231)*.45))%Math.PI,r=144+rng(i+93)*211;
      const col=i%6===0?'247,221,179':'196,230,249';
      const alpha=.10+(1-(r-144)/232)*(.25+rng(i+59)*.53);
      ellipse(ctx,0,0,r,r*.15,0,a,Math.min(Math.PI,a+.045+rng(i+11)*.10),'rgba('+col+','+alpha+')',.55+rng(i+41)*1.9);
    }
    ctx.restore();
    // The memory markers are embedded in the flow, with short luminous trails.
    for(const n of data.nodes){
      const p=orbit(n,t),q=orbit(n,t-.15),color=COLORS[n.category];
      if(p.z<0&&Math.hypot(p.x,p.y)<143)continue;
      ctx.globalAlpha=p.z>=0?.93:.48;
      ctx.strokeStyle=color+'66';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(p.x,p.y);ctx.stroke();
      circle(ctx,p.x,p.y,7,radial(ctx,p.x,p.y,7,[[0,color+'90'],[1,color+'00']]));
      circle(ctx,p.x,p.y,p.z>=0?2.45:1.55,color);
      ctx.globalAlpha=1;
    }
    if(active)ellipse(ctx,0,0,162,162,0,t,t+.65,state==='listening'?'#86efac69':'#b9e9ff77',1.7);
    ctx.restore();
  }
  function brainPoint(n){
    // Each category occupies a region in one of two cerebral hemispheres.
    const c=n.category,i=n.index,side=c<3?-1:1,band=c%3,seed=c*111+i*13;
    const a=i*2.39996+c*.8,r=Math.sqrt(rng(seed+7));
    return {x:400+side*(91+Math.cos(a)*65*r),y:250+(band-1)*76+Math.sin(a)*42*r,category:c};
  }
  function drawBrain(ctx,t,state,data){
    ctx.clearRect(0,0,W,H);
    // Brain silhouette and fine gyri, then real category nodes/threads.
    for(const side of [-1,1]){
      const x=400+side*94;ctx.save();ctx.translate(x,250);ctx.scale(side,1);
      const outline=()=>{ctx.beginPath();ctx.moveTo(-80,-118);ctx.bezierCurveTo(-64,-166,-12,-191,27,-157);ctx.bezierCurveTo(89,-172,125,-110,116,-62);ctx.bezierCurveTo(153,-31,131,32,104,51);ctx.bezierCurveTo(115,106,65,161,13,145);ctx.bezierCurveTo(-36,166,-80,115,-80,60);ctx.closePath();};
      outline();ctx.fillStyle=radial(ctx,0,0,180,[[0,'#12212a'],[.75,'#080e13'],[1,'#030507']]);ctx.fill();ctx.strokeStyle='#5e8ca85a';ctx.lineWidth=1.5;ctx.stroke();ctx.clip();
      for(let i=0;i<16;i++){
        const y=-145+i*19;ctx.beginPath();ctx.moveTo(-80,y);
        ctx.bezierCurveTo(-20,y-25,5,y+32,52,y-2);ctx.bezierCurveTo(75,y-19,97,y+5,128,y+13);
        ctx.strokeStyle='rgba(104,161,189,'+(.07+rng(i)*.12)+')';ctx.lineWidth=1.2;ctx.stroke();
      }
      ctx.restore();
    }
    const nodes=data.nodes.map(brainPoint);
    // Lines depict grouping only, not inferred semantic links.
    for(let i=0;i<nodes.length;i++){
      const a=nodes[i];let nearest=-1,dist=Infinity;
      for(let j=0;j<i;j++){const b=nodes[j];if(a.category!==b.category)continue;const d=Math.hypot(a.x-b.x,a.y-b.y);if(d<dist){dist=d;nearest=j;}}
      if(nearest>=0){const b=nodes[nearest],color=COLORS[a.category];ctx.strokeStyle=color+'55';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
        const q=(t*.46+i*.19)%1;circle(ctx,a.x+(b.x-a.x)*q,a.y+(b.y-a.y)*q,1.8,color);}
      const pulse=.5+.5*Math.sin(t*2+i*.9),color=COLORS[a.category];
      circle(ctx,a.x,a.y,7+pulse*3,radial(ctx,a.x,a.y,7+pulse*3,[[0,color+'a0'],[1,color+'00']]));
      circle(ctx,a.x,a.y,2.7+pulse*.65,color);
    }
    ctx.strokeStyle='#55708070';ctx.lineWidth=1;ctx.setLineDash([2,8]);ctx.beginPath();ctx.moveTo(400,96);ctx.lineTo(400,408);ctx.stroke();ctx.setLineDash([]);
  }
  function mountScene(canvas,wrap,draw,getData,brain=false){
    if(!canvas||!wrap)return false;
    const ctx=canvas.getContext('2d');if(!ctx)return false;
    canvas.width=W;canvas.height=H;
    let timer=0,phase=0,ob,io,detach,disposed=false;
    const reduced=global.matchMedia('(prefers-reduced-motion: reduce)');
    function visible(){return canvas.isConnected&&!document.hidden&&canvas.getClientRects().length&&(!brain||canvas.closest('#panelView')?.hidden!==true);}
    function stop(){if(timer){clearInterval(timer);timer=0;}}
    function frame(){if(!visible()){stop();return;}const state=wrap.dataset.state||'idle';draw(ctx,phase,state,getData());phase+=/speaking|thinking|listening/.test(state)?.12:.075;}
    function sync(){
      stop();if(!canvas.isConnected){dispose();return;}if(!visible())return;
      frame();
      const eco=document.body.dataset.performance==='eco'||document.body.dataset.effectivePerformance==='eco';
      const waking=!brain&&(document.body.classList.contains('materialising')||document.body.classList.contains('awakening'));
      if(reduced.matches||(eco&&!waking))return;
      timer=setInterval(frame,document.body.classList.contains('awakening')?40:eco?125:document.body.dataset.performance==='cinematic'?50:80);
    }
    function dispose(){if(disposed)return;disposed=true;stop();ob?.disconnect();io?.disconnect();detach?.disconnect();document.removeEventListener('visibilitychange',sync);reduced.removeEventListener?.('change',sync);}
    ob=new MutationObserver(sync);ob.observe(document.body,{attributes:true,attributeFilter:['class','data-view','data-performance','data-effective-performance']});
    if(!brain)ob.observe(wrap,{attributes:true,attributeFilter:['data-state','class','data-memory-count','data-void-mode','data-wake-start']});
    if(brain){detach=new MutationObserver(()=>{if(!canvas.isConnected)dispose();});detach.observe(document.querySelector('#panelBody')||wrap,{childList:true,subtree:true});}
    if(global.IntersectionObserver){io=new global.IntersectionObserver(sync);io.observe(canvas);}
    document.addEventListener('visibilitychange',sync);reduced.addEventListener?.('change',sync);sync();return true;
  }
  const api={memoryNodes,orbit,drawCore,drawBrain,CATEGORIES,COLORS,
    mount:(canvas,wrap,getData)=>mountScene(canvas,wrap,(ctx,t,state,data)=>{
      // The stardust has a canvas of its own; only the memories are drawn here.
      if(document.body.classList.contains('stardust')){
        ctx.clearRect(0,0,W,H);
        if(data.nodes.length&&!/\b(?:showcase|awakening|figure)\b/.test(document.body.className))global.JarvisVoid.homeNotes(ctx,t,data);
        return;
      }
      if(!global.JarvisVoid)return drawCore(ctx,t,state,data);
      if(document.body.classList.contains('awakening')){
        const from=Number(wrap.dataset.wakeStart);
        return from?global.JarvisVoid.wake(ctx,(performance.now()-from)/global.JarvisVoid.WAKE_MS,t):ctx.clearRect(0,0,W,H);
      }
      if(document.body.classList.contains('showcase')){
        if(document.body.classList.contains('materialising')&&wrap.dataset.wakeStart&&!global.matchMedia('(prefers-reduced-motion: reduce)').matches){
          return global.JarvisVoid.wake(ctx,(performance.now()-Number(wrap.dataset.wakeStart))/global.JarvisVoid.WAKE_MS,t);
        }
        return global.JarvisVoid.sculpture(ctx,t,/speaking|thinking|listening/.test(state));
      }
      global.JarvisVoid.paint(ctx,t,wrap.dataset.voidMode||'neural',true,/speaking|thinking|listening/.test(state));
      if(data.nodes.length)global.JarvisVoid.homeNotes(ctx,t,data);
    },getData),
    mountBrain:(canvas,groups)=>mountScene(canvas,canvas,(ctx,t,state,data)=>{
      if(!global.JarvisVoid)return drawBrain(ctx,t,state,data);
      global.JarvisVoid.paint(ctx,t,'memory',false);
      canvas.jarvisNotePoints=global.JarvisVoid.notes(ctx,t,data);
    },()=>memoryNodes(groups),true),
    mountGlobe:(canvas)=>mountScene(canvas,canvas,(ctx,t)=>global.JarvisVoid?.paint(ctx,t,'globe',false),()=>({nodes:[],total:0}),true)};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  global.JarvisHorizon=api;
})(typeof window!=='undefined'?window:globalThis);
