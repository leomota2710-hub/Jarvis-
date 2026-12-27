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
// The same question for a memory (executive/index.js), as one or more pages. A yes is worth
// only what was read, so no text is ever cut: a long list goes on in another window.
const PAGE=1500;
const MEMORY={approve:['Aprovar esta memória?','Approve this memory?','Aprovar','Approve'],replace:['Trocar o que está na memória por isto?','Replace what is in memory with this?','Trocar','Replace'],
 save:['Guardar esta memória?','Keep this memory?','Guardar','Keep'],'approve-many':['Aprovar estas memórias?','Approve these memories?','Aprovar todas','Approve all'],erase:['Apagar esta memória para sempre?','Erase this memory for good?','Apagar para sempre','Erase for good']};
const forgetVault=(v,l)=>({type:'warning',buttons:[l('Cancelar','Cancel'),l('Esquecer cofre','Forget vault')],defaultId:0,cancelId:0,noLink:true,message:l('Esquecer este cofre?','Forget this vault?'),detail:[v.path,
 l('O JARVIS deixa de ler e de escrever nesta pasta. As decisões guardadas nela não contam mais ao conferir contradições.','JARVIS stops reading and writing in this folder. The decisions kept in it no longer count when contradictions are checked.'),
 l('Nenhum arquivo é apagado. Para voltar a usar, escolha a pasta de novo.','No file is deleted. To use it again, choose the folder again.')].join('\n\n')});
function describeMemory(plan,pt){
 const l=(a,b)=>pt?a:b;if(plan?.kind==='vault-forget')return plan.vault?.path?[forgetVault(plan.vault,l)]:null;
 const q=MEMORY[plan?.kind];if(!q||!plan.items?.length)return null;
 const many=plan.items.length>1,lines=plan.items.map((m,i)=>(many?i+1+'. ':'')+'“'+m.text+'”'),hidden=many?[]:plan.items[0].private;
 if(hidden.length)lines.push(l('Trata de: ','It touches: ')+hidden.map(a=>a==='health'?l('saúde','health'):l('dinheiro','money')).join(l(' e ',' and '))+'.');
 for(const r of plan.replaces)lines.push(l('Sai: ','It takes the place of: ')+'“'+r.text+'”');
 for(const r of plan.keeps)lines.push(l('Pode contradizer isto, que continua valendo: ','It may contradict this, which still holds: ')+'“'+r.text+'”');
 if(plan.kind==='erase'){
  const {encrypted,legacy}=plan.copies;
  lines.push(l('O texto e todas as versões saem do JARVIS agora. Não dá para desfazer.','The text and all its versions leave JARVIS now. It cannot be undone.'));
  if(encrypted)lines.push(l('Cópias de segurança cifradas que ainda podem ter o texto: ','Encrypted safety copies that may still hold the text: ')+encrypted+l('. Elas somem quando 14 cópias mais novas as substituem.','. They go when 14 newer copies take their place.'));
  if(legacy)lines.push(l('Cópias antigas sem cifra que ainda podem ter o texto: ','Old unencrypted copies that may still hold the text: ')+legacy+l('. O JARVIS não as apaga.','. JARVIS does not delete them.'));
  lines.push(l('Arquivos exportados, o Time Machine, conversas e notas do cofre não são alterados.','Exported files, Time Machine, chats and vault notes are not changed.'));
 }
 const pages=[[]];
 for(const line of lines){if(pages.at(-1).length&&pages.at(-1).join('\n\n').length+line.length+2>PAGE)pages.push([]);pages.at(-1).push(line);}
 return pages.map((p,i)=>({type:plan.kind==='erase'?'warning':'question',buttons:[l('Cancelar','Cancel'),i<pages.length-1?l('Continuar','Continue'):q[pt?2:3]],defaultId:0,cancelId:0,noLink:true,
  message:q[pt?0:1]+(many?' ('+plan.items.length+')':'')+(pages.length>1?' · '+(i+1)+'/'+pages.length:''),detail:p.join('\n\n')}));
}
module.exports={describe,describeMemory};
