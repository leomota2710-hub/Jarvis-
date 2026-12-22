// Procedural gravitational core + neural memory. No image, GIF or WebGL.
// Fixed-size canvas; bounded particles and note markers, pause when hidden.
(function(global){
  'use strict';
  const TAU=Math.PI*2, W=800,H=500;
  const CATEGORIES=['Context','Journal','Projects','Health','Finance','Knowledge'];
  const COLORS=['#b9e8ff','#70d4d7','#b2a1ed','#8be0b3','#e9c180','#86a9ed'];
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
    const r=175+c*19+rng(seed+3)*18, angle=(i*2.399963+c*1.04)+t*(.22+c*.032);
    const tilt=[-.24,.54,-.74,.22,-.43,.88][c], x=Math.cos(angle)*r,y=Math.sin(angle)*r*(.39+rng(c+92)*.16);
    return {x:x*Math.cos(tilt)-y*Math.sin(tilt),y:x*Math.sin(tilt)+y*Math.cos(tilt),z:Math.sin(angle),r,angle,tilt};
  }
  function circle(ctx,x,y,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();}
  function ellipse(ctx,x,y,rx,ry,angle,start,end,color,line=1){
    ctx.strokeStyle=color;ctx.lineWidth=line;ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,start,end);ctx.stroke();
  }
  function radial(ctx,x,y,r,stops){const g=ctx.createRadialGradient(x,y,0,x,y,r);stops.forEach(([o,c])=>g.addColorStop(o,c));return g;}
  function drawCore(ctx,t,state,data){
    const active=/speaking|listening|thinking|typing|working/.test(state);
    ctx.clearRect(0,0,W,H);ctx.save();ctx.translate(W/2,H/2);
    // Faint local star dust, fading into the genuinely black app.
    for(let i=0;i<110;i++){
      const a=i*2.39996,r=135+226*rng(i+9),x=Math.cos(a)*r,y=Math.sin(a)*r*.64;
      circle(ctx,x,y,.35+rng(i+87)*.65,'rgba(151,187,209,'+(.06+rng(i+19)*.22)+')');
    }
    circle(ctx,0,0,200,radial(ctx,0,0,200,[[0,'#000'],[.46,'#05080b'],[.54,'#192a35'],[.66,'#0b141a'],[1,'#00000000']]));
    for(let c=0;c<CATEGORIES.length;c++){
      if(!data.nodes.some(n=>n.category===c))continue;
      const r=183+c*19,tilt=[-.24,.54,-.74,.22,-.43,.88][c];
      ellipse(ctx,0,0,r,r*(.39+rng(c+92)*.16),tilt,0,TAU,COLORS[c]+'26',.8);
    }
    function note(n,front){
      const p=orbit(n,t);if((p.z>=0)!==front)return;
      const q=orbit(n,t-.18),color=COLORS[n.category],opacity=front?1:.5;
      ctx.globalAlpha=opacity;ctx.lineWidth=1.5;ctx.strokeStyle=color+'7a';ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(p.x,p.y);ctx.stroke();
      circle(ctx,p.x,p.y,8,radial(ctx,p.x,p.y,8,[[0,color+'90'],[1,color+'00']]));
      circle(ctx,p.x,p.y,front?2.7:1.75,color);ctx.globalAlpha=1;
    }
    data.nodes.forEach(n=>note(n,false));
    // Tilted accretion disk: many individually moving filaments.
    ctx.save();ctx.rotate(-.16);
    for(let i=0;i<18;i++){
      const r=108+i*8.6,th=.105+i*.003;
      ellipse(ctx,0,0,r,r*th,0,0,TAU,'rgba(130,189,220,'+(.10*(1-i/19))+')',1.8);
    }
    for(let i=0;i<165;i++){
      const r=106+rng(i+320)*160,a=i*2.39996+t*(.58+80/r);
      const x=Math.cos(a)*r,y=Math.sin(a)*(r*.13)+Math.sin(a*2+i)*rng(i+55)*3;
      circle(ctx,x,y,.45+rng(i+111)*1.25, i%6===0?'rgba(246,219,168,.62)':'rgba(175,223,245,'+(.1+rng(i+12)*.55)+')');
    }
    ctx.restore();
    // Lensed photon ring, black interior: rear disk is occluded cleanly.
    circle(ctx,0,0,99,'#000000');
    for(let i=0;i<11;i++)ellipse(ctx,0,0,100+i*.9,99+i*.9,-.08,0,TAU,'rgba(125,190,228,'+(.23*(1-i/12))+')',2.2);
    ellipse(ctx,0,0,100,99,-.08,0,TAU,'rgba(235,247,255,.82)',1.55);
    for(let i=0;i<12;i++){
      const a=i*.57+t*.21;
      ellipse(ctx,0,0,102+rng(i+65)*6,100+rng(i+65)*6,-.08,a,a+.12+rng(i+5)*.49,i%4===0?'#ead9b5b0':'#bdeeff90',1.1+rng(i+2));
    }
    // Light from the foreground band crosses the dark centre.
    ctx.save();ctx.rotate(-.16);
    for(let i=0;i<13;i++){
      const r=110+i*9.5,th=.105+i*.002;
      ellipse(ctx,0,0,r,r*th,0,0,Math.PI,'rgba(165,216,240,'+(.32*(1-i/14))+')',i<3?2.2:1.3);
    }
    for(let i=0;i<95;i++){
      const a=(i*.123+t*(.9+rng(i+231)*.25))%Math.PI,r=104+rng(i+93)*158;
      const x=Math.cos(a)*r,y=Math.sin(a)*r*.13;
      circle(ctx,x,y,.65+rng(i+41)*1.25,i%7===0?'#ffe6b7c8':'rgba(208,238,255,'+(.24+rng(i+59)*.66)+')');
    }
    ctx.restore();
    if(active)ellipse(ctx,0,0,113,113,0,t,t+1.4,state==='listening'?'#86efacb0':'#b9e9ffad',2.1);
    data.nodes.forEach(n=>note(n,true));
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
      frame();if(reduced.matches||document.body.dataset.performance==='eco'||document.body.dataset.effectivePerformance==='eco')return;
      timer=setInterval(frame,document.body.dataset.performance==='cinematic'?50:80);
    }
    function dispose(){if(disposed)return;disposed=true;stop();ob?.disconnect();io?.disconnect();detach?.disconnect();document.removeEventListener('visibilitychange',sync);reduced.removeEventListener?.('change',sync);}
    ob=new MutationObserver(sync);ob.observe(document.body,{attributes:true,attributeFilter:['class','data-view','data-performance','data-effective-performance']});
    if(!brain)ob.observe(wrap,{attributes:true,attributeFilter:['data-state','class','data-memory-count']});
    if(brain){detach=new MutationObserver(()=>{if(!canvas.isConnected)dispose();});detach.observe(document.querySelector('#panelBody')||wrap,{childList:true,subtree:true});}
    if(global.IntersectionObserver){io=new global.IntersectionObserver(sync);io.observe(canvas);}
    document.addEventListener('visibilitychange',sync);reduced.addEventListener?.('change',sync);sync();return true;
  }
  const api={memoryNodes,orbit,drawCore,drawBrain,CATEGORIES,COLORS,
    mount:(canvas,wrap,getData)=>mountScene(canvas,wrap,drawCore,getData),
    mountBrain:(canvas,groups)=>mountScene(canvas,canvas,drawBrain,()=>memoryNodes(groups),true)};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  global.JarvisHorizon=api;
})(typeof window!=='undefined'?window:globalThis);
