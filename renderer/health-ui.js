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
// Asked for by voice or text: this week so far beside the same days of last week.
function weeks(root,o){
 const pt=o.lang==='pt',w=o.weeks,box=el('section','healthWeeks');
 box.append(el('h3','',pt?'Sua corrida: esta semana e a passada':'Your running: this week and last'));
 if(!w){box.append(el('p','hudNote',o.failed?(pt?'O Garmin não respondeu.':'Garmin did not answer.'):(pt?'O Garmin não devolveu as suas atividades.':'Garmin did not return your activities.')));root.append(box);return box;}
 const a=w.thisWeek,b=w.sameDays,n=(v,d)=>v.toLocaleString(pt?'pt-BR':'en-GB',{maximumFractionDigits:d}),time=s=>Math.floor(s/3600)+'h'+String(Math.floor(s%3600/60)).padStart(2,'0');
 const pace=global.JarvisGarmin.paceText,list=el('dl','weekFigures');
 // better: 1 when more is better, -1 when less is, 0 when it is neither.
 for(const [name,key,show,better] of [[pt?'Distância':'Distance','km',v=>n(v,1)+' km',1],[pt?'Corridas':'Runs','runs',v=>n(v,0),1],[pt?'Tempo':'Time','seconds',time,1],
  [pt?'Ritmo médio':'Average pace','pace',v=>pace(v)+' /km',-1],[pt?'Frequência média':'Average heart rate','heart',v=>n(v,0)+' bpm',0],[pt?'Corrida mais longa':'Longest run','longestKm',v=>n(v,1)+' km',1]]){
  const now=a[key],old=b[key],item=el('div','weekFigure'),known=now!==null&&old!==null&&Math.abs(now-old)>1e-6;
  item.append(el('dt','',name),el('dd','',now===null?'—':show(now)));
  const was=el('dd','weekWas',(pt?'antes ':'was ')+(old===null?'—':show(old)));
  if(known&&better)was.dataset.trend=(now-old)*better>0?'up':'down';
  item.append(was);list.append(item);
 }
 box.append(list,el('p','hudNote',(pt?'Até agora, contra os mesmos dias da semana passada. A semana passada inteira: ':'So far, against the same days of last week. All of last week: ')+
  (w.lastWeek.km===null?'—':n(w.lastWeek.km,1)+' km')+(pt?' em ':' in ')+(w.lastWeek.runs===null?'—':w.lastWeek.runs)+(w.lastWeek.runs===1?(pt?' corrida.':' run.'):(pt?' corridas.':' runs.'))));
 root.append(box);return box;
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
global.JarvisHealthUI={hero,weeks,charts,source};
})(typeof window!=='undefined'?window:globalThis);
