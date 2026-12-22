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
      const lines=note[id]||[], card=e('section','dashCard briefCard brief-'+id);
      const top=e('div','dashCardHead');top.append(e('h3','',title),e('span','dashCount',note.present?.[id]?String(lines.length):'—'));card.append(top);
      if(lines.length)card.append(detailsList(lines));
      else card.append(e('p','dashEmpty',note.present?.[id]?l('Nada registrado nesta seção.','Nothing recorded in this section.'):l('Sem dados no briefing da memória.','No data in the vault briefing.')));
      grid.append(card);
    }
    body.append(grid);
    const imp=b.sections.find(s=>s.id==='improvements');
    if(imp?.lines.length){const d=e('details','dashCard dashDetails');d.append(e('summary','',l('Melhorias do JARVIS','JARVIS improvements')+' · '+imp.lines.length));d.append(detailsList(imp.lines,2));body.append(d);}
    body.append(e('p','dashMeta',l('Fonte: Memory/briefing.md. O resumo reflete as informações salvas no cofre.','Source: Memory/briefing.md. This reflects the last saved vault information.')));
  }
  function neural(Canvas, groups) {
    const ctx=Canvas.getContext('2d');if(!ctx)return;
    const w=Canvas.width=480,h=Canvas.height=285;
    ctx.clearRect(0,0,w,h);
    // Schematic silhouette: two hemispheres, lightly curved network. Nodes are
    // visual category markers, not inferred semantic links between notes.
    const rng=i=>{const x=Math.sin(i*17.13+4.1)*14353.97;return x-Math.floor(x);};
    const nodes=[];
    for(let i=0;i<96;i++){
      const side=i<48?-1:1, a=rng(i*3)*Math.PI*2,r=Math.sqrt(rng(i*3+1));
      const x=w/2+side*63+Math.cos(a)*60*r,y=h/2+Math.sin(a)*106*r;
      if(side*(x-w/2)>5)nodes.push({x,y,c:i});
    }
    ctx.lineWidth=.8;
    for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
      const a=nodes[i],b=nodes[j],d=Math.hypot(a.x-b.x,a.y-b.y);
      if(d<34){ctx.strokeStyle='rgba(76,201,246,'+(.35*(1-d/34)+.05)+')';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
    }
    const colors=['#7dd3fc','#67e8f9','#a5b4fc','#86efac','#fcd34d','#93c5fd'];
    nodes.forEach((p,i)=>{ctx.beginPath();ctx.fillStyle=colors[Math.floor(i/16)%6];ctx.globalAlpha=.4+rng(i)*.6;ctx.arc(p.x,p.y,i%7===0?2.8:1.55,0,Math.PI*2);ctx.fill();});
    ctx.globalAlpha=1;
    ctx.strokeStyle='#5c98b0';ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(w/2,36);ctx.lineTo(w/2,250);ctx.stroke();ctx.setLineDash([]);
    Object.entries(groups).forEach(([name,notes],i)=>{const x=i<3?18:356,y=74+(i%3)*65;ctx.fillStyle=colors[i];ctx.font='600 11px sans-serif';ctx.fillText(name.toUpperCase(),x,y);ctx.font='22px sans-serif';ctx.fillText(notes.length,x,y+23);});
  }
  function memory(body,opts) {
    const pt=opts.lang==='pt',l=(a,z)=>pt?a:z;
    const groups=D.groupNotes(opts.notes), hero=e('section','dashCard memoryHero');
    const title=e('div','memoryTitle');title.append(e('div','dashEyebrow',l('MEMÓRIA COMPARTILHADA','SHARED MEMORY')),e('h2','',l('Rede neural','Neural network')),e('p','',opts.connected?l('Cofre verificado · ','Vault verified · ')+opts.notes.length+l(' notas carregadas',' loaded notes'):l('Cofre não verificado','Vault not verified')));
    const graph=e('canvas','neuralGraph');graph.setAttribute('role','img');graph.setAttribute('aria-label',l('Ilustração de cérebro e contagem por categoria','Brain illustration and category counts'));hero.append(title,graph);body.append(hero);neural(graph,groups);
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
    const search=e('input','dashInput');search.type='search';search.placeholder=l('Buscar notas pelo título…','Search note titles…');search.setAttribute('aria-label',search.placeholder);
    const paint=()=>{groupsEl.replaceChildren();Object.entries({All:opts.notes,...groups}).forEach(([name,ns])=>groupsEl.append(button(name+' · '+ns.length,()=>{selected=name;preview.replaceChildren();paint();},'dashButton '+(name===selected?'selected':''))));
      list.replaceChildren();const source=selected==='All'?opts.notes:groups[selected];const q=search.value.toLowerCase();
      for(const n of source.filter(n=>n.path.toLowerCase().includes(q)).slice(0,150)){
        const b=button(textSafe(n.path),()=>{preview.replaceChildren(e('h3','',textSafe(n.path)),e('pre','',textSafe(n.text||'').slice(0,12000)));},'noteRow');list.append(b);}
      if(!list.children.length)list.append(e('p','dashEmpty',l('Nenhuma nota encontrada.','No matching notes.')));
    };search.addEventListener('input',paint);body.append(groupsEl,search,list,preview);paint();
    body.append(e('p','dashMeta',l('O cérebro é uma representação visual das categorias, não um mapa de conexões semânticas.','The brain illustrates note categories, not inferred semantic connections.')));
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
    const intro=heading(l('Radar de notícias','News radar'),opts.updated||l('Atualização indisponível','Update unavailable'));const refresh=button(l('Atualizar','Refresh'),async()=>{refresh.disabled=true;refresh.textContent=l('Atualizando…','Refreshing…');try{await opts.refresh();}finally{refresh.disabled=false;refresh.textContent=l('Atualizar','Refresh');}});intro.append(refresh);body.append(intro,filter,grid);
    const label={All:l('Todas','All'),General:l('Principais','Top stories'),Business:l('Economia','Business'),Technology:l('Tecnologia','Technology'),Brazil:'Brasil'};
    function paint(){filter.replaceChildren();for(const [id,items] of Object.entries({All:opts.items,...groups}))filter.append(button(label[id]+' · '+items.length,()=>{active=id;paint();},'dashButton '+(active===id?'selected':'')));
      grid.replaceChildren();const list=active==='All'?opts.items:groups[active];
      list.forEach((n,i)=>{const card=button('',()=>opts.open(n),'newsTile '+(i===0?'leadStory':''));const meta=e('div','newsMeta');meta.append(e('span','newsSource',n.source),e('span','',opts.age(n.publishedAt)||''));card.append(meta,e('h3','',n.title),e('span','newsRead',l('Ler matéria ↗','Read article ↗')));grid.append(card);});
      if(!list.length)grid.append(e('p','dashEmpty',l('Nenhuma manchete nesta seção por enquanto.','No headlines in this section yet.')));
    }paint();
  }
  global.JarvisDashboardUI={briefing,memory,calendar,news};
})(window);
