(function(global){
'use strict';
const categories={personal:['Pessoal','Personal'],episodic:['Episódica','Episodic'],strategic:['Estratégica','Strategic'],operational:['Operacional','Operational'],reflective:['Reflexiva','Reflective']};
function mount(root,opts){
 const pt=opts.lang==='pt',l=(a,b)=>pt?a:b, e=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
 const button=(t,fn)=>{const b=e('button','dashButton',t);b.type='button';b.onclick=fn;return b;};
 const title=e('div','mnemoTitle');title.append(e('div','dashEyebrow','Mnemosyne'),e('h2','',l('Memória de longo prazo','Long-term memory')),e('p','',l('Memórias revisadas por você, armazenadas neste Mac.','Memories reviewed by you, stored on this Mac.')));
 const status=e('p','dashMeta');status.setAttribute('role','status');
 const container=e('div','mnemoContent');root.append(title,status,container);
 let data={rows:[],prefs:{learn:false,context:true}},filter='all',query='',editing=null,busy=false,backup=null;
 const safe=s=>global.JarvisBrain?.redactSecrets(String(s||''))??String(s||'');
 const messages={off:l('A gravação de memória está desligada em Settings.','Memory writing is off in Settings.'),invalid:l('Conteúdo inválido ou possível credencial. Não inclua senhas ou chaves.','Invalid content or possible credential. Do not include passwords or keys.'),duplicate:l('Esta memória já existe.','This memory already exists.'),limit:l('Limite de 600 registros locais atingido.','600 local records limit reached.'),unavailable:l('Banco de memória indisponível neste Mac. Seu cofre continua intacto.','Memory database unavailable on this Mac. Your vault remains intact.')};
 async function call(action,payload){try{return await opts.call(action,payload);}catch{return {ok:false,error:'unavailable'};}}
 async function refresh(){const r=await call('list');if(!root.isConnected)return;if(!r?.ok){container.replaceChildren(button(l('Tentar novamente','Try again'),refresh));status.textContent=messages.unavailable;return;}data=r;backup=await call('backup-status');if(root.isConnected)paint();}
 async function mutate(action,payload){if(busy)return;busy=true;status.textContent=l('Salvando…','Saving…');try{const r=await call(action,payload);if(!root.isConnected)return;if(r?.ok){editing=null;status.textContent=l('Atualizado neste Mac.','Updated on this Mac.');await refresh();}else{status.textContent=messages[r?.error]||l('Não foi possível concluir.','Could not complete.');await refresh();}}finally{busy=false;}}
 function selectKind(v){const select=e('select','dashInput');for(const [k,n] of Object.entries(categories)){const option=e('option','',n[pt?0:1]);option.value=k;select.append(option);}select.value=v||'personal';select.setAttribute('aria-label',l('Categoria','Category'));return select;}
 function editor(row){
  const form=e('form','mnemoForm'),kind=selectKind(row?.kind),input=e('textarea','dashInput');input.rows=3;input.required=true;input.maxLength=600;input.minLength=4;input.placeholder=l('Ex.: Meu objetivo é concluir uma meia maratona.','E.g. My goal is to finish a half marathon.');input.value=row?.text||'';input.setAttribute('aria-label',l('Texto da memória','Memory text'));
  const submit=e('button','dashButton selected',row?.status==='pending'?l('Aprovar memória','Approve memory'):row?l('Salvar correção','Save correction'):l('Guardar memória','Save memory'));submit.type='submit';form.append(kind,input,submit);
  if(row)form.append(button(l('Cancelar','Cancel'),()=>{editing=null;paint();}));
  form.onsubmit=ev=>{ev.preventDefault();mutate(row?'edit':'add',{id:row?.id,text:input.value,kind:kind.value,approve:row?.status==='pending'});};return form;
 }
 function paint(){
  container.replaceChildren();const pending=data.rows.filter(r=>r.status==='pending'),approved=data.rows.filter(r=>r.status==='approved');
  const metrics=e('div','mnemoMetrics');for(const [label,n] of [[l('Aprovadas','Approved'),approved.length],[l('Para revisar','To review'),pending.length]]){const card=e('div','mnemoMetric');card.append(e('strong','',String(n)),e('span','',label));metrics.append(card);}container.append(metrics);
  const settings=e('div','mnemoSettings');
  for(const [key,caption] of [['learn',l('Sugerir memórias a partir das minhas declarações no chat','Suggest memories from my chat statements')],['context',l('Usar memórias aprovadas relevantes nas respostas do chat clássico','Use relevant approved memories in classic chat replies')]]){
   const label=e('label','mnemoToggle'),check=e('input');check.type='checkbox';check.checked=data.prefs[key];check.onchange=()=>mutate('preferences',{...data.prefs,[key]:check.checked});label.append(check,e('span','',caption));settings.append(label);
  }
  settings.append(e('p','dashMeta',l('Sugestões são opcionais, não são fatos até aprovação. Respeita as opções de leitura e escrita de memória do app. Quando usada como contexto, a memória relevante é enviada ao provedor de IA selecionado.','Suggestions are optional, not facts until approval. Respects the app’s memory reading/writing switches. Relevant memories used as context are sent to the selected AI provider.')));
  container.append(settings,backupCard(),e('h3','',l('Registrar memória','Record memory')),editor(null),e('h3','',l('Arquivo revisável','Reviewable archive')));
  const filters=e('div','mnemoFilters'),search=e('input','dashInput');search.type='search';search.placeholder=l('Buscar nas memórias…','Search memories…');search.value=query;search.setAttribute('aria-label',search.placeholder);
  const fillList=()=>{list.replaceChildren();const q=query.trim().toLowerCase();const found=data.rows.filter(r=>(filter==='all'||r.status===filter||r.kind===filter)&&(!q||r.text.toLowerCase().includes(q)||categories[r.kind]?.join(' ').toLowerCase().includes(q)));
   if(!found.length){list.append(e('p','dashEmpty',l('Nenhuma memória nesta seleção.','No memories in this selection.')));return;}
   for(const r of found){const item=e('article','mnemoEntry'),meta=e('div','mnemoMeta');meta.append(e('span','',categories[r.kind]?.[pt?0:1]||r.kind),e('span',r.status==='pending'?'mnemoPending':'',r.status==='pending'?l('Para revisar','To review'):l('Aprovada','Approved')),e('span','',r.updated.slice(0,10)));item.append(meta);
    if(editing===r.id)item.append(editor(r));else{item.append(e('p','',safe(r.text)));const actions=e('div','dashActions');actions.append(button(r.status==='pending'?l('Revisar e aprovar','Review and approve'):l('Corrigir','Edit'),()=>{editing=r.id;fillList();}),button(r.status==='pending'?l('Descartar','Dismiss'):l('Excluir','Delete'),()=>{if(confirm(l('Remover esta memória local? O cofre Obsidian não será alterado.','Remove this local memory? The Obsidian vault will not change.')))mutate('remove',{id:r.id});}));item.append(actions);}
    list.append(item);
   }};
  for(const [key,caption] of [['all',l('Todas','All')],['pending',l('Para revisar','To review')],['approved',l('Aprovadas','Approved')],...Object.entries(categories).map(([k,n])=>[k,n[pt?0:1]])]){const b=button(caption,()=>{filter=key;editing=null;paint();});if(filter===key)b.classList.add('selected');filters.append(b);}
  const list=e('div','mnemoList');search.oninput=()=>{query=search.value;editing=null;fillList();};container.append(filters,search,list);fillList();
  container.append(e('p','dashMeta',l('SQLite local · não sincronizado com GitHub/Obsidian · não criptografado pelo app. A data indica a última alteração, não quando o fato ocorreu. Excluir aqui não apaga conversas ou notas antigas.','Local SQLite · not synced to GitHub/Obsidian · not encrypted by the app. Date indicates last edit, not when the fact occurred. Deleting here does not delete old chats or notes.')));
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
  box.append(e('p','dashMeta',line),out,e('p','dashMeta',l('As cópias diárias incluem memórias, objetivos, reflexões e tarefas dos agentes. Um item excluído continua nas cópias antigas até elas serem substituídas (14 cópias).','Daily copies include memories, goals, reflections and agent tasks. A deleted item stays in older copies until they rotate out (14 copies).')));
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
