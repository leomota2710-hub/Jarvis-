// Jarvis Showcase / cinematic mode: pure logic for recording-friendly
// immersion — mode state, EN+PT command parsing, privacy redaction,
// ritual wake/closing lines, playful lore, and the guided 60-90s demo
// script (teleprompter). No DOM, no network, no personal data.
// Honesty rules: demo steps describe what Leo says and what Jarvis is
// expected to do; nothing here fakes an action, a count or a result.
// Works in renderer (window.JarvisShowcase) and Node (tests).
(function (global) {
  'use strict';

  function stripAccents(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function norm(s) {
    return stripAccents(String(s || '').toLowerCase()).replace(/\s+/g, ' ').trim();
  }
  function address(lang, formal) {
    if (formal === false) return 'Leo';
    return lang === 'pt' ? 'senhor' : 'Sir';
  }
  function looksPortuguese(text) {
    return /\b(modo|cinema|apresentacao|acorda|desperta|boa noite|senhor|sair|guia|moldura|roteiro|demonstracao|proxima|onde|vives|moras)\b/.test(norm(text));
  }

  // ---------- command detection (EN + PT, anchored) ----------
  // Returns {type, lang} or null for ordinary chat. Types:
  // enter | exit | guide | wake | goodnight | lore | demo | demo-next |
  // demo-prev | demo-exit. Anchored at the start (after an optional
  // "Jarvis,") so sentences merely mentioning these words pass through.
  // "Good night, Jarvis" / "Boa noite, Jarvis" is the closing ritual;
  // a bare greeting (no Jarvis) is ordinary chat / the briefing
  // ritual in rituals.js, never a surprise dimmed showcase.
  function detectCommand(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const t = norm(raw).replace(/[.!?]+$/, '');
    const hasJarvis = /\bjarvis\b/.test(t);
    const bare = t.replace(/^(hey |ola |oi )?jarvis[,:]?\s+/, '')
      .replace(/[, ]+jarvis$/, '')
      .replace(/[, ]+(please|por favor)$/, '');
    const lang = looksPortuguese(raw) ? 'pt' : 'en';

    if (/^(rise|wake up|awaken)$/.test(bare) && hasJarvis)
      return { type: 'wake', lang: 'en' };
    if (/^(acorda|desperta|levanta-te|levanta te)$/.test(bare) && hasJarvis)
      return { type: 'wake', lang: 'pt' };

    if (/^(good night|goodnight)$/.test(bare) && hasJarvis)
      return { type: 'goodnight', lang: 'en' };
    if (/^boa noite$/.test(bare) && hasJarvis)
      return { type: 'goodnight', lang: 'pt' };

    if (/^(exit|leave|close|end|stop) (the )?(showcase|cinema|presentation)( mode)?$/.test(bare) ||
        /^(showcase|cinema|presentation) mode off$/.test(bare))
      return { type: 'exit', lang: 'en' };
    if (/^(sair|sai|fecha|fechar|termina|terminar)( do| de| o)? modo (cinema|apresentacao|showcase)$/.test(bare) ||
        /^modo (cinema|apresentacao|showcase) (off|desliga|desligar)$/.test(bare))
      return { type: 'exit', lang: 'pt' };

    if (/^(showcase|cinema|presentation) mode( on)?$/.test(bare) ||
        /^(enter|start|open) (the )?(showcase|cinema|presentation)( mode)?$/.test(bare))
      return { type: 'enter', lang: 'en' };
    if (/^modo (cinema|apresentacao|showcase)( ligado)?$/.test(bare) ||
        /^(entra|entrar|abre|abrir|liga|ligar)( no| o)? modo (cinema|apresentacao|showcase)$/.test(bare))
      return { type: 'enter', lang: 'pt' };

    if (/^(toggle |show |hide )(9:16 |vertical )?(frame guide|safe frame|guide frame|guide)$/.test(bare) ||
        /^(9:16 |vertical )(frame guide|safe frame|guide frame|guide)$/.test(bare) ||
        /^(frame guide|safe frame|guide frame)( on| off)?$/.test(bare))
      return { type: 'guide', lang: 'en' };
    if (/^(mostra|esconde|liga|desliga|alternar) (a )?(guia|moldura)( 9:16| vertical)?$/.test(bare) ||
        /^(guia|moldura) (9:16|vertical)$/.test(bare))
      return { type: 'guide', lang: 'pt' };

    if (/^(demo script|showcase demo|showcase script|guided demo|start (the )?demo( script)?)$/.test(bare))
      return { type: 'demo', lang: 'en' };
    if (/^(roteiro( de)? demonstracao|roteiro demo|demonstracao guiada|comeca(r)? (a )?demonstracao|inicia(r)? (a )?demonstracao)$/.test(bare))
      return { type: 'demo', lang: 'pt' };

    if (/^(next line|next step|next)$/.test(bare) && bare !== 'next')
      return { type: 'demo-next', lang: 'en' };
    if (/^(proxima linha|proximo passo|seguinte)$/.test(bare))
      return { type: 'demo-next', lang: 'pt' };
    if (/^(previous line|previous step|back a line)$/.test(bare))
      return { type: 'demo-prev', lang: 'en' };
    if (/^(linha anterior|passo anterior|volta atras)$/.test(bare))
      return { type: 'demo-prev', lang: 'pt' };
    if (/^(exit|close|end) (the )?(demo|teleprompter)$/.test(bare))
      return { type: 'demo-exit', lang: 'en' };
    if (/^(sair|fecha|fechar|termina)( da| a)? (demonstracao|teleprompter)$/.test(bare))
      return { type: 'demo-exit', lang: 'pt' };

    if (/^(where do you live|where is your home|where are you from)$/.test(bare))
      return { type: 'lore', lang: 'en' };
    if (/^(onde (vives|moras|e a tua casa|fica a tua casa)|qual e a tua casa)$/.test(bare))
      return { type: 'lore', lang: 'pt' };

    return null;
  }

  // ---------- mode state (pure reducer; app.js renders it) ----------
  const INITIAL_STATE = Object.freeze({
    active: false, guide: false, dimmed: false,
    materialising: false, demoOpen: false, demoStep: 0, demoLang: 'en'
  });
  // action: {type, lang?, stepCount?}. Unknown actions return state
  // unchanged. Exit always clears guide/demo/dim so chrome can never
  // be left half-hidden. Wake enters showcase (the ritual is the show)
  // and undims; goodnight dims but keeps the closing shot on screen.
  function reduce(state, action) {
    const s = Object.assign({}, INITIAL_STATE, state || {});
    const a = action || {};
    switch (a.type) {
      case 'enter':
        return Object.assign(s, { active: true, dimmed: false });
      case 'exit':
        return Object.assign({}, INITIAL_STATE);
      case 'toggle':
        return s.active ? Object.assign({}, INITIAL_STATE)
          : Object.assign(s, { active: true, dimmed: false });
      case 'guide':
        return s.active ? Object.assign(s, { guide: !s.guide }) : s;
      case 'wake':
        return Object.assign(s, { active: true, dimmed: false, materialising: true });
      case 'materialised':
        return Object.assign(s, { materialising: false });
      case 'goodnight':
        return Object.assign(s, { active: true, dimmed: true, materialising: false });
      case 'demo':
        return Object.assign(s, { active: true, dimmed: false, demoOpen: true,
          demoStep: 0, demoLang: a.lang === 'pt' ? 'pt' : 'en' });
      case 'demo-next': {
        if (!s.demoOpen) return s;
        const max = Math.max(0, (a.stepCount || DEMO_SCRIPT[s.demoLang].length) - 1);
        return Object.assign(s, { demoStep: Math.min(max, s.demoStep + 1) });
      }
      case 'demo-prev':
        return s.demoOpen ? Object.assign(s, { demoStep: Math.max(0, s.demoStep - 1) }) : s;
      case 'demo-exit':
        return Object.assign(s, { demoOpen: false, demoStep: 0 });
      default:
        return s;
    }
  }

  // Minimal REC-friendly status word for the showcase overlay.
  function statusLabel(state, label) {
    const s = String(state || '').toLowerCase();
    if (s === 'listening' || s === 'typing') return 'LISTENING';
    if (s === 'thinking') return 'THINKING';
    if (s === 'speaking') return 'SPEAKING';
    if (s === 'error' || /\b(error|blocked|unavailable|failed)\b/i.test(String(label || ''))) return 'ERROR';
    return 'READY';
  }

  // ---------- privacy: what may never appear on camera ----------
  // Panels/chrome hidden in showcase regardless of anything else.
  // Leo (2026-12-21): the composer (input + Send) and Talk stay
  // visible/clickable in showcase — only chat history and the brain
  // bar hide. What Leo types is visible by his own choice.
  const HIDDEN_IN_SHOWCASE = Object.freeze([
    'header', 'chips', 'settings', 'settingsBtn', 'menuBtn', 'drawer',
    'brainBar', 'messages', 'rail', 'memoryPanel', 'modeBadge'
  ]);
  // Personal panels (briefing HUD etc.) only show when Leo explicitly
  // asked for that content in this session; demo data must be labelled.
  function panelVisibleInShowcase(panelId, explicitlyRequested) {
    if (HIDDEN_IN_SHOWCASE.includes(panelId)) return false;
    if (panelId === 'panelView' || panelId === 'hudPanel')
      return explicitlyRequested === true;
    return true;
  }

  // Redact secrets/identifiers from any text bound for a caption or HUD
  // in showcase: API-key shapes, bearer tokens, emails, home/vault
  // paths, long opaque tokens. Ordinary speech passes through intact.
  function redactForShowcase(text) {
    let out = String(text == null ? '' : text);
    out = out.replace(/\bsk-ant-[A-Za-z0-9_-]{8,}/g, '[key hidden]');
    out = out.replace(/\bsk-[A-Za-z0-9_-]{8,}/g, '[key hidden]');
    out = out.replace(/\bBearer\s+[A-Za-z0-9._-]{4,}/gi, 'Bearer [hidden]');
    out = out.replace(/\b(api[_ -]?key|access[_ -]?token|token|password|secret)\s*(?:[:=]|\bis\b)\s*\S+/gi, '$1: [hidden]');
    out = out.replace(/\b(api[_ -]?key|password|token|secret)\s+(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{6,}\b/gi, '$1: [hidden]');
    out = out.replace(/([?&](?:key|token|access_token|api_key)=)[^&\s]+/gi, '$1[hidden]');
    out = out.replace(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,6}(?:[ ]?[A-Z0-9]{1,3})?\b/g, '[iban hidden]');
    out = out.replace(/\b(?:\d[ -]?){12,18}\d\b/g, '[number hidden]');
    out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email hidden]');
    out = out.replace(/\/(?:Users|home)\/[^\s'")\]]+/g, '[path hidden]');
    out = out.replace(/~\/[^\s'")\]]+/g, '[path hidden]');
    out = out.replace(/\b[A-Za-z]:\\[^\s'")\]]+/g, '[path hidden]');
    out = out.replace(/\b(?:Documents|Desktop|Downloads)\/[^\s'")\]]+/g, '[path hidden]');
    out = out.replace(/https?:\/\/\S+/gi, '[url hidden]');
    out = out.replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g, '[ip hidden]');
    out = out.replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[hidden]');
    return out;
  }

  // Big clean caption line: redacted, whitespace-collapsed, generous
  // limit so full short exchanges stay readable in a vertical crop.
  function captionForShowcase(role, text, max) {
    const limit = Math.max(40, Number.isFinite(max) ? max : 220);
    const clean = redactForShowcase(text).replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const clipped = clean.length > limit ? clean.slice(0, limit - 1).trimEnd() + '…' : clean;
    return (role === 'user' ? 'Leo: ' : 'Jarvis: ') + clipped;
  }

  // ---------- ritual lines + lore (original wording) ----------
  // Playful fiction, consistent with Leo: green-stone mountain temple,
  // and the long road to Mont Blanc. Never presented as fact — the line
  // itself says so, and personality.js carries the same lore.
  const LORE = Object.freeze({
    fictional: true,
    en: 'In my own small fiction, Sir, I live in a temple of green stone on a mountain ridge above a misty valley — the long road to Mont Blanc on one side, Galway weather on the other. Entirely invented, but the lights are always on for you.',
    pt: 'Na minha pequena ficção, senhor, vivo num templo de pedra verde numa crista de montanha sobre um vale de névoa — a longa estrada para o Mont Blanc de um lado, o tempo de Galway do outro. Tudo inventado, mas as luzes estão sempre acesas para si.'
  });
  function loreLine(lang, formal) {
    if (formal === false)
      return lang === 'pt'
        ? LORE.pt.replace(', senhor,', ', Leo,')
        : LORE.en.replace(', Sir,', ', Leo,');
    return lang === 'pt' ? LORE.pt : LORE.en;
  }
  function greetingForHour(hour, lang) {
    if (lang === 'pt') return hour < 12 ? 'Bom dia' : hour < 19 ? 'Boa tarde' : 'Boa noite';
    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  }
  function wakeLine(now, lang, formal) {
    const who = address(lang, formal);
    const greet = greetingForHour((now || new Date()).getHours(), lang);
    return lang === 'pt'
      ? 'A levantar-me, ' + who + '. ' + greet + '. O que precisa, ' + who + '?'
      : 'Rising now, ' + who + '. ' + greet + '. What do you need, ' + who + '?';
  }
  function goodNightLine(lang, formal) {
    const who = address(lang, formal);
    return lang === 'pt'
      ? 'Boa noite, ' + who + '. Baixo as lâmpadas do templo e fico de vigia sobre a estrada da montanha. Descanse bem — amanhã subimos outra vez.'
      : 'Good night, ' + who + '. I will dim the temple lamps and keep watch over the mountain road. Rest well — tomorrow we climb again.';
  }

  // ---------- guided demo script (60-90s, EN + PT) ----------
  // Teleprompter data, not fake auto-play: Leo says each line for real,
  // Jarvis really runs the command, and `expected` is guidance only —
  // real replies (counts, checks) always come from real data.
  const DEMO_SCRIPT = Object.freeze({
    en: Object.freeze([
      { id: 'hook', seconds: 6, action: 'none',
        leo: '(To camera, before touching anything) I built my own Jarvis. Watch.',
        expected: 'Nothing yet — hook first, face to camera, then turn to the screen.',
        note: 'Hook in the first 2 seconds. Record vertical or crop with the 9:16 guide on.' },
      { id: 'wake', seconds: 10, action: 'wake',
        leo: 'Rise, Jarvis.',
        expected: 'Particle figure rises over the dark-green mountain temple: “Rising now, Sir. Good evening. What do you need, Sir?” (greeting follows the time of day)',
        note: 'Real ritual command — typed or classic Talk. Pause a beat after it lands.' },
      { id: 'system-check', seconds: 12, action: 'system-check',
        leo: 'Jarvis, system check.',
        expected: 'Real checklist panel + spoken summary. Counts are the real checks; “all clear” only if every check passes.',
        note: 'In showcase the vault path is redacted on screen. Check the panel once off-camera first.' },
      { id: 'agents', seconds: 12, action: 'agents',
        leo: 'Jarvis, walk me through all of my agents.',
        expected: 'Agent nodes appear and Jarvis introduces each by name and role, honest status (ready / needs your OK), plus today’s scheduled-jobs timeline.',
        note: 'Honest roster only — never claim agents are live-working if they are not.' },
            { id: 'watchtower', seconds: 12, action: 'watchtower',
        leo: 'Jarvis, what have you noticed?',
        expected: 'Watchtower operation view: Calendar / Tasks / Inbox / Memory / Conflicts / next-step approval cards, counts only on camera — details stay hidden in showcase, and approval cards are local only.',
        note: 'Real vault data (Memory/briefing.md + Memory/agents.md) or an honest “not connected” — never staged. Do not approve a card on camera; approving only records the decision in the app.' },
      { id: 'briefing-teaser', seconds: 12, action: 'briefing-teaser',
        leo: 'Jarvis, what happens tomorrow morning?',
        expected: 'Jarvis explains the morning briefing ritual (greeting, honest improvements count, agenda/health/inbox from the vault note) without reading personal data aloud.',
        note: 'Do NOT run the real briefing on camera unless you have checked Memory/briefing.md first — it can contain personal data. This teaser question is the safe version.' },
      { id: 'lore', seconds: 12, action: 'lore',
        leo: 'Jarvis, where do you live?',
        expected: 'The green-stone temple on the mountain ridge line — playful fiction, labelled as invented in the line itself.',
        note: 'Personality beat. Let it land; do not explain the joke.' },
      { id: 'closing', seconds: 10, action: 'goodnight',
        leo: 'Good night, Jarvis.',
        expected: 'Closing line + the scene dims: “Good night, Sir. I will dim the temple lamps…”',
        note: 'Hold the dimmed shot 2 seconds, then CTA to camera: “Follow for day two of building Jarvis.” Nothing publishes without Leo.' }
    ]),
    pt: Object.freeze([
      { id: 'hook', seconds: 6, action: 'none',
        leo: '(Para a câmara, antes de tocar em nada) Eu construí o meu próprio Jarvis. Vejam.',
        expected: 'Ainda nada — primeiro o hook, cara para a câmara, depois virar para o ecrã.',
        note: 'Hook nos primeiros 2 segundos. Grava na vertical ou corta com a guia 9:16 ligada.' },
      { id: 'wake', seconds: 10, action: 'wake',
        leo: 'Acorda, Jarvis.',
        expected: 'A figura de partículas levanta-se sobre o templo verde da montanha: “A levantar-me, senhor. Boa noite. O que precisa, senhor?” (a saudação segue a hora do dia)',
        note: 'Comando ritual real — escrito ou Talk clássico. Faz uma pausa depois da resposta.' },
      { id: 'system-check', seconds: 12, action: 'system-check',
        leo: 'Jarvis, verificação do sistema.',
        expected: 'Painel real de verificações + resumo falado. As contagens são as verificações reais; “tudo certo” só se tudo passar.',
        note: 'No modo cinema o caminho do cofre fica escondido no ecrã. Vê o painel uma vez fora de câmara primeiro.' },
      { id: 'agents', seconds: 12, action: 'agents',
        leo: 'Jarvis, apresenta-me todos os agentes.',
        expected: 'Os nós dos agentes aparecem e o Jarvis apresenta cada um pelo nome e função, estado honesto (ready / precisa do teu OK), mais a linha do tempo das tarefas de hoje.',
        note: 'Roster honesto apenas — nunca dizer que agentes estão a trabalhar ao vivo se não estão.' },
            { id: 'watchtower', seconds: 12, action: 'watchtower',
        leo: 'Jarvis, o que você percebeu?',
        expected: 'Torre de vigia: Calendário / Tarefas / Caixa de entrada / Memória / Conflitos / cartões de aprovação dos próximos passos, só contagens em câmara — os detalhes ficam escondidos no modo cinema e os cartões são só locais.',
        note: 'Dados reais do cofre (Memory/briefing.md + Memory/agents.md) ou um honesto “ainda não ligado” — nunca encenado. Não aproves um cartão em câmara; aprovar só regista a decisão na app.' },
      { id: 'briefing-teaser', seconds: 12, action: 'briefing-teaser',
        leo: 'Jarvis, o que acontece amanhã de manhã?',
        expected: 'O Jarvis explica o ritual do briefing da manhã (saudação, contagem honesta de melhorias, agenda/saúde/inbox da nota do cofre) sem ler dados pessoais em voz alta.',
        note: 'NÃO corras o briefing real em câmara sem veres primeiro o Memory/briefing.md — pode ter dados pessoais. Esta pergunta teaser é a versão segura.' },
      { id: 'lore', seconds: 12, action: 'lore',
        leo: 'Jarvis, onde vives?',
        expected: 'A linha do templo de pedra verde na crista da montanha — ficção divertida, assumida como inventada na própria frase.',
        note: 'Momento de personalidade. Deixa a frase pousar; não expliques a piada.' },
      { id: 'closing', seconds: 10, action: 'goodnight',
        leo: 'Boa noite, Jarvis.',
        expected: 'Frase de fecho + a cena escurece: “Boa noite, senhor. Baixo as lâmpadas do templo…”',
        note: 'Segura o plano escurecido 2 segundos, depois CTA para a câmara: “Segue para o dia dois a construir o Jarvis.” Nada é publicado sem o Leo.' }
    ])
  });
  function demoTotalSeconds(lang) {
    return DEMO_SCRIPT[lang === 'pt' ? 'pt' : 'en']
      .reduce((sum, step) => sum + step.seconds, 0);
  }
  function demoStep(lang, index) {
    const steps = DEMO_SCRIPT[lang === 'pt' ? 'pt' : 'en'];
    const i = Math.max(0, Math.min(steps.length - 1, index | 0));
    return Object.assign({ index: i, total: steps.length }, steps[i]);
  }
  // Markdown twin of the script (SHOWCASE-SCRIPT.md is generated from
  // this, and a test keeps the file and the data in sync).
  function demoScriptMarkdown() {
    const lines = [
      '# Jarvis showcase demo script (60–90 seconds)',
      '',
      'Guided teleprompter, not fake auto-play: Leo says each line for real,',
      'Jarvis really runs the command, and the expected reply is guidance only.',
      'Counts and checks always come from real data — never staged numbers.',
      'Open it in the app: **Showcase** chip → **Demo script**, or say/type',
      '`demo script` / `roteiro de demonstração`. Next/previous with the',
      'teleprompter buttons or `next line` / `próxima linha`.',
      'Nothing publishes without Leo\'s explicit approval.',
      ''
    ];
    for (const lang of ['en', 'pt']) {
      lines.push('## ' + (lang === 'en' ? 'English' : 'Português') +
        ' (~' + demoTotalSeconds(lang) + 's)', '');
      DEMO_SCRIPT[lang].forEach((step, i) => {
        lines.push((i + 1) + '. **Leo:** ' + step.leo + '  ',
          '   **Jarvis (expected):** ' + step.expected + '  ',
          '   *Note:* ' + step.note + ' (~' + step.seconds + 's)', '');
      });
    }
    return lines.join('\n');
  }

  const api = {
    stripAccents, norm, address, looksPortuguese, detectCommand,
    INITIAL_STATE, reduce, statusLabel,
    HIDDEN_IN_SHOWCASE, panelVisibleInShowcase,
    redactForShowcase, captionForShowcase,
    LORE, loreLine, greetingForHour, wakeLine, goodNightLine,
    DEMO_SCRIPT, demoTotalSeconds, demoStep, demoScriptMarkdown
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisShowcase = api;
})(typeof window !== 'undefined' ? window : globalThis);
