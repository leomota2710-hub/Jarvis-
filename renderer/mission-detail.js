(function(global){
'use strict';
function mount(root,id,lang,opts,close){
 const P=global.JarvisMissionProgress,spec=P.specs[id],pt=lang==='pt',l=(a,b)=>pt?a:b;
 const e=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const btn=(t,fn)=>{const b=e('button','dashButton',t);b.type='button';b.onclick=fn;return b;};
 const fmt=n=>n==null?'—':Number(n.toFixed(1)).toLocaleString(pt?'pt-BR':'en-GB');
 let data=P.load(opts.load(),id),error='';
 function save(next){const all=opts.load()||{};if(opts.save({...all,[id]:next})){data=next;error='';return true;}error=l('Não foi possível salvar neste Mac.','Could not save on this Mac.');return false;}
 function render(){
  root.replaceChildren();const head=e('div','missionDetailHead');head.append(e('h2','',opts.labels?.[id]||spec.title),btn(l('Fechar','Close'),close));root.append(head);
  root.append(e('p','missionLead',id==='mountain'?l('Expedição alpina · objetivo pessoal','Alpine expedition · personal goal'):l('Distância completa · 3,8 km natação · 180 km bike · 42,2 km corrida','Full distance · 3.8 km swim · 180 km bike · 42.2 km run')));
  const metrics=e('div','missionStats');
  for(const s of P.stats(data.logs,spec.sports)){const card=e('div','missionStat');card.append(e('span','',spec.sports[s.sport][pt?0:1]),e('strong','',fmt(s.minutes/60)+' h'),e('small','',s.count+l(' sessões',' sessions')+(s.km==null?'':' · '+fmt(s.km)+' km')+(s.longest==null?'':' · '+l('maior ','longest ')+fmt(s.longest)+' km')+(s.elevation==null?'':' · ↑ '+fmt(s.elevation)+' m')));metrics.append(card);}root.append(metrics);
  root.append(e('h3','',l('Evolução · últimas 8 semanas','Progress · last 8 weeks')));
  const weekly=P.weeks(data.logs),chart=e('div','missionWeeks'),max=Math.max(1,...weekly.map(w=>w.minutes));
  for(const w of weekly){const column=e('div','missionWeek'),bar=e('div','missionWeekBar'),fill=e('div');fill.style.height=(100*w.minutes/max)+'%';bar.append(fill);column.append(e('span','',fmt(w.minutes/60)+'h'),bar,e('small','',w.start.slice(5)));chart.append(column);}root.append(chart);
  if(!data.logs.length)root.append(e('p','missionLead',l('Nenhum treino registrado ainda. Adicione suas sessões para ver a evolução real.','No workouts logged yet. Add your sessions to see actual progress.')));
  root.append(e('p','missionLead',l('Histórico manual, salvo neste Mac. O Garmin mostra recuperação na área de Saúde; não fornece automaticamente estes treinos.','Manual history, saved on this Mac. Garmin shows recovery in Health; these workouts are not imported automatically.')));
  const check=e('div','missionChecklist'),title=e('h3','',l('Marcos de preparação','Preparation milestones')+' · '+data.done.length+'/'+spec.steps.length);check.append(title);
  const track=e('div','missionTrack'),fill=e('div');fill.style.width=(100*data.done.length/spec.steps.length)+'%';track.append(fill);check.append(track);
  for(const [key,a,b] of spec.steps){const row=e('label','missionCheck'),input=e('input');input.type='checkbox';input.checked=data.done.includes(key);input.onchange=()=>{save({...data,done:input.checked?[...data.done,key]:data.done.filter(k=>k!==key)});render();};row.append(input,e('span','',l(a,b)));check.append(row);}
  check.append(e('p','missionLead',l('Checklist de planejamento, não índice de aptidão ou segurança. Decisões de treino e expedição devem ser revisadas com profissionais e guia.','Planning checklist, not a fitness or safety score. Review training and expedition decisions with qualified professionals and guide.')));root.append(check);
  const form=e('form','missionForm');form.append(e('h3','',l('Registrar treino','Log workout')));
  const fields=e('div','missionFields');
  function field(name,type,placeholder){const label=e('label','');label.append(e('span','',name));const input=e('input','dashInput');input.type=type;if(placeholder)input.placeholder=placeholder;label.append(input);fields.append(label);return input;}
  const date=field(l('Data','Date'),'date');date.value=P.dateKey();date.max=P.dateKey();date.required=true;
  const lab=e('label','');lab.append(e('span','',l('Modalidade','Discipline')));const sport=e('select','dashInput');for(const [key,names] of Object.entries(spec.sports)){const o=e('option','',names[pt?0:1]);o.value=key;sport.append(o);}lab.append(sport);fields.append(lab);
  const mins=field(l('Duração (min)','Duration (min)'),'number');mins.required=true;mins.min=1;mins.max=1440;mins.step=1;
  const km=field(l('Distância (km, opcional)','Distance (km, optional)'),'number');km.min=0;km.max=1000;km.step=.01;
  const elev=id==='mountain'?field(l('Ganho de elevação (m, opcional)','Elevation gain (m, optional)'),'number'):null;if(elev){elev.min=0;elev.max=15000;elev.step=1;}
  form.append(fields);const submit=e('button','dashButton selected',l('Salvar treino','Save workout'));submit.type='submit';form.append(submit);const msg=e('p','missionLead',error);msg.setAttribute('role','status');form.append(msg);
  form.onsubmit=ev=>{ev.preventDefault();const record=P.cleanLog(id,{id:crypto.randomUUID(),date:date.value,sport:sport.value,minutes:mins.value,km:km.value,elevation:elev?.value});if(!record||data.logs.length>=2000){msg.textContent=l('Verifique os valores ou o limite de registros.','Check values or log limit.');return;}if(save({...data,logs:[record,...data.logs]}))render();else msg.textContent=error;};root.append(form);
  root.append(e('h3','',l('Histórico de sessões','Session history')));
  for(const x of [...data.logs].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30)){const row=e('div','missionHistory');row.append(e('span','',x.date+' · '+spec.sports[x.sport][pt?0:1]+' · '+fmt(x.minutes)+' min'+(x.km==null?'':' · '+fmt(x.km)+' km')+(x.elevation==null?'':' · ↑ '+fmt(x.elevation)+' m')),btn(l('Excluir','Delete'),()=>{if(confirm(l('Excluir este treino?','Delete this workout?'))){save({...data,logs:data.logs.filter(r=>r.id!==x.id)});render();}}));root.append(row);}
  if(data.logs.length>30)root.append(e('p','missionLead',l('Mostrando 30 sessões mais recentes. Totais incluem todos os registros.','Showing the latest 30 sessions. Totals include all records.')));
 }
 render();
}
global.JarvisMissionDetail={mount};
})(typeof window!=='undefined'?window:globalThis);
