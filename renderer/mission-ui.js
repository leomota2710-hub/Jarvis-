// Abstract animated expedition and endurance scenes. Illustrations, not maps
// or measured progress. No assets, network, simulated health data or logos.
(function(global){
  'use strict';
  const W=600,H=240,TAU=Math.PI*2;
  const rand=i=>{const x=Math.sin(9+i*13.712)*43758.54;return x-Math.floor(x);};
  function path(ctx,pts,fill,stroke){ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}}
  function mountain(ctx,t){
    if(global.JarvisVoid)return global.JarvisVoid.mountain(ctx,t,W,H);
    ctx.clearRect(0,0,W,H);
    const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#0c0c0c');sky.addColorStop(.58,'#282828');sky.addColorStop(1,'#0b0b0b');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    const sun=ctx.createRadialGradient(330,93,0,330,93,210);sun.addColorStop(0,'#a4a4a446');sun.addColorStop(1,'#17171700');ctx.fillStyle=sun;ctx.fillRect(0,0,W,H);
    for(let i=0;i<36;i++){ctx.fillStyle='rgba(190,215,230,'+(.15+rand(i)*.45)+')';ctx.fillRect(rand(i+80)*W,rand(i+120)*95,1,1);}
    path(ctx,[[0,164],[53,120],[93,134],[132,80],[171,113],[215,75],[245,119],[292,94],[352,135],[407,87],[459,126],[501,103],[600,158],[600,240],[0,240]],'#343434');
    path(ctx,[[0,185],[68,149],[110,160],[151,111],[185,117],[205,91],[231,102],[258,61],[286,39],[301,43],[316,23],[337,51],[354,64],[368,57],[391,96],[413,104],[454,151],[491,140],[544,187],[600,174],[600,240],[0,240]],'#ababab');
    // Angular snow ridges, shaded faces, glacier folds.
    path(ctx,[[316,23],[301,75],[282,99],[263,133],[243,149],[203,178],[147,205],[75,235],[0,240],[0,185],[68,149],[110,160],[151,111],[185,117],[205,91],[231,102],[258,61],[286,39],[301,43]],'#cfcfcf');
    path(ctx,[[316,23],[335,77],[343,108],[363,133],[384,139],[406,174],[454,207],[600,240],[600,174],[544,187],[491,140],[454,151],[413,104],[391,96],[368,57],[354,64],[337,51]],'#535353');
    path(ctx,[[316,23],[301,75],[306,97],[292,122],[303,160],[271,196],[262,240],[380,240],[343,201],[355,166],[334,135],[343,108],[335,77]],'#8f8f8f');
    path(ctx,[[258,61],[246,115],[230,137],[216,181],[169,209],[201,161],[184,171],[205,123]],'#6f6f6f');
    path(ctx,[[368,57],[366,110],[390,139],[379,140],[406,174],[431,225],[402,203],[375,162],[354,124]],'#dcdcdc');
    path(ctx,[[286,39],[280,82],[292,70],[270,110],[280,109],[253,151],[226,177],[260,168],[289,119],[301,75],[301,43]],'#f2f2f2');
    ctx.lineWidth=.85;
    for(let i=0;i<54;i++){
      const side=i%2?-1:1, x=316+side*(10+rand(i+4)*135),y=74+rand(i+18)*133;
      path(ctx,[[x,y],[x+side*(8+rand(i+33)*28),y+9],[x+side*22,y+26]],null,'rgba(19,38,53,'+(.09+rand(i)*.19)+')');
    }
    const fog=ctx.createLinearGradient(0,154,0,H);fog.addColorStop(0,'#0d0d0d00');fog.addColorStop(1,'#0a0a0af7');ctx.fillStyle=fog;ctx.fillRect(0,154,W,86);
    // Wind-blown snow, animated; no plotted expedition or progress.
    for(let i=0;i<50;i++){const x=((rand(i+200)*W+t*(2+rand(i+160)*8))%W+W)%W,y=55+rand(i+230)*130;ctx.fillStyle='rgba(226,241,247,'+(.05+rand(i)*.23)+')';ctx.fillRect(x,y,7+rand(i)*13,1);}
  }
  function triathlon(ctx,t){
    ctx.clearRect(0,0,W,H);const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,'#212121');g.addColorStop(.52,'#101010');g.addColorStop(1,'#202020');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    // Swimming: flowing lanes of water.
    ctx.save();ctx.translate(105,126);
    for(let j=0;j<7;j++){ctx.beginPath();ctx.lineWidth=j===3?2.3:1.1;ctx.strokeStyle=j===3?'#cfcfcf':'#8686866b';for(let x=-90;x<=90;x+=4){const y=(j-3)*13+5*Math.sin(x*.09+t*.8+j*.35);x===-90?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.stroke();}
    ctx.restore();
    // Cycling: rotating technical wheel spokes.
    ctx.save();ctx.translate(300,120);
    for(const r of [62,55,47,10]){ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.lineWidth=r===62?2.4:1;ctx.strokeStyle=r===62?'#e2e2e2':'#91919191';ctx.stroke();}
    ctx.rotate(t*.33);
    for(let i=0;i<16;i++){const a=i*TAU/16;path(ctx,[[Math.cos(a+.12)*10,Math.sin(a+.12)*10],[Math.cos(a)*55,Math.sin(a)*55]],null,'#bebebe87');}
    ctx.restore();
    // Running: nested track lanes and moving light, no athlete depiction.
    ctx.save();ctx.translate(495,120);ctx.rotate(-.27);
    for(let i=0;i<6;i++){ctx.beginPath();ctx.ellipse(0,0,72-i*7,49-i*6,0,0,TAU);ctx.lineWidth=1.25;ctx.strokeStyle=i===2?'#c8c8c8':'#a5a5a560';ctx.stroke();}
    const a=t*.7;ctx.beginPath();ctx.ellipse(0,0,58,37,0,a,a+.48);ctx.lineWidth=3.5;ctx.strokeStyle='#dadada';ctx.stroke();ctx.restore();
    const shade=ctx.createLinearGradient(0,165,0,H);shade.addColorStop(0,'#08080800');shade.addColorStop(1,'#080808eb');ctx.fillStyle=shade;ctx.fillRect(0,165,W,75);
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
    const wrap=e('section','missionGoals'),head=e('div','missionHead');head.append(e('h2','',pt?'Horizonte pessoal':'Personal horizon'),e('span','',pt?'Selecione um objetivo':'Select a goal'));wrap.append(head);
    const grid=e('div','missionGrid'),detail=e('section','missionDetail');detail.hidden=true;wrap.append(grid,detail);
    const specs=[['mountain',opts?.labels?.mountain||(pt?'Expedição alpina':'Alpine expedition'),pt?'Relevo ilustrativo · expedição alpina':'Illustrative terrain · alpine expedition',mountain],['ironman',opts?.labels?.ironman||(pt?'Triatlo de longa distância':'Long-distance triathlon'),pt?'Natação · Ciclismo · Corrida':'Swim · Bike · Run',triathlon]];
    const canvases=[];
    for(const [id,title,subtitle,paint] of specs){
      const card=e('button','missionCard'),canvas=e('canvas','missionArt'),caption=e('div','missionCaption');card.type='button';card.setAttribute('aria-expanded','false');
      canvas.setAttribute('aria-hidden','true');caption.append(e('h3','',title),e('p','',subtitle),e('span','missionOpen',pt?'Ver evolução e plano ↗':'View progress and plan ↗'));card.append(canvas,caption);grid.append(card);canvases.push([canvas,paint]);
      card.addEventListener('click',()=>{if(!opts)return;grid.querySelectorAll('button').forEach(b=>b.setAttribute('aria-expanded',String(b===card)));detail.hidden=false;global.JarvisMissionDetail.mount(detail,id,lang,opts,()=>{detail.hidden=true;detail.replaceChildren();card.setAttribute('aria-expanded','false');card.focus();});detail.scrollIntoView({block:'nearest'});});
    }
    body.prepend(wrap);canvases.forEach(([canvas,paint])=>animate(canvas,paint));
    return wrap;
  }
  const api={mount,mountain,triathlon};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisMissionUI=api;
})(typeof window!=='undefined'?window:globalThis);
