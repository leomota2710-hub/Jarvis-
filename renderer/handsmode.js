// Jarvis Hands / computer-control mode: pure logic for the honest
// "what can you control?" HUD, inspired by Freefall-style voice +
// screen computer-use agents. No DOM, no network, no personal data.
//
// Honesty rules (same as watchtower.js/showcase.js):
// - This module adds NO computer control. It does not see, stream
//   or screenshot the screen, and it never clicks, types or drives
//   another app. Freefall itself is not installed or bundled: it
//   needs macOS 14+ on Apple silicon, and this Mac is Intel.
// - Four modes, truthful for Jarvis today: Guide and Dry-run are
//   conversational and available now (explain / plan, act on
//   nothing); Background and Drive are NOT AVAILABLE — not built,
//   with the reason stated, never dressed up as working.
// - The only real Mac actions Jarvis has stay the pre-existing
//   approval-gated hands (read-only scans; a listed app/cache to
//   the Trash only after exact-target confirmation; open a web
//   search). This HUD lists them as "today", it does not run them.
// - Showcase mode is counts/labels only across the WHOLE returned
//   view: mode + gate labels and availability, no details, no
//   personal data (there is none in here to leak).
// Works in renderer (window.JarvisHandsMode) and Node (tests).
(function (global) {
  'use strict';

  const Rituals = (typeof module !== 'undefined' && module.exports)
    ? require('./rituals.js') : global.JarvisRituals;

  function norm(s) { return Rituals.norm(s); }
  function address(lang, formal) { return Rituals.address(lang, formal); }

  // ---------- command detection (EN + PT, anchored) ----------
  // Returns {type:'hands-mode', lang} or null for ordinary chat.
  // Anchored exact phrases (optional "Jarvis," / "show me" / please)
  // so sentences merely mentioning hands, control or a computer —
  // "hands mode is cool", "what can you control in my life?",
  // "modo mãos livres" (hands-free) — still go to the brain.
  function detectCommand(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const t = norm(raw).replace(/[.!?]+$/, '');
    const bare = t.replace(/^(hey |ola |oi )?jarvis[,:]?\s+/, '')
      .replace(/[, ]+jarvis$/, '')
      .replace(/[, ]+(please|por favor)$/, '');

    if (/^(hands mode|computer control|(show|open)( me|-me)? (the )?(hands mode|computer control)|what can you control( on (this|my) (mac|computer))?)$/.test(bare))
      return { type: 'hands-mode', lang: 'en' };
    if (/^(modo maos|(o )?(controlo|controle) do computador|(mostra|mostre|mostrar|abre|abra|abrir)( me|-me)? (o )?(modo maos|(controlo|controle) do computador)|o que (e que )?(consegues|voce consegue|tu consegues) controlar( neste (mac|computador)| no meu (mac|computador))?)$/.test(bare))
      return { type: 'hands-mode', lang: 'pt' };
    return null;
  }

  // ---------- the four modes + safety gates (static, honest) ----------
  // status: 'available' (conversational, today) or 'not-available'
  // (not built; reason is part of the label line off camera).
  function modeDefs(pt) {
    return [
      { id: 'guide', status: 'available',
        label: pt ? 'Guia (Guide)' : 'Guide',
        detail: pt
          ? 'Explico os passos e aponto-te para o botão ou comando certo — quem clica és tu. Não vejo o teu ecrã.'
          : 'I explain the steps and point you to the right button or command — you do the clicking. I cannot see your screen.' },
      { id: 'dry-run', status: 'available',
        label: pt ? 'Simulação (Dry-run)' : 'Dry-run',
        detail: pt
          ? 'Desenho o plano exato — alvos, ordem e onde vou pedir confirmação — e não executo nada. Só um passo específico, aprovado por ti, sai do papel.'
          : 'I lay out the exact plan — targets, order, and where I will ask for confirmation — and act on nothing. Only a specific step you approve ever leaves the page.' },
      { id: 'background', status: 'not-available',
        label: pt ? 'Segundo plano (Background)' : 'Background',
        detail: pt
          ? 'NÃO DISPONÍVEL neste Mac Intel: trabalhar noutra janela enquanto usas o Mac não está construído no Jarvis, e o agente de ecrã estilo Freefall que inspirou isto precisa de macOS 14+ em Apple silicon — este Mac é Intel, por isso não corre aqui.'
          : 'NOT AVAILABLE on this Intel Mac: working in another window while you keep using the Mac is not built in Jarvis, and the Freefall-style screen agent that inspired this needs macOS 14+ on Apple silicon — this Mac is Intel, so it cannot run here.' },
      { id: 'drive', status: 'not-available',
        label: pt ? 'Conduzir (Drive)' : 'Drive',
        detail: pt
          ? 'NÃO DISPONÍVEL: tomar o rato e o teclado e clicar/escrever por ti não está construído. O Jarvis não clica, não escreve noutras apps e não transmite o teu ecrã para nenhum modelo.'
          : 'NOT AVAILABLE: taking the mouse and keyboard to click and type for you is not built. Jarvis does not click, does not type in other apps, and does not stream your screen to any model.' }
    ];
  }
  function gateDefs(pt) {
    return [
      { id: 'confirm-first',
        label: pt ? 'Confirmar antes de enviar, apagar, pagar ou usar credenciais'
                  : 'Confirm before anything is sent, deleted, paid for, or any credential is used' },
      { id: 'esc-stop',
        label: pt ? 'Esc / parar: Esc fecha este painel (e sai do modo cinema); nada continua sem ti'
                  : 'Esc / stop: Esc closes this panel (and exits showcase); nothing carries on without you' },
      { id: 'trash-only',
        label: pt ? 'Apagar é só para o Lixo (recuperável), nunca eliminação permanente'
                  : 'Deletes go to the Trash only (recoverable), never permanent deletion' },
      { id: 'exact-target',
        label: pt ? 'Confirmação com o alvo exato mostrado antes de qualquer ação destrutiva'
                  : 'Exact-target confirmation shown before any destructive action' },
      { id: 'no-screen-streaming',
        label: pt ? 'Sem transmissão de ecrã: o Jarvis não vê, grava nem envia o teu ecrã'
                  : 'No screen streaming: Jarvis does not see, record or send your screen' }
    ];
  }
  // The real, pre-existing gated hands — listed, never run from here.
  function todayLines(pt) {
    return pt ? [
      'Scans só de leitura do Mac (apps, armazenamento, caches) — botões no cartão Mac health.',
      'Uma app/cache da lista para o Lixo, só depois de confirmares o caminho exato ("delete app 3").',
      'Abrir uma pesquisa web ("search the web for …").',
      'Tudo o resto é conversa: guia e simulação, sem mãos no teu rato ou teclado.'
    ] : [
      'Read-only Mac scans (apps, storage, caches) — buttons on the Mac health card.',
      'One listed app/cache to the Trash, only after you confirm the exact path ("delete app 3").',
      'Open a web search ("search the web for …").',
      'Everything else is conversation: guide and dry-run, no hands on your mouse or keyboard.'
    ];
  }

  // ---------- compose the Hands HUD view ----------
  // opts: {lang, formal, showcase}
  // Returns {modes, gates, today, sections, counts, summary, lang,
  //          showcase}. In showcase every detail is dropped: modes
  // and gates keep id + label (+ status), sections are counts /
  // labels, and the summary is counts only — safe on camera.
  function composeHandsMode(opts) {
    const o = opts || {};
    const lang = o.lang === 'pt' ? 'pt' : 'en';
    const pt = lang === 'pt';
    const showcase = o.showcase === true;
    const who = address(lang, o.formal);
    const modes = modeDefs(pt);
    const gates = gateDefs(pt);
    const today = todayLines(pt);
    const available = modes.filter(m => m.status === 'available').length;
    const counts = { modes: modes.length, available,
                     notAvailable: modes.length - available, gates: gates.length };

    const statusWord = (m) => m.status === 'available'
      ? (pt ? 'disponível' : 'available')
      : (pt ? 'NÃO DISPONÍVEL' : 'NOT AVAILABLE');
    const sections = showcase ? [
      { id: 'modes', title: pt ? 'Modos' : 'Modes', count: counts.modes,
        lines: modes.map(m => m.label + ' — ' + statusWord(m)) },
      { id: 'gates', title: pt ? 'Portões de segurança' : 'Safety gates', count: counts.gates,
        lines: [counts.gates + ' ' + (pt ? 'portões de segurança — detalhes escondidos no modo cinema.'
                                          : 'safety gates — details hidden in showcase mode.')] },
      { id: 'today', title: pt ? 'Hoje, neste Mac' : 'Today, on this Mac', count: today.length,
        lines: [today.length + ' ' + (pt ? 'ações com portão — detalhes escondidos no modo cinema.'
                                          : 'gated actions — details hidden in showcase mode.')] }
    ] : [
      { id: 'modes', title: pt ? 'Modos' : 'Modes', count: counts.modes,
        lines: modes.map(m => m.label + ' — ' + statusWord(m) + ': ' + m.detail) },
      { id: 'gates', title: pt ? 'Portões de segurança' : 'Safety gates', count: counts.gates,
        lines: gates.map(g => g.label) },
      { id: 'today', title: pt ? 'Hoje, neste Mac' : 'Today, on this Mac', count: today.length,
        lines: today.slice() }
    ];

    const summary = showcase
      ? (pt
        ? 'Modo mãos, ' + who + ': ' + counts.available + ' de ' + counts.modes +
          ' modos disponíveis, ' + counts.notAvailable + ' não disponíveis neste Mac, ' +
          counts.gates + ' portões de segurança. Detalhes escondidos no modo cinema.'
        : 'Hands mode, ' + who + ': ' + counts.available + ' of ' + counts.modes +
          ' modes available, ' + counts.notAvailable + ' not available on this Mac, ' +
          counts.gates + ' safety gates. Details hidden in showcase mode.')
      : (pt
        ? 'Modo mãos, ' + who + ': guia e simulação estão disponíveis agora — explico e planeio, sem tocar em nada. ' +
          'Segundo plano e conduzir NÃO estão disponíveis: não estão construídos, e o agente de ecrã estilo Freefall precisa de Apple silicon — este Mac é Intel. ' +
          'Não vejo nem transmito o teu ecrã, e qualquer envio, eliminação, pagamento ou credencial pede a tua confirmação primeiro.'
        : 'Hands mode, ' + who + ': guide and dry-run are available now — I explain and I plan, touching nothing. ' +
          'Background and drive are NOT available: they are not built, and the Freefall-style screen agent needs Apple silicon — this Mac is Intel. ' +
          'I do not see or stream your screen, and anything sent, deleted, paid for or credentialed asks for your confirmation first.');

    // Showcase sanitises the WHOLE returned view, not just the
    // rendered lines (same rule as watchtower.js): details and the
    // today list are dropped, labels/counts/status remain.
    return {
      modes: showcase ? modes.map(m => ({ id: m.id, label: m.label, status: m.status, detail: null })) : modes,
      gates: showcase ? gates.map(g => ({ id: g.id, label: null })) : gates,
      today: showcase ? [] : today,
      sections, counts, summary, lang, showcase
    };
  }

  const api = { detectCommand, composeHandsMode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisHandsMode = api;
})(typeof window !== 'undefined' ? window : globalThis);
