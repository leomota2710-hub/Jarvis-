// Local, modest voice coloration. No recording, no service call, no cloned voice.
(function(global){
  'use strict';
  const PERIOD=.28, DROP=.11, BASE=.012;
  // A pair of complementary delay ramps. The gain is zero at each
  // discontinuity; the other channel carries speech through the reset.
  function modulation(sampleRate,phase=0){
    const len=Math.max(2,Math.round(sampleRate*PERIOD)), delay=new Float32Array(len), gain=new Float32Array(len);
    for(let i=0;i<len;i++){
      const p=(i/len+phase)%1;
      delay[i]=BASE+DROP*PERIOD*p;
      gain[i]=Math.sin(Math.PI*p)**2;
    }
    return {delay,gain};
  }
  async function deepenStream(stream,host=global){
    const AC=host.AudioContext||host.webkitAudioContext;
    if(!AC||!stream)return null;
    let ctx=null;const nodes=[],osc=[];
    function dispose(){
      for(const n of osc){try{n.stop();}catch{}}
      for(const n of nodes){try{n.disconnect();}catch{}}
      try{ctx?.close()?.catch(()=>{});}catch{}
    }
    try{
      ctx=new AC(); if(ctx.state==='suspended') await Promise.race([ctx.resume(),new Promise(r=>setTimeout(r,700))]);
      if(ctx.state!=='running'){dispose();return null;}
      const src=ctx.createMediaStreamSource(stream),sum=ctx.createGain(),low=ctx.createBiquadFilter(),high=ctx.createBiquadFilter(),comp=ctx.createDynamicsCompressor(),dest=ctx.createMediaStreamDestination();
      nodes.push(src,sum,low,high,comp,dest);
      low.type='lowshelf';low.frequency.value=170;low.gain.value=3.0;
      high.type='highshelf';high.frequency.value=2800;high.gain.value=-2.2;
      comp.threshold.value=-16;comp.knee.value=12;comp.ratio.value=2.3;comp.attack.value=.012;comp.release.value=.16;
      sum.gain.value=.93;sum.connect(low);low.connect(high);high.connect(comp);comp.connect(dest);
      function control(data,param){
        const buf=ctx.createBuffer(1,data.length,ctx.sampleRate);buf.getChannelData(0).set(data);
        const s=ctx.createBufferSource();s.buffer=buf;s.loop=true;param.value=0;s.connect(param);osc.push(s);nodes.push(s);
      }
      for(const phase of [0,.5]){
        const d=ctx.createDelay(.12),g=ctx.createGain(),m=modulation(ctx.sampleRate,phase);nodes.push(d,g);
        src.connect(d);d.connect(g);g.connect(sum);control(m.delay,d.delayTime);control(m.gain,g.gain);
      }
      const when=ctx.currentTime+.015;osc.forEach(s=>s.start(when));
      return {stream:dest.stream,dispose};
    }catch{dispose();return null;}
  }
  const api={modulation,deepenStream};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  global.JarvisVoiceDepth=api;
})(typeof window!=='undefined'?window:globalThis);
