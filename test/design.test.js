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
for(const f of ['fonts/mona-sans.woff2','fonts/OFL.txt','assets/ridge-far.svg','assets/ridge-near.svg'])assert.ok(fs.existsSync(path.join(__dirname,'..','renderer',f)),f);
// Every colour variable that is used is defined somewhere.
const css=['styles.css','command-center.css','neural-void.css','observatory.css','hq.css','health.css','legacy.css'].map(read).join('\n'),js=fs.readdirSync(path.join(__dirname,'..','renderer')).filter(f=>f.endsWith('.js')).map(read).join('\n');
for(const [,name] of css.matchAll(/var\((--[\w-]+)\)/g))assert.ok(new RegExp(name+'["\']?\\s*[:,]').test(css+js+html),name+' is not defined');
// Each Legacy tab carries the panel's generation, or its content would never load.
assert.ok(read('app.js').includes('page.dataset.gen = body.dataset.gen'));
console.log('design: all passed');
