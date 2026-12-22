// Dashboard view models: deterministic, local-only, no invented records.
(function(global) {
  'use strict';
  const dateKey = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  function parseKey(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    const d = new Date(+m[1], +m[2]-1, +m[3], 12);
    return dateKey(d) === s ? d : null;
  }
  function monthGrid(y,m) {
    const first = new Date(y,m,1,12), start = new Date(y,m,1-(first.getDay()+6)%7,12);
    return Array.from({length:42},(_,i) => {
      const d = new Date(start.getFullYear(),start.getMonth(),start.getDate()+i,12);
      return {key:dateKey(d),day:d.getDate(),inMonth:d.getMonth()===first.getMonth()};
    });
  }
  function agendaRecords(note, watchtower, now) {
    const anchor = parseKey(String(note.updated || '').match(/\d{4}-\d{2}-\d{2}/)?.[0]);
    const records=[], unscheduled=[];
    for (const raw of note.agenda || []) {
      const text=String(raw).trim();
      if (!text) continue;
      const parsed = watchtower.parseDatePart(text, anchor || now);
      // Without a dated source, relative dates and weekdays cannot be anchored.
      const explicit = /\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(text);
      if (parsed.invalid || parsed.assumed || (!anchor && !explicit)) { unscheduled.push(text); continue; }
      const timed=watchtower.parseTimedLine(text,anchor||now);
      const time=timed ? String(Math.floor(timed.startMin/60)).padStart(2,'0')+':'+String(timed.startMin%60).padStart(2,'0') : '';
      records.push({date:dateKey(parsed.date),time,title:text,source:'vault'});
    }
    return {records,unscheduled};
  }
  function localEvents(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(e=>e && typeof e.id==='string' && parseKey(e.date) && typeof e.title==='string' && e.title.trim() && (e.time==='' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(e.time)))
      .slice(0,500).map(e=>({id:e.id,date:e.date,time:e.time,title:e.title.slice(0,200),source:'local'}));
  }
  function noteGroup(path) {
    const p=String(path||'').replace(/\\/g,'/').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    if (/journal|conversation|inbox|diario|registro de atualizacoes/.test(p)) return 'Journal';
    if (/training|health|garmin|saude|treinamento|corrida|mont blanc/.test(p)) return 'Health';
    if (/money|financ|budget|poupanca/.test(p)) return 'Finance';
    if (/agent|task|project|projeto|channel|negocio|work\//.test(p)) return 'Projects';
    if (/conhecimento|leitura|knowledge|estudo/.test(p)) return 'Knowledge';
    if (/profile|briefing|decision|memory\//.test(p)) return 'Context';
    return 'Knowledge';
  }
  function groupNotes(notes) {
    const out={Context:[],Journal:[],Projects:[],Health:[],Finance:[],Knowledge:[]};
    for (const n of notes||[]) if(n && typeof n.path==='string') out[noteGroup(n.path)].push(n);
    return out;
  }
  function newsGroups(items) {
    const group={General:[],Business:[],Technology:[],Brazil:[]};
    for(const n of items||[]) {
      const s=n.source||'';
      const category=/business/i.test(s)?'Business':/technology/i.test(s)?'Technology':/g1 brasil/i.test(s)?'Brazil':'General';
      group[category].push(n);
    }
    return group;
  }
  const api={dateKey,parseKey,monthGrid,agendaRecords,localEvents,groupNotes,newsGroups};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  global.JarvisDashboard=api;
})(typeof window!=='undefined'?window:globalThis);
