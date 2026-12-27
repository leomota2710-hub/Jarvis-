'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Atlas=require('../renderer/memory-atlas'),View=require('../renderer/sentinel-view'),Brief=require('../renderer/daybrief');
test('real atlas pages, groups, exact refs and empty results',()=>{
 const groups={Context:Array.from({length:65},(_,i)=>({id:'c'+i,path:'context/n'+i+'.md',links:i===0?['c63','h']:[]})),Health:[{id:'h',path:'health/h.md',links:[]}]};
 const model=Atlas.build(groups);
 const first=Atlas.pageModel(model,'','',0),second=Atlas.pageModel(model,'','',1);
 assert.equal(first.points.length,60);assert.equal(second.points.length,6);
 assert.ok(first.edges.every(e=>e.a<60&&e.b<60));assert.equal(model.edges.filter(e=>e.kind==='reference').length,2);
 assert.equal(Atlas.pageModel(model,'Health','',0).total,1);
 assert.equal(Atlas.pageModel(model,'','inside the text',0,new Set(['c0'])).total,1);
 assert.equal(Atlas.pageModel(model,'','no such note',8).points.length,0);
 assert.ok(first.points.every(n=>n.x>=0&&n.x<=1&&n.y>=0&&n.y<=1));
});
test('unknown, stale, and partial Google coverage is distinguished from empty',()=>{
 assert.match(View.calendarStatus({state:'unknown'},'pt'),/ainda não lido/);
 assert.match(View.calendarStatus({state:'stale'},'en',true),/last reading kept.*31 days/);
 assert.match(View.calendarStatus({state:'ok',skipped:2},'pt'),/leitura parcial/);
 const day=Brief.compose({now:new Date(2027,0,12,10).getTime(),lang:'pt',googleStatus:{state:'unavailable'},events:[]});
 assert.match(day.sections.find(s=>s.id==='agenda').lines[0],/não pôde ser consultado/);
 assert.match(day.body,/Google Calendar ainda não pôde/);
 const pub=Brief.compose({now:new Date(2027,0,12,10).getTime(),lang:'pt',publicOnly:true,googleStatus:{state:'unavailable'}});
 assert.ok(!pub.sections.some(s=>s.id==='agenda'));
});
test('today is filtered before calendar validation cap',()=>{
 const now=new Date(2027,0,12,10),events=Array.from({length:510},(_,i)=>({id:'old'+i,date:'2027-01-11',time:'',title:'Prior'}));
 events.push({id:'today',date:'2027-01-12',time:'11:00',title:'Today'});
 assert.equal(Brief.agendaToday(null,events,null,now)[0].title,'Today');
});
test('long all-day event remains visible in requested calendar window',()=>{
 const at=new Date(2027,3,1,12).getTime(),start=new Date(2026,11,1).getTime(),end=new Date(2027,8,1).getTime();
 const rows=View.calendarRows([{id:'long',title:'Long all-day entry',start,end,allDay:true}],at);
 assert.ok(rows.some(r=>r.date==='2027-06-01'));assert.ok(rows.length>=123&&rows.length<=126);
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
});
