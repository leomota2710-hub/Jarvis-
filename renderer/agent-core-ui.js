(function(global){
'use strict';
function mount(root,opts){
 const C=global.JarvisAgentCore,pt=opts.lang==='pt',l=(a,b)=>pt?a:b;
 const e=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const button=(t,fn,cls='dashButton')=>{const b=e('button',cls,t);b.type='button';b.onclick=fn;return b;};
 const field=(tag,label,max)=>{const input=e(tag,'dashInput');if(max)input.maxLength=max;input.setAttribute('aria-label',label);const wrap=e('label','strategyField');wrap.append(e('span','',label),input);return {wrap,input};};
 function select(label,values){const f=field('select',label);for(const [v,t] of values){const o=e('option','',t);o.value=v;f.input.append(o);}return f;}
 const status=e('p','dashMeta'),view=e('div','coreContent');status.setAttribute('role','status');
 const title=e('div','coreHeading');title.append(e('div','dashEyebrow','AGENT CORE'),e('p','dashMeta',l('Tarefas de texto sob sua autorização.','Text tasks under your authorization.')));
 root.append(title,status,view);
 let data={agents:[],jobs:[],missions:[]},busy=false,gen=0,mode='',filter='all',agentSelected='',warSelected='',agentFilter='',poll=0;
 const draft={goal:opts.goal||'',model:'',budget:0};
 const statuses={queued:l('Na fila','Queued'),running:l('Executando','Running'),review:l('A revisar','Review'),accepted:l('Aprovado','Accepted'),failed:l('Falhou','Failed'),interrupted:l('Interrompido','Interrupted'),cancelled:l('Cancelado','Cancelled'),rejected:l('Rejeitado','Rejected')};
 const errors={invalid:l('Confira os campos; não inclua credenciais.','Check fields; do not include credentials.'),duplicate:l('Já existe um agente com esse nome.','An agent with that name already exists.'),busy:l('Aguarde a tarefa atual.','Wait for the current task.'),'active-jobs':l('Cancele ou finalize as tarefas antes de excluir.','Cancel or finish tasks before deleting.'),'referenced-or-running':l('Tarefa em execução ou usada por outra tarefa.','Running or referenced by another task.'),dependency:l('A entrega anterior precisa estar aprovada.','The preceding deliverable must be accepted.')};
 function report(r,success){status.textContent=r.ok?(success||l('Salvo.','Saved.')):(errors[r.error]||l('Operação indisponível. Verifique as configurações.','Operation unavailable. Check settings.'));}
 async function load(){
  clearTimeout(poll);const n=++gen,r=await opts.call('core-list');
  if(!root.isConnected||n!==gen)return;
  if(!r.ok){data={agents:[],jobs:[],missions:[]};view.replaceChildren(e('p','dashEmpty',l('Agent Core indisponível.','Agent Core unavailable.')),button(l('Tentar novamente','Try again'),load));return;}
  const stamp=x=>JSON.stringify([x.agents.map(a=>[a.id,a.name,a.mission,a.output]),x.jobs.map(j=>[j.id,j.status,j.cost,j.finished,j.error,j.provider,j.model]),x.missions.map(m=>[m.id,m.status,m.step,m.spent,m.held,m.tasks.map(t=>[t.status,t.revised])])]);const changed=stamp(data)!==stamp(r);data=r;if(changed||!view.children.length)paint();
  if([...data.jobs,...data.missions].some(j=>j.status==='running'))poll=setTimeout(function tick(){if(!root.isConnected||root.closest('#panelView')?.hidden)return;if(mode||document.hidden){poll=setTimeout(tick,2500);return;}void load();},2500);
 }
 async function mutate(action,p,success){
  if(busy)return;busy=true;
  try{const r=await opts.call(action,p);if(!root.isConnected)return;report(r,success);if(r.ok){if(action==='core-job-create'){filter='queued';agentFilter='';}mode='';busy=false;await load();}}
  finally{busy=false;}
 }
 function beginTask(id=''){agentSelected=id;warSelected=id||warSelected;mode='task';paint();root.querySelector('.coreForm')?.scrollIntoView({block:'nearest'});}
 function paint(){
  view.replaceChildren();
  // Mission steps appear on the map and in the queue, but only the commander runs them.
  const K=global.JarvisCommander,mission=data.missions.find(m=>m.status==='running'),everything=[...data.missions.flatMap(K.asJobs),...data.jobs];
  const c=C.counts(everything);
  if(opts.mission)global.JarvisCommanderUI.mount(view,{lang:opts.lang,missions:data.missions,busy:c.running>0,draft,...opts.mission,
   notify:t=>{status.textContent=t;},
   start:async p=>{const r=await opts.mission.start(p);if(r.ok)draft.goal='';if(root.isConnected){report(r,l('Missão em andamento. Você pode fechar este painel.','Mission under way. You may close this panel.'));await load();}},
   stop:()=>{opts.mission.stop();status.textContent=l('Parando a missão…','Stopping the mission…');},
   remove:id=>mutate('core-mission-remove',{id})});
  const scrollQueue=()=>root.querySelector('.coreQueueHead')?.scrollIntoView({block:'start'});
  global.JarvisWarRoom.mount(view,{agents:data.agents,jobs:everything,focus:mission?['chief',...mission.tasks.map(t=>t.agent.id)]:[]},{lang:opts.lang,selected:warSelected,
   select:id=>{warSelected=id;},delegate:beginTask,
   filter:f=>{filter=f;agentFilter='';mode='';paint();scrollQueue();},
   agentJobs:id=>{agentFilter=id;warSelected=id;filter='all';mode='';paint();scrollQueue();}});
  const controls=e('div','dashActions');
  controls.append(button(l('+ Criar agente','+ Create agent'),()=>{mode='agent';paint();},'dashButton selected'),button(l('+ Nova tarefa','+ New task'),()=>beginTask()),button(l('Atualizar','Refresh'),load));
  view.append(controls);
  if(mode==='agent'){
   const f=e('form','coreForm'),name=field('input',l('Nome do agente','Agent name'),60),mission=field('textarea',l('O que ele faz?','What does it do?'),600),output=field('textarea',l('O que deve entregar?','What should it deliver?'),600);
   name.input.placeholder=l('Ex.: Social Media','E.g. Social Media');mission.input.placeholder=l('Ex.: transformar minhas ideias em posts','E.g. turn my ideas into posts');output.input.placeholder=l('Ex.: 3 legendas com sugestões de imagem','E.g. 3 captions with image suggestions');
   for(const v of [name,mission,output])v.input.required=true;
   mission.input.rows=3;output.input.rows=2;
   const submit=e('button','dashButton selected',l('Criar agente','Create agent'));submit.type='submit';
   f.append(e('h3','',l('Novo agente personalizado','New custom agent')),name.wrap,mission.wrap,output.wrap,e('p','dashMeta',l('Permissão: produzir texto. Sem acesso automático a arquivos, contas, computador ou internet.','Permission: produce text. No automatic access to files, accounts, computer or web.')),submit,button(l('Cancelar','Cancel'),()=>{mode='';paint();}));
   f.onsubmit=ev=>{ev.preventDefault();mutate('core-agent-create',{name:name.input.value,mission:mission.input.value,output:output.input.value},l('Agente criado. Selecione Delegar para começar.','Agent created. Select Delegate to begin.'));};view.append(f);
  }
  if(mode==='task'){
   const f=e('form','coreForm'),agent=select(l('Agente responsável','Assigned agent'),data.agents.map(a=>[a.id,a.name])),task=field('textarea',l('Tarefa','Task'),600),parent=select(l('Usar entrega anterior aprovada (opcional)','Use approved prior deliverable (optional)'),[['',l('Nenhuma','None')],...data.jobs.filter(j=>j.status==='accepted').map(j=>[j.id,j.agent.name+' · '+j.task.slice(0,100)])]);
   if(agentSelected)agent.input.value=agentSelected;task.input.required=true;task.input.rows=3;task.input.placeholder=l('Descreva o trabalho que deseja…','Describe the work you want…');
   const submit=e('button','dashButton selected',l('Adicionar à fila','Add to queue'));submit.type='submit';
   f.append(e('h3','',l('Delegar tarefa','Delegate task')),agent.wrap,task.wrap,parent.wrap,submit,button(l('Cancelar','Cancel'),()=>{mode='';paint();}));
   f.onsubmit=ev=>{ev.preventDefault();mutate('core-job-create',{agentId:agent.input.value,task:task.input.value,parentId:parent.input.value,lang:opts.lang},l('Tarefa na fila. Nenhuma chamada de IA ainda.','Task queued. No AI request yet.'));};view.append(f);
  }
  const roster=e('div','coreRoster');
  for(const a of data.agents){
   const card=e('article','coreAgent'),head=e('div','coreAgentHead'),identity=global.JarvisWarRoom.identity(a),symbol=e('div','coreMonogram warRosterMark'+(identity.badge==='dev'?' warDevBadge':''),identity.mark);symbol.style.setProperty('--identity',identity.color);
   const info=e('div');const role=e('span','warRosterRole',identity[pt?'pt':'en']);role.style.setProperty('--identity',identity.color);info.append(e('h3','',a.name),role);head.append(symbol,info);card.append(head,e('p','',a.mission));
   const b=e('div','dashActions');b.append(button(l('Delegar','Delegate'),()=>beginTask(a.id)));
   if(!a.builtin)b.append(button(l('Excluir','Delete'),()=>{if(confirm(l('Excluir este agente? O histórico será mantido.','Delete this agent? History will remain.')))mutate('core-agent-remove',{id:a.id});}));
   card.append(b);roster.append(card);
  }
  const rosterDetails=e('details','dashDetails');rosterDetails.append(e('summary','',l('Gerenciar equipe','Manage team')+' · '+data.agents.length),roster);view.append(rosterDetails);
  const total=everything.reduce((n,j)=>n+(typeof j.cost==='number'?j.cost:0),0),unknown=everything.filter(j=>j.started&&j.cost===null).length;
  const header=e('div','coreQueueHead');header.append(e('h3','',l('Fila e entregas','Queue & deliverables')),e('span','dashMeta',l('Custo registrado (estimativa): ','Recorded cost (estimate): ')+'$'+total.toFixed(5)+(unknown?' · '+unknown+l(' sem custo confirmado',' without confirmed cost'):'')));
  if(agentFilter){const agent=data.agents.find(a=>a.id===agentFilter);header.append(e('span','dashMeta',agent?.name||l('Agente removido','Removed agent')),button(l('Limpar filtro','Clear filter'),()=>{agentFilter='';paint();}));}
  view.append(header);
  const filters=e('div','dashActions');for(const [k,t] of [['all',l('Todas','All')],['queued',statuses.queued],['running',statuses.running],['review',statuses.review],['accepted',statuses.accepted],['failed',statuses.failed],['interrupted',statuses.interrupted],['rejected',statuses.rejected],['cancelled',statuses.cancelled]])filters.append(button(t,()=>{filter=k;paint();},'dashButton'+(filter===k?' selected':'')));view.append(filters);
  const jobs=everything.filter(j=>(filter==='all'||j.status===filter)&&(!agentFilter||j.agent.id===agentFilter));
  if(!jobs.length)view.append(e('p','dashEmpty',l('Nenhuma tarefa nesta visão.','No tasks in this view.')));
  for(const j of jobs){
   const a=e('article','coreJob'),h=e('div','dashCardHead');h.append(e('strong','',j.agent.name),e('span','coreState '+j.status,statuses[j.status]||j.status));a.append(h,e('p','coreJobTask',j.task),e('p','dashMeta',new Date(j.created).toLocaleString()));
   const parent=data.jobs.find(x=>x.id===j.parentId);
   if(parent){const d=e('details','dashDetails');d.append(e('summary','',l('Entrada da entrega anterior','Prior deliverable input')+' · '+parent.agent.name),e('pre','coreResult',C.dependencyText(parent)));a.append(d);}
   if(j.provider)a.append(e('p','dashMeta',j.provider+' · '+j.model+(typeof j.cost==='number'?' · $'+j.cost.toFixed(5)+' est.':' · '+l('custo não confirmado','cost unconfirmed'))));
   if(j.result){const d=e('details','dashDetails');d.open=j.status==='review'&&!j.mission;d.append(e('summary','',l('Entrega de texto','Text deliverable')),e('pre','coreResult',j.result));a.append(d);}
   if(j.error)a.append(e('p','dashMeta',l('Execução não concluída: ','Execution not completed: ')+j.error));
   if(j.mission){a.append(e('p','dashMeta',l('Etapa de uma missão comandada pelo Claude.','Step of a mission commanded by Claude.')));view.append(a);continue;}
   const bar=e('div','dashActions');
   if(j.status==='queued'){
    const providers=opts.providers(),p=select(l('Modelo para esta execução','Model for this run'),providers.map(v=>[v.provider,v.label+' · '+v.model]));
    const run=button(l('Autorizar e executar','Authorize & run'),async()=>{
      if(busy)return;const chosen=providers.find(v=>v.provider===p.input.value);if(!chosen)return;
      const cap=chosen.provider==='anthropic'?global.JarvisBrain.claudeMaxTokens(C.MAX_OUTPUT):C.MAX_OUTPUT;
      const estimate=global.JarvisIntelligence.estimateMessageCost(chosen.model,0,C.prompt(j,parent).length,cap);
      const costText=l(' Estimativa, não teto: ',' Estimated, not a ceiling: ')+global.JarvisIntelligence.formatCost(estimate);
      if(!confirm((pt?'Autorizar uma consulta paga a ':'Authorize one paid request to ')+chosen.label+' / '+chosen.model+'? '+l('Máximo de '+cap+' tokens de saída, incluindo o raciocínio do modelo. Serão enviados a tarefa, missão, entrega esperada e o trecho da entrega anterior (se escolhido). O cofre não será enviado.','At most '+cap+' output tokens, including the model’s reasoning. Your task, mission, expected output and prior deliverable excerpt (if chosen) are sent. Vault notes are not sent.')+costText))return;
      busy=true;run.disabled=true;
      try{const r=await opts.run(j.id,chosen,()=>{if(root.isConnected){status.textContent=l('Agente executando.','Agent running.');void load();}});if(root.isConnected){report(r,l('Execução encerrada. Confira o status e a entrega.','Run ended. Check status and deliverable.'));busy=false;await load();}}
      finally{busy=false;if(run.isConnected)run.disabled=false;}
    },'dashButton selected');
    run.disabled=!providers.length||c.running>0||busy;
    bar.append(p.wrap,run,button(l('Cancelar tarefa','Cancel task'),()=>mutate('core-cancel',{id:j.id})));
    if(!providers.length)a.append(e('p','dashMeta',l('Conecte um provedor em Settings antes de executar.','Connect a provider in Settings before running.')));
   }
   if(j.status==='review'){
    bar.append(button(l('Aprovar entrega','Accept deliverable'),()=>mutate('core-review',{id:j.id,accept:true}),'dashButton selected'),button(l('Rejeitar','Reject'),()=>mutate('core-review',{id:j.id,accept:false})));
   }
   if(j.status!=='running')bar.append(button(l('Excluir registro','Delete record'),()=>{if(confirm(l('Excluir este registro local?','Delete this local record?')))mutate('core-remove',{id:j.id});}));
   a.append(bar);view.append(a);
  }
  view.append(e('p','dashMeta',l('Fora das missões, uma tarefa por vez. Aprovação libera apenas a entrega de texto para outras tarefas. Não dá permissão para publicar, editar vídeo, gastar em compras ou executar comandos.','Outside missions, one job at a time. Acceptance only releases the text deliverable to other tasks. It does not grant publishing, video editing, purchase or command execution permissions.')));
 }
 load();
}
global.JarvisAgentCoreUI={mount};
})(typeof window!=='undefined'?window:globalThis);
