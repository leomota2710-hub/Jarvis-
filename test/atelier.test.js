'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const C = require('../renderer/cinema'), F = require('../figure-file');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
test('the design stylesheet loads last and does not embed any private picture', () => {
  const html = read('renderer/index.html'), css = read('renderer/atelier.css');
  assert.equal([...html.matchAll(/<link[^>]+href="([^"]+\.css)"/g)].at(-1)[1], 'atelier.css');
  assert.doesNotMatch(css, /url\s*\(|backdrop-filter|@keyframes/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /#costBadge\s*\{ display:block/);
});
test('local PNG format has identical bounds on importing and reopening', () => {
  const header = (w,h) => {
    const b = Buffer.alloc(40);
    b.writeUInt32BE(0x89504e47,0); b.writeUInt32BE(0x0d0a1a0a,4);
    b.writeUInt32BE(13,8); b.write('IHDR',12); b.writeUInt32BE(w,16); b.writeUInt32BE(h,20);
    return b;
  };
  assert.ok(F.valid(header(3600,720)));
  for (const [w,h] of [[0,0],[3601,720],[3600,0],[3600,6001],[12003,500],[9000,3000],[300,500]]) assert.equal(F.valid(header(w,h)),false);
  const bad = header(3600,720); bad.write('IDAT',12); assert.equal(F.valid(bad),false);
  assert.equal(F.valid(Buffer.alloc(F.LIMIT+1)),false);
  const bytes = header(3600,720);
  const mock = (empty, width, height) => ({createFromBuffer: () => ({isEmpty: () => empty, getSize: () => ({width,height})})});
  assert.ok(F.decoded(bytes,mock(false,3600,720)));
  assert.equal(F.decoded(bytes,mock(true,3600,720)),false);
  assert.equal(F.decoded(bytes,mock(false,3599,720)),false);
  assert.equal(F.decoded(bytes,{createFromBuffer:()=>{throw Error('invalid PNG')}}),false);
  const main = read('main.js'), presence = read('renderer/presence.js');
  assert.match(presence, /known\(false, !!r\?\.exists\)/);
  assert.match(presence, /figureForget'\)\.hidden = !exists/);
  assert.match(main, /figure:choose[\s\S]*?if \(!isPng\(bytes\)\)/);
  assert.match(main, /if \(!decodeFigure\(bytes, nativeImage\)\)[\s\S]*?fs\.writeFile\(temp, bytes, \{ mode: 0o600 \}\)[\s\S]*?fs\.rename\(temp, figurePath\(\)\)/);
  assert.match(main, /figure:read[\s\S]*?fs\.stat\(figurePath\(\)\)[\s\S]*?isPng\(bytes\)/);
});
function mockNode(tag) {
  const n = { tag, hidden:false, textContent:'', children:[], dataset:{}, listeners:{}, attributes:{}, className:'',
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute(k,v) { this.attributes[k] = v; },
    removeAttribute(k) { delete this.attributes[k]; },
    addEventListener(k,f) { this.listeners[k] = f; },
    scrollIntoView() {},
    get classList() {
      const cls = () => new Set(this.className.split(/\s+/).filter(Boolean));
      return {
        add: k => { const s=cls();s.add(k);this.className=[...s].join(' '); },
        remove: k => { const s=cls();s.delete(k);this.className=[...s].join(' '); },
        contains: k => cls().has(k),
        toggle: (k,v) => {const s=cls();if(v)s.add(k);else s.delete(k);this.className=[...s].join(' ');}
      };
    }
  }; return n;
}
test('scene transitions and interruption cannot leave an invisible or moving scene', t => {
  const old = {document:global.document, matchMedia:global.matchMedia, JarvisGlobe:global.JarvisGlobe};
  t.after(() => Object.assign(global,old));
  t.mock.timers.enable({apis:['setTimeout']});
  global.document = {body:mockNode('body'),createElement:mockNode};
  global.matchMedia = () => ({matches:false});
  let stopped=0;
  global.JarvisGlobe = {create:()=>({focus(){},stop(){stopped++;}})};
  let interrupted=0;
  const c=C.create({safe:x=>x,imageAllowed:()=>false,performance:()=> 'eco',close(){},interrupt(){interrupted++;c.setState('idle');}});
  const items = [{title:'Japan raises interest rates this week',source:'Test'},{title:'Brazil launches a railway into the Amazon',source:'Test'}];
  const news=()=>c.news({items,lang:'en',age:()=>''});
  news();
  const caption=c.root.children[3];
  c.said('Japan raises interest rates this week. Brazil launches a railway into the Amazon.');
  t.mock.timers.tick(5000);
  assert.equal(caption.textContent,'','no timer while idle');
  c.setState('speaking'); assert.match(caption.textContent,/Japan/);
  const interrupt=c.root.children[2].children[2].children.find(b=>b.className.includes('cinInterrupt'));
  assert.equal(interrupt.disabled,false);
  interrupt.listeners.click();
  t.mock.timers.tick(5000);
  assert.equal(interrupted,1); assert.equal(caption.textContent,''); assert.equal(interrupt.disabled,true);
  c.said('Late transcript'); c.said('Late transcript continues'); c.said('Late transcript continues');
  t.mock.timers.tick(5000); assert.equal(caption.textContent,'','late transcript cannot repaint after interruption');
  c.story({item:items[0],lang:'en'});
  assert.equal(c.root.classList.contains('travelling'),true);
  news(); t.mock.timers.tick(5000);
  assert.equal(c.root.classList.contains('travelling'),false);
  assert.equal(c.scene(),'news');
  c.story({item:items[0],lang:'en'}); c.hide(); news(); t.mock.timers.tick(5000);
  assert.equal(c.root.classList.contains('travelling'),false);
  assert.equal(c.root.hidden,false); assert.ok(stopped>0);
});
test('with the voice off, an answer is still written on the open scene', t => {
  const old = {document:global.document, matchMedia:global.matchMedia, JarvisGlobe:global.JarvisGlobe};
  t.after(() => Object.assign(global,old));
  t.mock.timers.enable({apis:['setTimeout']});
  global.document = {body:mockNode('body'),createElement:mockNode};
  global.matchMedia = () => ({matches:false});
  global.JarvisGlobe = {create:()=>({focus(){},stop(){}})};
  let voiceless = true;
  const c=C.create({safe:x=>x,imageAllowed:()=>false,performance:()=>'eco',close(){},voiceless:()=>voiceless});
  c.news({items:[{title:'Japan raises interest rates this week',source:'Test'},{title:'Brazil launches a railway into the Amazon',source:'Test'}],lang:'en',age:()=>''});
  const caption=c.root.children[3], answer='Japan raises interest rates this week. Brazil launches a railway into the Amazon.';
  c.said(answer); assert.match(caption.textContent,/Japan/); assert.equal(c.active(),0);
  t.mock.timers.tick(5000); assert.match(caption.textContent,/Brazil/); assert.equal(c.active(),1);
  c.said(answer+' '); c.heard('stop'); t.mock.timers.tick(5000); assert.equal(caption.textContent,'stop','his own words end the caption');
  voiceless = false; c.said('A late transcript.'); assert.equal(caption.textContent,'stop','with a voice, the caption waits for it');
  assert.match(read('renderer/scenes.js'),/voiceless: \(\) => !settings\.speakReplies && !realtimeActive/);
});
