(function(global){
'use strict';
function mount(root,opts){
 const R=global.JarvisReflection,pt=opts.lang==='pt',l=(a,b)=>pt?a:b;
 const e=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const button=(t,fn)=>{const b=e('button','dashButton',t);b.type='button';b.onclick=fn;return b;};
 const today=global.JarvisDashboard.dateKey(new Date());
 let date=R.yesterday(),generation=0,busy=false;
 const title=e('div','reflectionHead'),status=e('p','dashMeta'),view=e('div','reflectionContent');
 title.append(e('div','dashEyebrow','Reflection'),e('h2','',l('Revisão diária','Daily review')),e('p','',l('O que ficou registrado, o que precisa de revisão e qual pode ser o próximo passo.','What was recorded, what needs review and what could come next.')));
 status.setAttribute('role','status');root.append(title,status,view);
 async function paint(){
  const gen=++generation;view.replaceChildren(e('p','dashMeta',l('Carregando revisão…','Loading review…')));
  const [live,archive]=await Promise.all([Promise.resolve().then(()=>opts.build(date)).catch(()=>null),opts.call('reflection-list').catch(()=>({ok:false}))]);
  if(!root.isConnected||gen!==generation)return;
  view.replaceChildren();
  if(!live||!archive?.ok){view.append(e('p','dashMeta',l('Revisão indisponível. Verifique a leitura da memória ou o banco local.','Review unavailable. Check memory reading or the local database.')),button(l('Tentar novamente','Try again'),paint));return;}
  const stored=archive.rows.find(r=>r.date===date),snap=live.snapshot;
  const toolbar=e('div','reflectionToolbar'),input=e('input','dashInput');input.type='date';input.value=date;input.max=today;input.setAttribute('aria-label',l('Data da revisão','Review date'));
  input.onchange=()=>{if(global.JarvisDashboard.parseKey(input.value)&&input.value<=today){date=input.value;paint();}};
  toolbar.append(button(l('Ontem','Yesterday'),()=>{date=R.yesterday();paint();}),button(l('Hoje','Today'),()=>{date=today;paint();}),input);
  if(stored)toolbar.append(e('span','dashMeta',l('Revisão salva','Saved review')));
  view.append(toolbar);
  const label=e('label','mnemoToggle'),check=e('input');check.type='checkbox';check.checked=opts.auto();check.onchange=()=>{if(!opts.setAuto(check.checked)){check.checked=!check.checked;status.textContent=l('Não foi possível salvar a preferência.','Could not save preference.');}else status.textContent=l('Preferência atualizada.','Preference updated.');};label.append(check,e('span','',l('Salvar revisão de ontem automaticamente enquanto o JARVIS estiver aberto (com leitura, escrita e proatividade ativadas).','Save yesterday’s review automatically while JARVIS is open (with reading, writing and proactive mode enabled).')));view.append(label);
  const metricGrid=(s,items)=>{const grid=e('div','reflectionGrid');for(const [key,name] of items){const card=e('div','reflectionMetric');card.append(e('strong','',s.count[key]===null?'—':String(s.count[key])),e('span','',name));grid.append(card);}return grid;};
  view.append(e('h3','',l('Registros de ','Records for ')+date),metricGrid(snap,[['journal',l('Conversas no diário','Journal exchanges')],['localEvents',l('Eventos locais previstos','Local scheduled events')],['vaultEvents',l('Eventos do cofre previstos','Vault scheduled events')],['mountain',l('Treinos Mont Blanc','Mont Blanc logs')],['ironman',l('Treinos IRONMAN','IRONMAN logs')],['approvedUpdates',l('Memórias atualizadas','Updated memories')],['doneTasks',l('Tarefas marcadas concluídas','Tasks marked done')]]));
  view.append(e('p','dashMeta',l('Zero significa nenhum registro encontrado na fonte consultada; — significa indisponível. Agenda não comprova presença; treinos são registros manuais. O diário pode estar incompleto.','Zero means no records found in the source checked; — means unavailable. Scheduled events do not prove attendance; workouts are manual logs. The journal may be incomplete.')));
  view.append(e('h3','',l('Situação atual · não histórica','Current situation · not historical')),metricGrid(snap,[['goals',l('Metas aprovadas','Approved goals')],['pending',l('Memórias a revisar','Memories to review')],['awaiting',l('Aguardando autorização','Awaiting approval')],['openTasks',l('Tarefas abertas','Open tasks')]]));
  const sources=e('p','dashMeta',l('Data do briefing no cofre: ','Vault briefing date: ')+(snap.briefingDate||l('indisponível','unavailable')));view.append(sources);
  if(live.goals.length||live.tasks.length){const d=e('details','reflectionDetails');d.append(e('summary','',l('Ver metas e tarefas registradas','View recorded goals and tasks')));
   for(const g of live.goals)d.append(e('p','',g.text));for(const t of live.tasks)d.append(e('p','',t.agent+' · '+t.status+' · '+t.task));view.append(d);}
  const next=e('div','reflectionNext');next.append(e('h3','',l('Próximos passos sugeridos','Suggested next steps')));const ul=e('ol');for(const code of snap.priorities)ul.append(e('li','',R.label(code,opts.lang)));next.append(ul);view.append(next);
  if(stored){const d=e('details','reflectionDetails');d.append(e('summary','',l('Ver instantâneo salvo','View saved snapshot')+' · '+new Date(stored.snapshot.capturedAt).toLocaleString()),metricGrid(stored.snapshot,[['journal',l('Conversas','Exchanges')],['mountain','Mont Blanc'],['ironman','IRONMAN'],['approvedUpdates',l('Memórias','Memories')],['openTasks',l('Tarefas abertas na captura','Open tasks at capture')]]));for(const code of stored.snapshot.priorities)d.append(e('p','',R.label(code,opts.lang)));view.append(d);}
  const form=e('form','mnemoForm'),learning=e('textarea','dashInput'),nextStep=e('textarea','dashInput');learning.rows=2;nextStep.rows=2;learning.maxLength=nextStep.maxLength=600;learning.value=stored?.learning||'';nextStep.value=stored?.nextStep||'';
  learning.placeholder=l('O que aprendi ou o que funcionou?','What did I learn or what worked?');nextStep.placeholder=l('Qual ação decidi priorizar?','What action did I decide to prioritise?');learning.setAttribute('aria-label',learning.placeholder);nextStep.setAttribute('aria-label',nextStep.placeholder);
  const submit=e('button','dashButton selected',l('Salvar revisão','Save review'));submit.type='submit';form.append(e('h3','',l('Minha reflexão (opcional)','My reflection (optional)')),learning,nextStep,submit);view.append(form);
  if(stored?.learning)view.append(button(l('Guardar aprendizado na memória','Save lesson to memory'),async()=>{
    if(!confirm(l('Transformar este aprendizado salvo em memória reflexiva aprovada?','Turn this saved lesson into an approved reflective memory?')))return;
    const r=await opts.call('add',{kind:'reflective',text:stored.learning});
    if(root.isConnected)status.textContent=r.ok?l('Aprendizado disponível na memória aprovada.','Lesson available in approved memory.'):r.error==='duplicate'?l('Este aprendizado já está na memória.','This lesson is already in memory.'):l('Não foi possível guardar.','Could not save.');
  }));
  form.onsubmit=async ev=>{ev.preventDefault();if(busy)return;busy=true;try{const r=await opts.call('reflection-save',{snapshot:snap,learning:learning.value.trim(),nextStep:nextStep.value.trim()});if(!root.isConnected)return;status.textContent=r.ok?l('Revisão salva no Mac.','Review saved on this Mac.'):l('Não foi possível salvar. Verifique o texto (sem credenciais) e as opções de memória.','Could not save. Check the text (no credentials) and memory settings.');if(r.ok)paint();}finally{busy=false;}};
  const history=e('details','reflectionDetails');history.append(e('summary','',l('Histórico de revisões','Review history')+' · '+archive.rows.length));
  for(const row of archive.rows){const line=e('div','reflectionHistory');line.append(button(row.date,()=>{date=row.date;paint();}),button(l('Excluir','Delete'),async()=>{if(confirm(l('Excluir esta revisão local?','Delete this local review?'))){const r=await opts.call('reflection-remove',{date:row.date});if(r.ok)paint();else status.textContent=l('Não foi possível excluir.','Could not delete.');}}));history.append(line);}view.append(history,e('p','dashMeta',l('Análise por regras locais, sem nova chamada à IA. A revisão não altera as notas nem executa tarefas.','Local rule-based review, no new AI call. Does not change notes or execute tasks.')));
 }
 paint();
}
global.JarvisReflectionUI={mount};
})(typeof window!=='undefined'?window:globalThis);
