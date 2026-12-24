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
    const verdict=b.sections.find(s=>s.id==='verdict');
    hero.append(e('span','dashEyebrow',date),e('h2','',l('Seu dia, em perspectiva.','Your day at a glance.')),e('p','',textSafe(verdict?.lines[0]||l('Sem atualização.','No update.'))));
    hero.append(e('div','dashMeta',note.updated?l('Memória atualizada: ','Vault updated: ')+textSafe(note.updated):l('Data de atualização indisponível','Vault update date unavailable')));
    const links=e('div','dashActions');links.append(button(l('Calendário','Calendar'),opts.calendar),button(l('Notícias ao vivo','Live news'),opts.news));hero.append(links);body.append(hero);
    const grid=e('div','briefGrid');
    const specs=[['agenda',l('Agenda','Agenda'),'01'],['health',l('Saúde & treino','Health & training'),'02'],['commitments',l('Prioridades','Priorities'),'03'],['inbox',l('E-mails','Inbox'),'04'],['weather',l('Clima','Weather'),'05'],['news',l('Notícias da memória','Vault news'),'06']];
    for(const [id,title] of specs){
      const lines=id==='agenda'&&b.sections.find(x=>x.id==='agenda')?b.sections.find(x=>x.id==='agenda').lines:note[id]||[], card=e('section','dashCard briefCard brief-'+id);
      const top=e('div','dashCardHead');top.append(e('h3','',title),e('span','dashCount',note.present?.[id]?String(lines.length):'—'));card.append(top);
      if(lines.length)card.append(detailsList(lines));
      else card.append(e('p','dashEmpty',note.present?.[id]?l('Nada registrado nesta seção.','Nothing recorded in this section.'):l('Sem dados no briefing da memória.','No data in the vault briefing.')));
      if(id==='agenda'&&note.agenda?.length){const d=e('details','dashDetails');d.append(e('summary','',l('Agenda completa da nota','Full vault agenda')),detailsList(note.agenda));card.append(d);}
      grid.append(card);
    }
    body.append(grid);
    const imp=b.sections.find(s=>s.id==='improvements');
    if(imp?.lines.length){const d=e('details','dashCard dashDetails');d.append(e('summary','',l('Melhorias do JARVIS','JARVIS improvements')+' · '+imp.lines.length));d.append(detailsList(imp.lines,2));body.append(d);}
    body.append(e('p','dashMeta',l('Fonte: Memory/briefing.md. O resumo reflete as informações salvas no cofre.','Source: Memory/briefing.md. This reflects the last saved vault information.')));
  }
  function memory(body,opts) {
    const pt=opts.lang==='pt',l=(a,z)=>pt?a:z;
    const groups=D.groupNotes(opts.notes), hero=e('section','dashCard memoryHero');
    const title=e('div','memoryTitle');title.append(e('div','dashEyebrow',l('MEMÓRIA COMPARTILHADA','SHARED MEMORY')),e('h2','',l('Córtex neural','Neural cortex')),e('p','',opts.connected?l('Cofre verificado · ','Vault verified · ')+opts.notes.length+l(' notas carregadas',' loaded notes'):l('Cofre não verificado','Vault not verified')));
    const atlas=e('div','memoryAtlas');hero.append(title,atlas);body.append(hero);
    let selectAtlas=()=>{};
    global.JarvisMemoryAtlas.mount(atlas,groups,{lang:opts.lang,safe:textSafe,select:n=>selectAtlas(n)});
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
    function showNote(n){if(n)preview.replaceChildren(e('h3','',textSafe(n.path)),e('pre','',textSafe(n.text||'').slice(0,12000)));}
    selectAtlas=n=>{showNote(n);preview.scrollIntoView({block:'nearest'});};
    const paint=()=>{groupsEl.replaceChildren();Object.entries({All:opts.notes,...groups}).forEach(([name,ns])=>groupsEl.append(button(name+' · '+ns.length,()=>{selected=name;preview.replaceChildren();paint();},'dashButton '+(name===selected?'selected':''))));
      list.replaceChildren();const source=selected==='All'?opts.notes:groups[selected];const q=search.value.trim();const I=global.JarvisIntelligence;
      const matches=q&&I?source.map(n=>({n,score:I.scoreNote(n,I.expandTokens(I.tokenize(q).slice(0,24)))+(I.fold(n.path).includes(I.fold(q))?20:0)+(I.fold(n.text).includes(I.fold(q))?4:0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).map(x=>x.n):source;
      for(const n of matches.slice(0,150)){
        const b=button(textSafe(n.path),()=>showNote(n),'noteRow');list.append(b);}
      if(!list.children.length)list.append(e('p','dashEmpty',l('Nenhuma nota encontrada.','No matching notes.')));
    };search.addEventListener('input',paint);body.append(groupsEl,search,list,preview);paint();
    body.append(e('p','dashMeta',l('O atlas apresenta notas reais, 60 por página; referências entre páginas não são desenhadas. Não há conexões semânticas inventadas.','The atlas shows real notes, 60 per page; cross-page references are not drawn. No inferred semantic links.')));
  }
  function calendar(body,opts) {
    const pt=opts.lang==='pt',l=(a,z)=>pt?a:z,locale=pt?'pt-BR':'en-GB',today=D.dateKey(new Date());
    const data=D.agendaRecords(opts.note,global.JarvisWatchtower,new Date());let local=D.localEvents(opts.local),selected=today,month=D.parseKey(today),editing=null;
    const root=e('section','dashCard calendarCard'), toolbar=e('div','calendarToolbar'),grid=e('div','calendarGrid'),day=e('section','dashCard daySchedule');body.append(root,day);root.append(toolbar,grid);
    const persist=(next)=>{if(next.length>500){alert(l('Limite de 500 compromissos locais.','Limit of 500 local events.'));return false;}if(!opts.save(next)){alert(l('Não foi possível salvar neste Mac.','Could not save on this Mac.'));return false;}local=next;return true;};
    function paint() {
      toolbar.replaceChildren();toolbar.append(button('‹',()=>shift(-1)),e('h2','',new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'}).format(month)),button('›',()=>shift(1)),button(l('Hoje','Today'),()=>{selected=today;month=D.parseKey(today);editing=null;paint();}));
      grid.replaceChildren();(pt?['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']:['Mon','Tue','Wed','Thu','Fri','Sat','Sun']).forEach(d=>grid.append(e('div','calWeekday',d)));
      const all=[...data.records,...local];
      for(const d of D.monthGrid(month.getFullYear(),month.getMonth())){
        const b=button(String(d.day),()=>{selected=d.key;month=D.parseKey(d.key);editing=null;paint();},'calendarDay'+(!d.inMonth?' outside':'')+(d.key===today?' today':'')+(d.key===selected?' selected':''));
        b.setAttribute('aria-label',d.key);b.setAttribute('aria-pressed',String(d.key===selected));const count=all.filter(x=>x.date===d.key).length;if(count)b.append(e('span','dayDot',String(count)));grid.append(b);
      }
      day.replaceChildren(heading(new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long'}).format(D.parseKey(selected)),l('Compromissos registrados','Recorded events')));
      const events=all.filter(x=>x.date===selected).sort((a,b)=>a.time.localeCompare(b.time));
      for(const v of events){const row=e('div','eventRow');const t=e('div','eventTime',v.time||l('—','—'));const desc=e('div','eventText');desc.append(e('strong','',textSafe(v.title)),e('small','',v.source==='local'?l('Neste Mac','On this Mac'):l('Memória · briefing','Vault · briefing')));row.append(t,desc);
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
    body.append(e('p','dashMeta',l('Fonte: agenda em Memory/briefing.md e compromissos salvos neste Mac. Apple/Google Calendar não estão conectados.','Source: vault briefing agenda and events saved on this Mac. Apple/Google Calendar are not connected.')));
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
