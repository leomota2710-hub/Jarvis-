const fs=require('fs'),path=require('path'),assert=require('assert');
const r=path.join(__dirname,'..','renderer');
const html=fs.readFileSync(path.join(r,'index.html'),'utf8');
const css=fs.readFileSync(path.join(r,'styles.css'),'utf8');
const app=fs.readFileSync(path.join(r,'app.js'),'utf8');
assert(html.includes('id="memoryBtn"')&&html.includes('id="memoryPanel"'));
assert(html.includes('jarvis-memory')&&html.includes('id="chooseMemoryVault"')&&html.includes('id="syncMemoryNow"'));
assert(css.includes('design from zero')||css.includes('Design from zero'));
assert(!css.includes('#designCards')&&!html.includes('id="designCards"')&&!html.includes('id="cards"')); // v0.15: dead cards removed from DOM
assert(css.includes('max-width:880px'));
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
