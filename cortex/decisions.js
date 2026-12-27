'use strict';
// What he decided, one record per decision, in the two vaults: technical ones in
// jarvis-cortex/decisions, personal ones in jarvis-memory/Memory/decisions. No AI
// writes here and nothing is edited or erased. The contract is in DECISIONS.md.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const Records=require('./records'),Words=require('../renderer/decision-words'),I=require('../renderer/intelligence');
const {readVault}=require('../vault-read');
const {fold,flat}=Words;
// The order is the order of the check: what is most private wins a doubt.
const AREAS={
 health:/\b(saude|health|sono|dormir|sleep|dieta|diet|remedi\w*|medic[oa]s?|doctor|lesao|lesoes|injury|dor(?:es)?|nicotina|nicotine|cigarr\w*|fumar|smok\w*|snus|alcool|alcohol|terapia|therapy)\b/,
 money:/\b(dinheiro|money|financ\w*|poupanca|poupar|savings?|salari\w*|contracheque\w*|pagamentos?|payments?|divida\w*|debts?|investi\w*|orcamento|budget|gast(?:o|os|ar)|renda|income|euros?|dolares|dollars|reais)\b|[€$£]\s?\d|\d\s?[€$£]/,
 training:/\b(treino\w*|training|workout\w*|corrida\w*|correr|corro|run|running|maratona|marathon|musculacao|academia|gym|garmin|montanh\w*|mountain\w*|mont|monte|trilhas?|summit|escalada|climb\w*|esport\w*|fisico)\b/,
 content:/\b(conteudo\w*|content|videos?|canal|channel|instagram|tiktok|youtube|roteiro\w*|scripts?|post(?:ar|s|agem|agens)?|seguidores|followers)\b/,
 business:/\b(empresa\w*|business|company|clientes?|clients?|customers?|produtos?|products?|vendas?|vender|sales|cursos?|courses?|precos?|prices?|curriculo|resume)\b/,
 projects:/\b(jarvis|projetos?|projects?|app|aplicativo|agentes?|agents?|codigo|code|repositorio|repository)\b/,
 routine:/\b(rotina|routine|acord\w*|wake|horarios?|schedule|agenda|calendar\w*|semana(?:l|is)?|weekly|manhas?|mornings?)\b/
};
const areaOf=(...texts)=>{for(const t of texts){const f=fold(t);for(const [area,re] of Object.entries(AREAS))if(re.test(f))return area;}return 'general';};
const AREA_WORDS={saude:'health',dinheiro:'money',financas:'money',treino:'training',esporte:'training',conteudo:'content',canal:'content',negocio:'business',negocios:'business',empresa:'business',projeto:'projects',projetos:'projects',rotina:'routine',geral:'general'};
const areaNamed=s=>{const f=fold(s).replace(/[.!]$/,'');return AREA_WORDS[f]||(f in AREAS||f==='general'?f:null);};
// Private is decided by every word of the record and never by its label: wider than the
// areas above on purpose, because a false alarm only costs one more question.
const PRIVATE={
 health:new RegExp(AREAS.health.source+'|'+/\b(doen\w*|disease|illness|sick\w*|ansiedade|anxiety|depress\w*|cirurgi\w*|surgery|exames?|hospital|clinica|consulta|psicolog\w*|psychiatr\w*|psiquiatr\w*|diagnos\w*|sintoma\w*|symptom\w*|medicament\w*|medication|vacina\w*|vaccine|alergi\w*|allerg\w*|pressao arterial|glicose|diabet\w*|febre|fever|insonia|insomnia|peso|weight|calorias|calories|beber|drinking|cerveja|vicio|addict\w*|pain|hurt|frequencia cardiaca|heart rate)\b/.source),
 money:new RegExp(AREAS.money.source+'|'+/\b(banco|bank|cartao|credit card|emprestimo\w*|loan|aluguel|rent|impostos?|tax(?:es)?|patrimonio|net worth|custos?|cost(?:s|ing)?|gastei|gastamos|spen[dt]\w*|pagar|pago|pay(?:ing)?|paid|comprar|compra|buy(?:ing)?|purchase|acoes da bolsa|stocks?|crypto\w*|cripto\w*|bitcoin|usd|eur|brl|chf|gbp|libras|pounds|francos|francs|wage|remunera\w*|heranca|inheritance|pensao|pension|mesada|faturamento|revenue|lucro|profit)\b/.source)
};
const privacyOf=d=>{const all=fold([d.title,d.decision,d.reason,d.refused,d.note].filter(Boolean).join('\n'));return SENSITIVE.filter(a=>d.area===a||PRIVATE[a].test(all));};
const SENSITIVE=['health','money'],PRINT=s=>crypto.createHash('sha256').update(fold(s).replace(/[^a-z0-9]+/g,' ').trim()).digest('hex');

// ---- One record's body. ChatGPT's first records use the same lines. ----
const FIELD=/^(Decis[aã]o|Decision|Recusado|Refused|Motivo|Why|Reason|Data da decis[aã]o original|Decided|Observa[cç][aã]o|Note|Origem|Este registro)\b\s*(?:\([^)\n]{1,40}\))?\s*:?\s*(.*)$/i;
const NAMES={decisao:'decision',decision:'decision',recusado:'refused',refused:'refused',motivo:'reason',why:'reason',reason:'reason','data da decisao original':'decided',decided:'decided',observacao:'note',note:'note'};
const missing=s=>!s||/^(nao informad[oa]|not given)\b/.test(fold(s));
function read(body){
 const out={decision:'',refused:'',reason:'',decided:'',note:''},free=[];let on='';
 for(const line of String(body||'').split(/\r?\n/)){
  if(/^#\s/.test(line))continue;
  const m=FIELD.exec(line);
  if(m&&line.includes(':')){on=NAMES[fold(m[1])]||'skip';if(on!=='skip'&&!out[on])out[on]=m[2].trim();else if(on!=='skip')on='skip';}
  else if(/^Este registro /i.test(line))on='skip';
  else if(!line.trim())on='';
  else if(on&&on!=='skip')out[on]+=' '+line.trim();
  else if(!on)free.push(line.trim());
 }
 if(!out.decision)out.decision=flat(free.join(' '));
 const d=/(\d{4}-\d{2}-\d{2})(?:\s*\/\s*(\d{4}-\d{2}-\d{2}))?/.exec(out.decided);
 return {decision:out.decision,refused:missing(out.refused)?null:out.refused,reason:missing(out.reason)?null:out.reason.replace(/\.\.$/,'.'),note:out.note||null,decided:d?d[1]:null,decidedTo:d&&d[2]||null};
}
function body(d){
 return ['Decisão: '+flat(d.decision),...(d.refused?['Recusado: '+flat(d.refused)]:[]),'Motivo: '+(flat(d.reason)||'não informado'),
  'Data da decisão original: '+(d.decided?d.decided+(d.decidedTo?'/'+d.decidedTo:''):'não informada'),...(d.note?['Observação: '+flat(d.note)]:[])].join('\n');
}
function titleOf(s){const one=flat(s).split(/(?<=[.!?;])\s/)[0].replace(/[.;]$/,'');return one.length<=90?one:one.slice(0,90).replace(/\s+\S*$/,'')+'…';}

// ---- May two decisions contradict each other? Fixed rules, so they can miss one. ----
const SMALL=new Set('para pelo pela pelos pelas como mais menos muito quando onde sobre entre depois antes ainda apenas somente todo toda todos todas cada esse essa este esta isso aquilo dele dela meu minha meus minhas seu sua nosso nossa vou vamos quero usar fazer ter ser estar deve devem deixar from with this that will have only every about into than then them they your the and for not nao sem nunca nem never without don dont stop parar'.split(' '));
const NOT=/\b(nao|nunca|sem|nem|jamais|parar|evitar|deixar de|not|never|without|stop|avoid|no longer|dont|don't)\b/;
const stem=w=>w.length>5?w.replace(/(?:mente|coes|cao|ando|endo|indo|ar|er|ir|os|as|es|s|o|a|e)$/,''):w;
const bag=s=>[...new Set(fold(s).split(/[^a-z0-9]+/).filter(w=>w.length>1))];
// He asks in either language about something he decided in the other.
const PAIRS='voz voice,cor color colour,painel paineis panel,memoria memory,dinheiro money,gastar gasto spend spending,noticia noticias news,jornal jornais newspaper,pasta folder,agente agents agent,publicar publish post,dispositivo device,treino training workout,corrida run running,escolher choose,semana week weekly,apagar excluir delete,aprovar aprovacao approve approval,juntar integrar integracao merge,custo cost,preco price,tela screen,musica music,foco focus,nota notas note notes,idioma lingua language,ingles english,seguranca security,senha chave key password,teste testar test,irmao brother,montanha mountain,maratona marathon,sono sleep,poupanca savings'.split(',').map(p=>p.split(' '));
const alike=w=>[w,...I.expandTokens([w]).slice(1).map(fold),...PAIRS.filter(p=>p.some(x=>x===w||x.length>4&&w.length>4&&w.startsWith(x.slice(0,5)))).flat()];
const same=(a,b)=>{if(a===b)return true;const n=Math.min(a.length,b.length);return n>=4&&a.replace(/s$/,'')===b.replace(/s$/,'')||n>=6&&a.slice(0,6)===b.slice(0,6)||n===5&&Math.abs(a.length-b.length)<=2&&a.slice(0,5)===b.slice(0,5);};
const subject=s=>new Set(fold(s).split(/[^a-z0-9]+/).filter(w=>(w.length>3||/^\d+$/.test(w))&&!SMALL.has(w)).map(stem));
function clash(a,b){
 const x=subject(a),y=subject(b),same=[...x].filter(w=>y.has(w)&&!/^\d+$/.test(w)).length,least=Math.min(x.size,y.size);
 if(same<2||!least)return false;
 const share=same/least;
 return share>=0.6||share>=0.4&&NOT.test(fold(a))!==NOT.test(fold(b));
}
const looksLike=note=>{const l=Records.label(note?.text);return !!l&&l.space==='personal'&&l.type==='decisions';};

// What each kind of change asks him before it is written. The main process shows it in a
// window of the Mac, with the very text; the answer is good for that change only.
const NEVER=async()=>false;
function createDecisions({technical,redact,terms=()=>[],known=()=>[],sent=async()=>null,now=()=>new Date(),confirm=NEVER,writing=()=>false}){
 const fail=(error,more)=>({ok:false,error,...more});
 // vault: the real path of his personal vault, authorised for this one operation.
 const rootOf=(space,vault)=>space==='personal'?vault||null:technical();
 async function load(space,vault){
  const root=await rootOf(space,vault);if(!root)return null;
  let dir=root;
  if(space==='personal'){
   dir=path.join(root,'Memory','decisions');
   try{for(const d of [path.join(root,'Memory'),dir]){const st=await fs.lstat(d);if(!st.isDirectory()||st.isSymbolicLink())return null;}}
   catch(e){if(e.code!=='ENOENT')return null;try{if(await fs.realpath(root)!==root)return null;}catch{return null;}dir=null;}
  }
  const r=dir?await readVault(dir):{ok:true,notes:[]};if(!r.ok)return null;
  return views(Records.current(r.notes,space),space);
 }
 function views(cur,space){
  const live=new Set(cur.rows.map(r=>r.id)),held=new Set(cur.held),next=new Map(),answers=new Map(),add=(m,k,v)=>m.set(k,[...(m.get(k)||[]),v]);
  for(const r of cur.all)if(r.state!=='proposed'){if(r.replaces)add(next,r.replaces,r.id);for(const s of r.settles)add(answers,s,r.id);}
  const rows=cur.all.filter(r=>r.type==='decisions').map(r=>{
   const f=read(r.text);
   const state=r.state==='proposed'?cur.settled.has(r.id)?'settled':'proposed':r.state==='withdrawn'?'withdrawn':held.has(r.id)?'conflict':live.has(r.id)?'current':'replaced';
   const row={id:r.id,space,area:r.area||(space==='technical'?'projects':areaOf(f.decision,r.title)),title:r.title,...f,recorded:r.date,author:r.author,origin:r.origin,ref:r.ref,state,replaces:r.replaces,replacedBy:next.get(r.id)||[],settles:r.settles,settledBy:answers.get(r.id)||[],against:r.against,confirm:r.confirm};
   row.private=privacyOf(row);row.sensitive=row.private.length>0;return row;
  });
  // An approved edit inherits the sensitivity of the immutable proposal, even when
  // the sensitive words and category no longer appear in the new text.
  const byId=new Map(rows.map(r=>[r.id,r]));
  for(const row of rows){const seen=new Set(),pending=[...row.settles],areas=new Set(row.private);
   while(pending.length){const id=pending.pop();if(seen.has(id))continue;seen.add(id);const p=byId.get(id);if(p){p.private.forEach(a=>areas.add(a));pending.push(...p.settles);}}
   row.private=SENSITIVE.filter(a=>areas.has(a));row.sensitive=row.private.length>0;
  }
  return rows;
 }
 // Every write waits for the one before it, its question included, so two answers never
 // settle one matter and every check below sees what the last one left.
 let line=Promise.resolve();
 const inTurn=fn=>{const p=line.then(fn);line=p.catch(()=>{});return p;};
 async function put(space,vault,d,extra){
  // Asked at the very moment of each write, whatever path led here.
  if(writing()!==true)return fail('off');
  const root=await rootOf(space,vault);if(!root)return fail('missing');
  let at=root;
  if(space==='personal'){
   try{if(await fs.realpath(root)!==root)return fail('vault');}catch{return fail('vault');}
   at=path.join(root,'Memory');
   try{await fs.mkdir(at,{mode:0o700});}catch(e){if(e.code!=='EEXIST')return fail('unavailable');}
   const st=await fs.lstat(at);if(!st.isDirectory()||st.isSymbolicLink())return fail('unavailable');
  }
  return Records.write(at,{type:'decisions',author:'leonardo',state:'approved',title:titleOf(d.title||d.decision),text:body(d),area:d.area||null,...extra},{redact,terms:space==='technical'?terms():[],now:now(),space});
 }
 const today=()=>{const d=now(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
 const finish=async(space,r)=>r.ok&&space==='technical'?{...r,sent:!!(await Promise.resolve(sent()).catch(()=>null))?.ok}:r;
 const one=(rows,id)=>rows?.find(r=>r.id===id);
 // What holds now and may contradict this text. A record he was asked about counts even
 // after a newer one took its place. Records in conflict count too.
 function touching(rows,text,named=[],except=null){
  const ends=new Set(),seen=new Set(),todo=[...named];
  while(todo.length){const r=one(rows,todo.pop());if(!r||seen.has(r.id))continue;seen.add(r.id);if(['current','conflict'].includes(r.state))ends.add(r.id);else todo.push(...r.replacedBy);}
  return rows.filter(r=>['current','conflict'].includes(r.state)&&r.id!==except&&(ends.has(r.id)||clash(text,r.decision)));
 }
 const ask=async plan=>{try{return await confirm(plan)===true;}catch{return false;}};
 // The state of the records a plan rests on. If it moved while he was reading the
 // question (a sync, another file), his answer was about something else.
 const mark=rows=>JSON.stringify((rows||[]).filter(r=>r.state!=='settled').map(r=>[r.id,r.state,r.decision]).sort());
 async function agreed(space,vault,rows,plan){
  if(!plan.items.some(d=>d.private?.length)&&!plan.always)return null;
  const before=mark(rows);if(!await ask(plan))return fail('declined');
  return mark(await load(space,vault))===before?null:fail('changed');
 }

 // "Decisão: ..." in his own words. It holds at once, unless it may contradict one.
 const say=({text,voice=false,vault,lang}={})=>inTurn(async()=>{
  const d=Words.parse(text,{voice});if(!d)return fail('invalid');
  const space=d.technical?'technical':'personal',rows=await load(space,vault);if(!rows)return fail('missing',{space});
  const twin=rows.find(r=>['current','proposed'].includes(r.state)&&PRINT(r.decision)===PRINT(d.decision));
  if(twin)return fail('duplicate',{space,decision:twin});
  if(d.area&&!areaNamed(d.area))return fail('area');
  d.area=areaNamed(d.area)||(space==='technical'?'projects':areaOf(d.decision));d.decided=today();d.private=privacyOf(d);
  const extra={origin:voice?'said to JARVIS by voice':'typed to JARVIS'};let old=null;
  if(d.replaces){old=rows.find(r=>r.state==='current'&&(r.id===d.replaces||r.ref===d.replaces));if(!old)return fail('not-found');}
  // Naming the one it replaces settles that one only, never another it may contradict.
  const against=touching(rows,d.decision,[],old?.id),open=against.length>0;
  // A contradiction changes nothing yet, so the question comes with his answer; but the
  // technical vault is shared, and nothing private enters it without his word.
  if(!open||space==='technical'){const no=await agreed(space,vault,rows,{lang,kind:open?'propose':old?'replace':'record',space,items:[d],replaces:!open&&old?[old]:[],always:!open&&!!old?.sensitive});if(no)return {...no,space};}
  const list=open?[...(old?[old]:[]),...against]:[];
  const done=await put(space,vault,d,{...extra,...(open?{state:'proposed',against:list.slice(0,8).map(r=>r.id),confirm:d.private.length>0}:old?{replaces:old.id}:{})});
  if(!done.ok)return {...done,space};
  return finish(space,{...done,space,area:d.area,reason:d.reason||null,...(open?{question:{id:done.id,space,decision:d.decision,against:list}}:old?{replaced:old}:{})});
 });

 // His answer about a proposal, checked and written inside one turn. new: it holds and
 // replaces what it contradicts. both: all hold. old: it is put away. `against` names the
 // decisions he was shown: if another may be contradicted by now, nothing is written.
 async function answer({id,choice,text,against,vault,lang},bulk){
  if(!['new','both','old'].includes(choice))return fail('invalid');
  for(const space of ['personal','technical']){
   const rows=await load(space,vault),p=one(rows,id);if(!p)continue;
   if(p.state!=='proposed')return fail('settled');
   const extra={origin:p.origin,...(p.ref?{ref:p.ref}:{}),settles:[p.id]};
   if(choice==='old'){
    const no=await agreed(space,vault,rows,{lang,kind:'turn-down',space,items:[p],replaces:[]});if(no)return no;
    return finish(space,{...await put(space,vault,p,{...extra,state:'withdrawn'}),space,choice});
   }
   const d={...p};
   if(typeof text==='string'&&flat(text)!==flat(p.decision)){
    d.decision=flat(text);d.title='';if(d.decision.length<4||d.decision.length>600)return fail('invalid');
    if(rows.some(r=>r.id!==p.id&&['current','proposed'].includes(r.state)&&PRINT(r.decision)===PRINT(d.decision)))return fail('duplicate');
    d.area=SENSITIVE.includes(p.area)?p.area:areaOf(d.decision);
   }
   // Correcting the text never makes a private proposal public.
   d.private=[...new Set([...p.private,...privacyOf(d)])];
   const live=touching(rows,d.decision,p.against),shown=new Set(Array.isArray(against)?against:[]);
   if(live.some(r=>!shown.has(r.id)))return fail('conflict',{question:{id:p.id,space,decision:d.decision,against:live}});
   if(live.some(r=>r.state==='conflict'))return fail('held',{question:{id:p.id,space,decision:d.decision,against:live}});
   if(bulk){if(!plain(p,rows))return fail('alone');}
   else{const no=await agreed(space,vault,rows,{lang,kind:'approve',space,items:[d],replaces:choice==='new'?live:[],keeps:choice==='both'?live:[],always:p.confirm||live.some(r=>r.sensitive)});if(no)return no;}
   const done=await put(space,vault,d,{...extra,against:live.map(r=>r.id).slice(0,8),...(choice==='new'&&live[0]?{replaces:live[0].id}:{})});
   if(!done.ok)return done;
   if(choice==='new')for(const more of live.slice(1)){const r=await put(space,vault,more,{origin:'replaced by '+done.id,state:'withdrawn',replaces:more.id});if(!r.ok)return fail('partial',{id:done.id});}
   return finish(space,{...done,space,choice});
  }
  return fail('not-found');
 }
 const settle=o=>inTurn(()=>answer(o||{},false));
 // Many at once, only the harmless ones: nothing private in any field, nothing marked,
 // nothing that may contradict another.
 const plain=(p,rows)=>p.state==='proposed'&&!p.confirm&&!p.sensitive&&!touching(rows,p.decision,p.against).length;
 const settleAll=({ids,vault,lang}={})=>inTurn(async()=>{
  if(!Array.isArray(ids)||!ids.length||ids.length>200)return fail('invalid');
  const want=[...new Set(ids)],both={};for(const s of ['personal','technical'])both[s]=await load(s,vault);
  const items=want.flatMap(id=>['personal','technical'].flatMap(s=>{const p=one(both[s],id);return p&&plain(p,both[s])?[p]:[];})),marks=mark([...(both.personal||[]),...(both.technical||[])]);
  if(!items.length)return {ok:true,done:0,left:want};
  if(!await ask({lang,kind:'approve-many',items,replaces:[]}))return fail('declined');
  const again=[...(await load('personal',vault)||[]),...(await load('technical',vault)||[])];if(mark(again)!==marks)return fail('changed');
  // Each is checked again after the one before it: two of them may contradict each other.
  let done=0;const left=want.filter(id=>!items.some(p=>p.id===id));
  for(const p of items)if((await answer({id:p.id,choice:'both',against:[],vault},true)).ok)done++;else left.push(p.id);
  return {ok:true,done,left};
 });
 // It stops counting. The record and its history stay. It always asks.
 const withdraw=({id,vault,lang}={})=>inTurn(async()=>{
  for(const space of ['personal','technical']){
   const rows=await load(space,vault),r=one(rows,id);if(!r)continue;
   if(!['current','conflict'].includes(r.state))return fail('state');
   const no=await agreed(space,vault,rows,{lang,kind:'withdraw',space,items:[r],replaces:[],always:true});if(no)return no;
   return finish(space,{...await put(space,vault,r,{origin:'put away by the user',state:'withdrawn',replaces:r.id}),space});
  }
  return fail('not-found');
 });
 const newest=(a,b)=>(b.decided||b.recorded).localeCompare(a.decided||a.recorded)||b.id.localeCompare(a.id);
 async function list({space,area,state,query,vault}={}){
  const both=await Promise.all(['personal','technical'].map(s=>!space||space===s?load(s,vault):[]));
  // A proposal shows what it may contradict now, not only what it did when it came in.
  let rows=both.flatMap(rows=>(rows||[]).map(r=>r.state!=='proposed'?r:{...r,against:touching(rows,r.decision,r.against).map(x=>x.id),together:plain(r,rows)})).filter(r=>r.state!=='settled');
  const count=s=>rows.filter(r=>r.state===s).length;
  const counts={current:count('current'),proposed:count('proposed'),conflict:count('conflict'),replaced:count('replaced'),withdrawn:count('withdrawn')};
  if(area)rows=rows.filter(r=>r.area===area);
  if(state)rows=rows.filter(r=>r.state===state);
  if(query)rows=rank(rows,query,false).slice(0,40);else rows.sort(newest);
  return {ok:true,rows,counts,connected:{personal:!!both[0],technical:!!both[1]}};
 }
 // Everything that led to a decision and came from it, the first one first: what was
 // replaced, the proposal, the answer to it, and both sides of a conflict.
 async function history({id,vault}={}){
  for(const space of ['personal','technical']){
   const rows=await load(space,vault);if(!one(rows,id))continue;
   const seen=new Set(),todo=[id];
   while(todo.length){const r=one(rows,todo.pop());if(!r||seen.has(r.id))continue;seen.add(r.id);todo.push(...(r.replaces?[r.replaces]:[]),...r.replacedBy,...r.settles,...r.settledBy,...r.against);}
   const chain=rows.filter(r=>seen.has(r.id)),depth=new Map();
   const deep=(r,open=new Set())=>{if(depth.has(r.id))return depth.get(r.id);if(open.has(r.id))return 0;open.add(r.id);const n=Math.max(0,...[r.replaces,...r.settles,...r.against].map(x=>one(chain,x)).filter(Boolean).map(x=>deep(x,open)+1));open.delete(r.id);depth.set(r.id,n);return n;};
   chain.forEach(r=>deep(r));
   return {ok:true,rows:chain.sort((a,b)=>depth.get(a.id)-depth.get(b.id)||a.recorded.localeCompare(b.recorded)||a.id.localeCompare(b.id))};
  }
  return fail('not-found');
 }
 // Each word counts by how rare it is among his decisions. One common word in common
 // is not a match; the title weighs more than the text.
 function rank(rows,query,strict){
  const said=[...new Set(I.tokenize(String(query).slice(0,2000)))].slice(0,24),bags=rows.map(r=>({r,title:bag(r.title),text:bag([r.decision,r.refused,r.reason].filter(Boolean).join(' '))}));
  const words=said.map(w=>[...new Set(alike(w))]),hit=(list,w)=>list.some(x=>w.some(y=>same(x,y))),has=(b,w)=>hit(b.title,w)||hit(b.text,w);
  const seen=words.map(w=>bags.filter(b=>has(b,w)).length),rare=n=>n<=Math.max(2,rows.length*.12);
  return bags.map(b=>{let score=0,hits=0,few=false;words.forEach((w,i)=>{if(!has(b,w))return;hits++;few=few||rare(seen[i]);score+=Math.log(1+rows.length/seen[i])*(hit(b.title,w)?1.6:1);});return {r:b.r,score,ok:hits>0&&(!strict||few||hits>1)};})
   .filter(x=>x.ok).sort((a,b)=>b.score-a.score||newest(a.r,b.r)).map(x=>x.r);
 }
 // What one reader may receive for one question. Only current ones, never all of them.
 // sensitive: only JARVIS itself, answering him. Everybody else gets none that touches
 // health or money, whatever its area and whichever vault it is in.
 const revisionOf=r=>crypto.createHash('sha256').update(JSON.stringify([r.id,r.space,r.title,r.decision,r.reason||'',r.refused||'',r.note||'',r.decided||r.recorded,r.replaces||''])).digest('hex').slice(0,24);
 async function relevant({query='',areas=null,sensitive=false,spaces=['personal','technical'],max=1600,limit=5,vault}){
  const got=await Promise.all(spaces.map(s=>load(s,vault))),rows=got.flatMap(r=>r||[]).filter(r=>r.state==='current'&&(sensitive||!r.sensitive)&&(r.space==='technical'||!areas||areas.includes(r.area)));
  const best=(String(query).trim()?rank(rows,query,true):rows.sort(newest)).slice(0,limit),out=[];let left=max;
  for(const r of best){
   const head='Decided '+(r.decided||r.recorded)+(r.reason?'':' · reason not given')+'\n',more=(r.refused?'\nRefused: '+r.refused:'')+(r.reason?'\nReason: '+r.reason:'')+(r.note?'\nNote: '+r.note:'');
   const text=head+r.decision+more.slice(0,400),name='Decision: '+r.title;
   if(text.length+name.length>left)continue;
   left-=text.length+name.length;
   // id and revision name this exact record, whole, whatever part of it fits in the text. firm: no exception lifts it.
   out.push({path:name,kind:'decision',id:r.id,revision:revisionOf(r),firm:!!Words.firmOf(r.title,r.decision,r.reason||'',r.refused||'',r.note||''),text});
  }
  return out;
 }

 // ---- A file of his, read here and brought in as proposals he reviews ----
 async function bring({text,vault}={}){
  const items=readFile(text,now().getFullYear());if(!items.length)return fail('empty');
  if(items.length>200)return fail('limit');
  if(writing()!==true)return fail('off');
  return inTurn(async()=>{
   const rows=await load('personal',vault);if(!rows)return fail('missing',{space:'personal'});
   // A decision that came in once never comes again, not even one he turned down.
   const seen=new Set([...rows.map(r=>PRINT(r.decision)),...known().map(PRINT)]),out={ok:true,added:0,duplicates:0,refused:[]};
   for(const d of items){
    const print=PRINT(d.decision);if(seen.has(print)){out.duplicates++;continue;}
    const against=touching(rows,d.decision).slice(0,8).map(r=>r.id);
    const r=await put('personal',vault,d,{author:'jarvis',origin:'file imported by the user',state:'proposed',...(d.ref?{ref:d.ref}:{}),against,confirm:d.confirm||privacyOf(d).length>0});
    if(r.ok){seen.add(print);out.added++;}else out.refused.push({ref:d.ref||null,error:r.error});
   }
   return out;
  });
 }
 return {say,settle,settleAll,withdraw,list,history,relevant,bring};
}

// Tables with "| ID | Data | Decisão | Motivo | Observação |", or "Decisão: ..." blocks.
const year=text=>Number(/\b(20\d\d)\b/.exec(text)?.[1])||0;
function when(raw,y){
 const s=flat(raw),iso=/(\d{4}-\d{2}-\d{2})(?:\s*(?:\/|a|to)\s*(\d{4}-\d{2}-\d{2}))?/.exec(s);if(iso)return {decided:iso[1],decidedTo:iso[2]||null};
 const m=/^(\d{1,2})(?:\s*[–—-]\s*(\d{1,2}))?\/(\d{1,2})(?:\/(\d{4}))?$/.exec(s);if(!m)return {decided:null,decidedTo:null};
 const p=n=>String(n).padStart(2,'0'),of=d=>{const v=(m[4]||y)+'-'+p(m[3])+'-'+p(d),t=new Date(v+'T00:00:00Z');return !Number.isNaN(+t)&&t.toISOString().slice(0,10)===v?v:null;};
 return {decided:of(m[1]),decidedTo:m[2]?of(m[2]):null};
}
function readFile(text,thisYear){
 const src=String(text||'').replace(/^\uFEFF/,'').slice(0,400000),y=year(src)||thisYear,items=[],doubt=new Set();
 let heading='',cols=null,careful=false;
 const cell=s=>s.replace(/\\\|/g,'|').replace(/\*\*|`/g,'').trim();
 for(const line of src.split(/\r?\n/)){
  const h=/^#{1,6}\s+(.+)$/.exec(line);
  if(h){heading=h[1];cols=null;careful=/^nao promover|confirm/.test(fold(heading));continue;}
  if(careful)for(const m of line.matchAll(/\b[A-Z]{1,3}\d{1,4}\b/g))doubt.add(m[0]);
  if(!/^\s*\|/.test(line)){cols=null;continue;}
  const cells=line.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(cell);
  if(cells.every(c=>/^:?-+:?$/.test(c)))continue;
  if(!cols){const of=re=>cells.findIndex(c=>re.test(fold(c)));cols={id:of(/^(id|ref)/),date:of(/^(data|date)/),text:of(/^(decis|decision)/),reason:of(/^(motivo|reason|why)/),refused:of(/^(recusad|refused|rejected)/),note:of(/^(observ|note)/)};continue;}
  const at=k=>cols[k]>=0?cells[cols[k]]||'':'',decision=flat(at('text'));
  if(decision.length<4||decision.length>600)continue;
  const ref=/^[A-Za-z]{1,6}-?\d{1,6}$/.test(at('id'))?at('id'):null;
  items.push({ref,decision,...when(at('date'),y),reason:missing(at('reason'))?'':at('reason'),refused:missing(at('refused'))?'':at('refused'),note:at('note').slice(0,600),area:areaOf(decision,heading)});
 }
 if(!items.length)for(const block of src.split(/\n(?=#{1,6}\s)|\n---+\n/)){
  if(!/^Decis[aã]o\b[^\n:]{0,40}:/im.test(block))continue;
  const d=read(block);if(d.decision.length<4||d.decision.length>600)continue;
  items.push({ref:null,...d,reason:d.reason||'',refused:d.refused||'',note:d.note||'',area:areaOf(d.decision,/^#+\s+(.+)$/m.exec(block)?.[1]||'')});
 }
 return items.map(i=>({...i,confirm:!!i.ref&&doubt.has(i.ref)||privacyOf(i).length>0}));
}
module.exports={createDecisions,AREAS:[...Object.keys(AREAS),'general'],SENSITIVE,areaOf,privacyOf,clash,read,readFile,looksLike};
