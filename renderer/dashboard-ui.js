(function(global) {
  'use strict';
  const D=global.JarvisDashboard;
  const e=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  function button(label, fn, cls='dashButton') {const b=e('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
  const heading=(title,desc)=>{const a=e('div','dashHeading');a.append(e('h2','',title));if(desc)a.append(e('p','',desc));return a;};
  const textSafe=s=>global.JarvisBrain?.redactSecrets(String(s??''))??String(s??'');
  function detailsList(lines,max=3) {
    const wrap=e('div','dashLines');
    lines.slice(0,max).forEach(l=>wrap.append(e('p','',textSafe(l))));
    if(lines.length>max){const more=e('details','dashDetails');more.append(e('summary','', '+'+(lines.length-max)+' more / mais'));lines.slice(max).forEach(l=>more.append(e('p','',textSafe(l))));wrap.append(more);}
    return wrap;
  }
  function briefing(body, b, opts) {
    const pt=opts.lang==='pt', l=(a,z)=>pt?a:z;
    const note=b.note, hero=e('section','briefHero');
    const date=new Intl.DateTimeFormat(pt?'pt-BR':'en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
    hero.append(e('span','dashEyebrow',date),e('h2','',l('Seu dia, em perspectiva.','Your day at a glance.')),e('p','',textSafe(opts.day.intro)));
    hero.append(e('div','dashMeta',note.updated?l('Memória atualizada: ','Vault updated: ')+textSafe(note.updated):l('Data de atualização indisponível','Vault update date unavailable')));
    const links=e('div','dashActions');links.append(button(l('Calendário','Calendar'),opts.calendar),button(l('Notícias ao vivo','Live news'),opts.news));hero.append(links);body.append(hero,e('div','briefRinging'));
    const grid=e('div','briefGrid');
    for(const part of opts.day.sections){
      const card=e('section','dashCard briefCard brief-'+part.id),top=e('div','dashCardHead');
      top.append(e('h3','',part.title));if(opts.go[part.id])top.append(button(l('Abrir','Open'),opts.go[part.id]));card.append(top);
      if(part.id==='news'&&part.stories?.length)part.stories.forEach(n=>{const row=button('',()=>opts.story(n),'briefStory');row.append(e('span','',textSafe(n.title)));if(n.briefingContext)row.append(e('p','',textSafe(n.briefingContext)));row.append(e('small','',textSafe(n.source+(n.briefingDate?' · '+n.briefingDate:''))));card.append(row);});
      else if(part.state==='missing')card.append(e('p','dashEmpty',textSafe(part.lines[0])));
      else card.append(detailsList(part.lines,5));
      if(part.why)card.append(e('p','dashMeta',textSafe(part.why)));
      if(part.source&&part.state!=='missing')card.append(e('p','dashMeta',l('Fonte: ','Source: ')+textSafe(part.source)));
      grid.append(card);
    }
    body.append(grid,e('p','briefClosing',textSafe(opts.day.closing)));
    // The full vault note stays one click away.
    const saved=[['agenda',l('Agenda da nota','Vault agenda')],['health',l('Saúde e treino','Health and training')],['weather',l('Clima','Weather')],['news',l('Notícias','News')]].filter(([id])=>note[id]?.length);
    if(saved.length){const d=e('details','dashCard dashDetails');d.append(e('summary','',l('Nota do cofre completa','Full vault note')));for(const [id,title] of saved)d.append(e('h3','',title),detailsList(note[id]));body.append(d);}
    const imp=b.sections.find(s=>s.id==='improvements');
    if(imp?.lines.length){const d=e('details','dashCard dashDetails');d.append(e('summary','',l('Melhorias do JARVIS','JARVIS improvements')+' · '+imp.lines.length));d.append(detailsList(imp.lines,2));body.append(d);}
    body.append(e('p','dashMeta',l('O briefing local não usa IA paga. Notícias incluem contexto do feed quando disponível; data e fonte identificam dados salvos. E-mail: só remetente e assunto.','The local briefing uses no paid AI. News includes feed context when available; dates and sources identify saved data. Email: sender and subject only.')));
  }
  function memory(body,opts) {
    const pt=opts.lang==='pt',l=(a,z)=>pt?a:z;
    if(opts.showcase){body.append(e('p','dashEmpty',l('Memória oculta no modo de gravação.','Memory hidden in showcase mode.')));return;}
    const groups=D.groupNotes(opts.notes), hero=e('section','dashCard memoryHero');
    const title=e('div','memoryTitle');title.append(e('h2','',l('Cortex · Neural Atlas','Cortex · Neural Atlas')),e('p','',opts.connected?l('Cofre pessoal verificado · ','Personal vault verified · ')+opts.notes.length+l(' notas carregadas',' loaded notes'):l('Cofre pessoal não verificado','Personal vault not verified')));
    const atlas=e('div','memoryAtlas');hero.append(title);body.append(hero);
    let selectAtlas=()=>{};
    if(opts.connected){hero.append(atlas);global.JarvisMemoryAtlas.mount(atlas,groups,{lang:opts.lang,safe:textSafe,search:opts.search,select:n=>selectAtlas(n)});}
    const tech=e('section','csTechnical'),t=opts.cortexStatus?.technical;
    tech.append(e('h3','',l('Cofre técnico','Technical vault')));
    if(opts.cortexStatus?.ok&&t?.connected){
      const metrics=e('div','csTechnicalGrid');
      for(const [k,label] of [['current',l('Registros atuais','Current records')],['proposed',l('Propostas','Proposed')],['conflicts',l('Conflitos','Conflicts')],['held',l('Retidos','Held')],['unlabelled',l('Sem classificação','Unlabelled')]]){
        const m=e('div');m.append(e('strong','',Array.isArray(t[k])?String(t[k].length):Number.isInteger(t[k])?String(t[k]):'—'),e('span','dashMeta',label));metrics.append(m);
      }
      tech.append(metrics);
    }else tech.append(e('p','dashMeta',opts.cortexStatus?.ok?l('Não conectado','Not connected'):l('Status indisponível','Status unavailable')));
    hero.append(tech);
    const tools=e('div','dashActions');tools.append(button(l('Sincronizar','Sync memory'),opts.sync),button(l('Escolher cofre','Choose vault'),opts.choose));body.append(tools);
    if(!opts.showcase && !opts.connected){
      const diagnostic=e('section','dashCard memoryDiagnostic');
      diagnostic.append(e('h3','',l('Verificação da memória','Memory verification')),e('p','',opts.diagnostic||l('Escolha o cofre privado.','Choose the private vault.')));
      if(opts.verify)diagnostic.append(button(l('Verificar novamente','Verify again'),opts.verify));
      if(opts.repairRoot)diagnostic.append(button(l('Usar raiz verificada','Use verified root'),opts.repairRoot));
      body.append(diagnostic);
    }
    if(!opts.connected || opts.showcase) return;
    const groupsEl=e('div','memoryGroups'), list=e('div','dashCard memoryList'), preview=e('div','dashCard memoryPreview');let selected='All';
    const search=e('input','dashInput');search.type='search';search.placeholder=l('Buscar no título ou conteúdo das notas…','Search note titles or content…');search.setAttribute('aria-label',search.placeholder);
    // The text comes for this one click, and stays only while it is on the screen.
    let opening=0;
    async function showNote(n){if(!n)return;const mine=++opening,r=await opts.open(n.id);if(mine!==opening||!preview.isConnected)return;
      preview.replaceChildren(e('h3','',textSafe(n.path)),r.ok?e('pre','',textSafe(r.note.text)):e('p','dashEmpty',r.error==='recording'?l('Oculta durante a gravação.','Hidden while recording.'):l('Não foi possível abrir esta nota. Clique outra vez.','Could not open this note. Click it again.')));}
    selectAtlas=n=>{showNote(n);};
    const paint=()=>{groupsEl.replaceChildren();Object.entries({All:opts.notes,...groups}).forEach(([name,ns])=>groupsEl.append(button(name+' · '+ns.length,()=>{selected=name;preview.replaceChildren();paint();},'dashButton '+(name===selected?'selected':''))));
      list.replaceChildren();const source=selected==='All'?opts.notes:groups[selected];const matches=found?found.map(id=>source.find(n=>n.id===id)).filter(Boolean):source;
      for(const n of matches.slice(0,150)){
        const b=button(textSafe(n.path),()=>showNote(n),'noteRow');list.append(b);}
      if(!list.children.length)list.append(e('p','dashEmpty',l('Nenhuma nota encontrada.','No matching notes.')));
    };
    // The main process looks inside the notes and answers with the ones that match, best first.
    let found=null,typing;search.addEventListener('input',()=>{clearTimeout(typing);const q=search.value.trim();if(!q){found=null;paint();return;}
      typing=setTimeout(async()=>{const r=await opts.search(q);if(search.value.trim()===q&&search.isConnected){found=r.ok?r.rows.map(n=>n.id):[];paint();if(!r.ok)list.replaceChildren(e('p','dashEmpty',l('Não foi possível buscar. Digite outra vez.','Could not search. Type it again.')));}},200);});body.append(groupsEl,search,list,preview);paint();
    body.append(e('p','dashMeta',l('O atlas apresenta notas reais, 60 por página; referências entre páginas não são desenhadas. Não há conexões semânticas inventadas.','The atlas shows real notes, 60 per page; cross-page references are not drawn. No inferred semantic links.')));
  }
  function calendar(body,opts) {
    const pt=opts.lang==='pt',l=(a,z)=>pt?a:z,locale=pt?'pt-BR':'en-GB',today=D.dateKey(new Date());
    const data=D.agendaRecords(opts.note,global.JarvisWatchtower,new Date());let local=D.localEvents(opts.local),selected=today,month=D.parseKey(today),editing=null;
    if(opts.googleStatus)body.append(e('p','dashMeta',opts.googleStatus));
    const root=e('section','dashCard calendarCard'), toolbar=e('div','calendarToolbar'),grid=e('div','calendarGrid'),day=e('section','dashCard daySchedule');body.append(root,day);root.append(toolbar,grid);
    const persist=(next)=>{if(next.length>500){alert(l('Limite de 500 compromissos locais.','Limit of 500 local events.'));return false;}if(!opts.save(next)){alert(l('Não foi possível salvar neste Mac.','Could not save on this Mac.'));return false;}local=next;return true;};
    function paint() {
      toolbar.replaceChildren();toolbar.append(button('‹',()=>shift(-1)),e('h2','',new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'}).format(month)),button('›',()=>shift(1)),button(l('Hoje','Today'),()=>{selected=today;month=D.parseKey(today);editing=null;paint();}));
      grid.replaceChildren();(pt?['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']:['Mon','Tue','Wed','Thu','Fri','Sat','Sun']).forEach(d=>grid.append(e('div','calWeekday',d)));
      const all=[...data.records,...local,...global.JarvisSentinelView.newTo(opts.google||[],local)];
      for(const d of D.monthGrid(month.getFullYear(),month.getMonth())){
        const b=button(String(d.day),()=>{selected=d.key;month=D.parseKey(d.key);editing=null;paint();},'calendarDay'+(!d.inMonth?' outside':'')+(d.key===today?' today':'')+(d.key===selected?' selected':''));
        b.setAttribute('aria-label',d.key);b.setAttribute('aria-pressed',String(d.key===selected));const count=all.filter(x=>x.date===d.key).length;if(count)b.append(e('span','dayDot',String(count)));grid.append(b);
      }
      day.replaceChildren(heading(new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long'}).format(D.parseKey(selected)),l('Compromissos registrados','Recorded events')));
      const events=all.filter(x=>x.date===selected).sort((a,b)=>a.time.localeCompare(b.time));
      for(const v of events){const row=e('div','eventRow');const t=e('div','eventTime',v.time||l('—','—'));const desc=e('div','eventText');desc.append(e('strong','',textSafe(v.title)),e('small','',v.source==='local'?l('Neste Mac','On this Mac'):v.source==='google'?'Google Calendar':l('Memória · briefing','Vault · briefing')));row.append(t,desc);
        const when=v.time?new Date(v.date+'T'+v.time+':00').getTime():0;
        if(opts.remind&&when>Date.now()){const bell=button(l('Lembrar','Remind me'),async()=>{bell.disabled=true;bell.textContent=await opts.remind({text:v.title,due:when})?l('Lembrete criado','Reminder set'):l('Não foi possível criar','Could not set it');});row.append(bell);}
        if(v.source==='local'){row.append(button(l('Editar','Edit'),()=>{editing=v;paint();}),button(l('Excluir','Delete'),()=>{if(confirm(l('Excluir este compromisso local?','Delete this local event?'))&&persist(local.filter(x=>x.id!==v.id))){editing=null;paint();}}));}day.append(row);}
      if(!events.length)day.append(e('p','dashEmpty',l('Nenhum compromisso registrado para este dia.','No recorded events for this day.')));
      const form=e('form','eventForm');const name=e('input','dashInput');name.required=true;name.maxLength=200;name.placeholder=l('Novo compromisso','New event');name.setAttribute('aria-label',name.placeholder);name.value=editing?.title||'';
      const time=e('input','dashInput');time.type='time';time.setAttribute('aria-label',l('Horário opcional','Optional time'));time.value=editing?.time||'';
      const save=e('button','dashButton selected',editing?l('Salvar edição','Save edit'):l('Adicionar','Add'));save.type='submit';form.append(name,time,save);if(editing)form.append(button(l('Cancelar','Cancel'),()=>{editing=null;paint();}));
      form.addEventListener('submit',ev=>{ev.preventDefault();const title=name.value.trim();if(!title)return;const next=[...local.filter(x=>x.id!==editing?.id),{id:editing?.id||crypto.randomUUID(),date:selected,title,time:time.value,source:'local'}];if(persist(next)){editing=null;paint();}});
      day.append(form);
    }
    function shift(delta){month=new Date(month.getFullYear(),month.getMonth()+delta,1,12);selected=D.dateKey(month);editing=null;paint();}
    paint();
    if(data.unscheduled.length){const box=e('section','dashCard');box.append(e('h3','',l('Sem data confirmada','No confirmed date')),detailsList(data.unscheduled,4));body.append(box);}
    body.append(e('p','dashMeta',l('Fonte: agenda em Memory/briefing.md, compromissos salvos neste Mac e o Google Calendar, só leitura, quando conectado em Settings.','Source: vault briefing agenda, events saved on this Mac and Google Calendar, read-only, when connected in Settings.')));
  }
  function news(body,opts) {
    const pt=opts.lang==='pt',l=(a,z)=>pt?a:z;
    const groups=D.newsGroups(opts.items),filter=e('div','newsFilters'),grid=e('div','newsGrid');let active='All';
    const intro=heading(l('Radar de notícias','News radar'),opts.updated||l('Atualização indisponível','Update unavailable'));const refresh=button(l('Atualizar','Refresh'),async()=>{refresh.disabled=true;refresh.textContent=l('Atualizando…','Refreshing…');try{await opts.refresh();}finally{refresh.disabled=false;refresh.textContent=l('Atualizar','Refresh');}});intro.append(refresh);body.append(intro);if(opts.costNote)body.append(e('p','dashMeta',opts.costNote));
    let region=null;global.JarvisObservatory.mountGlobe(body,opts.items,opts.lang,r=>{region=r;active='Region';paint();grid.scrollIntoView({block:'nearest'});});body.append(filter,grid);
    const label={All:l('Todas','All'),General:l('Principais','Top stories'),Business:l('Economia','Business'),Technology:l('Tecnologia','Technology'),Brazil:'Brasil'};
    function paint(){filter.replaceChildren();for(const [id,items] of Object.entries({All:opts.items,...groups}))filter.append(button(label[id]+' · '+items.length,()=>{region=null;active=id;paint();},'dashButton '+(active===id?'selected':'')));
      grid.replaceChildren();const list=active==='Region'?(region?.items||[]):active==='All'?opts.items:groups[active];if(region)grid.append(e('h3','',region.name));
      list.forEach((n,i)=>{const card=button('',()=>opts.open(n),'newsTile '+(i===0?'leadStory':''));const meta=e('div','newsMeta');meta.append(e('span','newsSource',n.source),e('span','',opts.age(n.publishedAt)||''));const image=global.JarvisRail.imageAllowed(n.image,n.source)?n.image:null;
        const fallback=()=>e('div','obsNoPhoto',l('Foto indisponível','Photo unavailable'));
        if(image){const pic=e('img','obsPhoto');pic.alt='';pic.referrerPolicy='no-referrer';pic.loading='lazy';pic.onerror=()=>pic.replaceWith(fallback());pic.src=image;card.append(pic);}else card.append(fallback());
        card.append(meta,e('h3','',n.title));if(n.description)card.append(e('p','obsSummary',n.description));card.append(e('span','newsRead',l('Ver resumo e explicação','Summary and explanation')));grid.append(card);});
      if(!list.length)grid.append(e('p','dashEmpty',l('Nenhuma manchete nesta seção por enquanto.','No headlines in this section yet.')));
    }paint();
  }
  global.JarvisDashboardUI={briefing,memory,calendar,news};
})(window);
