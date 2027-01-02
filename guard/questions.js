'use strict';
// Questions only the Mac's own window can put: the page cannot answer them.
function question(q) {
  const ask = (message, detail, yes = 'Allow / Permitir') => ({ type: 'question', buttons: ['No / Não', yes], defaultId: 0, cancelId: 0, noLink: true, message, detail });
  if (q.category === 'location' && q.ids?.length === 1 && q.ids[0] === 'weather') return ask('Enviar sua localização ao Open-Meteo?\nSend your location to Open-Meteo?',
    'As coordenadas do seu perfil vão ao serviço Open-Meteo para buscar a previsão do tempo, até você revogar em Settings.\nThe coordinates in your profile go to the Open-Meteo service for the forecast until you revoke this in Settings.');
  if (q.category) return ask('Compartilhar com IA externa: ' + q.label[0] + '?\nShare with external AI: ' + q.label[1] + '?',
    'Para / For: ' + q.purposes.map(p => p[0] + ' (' + p[1] + ')').join(', ') +
    '\n\nEsses dados poderão ir aos provedores de IA conectados até você revogar em Settings. Não altera o orçamento.\nThis data may go to the connected AI providers until you revoke it in Settings. Your budget does not change.');
  if (q.kind === 'raise') return ask('Aumentar o limite de gasto com IA?\nRaise the AI spending limit?',
    'Por dia / Per day: US$ ' + q.day + '\nPor mês / Per month: US$ ' + q.month + (q.resume ? '\nOs agentes também voltam a trabalhar. / Agents resume too.' : '') +
    '\n\nDentro desses limites o JARVIS gasta sem perguntar de novo.\nInside these limits JARVIS spends without asking again.');
  if (q.kind === 'resume') return ask('Retomar os agentes pagos?\nResume the paid agents?', '');
  if (q.kind === 'over') return ask('Gastar acima do teto?\nSpend above the ceiling?', 'Só este pedido, até / This request only, up to ' + q.amount + '.');
  if (q.kind === 'unstop') return ask('Desligar a parada de emergência?\nTurn the emergency stop off?', 'O uso pago volta a funcionar dentro dos seus tetos. Os agentes continuam pausados até você retomar.\nPaid use works again inside your ceilings. Agents stay paused until you resume them.');
  if (q.kind === 'overrun') return ask('Um pedido custou mais do que foi reservado. Liberar o uso pago?\nA request cost more than was reserved. Allow paid use again?', 'Diferença / Difference: ' + q.amount + '. O valor já está contado no gasto.\nIt is already counted in the spending.');
  if (q.kind === 'day-reset') return ask('O relógio deste Mac está atrás do último dia com gasto. Usar a data de hoje?\nThis Mac\'s clock is behind the last day with spending. Use today\'s date?', 'Aceite só se o relógio está certo agora.\nAccept only if the clock is right now.');
  if (q.kind === 'clipboard') return ask('Enviar a área de transferência à IA externa?\nSend the clipboard to external AI?', '');
  if (q.kind === 'screen') return ask('Capturar a tela e enviar a imagem à IA externa?\nCapture the screen and send the picture to external AI?', 'Tudo o que estiver visível na tela vai junto.\nEverything visible on the screen goes with it.');
  if (q.kind === 'frames') return ask('Enviar imagens deste vídeo à IA externa?\nSend pictures from this video to external AI?', q.count + ' imagens paradas vão para a Anthropic. Até / still pictures go to Anthropic. Up to ' + q.amount + '.\nPessoas ou lugares que aparecem vão junto. People or places in them go too.');
  if (q.kind === 'link') return ask('Abrir este endereço enquanto uma missão privada roda?\nOpen this address while a private mission runs?', q.url);
  return null;
}
// Everything private this process can read by itself.
async function privateSources({ store, profile, name, vaults, readVault, looksLike, extra }) {
  const { noteCategories, derived, HEALTH, fold } = require('./privacy'), out = [];
  const add = (category, text, short = true, exact = false) => { if (typeof text === 'string' && text.trim()) out.push({ category, text, short, exact }); };
  const get = a => { try { return store.dispatch(a) || {}; } catch { return {}; } };
  if (profile.weather) { add('location', profile.weather.name, true, true); add('location', profile.weather.latitude + ' ' + profile.weather.longitude, true, true); }
  if (name) add('profile', name, true, true);
  const strings = (v, f) => { if (typeof v === 'string') f(v); else if (v && typeof v === 'object') Object.values(v).forEach(x => strings(x, f)); };
  const r = get('reminder-list'); for (const x of [...(r.upcoming || []), ...(r.ringing || [])]) add('reminders', x.text);
  for (const t of extra || []) add(...t);
  const health = (c, t) => HEALTH.test(fold(t)) ? [c, 'health'] : [c];
  for (const m of get('list').rows || []) add(health('memories', m.text), m.text);
  const a = get('about-get').about || {};
  for (const t of a.training || []) add(['profile', 'health'], t);
  for (const t of a.notes || []) add(health('profile', t), t);
  for (const g of get('strategy-list').goals || []) { add('memories', g.title, g.title?.split(' ').length > 2); add('memories', g.blocker); }
  for (const f of get('reflection-list').rows || []) { add('memories', f.learning); add('memories', f.nextStep); }
  const c = get('company-get');
  for (const i of c.items || []) add(i.kind === 'decision' ? ['profile', 'decisions'] : 'profile', i.text);
  strings([c.settings?.business, c.settings?.manual], t => add('profile', t));
  for (const v of vaults) {
    const folder = typeof v === 'string' ? v : v.path;
    const got = await readVault(folder).catch(() => null);
    for (const n of got?.ok ? got.notes : []) add(v.technical ? ['decisions'] : looksLike(n) ? (/^area:\s*["']?(health|training)/m.test(n.text) ? ['decisions', 'health'] : health('decisions', n.text)) : derived(noteCategories(n)), n.text.replace(/^---\n[\s\S]*?\n---\n/, ''), false);
  }
  return out;
}
module.exports = { question, privateSources };
