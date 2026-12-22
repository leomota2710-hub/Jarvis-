const fs=require('fs'),path=require('path'),assert=require('assert');
const r=path.join(__dirname,'..','renderer');
const html=fs.readFileSync(path.join(r,'index.html'),'utf8');
const css=fs.readFileSync(path.join(r,'styles.css'),'utf8');
const app=fs.readFileSync(path.join(r,'app.js'),'utf8');
assert(html.includes('id="memoryBtn"')&&html.includes('id="memoryPanel"'));
assert(html.includes('jarvis-memory')&&html.includes('id="chooseMemoryVault"')&&html.includes('id="syncMemoryNow"'));
assert(css.includes('design from zero')||css.includes('Design from zero'));
assert(!css.includes('#designCards')&&!html.includes('id="designCards"')&&!html.includes('id="cards"')); // v0.15: dead cards removed from DOM
assert(css.includes('max-width:820px'));
assert(app.includes('function refreshMemoryStatus')&&app.includes('Memory: connected'));
console.log('clean.test.js PASS');

assert(css.includes('body.showcase.guide #frameGuide'));
assert(css.includes('-webkit-app-region:drag'));
assert(css.includes('body.showcase header{display:none}'));
assert(css.includes('padding:12px 18px 12px 84px'));
const floating=fs.readFileSync(path.join(r,'floating.js'),'utf8');
assert(floating.includes('migrated13')&&floating.includes("preset: 'arc'"));
assert(app.includes('vaultVerified')&&app.includes("remoteRepo === 'jarvis-memory'"));
console.log('clean regressions PASS');

// v0.16: markdown script wired, rail order weather/today/news/agents
assert(html.includes('markdown.js') && app.includes('JarvisMarkdown.render'));
const railOrder = ['weatherCard','todayCard','newsCard','agentsCard']
  .map(id => html.indexOf('id="' + id + '"'));
assert(railOrder.every((v,i) => v >= 0 && (i === 0 || v > railOrder[i-1])), 'rail order');
assert(app.includes("addEventListener('input'") && app.includes("'typing'"));
assert(!css.includes('margin-top:-265px') && !css.includes('margin-top:96px'), 'orb overlap gone');
console.log('v0.16 clean PASS');

// v0.17 clean shot: black hole, calm chat, charts
assert(css.includes('#caption{display:none'), 'duplicate caption hidden in clean shot');
assert(css.includes('body.mini #caption{display:block'), 'mini keeps caption');
assert(css.includes('#messages .msg:nth-last-child(n+5){opacity:.55}'),
  'older messages quieten, latest exchange in focus');
assert(css.includes('#messages:hover .msg,#messages:focus-within .msg{opacity:1}'), 'hover/focus restores history');
assert(css.includes('#centre:has(.msg:nth-child(5)) #particleCanvas'),
  'orb eases smaller as conversation grows');
assert(!app.includes("who.className = 'who'"), 'no label over every message');
assert(app.includes("sr.className = 'srOnly'"), 'speaker kept for assistive tech');
assert(html.includes('placeholder="How can I help, sir?"'), 'quiet composer placeholder');
assert(css.includes('.chartGrid{') && css.includes('.chartCard{'), 'projects charts styled');
assert(app.includes('renderProjectsCharts') && app.includes('donutSlices'),
  'projects charts rendered from stage model');
assert(!app.includes('stageTrack'), 'progression bars replaced by charts');
console.log('v0.17 clean shot PASS');

assert(html.includes('role="log"') && html.includes('aria-label="Message Jarvis"'),
  'chat log + composer labelled');
assert(app.includes('agentsNote') && app.includes('No Memory/agents.md report'),
  'agents chart honest without a report');
console.log('senior dev fixes PASS');
