'use strict';
// What deserves his attention now, by fixed rules: no AI, no network, no invention.
// A source is {state:'ok'|'stale'|'off'|'unavailable'|'unknown', at, ...}. Only 'ok'
// and 'stale' carry rows; the other states are shown as they are, never as zero.
const crypto=require('node:crypto');
const D=require('../renderer/dashboard'),S=require('../renderer/strategy'),I=require('../renderer/intelligence');
const MIN=60000,HOUR=3600000,DAY=86400000;
const SOON=2*HOUR,NOTICE=15*MIN,AHEAD=2*DAY,SHORT_NIGHT=6*3600;
const MAX_CONFLICTS=100,MAX_SIGNALS=300;
const KINDS=['event','conflict','reminder','goal','delivery','mail','health','news'];
const key=(...parts)=>crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,24);
const has=s=>!!s&&(s.state==='ok'||s.state==='stale');
const cut=(s,n)=>{s=String(s||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1).trimEnd()+'…':s;};
// The same appointment can be in Google and on this Mac: one is kept.
function mergeEvents(...lists){
 const rows=[],seen=new Set();
 for(const e of lists.flat()){
  const identity=JSON.stringify([e.start,!!e.allDay,I.fold(e.title)]);
  if(seen.has(identity))continue;
  seen.add(identity);
  rows.push(e);
 }
 return rows.sort((a,b)=>a.start-b.start);
}
// Only where both hold a time, and the end is known for at least the one under way.
function conflicts(rows,now){
 const timed=rows.filter(e=>!e.allDay&&e.busy!==false&&e.start>now&&e.start<now+AHEAD).sort((a,b)=>a.start-b.start),out=[];
 for(let i=0;i<timed.length;i++)for(let j=i+1;j<timed.length;j++){
  const a=timed[i],b=timed[j];
  // Later events begin no earlier than b. No need to scan disjoint pairs.
  if(b.start!==a.start&&!(a.end>b.start))break;
  if(out.length>=MAX_CONFLICTS){out.truncated=true;return out;}
  out.push([a,b]);
 }
 return out;
}
function evaluate(input){
 const {now,lang='en',topics=[]}=input,pt=lang==='pt',t=(a,b)=>pt?a:b,locale=pt?'pt-BR':'en-GB',out=[];
 const today=D.dateKey(new Date(now));
 const clock=at=>new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit'}).format(at);
 const day=at=>D.dateKey(new Date(at))===today?t('hoje','today'):new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long'}).format(at);
 const date=k=>new Intl.DateTimeFormat(locale,{day:'numeric',month:'long'}).format(D.parseKey(k));
 const put=(kind,source,parts,s)=>out.push({id:key(kind,...parts),kind,source,freshness:{state:input[source].state,at:input[source].at||null},notify:false,due:null,destination:null,...s});

 const local=has(input.calendar)?input.calendar.rows:[],google=has(input.google)?input.google.rows:[];
 const events=mergeEvents(google.map(e=>({...e,source:'google'})),local.map(e=>({...e,source:'calendar'})));
 const reminders=has(input.reminders)?input.reminders:{ringing:[],upcoming:[]};
 for(const e of events.filter(e=>!e.allDay&&e.start>now-5*MIN&&e.start<=now+SOON)){
  const minutes=Math.round((e.start-now)/MIN);
  // His own reminder for the same thing already rings.
  const covered=reminders.upcoming.some(r=>Math.abs(r.due-e.start)<=NOTICE&&I.fold(r.text)===I.fold(e.title));
  put('event',e.source,[e.start,I.fold(e.title)],{priority:e.start-now<=30*MIN?1:2,due:e.start,destination:'calendar',title:cut(e.title,120),
   why:t('Começa às ','Starts at ')+clock(e.start)+(minutes>1?t(', em '+minutes+' min',', in '+minutes+' min'):t(', agora',', now')),
   notify:input[e.source].state==='ok'&&!covered&&e.start-now<=NOTICE&&e.start>now-MIN});
 }
 const overlaps=conflicts(events,now);
 for(const [a,b] of overlaps){
  // If either side is stale, show it as that source's stale result, not a current conflict.
  const source=input[b.source].state==='stale'?b.source:a.source;
  put('conflict',source,[a.start,I.fold(a.title),b.start,I.fold(b.title)],{priority:2,due:b.start,destination:'calendar',
  title:t('Dois compromissos no mesmo horário','Two events at the same time'),
  why:cut(a.title,60)+' ('+clock(a.start)+') '+t('e','and')+' '+cut(b.title,60)+' ('+clock(b.start)+'), '+day(b.start),notify:input[a.source].state==='ok'&&input[b.source].state==='ok'&&b.start-now<=DAY});
 }

 for(const r of reminders.ringing)put('reminder','reminders',[r.id,r.due],{priority:1,due:r.due,destination:'reminders',title:cut(r.text,120),why:t('Lembrete esperando a sua resposta','Reminder waiting for your answer')});
 for(const r of reminders.upcoming.filter(r=>r.due>now&&r.due<=now+SOON))put('reminder','reminders',[r.id,r.due],{priority:2,due:r.due,destination:'reminders',title:cut(r.text,120),why:t('Lembrete às ','Reminder at ')+clock(r.due)});

 if(has(input.goals)){
  const near=D.dateKey(new Date(now+3*DAY));
  for(const r of S.summarize(input.goals.rows,new Date(now)).rows){
   const g=r.g,goal=(what,s)=>put('goal','goals',[what,g.id,g.due,...(s.parts||[])],{destination:'goals',title:cut(g.title,120),...s,parts:undefined});
   const late=r.overdue.slice().sort((a,b)=>a.due.localeCompare(b.due))[0],next=r.next&&r.next.due>=today&&r.next.due<=near?r.next:null;
   const at=k=>D.parseKey(k).getTime();
   if(r.late)goal('late',{priority:1,due:at(g.due),why:t('O prazo da meta era ','The goal was due ')+date(g.due),notify:true});
   else if(late)goal('step-late',{parts:[late.id,late.due],priority:2,due:at(late.due),why:t('Etapa atrasada desde ','Step overdue since ')+date(late.due)+': '+cut(late.text,90),notify:true});
   else if(g.due&&g.due<=near)goal('near',{priority:g.due===today?1:2,due:at(g.due),why:t('O prazo da meta é ','The goal is due ')+(g.due===today?t('hoje','today'):date(g.due)),notify:g.due===today});
   else if(next)goal('step-near',{parts:[next.id,next.due],priority:next.due===today?1:2,due:at(next.due),why:t('Próxima etapa para ','Next step due ')+(next.due===today?t('hoje','today'):date(next.due))+': '+cut(next.text,90),notify:next.due===today});
   else if(g.blocker)goal('blocked',{parts:[g.blocker],priority:3,why:t('Impedimento registrado: ','Recorded blocker: ')+cut(g.blocker,110)});
   else if(r.stale)goal('stale',{parts:[g.lastProgress],priority:3,why:t('Sem progresso registrado desde ','No recorded progress since ')+date(g.lastProgress)});
  }
 }
 if(has(input.deliveries)&&input.deliveries.rows.length){
  const rows=input.deliveries.rows,n=rows.length;
  put('delivery','deliveries',rows.map(r=>r.id).sort(),{priority:2,destination:'deliveries',title:n===1?t('Uma entrega espera a sua revisão','One delivery is waiting for your review'):n+t(' entregas esperam a sua revisão',' deliveries are waiting for your review'),why:t('Dos agentes: ','From the agents: ')+cut([...new Set(rows.map(r=>r.agent))].join(', '),90)});
 }
 if(has(input.mail)&&input.mail.rows.length){
  const rows=input.mail.rows,n=Math.max(rows.length,input.mail.count||0);
  put('mail','mail',rows.map(r=>[r.from,r.subject,r.date]),{priority:2,title:n===1?t('Um e-mail importante não lido','One important unread email'):n+t(' e-mails importantes não lidos',' important unread emails'),
   why:t('Marcado pelo Gmail. De: ','Marked by Gmail. From: ')+cut([...new Set(rows.map(r=>r.from))].slice(0,3).join(', '),110)});
 }
 if(has(input.health)&&input.health.date===today&&input.health.seconds>0&&input.health.seconds<SHORT_NIGHT){
  const m=Math.round(input.health.seconds/60);
  put('health','health',[today],{priority:3,destination:'health',title:t('Noite curta registrada','Short night recorded'),why:t('O Garmin registrou ','Garmin recorded ')+Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+t(' de sono hoje',' of sleep today')});
 }
 if(has(input.news)){
  const words=topics.map(w=>({w,re:RegExp('(^|[^a-z0-9])'+I.fold(w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'($|[^a-z0-9])')}));
  let n=0;
  for(const item of input.news.rows){
   const hit=words.find(x=>x.re.test(I.fold(item.title)));if(!hit)continue;
   put('news','news',[item.link||item.title],{priority:3,destination:'news',title:cut(item.title,140),why:t('Assunto que você acompanha: ','A topic you follow: ')+hit.w+' · '+cut(item.source,40)});
   if(++n===2)break;
  }
 }
 const seen=new Set();
 const ordered=out.filter(s=>!seen.has(s.id)&&seen.add(s.id)).sort((a,b)=>a.priority-b.priority||(a.due??Infinity)-(b.due??Infinity)||KINDS.indexOf(a.kind)-KINDS.indexOf(b.kind));
 const signals=ordered.slice(0,MAX_SIGNALS);
 if(overlaps.truncated||ordered.length>MAX_SIGNALS)signals.truncated=true;
 return signals;
}
module.exports={evaluate,mergeEvents,conflicts,KINDS,NOTICE};
