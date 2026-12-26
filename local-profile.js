'use strict';
// Machine-local, non-secret preferences; never loaded from the source tree.
// API keys belong in encrypted credential storage, not this profile.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const PROFILE_PATH = path.join(os.homedir(), '.config', 'jarvis', 'profile.json');
// The personal vault is jarvis-memory; the technical one is jarvis-cortex. Neither
// name is ever accepted in the place of the other.
function memoryIdentity(url, repo='jarvis-memory') {
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9-]+)\/(jarvis-memory|jarvis-cortex)(?:\.git)?\/?$/i.exec(String(url||''));
  return match && match[0] === url && match[2].toLowerCase() === repo ? match[1].toLowerCase() + '/' + repo : null;
}
// A short human name only: letters, spaces, apostrophes, dots and hyphens.
function validName(value) {
  return typeof value==='string' && /^\p{L}[\p{L}\p{M} .'’-]{0,39}$/u.test(value.trim());
}
// Without a profile name, use the first name of the macOS account. It stays on
// this Mac except inside prompts sent to the AI provider the user selected.
function macFirstName(run=require('node:child_process').execFileSync, platform=process.platform) {
  if (platform!=='darwin') return null;
  try {
    const first=String(run('/usr/bin/id',['-F'],{encoding:'utf8',timeout:2000})).trim().split(/\s+/)[0];
    return validName(first)?first:null;
  } catch { return null; }
}
function normalizeProfile(raw) {
  const out = {weather:null,scheduledJobs:[],legacyGoals:[],missionLabels:{},memoryRemote:null,cortexRemote:null,cortexPath:null,userName:null};
  if (validName(raw?.userName)) out.userName=raw.userName.trim();
  const w = raw?.weather;
  if (typeof w?.name === 'string' && w.name.trim() && w.name.length <= 80 &&
      Number.isFinite(w.latitude) && Math.abs(w.latitude) <= 90 &&
      Number.isFinite(w.longitude) && Math.abs(w.longitude) <= 180 &&
      typeof w.timeZone === 'string') {
    try {
      new Intl.DateTimeFormat('en',{timeZone:w.timeZone});
      out.weather={name:w.name.trim(),latitude:w.latitude,longitude:w.longitude,timeZone:w.timeZone};
    } catch {}
  }
  if (Array.isArray(raw?.scheduledJobs)) out.scheduledJobs=raw.scheduledJobs.slice(0,50)
    .filter(j=>typeof j?.id==='string' && /^[a-z0-9-]{1,60}$/.test(j.id) &&
      typeof j.label==='string' && j.label.length<=100 && j.label.trim() &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(j.time) &&
      (j.days===null || Array.isArray(j.days)&&j.days.length<=7&&j.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6)))
    .map(({id,label,time,days})=>({id,label,time,days}));
  if(Array.isArray(raw?.legacyGoals))out.legacyGoals=raw.legacyGoals.filter(x=>typeof x==='string'&&x.trim()&&x.length<=100).slice(0,30);
  for(const id of ["mountain","ironman"]) {const label=raw?.missionLabels?.[id];if(typeof label==="string"&&label.trim()&&label.length<=80)out.missionLabels[id]=label.trim();}
  if(memoryIdentity(raw?.memoryRemote))out.memoryRemote=raw.memoryRemote;
  if(memoryIdentity(raw?.cortexRemote,'jarvis-cortex')&&typeof raw.cortexPath==='string'&&path.isAbsolute(raw.cortexPath)&&raw.cortexPath.length<=1000){out.cortexRemote=raw.cortexRemote;out.cortexPath=raw.cortexPath;}
  return out;
}
function readLocalProfile(file=PROFILE_PATH) {
  try {
    if (fs.statSync(file).size>32768) return normalizeProfile(null);
    return normalizeProfile(JSON.parse(fs.readFileSync(file,'utf8')));
  } catch { return normalizeProfile(null); }
}
module.exports={PROFILE_PATH,memoryIdentity,normalizeProfile,readLocalProfile,macFirstName};
