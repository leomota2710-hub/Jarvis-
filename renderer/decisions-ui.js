// His decisions in the Memory panel: a simple working screen over DECISIONS.md.
// ChatGPT designs the final one; the lines in say() are shared with the chat.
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
 settled:['Essa pergunta já foi respondida.','That question was already answered.'],conflict:['Isso pode contradizer uma decisão que vale hoje. Escolha qual vale.','This may contradict a current decision. Choose which one holds.']};
const error=(r,pt)=>(ERRORS[r?.error]||['Não consegui mexer nas decisões agora.','I could not work with the decisions just now.'])[pt?0:1];
const area=(a,pt)=>(AREAS[a]||AREAS.general)[pt?0:1],quote=s=>'“'+String(s)+'”';
const day=(iso,pt)=>{const [y,m,d]=String(iso||'').split('-');return d?(pt?d+'/'+m+'/'+y:d+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m-1]+' '+y):'';};
// The result of "Decisão: ..." as one line for the chat or the voice.
function said(r,pt){
 if(r.question)return (pt?'Isso pode contradizer o que você já decidiu: ':'That may contradict what you already decided: ')+r.question.against.map(a=>quote(a.decision)+' ('+day(a.decided||a.recorded,pt)+')').join('; ')+
  (pt?'. Qual vale: a nova, a antiga ou as duas? Até você responder, a antiga continua valendo.':'. Which holds: the new one, the old one or both? Until you answer, the old one stands.');
 if(!r.ok)return error(r,pt);
 const where=r.space==='technical'?(pt?'cofre técnico':'technical vault'):(pt?'cofre pessoal':'personal vault');
 return (pt?'Decisão registrada no '+where+', em '+area(r.area,pt)+'.':'Decision recorded in the '+where+', under '+area(r.area,pt)+'.')+(r.replaced?(pt?' Ela substitui: ':' It replaces: ')+quote(r.replaced.decision)+'.':'')+
  (r.reason?'':pt?' Motivo: não informado.':' Reason: not given.')+(r.space==='technical'&&!r.sent?(pt?' Ainda está só neste Mac; segue na próxima sincronização.':' It is still only on this Mac; it goes with the next sync.'):'');
}
const settled=(r,pt)=>r.ok?({new:['A nova decisão vale. A antiga ficou no histórico.','The new decision holds. The old one is in the history.'],both:['As duas valem.','Both hold.'],old:['A antiga continua valendo.','The old one stands.']})[r.choice][pt?0:1]:error(r,pt);
function listed(rows,topic,pt){
 const open=rows.filter(r=>['proposed','conflict'].includes(r.state)).length,now=rows.filter(r=>r.state==='current').slice(0,5);
 const head=now.length?(pt?'O que vale hoje'+(topic?' sobre '+topic:'')+':':'What holds today'+(topic?' on '+topic:'')+':'):(pt?'Não achei uma decisão sua'+(topic?' sobre '+topic:'')+'.':'I found no decision of yours'+(topic?' on '+topic:'')+'.');
 return [head,...now.map(r=>'- '+r.decision+' ('+day(r.decided||r.recorded,pt)+(r.reason?'; '+(pt?'motivo: ':'reason: ')+r.reason:pt?'; motivo não informado':'; reason not given')+')'),...(open?[pt?open+' ainda '+(open>1?'esperam':'espera')+' a sua resposta em Memória.':open+' still '+(open>1?'wait':'waits')+' for your answer in Memory.']:[])].join('\n');
}
function mount(root,opts){
 const pt=opts.lang==='pt',l=(a,b)=>pt?a:b,e=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const button=(t,fn,cls)=>{const b=e('button','dashButton'+(cls?' '+cls:''),t);b.type='button';b.onclick=fn;return b;};
 const status=e('p','dashMeta');status.setAttribute('role','status');const box=e('div','mnemoContent');
 const title=e('div','mnemoTitle');title.append(e('div','dashEyebrow','Cortex'),e('h2','',l('Suas decisões','Your decisions')),e('p','',l('Escreva ou diga “Decisão: …” no chat. Nada é apagado: o que muda fica no histórico.','Write or say “Decision: …” in the chat. Nothing is erased: whatever changes stays in the history.')));
 root.append(title,status,box);
 let data=null,view='current',query='',area_='',editing=null,asked=null,past=null,busy=false,more=30;
 const call=(action,p)=>Promise.resolve(opts.call(action,p)).catch(()=>({ok:false,error:'unavailable'}));
 async function refresh(){const r=await call('list',{});if(!root.isConnected)return;if(!r?.ok){box.replaceChildren(button(l('Tentar novamente','Try again'),refresh));status.textContent=error(r,pt);return;}data=r;paint();}
 async function act(action,p,done){if(busy)return;busy=true;status.textContent=l('Salvando…','Saving…');const r=await call(action,p);busy=false;if(!root.isConnected)return;status.textContent=r?.ok?done(r):r?.error==='cancelled'?'':error(r,pt);
  // Contradictions found at the moment of approving: shown with the text he wrote.
  if(r?.error==='conflict'&&r.question){asked=r.question;editing=null;await refresh();}else if(r?.ok){editing=asked=null;await refresh();}}
 function entry(r){
  const item=e('article','mnemoEntry'),meta=e('div','mnemoMeta');
  meta.append(e('span',r.state==='proposed'||r.state==='conflict'?'mnemoPending':'',STATES[r.state][pt?0:1]),e('span','',area(r.area,pt)+(r.space==='technical'?l(' · técnica',' · technical'):'')),e('span','',day(r.decided||r.recorded,pt)+(r.ref?' · '+r.ref:'')));item.append(meta);
  const open=asked?.id===r.id?asked:null,text=open?open.decision:r.decision,shown=open?open.against.map(a=>a.id):r.against;
  const answer=(choice,words,done)=>act('settle',{id:r.id,choice,text:words,against:shown},done||(x=>settled(x,pt)));
  if(editing===r.id){
   const form=e('form','mnemoForm'),input=e('textarea','dashInput');input.rows=3;input.required=true;input.minLength=4;input.maxLength=600;input.value=text;input.setAttribute('aria-label',l('Texto da decisão','Text of the decision'));
   const ok=e('button','dashButton selected',l('Aprovar com este texto','Approve with this text'));ok.type='submit';form.append(input,ok,button(l('Cancelar','Cancel'),()=>{editing=null;paint();}));
   form.onsubmit=ev=>{ev.preventDefault();act('settle',{id:r.id,choice:'both',text:input.value,against:[]},()=>l('Aprovada.','Approved.'));};item.append(form);return item;
  }
  item.append(e('p','',text));
  if(r.refused)item.append(e('p','dashMeta',l('Recusado: ','Refused: ')+r.refused));
  item.append(e('p','dashMeta',l('Motivo: ','Reason: ')+(r.reason||l('não informado','not given'))));
  if(r.note)item.append(e('p','dashMeta',l('Observação: ','Note: ')+r.note));
  if((r.confirm||r.sensitive)&&r.state==='proposed')item.append(e('p','dashMeta',l('Confirme esta uma a uma.','Confirm this one by itself.')));
  const against=shown.map(id=>data.rows.find(x=>x.id===id)).filter(Boolean);
  if(r.state==='proposed')for(const a of against)item.append(e('p','dashMeta',l('Pode contradizer: ','May contradict: ')+quote(a.decision)));
  const bar=e('div','dashActions');
  if(r.state==='proposed'){
   if(against.length)bar.append(button(l('Vale a nova','The new one holds'),()=>answer('new',text),'selected'),button(l('Valem as duas','Both hold'),()=>answer('both',text)),button(l('Vale a antiga','The old one holds'),()=>answer('old')));
   else bar.append(button(l('Aprovar','Approve'),()=>answer('both',text,()=>l('Aprovada.','Approved.')),'selected'),button(l('Recusar','Turn down'),()=>answer('old',undefined,()=>l('Recusada. Não conta como decisão.','Turned down. It does not count as a decision.'))));
   bar.append(button(l('Corrigir','Correct'),()=>{editing=r.id;paint();}));
  }else{
   if(r.replaces||r.replacedBy.length||r.settles.length)bar.append(button(past?.id===r.id?l('Fechar histórico','Close history'):l('Histórico','History'),async()=>{if(past?.id===r.id){past=null;return paint();}const h=await call('history',{id:r.id});if(!root.isConnected)return;if(!h.ok){status.textContent=error(h,pt);return;}past={id:r.id,rows:h.rows};paint();}));
   if(['current','conflict'].includes(r.state))bar.append(button(l('Não vale mais','No longer holds'),()=>act('withdraw',{id:r.id},()=>l('Ela não vale mais. Está no histórico.','It no longer holds. It is in the history.'))));
  }
  if(bar.childNodes.length)item.append(bar);
  if(past?.id===r.id){const ol=e('ol','dashMeta');for(const h of past.rows)ol.append(e('li','',day(h.decided||h.recorded,pt)+' · '+STATES[h.state]?.[pt?0:1]+' · '+h.decision));item.append(ol);}
  return item;
 }
 function paint(){
  box.replaceChildren();const c=data.counts,metrics=e('div','mnemoMetrics');
  for(const [k,n] of [['current',c.current],['proposed',c.proposed],['conflict',c.conflict]]){const card=e('div','mnemoMetric');card.append(e('strong','',String(n)),e('span','',STATES[k][pt?0:1]));metrics.append(card);}box.append(metrics);
  if(!data.connected.personal)box.append(e('p','dashMeta',l('Cofre pessoal não ligado: só as decisões técnicas aparecem.','Personal vault not connected: only technical decisions are shown.')));
  const tools=e('div','dashActions'),easy=data.rows.filter(r=>r.together).map(r=>r.id);
  if(data.connected.personal)tools.append(button(l('Importar de um arquivo…','Import from a file…'),()=>act('import',{},r=>{view='proposed';return l(r.added+' para revisar, '+r.duplicates+' já registradas'+(r.refused.length?', '+r.refused.length+' recusadas por segurança':'')+'. Nenhuma vale antes do seu sim.',r.added+' to review, '+r.duplicates+' already recorded'+(r.refused.length?', '+r.refused.length+' refused for safety':'')+'. None counts before your yes.');})));
  if(view==='proposed'&&easy.length)tools.append(button(l('Aprovar as '+easy.length+' simples','Approve the '+easy.length+' simple ones'),()=>act('settle-all',{ids:easy},r=>l(r.done+' aprovadas.',r.done+' approved.')),'selected'));
  box.append(tools);
  const filters=e('div','mnemoFilters');for(const k of SHOWN){const b=button(STATES[k][pt?0:1],()=>{view=k;more=30;editing=null;paint();});if(k===view)b.classList.add('selected');b.setAttribute('aria-pressed',String(k===view));filters.append(b);}
  const pick=e('select','dashInput');pick.setAttribute('aria-label',l('Área','Area'));for(const [k,n] of [['',[l('Todas as áreas','All areas'),l('Todas as áreas','All areas')]],...Object.entries(AREAS)]){const o=e('option','',n[pt?0:1]);o.value=k;pick.append(o);}pick.value=area_;pick.onchange=()=>{area_=pick.value;more=30;fill();};filters.append(pick);
  const search=e('input','dashInput');search.type='search';search.placeholder=l('Buscar nas decisões…','Search decisions…');search.setAttribute('aria-label',search.placeholder);search.value=query;search.oninput=()=>{query=search.value;more=30;fill();};
  const list=e('div','mnemoList'),plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const fill=()=>{list.replaceChildren();const q=plain(query.trim()),found=data.rows.filter(r=>r.state===view&&(!area_||r.area===area_)&&(!q||plain([r.title,r.decision,r.reason,r.ref].join(' ')).includes(q)));
   if(!found.length){list.append(e('p','dashEmpty',l('Nenhuma decisão aqui.','No decision here.')));return;}
   list.append(...found.slice(0,more).map(entry));if(found.length>more)list.append(button(l('Ver mais','Show more'),()=>{more+=30;fill();}));};
  box.append(filters,search,list);fill();
 }
 void refresh();return {refresh};
}
const api={mount,said,settled,listed,error,AREAS,STATES};
if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisDecisionsUI=api;
})(typeof window!=='undefined'?window:globalThis);
