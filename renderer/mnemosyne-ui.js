(function(global){
'use strict';
const categories={personal:['Pessoal','Personal'],episodic:['Episódica','Episodic'],strategic:['Estratégica','Strategic'],operational:['Operacional','Operational'],reflective:['Reflexiva','Reflective']};
function mount(root,opts){
 const pt=opts.lang==='pt',l=(a,b)=>pt?a:b, e=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const button=(t,fn)=>{const b=e('button','dashButton',t);b.type='button';b.onclick=fn;return b;};
 root.classList.add('execReview');
 const css=e('style');css.textContent=`
.execReview{--exec-accent:#80c8e4;--exec-warn:#e7ad6d;--exec-dim:#98a8b7;--exec-panel:#10161d;--exec-line:#283641;font-variant-numeric:tabular-nums}
.execReview .mnemoTitle{padding:10px 0 16px;border-bottom:1px solid var(--exec-line)}
.execReview .mnemoTitle h2{font-size:clamp(23px,3vw,34px);letter-spacing:-.7px;line-height:1.15}
.execReview .mnemoTitle .dashEyebrow{color:var(--exec-accent);letter-spacing:2px;font-size:10px}
.execReview .execNav{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 18px}
.execReview button{cursor:pointer;min-height:34px}
.execReview button:disabled{opacity:.42;cursor:not-allowed}
.execReview button:focus-visible,.execReview input:focus-visible,.execReview textarea:focus-visible,.execReview select:focus-visible{outline:2px solid var(--exec-accent);outline-offset:2px}
.execReview .execNav button{flex:1;white-space:nowrap;border:1px solid var(--exec-line)}
.execReview .execNav button[aria-pressed=true]{color:var(--exec-accent);border-color:#47758a;background:#132731}
.execReview .execSummary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 14px}
.execReview .execMetric{background:var(--exec-panel);border:1px solid var(--exec-line);border-radius:8px;padding:13px 10px;display:grid;gap:5px}
.execReview .execMetric strong{font-size:25px;font-weight:500;line-height:1;color:var(--text,#edf5fa)}
.execReview .execMetric span{font-size:10px;color:var(--exec-dim);line-height:1.4}
.execReview .execMetric.alert strong{color:var(--exec-warn)}
.execReview .execSection{padding:15px 13px;border:1px solid var(--exec-line);border-radius:10px;margin-bottom:10px;background:var(--exec-panel)}
.execReview .execSection.attention{border-left:3px solid var(--exec-warn)}
.execReview .execSection h3{margin:0;color:var(--text,#edf5fa);font-size:15px}
.execReview .execSectionHead{display:flex;gap:10px;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap}
.execReview .execCount{color:var(--exec-dim);font-size:11px}
.execReview .execItem{border-top:1px solid var(--exec-line);padding:13px 0 3px;overflow-wrap:anywhere}
.execReview .execItem+.execItem{margin-top:11px}
.execReview .execItem p{color:var(--text,#edf5fa);font-size:13px;line-height:1.55;margin:5px 0 9px}
.execReview .execTags{display:flex;gap:5px;flex-wrap:wrap;margin:7px 0}
.execReview .execTag{font-size:10px;color:var(--exec-warn);border:1px solid #624b36;background:#2c231b;padding:3px 6px;border-radius:4px}
.execReview .execCompare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0;align-items:start}
.execReview .execText{border:1px solid var(--exec-line);border-radius:6px;padding:8px 10px;background:#0b1118;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0}
.execReview .execText.new{border-color:#426b7c;background:#10232b}
.execReview .execLabel{display:block;color:var(--exec-dim);font-size:10px;text-transform:uppercase;letter-spacing:.6px;margin-bottom:4px}
.execReview .execText.new .execLabel{color:var(--exec-accent)}
.execReview .execText p{margin:2px 0 6px;font-size:13px}
.execReview .execText .dashMeta{font-size:10px;color:var(--exec-dim)}
.execReview .execItem textarea{width:100%;min-height:64px;resize:vertical;box-sizing:border-box}
.execReview .execActions{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 2px}
.execReview .execPrimary{background:#173340;border-color:#446c7b;color:#b8e4f2}
.execReview .execDanger{color:#e8a4a4;border-color:#69474a}
.execReview .execNotice{padding:9px 11px;background:#2b241b;border:1px solid #604932;border-radius:6px;color:#edc492;font-size:12px;line-height:1.45;margin:8px 0}
.execReview .execEmpty{color:var(--exec-dim);font-size:12px;line-height:1.5;margin:6px 0}
.execReview .execFuture{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.execReview .execFuture .execSection{margin:0;min-width:0}
.execReview .execSchedule{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.execReview .execSchedule select,.execReview .execSchedule input[type=time]{min-width:95px;max-width:170px}
.execReview .mnemoList{max-height:none;overflow:visible}
.execReview .execFooter{border-top:1px solid var(--exec-line);margin-top:14px;padding-top:10px}
.execReview .execVault{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:13px 0 6px}
.execReview .execVaultText{flex:1 1 220px;min-width:0}
.execReview .execVaultText p{margin:0 0 3px}
.execReview .execState{font-size:11px;color:#86c5a0}
.execReview .execState::before{content:'';display:inline-block;width:6px;height:6px;border-radius:50%;background:currentColor;margin-right:6px;vertical-align:1px}
.execReview .execState.away{color:var(--exec-warn)}
.execReview .execForget{background:transparent;color:#e8a4a4;border:1px solid #69474a}
@media(max-width:500px){.execReview .execCompare,.execReview .execFuture{grid-template-columns:1fr}.execReview .execMetric{padding:10px 7px}.execReview .execSection{padding:12px 10px}}
`;
 const title=e('div','mnemoTitle');title.append(e('div','dashEyebrow','J.A.R.V.I.S. / CORTEX'),e('h2','','Executive Intelligence'),e('p','',l('Revisão semanal · Memória local','Weekly review · Local memory')));
 const status=e('p','dashMeta');status.setAttribute('role','status');
 const container=e('div','mnemoContent');root.append(css,title,status,container);
 let data={rows:[],prefs:{learn:false,context:true}},review=null,bin=[],vaults=null,past=null,draft=null,filter='all',query='',editing=null,busy=false,backup=null,tab='review',hasEdits=false;
 const safe=s=>String(s??'');
 const messages={off:l('A gravação de memória está desligada em Settings.','Memory writing is off in Settings.'),invalid:l('Conteúdo inválido ou possível credencial. Não inclua senhas ou chaves.','Invalid content or possible credential. Do not include passwords or keys.'),duplicate:l('Esta memória já existe.','This memory already exists.'),limit:l('Limite de 600 registros locais atingido.','600 local records limit reached.'),person:l('Preciso de um toque ou de uma tecla sua antes de mudar uma memória.','I need a key or a click from you before I change a memory.'),
  declined:l('Nada foi alterado: você não confirmou na janela do Mac.','Nothing changed: you did not confirm in the Mac window.'),stale:l('Isto mudou depois de aparecer na tela. Nada foi alterado; confira de novo.','This changed after it was shown. Nothing was changed; check it again.'),
  contradiction:l('O texto corrigido pode contradizer outra memória ou decisão. Escolha o que vale.','The corrected text may contradict another memory or decision. Choose what holds.'),refused:l('Um dos itens precisa de resposta própria. Nenhum foi aprovado.','One of the items needs an answer of its own. None was approved.'),
  'not-durable':l('Nada foi apagado: não consegui gravar a lista que impede o texto de voltar de uma cópia antiga.','Nothing was erased: I could not write the list that keeps the text from coming back from an old copy.'),
  'decisions-unread':l('Não consegui ler todas as suas decisões, então nada novo pode valer agora. Confira o cofre em Settings.','I could not read all of your decisions, so nothing new can hold now. Check the vault in Settings.'),
  expired:l('Os 30 dias dela na lixeira acabaram.','Its 30 days in the bin are over.'),recording:l('Suas memórias ficam escondidas durante a gravação.','Your memories are hidden while you record.'),vault:l('A pasta do cofre pessoal não foi autorizada. Confira em Settings.','The folder of the personal vault was not allowed. Check it in Settings.'),
  unavailable:l('Banco de memória indisponível neste Mac. Seu cofre continua intacto.','Memory database unavailable on this Mac. Your vault remains intact.')};
 async function call(action,payload){try{return await opts.call(action,payload);}catch{return {ok:false,error:'unavailable'};}}
 const act=async(action,p={})=>{try{return await opts.act(action,{...p,lang:opts.lang})||{ok:false,error:'unavailable'};}catch{return {ok:false,error:'unavailable'};}};
 // `contradiction` is about a corrected proposal only when the answer brings the row to show.
 const why=r=>(r?.why==='contradiction'&&!r.row?null:messages[r?.why])||messages[r?.error]||l('Não foi possível concluir.','Could not complete.');
 async function refresh(){const [r,own,rev,old,allowed]=await Promise.all([call('list'),act('list'),Promise.resolve().then(()=>opts.review({lang:opts.lang})).catch(()=>null),act('bin'),act('vaults')]);if(!root.isConnected)return;if([own,rev,old,allowed].some(x=>x?.error==='recording')){data={rows:[],prefs:{}};review=vaults=null;bin=[];draft=past=editing=null;container.replaceChildren();status.textContent=messages.recording;return;}review=rev;vaults=allowed?.ok?allowed.rows:null;bin=old?.ok?old.rows:[];if(r?.ok&&own?.ok)r.rows=own.rows;else if(r)r.ok=false;if(!r?.ok){container.replaceChildren(button(l('Tentar novamente','Try again'),refresh));status.textContent=messages.unavailable;return;}data=r;backup=await call('backup-status');if(root.isConnected)paint();}
 async function mutate(action,payload){if(busy)return;busy=true;container.inert=true;status.textContent=l('Salvando…','Saving…');try{const r=await (['add','preferences'].includes(action)?call(action,payload):act(action,payload));if(!root.isConnected)return;if(r?.ok){editing=draft=past=null;if(action==='vault-forget')await opts.onForgotten?.(r);status.textContent=action==='erase'&&r.copies?l('Removida do banco. Cópias possivelmente restantes: ','Removed from database. Possible remaining backups: ') + r.copies.encrypted+l(' cifradas, ',' encrypted, ')+r.copies.legacy+l(' antigas sem cifra.',' legacy unencrypted.'):l('Atualizado neste Mac.','Updated on this Mac.');await refresh();}else{status.textContent=action==='vault-forget'&&r?.why==='not-durable'?l('O cofre continua autorizado: não consegui gravar a revogação.','The vault is still authorized: I could not write the change down.'):why(r);if(['declined','person'].includes(r?.error))return; /* nothing changed: what he typed stays */draft=r?.why==='contradiction'&&r.row||null;await refresh();}}finally{busy=false;container.inert=false;}}
 function selectKind(v){const select=e('select','dashInput');for(const [k,n] of Object.entries(categories)){const option=e('option','',n[pt?0:1]);option.value=k;select.append(option);}select.value=v||'personal';select.setAttribute('aria-label',l('Categoria','Category'));return select;}
 function editor(row){
  const form=e('form','mnemoForm'),kind=selectKind(row?.type),input=e('textarea','dashInput');input.rows=3;input.required=true;input.maxLength=600;input.minLength=4;input.placeholder=l('Ex.: Meu objetivo é concluir uma meia maratona.','E.g. My goal is to finish a half marathon.');input.value=row?.text||'';input.setAttribute('aria-label',l('Texto da memória','Memory text'));
  const submit=e('button','dashButton selected',row?l('Salvar correção','Save correction'):l('Guardar memória','Save memory'));submit.type='submit';submit.disabled=review?.writing!==true;form.append(kind,input,submit);
  if(row)form.append(button(l('Cancelar','Cancel'),()=>{editing=null;paint();}));
  form.onsubmit=ev=>{ev.preventDefault();mutate(row?'edit':'add',row?{id:row.id,revision:row.revision,text:input.value,type:kind.value}:{text:input.value,kind:kind.value});};return form;
 }
 const day=iso=>String(iso||'').slice(0,10);
 // ---- The weekly review. Drawn by ChatGPT on the contract in EXECUTIVE-REVIEW.md. ----
 const NAMES={approve:['Aprovar','Approve'],reject:['Recusar','Turn down'],later:['Semana que vem','Next week'],replace:['Substituir as anteriores','Replace previous records'],both:['Manter todas','Keep all'],keep:['Fica a antiga','Keep the old one']};
 const WHY={contradiction:['Pode contradizer o que já vale','May contradict what already holds'],health:['Saúde: responda uma a uma','Health: answered one by one'],money:['Dinheiro: responda uma a uma','Money: answered one by one']};
 const sourceLabel=source=>[source?.label,source?.date].filter(Boolean).join(' · ');
 const labelName=type=>categories[type]?.[pt?0:1]||type||'';
 const nonApprove=new Set(['keep','reject','later']);
 function proposal(row,bulkButton){
  if(draft?.id===row.id)row=draft;
  if(row.op!=='add'||(row.kind&&!WHY[row.kind]))return e('p','execEmpty',l('Item ainda não suportado nesta versão.','Item not supported in this version.'));
  const item=e('article','execItem'),meta=e('div','mnemoMeta'),actions=e('div','execActions');
  meta.append(e('span','',labelName(row.type)),e('span','',sourceLabel(row.source)));item.append(meta);
  if(row.reasons?.length){const tags=e('div','execTags');for(const reason of row.reasons)if(WHY[reason])tags.append(e('span','execTag',WHY[reason][pt?0:1]));item.append(tags);}
  const compare=e('div',row.against?.length?'execCompare':'');
  if(row.against?.length){const left=e('div','execText');left.append(e('span','execLabel',l('Registros existentes','Existing records')));
   for(const a of row.against){left.append(e('p','',a.text),e('div','dashMeta',[a.kind==='decision'?l('Decisão','Decision'):a.kind==='proposal'?l('Proposta','Proposal'):l('Memória','Memory'),sourceLabel(a.source)].filter(Boolean).join(' · ')));}compare.append(left);}
  const right=e('div','execText new'),text=e('textarea','dashInput');right.append(e('span','execLabel',l('Proposta','Proposed memory')));
  text.rows=2;text.maxLength=600;text.value=row.text;text.setAttribute('aria-label',l('Texto da proposta','Proposed memory text'));text.disabled=review?.writing!==true;
  text.oninput=()=>{hasEdits=true;if(bulkButton)bulkButton.disabled=true;};right.append(text);compare.append(right);item.append(compare);
  if(row.against?.some(a=>a.kind==='decision'))item.append(e('p','execEmpty',l('Uma decisão vigente só muda no seu registro.','An existing decision can only change in its own record.')));
  for(const choice of row.actions||[]){if(!NAMES[choice])continue;const control=button(NAMES[choice][pt?0:1],()=>mutate('settle',{id:row.id,revision:row.revision,choice,...(text.value!==row.text||draft?.id===row.id?{text:text.value}:{})}));
   if(['approve','replace','both'].includes(choice))control.classList.add('execPrimary');
   control.disabled=review?.writing!==true||(!nonApprove.has(choice)&&review?.checked?.decisions!==true);actions.append(control);}
  item.append(actions);return item;
 }
 function reviewCard(){
  const box=e('div','mnemoReview');
  if(!review?.ok){box.append(e('p','execNotice',messages[review?.error]||messages.unavailable),button(l('Tentar novamente','Try again'),refresh));return box;}
  const m={...review.memory,rows:[...review.memory.rows]},d={...review.decide,rows:[...review.decide.rows]},metrics=e('div','execSummary');
  if(draft?.kind&&m.rows.some(r=>r.id===draft.id)){m.rows=m.rows.filter(r=>r.id!==draft.id);d.rows=[...d.rows,draft];}
  for(const [name,n,alert] of [[l('Exigem decisão','Require decision'),d.rows.length,true],[l('Memórias comuns','Ordinary memories'),m.rows.length,false],[l('Adiadas / em espera','Deferred / waiting'),m.waiting+m.postponed,false]]){
   const el=e('div','execMetric'+(alert&&n?' alert':''));el.append(e('strong','',n),e('span','',name));metrics.append(el);}
  box.append(metrics);
  if(review.checked?.decisions!==true)box.append(e('p','execNotice',l('Decisões não puderam ser conferidas. Aprovações indisponíveis.','Decisions could not be checked. Approvals are unavailable.')));
  if(review.erasure==='failed')box.append(e('p','execNotice',l('A lista do que foi apagado para sempre não pôde ser gravada. Nada será apagado enquanto isso durar.','The list of what was erased for good could not be written. Nothing is erased until it can be.')));
  if(!review.writing)box.append(e('p','execNotice',messages.off));
  const section=(name,rows,cls='')=>{const el=e('section','execSection '+cls),head=e('div','execSectionHead');head.append(e('h3','',name),e('span','execCount',String(rows.length)));el.append(head);return el;};
  const important=section(l('Exigem sua decisão','Requires Your Decision'),d.rows,'attention');
  if(!d.rows.length)important.append(e('p','execEmpty',l('Nenhum item exige sua decisão.','No items require your decision.')));
  const ordinary=section(l('Memórias','Memory'),m.rows);
  const known=m.rows.filter(r=>r.op==='add'&&!r.kind&&m.bulk.includes(r.id));
  const bulk=button(l('Aprovar comuns','Approve ordinary')+' · '+known.length,()=>{if(hasEdits||draft)return;mutate('settle-bulk',{items:known.map(r=>({id:r.id,revision:r.revision}))});});bulk.classList.add('execPrimary');bulk.disabled=!review.writing||review.checked?.decisions!==true||!known.length||!!draft||hasEdits;
  if(known.length)ordinary.append(bulk,e('p','execEmpty',l('A confirmação do Mac mostra os textos. Nenhuma decisão individual entra no lote.','Mac confirmation shows the texts. Individual decisions are never included.')));
  for(const row of d.rows)important.append(proposal(row,bulk));
  if(!m.rows.length)ordinary.append(e('p','execEmpty',l('Nenhuma memória comum nesta revisão.','No ordinary memories in this review.')));
  for(const row of m.rows)ordinary.append(proposal(row,bulk));
  box.append(important,ordinary);
  const future=e('div','execFuture');
  for(const [name,area] of [[l('Objetivos','Objectives'),review.objectives],[l('Recomendações estratégicas','Strategic Recommendations'),review.recommendations]]){
   const panel=section(name,[]);panel.querySelector('.execCount')?.remove();panel.append(e('p','execEmpty',area?.state==='not-built'?l('Disponível em uma próxima entrega.','Available in a later release.'):l('Nenhum dado disponível.','No data available.')));future.append(panel);}
  box.append(future);
  const settings=e('details','reflectionDetails');settings.append(e('summary','',l('Aviso semanal','Weekly reminder')));
  const notice=e('label','mnemoToggle'),check=e('input');check.type='checkbox';check.checked=review.schedule.notice;notice.append(check,e('span','',l('Ativar aviso','Enable reminder')));settings.append(notice);
  const controls=e('div','execSchedule'),weekday=e('select','dashInput'),time=e('input','dashInput');weekday.setAttribute('aria-label',l('Dia da semana','Weekday'));time.setAttribute('aria-label',l('Hora','Time'));time.type='time';time.value=review.schedule.time;
  for(let i=0;i<7;i++){const o=e('option','',new Intl.DateTimeFormat(pt?'pt-BR':'en-GB',{weekday:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2027,0,3+i))));o.value=String(i);weekday.append(o);}weekday.value=String(review.schedule.weekday);
  controls.append(weekday,time,button(l('Salvar aviso','Save reminder'),()=>mutate('schedule',{notice:check.checked,weekday:Number(weekday.value),time:time.value})));settings.append(controls,e('p','execEmpty',review.schedule.zone+' · '+(review.schedule.notice?new Date(review.schedule.next).toLocaleString(pt?'pt-BR':'en-GB',{timeZone:review.schedule.zone,weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):l('Desativado','Disabled'))));box.append(settings);return box;
 }
 function binCard(){
  const d=e('details','reflectionDetails');d.open=true;d.append(e('summary','',l('Lixeira','Bin')+' · '+bin.length),e('p','dashMeta',l('Fica 30 dias; cópias antigas podem reter o texto. Enquanto está aqui, nenhuma IA recebe.','Kept for 30 days; old backups may retain the text. While it is here, no AI receives it.')));
  for(const r of bin){const item=e('article','mnemoEntry'),actions=e('div','dashActions');const unbin=button(l('Devolver','Put back'),()=>mutate('unbin',{id:r.id,revision:r.revision}));unbin.disabled=review?.writing!==true;
   const erase=button(l('Apagar definitivamente','Erase permanently'),()=>mutate('erase',{id:r.id,revision:r.revision}));erase.classList.add('execDanger');
   actions.append(unbin,button(l('Histórico','History')+' · '+r.versions,()=>openPast(r.id)),erase);
   item.append(e('p','',safe(r.text)),e('p','dashMeta',l('Sai em ','Goes on ')+day(r.goneAt)),actions);if(past?.id===r.id)item.append(pastList());d.append(item);}
  return d;
 }
 async function openPast(id){const r=await act('history',{id});if(!root.isConnected)return;if(!r.ok){status.textContent=why(r);return;}past=past?.id===id?null:r;paint();}
 function pastList(){
  const box=e('div','mnemoSettings');
  for(const v of past.rows){const line=e('div','mnemoEntry');line.append(e('p','dashMeta',l('Versão ','Version ')+v.version+' · '+day(v.at)+' · '+v.source.label+(v.current?l(' · atual',' · current'):'')),e('p','',safe(v.text)));
   if(!v.current&&!past.binned){const restore=button(l('Restaurar versão','Restore version'),()=>mutate('restore',{id:past.id,version:v.version,revision:past.revision}));restore.disabled=review?.writing!==true;line.append(restore);}box.append(line);}
  return box;
 }
 function paint(){
  container.replaceChildren();hasEdits=false;
  const nav=e('nav','execNav');nav.setAttribute('aria-label',l('Executive Intelligence','Executive Intelligence'));
  for(const [key,name] of [['review',l('Revisão','Review')],['archive',l('Arquivo','Archive')],['bin',l('Lixeira','Bin')+' · '+bin.length],['settings',l('Proteção','Protection')]]){
   const b=button(name,()=>{tab=key;editing=past=null;paint();});b.setAttribute('aria-pressed',String(tab===key));nav.append(b);}
  container.append(nav);
  if(tab==='review'){container.append(reviewCard());return;}
  if(tab==='bin'){container.append(binCard());return;}
  const kept=data.rows.filter(r=>r.status==='approved'),pending=data.rows.filter(r=>r.status==='pending'),approved=data.rows.filter(r=>r.status==='approved');
  const metrics=e('div','mnemoMetrics');for(const [label,n] of [[l('Aprovadas','Approved'),approved.length],[l('Para revisar','To review'),pending.length]]){const card=e('div','mnemoMetric');card.append(e('strong','',String(n)),e('span','',label));metrics.append(card);}if(tab==='archive')container.append(metrics);
  const settings=e('div','mnemoSettings');
  for(const [key,caption] of [['learn',l('Sugerir memórias a partir das minhas declarações no chat','Suggest memories from my chat statements')],['context',l('Usar memórias aprovadas relevantes nas respostas do chat clássico','Use relevant approved memories in classic chat replies')]]){
   const label=e('label','mnemoToggle'),check=e('input');check.type='checkbox';check.checked=data.prefs[key];check.onchange=()=>mutate('preferences',{...data.prefs,[key]:check.checked});label.append(check,e('span','',caption));settings.append(label);
  }
  settings.append(e('p','dashMeta',l('Sugestões são opcionais, não são fatos até aprovação. Respeita as opções de leitura e escrita de memória do app. Quando usada como contexto, a memória relevante é enviada ao provedor de IA selecionado.','Suggestions are optional, not facts until approval. Respects the app’s memory reading/writing switches. Relevant memories used as context are sent to the selected AI provider.')));
  if(tab==='settings'){container.append(settings,vaultCard(),backupCard());return;}container.append(e('h3','',l('Registrar memória','Record memory')),editor(null),e('h3','',l('Arquivo revisável','Reviewable archive')));
  const filters=e('div','mnemoFilters'),search=e('input','dashInput');search.type='search';search.placeholder=l('Buscar nas memórias…','Search memories…');search.value=query;search.setAttribute('aria-label',search.placeholder);
  const fillList=()=>{list.replaceChildren();const q=query.trim().toLowerCase();const found=kept.filter(r=>(filter==='all'||r.type===filter)&&(!q||r.text.toLowerCase().includes(q)||categories[r.type]?.join(' ').toLowerCase().includes(q)));
   if(!found.length){list.append(e('p','dashEmpty',l('Nenhuma memória nesta seleção.','No memories in this selection.')));return;}
   for(const r of found){const item=e('article','mnemoEntry'),meta=e('div','mnemoMeta');meta.append(e('span','',categories[r.type]?.[pt?0:1]||r.type),e('span','',r.updated.slice(0,10)));item.append(meta);
    if(editing===r.id)item.append(editor(r));else{item.append(e('p','',safe(r.text)));const actions=e('div','dashActions');actions.append(button(l('Corrigir','Edit'),()=>{editing=r.id;fillList();}),button(l('Histórico','History')+' · '+r.versions,()=>openPast(r.id)),button(l('Mover à lixeira','Move to bin'),()=>mutate('remove',{id:r.id,revision:r.revision})));item.append(actions);if(review?.writing!==true)actions.firstChild.disabled=true;if(past?.id===r.id)item.append(pastList());}
    list.append(item);
   }};
  for(const [key,caption] of [['all',l('Todas','All')],...Object.entries(categories).map(([k,n])=>[k,n[pt?0:1]])]){const b=button(caption,()=>{filter=key;editing=null;paint();});if(filter===key)b.classList.add('selected');filters.append(b);}
  const list=e('div','mnemoList');search.oninput=()=>{query=search.value;editing=null;fillList();};container.append(filters,search,list);fillList();
  container.append(e('p','dashMeta',l('SQLite local · não sincronizado com GitHub/Obsidian · não criptografado pelo app. A data indica a última alteração, não quando o fato ocorreu. Excluir manda para a lixeira por 30 dias e não apaga conversas ou notas antigas.','Local SQLite · not synced to GitHub/Obsidian · not encrypted by the app. Date indicates last edit, not when the fact occurred. Deleting sends it to the bin for 30 days and does not delete old chats or notes.')));
 }
 function vaultCard(){
  const box=e('section','execSection'),head=e('div','execSectionHead');head.append(e('h3','',l('Cofres autorizados','Authorized Vaults')));box.append(head);
  if(!vaults){box.append(e('p','execNotice',l('Não foi possível ler a lista de cofres.','The list of vaults could not be read.')));return box;}
  if(vaults.some(v=>!v.available)||review?.checked?.personal==='unavailable')box.append(e('p','execNotice',l('As aprovações de memória estão pausadas.','Memory approvals are paused.')));
  if(!vaults.length)box.append(e('p','execEmpty',l('Nenhum cofre autorizado.','No authorized vaults.')));
  for(const v of vaults){
   const item=e('article','execItem execVault'),text=e('div','execVaultText'),state=e('span','execState'+(v.available?'':' away'),v.available?l('Conectado','Connected'):l('Indisponível','Unavailable'));
   text.append(e('p','',v.name),e('div','dashMeta',v.path));
   const forget=button(l('Esquecer cofre','Forget vault'),()=>mutate('vault-forget',{id:v.id,revision:v.revision}));forget.classList.add('execForget');forget.setAttribute('aria-label',forget.textContent+': '+v.name);
   item.append(text,state,forget);box.append(item);}
  return box;
 }
 function backupCard(){
  const box=e('div','mnemoSettings'),line=!backup?.ok?l('Situação das cópias de segurança indisponível.','Backup status unavailable.'):
   backup.failed?l('A cópia de segurança de hoje falhou. Exporte a memória para não ficar sem cópia.','Today’s backup failed. Export the memory so you are not left without a copy.'):
   backup.last?l('Última cópia de segurança neste Mac: ','Last backup on this Mac: ')+backup.last+' · '+backup.count+l(' guardada(s)',' kept'):
   l('A primeira cópia de segurança será criada na próxima abertura.','The first backup is created the next time JARVIS opens.');
  const out=button(l('Exportar memória','Export memory'),async()=>{
   out.disabled=true;
   const r=await Promise.resolve(opts.exportMemory?.()).catch(()=>null);
   if(!root.isConnected)return;out.disabled=false;
   if(r?.ok)status.textContent=l('Memória exportada: ','Memory exported: ')+r.file;
   else if(r?.error!=='cancelled')status.textContent=l('Não foi possível exportar a memória.','Could not export the memory.');
  });
  box.append(e('p','dashMeta',line),out,e('p','dashMeta',l('As cópias diárias incluem memórias, objetivos, reflexões e tarefas dos agentes. Um item apagado para sempre continua nas cópias cifradas antigas até 14 mais novas as substituírem, e a recuperação tenta remover os IDs apagados. Exportações, Time Machine, conversas e notas do cofre ficam fora deste controle.','Daily copies include memories, goals, reflections and agent tasks. An item erased for good stays in the old encrypted copies until 14 newer ones replace them, and recovery filters erased IDs. Exports, Time Machine, chats and vault notes are outside this control.')));
  if(backup?.encrypted){
   box.append(e('p','dashMeta',l('Novas cópias são cifradas pelo armazenamento seguro deste Mac. Cópias antigas sem criptografia preservadas: ','New copies use this Mac’s secure storage. Preserved unencrypted legacy copies: ')+backup.legacyCount));
   if(backup.files?.length){
    const pick=e('select','dashInput');pick.setAttribute('aria-label',l('Cópia para recuperação','Backup to recover'));
    for(const name of backup.files.slice().reverse()){const op=e('option','',name.slice(7,17));op.value=name;pick.append(op);}
    const recover=button(l('Preparar cópia para recuperação','Prepare recovery copy'),async()=>{
      recover.disabled=true;const r=await Promise.resolve(opts.recoverCopy?.(pick.value)).catch(()=>null);
      if(!root.isConnected)return;recover.disabled=false;
      status.textContent=r?.ok?l('Cópia verificada criada. Memória atual intacta.','Verified copy created. Active memory untouched.'):l('Não foi possível criar a cópia (ou operação cancelada).','Could not create copy (or operation cancelled).');
    });
    box.append(pick,recover,e('p','dashMeta',l('A recuperação gera um novo arquivo SQLite para inspeção/restauração manual; não substitui a memória ativa.','Recovery creates a new SQLite file for inspection/manual restore; it never replaces active memory.')));
   }
  }
  return box;
 }
 refresh();
}
global.JarvisMnemosyneUI={mount};
})(typeof window!=='undefined'?window:globalThis);
