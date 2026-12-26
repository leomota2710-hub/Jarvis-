(function(global){
'use strict';
// Visual identities are UI only. Mission, permissions and jobs are owned by Agent Core.
const IDENTITIES={
 chief:{mark:'✦',color:'#e4c185',pt:'Comando',en:'Command'},
 scout:{mark:'⌖',color:'#83bcd0',pt:'Reconhecimento',en:'Reconnaissance'},
 argos:{mark:'⊙',color:'#8fb4d6',pt:'Vigia de referências',en:'Reference watch'},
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
 community:{mark:'❝',color:'#d9b0c4',pt:'Números e comentários',en:'Figures and comments'},
 inbox:{mark:'✉',color:'#c9b48a',pt:'Mensagens',en:'Messages'},
 training:{mark:'△',color:'#8fcf9f',pt:'Treino',en:'Training'},
 recovery:{mark:'☾',color:'#a9c6e8',pt:'Recuperação',en:'Recovery'},
 mountain:{mark:'▲',color:'#c4d3df',pt:'Montanha e provas',en:'Mountain and races'},
 planner:{mark:'▦',color:'#d6c39a',pt:'Agenda e metas',en:'Schedule and goals'},
 brand:{mark:'❖',color:'#e3b7a0',pt:'Marca e parcerias',en:'Brand and partnerships'},
 finance:{mark:'∑',color:'#b9d39a',pt:'Receita e custos',en:'Revenue and costs'},
 funnel:{mark:'▽',color:'#d8c08f',pt:'Oferta e funil',en:'Offer and funnel'},
 security:{mark:'⛨',color:'#9fc0b4',pt:'Segurança',en:'Security'}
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
const api={identity,model,STATES};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisWarRoom=api;
})(typeof window!=='undefined'?window:globalThis);
