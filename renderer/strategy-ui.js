// Legacy: every goal is a peak in one range, in order of deadline. The route up
// each peak is its steps; the gold part is what he has checked, nothing else.
(function(global){
'use strict';
const NS='http://www.w3.org/2000/svg',W=1200,H=380,BASE=372,MAX=7;
const rnd=i=>{const x=Math.sin(i*12.9898+4.1)*43758.5453;return x-Math.floor(x);};
const seedOf=s=>[...String(s)].reduce((n,c)=>(n*31+c.charCodeAt(0))%9973,7);
const isDone=g=>g.status==='completed';
// Who is in the range: the last goals reached, then what is ahead by date.
function order(goals){
 const by=(a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||b.priority-a.priority;
 const ahead=goals.filter(g=>g.status==='active').sort(by),paused=goals.filter(g=>g.status==='paused').sort(by),done=goals.filter(isDone).sort((a,b)=>String(a.updated||'').localeCompare(String(b.updated||'')));
 const main=[...ahead,...paused].slice(0,MAX),room=Math.min(2,MAX-main.length),shown=[...done.slice(room?-room:done.length),...main];
 return {shown,rest:[...done,...ahead,...paused].filter(g=>!shown.includes(g))};
}
// Share of the route already climbed: checked steps over all steps.
function climbed(g){return isDone(g)?1:g.milestones.length?g.milestones.filter(m=>m.done).length/g.milestones.length:0;}
function peak(g,i,n){
 const seed=seedOf(g.id||g.title),cx=(i+.5)*W/n,top=(isDone(g)?.4:[0,.46,.62,.78][g.priority]||.6)+rnd(seed)*.05,h=top*BASE;
 const half=Math.min(330,Math.max(150,W/n*.86))*(.7+top*.45),side=dir=>{
  const p=[];for(let k=1;k<12;k++){const u=k/12;p.push([cx+dir*half*Math.pow(u,1.12)+(rnd(seed+k*7+(dir>0?50:0))-.5)*half*.05,BASE-h*(1-u)+(rnd(seed+k*3+(dir>0?90:0))-.5)*h*.085]);}
  p.push([cx+dir*half,BASE+10]);return p;};
 const left=side(-1),right=side(1),tip=[cx,BASE-h];
 // The ridge that splits light from shade, and the route beside it.
 const spine=Array.from({length:8},(_,k)=>{const u=(k+1)/8;return [cx+half*(.10*u+(rnd(seed+k+200)-.5)*.10),BASE-h*(1-u)+(k===7?10:0)];});
 const route=u=>[cx-half*.24*(1-u)*Math.sin(u*9+1.1)-half*.10*(1-u),BASE-14-(h-14)*u];
 return {cx,h,tip,left,right,spine,route};
}
const svg=(tag,attrs)=>{const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);return e;};
const line=p=>p.map(([x,y])=>x.toFixed(1)+','+y.toFixed(1)).join(' ');
function drawRange(goals,selected){
 const root=svg('svg',{viewBox:'0 0 '+W+' '+H,preserveAspectRatio:'none',class:'rangeArt','aria-hidden':'true'});
 const all=goals.map((g,i)=>({g,p:peak(g,i,goals.length)}));
 for(const {g,p} of all.slice().sort((a,b)=>b.p.h-a.p.h)){
  const group=svg('g',{class:'peak '+g.status+(g.id===selected?' chosen':'')});
  group.append(svg('polygon',{class:'shade',points:line([p.tip,...p.right,...p.spine.slice().reverse()])}),svg('polygon',{class:'light',points:line([p.tip,...p.left,...p.spine.slice().reverse()])}),svg('polyline',{class:'crest',points:line([...p.left.slice().reverse(),p.tip,...p.right])}));
  root.append(group);
 }
 for(const {g,p} of all){
  const group=svg('g',{class:'route '+g.status+(g.id===selected?' chosen':'')}),done=climbed(g),at=(a,b)=>Array.from({length:41},(_,k)=>p.route(a+(b-a)*k/40));
  if(done<1)group.append(svg('polyline',{class:'ahead',points:line(at(done,1))}));
  if(done>0)group.append(svg('polyline',{class:'climbed',points:line(at(0,done))}));
  root.append(group);
 }
 return {root,all};
}
function mount(root,opts){
 const S=global.JarvisStrategy,D=global.JarvisDashboard,pt=opts.lang==='pt',l=(a,b)=>pt?a:b;
 const e=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const button=(t,fn,cls)=>{const b=e('button','dashButton'+(cls?' '+cls:''),t);b.type='button';b.onclick=fn;return b;};
 const status=e('p','legacyStatus'),view=e('div','strategyContent');status.setAttribute('role','status');
 root.append(view,status);
 let goals=[],editing=null,busy=false,generation=0,selected=null;
 const blank=()=>({title:'',blocker:'',due:'',priority:2,status:'active',milestones:[]});
 const field=(tag,label,value,type,max)=>{const input=e(tag,'dashInput');if(type)input.type=type;if(max)input.maxLength=max;input.value=value;input.setAttribute('aria-label',label);const wrap=e('label','strategyField');wrap.append(e('span','',label),input);return {wrap,input};};
 function select(label,values,value){const f=field('select',label,'');for(const [v,t] of values){const o=e('option','',t);o.value=v;f.input.append(o);}f.input.value=value;return f;}
 const longDate=s=>{const d=D.parseKey(s);return d?d.toLocaleDateString(pt?'pt-BR':'en-GB',{day:'numeric',month:'long',year:'numeric'}):'';};
 const shortDate=s=>{const d=D.parseKey(s);return d?d.toLocaleDateString(pt?'pt-BR':'en-GB',{day:'numeric',month:'short'}):'';};
 const steps=g=>{const n=g.milestones.filter(m=>m.done).length,t=g.milestones.length;return t?l(n+' de '+t+(t===1?' etapa':' etapas'),n+' of '+t+(t===1?' step':' steps')):l('Sem etapas ainda','No steps yet');};
 function when(g){
  if(isDone(g))return l('Concluída','Reached');
  if(g.status==='paused')return l('Pausada','Paused');
  if(!g.due)return l('Sem prazo','No deadline');
  const n=Math.round((D.parseKey(g.due)-D.parseKey(D.dateKey(new Date())))/86400000);
  return n===0?l('É hoje','Today'):n<0?l('Venceu há '+-n+(n===-1?' dia':' dias'),-n+(n===-1?' day':' days')+' overdue'):l('Em '+n+(n===1?' dia':' dias'),'In '+n+(n===1?' day':' days'));
 }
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
   status.textContent=r.ok?l('Plano salvo neste Mac.','Plan saved on this Mac.'):r.error==='open-milestones'?l('Conclua todas as etapas antes de concluir a meta.','Complete all steps before completing the goal.'):l('Não foi possível salvar. Confira os campos, permissões e limites; não inclua credenciais.','Could not save. Check fields, permissions and limits; do not include credentials.');
   if(r.ok){editing=null;if(r.goal)selected=r.goal.id;await load();}
  }finally{busy=false;}
 }
 function begin(g){editing=JSON.parse(JSON.stringify(g||blank()));paint();const f=root.querySelector('.strategyForm');f?.scrollIntoView({block:'nearest'});f?.querySelector('input')?.focus({preventScroll:true});}
 function choose(id){selected=id;editing=null;paint();}
 function range(shown){
  const box=e('section','legacyRange');box.setAttribute('aria-label',l('Suas metas, em ordem de prazo','Your goals, in order of deadline'));
  if(!shown.length){
   box.classList.add('empty');const {root:art}=drawRange([{...blank(),id:'a',priority:1},{...blank(),id:'b',priority:3},{...blank(),id:'c',priority:2}],null);
   const invite=e('div','rangeInvite');invite.append(e('h3','',l('Qual é o seu primeiro pico?','What is your first summit?')),e('p','',l('Cada meta vira uma montanha. As etapas são o caminho até o topo.','Each goal becomes a mountain. Its steps are the route to the top.')),button(l('Criar meta','Create goal'),()=>begin(),'primary'));
   box.append(art,invite);return box;
  }
  const {root:art,all}=drawRange(shown,selected),names=e('div','rangeNames');names.style.gridTemplateColumns='repeat('+shown.length+',minmax(0,1fr))';
  for(const {g,p} of all){
   const b=e('button','rangeGoal '+g.status+(g.id===selected?' chosen':''));b.type='button';b.setAttribute('aria-pressed',String(g.id===selected));b.onclick=()=>choose(g.id);
   // Camps are HTML so they stay round at any width.
   const total=g.milestones.length,n=g.milestones.filter(m=>m.done).length;
   if(!isDone(g)&&total<=12)for(let k=1;k<total;k++){const [x,y]=p.route(k/total),c=e('i','camp'+(k<=n?' done':k===n+1?' next':''));c.style.cssText='left:'+((x-p.cx)/(W/shown.length)*100+50).toFixed(2)+'%;top:calc((100% - 58px)*'+(y/H).toFixed(4)+')';b.append(c);}
   const tip=e('i','summit'+(isDone(g)?' done':g.blocker?' blocked':''));tip.style.top='calc((100% - 58px)*'+(p.tip[1]/H).toFixed(4)+')';b.append(tip);
   const text=e('span','rangeText');text.append(e('strong','',g.title),e('small','',when(g)));b.append(text);names.append(b);
  }
  box.append(art,names);return box;
 }
 function detail(g,row){
  const card=e('section','legacyGoal'),head=e('div','legacyGoalHead'),main=e('div');
  main.append(e('h3','',g.title),e('p','',(g.due?longDate(g.due)+', ':'')+when(g).toLowerCase()+'. '+steps(g)+'.'));
  const acts=e('div','legacyActs');acts.append(button(l('Editar','Edit'),()=>begin(g)),button(l('Excluir','Delete'),()=>{if(confirm(l('Excluir esta meta e suas etapas locais?','Delete this local goal and its steps?')))mutate('strategy-remove',{id:g.id});},'quiet'));
  head.append(main,acts);card.append(head);
  if(g.blocker){const b=e('p','legacyBlock');b.append(e('strong','',l('O que está travando','What is in the way')),e('span','',g.blocker));card.append(b);}
  if(row?.stale)card.append(e('p','legacyStale',l('Nenhuma etapa nova concluída há 7 dias ou mais.','No new step completed for 7 days or more.')));
  const climb=e('ol','climb'),next=row?.next;
  for(const m of g.milestones){
   const li=e('li',m.done?'done':m===next?'next':''),label=e('label'),check=e('input');check.type='checkbox';check.checked=m.done;check.disabled=busy||isDone(g);
   check.onchange=()=>{check.disabled=true;mutate('strategy-save',{...g,milestones:g.milestones.map(x=>x.id===m.id?{...x,done:check.checked}:x)}).finally(()=>{if(check.isConnected){check.checked=m.done;check.disabled=false;}});};
   label.append(check,e('span','',m.text));if(m.due)label.append(e('time',!m.done&&m.due<D.dateKey(new Date())?'late':'',shortDate(m.due)));
   li.append(label);climb.append(li);
  }
  if(!g.milestones.length)card.append(e('p','dashEmpty',l('Sem etapas, não há caminho marcado. Edite a meta e escreva a primeira.','Without steps there is no marked route. Edit the goal and write the first one.')));
  card.append(climb);return card;
 }
 function aside(s){
  const box=e('aside','legacySide');
  if(s.active){const focus=e('div','legacyNext');focus.append(e('h4','',l('Próximo passo sugerido','Suggested next step')));
   if(s.pick){const go=e('button','',s.pick.next.text);go.type='button';go.onclick=()=>choose(s.pick.g.id);focus.append(go,e('p','',s.pick.g.title));}
   else focus.append(e('p','',l('Revise o que está travando ou escreva uma nova etapa.','Review what is in the way or write a new step.')));box.append(focus);}
  const facts=e('dl','legacyFacts');
  for(const [t,v] of [[l('Metas ativas','Active goals'),s.active],[l('Travadas','Blocked'),s.blocked],[l('Com prazo vencido','With overdue dates'),s.overdue],[l('Etapas concluídas em 7 dias','Steps completed in 7 days'),s.completed]]){const d=e('div');d.append(e('dt','',t),e('dd','',String(v)));facts.append(d);}
  box.append(facts);
  const week=e('div','legacyWeek');week.append(e('h4','',l('Próximos 7 dias','Next 7 days')));
  const items=s.rows.flatMap(r=>r.upcoming.map(m=>({m,g:r.g}))).sort((a,b)=>a.m.due.localeCompare(b.m.due));
  if(!items.length)week.append(e('p','dashMeta',l('Nenhuma etapa com prazo.','No steps due.')));
  for(const {m,g} of items){const b=e('button','');b.type='button';b.onclick=()=>choose(g.id);b.append(e('time','',shortDate(m.due)),e('span','',m.text));b.title=g.title;week.append(b);}
  box.append(week,button(l('Nova meta','New goal'),()=>begin(),'primary'));
  const from=e('details','legacyFrom');from.append(e('summary','',l('Criar a partir de uma memória','Create from a memory')));
  const imports=select(l('Memória aprovada','Approved memory'),[['',opts.memories?.length?l('Selecionar…','Select…'):l('Nenhuma memória aprovada','No approved memories')],...(opts.memories||[]).map(m=>[m.id,m.text])],'');
  from.append(imports.wrap,button(l('Usar memória','Use memory'),()=>{const m=opts.memories?.find(m=>m.id===imports.input.value);if(m)begin({...blank(),title:m.text.slice(0,160)});}));box.append(from);
  return box;
 }
 function formFor(draft){
  const form=e('form','strategyForm legacyGoal');
  const title=field('input',l('Objetivo','Goal'),draft.title,'text',160);title.input.required=true;
  const due=field('input',l('Prazo (opcional)','Deadline (optional)'),draft.due,'date');
  const priority=select(l('Prioridade, a altura do pico','Priority, the height of the peak'),[['3',l('Alta','High')],['2',l('Normal','Normal')],['1',l('Baixa','Low')]],String(draft.priority));
  const state=select(l('Situação','Status'),[['active',l('Ativa','Active')],['paused',l('Pausada','Paused')],['completed',l('Concluída','Completed')]],draft.status);
  const blocker=field('textarea',l('O que está travando (opcional)','What is in the way (optional)'),draft.blocker,null,300);blocker.input.rows=2;
  const fields=e('div','strategyFields');fields.append(due.wrap,priority.wrap,state.wrap);
  form.append(e('h3','',draft.id?l('Editar meta','Edit goal'):l('Nova meta','New goal')),title.wrap,fields,blocker.wrap,e('h4','',l('Etapas até o topo','Steps to the top')));
  const list=e('div','strategyMilestones');
  const pull=()=>{draft.title=title.input.value;draft.due=due.input.value;draft.priority=Number(priority.input.value);draft.status=state.input.value;draft.blocker=blocker.input.value;};
  function renderMilestones(){
   list.replaceChildren();
   for(const [i,m] of draft.milestones.entries()){
    const row=e('div','strategyMilestone'),check=e('input');check.type='checkbox';check.checked=m.done;check.setAttribute('aria-label',l('Etapa concluída','Step complete')+' '+(i+1));check.onchange=()=>m.done=check.checked;
    const text=field('input',l('Etapa','Step')+' '+(i+1),m.text,'text',240);text.input.required=true;text.input.oninput=()=>m.text=text.input.value;
    const date=field('input',l('Prazo','Due'),m.due,'date');date.input.onchange=()=>m.due=date.input.value;
    row.append(check,text.wrap,date.wrap,button(l('Remover','Remove'),()=>{draft.milestones.splice(i,1);renderMilestones();},'quiet'));list.append(row);
   }
  }renderMilestones();form.append(list,button(l('Adicionar etapa','Add step'),()=>{if(draft.milestones.length<40){draft.milestones.push({text:'',due:'',done:false});renderMilestones();list.lastChild.querySelector('input[type=text]').focus();}}));
  const bar=e('div','dashActions'),save=e('button','dashButton primary',l('Salvar meta','Save goal'));save.type='submit';bar.append(save,button(l('Cancelar','Cancel'),()=>{editing=null;paint();},'quiet'));form.append(bar);
  form.onsubmit=ev=>{ev.preventDefault();pull();mutate('strategy-save',draft);};return form;
 }
 function paint(){
  const s=S.summarize(goals),{shown,rest}=order(goals);
  if(!goals.some(g=>g.id===selected))selected=(s.pick?.g||shown.find(g=>!isDone(g))||shown[0])?.id||null;
  const g=goals.find(g=>g.id===selected),columns=e('div','legacyColumns'),left=e('div');
  view.replaceChildren(range(shown));
  if(editing)left.append(formFor(editing));else if(g)left.append(detail(g,s.rows.find(r=>r.g.id===g.id)));
  if(rest.length){const more=e('section','legacyMore');more.append(e('h4','',l('Outras metas','Other goals')));for(const x of rest){const b=e('button',x.id===selected?'chosen':'');b.type='button';b.onclick=()=>choose(x.id);b.append(e('span','',x.title),e('small','',when(x)+', '+steps(x).toLowerCase()));more.append(b);}left.append(more);}
  if(goals.length||editing){columns.append(left,aside(s));view.append(columns);}
  else if(opts.memories?.length)view.append(aside(s));
  view.append(e('p','dashMeta',l('Só o que você marcou neste Mac. As etapas não medem preparo físico nem chance de sucesso, e nada é executado sozinho.','Only what you checked on this Mac. Steps do not measure athletic readiness or chance of success, and nothing runs by itself.')));
 }
 load();
}
const api={mount,order,climbed};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
global.JarvisStrategyUI=api;
})(typeof window!=='undefined'?window:globalThis);
