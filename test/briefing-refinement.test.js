'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const B=require('../renderer/daybrief'),V=require('../renderer/voice-tools');
const now=new Date(2026,11,25,8,0).getTime(), H=3600000;
const date='2026-12-25';
const story=(source,title,description='',age=1)=>({source,title,description,publishedAt:now-age*H,link:'https://example.test/'+encodeURIComponent(title)});
const stories=[
  story('CNN (via Google News)','Officials publish regional transport plan','The proposal describes new rail links and a consultation period.'),
  story('Fox News','Officials publish regional transport plan','Duplicate.'),
  story('BBC World','Island council announces new public library','Local officials expect construction to start next year.'),
  story('BBC World','Another unrelated headline'),
  story('BBC Business','Central bank leaves rates unchanged','The statement also mentions the outlook for inflation.'),
  story('BBC Technology','Researchers demonstrate new battery prototype','The laboratory says further testing is required.'),
  story('G1 Brasil (secondary)','Município publica novo plano de transporte','O documento prevê uma consulta pública antes das obras.'),
  story('NYT World (secondary)','Museum opens exhibition')
];
const base={now,lang:'pt',formal:true,first:true,sarcasm:0,
  weather:{configured:true,place:'Example City',now:{tempC:7,condition:'Light rain',fetchedAt:now},daily:[{date,minC:3,maxC:10,rainProb:60,condition:'Rain'}]},
  news:{items:stories,fetchedAt:now},
  events:[{id:'a',date,time:'11:00',title:'Equipe'}],
  reminders:{ringing:[],upcoming:[]},
  mail:{ok:true,connected:true,importantCount:1,unread:2,important:[{from:'Example Office',subject:'Meeting update'}]},
  health:{connected:true,summary:{bodyBattery:70,sleepSeconds:25200,sleepScore:80,hrvMs:58},series:{sleep:[{date,seconds:25200}],hrv:[{date,hrv:58}]},performance:{runKm:0,strengthSessions:0},verdict:'Treino conforme o plano',call:'train'},
  core:{agents:[],missions:[],jobs:[]},goals:[]};
const part=(d,id)=>d.sections.find(s=>s.id===id);
test('news selects distinct general sources, market, technology and Brazil without making geographical claims',()=>{
  const d=B.compose(base),n=part(d,'news');
  assert.equal(n.stories.length,5);
  assert.deepEqual(n.stories.map(x=>x.source),['BBC Business','CNN (via Google News)','BBC World','BBC Technology','G1 Brasil (secondary)']);
  assert.ok(n.lines.some(l=>/consultation period/.test(l)));
  assert.match(n.say,/Central bank leaves rates unchanged/);
  assert.doesNotMatch(n.say,/consultation period|BBC Technology|G1 Brasil/);
  assert.ok(n.stories.some(x=>x.link===stories[0].link));
  assert.equal(stories[0].briefingContext,undefined,'does not mutate cached feeds');
});
test('publisher excerpt omits duplicate text, HTML and empty links, and truncates with ellipsis',()=>{
  assert.equal(B.storyContext(story('BBC World','Short headline','Short headline')), '');
  assert.equal(B.storyContext(story('BBC World','Short headline','https://example.test/1')), '');
  assert.equal(B.storyContext(story('BBC World','Short headline','<p>A separate sentence provides information.</p> Another sentence.')), 'A separate sentence provides information.');
  const context=B.storyContext(story('BBC World','Short headline','A longer remark from the publication '+('several words '.repeat(30))));
  assert.ok(context.length<=150 && context.endsWith('…'));
  assert.doesNotMatch(context,/<|>/);
});
test('briefing stays readable and concise, gives recorded facts and a local suggestion',()=>{
  const d=B.compose(base),en=B.compose({...base,lang:'en'});
  assert.match(d.text,/Bom dia, senhor/);
  assert.match(d.text,/Example City: 7 graus, chuva fraca/);
  assert.match(d.text,/7 horas e 0 minutos de sono, nota 80/);
  assert.match(d.text,/0 km de corrida e 0 treinos de musculação/);
  assert.match(part(d,'priority').lines[0],/Prepare-se para Equipe às 11:00/);
  assert.doesNotMatch(d.text,/Minha sugestão para hoje/);
  assert.match(d.text,/sexta-feira.*orçamento/);
  assert.match(en.text,/As it is Friday/);
  assert.ok(d.text.split(/\s+/).length<350, d.text);
  assert.ok(en.text.split(/\s+/).length<350, en.text);
  assert.equal(B.compose({...base,now:new Date(2026,11,27,8).getTime()}).sections.find(s=>s.id==='priority').lines.length,2);
});
test('missing data remains missing; stale weather/news and undated health are not presented as live',()=>{
  const d=B.compose({...base,weather:{configured:true,now:{tempC:7,condition:'Rain',fetchedAt:now-26*H}},news:{items:[story('BBC World','Old headline with details','A source supplied an excerpt.',30)],fetchedAt:now-26*H},health:{connected:true,summary:{sleepSeconds:25000}},mail:{connected:false}});
  assert.match(part(d,'weather').lines[0],/Última leitura/);
  assert.match(part(d,'news').source,/Última atualização/);
  assert.ok(part(d,'news').stories[0].briefingDate);
  assert.match(part(d,'health').lines[0],/data não informada/);
  assert.match(d.text,/Sem dados atualizados de: e-mail/);
  assert.doesNotMatch(d.text,/NaN|undefined|nenhum e-mail marcado/);
  assert.equal(part(B.compose({...base,weather:{configured:true,now:{tempC:null}}}),'weather').state,'missing');
});
test('showcase and small hours keep the established personal data boundaries',()=>{
  const d=B.compose({...base,publicOnly:true});
  assert.deepEqual(d.sections.map(x=>x.id),['weather','news']);
  assert.doesNotMatch(d.text,/Example Office|Equipe|Body Battery|orçamento/);
  const night=B.compose({...base,now:new Date(2026,11,25,2).getTime(),mail:{connected:false}});
  assert.equal(night.night,true);
  assert.match(night.text,/Sem dados atualizados de: e-mail/);
  assert.doesNotMatch(night.text,/Body Battery|CNN|Equipe|orçamento/);
});
test('extra items are not silently lost: spoken numbers and panel details survive',()=>{
  const reminders={ringing:[1,2,3].map(i=>({id:String(i),text:'Example reminder '+i,due:now-H,fired:now})),upcoming:[]};
  const day=B.compose({...base,reminders});
  assert.equal(part(day,'reminders').lines.length,3);
  assert.match(part(day,'reminders').say,/e mais 1/);
  assert.match(part(day,'priority').lines[0],/Example reminder 1/);
  assert.equal((day.text.match(/Example reminder 1/g)||[]).length,1);
});
test('real-time prompt asks for faithful translation, coverage, no extra paid tools and no made-up details',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../renderer/voice-tools.js'),'utf8');
  assert.match(source,/translate foreign-language headlines faithfully/);
  assert.match(source,/Do not call explain_story or another paid tool for the briefing/);
  assert.match(source,/Never assume missing means zero/);
  assert.equal(V.checkArgs('get_briefing',{}).ok,true);
});
test('partial Gmail headers never claim omitted details are available',()=>{
  const d=B.compose({...base,mail:{ok:true,connected:true,importantCount:5,unread:7,important:[{from:'Office',subject:'Update'}]}});
  const m=part(d,'inbox');
  assert.match(m.say,/5 e-mails importantes/);
  assert.match(m.say,/4 sem detalhes disponíveis/);
  assert.doesNotMatch(m.say,/Mais detalhes disponíveis/);
  assert.match(m.lines.join(' '),/4 sem detalhes disponíveis/);
  const none=part(B.compose({...base,mail:{ok:true,connected:true,importantCount:2,unread:2,important:[]}}),'inbox');
  assert.match(none.lines[0],/2 e-mails importantes/);
});
test('unknown weather measurement time and news publication time are explicitly marked',()=>{
  const n=story('BBC World','Government announces new policy without date');delete n.publishedAt;
  const d=B.compose({...base,weather:{configured:true,now:{tempC:7,condition:'Rain'}},news:{items:[n]}});
  const w=part(d,'weather'),news=part(d,'news');
  assert.equal(w.state,'saved');
  assert.match(w.say,/horário da leitura não informado/);
  assert.equal(news.state,'saved');
  assert.match(news.lines[0],/Data de publicação não informada/);
  assert.match(news.say,/Data de publicação não informada/);
  assert.equal(news.stories.length,1);
});
test('an earlier scheduled reminder comes before an event or undated project',()=>{
  const d=B.compose({...base,reminders:{ringing:[],upcoming:[{id:'a',text:'Example reminder',due:now+H}]}});
  assert.match(part(d,'priority').lines[0],/Example reminder às 09:00/);
});
test('briefing references only a valid Garmin sleep end, never assumes briefing time is wake time',()=>{
  const morning=new Date(2026,11,25,11,30).getTime();
  const sleep={date,seconds:7*3600,end:'10:42'};
  const input={...base,now:morning,sarcasm:4,health:{...base.health,series:{...base.health.series,sleep:[sleep]}}};
  const intro=B.compose(input).intro;
  assert.match(intro,/Garmin/);
  assert.match(intro,/10:42/);
  assert.match(intro,/fim do seu sono/);
  for(const rows of [
    [{...sleep,date:'2026-12-24'}],
    [{...sleep,end:'14:42'}],
    [{...sleep,end:'25:00'}],
    [{...sleep,seconds:0}],
    [{...sleep,end:null}], []
  ]){
    const text=B.compose({...input,health:{...input.health,series:{sleep:rows}}}).intro;
    assert.doesNotMatch(text,/fim do seu sono|acabou de acordar|acordou às|10:42|14:42|25:00/);
  }
  assert.doesNotMatch(B.compose({...input,first:false,turn:1}).intro,/fim do seu sono|10:42/);
  const camera=B.compose({...input,publicOnly:true,formal:false});
  assert.doesNotMatch(camera.text,/10:42|fim do seu sono|Example Office|Equipe/);
  assert.match(camera.intro,/senhor/);
  const neutral=B.compose({...input,sarcasm:0}).intro;
  assert.match(neutral,/10:42/);assert.doesNotMatch(neutral,/soneca|redação|falante/);
  const english=B.compose({...input,lang:'en'}).intro;
  assert.match(english,/Garmin/);assert.match(english,/10:42/);
});
test('sarcasm uses the existing setting, varies with briefing turn and is never constant',()=>{
  const Voice=require('../renderer/briefvoice');
  const o={now,turn:0,sarcasm:4};
  const slots=Array.from({length:10},(_,turn)=>Voice.witSlot({...o,turn}));
  assert.equal(slots.filter(x=>x!=='none').length,4);
  assert.ok(slots.includes('opening') && slots.includes('closing') && slots.includes('none'));
  for(let turn=0;turn<10;turn++){
    assert.equal(Voice.witSlot({...o,turn,sarcasm:0}),'none');
    assert.equal(Voice.witSlot({...o,turn,dry:true}),'none');
    assert.equal(Voice.witSlot({...o,turn,publicOnly:true}),'none');
    assert.equal(Voice.witSlot({...o,turn,now:new Date(2026,11,25,2).getTime()}),'none');
  }
  assert.equal(Array.from({length:10},(_,turn)=>Voice.witSlot({...o,turn,sarcasm:10})).filter(x=>x!=='none').length,8);
  const samples=Array.from({length:10},(_,turn)=>B.compose({...base,first:turn===0,turn,sarcasm:4}));
  for(let i=1;i<samples.length;i++) assert.notEqual(samples[i].intro+' '+samples[i].closing,samples[i-1].intro+' '+samples[i-1].closing);
  assert.deepEqual(samples[0].sections.map(x=>x.id).slice(0,3),['weather','news','health']);
});
test('sensitive recovery situations retain a straight and respectful opening and closing',()=>{
  const morning=new Date(2026,11,25,11,30).getTime(), sleep={date,seconds:5*3600,end:'10:42'};
  const calm=[
    {...base.health,pain:true},
    {...base.health,call:'rest'},
    {...base.health,call:'modify'},
    {...base.health,series:{sleep:[sleep]}}
  ];
  for(const health of calm){
    const x=B.compose({...base,now:morning,health,sarcasm:10});
    assert.match(x.intro,/^Bom dia, senhor\. Hoje é/);
    assert.equal(x.closing,'É tudo por agora, senhor. Cuide-se.');
    assert.doesNotMatch(x.intro,/10:42|soneca/);
  }
});
test('personalized closing derives context from actual agenda, project or review status only',()=>{
  const Voice=require('../renderer/briefvoice'),o={now,who:'senhor',lang:'pt',witty:true};
  assert.match(Voice.closing({...o,reviews:3}),/3 itens aguardam sua revisão/);
  assert.match(Voice.closing({...o,nextTime:'15:10'}),/15:10/);
  assert.match(Voice.closing({...o,project:'Example Project'}),/Example Project/);
  assert.doesNotMatch(Voice.closing(o),/aguardam sua revisão|compromisso|Example Project/);
  assert.match(Voice.closing({...o,witty:false,reviews:3}),/revisão/i);
  const instruction=fs.readFileSync(path.join(__dirname,'../renderer/voice-tools.js'),'utf8');
  assert.match(instruction,/Use the provided opening line/);
  assert.match(instruction,/never infer wake time from the briefing time/);
  assert.match(instruction,/do not add extra jokes/);
});

test('signal-first briefing: sports, low-value local stories, routine project and agent updates stay silent',()=>{
  const eventTime = new Date(2026,11,28,19,30).getTime(), date2='2026-12-28';
  const news = [
    story('Fox News','Local football team expected to win the bowl','Long excerpt that should not be read.'),
    story('BBC World','Government reports new airspace violation','Additional details that stay in the panel.'),
    story('BBC Business','Boxing Day retail sales steady'),
    story('BBC Technology','Voice actors fear dubbing by AI'),
    story('G1 Brasil','Balão cai em área residencial'),
    story('BBC Business','Central bank changes interest rates'),
    story('BBC Technology','OpenAI releases new AI model')
  ].map(n=>({...n,publishedAt:eventTime-H}));
  const d=B.compose({...base,now:eventTime,lang:'en',events:[],mail:{connected:false},
    news:{items:news,fetchedAt:eventTime},
    goals:[{id:'p',title:'Synthetic long-term goal',status:'active',priority:3,due:'',blocker:'',lastProgress:date2,milestones:[{text:'Prepare gear',due:'',done:false}]}],
    core:{agents:[],missions:[{status:'done',goal:'Routine completed',finished:new Date(eventTime-H).toISOString()}],jobs:[]},
    note:{updated:'2026-12-22',commitments:['Old unstructured note to review']},
    health:{...base.health,series:{sleep:[{date:date2,seconds:25200}],hrv:[{date:date2,hrv:58}]},performance:{runKm:6.4,strengthSessions:2,latest:{startTimeLocal:date2+' 09:00',distance:6400,activityType:{typeKey:'running'}}}}});
  assert.match(d.text,/airspace violation/);assert.match(d.text,/interest rates/);assert.match(d.text,/new AI model/);
  assert.doesNotMatch(d.text,/football|Boxing Day|Voice actors|Balão|Additional details|Synthetic long-term goal|Routine completed|Old unstructured note|No reminders|Nothing recorded|Recovery supports training today/);
  assert.match(d.text,/Last session: run today/);
  assert.equal((d.text.match(/6\.4 km/g)||[]).length,1);
  assert.ok(part(d,'projects').lines.some(x=>x.includes('Synthetic long-term goal')));
  assert.ok(part(d,'commitments').lines.length);
  assert.ok(d.text.split(/\s+/).length<=170,d.text);
});
test('actionable project deadline and agent review still surface',()=>{
  const d=B.compose({...base,goals:[{id:'p',title:'Example deadline',status:'active',priority:3,due:date,blocker:'',lastProgress:date,milestones:[]}],
    core:{agents:[],jobs:[{status:'review',agent:{name:'Scout'},task:'Example task'}],missions:[]}});
  assert.match(d.text,/Example deadline/);assert.match(d.text,/revisão/);
});
test('local and realtime paths share exactly the selected output without raw panel details',()=>{
  const app=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8');
  assert.match(app,/spoken_text: built\.day\.text/);
  assert.match(app,/spokenBriefing = voiced\.text/); // the same selection, without what he did not allow
  assert.doesNotMatch(app,/Local review suggestion: /);
});
