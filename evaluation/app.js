'use strict';
// The part of the paid round that needs JARVIS itself: his saved key and his monthly
// ceiling. No window opens, and no window can start this: only the command of
// scripts/test-agents.js, after he read the cost and said yes in the Terminal.
const Engine = require('./engine'), Run = require('./run'), Brain = require('../renderer/brain');
const FLAG = '--agent-tests=';
const WHY = { open: 'O JARVIS está aberto. Feche com Cmd+Q e rode o comando de novo.', key: 'A chave do Claude não foi encontrada ou foi recusada. Confira em Settings.', ceiling: 'O teto de gasto com IA não tem espaço para esta rodada. Nada passou dele.', paused: 'Os agentes estão pausados em Settings.',
  limit: 'A rodada parou no limite que você autorizou.', credit: 'A conta da Anthropic está sem créditos.', rate: 'A Anthropic limitou os pedidos por agora. Tente de novo em alguns minutos.', cancelled: 'Você parou a rodada.', provider: 'A conexão com o Claude falhou várias vezes.',
  request: 'A Anthropic não aceitou o pedido.', approval: 'O gasto não foi autorizado.', unavailable: 'O registro de gastos do JARVIS não abriu, então nada foi pedido.', invalid: 'O pedido da rodada está incompleto.' };
function order(argv) {
  const raw = argv.find(a => a.startsWith(FLAG)); if (!raw) return null;
  try {
    const o = JSON.parse(raw.slice(FLAG.length)), known = new Set(Engine.AGENTS.map(a => a.id));
    return Array.isArray(o.ids) && o.ids.length && o.ids.every(id => known.has(id)) && Engine.MODELS.includes(o.model) && o.limit > 0 && o.limit <= 20 ? { ids: o.ids, model: o.model, limit: o.limit, again: o.again === true } : { invalid: true };
  } catch { return { invalid: true }; }
}
const usd = n => 'US$ ' + n.toFixed(n < 0.1 ? 3 : 2);
async function work({ order: o, key, store, say, signal, fetchImpl, file = Engine.FILE, wait }) {
  if (!o || o.invalid) return { stopped: 'invalid', done: 0, left: 0, spent: 0, failed: [] };
  if (!key) return { stopped: 'key', done: 0, left: 0, spent: 0, failed: [] };
  const book = Engine.load(file), jobs = await Run.jobsFor({ ids: o.ids, book, again: o.again, model: o.model });
  // A slow answer is cut at four minutes; what it may have cost stays charged.
  const send = fetchImpl || ((url, init) => fetch(url, { ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(240000)]) }));
  return Run.round({ jobs, model: o.model, limit: o.limit, book, signal, say, ...(wait ? { wait } : {}), save: b => Engine.save(b, file),
    request: body => Brain.claudeMessage({ apiKey: key, body, fetchImpl: send }),
    // The same reserve that chat, research and voice use. It never goes over a ceiling.
    hold: amount => { try { return store.dispatch('company-task-start', { usd: amount, confirmed: true }); } catch { return { ok: false, error: 'unavailable' }; } },
    settle: (id, cost) => { try { store.dispatch('company-task-finish', { id, cost }); } catch { /* the reserve stays charged */ } } });
}
function start({ app, safeStorage, argv = process.argv }) {
  if (!app.requestSingleInstanceLock()) { console.error(WHY.open); return app.exit(3); }
  app.dock?.hide();
  const stop = new AbortController(); process.on('SIGINT', () => stop.abort()); process.on('SIGTERM', () => stop.abort());
  app.whenReady().then(async () => {
    let store = null, r;
    try {
      let key = ''; try { const v = (await require('../credentials').createCredentialStore(safeStorage, app.getPath('userData')).load()).values; key = Brain.normalizeKeys(v).keys.anthropic || ''; } catch { /* said below */ }
      if (key) store = require('../mnemonic-store').createStore(app.getPath('userData'), () => new Date(), safeStorage);
      r = await work({ order: order(argv), key, store, signal: stop.signal, say: x => console.log(x.failed ? '  não respondeu: ' + x.key : '  ' + x.done + ' de ' + x.of + ' · ' + x.key + ' · gasto até agora ' + usd(x.spent)) });
    } catch (e) { r = { stopped: 'unavailable', done: 0, left: 0, spent: 0, failed: [] }; console.error(Brain.redactSecrets(String(e && e.message || e)).slice(0, 300)); }
    finally { try { store?.close(); } catch { /* closing */ } }
    console.log('\nGasto registrado no seu teto: ' + usd(r.spent) + '. Prontos: ' + r.done + (r.left ? '. Faltam: ' + r.left : '') + '.');
    if (r.failed.length) console.log('Sem resposta: ' + r.failed.join(', '));
    if (r.stopped) console.error((WHY[r.stopped] || WHY.unavailable) + (r.detail ? ' (' + r.detail + ')' : ''));
    app.exit(r.stopped || r.failed.length ? 1 : 0);
  });
}
module.exports = { FLAG, WHY, order, work, start };
