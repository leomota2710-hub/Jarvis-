(function(global){
'use strict';
function mount(root,opts){
 const S=global.JarvisStrategy,pt=opts.lang==='pt',l=(a,b)=>pt?a:b;
 const e=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const button=(t,fn)=>{const b=e('button','dashButton',t);b.type='button';b.onclick=fn;return b;};
 const status=e('p','dashMeta'),view=e('div','strategyContent');status.setAttribute('role','status');
 root.append(e('div','dashEyebrow','STRATEGOS'),e('h2','strategyTitle',l('Direção estratégica','Strategic direction')),status,view);
 let goals=[],editing=null,busy=false,generation=0;
 const blank=()=>({title:'',blocker:'',due:'',priority:2,status:'active',milestones:[]});
 const field=(tag,label,value,type,max)=>{const input=e(tag,'dashInput');if(type)input.type=type;if(max)input.maxLength=max;input.value=value;input.setAttribute('aria-label',label);const wrap=e('label','strategyField');wrap.append(e('span','',label),input);return {wrap,input};};
 function select(label,values,value){const f=field('select',label,'');for(const [v,t] of values){const o=e('option','',t);o.value=v;f.input.append(o);}f.input.value=value;return f;}
 async function load(){
  const gen=++generation;const r=await opts.call('strategy-list');
  if(!root.isConnected||gen!==generation)return;
  if(!r.ok){view.replaceChildren(e('p','dashEmpty',l('Plano local indisponível.','Local plan unavailable.')),button(l('Tentar novamente','Try again'),load));return;}
  goals=r.goals;paint();
 }
 async function mutate(action,payload){
  if(busy)return;busy=true;
  try{const r=await opts.call(action,payload);
   if(!root.isConnected)return;
   status.textContent=r.ok?l('Plano salvo neste Mac.','Plan saved on this device.'):r.error==='open-milestones'?l('Conclua todas as etapas antes de concluir a meta.','Complete all milestones before completing the goal.'):l('Não foi possível salvar. Confira os campos, permissões e limites; não inclua credenciais.','Could not save. Check fields, permissions and limits; do not include credentials.');
   if(r.ok){editing=null;await load();}
  }finally{busy=false;}
 }
 function begin(g){editing=JSON.parse(JSON.stringify(g||blank()));paint();root.querySelector('.strategyForm')?.scrollIntoView({block:'nearest'});}
 function paint(){
  view.replaceChildren();
  const s=S.summarize(goals),metrics=e('div','reflectionGrid');
  for(const [v,t] of [[s.active,l('Metas ativas','Active goals')],[s.overdue,l('Com prazo vencido','With overdue dates')],[s.blocked,l('Com impedimento','Blocked')],[s.completed,l('Etapas concluídas · 7 dias','Milestones completed · 7 days')]]){
   const c=e('div','reflectionMetric');c.append(e('strong','',String(v)),e('span','',t));metrics.append(c);
  }view.append(metrics);
  if(s.active){const focus=e('div','reflectionNext');focus.append(e('h3','',l('Prioridade sugerida','Suggested priority')),e('p','',s.pick?s.pick.g.title+' — '+s.pick.next.text:l('Revise os impedimentos ou escolha uma nova etapa.','Review blockers or choose a new milestone.')));view.append(focus);}
  const weekly=e('section','strategyWeekly');weekly.append(e('h3','',l('Próximos 7 dias','Next 7 days')));
  const items=s.rows.flatMap(r=>r.upcoming.map(m=>({m,g:r.g}))).sort((a,b)=>a.m.due.localeCompare(b.m.due));
  if(!items.length)weekly.append(e('p','dashMeta',l('Nenhuma etapa com prazo nos próximos 7 dias.','No milestones due in the next 7 days.')));
  for(const {m,g} of items)weekly.append(e('p','',m.due+' · '+g.title+' — '+m.text));
  view.append(weekly);
  const actions=e('div','dashActions');actions.append(button(l('Nova meta','New goal'),()=>begin()));
  const imports=select(l('Planejar uma memória aprovada','Plan an approved memory'),[['',l('Selecionar…','Select…')],...(opts.memories||[]).map(m=>[m.id,m.text])],'');
  const use=button(l('Usar memória','Use memory'),()=>{const m=opts.memories?.find(m=>m.id===imports.input.value);if(m)begin({...blank(),title:m.text.slice(0,160)});});actions.append(imports.wrap,use);view.append(actions);
  if(editing){
   const draft=editing,form=e('form','strategyForm');
   const title=field('input',l('Objetivo','Goal'),draft.title,'text',160);title.input.required=true;
   const due=field('input',l('Prazo da meta (opcional)','Goal deadline (optional)'),draft.due,'date');
   const priority=select(l('Prioridade','Priority'),[['3',l('Alta','High')],['2',l('Normal','Normal')],['1',l('Baixa','Low')]],String(draft.priority));
   const state=select(l('Situação','Status'),[['active',l('Ativa','Active')],['paused',l('Pausada','Paused')],['completed',l('Concluída','Completed')]],draft.status);
   const blocker=field('textarea',l('Impedimento registrado (opcional)','Recorded blocker (optional)'),draft.blocker,null,300);blocker.input.rows=2;
   const fields=e('div','strategyFields');fields.append(due.wrap,priority.wrap,state.wrap);
   form.append(e('h3','',draft.id?l('Editar meta','Edit goal'):l('Criar meta','Create goal')),title.wrap,fields,blocker.wrap,e('h3','',l('Etapas verificáveis','Verifiable milestones')));
   const list=e('div','strategyMilestones');
   const pull=()=>{draft.title=title.input.value;draft.due=due.input.value;draft.priority=Number(priority.input.value);draft.status=state.input.value;draft.blocker=blocker.input.value;};
   function renderMilestones(){
    list.replaceChildren();
    for(const [i,m] of draft.milestones.entries()){
     const row=e('div','strategyMilestone'),check=e('input');check.type='checkbox';check.checked=m.done;check.setAttribute('aria-label',l('Etapa concluída','Milestone complete')+' '+(i+1));check.onchange=()=>m.done=check.checked;
     const text=field('input',l('Etapa','Milestone')+' '+(i+1),m.text,'text',240);text.input.required=true;text.input.oninput=()=>m.text=text.input.value;
     const date=field('input',l('Prazo','Due'),m.due,'date');date.input.onchange=()=>m.due=date.input.value;
     row.append(check,text.wrap,date.wrap,button(l('Remover','Remove'),()=>{draft.milestones.splice(i,1);renderMilestones();}));list.append(row);
    }
   }renderMilestones();form.append(list,button(l('Adicionar etapa','Add milestone'),()=>{if(draft.milestones.length<40){draft.milestones.push({text:'',due:'',done:false});renderMilestones();}}));
   const bar=e('div','dashActions'),save=e('button','dashButton selected',l('Salvar meta','Save goal'));save.type='submit';bar.append(save,button(l('Cancelar','Cancel'),()=>{editing=null;paint();}));form.append(bar);
   form.onsubmit=ev=>{ev.preventDefault();pull();mutate('strategy-save',draft);};view.append(form);
  }
  const grid=e('div','strategyGrid');
  for(const g of goals){
   const r=s.rows.find(r=>r.g.id===g.id),n=g.milestones.filter(m=>m.done).length,card=e('article','strategyGoal');
   const label=g.status==='paused'?l('Pausada','Paused'):g.status==='completed'?l('Concluída','Completed'):r?.late||r?.overdue.length?l('Prazo vencido','Overdue'):g.blocker?l('Impedimento','Blocked'):l('Ativa','Active');
   const top=e('div','dashCardHead');top.append(e('span','dashMeta',label),e('span','dashMeta',g.due||l('Sem prazo','No deadline')));card.append(top,e('h3','',g.title));
   const meter=e('progress','strategyProgress');meter.max=Math.max(g.milestones.length,1);meter.value=n;meter.setAttribute('aria-label',l('Etapas concluídas','Milestones complete'));card.append(meter,e('p','dashMeta',n+'/'+g.milestones.length+l(' etapas marcadas concluídas',' milestones checked')));
   if(g.blocker)card.append(e('p','',l('Impedimento: ','Blocker: ')+g.blocker));
   if(r?.stale)card.append(e('p','dashMeta',l('7+ dias sem nova etapa concluída.','7+ days without a newly completed milestone.')));
   for(const m of g.milestones){const row=e('label','mnemoToggle'),check=e('input');check.type='checkbox';check.checked=m.done;check.disabled=busy||g.status==='completed';check.onchange=()=>{check.disabled=true;mutate('strategy-save',{...g,milestones:g.milestones.map(x=>x.id===m.id?{...x,done:check.checked}:x)}).finally(()=>{if(check.isConnected){check.checked=m.done;check.disabled=false;}});};row.append(check,e('span','',m.text+(m.due?' · '+m.due:'')));card.append(row);}
   const bar=e('div','dashActions');bar.append(button(l('Editar','Edit'),()=>begin(g)),button(l('Excluir','Delete'),()=>{if(confirm(l('Excluir esta meta e suas etapas locais?','Delete this local goal and its milestones?')))mutate('strategy-remove',{id:g.id});}));card.append(bar);grid.append(card);
  }
  if(!goals.length)grid.append(e('p','dashEmpty',l('Ainda não há metas estratégicas registradas. Crie uma meta ou use uma memória aprovada.','No strategic goals recorded yet. Create a goal or use an approved memory.')));
  view.append(grid,e('p','dashMeta',l('Somente registros locais confirmados por você. Etapas não representam preparo físico, percentual de sucesso ou execução automática.','Only locally recorded steps confirmed by you. Milestones do not measure athletic readiness, success probability or automated execution.')));
 }
 load();
}
global.JarvisStrategyUI={mount};
})(typeof window!=='undefined'?window:globalThis);
