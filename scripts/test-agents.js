'use strict';
// Tests of each agent (AGENT-EVALUATION.md).
//   npm run agents                  shows the results. Free.
//   npm run agents:record           asks what is missing or out of date. Paid, after a yes.
//   npm run agents:record -- argos  only that agent. --again: also what is up to date.
const path = require('node:path'), { spawn } = require('node:child_process'), readline = require('node:readline/promises');
const Engine = require('../evaluation/engine'), Run = require('../evaluation/run');
const NAMES = { sonnet: 'claude-sonnet-5-6', opus: 'claude-opus-5-6', haiku: 'claude-haiku-5-5' };
const WORD = { passed: 'passou', weak: 'passou nas regras, com ressalva de qualidade', failed: 'falhou', stale: 'gravação velha', missing: 'sem gravação', unjudged: 'sem avaliação de qualidade' };
const usd = n => 'US$ ' + n.toFixed(2);
function read(args) {
  const o = { record: false, again: false, model: Engine.MODELS[0], ids: [], bad: '' }, known = Engine.AGENTS.map(a => a.id);
  for (let i = 0; i < args.length; i++) {
    const a = args[i].toLowerCase();
    if (a === 'record') o.record = true; else if (a === '--again') o.again = true;
    else if (a === '--model') { o.model = NAMES[String(args[++i]).toLowerCase()] || ''; if (!o.model) o.bad = '--model'; }
    else if (known.includes(a)) o.ids.push(a); else o.bad = args[i];
  }
  o.ids = o.ids.length ? [...new Set(o.ids)] : known; return o;
}
function lines(r) {
  const out = r.agents.map(a => '  ' + a.name.padEnd(17) + a.cases.map(c => WORD[c.status]).join(' | ')), t = r.totals.cases;
  out.push('', 'Testes: ' + Object.entries(t).filter(([, n]) => n).map(([s, n]) => n + ' ' + WORD[s]).join(', ') + '.');
  for (const a of r.agents) for (const c of a.cases) if (['failed', 'weak'].includes(c.status)) out.push('  ' + a.name + ' / ' + c.kind + ': ' + [...c.rules.filter(x => !x.ok).map(x => x.rule + ' (' + x.detail + ')'), ...c.quality.items.filter(x => !x.met).map(x => x.text)].join('; '));
  if (r.damaged.length) out.push('Gravações ilegíveis, tratadas como ausentes: ' + r.damaged.join(', '));
  return out;
}
async function main(args) {
  const o = read(args);
  if (o.bad) { console.error('Não conheço "' + o.bad + '". Agentes: ' + Engine.AGENTS.map(a => a.id).join(', ')); return 2; }
  if (!o.record) { console.log(lines(await Engine.report()).join('\n')); return 0; }
  const jobs = await Run.jobsFor({ ids: o.ids, again: o.again, model: o.model });
  if (!jobs.length) { console.log('Tudo está gravado e atual. Nada a gastar.'); return 0; }
  const e = Run.estimate(jobs, o.model);
  console.log('Vou fazer ' + jobs.length + ' testes com o ' + o.model + ', usando a sua chave e só dados inventados.\nCusto estimado: de ' + usd(e.low) + ' a ' + usd(e.high) + '. A rodada para antes de passar de ' + usd(e.limit) + ', e conta no seu teto mensal.');
  if (!process.stdin.isTTY) { console.error('Rode este comando no Terminal, para poder responder.'); return 2; }
  const ask = readline.createInterface({ input: process.stdin, output: process.stdout }), said = await ask.question('Digite sim para gastar, ou Enter para sair: '); ask.close();
  if (!/^\s*(?:sim|yes)\s*$/i.test(said)) { console.log('Nada foi gasto.'); return 0; }
  const root = path.join(__dirname, '..'), { engineAt } = require('./start'), bin = engineAt(path.join(root, 'node_modules', 'electron', 'dist'));
  if (!bin) { console.error('Abra o JARVIS uma vez com npm start, feche, e rode de novo.'); return 1; }
  // Ctrl+C stops the round, which then says what was spent.
  process.on('SIGINT', () => {});
  const code = await new Promise(done => spawn(bin, ['.', require('../evaluation/app').FLAG + JSON.stringify({ ids: o.ids, model: o.model, limit: e.limit, again: o.again })], { stdio: 'inherit', cwd: root }).on('exit', c => done(c ?? 1)).on('error', () => done(1)));
  if (code !== 3) { console.log('\n' + lines(await Engine.report()).join('\n') + '\n\nAs respostas ficaram em ' + Engine.FILE); }
  return code;
}
if (require.main === module) main(process.argv.slice(2)).then(c => { process.exitCode = c; }, e => { console.error(e.message); process.exitCode = 1; });
module.exports = { read, lines };
