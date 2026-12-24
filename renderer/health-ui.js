// Health · Garmin panel. The mountain at the top is the Body Battery: it is lit
// from the base up to today's number, and dark above it.
(function(global){
'use strict';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!=null)n.textContent=t;return n;};
const still=()=>global.matchMedia('(prefers-reduced-motion: reduce)').matches||document.body.dataset.performance==='eco'||document.body.dataset.effectivePerformance==='eco';
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
// Fills once when the panel opens, then stays still: no work while he reads.
function light(canvas,mark,value){
 const c=canvas.getContext('2d');if(!c||!global.JarvisVoid)return;
 const w=760,h=400,target=valid(value)?value/100:0;canvas.width=w*2;canvas.height=h*2;c.scale(2,2);
 const place=level=>{if(mark)mark.style.top=global.JarvisVoid.lightLine(level,h)/h*100+'%';};
 if(!target||still()){global.JarvisVoid.mountain(c,target,w,h);place(target);return;}
 const start=performance.now();
 (function frame(){
  if(!canvas.isConnected)return;
  const p=Math.min(1,(performance.now()-start)/1500),level=target*(1-Math.pow(1-p,3));
  global.JarvisVoid.mountain(c,level,w,h);place(level);
  if(p<1)setTimeout(()=>requestAnimationFrame(frame),24);
 })();
}
function hero(root,o){
 const pt=o.lang==='pt',v=o.verdict,battery=o.summary?.bodyBattery;
 const box=el('section','healthHero verdict-'+v.verdict),text=el('div','healthCall'),scene=el('div','healthPeak'),canvas=el('canvas');
 text.append(el('h3','healthVerdict',v.headline),el('p','healthLead',v.lines[0]));
 const facts=v.lines.slice(1);
 if(facts.length){const ul=el('ul','healthWhy');for(const line of facts)ul.append(el('li',line.length>60?'long':null,line));text.append(ul);}
 const go=el('button','verdictExplain',pt?'Pedir explicação ao JARVIS':'Ask JARVIS to explain');go.type='button';go.onclick=o.explain;
 const how=el('details','healthDetails');how.append(el('summary',null,pt?'Fontes e método':'Sources and method'));for(const s of v.sources)how.append(el('p','hudNote',s));
 text.append(go,how);
 const mark=el('div','healthLevel');
 mark.append(el('strong','',valid(battery)?String(Math.round(battery)):'—'),el('span','','Body Battery'));
 if(!valid(battery)){mark.classList.add('none');mark.append(el('small','',pt?'A montanha acende quando o Garmin enviar a leitura.':'The mountain lights up when Garmin sends a reading.'));}
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label',valid(battery)?(pt?'Montanha iluminada até ':'Mountain lit up to ')+Math.round(battery)+'%':(pt?'Montanha apagada, sem leitura':'Mountain unlit, no reading'));
 scene.append(canvas,mark);box.append(text,scene);root.append(box);
 light(canvas,valid(battery)?mark:null,battery);
 return box;
}
function charts(root,o){
 const box=el('div','healthGraphics');
 box.innerHTML=global.JarvisHealthCharts.healthGraphics(o.series,o.summary,o.performance,o.lang,o.day); // every value is escaped there
 root.append(box);
}
function source(root,o){
 const pt=o.lang==='pt',box=el('details','healthDetails source');
 box.append(el('summary',null,pt?'Números da semana e origem dos dados':'The week in numbers and where they come from'));
 const table=el('div','hcScroll');table.innerHTML=global.JarvisHealthCharts.healthTable(o.series,o.lang);
 const ul=el('ul');for(const line of o.lines)ul.append(el('li',null,line));
 box.append(table,ul);
 if(o.diagnostics?.length)box.append(el('p','hudNote','Garmin: '+o.diagnostics.join(' · ')));
 root.append(box);
}
global.JarvisHealthUI={hero,charts,source};
})(typeof window!=='undefined'?window:globalThis);
