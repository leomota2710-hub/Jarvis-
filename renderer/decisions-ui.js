// Cortex decision workspace. All writes and authorization remain in the main process.
// The spoken/text responses below are shared with chat and voice.
(function (global) {
'use strict';
const AREAS={health:['Saúde','Health'],money:['Dinheiro','Money'],training:['Treino','Training'],content:['Conteúdo','Content'],business:['Negócios','Business'],projects:['Projetos','Projects'],routine:['Rotina','Routine'],general:['Geral','General']};
const STATES={current:['Vale hoje','Current'],proposed:['Para revisar','To review'],conflict:['Em conflito','In conflict'],replaced:['Substituída','Replaced'],withdrawn:['Guardada','Put away'],settled:['Proposta respondida','Answered proposal']},SHOWN=['current','proposed','conflict','replaced','withdrawn'];
const ERRORS={person:['Preciso de um toque ou de uma tecla sua antes de mudar uma decisão.','I need a key or a click from you before I change a decision.'],
 off:['A gravação de memória está desligada em Settings.','Memory writing is off in Settings.'],vault:['A pasta do cofre pessoal não existe ou não foi autorizada. Confira em Settings.','The folder of the personal vault does not exist or was not allowed. Check it in Settings.'],
 declined:['Nada foi alterado: você não confirmou na janela do Mac.','Nothing changed: you did not confirm in the Mac window.'],changed:['As decisões mudaram enquanto você lia a pergunta. Nada foi alterado; tente de novo.','The decisions changed while you read the question. Nothing was changed; try again.'],
 held:['Ela toca uma decisão que já está em conflito. Resolva esse conflito primeiro, em Memória.','It touches a decision that is already in conflict. Settle that conflict first, in Memory.'],partial:['A nova vale, mas uma das antigas não pôde ser guardada. Confira em Memória.','The new one holds, but one of the old ones could not be put away. Check it in Memory.'],
 missing:['O cofre desta decisão não está ligado neste Mac.','The vault for this decision is not connected on this Mac.'],
 duplicate:['Essa decisão já está registrada.','That decision is already recorded.'],area:['Não conheço essa área.','I do not know that area.'],'not-found':['Não achei essa decisão entre as que valem.','I did not find that decision among the current ones.'],
 secret:['Não registrei: o texto parece ter uma senha ou chave.','Not recorded: the text looks like it holds a password or key.'],contact:['Não registrei: o cofre técnico não aceita e-mail nem telefone.','Not recorded: the technical vault takes no e-mail address or phone number.'],
 personal:['Não registrei: isso é pessoal, e o cofre técnico é compartilhado. Diga só "Decisão: ...".','Not recorded: that is personal, and the technical vault is shared. Say just "Decision: ...".'],
 recording:['Suas decisões ficam escondidas durante a gravação.','Your decisions are hidden while you record.'],empty:['Não achei decisões nesse arquivo.','I found no decisions in that file.'],limit:['Esse arquivo é grande demais.','That file is too large.'],
 state:['Essa decisão não está mais disponível para essa ação.','That decision is no longer available for that action.'],invalid:['Confira o texto da decisão e tente novamente.','Check the decision text and try again.'],refused:['Esta operação não foi autorizada.','This operation was not authorized.'],cancelled:['Operação cancelada.','Operation cancelled.'],unavailable:['O Cortex não respondeu. Tente novamente.','Cortex did not respond. Try again.'],
 settled:['Essa pergunta já foi respondida.','That question was already answered.'],conflict:['Isso pode contradizer uma decisão que vale hoje. Escolha qual vale.','This may contradict a current decision. Choose which one holds.']};
// Said aloud, the answer also tells him how to go on: each change needs its own click or key.
const AGAIN=['Nada foi alterado. Clique na janela do JARVIS ou aperte uma tecla e diga outra vez.','Nothing changed. Click the JARVIS window or press a key, and say it again.'];
const error=(r,pt,voice)=>voice===true&&r?.error==='person'?AGAIN[pt?0:1]:(ERRORS[r?.error]||['Não consegui mexer nas decisões agora.','I could not work with the decisions just now.'])[pt?0:1];
const area=(a,pt)=>(AREAS[a]||AREAS.general)[pt?0:1],quote=s=>'“'+String(s)+'”';
const day=(iso,pt)=>{const [y,m,d]=String(iso||'').split('-');return d?(pt?d+'/'+m+'/'+y:d+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m-1]+' '+y):'';};
// The result of "Decisão: ..." as one line for the chat or the voice.
function said(r,pt,voice){
 if(r.question)return (pt?'Isso pode contradizer o que você já decidiu: ':'That may contradict what you already decided: ')+r.question.against.map(a=>quote(a.decision)+' ('+day(a.decided||a.recorded,pt)+')').join('; ')+
  (pt?'. Qual vale: a nova, a antiga ou as duas? Até você responder, a antiga continua valendo.':'. Which holds: the new one, the old one or both? Until you answer, the old one stands.')+
  (voice===true?(pt?' Clique na janela ou aperte uma tecla antes de responder.':' Click the window or press a key before you answer.'):'');
 if(!r.ok)return error(r,pt,voice);
 const where=r.space==='technical'?(pt?'cofre técnico':'technical vault'):(pt?'cofre pessoal':'personal vault');
 return (pt?'Decisão registrada no '+where+', em '+area(r.area,pt)+'.':'Decision recorded in the '+where+', under '+area(r.area,pt)+'.')+(r.replaced?(pt?' Ela substitui: ':' It replaces: ')+quote(r.replaced.decision)+'.':'')+
  (r.reason?'':pt?' Motivo: não informado.':' Reason: not given.')+(r.space==='technical'&&!r.sent?(pt?' Ainda está só neste Mac; segue na próxima sincronização.':' It is still only on this Mac; it goes with the next sync.'):'');
}
const settled=(r,pt,voice)=>r.ok?({new:['A nova decisão vale. A antiga ficou no histórico.','The new decision holds. The old one is in the history.'],both:['As duas valem.','Both hold.'],old:['A antiga continua valendo.','The old one stands.']})[r.choice][pt?0:1]:error(r,pt,voice);
function listed(rows,topic,pt){
 const open=rows.filter(r=>['proposed','conflict'].includes(r.state)).length,now=rows.filter(r=>r.state==='current').slice(0,5);
 const head=now.length?(pt?'O que vale hoje'+(topic?' sobre '+topic:'')+':':'What holds today'+(topic?' on '+topic:'')+':'):(pt?'Não achei uma decisão sua'+(topic?' sobre '+topic:'')+'.':'I found no decision of yours'+(topic?' on '+topic:'')+'.');
 return [head,...now.map(r=>'- '+r.decision+' ('+day(r.decided||r.recorded,pt)+(r.reason?'; '+(pt?'motivo: ':'reason: ')+r.reason:pt?'; motivo não informado':'; reason not given')+')'),...(open?[pt?open+' ainda '+(open>1?'esperam':'espera')+' a sua resposta em Memória.':open+' still '+(open>1?'wait':'waits')+' for your answer in Memory.']:[])].join('\n');
}
// A local view over the server's canonical list. Never infer authorization from a label.
const reviewTab=r=>r.state==='proposed'?(r.against?.length?'conflicts':'review'):r.state==='conflict'?'conflicts':r.state==='current'?'current':'history';
const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const bulkIds=rows=>rows.filter(r=>r.state==='proposed'&&r.together===true&&!r.sensitive&&!r.confirm&&!r.against?.length).slice(0,12).map(r=>r.id);
function mount(root,opts){
 const pt=opts.lang==='pt',l=(a,b)=>pt?a:b;
 const doc=root.ownerDocument||document;
 const e=(tag,cls,t)=>{const a=doc.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const readOnly=()=>typeof opts.canWrite==='function'&&!opts.canWrite();
 const call=async(action,p={})=>{try{return await opts.call(action,p)||{ok:false,error:'unavailable'};}catch{return {ok:false,error:'unavailable'};}};
 let data=null,tab='current',space='',area_='',query='',selected=null,question=null,draft=null,editing=false,history=null,busy=false,limit=12,seq=0;
 const tabs={current:l('Vigentes','Active'),review:l('Revisão','Review'),conflicts:l('Conflitos','Conflicts'),history:l('Arquivo','Archive')};
 root.classList.add('cortexDesk');
 const head=e('header','cxHead'),brand=e('div','cxBrand'),mark=e('div','cxMark');mark.setAttribute('aria-hidden','true');
 mark.append(e('i'),e('i'),e('i'));const heading=e('div','cxHeading');heading.append(e('h2','','Cortex'),e('p','',l('Registro de decisões','Decision register')));brand.append(mark,heading);
 const headActions=e('div','cxActions'),reload=e('button','cxBtn',l('Atualizar','Refresh'));reload.type='button';reload.onclick=()=>refresh();headActions.append(reload);head.append(brand,headActions);
 const status=e('div','cxStatus');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const body=e('div','cxBody');root.append(head,status,body);
 const setStatus=(s,tone='')=>{status.textContent=s;status.dataset.tone=tone;};
 const btn=(text,fn,cls='',writes=false)=>{const b=e('button','cxBtn '+cls,text);b.type='button';b.disabled=busy||(writes&&readOnly());b.onclick=fn;return b;};
 const active=()=>root.isConnected;
 const clearDetail=()=>{selected=null;question=null;draft=null;editing=false;history=null;};
 const setTab=k=>{tab=k;limit=12;clearDetail();paint();};
 const counts=()=>Object.fromEntries(Object.keys(tabs).map(k=>[k,data.rows.filter(r=>reviewTab(r)===k).length]));
 const date=r=>r.decided?day(r.decided,pt)+(r.decidedTo?' – '+day(r.decidedTo,pt):''):l('Data original não informada','Original date not given');
 const spaceName=r=>r.space==='technical'?l('Técnica','Technical'):l('Pessoal','Personal');
 const tag=(text,cls='')=>e('span','cxTag '+cls,text);
 const field=(parent,label,value)=>{const d=e('div','cxField');d.append(e('dt','',label),e('dd','',value||l('Não informado','Not given')));parent.append(d);};
 function match(r){const words=normalized(query).trim().split(/\s+/).filter(Boolean);const all=normalized([r.title,r.decision,r.reason,r.refused,r.note,r.ref,r.origin,r.id].join(' '));return reviewTab(r)===tab&&(!space||r.space===space)&&(!area_||r.area===area_)&&words.every(w=>all.includes(w));}
 async function refresh({keep=false}={}){
  if(busy)return;const ticket=++seq;busy=true;reload.disabled=true;
  if(!keep){clearDetail();setStatus(l('Consultando os cofres…','Reading the vaults…'));}
  const r=await call('list');
  if(!active()||ticket!==seq)return;
  busy=false;reload.disabled=false;
  if(!r.ok){data=null;clearDetail();body.replaceChildren(e('p','cxEmpty',error(r,pt)),btn(l('Tentar novamente','Try again'),()=>refresh()));setStatus(error(r,pt),'error');return;}
  data=r;if(selected&&!data.rows.some(x=>x.id===selected))clearDetail();
  if(!keep)setStatus('');paint();
 }
 async function act(action,p,done){
  if(busy||readOnly())return;
  busy=true;reload.disabled=true;paint();setStatus(l('Aguardando operação…','Waiting for operation…'));
  const r=await call(action,p);if(!active())return;busy=false;reload.disabled=false;
  if(!r.ok&&r.question&&['conflict','held'].includes(r.error)){
   question=r.question;selected=r.question.id;draft=r.question.decision;editing=false;history=null;tab='conflicts';space='';area_='';query='';limit=12;
   // The returned question contains the actual records, not just stale IDs.
   data.rows=data.rows.map(x=>x.id===selected?{...x,against:question.against.map(a=>a.id)}:x);
   setStatus(error(r,pt),'warning');paint();return;
  }
  if(r.ok){setStatus(done(r),'success');clearDetail();await refresh({keep:true});return;}
  setStatus(r.error==='cancelled'?l('Operação cancelada.','Operation cancelled.'):error(r,pt),r.error==='declined'||r.error==='cancelled'?'':'error');
  if(['changed','partial','settled','not-found'].includes(r.error)){clearDetail();await refresh({keep:true});}else paint();
 }
 const selectedRow=()=>data?.rows.find(r=>r.id===selected);
 function select(r){if(busy)return;selected=r.id;question=null;draft=null;editing=false;history=null;paintDetail();paintRows();}
 function vaults(){
  const row=e('div','cxVaults');
  for(const [k,name] of [['technical',l('Cofre técnico','Technical vault')],['personal',l('Cofre pessoal','Personal vault')]]){
   const item=e('span','cxVault');item.dataset.connected=String(!!data.connected[k]);item.append(e('i'),e('span','',name+' · '+(data.connected[k]?l('Conectado','Connected'):l('Desconectado','Offline'))));row.append(item);
  }return row;
 }
 function choice(r,choice,shown,text){
  return act('settle',{id:r.id,choice,against:shown.map(a=>a.id),...(choice!=='old'&&text!==r.decision?{text}:{})},()=>choice==='old'?l('Proposta recusada.','Proposal declined.'):choice==='new'?l('Nova decisão vigente.','New decision is active.'):l('Decisão aprovada.','Decision approved.'));
 }
 async function showHistory(r){
  if(busy)return;const id=r.id;history={id,loading:true};paintDetail();
  const h=await call('history',{id});if(!active()||selected!==id||history?.id!==id)return;
  history=h.ok?{id,rows:h.rows}:{id,error:error(h,pt)};paintDetail();
 }
 let list,detail,bulk,results;
 function paintRows(){
  const found=data.rows.filter(match),visible=found.slice(0,limit);list.replaceChildren();bulk.replaceChildren();results.textContent=l(found.length+' decisões',found.length+' decisions');
  if(!found.length)list.append(e('div','cxEmpty',l('Nenhuma decisão corresponde aos filtros.','No decisions match these filters.')));
  for(const r of visible){
   const b=e('button','cxRow');b.type='button';b.disabled=busy;b.setAttribute('aria-pressed',String(selected===r.id));b.onclick=()=>select(r);
   const meta=e('span','cxRowMeta');meta.append(tag(spaceName(r),r.space),e('span','',area(r.area,pt)),...(r.sensitive?[tag(l('Sensível','Sensitive'),'sensitive')]:[]));
   b.append(meta,e('strong','',r.title||r.decision),e('span','cxRowDate',r.decided?day(r.decided,pt):l('Sem data original','No original date')));
   if(tab==='history')b.append(tag(STATES[r.state]?.[pt?0:1]||r.state));list.append(b);
  }
  if(found.length>limit)list.append(btn(l('Mostrar mais','Show more'),()=>{limit+=12;paintRows();}));
  const ids=bulkIds(visible);
  if(tab==='review'&&ids.length){
   // A small explicit batch, only the visible subset. The main process rechecks all IDs.
   bulk.append(e('span','cxMuted',l('Apenas propostas elegíveis exibidas nesta lista.','Only eligible proposals shown in this list.')),
    btn(l('Aprovar '+ids.length+' elegíveis','Approve '+ids.length+' eligible'),()=>act('settle-all',{ids},r=>l(r.done+' aprovadas · '+r.left.length+' pendentes',r.done+' approved · '+r.left.length+' pending')),'cxPrimary',true));
  }
 }
 function paintDetail(){
  detail.replaceChildren();const r=selectedRow();if(!r){detail.append(e('div','cxEmpty cxPrompt',l('Selecione uma decisão para examinar seu motivo e histórico.','Select a decision to inspect its reason and history.')));return;}
  const live=question?.id===r.id?question.against:(r.against||[]).map(id=>data.rows.find(x=>x.id===id)).filter(Boolean);
  const missing=!question&&(r.against||[]).length!==live.length;
  const text=draft??r.decision;
  const meta=e('div','cxRowMeta');meta.append(tag(spaceName(r),r.space),tag(STATES[r.state]?.[pt?0:1]||r.state,r.state),...(r.sensitive?[tag(l('Sensível','Sensitive'),'sensitive')]:[]));detail.append(meta);
  if(r.state==='proposed'&&live.length){
   detail.append(e('h3','cxDetailTitle',l('Resolver contradição','Resolve contradiction')));
   const compare=e('div','cxCompare'),old=e('div','cxCompareSide cxOld'),fresh=e('div','cxCompareSide cxNew');
   old.append(e('h4','',l('Decisão vigente ou em conflito','Current or conflicting decision')));
   for(const a of live){const item=e('div','cxComparisonItem');item.append(e('p','',a.decision),e('span','cxMuted',date(a)));const f=e('dl','cxFields');field(f,l('Motivo','Reason'),a.reason);item.append(f);old.append(item);}
   fresh.append(e('h4','',l('Proposta','Proposal')),e('p','',text));compare.append(old,fresh);detail.append(compare);
  }else detail.append(e('h3','cxDetailTitle',text));
  if(editing){
   const form=e('form','cxEdit'),label=e('label','',l('Corrigir texto da proposta','Edit proposal text')),input=e('textarea','cxInput');input.rows=4;input.required=true;input.minLength=4;input.maxLength=600;input.value=text;label.append(input);
   const submit=e('button','cxBtn cxPrimary',l('Revisar texto','Review text'));submit.type='submit';submit.disabled=busy||readOnly();form.append(label,submit,btn(l('Cancelar','Cancel'),()=>{editing=false;paintDetail();}));
   form.onsubmit=ev=>{ev.preventDefault();draft=input.value.trim();editing=false;paintDetail();};detail.append(form);
  }
  const fields=e('dl','cxFields');field(fields,l('Motivo','Reason'),r.reason);field(fields,l('Recusado','Rejected'),r.refused);if(r.note)field(fields,l('Observação','Note'),r.note);field(fields,l('Data original','Original date'),date(r));field(fields,l('Registrada','Recorded'),day(r.recorded,pt));field(fields,l('Origem','Origin'),[r.origin,r.ref].filter(Boolean).join(' · '));detail.append(fields);
  if(r.state==='proposed'){
   if(r.sensitive||r.confirm)detail.append(e('p','cxNotice',l('Confirmação individual na janela do Mac.','Individual confirmation in the Mac window.')));
   if(draft!==null&&draft!==r.decision)detail.append(e('p','cxNotice',l('Texto editado, ainda não salvo. A aprovação verifica conflitos novamente.','Edited text, not yet saved. Approval checks conflicts again.')));
   const actions=e('div','cxActions'),held=live.some(a=>a.state==='conflict');
   if(missing||held)detail.append(e('p','cxNotice',l('Resolva ou atualize os conflitos vigentes antes de aprovar.','Resolve or refresh the existing conflicts before approving.')));
   if(!editing){
    if(!missing&&!held){
     if(live.length)actions.append(btn(l('Vale a nova','Use new'),()=>choice(r,'new',live,text),'cxPrimary',true),btn(l('Manter todas','Keep all'),()=>choice(r,'both',live,text),'',true));
     else actions.append(btn(l('Aprovar','Approve'),()=>choice(r,'both',[],text),'cxPrimary',true));
    }
    actions.append(btn(l('Recusar proposta','Decline proposal'),()=>choice(r,'old',live,text),'',true),btn(l('Corrigir texto','Edit text'),()=>{editing=true;paintDetail();},'',true));detail.append(actions);
   }
  }else if(['current','conflict'].includes(r.state)){
   if(r.state==='conflict')detail.append(e('p','cxNotice',l('Este registro não orienta o JARVIS enquanto estiver em conflito.','This record does not guide JARVIS while in conflict.')));
   detail.append(btn(l('Deixar de valer','Stop counting'),()=>act('withdraw',{id:r.id},()=>l('Retirada; preservada no histórico.','Withdrawn; preserved in history.')),'cxQuiet',true));
  }
  detail.append(btn(history?.id===r.id?l('Fechar histórico','Close history'):l('Ver histórico','View history'),()=>{if(history){history=null;paintDetail();}else showHistory(r);},'cxQuiet'));
  if(history?.id===r.id){
   const section=e('section','cxHistory');section.append(e('h4','',l('Histórico de versões','Version history')));
   if(history.loading)section.append(e('p','cxMuted',l('Carregando…','Loading…')));
   else if(history.error)section.append(e('p','cxNotice',history.error));
   else{const ol=e('ol','cxTimeline');for(const h of history.rows){const li=e('li','');li.append(e('span','cxMuted',day(h.recorded,pt)+' · '+(STATES[h.state]?.[pt?0:1]||h.state)),e('p','',h.decision));const f=e('dl','cxFields');field(f,l('Motivo','Reason'),h.reason);if(h.refused)field(f,l('Recusado','Rejected'),h.refused);if(h.note)field(f,l('Observação','Note'),h.note);field(f,l('Origem','Origin'),h.origin);li.append(f);ol.append(li);}section.append(ol);}detail.append(section);
  }
 }
 function paint(){
  if(!data)return;
  body.replaceChildren();headActions.replaceChildren(reload);reload.disabled=busy;
  if(data.connected.personal)headActions.append(btn(l('Importar','Import'),()=>act('import',{},r=>{tab='review';space='';area_='';query='';return l(r.added+' propostas · '+r.duplicates+' repetidas · '+r.refused.length+' recusadas',r.added+' proposals · '+r.duplicates+' duplicates · '+r.refused.length+' refused');}),'',true));
  body.append(vaults());
  if(readOnly())body.append(e('p','cxNotice',l('Somente leitura · gravação de memória desligada em Settings.','Read only · memory writing is off in Settings.')));
  const nav=e('nav','cxNav');nav.setAttribute('aria-label',l('Estado das decisões','Decision status'));const c=counts();
  for(const [k,label] of Object.entries(tabs)){const b=e('button','cxTab');b.type='button';b.dataset.view=k;b.disabled=busy;b.setAttribute('aria-pressed',String(tab===k));b.append(e('strong','',String(c[k])),e('span','',label));b.onclick=()=>setTab(k);nav.append(b);}body.append(nav);
  const tools=e('div','cxTools'),search=e('input','cxInput');search.type='search';search.placeholder=l('Buscar decisões…','Search decisions…');search.setAttribute('aria-label',search.placeholder);search.value=query;search.disabled=busy;
  const selectFilter=(label,values,current,fn)=>{const s=e('select','cxInput');s.setAttribute('aria-label',label);s.disabled=busy;for(const [v,t] of values){const o=e('option','',t);o.value=v;s.append(o);}s.value=current;s.onchange=()=>{fn(s.value);clearDetail();limit=12;paintRows();paintDetail();};return s;};
  search.oninput=()=>{query=search.value;clearDetail();limit=12;paintRows();paintDetail();};
  tools.append(search,selectFilter(l('Cofre','Vault'),[['',l('Todos os cofres','All vaults')],['technical',l('Técnico','Technical')],['personal',l('Pessoal','Personal')]],space,v=>space=v),selectFilter(l('Área','Area'),[['',l('Todas as áreas','All areas')],...Object.entries(AREAS).map(([v,t])=>[v,t[pt?0:1]])],area_,v=>area_=v));body.append(tools);
  const layout=e('div','cxLayout'),left=e('div','cxListPane'),right=e('div','cxDetailPane');results=e('p','cxResults');list=e('div','cxList');bulk=e('div','cxBulk');left.append(results,list,bulk);detail=right;layout.append(left,right);body.append(layout);
  paintRows();paintDetail();
 }
 void refresh();return {refresh};
}
const api={mount,said,settled,listed,error,AREAS,STATES};
if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisDecisionsUI=api;
})(typeof window!=='undefined'?window:globalThis);
