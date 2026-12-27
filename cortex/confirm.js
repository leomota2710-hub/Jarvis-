'use strict';
// The question the Mac itself asks before a private change. It shows the words that will
// be written, so the answer belongs to that change and to nothing else. The window can
// neither draw it, nor answer it, nor change what it says.
const cut=(s,n)=>{const t=String(s||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n-1)+'…':t;};
const ASK={
 record:['Registrar esta decisão?','Record this decision?','Registrar','Record'],
 propose:['Guardar esta decisão para você decidir a contradição?','Keep this decision while you settle the contradiction?','Guardar','Keep'],
 replace:['Trocar a decisão antiga por esta?','Replace the old decision with this one?','Trocar','Replace'],
 approve:['Aprovar esta decisão?','Approve this decision?','Aprovar','Approve'],
 'approve-many':['Aprovar estas decisões?','Approve these decisions?','Aprovar todas','Approve all'],
 'turn-down':['Recusar esta proposta?','Turn down this proposal?','Recusar','Turn down'],
 withdraw:['Esta decisão deixa de valer?','Should this decision stop counting?','Não vale mais','Stop counting']
};
function describe(plan,pt){
 const l=(a,b)=>pt?a:b,q=ASK[plan.kind];if(!q||!plan.items?.length)return null;
 const many=plan.items.length>1,quote=(d,n)=>'“'+cut(d.decision,n)+'”',lines=[];
 if(many)lines.push(...plan.items.slice(0,25).map(d=>'• '+cut(d.decision,110)),...(plan.items.length>25?[l('… e mais ','… and ')+(plan.items.length-25)+l('.',' more.')]:[]));
 else{
  const d=plan.items[0];lines.push(quote(d,600));
  if(d.refused)lines.push(l('Recusado: ','Refused: ')+cut(d.refused,300));
  lines.push(l('Motivo: ','Reason: ')+(cut(d.reason,300)||l('não informado','not given')));
  if(d.note)lines.push(l('Observação: ','Note: ')+cut(d.note,300));
  if(d.private?.length)lines.push(l('Trata de: ','It touches: ')+d.private.map(a=>a==='health'?l('saúde','health'):l('dinheiro','money')).join(l(' e ',' and '))+'.');
 }
 for(const r of plan.replaces||[])lines.push(l('Deixa de valer: ','Stops counting: ')+quote(r,300));
 for(const r of plan.keeps||[])lines.push(l('Continua valendo: ','Still holds: ')+quote(r,300));
 if(!many&&plan.space==='technical')lines.push(l('Vai para o cofre técnico, que o Claude e o ChatGPT leem.','It goes to the technical vault, which Claude and ChatGPT read.'));
 return {type:'question',buttons:[l('Cancelar','Cancel'),q[pt?2:3]],defaultId:0,cancelId:0,noLink:true,message:q[pt?0:1]+(many?' ('+plan.items.length+')':''),detail:lines.join('\n\n')};
}
// The same question for a memory (executive/index.js).
const MEMORY={approve:['Aprovar esta memória?','Approve this memory?','Aprovar','Approve'],replace:['Trocar o que está na memória por isto?','Replace what is in memory with this?','Trocar','Replace'],
 'approve-many':['Aprovar estas memórias?','Approve these memories?','Aprovar todas','Approve all'],erase:['Apagar esta memória para sempre?','Erase this memory for good?','Apagar para sempre','Erase for good']};
function describeMemory(plan,pt){
 const l=(a,b)=>pt?a:b,q=MEMORY[plan?.kind];if(!q||!plan.items?.length)return null;
 const many=plan.items.length>1,lines=many?plan.items.map(m=>'• “'+cut(m.text,200)+'”'):['“'+cut(plan.items[0].text,600)+'”'],hidden=many?[]:plan.items[0].private;
 if(hidden.length)lines.push(l('Trata de: ','It touches: ')+hidden.map(a=>a==='health'?l('saúde','health'):l('dinheiro','money')).join(l(' e ',' and '))+'.');
 for(const r of plan.replaces)lines.push(l('Sai: ','It takes the place of: ')+'“'+cut(r.text,300)+'”');
 for(const r of plan.keeps)lines.push(l('Continua valendo: ','Still holds: ')+'“'+cut(r.text,300)+'”');
 if(plan.kind==='erase'){
  const {encrypted,legacy}=plan.copies;
  lines.push(l('O texto e todas as versões saem do JARVIS agora. Não dá para desfazer.','The text and all its versions leave JARVIS now. It cannot be undone.'));
  if(encrypted)lines.push(l('Cópias de segurança cifradas que ainda podem ter o texto: ','Encrypted safety copies that may still hold the text: ')+encrypted+l('. Elas somem quando 14 cópias mais novas as substituem.','. They go when 14 newer copies take their place.'));
  if(legacy)lines.push(l('Cópias antigas sem cifra que ainda podem ter o texto: ','Old unencrypted copies that may still hold the text: ')+legacy+l('. O JARVIS não as apaga.','. JARVIS does not delete them.'));
  lines.push(l('Arquivos exportados, o Time Machine, conversas e notas do cofre não são alterados.','Exported files, Time Machine, chats and vault notes are not changed.'));
 }
 return {type:plan.kind==='erase'?'warning':'question',buttons:[l('Cancelar','Cancel'),q[pt?2:3]],defaultId:0,cancelId:0,noLink:true,message:q[pt?0:1]+(many?' ('+plan.items.length+')':''),detail:lines.join('\n\n')};
}
module.exports={describe,describeMemory};
