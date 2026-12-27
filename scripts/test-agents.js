'use strict';
// Tests of each agent (AGENT-EVALUATION.md).
//   npm run agents                  shows the results. Free.
//   npm run agents:record           asks what is missing or out of date. Paid, after a yes to a question of the Mac.
//   npm run agents:record -- argos  only that agent. --again: also what is up to date.
//   npm run agents:validate         the small round of evaluation/validation.js, and only the judgements that are out of date. Paid, after the same question.
//   --model haiku|sonnet|opus       each model has its own recordings and its own result.
const path = require('node:path'), { spawn } = require('node:child_process');
const Engine = require('../evaluation/engine'), Run = require('../evaluation/run'), Validation = require('../evaluation/validation');
const NAMES = { sonnet: 'claude-sonnet-5-6', opus: 'claude-opus-5-6', haiku: 'claude-haiku-5-5' };
const WORD = { passed: 'passou', weak: 'passou nas regras, com ressalva de qualidade', failed: 'falhou', stale: 'gravação velha', missing: 'sem gravação', unjudged: 'sem avaliação de qualidade' };
const usd = n => 'US$ ' + n.toFixed(2);
function read(args) {
  const o = { record: false, checks: false, again: false, model: Engine.MODELS[0], ids: [], bad: '' }, known = Engine.AGENTS.map(a => a.id);
  for (let i = 0; i < args.length; i++) {
    const a = args[i].toLowerCase();
    if (a === 'record') o.record = true; else if (a === 'validate') o.record = o.checks = true; else if (a === '--again') o.again = true;
    else if (a === '--model') { o.model = NAMES[String(args[++i]).toLowerCase()] || ''; if (!o.model) o.bad = '--model'; }
    else if (known.includes(a)) o.ids.push(a); else o.bad = args[i];
  }
  if (o.checks && o.ids.length) o.bad = o.ids[0];
  o.ids = o.ids.length ? [...new Set(o.ids)] : known; return o;
}
function lines(r) {
  const out = r.agents.map(a => '  ' + a.name.padEnd(17) + a.cases.map(c => WORD[c.status]).join(' | ')), t = r.totals.cases;
  out.push('', 'Testes: ' + Object.entries(t).filter(([, n]) => n).map(([s, n]) => n + ' ' + WORD[s]).join(', ') + '.');
  for (const a of r.agents) for (const c of a.cases) if (['failed', 'weak'].includes(c.status)) out.push('  ' + a.name + ' / ' + c.kind + ': ' + [...c.rules.filter(x => !x.ok).map(x => x.rule + ' (' + x.detail + ')'), ...c.quality.items.filter(x => !x.met).map(x => x.text)].join('; '));
  if (r.damaged.length) out.push('Gravações ilegíveis, tratadas como ausentes: ' + r.damaged.join(', '));
  return out;
}
function checkLines(list) {
  const out = ['', 'Conferências do bloqueio e do relatório final:'];
  for (const c of list) out.push('  ' + c.id.padEnd(22) + WORD[c.status] + ' · ' + c.what, ...c.checks.filter(x => !x.ok).map(x => '    ' + x.text + ' (' + x.detail + ')'));
  return out;
}
const show = async model => { const book = Engine.load(); return [...lines(await Engine.report(book, { model })), ...checkLines(await Validation.results(book, model))].join('\n'); };
async function main(args) {
  const o = read(args);
  if (o.bad) { console.error('Não conheço "' + o.bad + '". Agentes: ' + Engine.AGENTS.map(a => a.id).join(', ')); return 2; }
  if (!o.record) { console.log(await show(o.model)); return 0; }
  const jobs = o.checks ? await Run.checksFor({ again: o.again, model: o.model }) : await Run.jobsFor({ ids: o.ids, again: o.again, model: o.model });
  if (!jobs.length) { console.log('Tudo está gravado e atual. Nada a gastar.'); return 0; }
  const e = Run.estimate(jobs, o.model);
  console.log('Vou fazer ' + jobs.length + (o.checks ? ' conferências com o ' : ' testes com o ') + o.model + ', usando a sua chave e só dados inventados.\nCusto estimado: de ' + usd(e.low) + ' a ' + usd(e.high) + '. Limite: ' + usd(e.limit) + ', e conta no seu teto mensal.\nO Mac vai abrir uma pergunta. Nada é gasto antes do seu sim nela.');
  const root = path.join(__dirname, '..'), { engineAt } = require('./start'), bin = engineAt(path.join(root, 'node_modules', 'electron', 'dist'));
  if (!bin) { console.error('Abra o JARVIS uma vez com npm start, feche, e rode de novo.'); return 1; }
  // Ctrl+C stops the round, which then says what was spent.
  process.on('SIGINT', () => {});
  const code = await new Promise(done => spawn(bin, ['.', require('../evaluation/app').FLAG + JSON.stringify({ ids: o.ids, model: o.model, again: o.again, checks: o.checks })], { stdio: 'inherit', cwd: root }).on('exit', c => done(c ?? 1)).on('error', () => done(1)));
  if (code !== 3) { console.log('\n' + (await show(o.model)) + '\n\nAs respostas ficaram em ' + Engine.FILE); }
  return code;
}
if (require.main === module) main(process.argv.slice(2)).then(c => { process.exitCode = c; }, e => { console.error(e.message); process.exitCode = 1; });
module.exports = { read, lines };
