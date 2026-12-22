// Low-resolution orbit simulation over the feathered reference texture.
// One small canvas, no filters or full-screen repaint loop. Eco/reduced
// motion is static; hidden panels and hidden windows stop the timer.
(function(global){
  'use strict';
  function mount(canvas,wrap) {
    if(!canvas||!wrap)return;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const w=canvas.width=560,h=canvas.height=362;let timer=0,phase=0;
    const reduced=global.matchMedia('(prefers-reduced-motion: reduce)');
    const rng=i=>{const x=Math.sin(9+i*15.3)*41275.4;return x-Math.floor(x);};
    function draw(){
      const state=wrap.dataset.state||'idle',active=/speaking|listening|thinking|typing|working/.test(state);
      ctx.clearRect(0,0,w,h);
      const cx=w*.55,cy=h*.50,tilt=-.17;
      ctx.save();ctx.translate(cx,cy);ctx.rotate(tilt);
      for(let j=0;j<3;j++){
        ctx.strokeStyle='rgba(104,198,236,'+(active?.12:.06)+')';
        ctx.lineWidth=.65;ctx.beginPath();ctx.ellipse(0,0,145+j*25,22+j*10,0,0,Math.PI*2);ctx.stroke();
      }
      // Moving luminous filaments along the visible accretion disk.
      // Short arc segments have independent speeds, not a flat rotating picture.
      for(let j=0;j<9;j++){
        const a=(phase*(1.3+rng(j)*.9)+j*.46)%(Math.PI*2);
        if(a>Math.PI && Math.abs(Math.cos(a))<.64)continue;
        const radius=125+rng(j+70)*80;
        ctx.strokeStyle='rgba(185,229,255,'+(active?.42:.23)+')';
        ctx.lineWidth=active?1.4:.85;ctx.beginPath();
        ctx.ellipse(0,0,radius,radius*.17,0,a,a+.12+rng(j+80)*.14);ctx.stroke();
      }
      // Draw only the front and outer arcs to avoid obscuring the dark core.
      for(let i=0;i<48;i++){
        const a=i/48*Math.PI*2+phase*(.75+rng(i)*.6),r=105+rng(i+50)*120;
        if(Math.sin(a)<0 && Math.abs(Math.cos(a)*r)<84)continue;
        const x=Math.cos(a)*r,y=Math.sin(a)*(r*.16);
        const lum=.13+rng(i+100)*(active?.8:.45);
        ctx.fillStyle='rgba(180,229,255,'+lum+')';ctx.beginPath();ctx.arc(x,y,.5+rng(i+20)*1.1,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
      phase+=active?.035:.013;
    }
    function sync(){
      if(timer){clearInterval(timer);timer=0;}
      if(document.hidden||!canvas.getClientRects().length)return;
      draw();
      if(reduced.matches||document.body.dataset.performance==='eco'||document.body.dataset.effectivePerformance==='eco')return;
      timer=setInterval(()=>{if(document.hidden||!canvas.getClientRects().length){clearInterval(timer);timer=0;return;}draw();},document.body.dataset.performance==='cinematic'?55:100);
    }
    const ob=new MutationObserver(sync);
    ob.observe(document.body,{attributes:true,attributeFilter:['class','data-view','data-performance','data-effective-performance']});
    ob.observe(wrap,{attributes:true,attributeFilter:['data-state','class']});
    document.addEventListener('visibilitychange',sync);reduced.addEventListener?.('change',sync);sync();
  }
  global.JarvisHorizon={mount};
})(window);
