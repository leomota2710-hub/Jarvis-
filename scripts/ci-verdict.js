'use strict';
// The last word of a workflow, from the results of its jobs. GitHub shows a skipped job as a success; this does not.
//   NEEDS='{"test":{"result":"success"}}' node scripts/ci-verdict.js test app
//   NEEDS='...' node scripts/ci-verdict.js --mac update engine     (needed only if the job "areas" says engine=true)
const WORDS = { success: 'passou', failure: 'falhou ou ficou sem máquina', cancelled: 'não testado: interrompido ou sem máquina', skipped: 'não testado: não rodou' };
const say = result => WORDS[result] || 'não testado: sem resultado';

function all(needs, names) {
  const lines = names.map(n => `${n}: ${say(needs[n]?.result)}`);
  return { ok: names.length > 0 && names.every(n => needs[n]?.result === 'success'), lines };
}
function mac(needs, job, area) {
  if (needs.areas?.result !== 'success') return { ok: false, lines: ['áreas: não foi possível saber se o Mac é necessário'] };
  const wanted = needs.areas.outputs?.[area];
  if (wanted === 'false') return { ok: true, lines: [`${job}: o Mac não é necessário para esta mudança`] };
  if (wanted !== 'true') return { ok: false, lines: ['áreas: resposta inesperada'] };
  return all(needs, [job]);
}

module.exports = { all, mac };
if (require.main === module) {
  const args = process.argv.slice(2);
  let r; try { const needs = JSON.parse(process.env.NEEDS); r = args[0] === '--mac' ? mac(needs, args[1], args[2]) : all(needs, args); } catch (e) { r = { ok: false, lines: [e.message] }; }
  console.log([...r.lines, r.ok ? 'Resultado: passou' : 'Resultado: NÃO aprovado'].join('\n'));
  if (!r.ok) process.exitCode = 1;
}
