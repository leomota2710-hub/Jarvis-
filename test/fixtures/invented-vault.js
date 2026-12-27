'use strict';
// An invented personal vault, whole enough for every screen that uses his notes, set up as the
// clone of an invented private repository. Nothing here is about a real person.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const REMOTE='https://github.com/example-owner/jarvis-memory.git';
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const notes=()=>({
 'Memory/profile.md':'# Profile\nInvented person who rows. See [[Rowing]].',
 'Memory/briefing.md':`Updated: ${day(0)}\n# Inbox\n- Reply to the invented rowing club\n# Commitments\n- Send the invented form\n# Agenda\n- ${day(0)} 09:00 invented dentist\n- ${day(1)} 18:00 invented dinner\n# Health\n- Coach: easy run Z2\n# Channel\n- Video three is about invented boats\n# Diary\n- PRIVATELINE that belongs to no screen\n`,
 'Memory/tasks.md':`# Tasks\n- [queued] Scout: look for kayaks (${day(0)})\n- [done] Muse: book the invented boat (${day(-1)}) — booked\n- [needs-ok] Muse: pay the invented boat (${day(0)})\n`,
 'Memory/training.md':'# Plan\nPRIVATELINE about an old story\n- today: easy run Z2, 40 min\n',
 'Memory/agents.md':'- Scout: [working] checking invented kayaks\n- Builder: waiting for an invented plan\n',
 ['Memory/journal/'+day(-1)+'.md']:'## 09:00 · Jarvis\n- User: An invented question\n- Jarvis: An invented answer\n',
 'Sport/Rowing.md':'# Rowing\nThe turquoise paddle is in the [[Shed]].',
 'Home/Shed.md':'# Shed\nBehind the door, a violet kettle. Back to [[Rowing]].\npassword: invented-password-1',
 'Money/Savings.md':'# Savings\nAn invented jar with 12 coins.'
});
function make(home){
 const vault=path.join(home,'invented-vault'),put=(f,text)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,text);};
 for(const [rel,text] of Object.entries(notes()))put(path.join(vault,rel),text);
 const git=(...a)=>execFileSync('git',a,{cwd:vault,stdio:'pipe'});git('init','-q','-b','main');git('remote','add','origin',REMOTE);
 put(path.join(home,'.config/jarvis/profile.json'),JSON.stringify({memoryRemote:REMOTE}));
 return vault;
}
module.exports={make};
