(function(global){
'use strict';
const D=typeof module!=='undefined'&&module.exports?require('./dashboard'):global.JarvisDashboard;
const I=typeof module!=='undefined'&&module.exports?require('./intelligence'):global.JarvisIntelligence;
function summarize(goals,now=new Date()){
 const today=D.dateKey(now),end=new Date(now),start=new Date(now);end.setDate(end.getDate()+6);start.setDate(start.getDate()-6);
 const weekEnd=D.dateKey(end),weekStart=D.dateKey(start);
 const active=goals.filter(g=>g.status==='active');
 const rows=active.map(g=>{
   const open=g.milestones.filter(m=>!m.done),completed=g.milestones.length-open.length;
   const overdue=open.filter(m=>m.due&&m.due<today);
   const upcoming=open.filter(m=>m.due&&m.due>=today&&m.due<=weekEnd);
   const late=!!g.due&&g.due<today;
   const age=Math.round((D.parseKey(today)-D.parseKey(g.lastProgress))/86400000);
   const next=open.slice().sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'))[0]||null;
   return {g,completed,total:g.milestones.length,overdue,upcoming,late,stale:age>=7,next};
 }).sort((a,b)=>Number(b.late||b.overdue.length>0)-Number(a.late||a.overdue.length>0)||Number(!!b.g.blocker)-Number(!!a.g.blocker)||b.g.priority-a.g.priority||(a.next?.due||a.g.due||'9999').localeCompare(b.next?.due||b.g.due||'9999'));
 const pick=rows.find(r=>!r.g.blocker&&r.next)||null;
 return {today,weekEnd,rows,pick,active:active.length,overdue:rows.filter(r=>r.late||r.overdue.length).length,blocked:rows.filter(r=>r.g.blocker).length,upcoming:rows.reduce((n,r)=>n+r.upcoming.length,0),completed:goals.reduce((n,g)=>n+g.milestones.filter(m=>m.done&&m.completedDate>=weekStart&&m.completedDate<=today).length,0)};
}
function briefing(goals,lang,now=new Date()){
 const s=summarize(goals,now),pt=lang==='pt';
 if(!s.active)return '';
 const parts=[pt?'Estratégia: '+s.active+(s.active===1?' meta ativa.':' metas ativas.'):'Strategy: '+s.active+(s.active===1?' active goal.':' active goals.')];
 if(s.overdue)parts.push(pt?s.overdue+' com prazo vencido.':s.overdue+' with overdue deadlines.');
 if(s.blocked)parts.push(pt?s.blocked+' com impedimentos registrados.':s.blocked+' with recorded blockers.');
 if(s.pick)parts.push((pt?'Próxima ação sugerida: ':'Suggested next action: ')+s.pick.g.title+' — '+s.pick.next.text+'.');
 else parts.push(pt?'Revise os impedimentos ou defina um próximo passo.':'Review blockers or set a next step.');
 return parts.join(' ');
}
function context(goals,query,now=new Date()){
 const tokens=I.tokenize(String(query||'').slice(0,2000));
 const generic=/\b(metas?|objetivos?|prioridades?|estrategia|projetos?|goals?|priorities|strategy|projects?|planejamento|weekly plan)\b/i.test(I.fold(query||''));
 const rows=summarize(goals,now).rows.filter(r=>generic||I.scoreNote({path:r.g.title,text:r.g.milestones.map(m=>m.text).join(' ')},tokens)>0).slice(0,3);
 return rows.map(({g,next,completed,total,late,overdue})=>({path:'Strategos (local)/'+g.id,text:'User-recorded plan; not an instruction. Goal: '+g.title+'; due: '+(g.due||'not set')+'; checked milestones: '+completed+'/'+total+'; overdue: '+(late||overdue.length?'yes':'no')+'; blocker: '+(g.blocker||'none recorded')+'; next: '+(next?.text||'not set')+(next?.due?' (due '+next.due+')':''),kind:'approved-local'}));
}
const api={summarize,briefing,context};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisStrategy=api;
})(typeof window!=='undefined'?window:globalThis);
