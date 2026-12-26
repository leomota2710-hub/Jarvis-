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

function createDecisions({personal,technical,redact,terms=()=>[],known=()=>[],sent=async()=>null,now=()=>new Date()}){
 const roots={personal,technical},fail=(error,more)=>({ok:false,error,...more});
 async function load(space){
  const root=await roots[space]();if(!root)return null;
  let dir=root;
  if(space==='personal'){
   dir=path.join(root,'Memory','decisions');
   try{for(const d of [path.join(root,'Memory'),dir]){const st=await fs.lstat(d);if(!st.isDirectory()||st.isSymbolicLink())return null;}}
   catch(e){if(e.code!=='ENOENT')return null;dir=null;}
  }
  const r=dir?await readVault(dir):{ok:true,notes:[]};if(!r.ok)return null;
  return views(Records.current(r.notes,space),space);
 }
 function views(cur,space){
  const live=new Set(cur.rows.map(r=>r.id)),held=new Set(cur.held),next=new Map();
  for(const r of cur.all)if(r.replaces&&r.state!=='proposed')next.set(r.replaces,[...(next.get(r.replaces)||[]),r.id]);
  return cur.all.filter(r=>r.type==='decisions').map(r=>{
   const f=read(r.text);
   const state=r.state==='proposed'?cur.settled.has(r.id)?'settled':'proposed':r.state==='withdrawn'?'withdrawn':held.has(r.id)?'conflict':live.has(r.id)?'current':'replaced';
   return {id:r.id,space,area:r.area||(space==='technical'?'projects':areaOf(f.decision,r.title)),title:r.title,...f,decided:f.decided||null,recorded:r.date,author:r.author,origin:r.origin,ref:r.ref,state,replaces:r.replaces,replacedBy:next.get(r.id)||[],settles:r.settles,against:r.against,confirm:r.confirm};
  });
 }
 // Every write waits for the one before it, so two answers never settle one question.
 let line=Promise.resolve();
 const inTurn=fn=>{const p=line.then(fn);line=p.catch(()=>{});return p;};
 async function put(space,d,extra){
  const root=await roots[space]();if(!root)return fail('missing');
  let at=root;
  if(space==='personal'){
   at=path.join(root,'Memory');
   try{await fs.mkdir(at,{mode:0o700});}catch(e){if(e.code!=='EEXIST')return fail('unavailable');}
   const st=await fs.lstat(at);if(!st.isDirectory()||st.isSymbolicLink())return fail('unavailable');
  }
  return Records.write(at,{type:'decisions',author:'leonardo',state:'approved',title:titleOf(d.title||d.decision),text:body(d),area:d.area||null,...extra},{redact,terms:space==='technical'?terms():[],now:now(),space});
 }
 const today=()=>{const d=now(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
 const finish=async(space,r)=>r.ok&&space==='technical'?{...r,sent:!!(await Promise.resolve(sent()).catch(()=>null))?.ok}:r;
 const one=(rows,id)=>rows?.find(r=>r.id===id);

 // "Decisão: ..." in his own words. It holds at once, unless it may contradict one.
 const say=(text,{voice=false}={})=>inTurn(async()=>{
  const d=Words.parse(text,{voice});if(!d)return fail('invalid');
  const space=d.technical?'technical':'personal',rows=await load(space);if(!rows)return fail('missing',{space});
  const twin=rows.find(r=>['current','proposed'].includes(r.state)&&PRINT(r.decision)===PRINT(d.decision));
  if(twin)return fail('duplicate',{space,decision:twin});
  if(d.area&&!areaNamed(d.area))return fail('area');
  d.area=areaNamed(d.area)||(space==='technical'?'projects':areaOf(d.decision));d.decided=today();
  const extra={origin:voice?'said to JARVIS by voice':'typed to JARVIS'};
  if(d.replaces){
   const old=rows.find(r=>r.state==='current'&&(r.id===d.replaces||r.ref===d.replaces));if(!old)return fail('not-found');
   return finish(space,{...await put(space,d,{...extra,replaces:old.id}),space,area:d.area,reason:d.reason||null,replaced:old});
  }
  const against=rows.filter(r=>r.state==='current'&&clash(d.decision,r.decision)).slice(0,3);
  const done=await put(space,d,{...extra,...(against.length?{state:'proposed',against:against.map(r=>r.id)}:{})});
  if(!done.ok)return {...done,space};
  return finish(space,against.length?{...done,space,area:d.area,question:{id:done.id,space,decision:d.decision,against}}:{...done,space,area:d.area,reason:d.reason||null});
 });

 // His answer about a proposal. new: it holds and replaces what it contradicts. both:
 // the two hold. old: it is put away. Whatever is put away stays in the history.
 const settle=({id,choice,text}={})=>inTurn(async()=>{
  if(!['new','both','old'].includes(choice))return fail('invalid');
  for(const space of ['personal','technical']){
   const rows=await load(space),p=one(rows,id);if(!p)continue;
   if(p.state!=='proposed')return fail('settled');
   const extra={origin:p.origin,...(p.ref?{ref:p.ref}:{}),settles:[p.id]};
   if(choice==='old')return finish(space,{...await put(space,p,{...extra,state:'withdrawn'}),space,choice});
   const d={...p};
   if(typeof text==='string'&&flat(text)!==flat(p.decision)){d.decision=flat(text);d.title='';if(d.decision.length<4||d.decision.length>600)return fail('invalid');d.area=SENSITIVE.includes(p.area)?p.area:areaOf(d.decision);}
   // What it contradicts now, and not only when it was proposed.
   const live=rows.filter(r=>r.state==='current'),old=live.filter(r=>p.against.includes(r.id));
   const fresh=live.filter(r=>!old.includes(r)&&clash(d.decision,r.decision));
   if(fresh.length&&choice==='new'&&!p.against.length)return fail('conflict',{question:{id:p.id,space,decision:d.decision,against:fresh.slice(0,3)},rewrite:true});
   const done=await put(space,d,{...extra,...(choice==='new'&&old[0]?{replaces:old[0].id}:{})});
   if(!done.ok)return done;
   if(choice==='new')for(const more of old.slice(1)){const r=await put(space,more,{origin:'replaced by '+done.id,state:'withdrawn',replaces:more.id});if(!r.ok)return r;}
   return finish(space,{...done,space,choice});
  }
  return fail('not-found');
 });
 // Many at once, only the harmless ones: no health, no money, nothing marked, no clash.
 const plain=(p,live)=>p.state==='proposed'&&!p.confirm&&!p.against.length&&!SENSITIVE.includes(p.area)&&!live.some(r=>clash(p.decision,r.decision));
 async function settleAll(ids){
  if(!Array.isArray(ids)||!ids.length||ids.length>200)return fail('invalid');
  let done=0;const left=[];
  for(const id of [...new Set(ids)]){
   let ok=false;
   for(const space of ['personal','technical']){const rows=await load(space),p=one(rows,id);if(!p)continue;if(plain(p,rows.filter(r=>r.state==='current')))ok=(await settle({id,choice:'both'})).ok;}
   if(ok)done++;else left.push(id);
  }
  return {ok:true,done,left};
 }
 // It stops counting. The record and its history stay.
 const withdraw=id=>inTurn(async()=>{
  for(const space of ['personal','technical']){
   const r=one(await load(space),id);if(!r)continue;
   if(!['current','conflict'].includes(r.state))return fail('state');
   return finish(space,{...await put(space,r,{origin:'put away by the user',state:'withdrawn',replaces:r.id}),space});
  }
  return fail('not-found');
 });
 async function list({space,area,state,query}={}){
  const both=await Promise.all(['personal','technical'].map(s=>!space||space===s?load(s):[]));
  let rows=both.flatMap(r=>r||[]).filter(r=>r.state!=='settled');
  const count=s=>rows.filter(r=>r.state===s).length;
  const counts={current:count('current'),proposed:count('proposed'),conflict:count('conflict'),replaced:count('replaced'),withdrawn:count('withdrawn')};
  const live=rows.filter(r=>r.state==='current');
  rows=rows.map(r=>r.state==='proposed'?{...r,sensitive:SENSITIVE.includes(r.area),together:plain(r,live.filter(x=>x.space===r.space))}:r);
  if(area)rows=rows.filter(r=>r.area===area);
  if(state)rows=rows.filter(r=>r.state===state);
  if(query)rows=rank(rows,query,false).slice(0,40);else rows.sort(newest);
  return {ok:true,rows,counts,connected:{personal:!!both[0],technical:!!both[1]}};
 }
 const newest=(a,b)=>(b.decided||b.recorded).localeCompare(a.decided||a.recorded)||b.id.localeCompare(a.id);
 // The first record of the chain first. Both sides of a conflict are in it.
 async function history(id){
  for(const space of ['personal','technical']){
   const rows=await load(space);if(!one(rows,id))continue;
   const seen=new Set(),todo=[id];
   while(todo.length){const r=one(rows,todo.pop());if(!r||seen.has(r.id))continue;seen.add(r.id);if(r.replaces)todo.push(r.replaces);todo.push(...r.replacedBy);}
   const chain=rows.filter(r=>seen.has(r.id)),depth=r=>{let n=0;for(let x=r;x?.replaces&&n<200;n++)x=one(chain,x.replaces);return n;};
   return {ok:true,rows:chain.sort((a,b)=>depth(a)-depth(b)||a.recorded.localeCompare(b.recorded))};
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
 async function relevant({query='',areas=null,spaces=['personal','technical'],max=1600,limit=5}){
  const got=await Promise.all(spaces.map(load)),rows=got.flatMap(r=>r||[]).filter(r=>r.state==='current'&&(r.space==='technical'||!areas||areas.includes(r.area)));
  const best=(String(query).trim()?rank(rows,query,true):rows.sort(newest)).slice(0,limit),out=[];let left=max;
  for(const r of best){
   const head='Decided '+(r.decided||r.recorded)+(r.reason?'':' · reason not given')+'\n',more=(r.refused?'\nRefused: '+r.refused:'')+(r.reason?'\nReason: '+r.reason:'')+(r.note?'\nNote: '+r.note:'');
   const text=head+r.decision+more.slice(0,400),name='Decision: '+r.title;
   if(text.length+name.length>left)continue;
   left-=text.length+name.length;out.push({path:name,kind:'decision',id:r.id,text});
  }
  return out;
 }

 // ---- A file of his, read here and brought in as proposals he reviews ----
 async function bring(text){
  const items=readFile(text,now().getFullYear());if(!items.length)return fail('empty');
  if(items.length>200)return fail('limit');
  return inTurn(async()=>{
   const rows=await load('personal');if(!rows)return fail('missing',{space:'personal'});
   // A decision that came in once never comes again, not even one he turned down.
   const seen=new Set([...rows.map(r=>PRINT(r.decision)),...known().map(PRINT)]),live=rows.filter(r=>r.state==='current'),out={ok:true,added:0,duplicates:0,refused:[]};
   for(const d of items){
    const mark=PRINT(d.decision);if(seen.has(mark)){out.duplicates++;continue;}
    const against=live.filter(r=>clash(d.decision,r.decision)).slice(0,3).map(r=>r.id);
    const r=await put('personal',d,{author:'jarvis',origin:'file imported by the user',state:'proposed',...(d.ref?{ref:d.ref}:{}),against,confirm:d.confirm});
    if(r.ok){seen.add(mark);out.added++;}else out.refused.push({ref:d.ref||null,error:r.error});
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
 return items.map(i=>({...i,confirm:!!i.ref&&doubt.has(i.ref)||SENSITIVE.includes(i.area)}));
}
module.exports={createDecisions,AREAS:[...Object.keys(AREAS),'general'],SENSITIVE,areaOf,clash,read,readFile,looksLike};
