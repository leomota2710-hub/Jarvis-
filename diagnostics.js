'use strict';
// Local snapshot only. Do not query paid APIs or expose credentials/paths.
function summarizeMetrics(metrics){
 const rows=Array.isArray(metrics)?metrics:[];
 const values=(pick)=>rows.map(pick).filter(n=>Number.isFinite(n)&&n>=0);
 const cpu=values(m=>m?.cpu?.percentCPUUsage),ram=values(m=>m?.memory?.workingSetSize);
 return {processCount:rows.length,cpuPercent:cpu.length?Math.round(cpu.reduce((a,b)=>a+b,0)*10)/10:null,
  ramMiB:ram.length?Math.round(ram.reduce((a,b)=>a+b,0)/1024):null};
}
function services(values){
 const v=values||{};
 return {openai:!!v.openai,anthropic:!!v.anthropic,meta:!!v.meta,google:!!v.google,garmin:!!v.garmin,gmail:!!(v.mailUser&&v.mailPassword)};
}
module.exports={summarizeMetrics,services};
