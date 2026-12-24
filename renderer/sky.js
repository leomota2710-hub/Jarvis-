// The light on the horizon follows the clock. One attribute, no animation:
// it costs nothing while the app is open.
(function(global){
'use strict';
function phase(date){const h=date.getHours();return h>=5&&h<8?'dawn':h>=8&&h<17?'day':h>=17&&h<20?'dusk':'night';}
function apply(){global.document.body.dataset.sky=phase(new Date());}
const api={phase};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
global.JarvisSky=api;
if(global.document?.body){apply();global.setInterval(apply,5*60*1000);}
})(typeof window!=='undefined'?window:globalThis);
