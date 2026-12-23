(function(global){
'use strict';
const specs={
 mountain:{title:'Alpine expedition',sports:{hike:['Montanhismo / caminhada','Hiking'],run:['Corrida','Run'],stairs:['Escada','Stairs'],strength:['Força','Strength']},steps:[
 ['base','Planejamento de resistência e força com treinador','Endurance and strength plan with coach'],
 ['hikes','Caminhadas de longa duração e ganho de elevação registrados','Log long hikes and elevation gain'],
 ['gear','Equipamento alpino ajustado e testado','Fit and test alpine equipment'],
 ['skills','Curso de gelo e neve com instrutor ou guia','Snow and ice skills course with guide'],
 ['gran','Aclimatação planejada com guia','Plan guided acclimatisation'],
 ['guide','Guia qualificado, itinerário e logística confirmados','Confirm qualified guide, itinerary and logistics'],
 ['decision','Revisão das condições e decisão com o guia','Conditions review and decision with guide']
 ]},
 ironman:{title:'Long-distance triathlon',sports:{swim:['Natação','Swim'],bike:['Ciclismo','Bike'],run:['Corrida','Run'],brick:['Treino combinado','Brick session']},steps:[
 ['coach','Plano progressivo com treinador','Progressive plan with coach'],
 ['swim','Técnica de natação e prática supervisionada em águas abertas','Swim technique and supervised open-water practice'],
 ['bike','Bicicleta ajustada e treinos registrados','Bike fit and logged rides'],
 ['run','Base de corrida e sessões registradas','Running base and logged sessions'],
 ['brick','Treinos combinados de ciclismo e corrida','Bike-to-run sessions'],
 ['fuel','Estratégia de hidratação e alimentação testada em treino','Practise hydration and fuelling strategy'],
 ['event','Prova, logística e preparação revisadas com treinador','Review event, logistics and preparation with coach']
 ]}
};
function dateKey(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function validDate(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T12:00:00');return !isNaN(d)&&dateKey(d)===v&&v<=dateKey();}
function cleanLog(id,v){if(!v||!specs[id]||!Object.hasOwn(specs[id].sports,v.sport)||!validDate(v.date))return null;
 const minutes=Number(v.minutes),km=v.km===''||v.km==null?null:Number(v.km),elevation=v.elevation===''||v.elevation==null?null:Number(v.elevation);
 if(!Number.isFinite(minutes)||minutes<=0||minutes>1440||km!==null&&(!Number.isFinite(km)||km<0||km>1000)||elevation!==null&&(!Number.isFinite(elevation)||elevation<0||elevation>15000))return null;
 return {id:String(v.id||'').slice(0,100),date:v.date,sport:v.sport,minutes,km,elevation};
}
function load(raw,id){const x=raw&&raw[id]||{};return {done:specs[id].steps.map(s=>s[0]).filter(k=>Array.isArray(x.done)&&x.done.includes(k)),logs:(Array.isArray(x.logs)?x.logs:[]).slice(0,2000).map(v=>cleanLog(id,v)).filter(Boolean)};}
function weeks(logs,now=new Date()){const d=new Date(now);d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));const out=[];for(let i=7;i>=0;i--){const a=new Date(d),b=new Date(d);a.setDate(a.getDate()-i*7);b.setDate(b.getDate()-i*7+6);const start=dateKey(a),end=dateKey(b);out.push({start,minutes:logs.filter(x=>x.date>=start&&x.date<=end).reduce((sum,x)=>sum+x.minutes,0)});}return out;}
function stats(logs,sports){return Object.keys(sports).map(sport=>{const rows=logs.filter(x=>x.sport===sport);const dist=rows.filter(x=>x.km!=null),elev=rows.filter(x=>x.elevation!=null);return {sport,count:rows.length,minutes:rows.reduce((s,x)=>s+x.minutes,0),km:dist.length?dist.reduce((s,x)=>s+x.km,0):null,longest:dist.length?Math.max(...dist.map(x=>x.km)):null,elevation:elev.length?elev.reduce((s,x)=>s+x.elevation,0):null};});}
const api={specs,dateKey,cleanLog,load,weeks,stats};if(typeof module!=='undefined'&&module.exports)module.exports=api;global.JarvisMissionProgress=api;
})(typeof window!=='undefined'?window:globalThis);
