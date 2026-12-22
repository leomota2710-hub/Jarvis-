// Jarvis Agent Office: pure logic for the virtual-office view Leo
// asked for after the Infinibot reel (multi-model agent team, office
// map, Kanban, reviewer-before-done). No DOM, no network, no
// personal data in code.
//
// Honesty rules (same as rituals.js/watchtower.js/council.js):
// - The office is a MAP of Leo's real agent roster (Muse chat
//   subagents + scheduled jobs), not live telemetry. Statuses come
//   only from Memory/agents.md in the vault; without a report an
//   agent is "ready", never shown working.
// - Brain routing shows which brains have a key in Settings (names
//   only, never key values) and which job each is best at. A brain
//   without a key is labelled not connected — never implied live.
// - A team mission is a PLAN split into research/build/design/
//   review/approve. Nothing runs from this panel: Leo approves and
//   the work happens via Muse chat, Senior Dev review included.
// - Showcase mode strips vault last-reports (personal specifics);
//   names, rooms and status counts are safe on camera. A mission
//   goal is personal too: showcaseUserCaption/showcaseAckCaption
//   keep Leo's command line and the realtime ack off camera.
// Works in renderer (window.JarvisOffice) and Node (tests).
(function (global) {
  'use strict';

  const Rituals = (typeof module !== 'undefined' && module.exports)
    ? require('./rituals.js') : global.JarvisRituals;
  const Showcase = (typeof module !== 'undefined' && module.exports)
    ? require('./showcase.js') : global.JarvisShowcase;

  function norm(s) { return Rituals.norm(s); }
  function address(lang, formal) { return Rituals.address(lang, formal); }
  function safeLine(text) {
    // Fail closed: if the redactor failed to load, never fall back
    // to raw user/vault text on screen.
    return Showcase ? Showcase.redactForShowcase(text) : '[hidden]';
  }

  // ---------- roster: rooms of the virtual office ----------
  const ROOMS = [
    { id: 'research', name: 'Research', namePt: 'Pesquisa' },
    { id: 'build', name: 'Build', namePt: 'Construção' },
    { id: 'review', name: 'Review', namePt: 'Revisão' },
    { id: 'studio', name: 'Studio', namePt: 'Estúdio' },
    { id: 'operations', name: 'Operations', namePt: 'Operações' }
  ];
  const AGENTS = [
    { id: 'chief-of-staff', name: 'Chief of Staff', room: 'operations', status: 'ready',
      role: 'Coordinates the team and the day',
      rolePt: 'Coordena a equipe e o dia' },
    { id: 'scout', name: 'Scout', room: 'research', status: 'ready',
      role: 'Researches GitHub, Instagram and the web',
      rolePt: 'Pesquisa GitHub, Instagram e a web' },
    { id: 'builder', name: 'Builder', room: 'build', status: 'ready',
      role: 'Builds what the scouts find',
      rolePt: 'Constrói o que os scouts encontram' },
    { id: 'senior-dev', name: 'Senior Dev', room: 'review', status: 'ready',
      role: 'Reviews every line before GitHub',
      rolePt: 'Revê cada linha antes do GitHub' },
    { id: 'editor', name: 'Editor', room: 'studio', status: 'ready',
      role: 'Cuts videos: hook, captions, B-roll',
      rolePt: 'Edita vídeos: hook, legendas, B-roll' },
    { id: 'designer', name: 'Designer', room: 'studio', status: 'ready',
      role: 'HUD, thumbnails, channel identity',
      rolePt: 'HUD, thumbnails, identidade do canal' },
    { id: 'director', name: 'Director', room: 'studio', status: 'ready',
      role: 'Video direction, hook and pacing',
      rolePt: 'Direção de vídeo, hook e ritmo' },
    { id: 'cinematographer', name: 'Cinematographer', room: 'studio', status: 'ready',
      role: 'Screen recording and framing',
      rolePt: 'Gravação de ecrã e enquadramento' },
    { id: 'sound-designer', name: 'Sound Designer', room: 'studio', status: 'ready',
      role: 'Voice, mic and music levels',
      rolePt: 'Voz, microfone e níveis de música' },
    { id: 'scriptwriter', name: 'Scriptwriter', room: 'studio', status: 'ready',
      role: 'Demo scripts and closing lines',
      rolePt: 'Roteiros de demonstração e frases finais' },
    { id: 'roteirista', name: 'Roteirista', room: 'studio', status: 'ready',
      role: 'Portuguese scripts for the channel',
      rolePt: 'Roteiros em português para o canal' },
    { id: 'publisher', name: 'Publisher', room: 'operations', status: 'needs-ok',
      role: 'Posts only with your explicit OK',
      rolePt: 'Publica só com o teu OK explícito' },
    { id: 'inbox', name: 'Inbox', room: 'operations', status: 'needs-ok',
      role: 'Triages email; deleting needs your OK',
      rolePt: 'Triagem de email; apagar precisa do teu OK' },
    { id: 'training', name: 'Training', room: 'operations', status: 'ready',
      role: 'In-app agent: Garmin + coach plan verdict',
      rolePt: 'Agente na app: veredito Garmin + plano do treinador' }
  ];

  // Brain routing: which job each brain is best at. Availability is
  // passed in as booleans (key present) — values never enter here.
  const BRAINS = [
    { id: 'muse', name: 'Muse', job: 'Coordination, memory, agents',
      jobPt: 'Coordenação, memória, agentes' },
    { id: 'claude', name: 'Claude', job: 'Writing, planning, review',
      jobPt: 'Escrita, planeamento, revisão' },
    { id: 'openai', name: 'ChatGPT', job: 'Research, voice, everyday tasks',
      jobPt: 'Pesquisa, voz, tarefas do dia a dia' }
  ];

  // ---------- command detection (EN + PT, anchored) ----------
  // {type:'office', lang} or {type:'mission', lang, goal|null}.
  // Anchored so "the office is closed" / "a missão foi cumprida"
  // stay ordinary chat. Voice transcripts add trailing punctuation
  // and politeness ("agent office.", "mostra a equipe, por favor.")
  // — stripped before the anchored office test and off mission goals.
  // A mission needs EXPLICIT syntax: the bare command (Jarvis asks
  // for the goal), a colon/dash separator, or give/assign + to/para.
  // "team mission accomplished, well done" is praise, not a mission.
  const GOAL_STOPWORDS = /^(later|tomorrow|please|now|today|depois|amanh[aã]|por favor|agora|hoje)$/i;
  function stripPoliteness(s) {
    let out = String(s || '').trim();
    for (;;) {
      const next = out
        .replace(/[.!?…]+$/, '')
        .replace(/\s*[:\-—]+$/, '')
        .replace(/[, ]+(please|por favor)$/i, '')
        .replace(/[, ]+jarvis$/i, '')
        .trim();
      if (next === out) return out;
      out = next;
    }
  }
  function cleanGoal(raw) {
    const goal = stripPoliteness(raw);
    if (!goal || GOAL_STOPWORDS.test(goal)) return null;
    return goal;
  }
  function detectCommand(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const bare = raw
      .replace(/^(?:hey\s+|ol[aá]\s+|oi\s+)?jarvis[,:]?\s+/i, '')
      .replace(/^(?:please|por favor)[,:]?\s+/i, '')
      .trim();
    let m;
    // Mission first (it carries a goal). Separator required when a
    // goal follows; bare command alone asks for the goal.
    if ((m = bare.match(/^(?:team\s+mission|mission\s+for\s+the\s+team)\s*[:\-—]\s*(.+)$/i)))
      return { type: 'mission', lang: 'en', goal: cleanGoal(m[1]) };
    if ((m = bare.match(/^(?:give\s+the\s+team\s+a\s+mission|assign\s+the\s+team)(?:\s*[:\-—]\s*|\s+to\s+)(.+)$/i)))
      return { type: 'mission', lang: 'en', goal: cleanGoal(m[1]) };
    if ((m = bare.match(/^(?:miss[aã]o\s+da\s+equipe|miss[aã]o\s+para\s+a\s+equipe)\s*[:\-—]\s*(.+)$/i)))
      return { type: 'mission', lang: 'pt', goal: cleanGoal(m[1]) };
    if ((m = bare.match(/^(?:d[aá]\s+uma\s+miss[aã]o\s+(?:à|a)\s+equipe)(?:\s*[:\-—]\s*|\s+para\s+)(.+)$/i)))
      return { type: 'mission', lang: 'pt', goal: cleanGoal(m[1]) };
    const polite = stripPoliteness(bare);
    if (/^(?:team\s+mission|mission\s+for\s+the\s+team|give\s+the\s+team\s+a\s+mission|assign\s+the\s+team)$/i.test(polite))
      return { type: 'mission', lang: 'en', goal: null };
    if (/^(?:miss[aã]o\s+da\s+equipe|miss[aã]o\s+para\s+a\s+equipe|d[aá]\s+uma\s+miss[aã]o\s+(?:à|a)\s+equipe)$/i.test(polite))
      return { type: 'mission', lang: 'pt', goal: null };
    // Office view (trailing punctuation/"please" already stripped).
    if (/^(?:agent\s+office|office\s+map|mission\s+board|show\s+(?:me\s+)?the\s+(?:team|office)|team\s+office)$/i.test(polite))
      return { type: 'office', lang: 'en' };
    if (/^(?:escrit[oó]rio\s+dos\s+agentes|mapa\s+do\s+escrit[oó]rio|quadro\s+de\s+miss[oõ]es|mostra(?:-me)?\s+(?:a\s+equipe|o\s+escrit[oó]rio)|equipe\s+no\s+escrit[oó]rio)$/i.test(polite))
      return { type: 'office', lang: 'pt' };
    return null;
  }

  // Showcase captions for a mission turn: Leo's own line carries the
  // goal, and the realtime ack might repeat it — neither may reach
  // the on-camera caption. Counts/labels only, same as the HUD.
  function showcaseUserCaption(lang) {
    return lang === 'pt'
      ? 'Missão da equipe — objetivo fora de câmara'
      : 'Team mission — goal off camera';
  }
  function showcaseAckCaption(lang) {
    return lang === 'pt'
      ? 'Missão planeada — detalhes fora de câmara'
      : 'Mission planned — details off camera';
  }
  // Partial realtime transcripts: suppress the caption as soon as a
  // line STARTS like a mission command, before the goal (or even
  // the colon) has streamed in. Returns 'en'/'pt' or null. Broader
  // than detectCommand on purpose — caption safety, not parsing.
  function missionCaptionLang(text) {
    let bare = String(text || '').trim();
    // Mirror detectCommand's prefix stripping (and allow either
    // order): "please, team mission: <goal>" and "por favor,
    // missão da equipe: <objetivo>" must suppress the caption from
    // the first partial transcript, before the goal streams in.
    for (;;) {
      const next = bare
        .replace(/^(?:hey\s+|ol[aá]\s+|oi\s+)?jarvis[,:]?\s+/i, '')
        .replace(/^(?:please|por favor)[,:]?\s+/i, '')
        .trim();
      if (next === bare) break;
      bare = next;
    }
    if (/^(?:team\s+mission|mission\s+for\s+the\s+team|give\s+the\s+team\s+a\s+mission|assign\s+the\s+team)\b/i.test(bare))
      return 'en';
    if (/^(?:miss[aã]o\s+da\s+equipe|miss[aã]o\s+para\s+a\s+equipe|d[aá]\s+uma\s+miss[aã]o\s+(?:à|a)\s+equipe)\b/i.test(bare))
      return 'pt';
    return null;
  }

  // ---------- vault reports (Memory/agents.md) ----------
  // Lines like "- Scout: [working] checking repos (2026-12-21)".
  function parseReports(text) {
    const reports = {};
    if (!text) return reports;
    for (const rawLine of String(text).split(/\r?\n/)) {
      const m = rawLine.trim().replace(/^[-*+]\s+/, '')
        .match(/^([A-Za-z][A-Za-z -]{1,24}?)\s*:\s*(?:\[(ready|working|needs[ -]?ok|done)\]\s*)?(.+)$/i);
      if (!m) continue;
      const agent = AGENTS.find(a =>
        norm(a.name) === norm(m[1]) ||
        a.id === norm(m[1]).replace(/\s+/g, '-'));
      if (!agent) continue;
      let status = m[2] ? norm(m[2]).replace(/\s+/, '-') : null;
      if (status === 'done') status = 'ready';
      reports[agent.id] = { status, report: m[3].trim() };
    }
    return reports;
  }

  // ---------- compose the office view ----------
  function composeOffice(opts) {
    const o = opts || {};
    const pt = o.lang === 'pt';
    const reports = parseReports(o.reportsText || '');
    const agents = AGENTS.map(a => {
      const r = reports[a.id];
      return {
        id: a.id, name: a.name, room: a.room,
        role: pt ? a.rolePt : a.role,
        // Approval-gated agents (Publisher/Inbox) stay needs-ok: a
        // vault [ready]/[working] report never lifts Leo's gate.
        status: a.status === 'needs-ok' ? 'needs-ok'
          : ((r && r.status) || a.status),
        // Vault reports can carry personal specifics: never on camera.
        lastReport: (!o.showcase && r) ? safeLine(r.report) : null
      };
    });
    const rooms = ROOMS.map(room => ({
      id: room.id,
      name: pt ? room.namePt : room.name,
      agents: agents.filter(a => a.room === room.id)
    })).filter(room => room.agents.length);
    const kanban = {
      ready: agents.filter(a => a.status === 'ready'),
      working: agents.filter(a => a.status === 'working'),
      needsOk: agents.filter(a => a.status === 'needs-ok')
    };
    const brains = BRAINS.map(b => ({
      id: b.id, name: b.name,
      job: pt ? b.jobPt : b.job,
      connected: !!(o.brains && o.brains[b.id])
    }));
    return {
      rooms, kanban, brains,
      counts: {
        agents: agents.length,
        working: kanban.working.length,
        needsOk: kanban.needsOk.length,
        brainsConnected: brains.filter(b => b.connected).length
      },
      honesty: pt
        ? 'Mapa honesto: estes agentes correm via chat do Muse e tarefas agendadas. O estado vem do cofre (Memory/agents.md); sem relatório, ninguém aparece a trabalhar. Nada é publicado, enviado ou comprado sem o teu OK.'
        : 'Honest map: these agents run via Muse chat and scheduled jobs. Status comes from the vault (Memory/agents.md); with no report, nobody is shown working. Nothing is published, sent or bought without your OK.'
    };
  }

  function officeSummary(view, lang, formal) {
    const who = address(lang, formal);
    const c = view.counts;
    if (lang === 'pt') {
      return 'Escritório aberto, ' + who + '. ' + c.agents + ' agentes em ' +
        view.rooms.length + ' salas; ' + c.working + ' a trabalhar segundo o cofre, ' +
        c.needsOk + ' esperam sempre pelo teu OK. ' + c.brainsConnected +
        ' de 3 cérebros com chave nas Definições (chave presente, não é um teste de ligação ao vivo).';
    }
    return 'Office open, ' + who + '. ' + c.agents + ' agents across ' +
      view.rooms.length + ' rooms; ' + c.working + ' working per the vault, ' +
      c.needsOk + ' always wait for your OK. ' + c.brainsConnected +
      ' of 3 brains have a key in Settings (key present, not a live connection test).';
  }

  // ---------- team mission plan ----------
  // Splits one goal into research/build/design/review/approve with
  // the brain best at each job. A plan only — execution needs Leo's
  // approval and happens via Muse chat with Senior Dev review.
  // Word boundaries so "channeling"/"canalização" don't add a
  // Designer step; plurals listed explicitly.
  const VISUAL_WORDS = /\b(videos?|v[ií]deos?|designs?|thumbnails?|hud|interfaces?|visual|channels?|canais|canal|instagram|youtube|reels?|logos?|brands?)\b/i;
  function missionPlan(goal, lang, brains) {
    const pt = lang === 'pt';
    const has = id => !!(brains && brains[id]);
    // Preferred brain first, then ANY other connected brain — with
    // only Claude or only ChatGPT keyed, every step still routes to
    // that brain instead of claiming none is connected.
    const brainFor = (preferred) => {
      const chain = [preferred, 'muse', 'claude', 'openai']
        .filter((id, i, all) => all.indexOf(id) === i);
      for (const id of chain)
        if (has(id)) return BRAINS.find(b => b.id === id).name;
      return pt ? 'sem cérebro ligado' : 'no brain connected';
    };
    const steps = [
      { id: 'research', agent: 'Scout', brain: brainFor('openai'),
        title: pt ? 'Pesquisar' : 'Research',
        detail: pt ? 'Fontes reais primeiro; nada inventado.'
                   : 'Real sources first; nothing invented.' },
      { id: 'build', agent: 'Builder', brain: brainFor('claude'),
        title: pt ? 'Construir' : 'Build',
        detail: pt ? 'A menor versão que funciona, com testes.'
                   : 'The smallest version that works, with tests.' }
    ];
    if (VISUAL_WORDS.test(String(goal || ''))) {
      steps.push({ id: 'design', agent: 'Designer', brain: brainFor('claude'),
        title: pt ? 'Desenhar' : 'Design',
        detail: pt ? 'Identidade visual e imersão, sem prova falsa.'
                   : 'Visual identity and immersion, no fake proof.' });
    }
    steps.push(
      { id: 'review', agent: 'Senior Dev', brain: brainFor('claude'),
        title: pt ? 'Rever' : 'Review',
        detail: pt ? 'Cada linha revista antes de ser dado como feito.'
                   : 'Every line reviewed before anything is called done.' },
      { id: 'approve', agent: pt ? 'Tu' : 'You', brain: '—',
        title: pt ? 'Aprovar' : 'Approve',
        detail: pt ? 'Publicar, enviar ou gastar só com o teu OK.'
                   : 'Publishing, sending or spending only with your OK.' }
    );
    return {
      goal: goal || '',
      steps,
      honesty: pt
        ? 'Isto é um plano, não execução: nada corre a partir deste painel. Aprova e a equipe trabalha via chat do Muse, com revisão do Senior Dev.'
        : 'This is a plan, not execution: nothing runs from this panel. Approve it and the team works via Muse chat, with Senior Dev review.'
    };
  }

  function askGoalLine(lang, formal) {
    const who = address(lang, formal);
    return lang === 'pt'
      ? 'A equipe está reunida, ' + who + ' — mas qual é a missão? Diz-me o objetivo: missão da equipe: o teu objetivo.'
      : 'The team is assembled, ' + who + ' — but what is the mission? Give me the goal: team mission: your goal.';
  }

  function missionSummary(plan, lang, formal, opts) {
    const who = address(lang, formal);
    if (opts && opts.showcase) {
      return lang === 'pt'
        ? 'Missão planeada, ' + who + ': ' + plan.steps.length +
          ' passos, revisão incluída, aprovação final tua.'
        : 'Mission planned, ' + who + ': ' + plan.steps.length +
          ' steps, review included, final approval yours.';
    }
    const chain = plan.steps.map(s => s.title + ' (' + s.agent + ')').join(' → ');
    return lang === 'pt'
      ? 'Missão dividida, ' + who + ': ' + chain + '. ' + plan.honesty
      : 'Mission split, ' + who + ': ' + chain + '. ' + plan.honesty;
  }

  // Rosters are reference data: freeze so no caller can mutate the
  // shared office map for the next render.
  for (const list of [ROOMS, AGENTS, BRAINS]) {
    list.forEach(entry => Object.freeze(entry));
    Object.freeze(list);
  }

  const api = {
    ROOMS, AGENTS, BRAINS, detectCommand, parseReports,
    composeOffice, officeSummary, missionPlan, askGoalLine,
    missionSummary, safeLine,
    showcaseUserCaption, showcaseAckCaption, missionCaptionLang
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisOffice = api;
})(typeof window !== 'undefined' ? window : globalThis);
