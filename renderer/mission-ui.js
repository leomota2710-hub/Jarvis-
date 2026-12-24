// Abstract animated expedition and endurance scenes. Illustrations, not maps
// or measured progress. No assets, network, simulated health data or logos.
(function(global){
  'use strict';
  const W=600,H=240,TAU=Math.PI*2;
  function path(ctx,pts,fill,stroke){ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}}
  // The same relief as the Health mountain, seen from above: contour lines,
  // found once by marching squares, and one gold line climbing to the summit.
  const LEVELS=15;let contours=null;
  function contourLines(){
    if(contours)return contours;
    const grid=global.JarvisVoid?.terrain;if(!grid)return contours=[];
    const top=Math.max(...grid.flat().map(p=>p.y)),X=i=>W*(.02+i/(grid[0].length-1)*.96),Y=j=>H*(-.14+j/(grid.length-1)*1.28);
    return contours=Array.from({length:LEVELS},(_,k)=>{
      const level=top*(k+.6)/LEVELS,segs=[];
      for(let j=1;j<grid.length;j++)for(let i=1;i<grid[0].length;i++){
        const cell=[[i-1,j-1],[i,j-1],[i,j],[i-1,j]],hit=[];
        for(let s=0;s<4;s++){const [ai,aj]=cell[s],[bi,bj]=cell[(s+1)%4],a=grid[aj][ai].y,b=grid[bj][bi].y;
          if((a<level)!==(b<level)){const u=(level-a)/(b-a);hit.push([X(ai+(bi-ai)*u),Y(aj+(bj-aj)*u)]);}}
        for(let s=0;s+1<hit.length;s+=2)segs.push([hit[s],hit[s+1]]);
      }
      return segs;
    });
  }
  function mountain(ctx,t){
    ctx.clearRect(0,0,W,H);
    const lines=contourLines(),head=(t*1.6)%(LEVELS+5);
    lines.forEach((segs,k)=>{
      const near=Math.max(0,1-Math.abs(head-k)/2.2);
      for(const [color,alpha,width] of [['#86b6ea',.2+k/LEVELS*.4,.9],['#f0c584',near*.95,1.5]]){
        if(alpha<.03)continue;
        ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
        for(const [a,b] of segs){ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);}ctx.stroke();
      }
    });
    ctx.globalAlpha=1;
  }
  function triathlon(ctx,t){
    ctx.clearRect(0,0,W,H);
    // Swimming: flowing lanes of water.
    ctx.save();ctx.translate(105,126);
    for(let j=0;j<7;j++){ctx.beginPath();ctx.lineWidth=j===3?2.3:1.1;ctx.strokeStyle=j===3?'#f0c584':'#86b6ea78';for(let x=-90;x<=90;x+=4){const y=(j-3)*13+5*Math.sin(x*.09+t*.8+j*.35);x===-90?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.stroke();}
    ctx.restore();
    // Cycling: rotating technical wheel spokes.
    ctx.save();ctx.translate(300,120);
    for(const r of [62,55,47,10]){ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.lineWidth=r===62?2.4:1;ctx.strokeStyle=r===62?'#86b6ea':'#86b6ea70';ctx.stroke();}
    ctx.rotate(t*.33);
    for(let i=0;i<16;i++){const a=i*TAU/16;path(ctx,[[Math.cos(a+.12)*10,Math.sin(a+.12)*10],[Math.cos(a)*55,Math.sin(a)*55]],null,'#86b6ea70');}
    ctx.restore();
    // Running: nested track lanes and moving light, no athlete depiction.
    ctx.save();ctx.translate(495,120);ctx.rotate(-.27);
    for(let i=0;i<6;i++){ctx.beginPath();ctx.ellipse(0,0,72-i*7,49-i*6,0,0,TAU);ctx.lineWidth=1.25;ctx.strokeStyle=i===2?'#86b6ea':'#86b6ea60';ctx.stroke();}
    const a=t*.7;ctx.beginPath();ctx.ellipse(0,0,58,37,0,a,a+.48);ctx.lineWidth=3.5;ctx.strokeStyle='#f0c584';ctx.stroke();ctx.restore();
  }
  function animate(canvas,paint){
    const ctx=canvas.getContext('2d');if(!ctx)return;
    canvas.width=W;canvas.height=H;
    let timer=0,phase=0,step=.125,visible=true,observer,detach;
    function stop(){if(timer){clearInterval(timer);timer=0;}}
    function frame(){if(!canvas.isConnected||document.hidden||!visible||!canvas.getClientRects().length){stop();return;}paint(ctx,phase);phase+=step;}
    const motion=global.matchMedia('(prefers-reduced-motion: reduce)');
    function sync(){stop();if(!canvas.isConnected)return;frame();if(!motion.matches&&!document.hidden&&visible){const eco=document.body.dataset.performance==='eco'||document.body.dataset.effectivePerformance==='eco';const interval=eco?200:125;step=interval/1000;timer=setInterval(frame,interval);}}
    function dispose(){stop();observer?.disconnect();detach?.disconnect();motion.removeEventListener?.('change',sync);document.removeEventListener('visibilitychange',sync);}
    if(global.IntersectionObserver){observer=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??false;sync();});observer.observe(canvas);}
    detach=new MutationObserver(()=>{if(!canvas.isConnected)dispose();else sync();});detach.observe(document.body,{attributes:true,attributeFilter:['data-performance','data-effective-performance']});const panel=canvas.closest('#panelBody');if(panel)detach.observe(panel,{childList:true});
    motion.addEventListener?.('change',sync);document.addEventListener('visibilitychange',sync);sync();
  }
  function mount(body,lang,opts){
    const pt=lang==='pt',e=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt)a.textContent=txt;return a;};
    const wrap=e('section','missionGoals'),head=e('div','missionHead');head.append(e('h3','hcTitle',pt?'Horizonte pessoal':'Personal horizon'));wrap.append(head);
    const grid=e('div','missionGrid'),detail=e('section','missionDetail');detail.hidden=true;wrap.append(grid,detail);
    const specs=[['mountain',opts?.labels?.mountain||(pt?'Expedição alpina':'Alpine expedition'),pt?'Relevo ilustrativo, não é um mapa':'Illustrative terrain, not a map',mountain],['ironman',opts?.labels?.ironman||(pt?'Triatlo de longa distância':'Long-distance triathlon'),pt?'Natação, ciclismo e corrida':'Swim, bike and run',triathlon]];
    const canvases=[];
    for(const [id,title,subtitle,paint] of specs){
      const card=e('button','missionCard'),canvas=e('canvas','missionArt'),caption=e('div','missionCaption');card.type='button';card.setAttribute('aria-expanded','false');
      canvas.setAttribute('aria-hidden','true');caption.append(e('h4','',title),e('p','',subtitle),e('span','missionOpen',pt?'Ver evolução e plano':'View progress and plan'));card.append(canvas,caption);grid.append(card);canvases.push([canvas,paint]);
      card.addEventListener('click',()=>{if(!opts)return;grid.querySelectorAll('button').forEach(b=>b.setAttribute('aria-expanded',String(b===card)));detail.hidden=false;global.JarvisMissionDetail.mount(detail,id,lang,opts,()=>{detail.hidden=true;detail.replaceChildren();card.setAttribute('aria-expanded','false');card.focus();});detail.scrollIntoView({block:'nearest'});});
    }
    body.append(wrap);canvases.forEach(([canvas,paint])=>animate(canvas,paint));
    return wrap;
  }
  const api={mount,mountain,triathlon};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisMissionUI=api;
})(typeof window!=='undefined'?window:globalThis);
