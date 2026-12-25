'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..','renderer',f),'utf8');
const Sky=require('../renderer/sky'),UI=require('../renderer/strategy-ui'),Charts=require('../renderer/healthcharts'),Void=require('../renderer/neural-void');

// The horizon follows the clock.
const at=h=>Sky.phase(new Date(2026,0,5,h));
assert.deepEqual([4,5,8,16,17,20].map(at),['night','dawn','day','day','dusk','night']);

// Legacy: reached goals first, then by deadline; undated and paused ones after.
const goal=(id,more)=>({id,title:id,due:'',priority:2,status:'active',milestones:[],updated:'',...more});
const {shown,rest}=UI.order([goal('undated'),goal('late',{due:'2027-09-01'}),goal('soon',{due:'2027-01-01'}),goal('resting',{status:'paused'}),goal('reached',{status:'completed'})]);
assert.deepEqual(shown.map(g=>g.id),['reached','soon','late','undated','resting']);assert.equal(rest.length,0);
// A full range still lists every other goal below it: nothing disappears.
const many=Array.from({length:10},(_,i)=>goal('g'+i,{due:'2027-02-'+String(i+10)})).concat(goal('old',{status:'completed'})),full=UI.order(many);
assert.equal(full.shown.length,7);assert.equal(full.shown.length+full.rest.length,many.length);assert.ok(full.rest.some(g=>g.id==='old'));
// Only checked steps count as climbed.
assert.equal(UI.climbed(goal('x')),0);
assert.equal(UI.climbed(goal('x',{milestones:[{done:true},{done:false}]})),.5);
assert.equal(UI.climbed(goal('x',{status:'completed'})),1);

// Health: a fuller Body Battery lights the mountain higher (smaller y).
assert.ok(Void.lightLine(.9)<Void.lightLine(.2));
// Text from outside is escaped in the drawings.
assert.equal(Charts.esc('<img src=x>').includes('<'),false);

// Files the page asks for exist, and the typeface ships with its licence.
const html=read('index.html');
for(const [,f] of html.matchAll(/(?:src|href)="([\w./-]+\.(?:js|css))"/g))assert.ok(fs.existsSync(path.join(__dirname,'..','renderer',f)),f);
for(const f of ['fonts/mona-sans.woff2','fonts/OFL.txt','assets/ridge-far.svg'])assert.ok(fs.existsSync(path.join(__dirname,'..','renderer',f)),f);
// Every colour variable that is used is defined somewhere.
const css=['styles.css','command-center.css','neural-void.css','observatory.css','hq.css','health.css','legacy.css'].map(read).join('\n'),js=fs.readdirSync(path.join(__dirname,'..','renderer')).filter(f=>f.endsWith('.js')).map(read).join('\n');
for(const [,name] of css.matchAll(/var\((--[\w-]+)\)/g))assert.ok(new RegExp(name+'["\']?\\s*[:,]').test(css+js+html),name+' is not defined');
// Each Legacy tab carries the panel's generation, or its content would never load.
assert.ok(read('app.js').includes('page.dataset.gen = body.dataset.gen'));

// Home: three space scenes, always the same drawing for the same size.
const Space=require('../renderer/space'),Awaken=require('../renderer/awaken');
assert.deepEqual(Space.SCENES,['orbit','galaxy','moon']);assert.equal(Space.scene('nope'),'orbit');assert.equal(Space.scene('moon'),'moon');
const record=name=>{const log=[],grad={addColorStop(...a){log.push(a);}};Space.draw(new Proxy({},{get:(_,k)=>/^create/.test(k)?(...a)=>{log.push([k,...a]);return grad;}:(...a)=>{log.push([k,...a]);},set:(_,k,v)=>{log.push([k,typeof v==='string'||typeof v==='number'?v:'']);return true;}}),800,500,name);return JSON.stringify(log);};
for(const name of Space.SCENES){const first=record(name);assert.equal(first,record(name));assert.ok(!/NaN|undefined|null/.test(first),name);}
assert.notEqual(record('orbit'),record('galaxy'));
// Waking up: once a day, the day turning at 04:00, never with reduced motion.
const time=(d,h)=>new Date(2026,0,d,h).getTime();
assert.equal(Awaken.dayKey(time(6,3)),'2026-01-05');
assert.ok(Awaken.due('2026-01-05',time(6,9),false));
assert.ok(!Awaken.due('2026-01-06',time(6,23),false));
assert.ok(!Awaken.due('',time(6,9),true));
assert.ok(html.indexOf('awaken.js')<html.indexOf('id="centre"')&&html.includes('id="space"')&&html.includes('id="homeSpace"'));
assert.ok(read('app.js').includes('await JarvisAwaken.done'),'the briefing waits for the wake-up scene');
// Gold is JARVIS's own colour: only its core, its voice and its place use it.
const gold=css.split('\n').filter(l=>l.includes('var(--gold)')).length;
assert.ok(gold>0&&gold<=10,'gold is spreading again: '+gold);
console.log('design: all passed');
