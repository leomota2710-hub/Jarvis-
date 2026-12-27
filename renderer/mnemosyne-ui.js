(function(global){
'use strict';
const categories={personal:['Pessoal','Personal'],episodic:['Episódica','Episodic'],strategic:['Estratégica','Strategic'],operational:['Operacional','Operational'],reflective:['Reflexiva','Reflective']};
function mount(root,opts){
 const pt=opts.lang==='pt',l=(a,b)=>pt?a:b, e=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const button=(t,fn)=>{const b=e('button','dashButton',t);b.type='button';b.onclick=fn;return b;};
 const title=e('div','mnemoTitle');title.append(e('div','dashEyebrow','Mnemosyne'),e('h2','',l('Memória de longo prazo','Long-term memory')),e('p','',l('Memórias revisadas por você, armazenadas neste Mac.','Memories reviewed by you, stored on this Mac.')));
 const status=e('p','dashMeta');status.setAttribute('role','status');
 const container=e('div','mnemoContent');root.append(title,status,container);
 let data={rows:[],prefs:{learn:false,context:true}},review=null,bin=[],past=null,draft=null,filter='all',query='',editing=null,busy=false,backup=null;
 const safe=s=>global.JarvisBrain?.redactSecrets(String(s||''))??String(s||'');
 const messages={off:l('A gravação de memória está desligada em Settings.','Memory writing is off in Settings.'),invalid:l('Conteúdo inválido ou possível credencial. Não inclua senhas ou chaves.','Invalid content or possible credential. Do not include passwords or keys.'),duplicate:l('Esta memória já existe.','This memory already exists.'),limit:l('Limite de 600 registros locais atingido.','600 local records limit reached.'),person:l('Preciso de um toque ou de uma tecla sua antes de mudar uma memória.','I need a key or a click from you before I change a memory.'),
  declined:l('Nada foi alterado: você não confirmou na janela do Mac.','Nothing changed: you did not confirm in the Mac window.'),stale:l('Isto mudou depois de aparecer na tela. Nada foi alterado; confira de novo.','This changed after it was shown. Nothing was changed; check it again.'),
  contradiction:l('O texto corrigido pode contradizer outra memória ou decisão. Escolha o que vale.','The corrected text may contradict another memory or decision. Choose what holds.'),refused:l('Um dos itens precisa de resposta própria. Nenhum foi aprovado.','One of the items needs an answer of its own. None was approved.'),
  'not-durable':l('Nada foi apagado: não consegui gravar a lista que impede o texto de voltar de uma cópia antiga.','Nothing was erased: I could not write the list that keeps the text from coming back from an old copy.'),
  'decisions-unread':l('Não consegui ler as suas decisões, então nada novo pode valer agora. Confira o cofre em Settings.','I could not read your decisions, so nothing new can hold now. Check the vault in Settings.'),
  expired:l('Os 30 dias dela na lixeira acabaram.','Its 30 days in the bin are over.'),recording:l('Suas memórias ficam escondidas durante a gravação.','Your memories are hidden while you record.'),vault:l('A pasta do cofre pessoal não foi autorizada. Confira em Settings.','The folder of the personal vault was not allowed. Check it in Settings.'),
  unavailable:l('Banco de memória indisponível neste Mac. Seu cofre continua intacto.','Memory database unavailable on this Mac. Your vault remains intact.')};
 async function call(action,payload){try{return await opts.call(action,payload);}catch{return {ok:false,error:'unavailable'};}}
 const act=async(action,p={})=>{try{return await opts.act(action,{...p,lang:opts.lang})||{ok:false,error:'unavailable'};}catch{return {ok:false,error:'unavailable'};}};
 const why=r=>messages[r?.why]||messages[r?.error]||l('Não foi possível concluir.','Could not complete.');
 async function refresh(){const [r,own,rev,old]=await Promise.all([call('list'),act('list'),Promise.resolve().then(()=>opts.review({lang:opts.lang})).catch(()=>null),act('bin')]);if(!root.isConnected)return;if(own?.error==='recording'){container.replaceChildren();status.textContent=messages.recording;return;}review=rev;bin=old?.ok?old.rows:[];if(r?.ok&&own?.ok)r.rows=own.rows;else if(r)r.ok=false;if(!r?.ok){container.replaceChildren(button(l('Tentar novamente','Try again'),refresh));status.textContent=messages.unavailable;return;}data=r;backup=await call('backup-status');if(root.isConnected)paint();}
 async function mutate(action,payload){if(busy)return;busy=true;status.textContent=l('Salvando…','Saving…');try{const r=await (['add','preferences'].includes(action)?call(action,payload):act(action,payload));if(!root.isConnected)return;if(r?.ok){editing=draft=past=null;status.textContent=l('Atualizado neste Mac.','Updated on this Mac.');await refresh();}else{status.textContent=why(r);draft=r?.why==='contradiction'&&r.row||null;await refresh();}}finally{busy=false;}}
 function selectKind(v){const select=e('select','dashInput');for(const [k,n] of Object.entries(categories)){const option=e('option','',n[pt?0:1]);option.value=k;select.append(option);}select.value=v||'personal';select.setAttribute('aria-label',l('Categoria','Category'));return select;}
 function editor(row){
  const form=e('form','mnemoForm'),kind=selectKind(row?.type),input=e('textarea','dashInput');input.rows=3;input.required=true;input.maxLength=600;input.minLength=4;input.placeholder=l('Ex.: Meu objetivo é concluir uma meia maratona.','E.g. My goal is to finish a half marathon.');input.value=row?.text||'';input.setAttribute('aria-label',l('Texto da memória','Memory text'));
  const submit=e('button','dashButton selected',row?l('Salvar correção','Save correction'):l('Guardar memória','Save memory'));submit.type='submit';form.append(kind,input,submit);
  if(row)form.append(button(l('Cancelar','Cancel'),()=>{editing=null;paint();}));
  form.onsubmit=ev=>{ev.preventDefault();mutate(row?'edit':'add',row?{id:row.id,revision:row.revision,text:input.value,type:kind.value}:{text:input.value,kind:kind.value});};return form;
 }
 const day=iso=>String(iso||'').slice(0,10);
 // ---- The weekly review, plain on purpose: the final screen is drawn by ChatGPT. ----
 const NAMES={approve:['Aprovar','Approve'],reject:['Recusar','Turn down'],later:['Semana que vem','Next week'],replace:['Vale a nova','The new one holds'],both:['Valem as duas','Both hold'],keep:['Fica a antiga','Keep the old one']};
 const WHY={contradiction:['Pode contradizer o que já vale','May contradict what already holds'],health:['Saúde: responda uma a uma','Health: answered one by one'],money:['Dinheiro: responda uma a uma','Money: answered one by one']};
 function proposal(row){
  if(draft?.id===row.id)row=draft;
  const item=e('article','mnemoEntry'),meta=e('div','mnemoMeta'),text=e('textarea','dashInput'),actions=e('div','dashActions');
  meta.append(e('span','',categories[row.type]?.[pt?0:1]||row.type),e('span','',row.source.label+' · '+(row.source.date||'')));if(WHY[row.why])meta.append(e('span','mnemoPending',WHY[row.why][pt?0:1]));
  text.rows=2;text.maxLength=600;text.value=row.text;text.setAttribute('aria-label',l('Texto da proposta','Text of the proposal'));item.append(meta,text);
  for(const a of row.against)item.append(e('p','dashMeta',l('Hoje vale: ','Holds today: ')+'“'+safe(a.text)+'” ('+a.source.label+(a.source.date?' · '+a.source.date:'')+')'));
  for(const choice of row.actions)actions.append(button(NAMES[choice][pt?0:1],()=>mutate('settle',{id:row.id,revision:row.revision,choice,...(text.value!==row.text||draft?.id===row.id?{text:text.value}:{})})));
  item.append(actions);return item;
 }
 function reviewCard(){
  const box=e('div','mnemoReview');box.append(e('h3','',l('Revisão semanal','Weekly review')));
  if(!review?.ok){box.append(e('p','dashMeta',messages[review?.error]||messages.unavailable));return box;}
  const rows=[...review.decide.rows,...review.memory.rows],m=review.memory;
  if(!rows.length)box.append(e('p','dashEmpty',l('Nada para revisar.','Nothing to review.')));
  if(m.bulk.length>1)box.append(button(l('Aprovar as ','Approve the ')+m.bulk.length+l(' comuns',' ordinary ones'),()=>mutate('settle-bulk',{items:m.rows.filter(r=>m.bulk.includes(r.id)).map(r=>({id:r.id,revision:r.revision}))})));
  rows.forEach(r=>box.append(proposal(r)));
  const more=[m.waiting?m.waiting+l(' depois destas',' after these'):'',m.postponed?m.postponed+l(' para a semana que vem',' for next week'):''].filter(Boolean);
  const label=e('label','mnemoToggle'),check=e('input');check.type='checkbox';check.checked=review.schedule.notice;check.onchange=()=>mutate('schedule',{notice:check.checked});
  label.append(check,e('span','',l('Avisar uma vez por semana. Próxima: ','Tell me once a week. Next: ')+new Date(review.schedule.next).toLocaleString(pt?'pt-BR':'en-GB',{timeZone:review.schedule.zone,weekday:'long',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' ('+review.schedule.zone+')'));
  if(more.length)box.append(e('p','dashMeta',more.join(' · ')));box.append(label);return box;
 }
 function binCard(){
  const d=e('details','reflectionDetails');d.append(e('summary','',l('Lixeira','Bin')+' · '+bin.length),e('p','dashMeta',l('Fica 30 dias e depois sai para sempre. Enquanto está aqui, nenhuma IA recebe.','Kept for 30 days, then gone for good. While it is here, no AI receives it.')));
  for(const r of bin){const item=e('article','mnemoEntry'),actions=e('div','dashActions');actions.append(button(l('Devolver','Put back'),()=>mutate('unbin',{id:r.id,revision:r.revision})),button(l('Apagar agora','Erase now'),()=>mutate('erase',{id:r.id,revision:r.revision})));
   item.append(e('p','',safe(r.text)),e('p','dashMeta',l('Sai em ','Goes on ')+day(r.goneAt)),actions);d.append(item);}
  return d;
 }
 async function openPast(id){const r=await act('history',{id});if(!root.isConnected)return;if(!r.ok){status.textContent=why(r);return;}past=past?.id===id?null:r;paint();}
 function pastList(){
  const box=e('div','mnemoSettings');
  for(const v of past.rows){const line=e('div','mnemoEntry');line.append(e('p','dashMeta',l('Versão ','Version ')+v.version+' · '+day(v.at)+' · '+v.source.label+(v.current?l(' · atual',' · current'):'')),e('p','',safe(v.text)));
   if(!v.current)line.append(button(l('Voltar a esta','Go back to this one'),()=>mutate('restore',{id:past.id,version:v.version,revision:past.revision})));box.append(line);}
  return box;
 }
 function paint(){
  container.replaceChildren();const kept=data.rows.filter(r=>r.status==='approved'),pending=data.rows.filter(r=>r.status==='pending'),approved=data.rows.filter(r=>r.status==='approved');
  const metrics=e('div','mnemoMetrics');for(const [label,n] of [[l('Aprovadas','Approved'),approved.length],[l('Para revisar','To review'),pending.length]]){const card=e('div','mnemoMetric');card.append(e('strong','',String(n)),e('span','',label));metrics.append(card);}container.append(metrics);
  const settings=e('div','mnemoSettings');
  for(const [key,caption] of [['learn',l('Sugerir memórias a partir das minhas declarações no chat','Suggest memories from my chat statements')],['context',l('Usar memórias aprovadas relevantes nas respostas do chat clássico','Use relevant approved memories in classic chat replies')]]){
   const label=e('label','mnemoToggle'),check=e('input');check.type='checkbox';check.checked=data.prefs[key];check.onchange=()=>mutate('preferences',{...data.prefs,[key]:check.checked});label.append(check,e('span','',caption));settings.append(label);
  }
  settings.append(e('p','dashMeta',l('Sugestões são opcionais, não são fatos até aprovação. Respeita as opções de leitura e escrita de memória do app. Quando usada como contexto, a memória relevante é enviada ao provedor de IA selecionado.','Suggestions are optional, not facts until approval. Respects the app’s memory reading/writing switches. Relevant memories used as context are sent to the selected AI provider.')));
  container.append(reviewCard(),settings,backupCard(),e('h3','',l('Registrar memória','Record memory')),editor(null),e('h3','',l('Arquivo revisável','Reviewable archive')));
  const filters=e('div','mnemoFilters'),search=e('input','dashInput');search.type='search';search.placeholder=l('Buscar nas memórias…','Search memories…');search.value=query;search.setAttribute('aria-label',search.placeholder);
  const fillList=()=>{list.replaceChildren();const q=query.trim().toLowerCase();const found=kept.filter(r=>(filter==='all'||r.type===filter)&&(!q||r.text.toLowerCase().includes(q)||categories[r.type]?.join(' ').toLowerCase().includes(q)));
   if(!found.length){list.append(e('p','dashEmpty',l('Nenhuma memória nesta seleção.','No memories in this selection.')));return;}
   for(const r of found){const item=e('article','mnemoEntry'),meta=e('div','mnemoMeta');meta.append(e('span','',categories[r.type]?.[pt?0:1]||r.type),e('span','',r.updated.slice(0,10)));item.append(meta);
    if(editing===r.id)item.append(editor(r));else{item.append(e('p','',safe(r.text)));const actions=e('div','dashActions');actions.append(button(l('Corrigir','Edit'),()=>{editing=r.id;fillList();}),button(l('Histórico','History')+' · '+r.versions,()=>openPast(r.id)),button(l('Excluir','Delete'),()=>mutate('remove',{id:r.id,revision:r.revision})));item.append(actions);if(past?.id===r.id)item.append(pastList());}
    list.append(item);
   }};
  for(const [key,caption] of [['all',l('Todas','All')],...Object.entries(categories).map(([k,n])=>[k,n[pt?0:1]])]){const b=button(caption,()=>{filter=key;editing=null;paint();});if(filter===key)b.classList.add('selected');filters.append(b);}
  const list=e('div','mnemoList');search.oninput=()=>{query=search.value;editing=null;fillList();};container.append(filters,search,list,binCard());fillList();
  container.append(e('p','dashMeta',l('SQLite local · não sincronizado com GitHub/Obsidian · não criptografado pelo app. A data indica a última alteração, não quando o fato ocorreu. Excluir manda para a lixeira por 30 dias e não apaga conversas ou notas antigas.','Local SQLite · not synced to GitHub/Obsidian · not encrypted by the app. Date indicates last edit, not when the fact occurred. Deleting sends it to the bin for 30 days and does not delete old chats or notes.')));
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
  box.append(e('p','dashMeta',line),out,e('p','dashMeta',l('As cópias diárias incluem memórias, objetivos, reflexões e tarefas dos agentes. Um item apagado para sempre continua nas cópias cifradas antigas até 14 mais novas as substituírem, mas não volta quando você recupera uma delas.','Daily copies include memories, goals, reflections and agent tasks. An item erased for good stays in the old encrypted copies until 14 newer ones replace them, but does not come back when you recover one.')));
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
