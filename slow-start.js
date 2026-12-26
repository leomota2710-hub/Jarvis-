'use strict';
// A first load that does not end would leave a blank window. JARVIS never reloads by
// itself: he says what happened, and loads again only if the user asks for it.
function watch(win, ask, { after = 20000 } = {}) {
  let timer, over = false;
  const stop = () => { over = true; clearTimeout(timer); };
  const wait = () => { timer = setTimeout(offer, after); };
  async function offer() {
    const answer = await Promise.resolve(ask({ type: 'warning', title: 'JARVIS', buttons: ['Esperar', 'Tentar de novo'], defaultId: 0, cancelId: 0,
      message: 'O JARVIS está demorando para abrir.',
      detail: 'A janela não terminou de carregar. Suas memórias e chaves não são afetadas. Você pode esperar mais um pouco ou tentar carregar de novo.' })).catch(() => null);
    if (over || win.isDestroyed()) return;
    if (answer && answer.response === 1) win.webContents.reload();
    wait();
  }
  win.webContents.once('did-finish-load', stop); win.once('closed', stop);
  wait();
}
module.exports = { watch };
