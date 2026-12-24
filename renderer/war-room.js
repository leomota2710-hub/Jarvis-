(function(global){
'use strict';
// Visual identities are UI only. Mission, permissions and jobs are owned by Agent Core.
const IDENTITIES={
 chief:{mark:'✦',color:'#e4c185',pt:'Comando',en:'Command'},
 scout:{mark:'⌖',color:'#83bcd0',pt:'Reconhecimento',en:'Reconnaissance'},
 editor:{mark:'◫',color:'#c6a4e8',pt:'Produção',en:'Production'},
 writer:{mark:'✎',color:'#c7c2ef',pt:'Narrativa',en:'Narrative'},
 analyst:{mark:'⌁',color:'#80c9a7',pt:'Análise',en:'Analysis'},
 builder:{mark:'◇',color:'#d2ad83',pt:'Engenharia',en:'Engineering'},
 strategist:{mark:'◎',color:'#e5b97c',pt:'Estratégia',en:'Strategy'},
 reviewer:{mark:'{ }',color:'#57c785',badge:'dev',pt:'Revisão',en:'Review'},
 designer:{mark:'◐',color:'#e0a3b8',pt:'Design',en:'Design'},
 director:{mark:'▷',color:'#d8a878',pt:'Direção',en:'Direction'},
 cinematographer:{mark:'◉',color:'#9fb6d9',pt:'Câmera',en:'Camera'},
 'sound-designer':{mark:'♪',color:'#a8c98b',pt:'Som',en:'Sound'},
 roteirista:{mark:'¶',color:'#b7b0ea',pt:'Roteiro',en:'Script'},
 publisher:{mark:'↗',color:'#7fc4c9',pt:'Publicação',en:'Publishing'},
 inbox:{mark:'✉',color:'#c9b48a',pt:'Mensagens',en:'Messages'},
 training:{mark:'△',color:'#8fcf9f',pt:'Treino',en:'Training'}
};
const COLORS=['#d9b783','#86c1d0','#b9a2dd','#8ec6aa','#c9a391'];
const STATES={running:['#80e3bb','Executando','Running'],review:['#c9b0f2','A revisar','Review'],queued:['#ebc07e','Na fila','Queued'],accepted:['#8bcba9','Aprovado','Accepted'],failed:['#df8b83','Falhou','Failed'],interrupted:['#df8b83','Interrompido','Interrupted'],rejected:['#d99689','Rejeitado','Rejected'],cancelled:['#8e949a','Cancelado','Cancelled'],idle:['#8d969f','Em espera','Standby']};
const key=a=>String(a?.id||'');
function identity(agent){
 const id=key(agent);
 if(agent?.builtin&&Object.hasOwn(IDENTITIES,id))return IDENTITIES[id];
 const hash=[...id].reduce((h,ch)=>(Math.imul(h,31)+ch.codePointAt(0))>>>0,7);
 return {mark:String(agent?.name||'A').trim().split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase().slice(0,3)||'A',color:COLORS[hash%COLORS.length],pt:'Personalizado',en:'Custom'};
}
function model(data){
 // focus: agents of the current mission, so the first page shows them all.
 const focus=new Set(data?.focus||[]),all=Array.isArray(data?.agents)?data.agents:[],agents=[...all.filter(a=>focus.has(a.id)),...all.filter(a=>!focus.has(a.id))],jobs=Array.isArray(data?.jobs)?data.jobs:[],counts={running:0,queued:0,review:0,accepted:0,failed:0,interrupted:0,rejected:0,cancelled:0},jobById=new Map(),byAgent=new Map();
 let cost=0,unknown=0;
 for(const j of jobs){if(!j||!j.id)continue;jobById.set(j.id,j);if(Object.hasOwn(counts,j.status))counts[j.status]++;if(typeof j.cost==='number'&&Number.isFinite(j.cost)&&j.cost>=0)cost+=j.cost;else if(j.started)unknown++;
 const k=key(j.agent);if(!byAgent.has(k))byAgent.set(k,[]);byAgent.get(k).push(j);}
 const priority=['running','review','queued'];
 const roster=agents.map(agent=>{const tasks=(byAgent.get(key(agent))||[]).slice().sort((a,b)=>String(b.created||'').localeCompare(String(a.created||'')));
 const state=priority.find(s=>tasks.some(j=>j.status===s))||tasks[0]?.status||'idle';
 return {agent,identity:identity(agent),state:Object.hasOwn(STATES,state)?state:'idle',tasks,active:tasks.find(j=>j.status===state)||null};});
 const edges=jobs.flatMap(j=>(j?.parentIds||[j?.parentId]).filter(id=>id&&jobById.has(id)).map(id=>{const p=jobById.get(id);return {from:key(p.agent),to:key(j.agent),parent:p,child:j,accepted:p.status==='accepted'};}));
 return {roster,jobs,counts,cost,unknown,edges};
}
function positions(roster,page=0,size=10){
 const ordered=roster.slice().sort((a,b)=>{if(a.agent.id==='chief')return -1;if(b.agent.id==='chief')return 1;return 0;});
 const list=ordered.slice(page*size,(page+1)*size);
 return list.map((a,i)=>{const angle=-Math.PI/2+i*2*Math.PI/Math.max(1,list.length);return {...a,x:50+36*Math.cos(angle),y:50+34*Math.sin(angle)};});
}
const create=(tag,cls,t)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(t!=null)a.textContent=t;return a;};
const btn=(t,fn,cls='dashButton')=>{const b=create('button',cls,t);b.type='button';b.onclick=fn;return b;};
function mount(root,data,opts){
 const m=model(data),pt=opts.lang==='pt',l=(a,b)=>pt?a:b,sName=s=>STATES[s]?.[pt?1:2]||s,sColor=s=>STATES[s]?.[0]||STATES.idle[0];
 const wrap=create('section','warRoom'),heading=create('div','warHead');heading.append(create('div','warHeadTitle',l('Sala de comando','War Room')),create('span','warLocal',l('AGENT CORE · FILA LOCAL','AGENT CORE · LOCAL QUEUE')));wrap.append(heading);root.append(wrap);
 const stats=create('div','warStats');
 for(const [n,title,state,f] of [[m.roster.length,l('Agentes','Agents'),'idle','all'],[m.counts.running,l('Executando','Running'),'running','running'],[m.counts.queued,l('Na fila','Queued'),'queued','queued'],[m.counts.review,l('Revisão','Review'),'review','review'],[m.counts.accepted,l('Aprovadas','Accepted'),'accepted','accepted']]){
 const b=btn('',()=>opts.filter(f),'warMetric');b.style.setProperty('--state',sColor(state));b.append(create('strong','',String(n)),create('small','',title));stats.append(b);}
 wrap.append(stats);
 const desk=create('div','warDesk'),map=create('div','warMap'),canvas=create('canvas','warLines'),nodes=create('div','warNodes'),center=create('div','warCenter'),inspect=create('aside','warInspect'),legend=create('div','warLegend'),nav=create('div','warNav');
 canvas.setAttribute('aria-hidden','true');canvas.width=800;canvas.height=560;
 center.append(create('span','warCenterName','JARVIS'),create('span','warCenterState',m.counts.running?data.focus?.length?l('MISSÃO EM CURSO','MISSION UNDER WAY'):l('1 EXECUÇÃO ATIVA','1 ACTIVE RUN'):l('EM ESPERA','STANDBY')),create('span','warCenterLimit',l('1 tarefa por vez','1 job at a time')));
 map.append(canvas,center,nodes);desk.append(map,inspect);wrap.append(desk,nav,legend);
 legend.append(create('span','',l('Linha dourada: entrega anterior selecionada','Gold line: selected prior deliverable')),create('span','',l('Pulso verde: execução real','Green pulse: actual run')));
 let animation=0,page=0,selected=opts.selected||m.roster.find(a=>a.state==='running')?.agent.id||m.roster.find(a=>a.state==='review')?.agent.id||m.roster[0]?.agent.id||'';
 const selectedIndex=m.roster.findIndex(a=>a.agent.id===selected);if(selectedIndex>=0)page=Math.floor(selectedIndex/10);
 const pageCount=Math.max(1,Math.ceil(m.roster.length/10));
 function paint(){
 const shown=positions(m.roster,page),shownIds=new Set(shown.map(n=>n.agent.id));if(!shownIds.has(selected))selected=shown[0]?.agent.id||'';
 nodes.replaceChildren();let visible=new Map();
 for(const n of shown){
 const b=btn('',()=>{selected=n.agent.id;opts.select?.(selected);paint();},'warNode'+(n.state==='running'?' isRunning':''));
 b.style.left=n.x+'%';b.style.top=n.y+'%';b.style.setProperty('--identity',n.identity.color);b.style.setProperty('--state',sColor(n.state));
 b.setAttribute('aria-pressed',String(selected===n.agent.id));b.setAttribute('aria-label',n.agent.name+' · '+sName(n.state));
 const orb=create('span','warOrb'),mark=create('span','warMark'+(n.identity.badge==='dev'?' warDevBadge':''),n.identity.mark),state=create('span','warStateDot');orb.append(mark,state);
 b.append(orb,create('strong','warNodeName',n.agent.name),create('small','warNodeState',sName(n.state)));nodes.append(b);visible.set(n.agent.id,n);
 }
 clearInterval(animation);animation=0;draw(canvas,visible,m.edges,selected);
 if(m.edges.some(e=>e.child.status==='running'&&visible.has(e.from)&&visible.has(e.to))&&!global.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&document.body?.dataset.performance!=='eco'&&document.body?.dataset.effectivePerformance!=='eco'){
  animation=setInterval(()=>{if(!canvas.isConnected||canvas.closest('#panelView')?.hidden){clearInterval(animation);return;}if(document.hidden)return;if(document.body?.dataset.performance==='eco'||document.body?.dataset.effectivePerformance==='eco'||global.matchMedia?.('(prefers-reduced-motion: reduce)').matches){clearInterval(animation);draw(canvas,visible,m.edges,selected);return;}draw(canvas,visible,m.edges,selected,(Date.now()%1600)/1600);},125);
 }
 nav.replaceChildren(btn('‹',()=>{page=Math.max(0,page-1);paint();}),btn('›',()=>{page=Math.min(pageCount-1,page+1);paint();}));
 // Keep page controls keyboard-friendly even when only one page.
 nav.children[0].disabled=page===0;nav.children[1].disabled=page===pageCount-1;
 nav.insertBefore(create('span','',l('Equipe ','Team ')+(page+1)+' / '+pageCount),nav.children[1]);
 const n=m.roster.find(a=>a.agent.id===selected);inspect.replaceChildren();
 if(!n){inspect.append(create('p','',l('Nenhum agente disponível.','No agents available.')));return;}
 const top=create('div','warIdentity');top.style.setProperty('--identity',n.identity.color);const icon=create('span','warIdentityIcon'+(n.identity.badge==='dev'?' warDevBadge':''),n.identity.mark),title=create('div');title.append(create('h3','',n.agent.name),create('small','',n.identity[pt?'pt':'en']));top.append(icon,title);inspect.append(top);
 const status=create('div','warStatus',(['accepted','failed','interrupted','rejected','cancelled'].includes(n.state)?l('Última: ','Last: '):'')+sName(n.state));status.style.setProperty('--state',sColor(n.state));inspect.append(status);
 inspect.append(create('p','warMission',n.agent.mission),create('small','warDetailLabel',l('ENTREGA ESPERADA','EXPECTED OUTPUT')),create('p','warOutput',n.agent.output));
 if(n.active){inspect.append(create('small','warDetailLabel',n.state==='running'?l('EM EXECUÇÃO','RUNNING'):l('TAREFA REGISTRADA','RECORDED TASK')),create('p','warTask',n.active.task));if(n.active.provider)inspect.append(create('small','warProvider',n.active.provider+' · '+n.active.model));}
 const links=m.edges.filter(e=>e.from===n.agent.id||e.to===n.agent.id);if(links.length){
 const hand=create('div','warHandoffs');hand.append(create('small','warDetailLabel',l('CONEXÕES DE TRABALHO','WORK HANDOFFS')));
 for(const v of links.slice(0,4)){hand.append(create('p','warHandoff',v.parent.agent.name+' → '+v.child.agent.name+' · '+sName(v.child.status)));}inspect.append(hand);
 }
 const actions=create('div','warInspectActions');actions.append(btn(l('Delegar tarefa','Delegate task'),()=>opts.delegate(n.agent.id),'dashButton selected'),btn(l('Ver tarefas','View jobs'),()=>opts.agentJobs(n.agent.id)));inspect.append(actions);
 }
 paint();
 const foot=create('div','warFoot');foot.append(create('span','',l('Custo registrado (estimado)','Recorded cost (estimate)')),create('strong','','$'+m.cost.toFixed(5)),create('span','',m.unknown?m.unknown+l(' sem custo confirmado',' unconfirmed cost'):l('Sem valores ausentes em execuções registradas','No unconfirmed recorded run costs')));wrap.append(foot);
}
function draw(canvas,visible,edges,selected,phase=null){
 const c=canvas.getContext('2d');if(!c)return;const w=canvas.width,h=canvas.height,x0=w/2,y0=h/2;c.clearRect(0,0,w,h);
 // Thin radar geometry; decorative, no inferred workflow links.
 c.strokeStyle='#b9aa8030';c.lineWidth=1;for(const r of [78,124,170,213]){c.beginPath();c.ellipse(x0,y0,r,r*.79,0,0,Math.PI*2);c.stroke();}
 for(let i=0;i<24;i++){let a=i*Math.PI/12;const r=213;c.beginPath();c.moveTo(x0+Math.cos(a)*r,y0+Math.sin(a)*r*.79);c.lineTo(x0+Math.cos(a)*(r+7),y0+Math.sin(a)*(r+7)*.79);c.stroke();}
 const pt=n=>({x:n.x*w/100,y:n.y*h/100});
 for(const n of visible.values()){const q=pt(n);c.strokeStyle=n.agent.id===selected?'#b8a78377':'#a0a9b327';c.setLineDash([3,5]);c.beginPath();c.moveTo(x0,y0);c.lineTo(q.x,q.y);c.stroke();}c.setLineDash([]);
 const pairs=new Map();for(const e of edges){const k=e.from+'→'+e.to;if(!pairs.has(k)||e.child.status==='running')pairs.set(k,e);}
 for(const e of pairs.values()){const a=visible.get(e.from),b=visible.get(e.to);if(!a||!b||e.from===e.to)continue;const p=pt(a),q=pt(b),active=e.from===selected||e.to===selected;c.strokeStyle=active?'#e4bc75':'#ba935c75';c.lineWidth=active?2:1;c.beginPath();c.moveTo(p.x,p.y);c.quadraticCurveTo(x0,y0,q.x,q.y);c.stroke();
 // A direction marker, near recipient, proves which way the stored handoff runs.
 const t=.78,px=(1-t)*(1-t)*p.x+2*t*(1-t)*x0+t*t*q.x,py=(1-t)*(1-t)*p.y+2*t*(1-t)*y0+t*t*q.y,ang=Math.atan2(q.y-py,q.x-px);c.fillStyle=c.strokeStyle;c.beginPath();c.moveTo(px+Math.cos(ang)*5,py+Math.sin(ang)*5);c.lineTo(px+Math.cos(ang+2.5)*5,py+Math.sin(ang+2.5)*5);c.lineTo(px+Math.cos(ang-2.5)*5,py+Math.sin(ang-2.5)*5);c.fill();
 if(e.child.status==='running'&&phase!==null){const t=phase,x=(1-t)*(1-t)*p.x+2*t*(1-t)*x0+t*t*q.x,y=(1-t)*(1-t)*p.y+2*t*(1-t)*y0+t*t*q.y;c.fillStyle='#ffe0a2';c.beginPath();c.arc(x,y,3,0,Math.PI*2);c.fill();}
 }
}
const api={identity,model,positions,mount,STATES};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisWarRoom=api;
})(typeof window!=='undefined'?window:globalThis);
