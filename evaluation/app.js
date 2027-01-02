'use strict';
// The part of the paid round that needs JARVIS itself: his saved key and his monthly
// ceiling. No window can start this, and starting it pays nothing: the flag only says which
// tests. This process works out the cost and the limit itself, asks with a question of the
// Mac, and one yes is good for one round. A program that already runs as him on this Mac
// could still click for him or use his key; that is outside what this can stop.
const Engine = require('./engine'), Run = require('./run'), Brain = require('../renderer/brain');
const FLAG = '--agent-tests=';
const WHY = { open: 'O JARVIS está aberto. Feche com Cmd+Q e rode o comando de novo.', key: 'A chave do Claude não foi encontrada ou foi recusada. Confira em Settings.', ceiling: 'O teto de gasto com IA não tem espaço para esta rodada. Nada passou dele.', paused: 'Os agentes estão pausados em Settings.', stopped: 'A parada de emergência está ligada no JARVIS. Nada foi pedido.', blocked: 'O uso pago está bloqueado no JARVIS. Nada foi pedido.',
  limit: 'A rodada parou: o próximo pedido poderia passar do limite que você autorizou.', overrun: 'Um pedido custou mais do que a reserva calculada. Cobrei o valor real e parei a rodada.', unpriced: 'Uma resposta veio sem preço. Deixei a reserva inteira cobrada e parei a rodada.', credit: 'A conta da Anthropic está sem créditos.', rate: 'A Anthropic limitou os pedidos por agora. Tente de novo em alguns minutos.', cancelled: 'Você parou a rodada.', provider: 'A conexão com o Claude falhou várias vezes.',
  request: 'A Anthropic não aceitou o pedido.', approval: 'O gasto não foi autorizado. Nada foi pedido.', unavailable: 'O registro de gastos do JARVIS não abriu, então nada foi pedido.', invalid: 'O pedido da rodada está incompleto.' };
function order(argv) {
  const raw = argv.find(a => a.startsWith(FLAG)); if (!raw) return null;
  try {
    const o = JSON.parse(raw.slice(FLAG.length)), known = new Set(Engine.AGENTS.map(a => a.id));
    return Array.isArray(o.ids) && o.ids.length && o.ids.every(id => known.has(id)) && Engine.MODELS.includes(o.model) ? { ids: [...new Set(o.ids)], model: o.model, again: o.again === true, ...(o.checks === true ? { checks: true } : {}) } : { invalid: true };
  } catch { return { invalid: true }; }
}
const usd = n => 'US$ ' + n.toFixed(n < 0.1 ? 3 : 2);
// The question of the Mac. Cancel is the default, and closing it is Cancel.
function question({ jobs, model, estimate: e }) {
  const checks = jobs.filter(j => j.need === 'check').length, judged = jobs.filter(j => j.need === 'judge').length, agents = new Set(jobs.map(j => j.id)).size;
  return { type: 'question', buttons: ['Cancelar', 'Gastar até ' + usd(e.limit)], defaultId: 0, cancelId: 0, noLink: true, message: 'Gastar com os testes dos agentes?',
    detail: (checks ? checks + ' conferências' + (judged ? ' e ' + judged + ' reavaliações' : '') : jobs.length + (jobs.length === 1 ? ' teste' : ' testes') + ' de ' + agents + (agents === 1 ? ' agente' : ' agentes')) + ', com o ' + model + ', a sua chave e só dados inventados.\n\nCusto estimado: de ' + usd(e.low) + ' a ' + usd(e.high) +
      '.\n\nLimite: ' + usd(e.limit) + '. O JARVIS não começa um pedido que, pelo cálculo dele, possa passar disso. Se um pedido custar mais do que o calculado, ele registra o valor real e para. Tudo conta no seu teto mensal.' };
}
const approver = ({ dialog, app }) => async info => { app.focus?.({ steal: true }); return (await dialog.showMessageBox(question(info))).response === 1; };
async function work({ order: o, key, store, say, signal, fetchImpl, file = Engine.FILE, wait, approve }) {
  const none = stopped => ({ stopped, done: 0, left: 0, spent: 0, failed: [], overruns: [] });
  if (!o || o.invalid) return none('invalid');
  if (!key) return none('key');
  const book = Engine.load(file), jobs = o.checks ? await Run.checksFor({ book, again: o.again, model: o.model }) : await Run.jobsFor({ ids: o.ids, book, again: o.again, model: o.model });
  if (!jobs.length) return none('');
  const estimate = Run.estimate(jobs, o.model);
  // Only exactly true is a yes. Without someone to ask, nothing is paid.
  let yes = false; try { yes = typeof approve === 'function' && await approve({ jobs, model: o.model, estimate }) === true; } catch { /* no answer is a no */ }
  if (!yes || signal?.aborted) return { ...none('approval'), left: jobs.length };
  // A slow answer is cut at four minutes; what it may have cost stays charged.
  const send = fetchImpl || ((url, init) => fetch(url, { ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(240000)]) }));
  return Run.round({ jobs, model: o.model, limit: estimate.limit, book, signal, say, ...(wait ? { wait } : {}), save: b => Engine.save(b, file),
    request: body => Brain.claudeMessage({ apiKey: key, body, fetchImpl: send }),
    // The same reserve that chat, research and voice use. It never goes over a ceiling.
    hold: amount => { try { return store.dispatch('company-task-start', { usd: amount, confirmed: true }); } catch { return { ok: false, error: 'unavailable' }; } },
    settle: (id, cost) => { try { store.dispatch('company-task-finish', { id, cost }); } catch { /* the reserve stays charged */ } } });
}
function start({ app, safeStorage, dialog, argv = process.argv }) {
  if (!app.requestSingleInstanceLock()) { console.error(WHY.open); return app.exit(3); }
  const stop = new AbortController(); process.on('SIGINT', () => stop.abort()); process.on('SIGTERM', () => stop.abort());
  app.whenReady().then(async () => {
    let store = null, r;
    try {
      let key = ''; try { const v = (await require('../credentials').createCredentialStore(safeStorage, app.getPath('userData')).load()).values; key = Brain.normalizeKeys(v).keys.anthropic || ''; } catch { /* said below */ }
      if (key) store = require('../mnemonic-store').createStore(app.getPath('userData'), () => new Date(), safeStorage);
      r = await work({ order: order(argv), key, store, approve: approver({ dialog, app }), signal: stop.signal, say: x => console.log(x.failed ? '  não respondeu: ' + x.key : '  ' + x.done + ' de ' + x.of + ' · ' + x.key + ' · gasto até agora ' + usd(x.spent)) });
    } catch (e) { r = { stopped: 'unavailable', done: 0, left: 0, spent: 0, failed: [], overruns: [] }; console.error(Brain.redactSecrets(String(e && e.message || e)).slice(0, 300)); }
    finally { try { store?.close(); } catch { /* closing */ } }
    console.log('\nGasto registrado no seu teto: ' + usd(r.spent) + '. Prontos: ' + r.done + (r.left ? '. Faltam: ' + r.left : '') + '.');
    if (r.failed.length) console.log('Sem resposta: ' + r.failed.join(', '));
    for (const x of r.overruns) console.error('Acima da reserva em ' + x.key + ': reservado ' + usd(x.reserved) + ', cobrado ' + usd(x.paid) + '.');
    if (r.stopped) console.error((WHY[r.stopped] || WHY.unavailable) + (r.detail ? ' (' + r.detail + ')' : ''));
    app.exit(r.stopped || r.failed.length ? 1 : 0);
  });
}
module.exports = { FLAG, WHY, order, question, approver, work, start };
