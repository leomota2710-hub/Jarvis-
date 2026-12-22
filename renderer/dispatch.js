// Jarvis agent dispatch (v0.25, Leo 2026-12-22: "Jarvis must
// actually control agents — send video, Editor edits").
// Pure logic, renderer + Node: roster, dispatch parsing EN/PT,
// vault task-queue entries, agent work prompts, heavy-job routing.
// Honesty: a task is only "done" when a work product was actually
// produced and saved; heavy jobs (real video render, publishing,
// sending, booking, buying, building code) go to the Muse handoff
// queue in Memory/tasks.md, never faked in-app.
(function (global) {
  'use strict';

  const AGENTS = [
    { name: 'Chief of Staff', aliases: ['chief of staff', 'chief', 'chefe de gabinete'],
      role: 'coordinates the team and Leo priorities',
      work: 'a short plan: goal, steps in order, who does what, first small step' },
    { name: 'Scout', aliases: ['scout', 'pesquisador'],
      role: 'research with real sources',
      work: 'a research brief: answer first, key facts, what it means for Leo' },
    { name: 'Builder', aliases: ['builder', 'construtor'],
      role: 'builds Jarvis features (via Muse, Senior Dev reviewed)',
      work: 'a build spec for Muse: goal, scope, acceptance checks', heavy: true },
    { name: 'Senior Dev', aliases: ['senior dev', 'senior', 'revisor'],
      role: 'reviews every line of code before Leo',
      work: 'a review checklist and risks for the named change', heavy: true },
    { name: 'Editor', aliases: ['editor', 'montador'],
      role: 'video editing: hook text, word captions, B-roll',
      work: 'an edit plan: hook line, caption script, B-roll list, cuts, export settings' },
    { name: 'Designer', aliases: ['designer', 'design'],
      role: 'brand, thumbnails, visual direction',
      work: 'a design brief: concept, layout, colours, exact text, thumbnail variants' },
    { name: 'Director', aliases: ['director', 'diretor'],
      role: 'showcase and filming direction',
      work: 'a shot plan: scenes, framing, lines, timing' },
    { name: 'Cinematographer', aliases: ['cinematographer', 'camera', 'câmara', 'camara'],
      role: 'camera framing and light',
      work: 'a camera plan: framing, light, settings, movement' },
    { name: 'Sound Designer', aliases: ['sound designer', 'sound', 'som'],
      role: 'sound and music for videos',
      work: 'a sound plan: music mood, effects, levels, where silence works' },
    { name: 'Scriptwriter', aliases: ['scriptwriter', 'writer', 'guionista'],
      role: 'channel scripts, hooks first',
      work: 'a script: hook first line, body beats, closing line, caption text' },
    { name: 'Roteirista', aliases: ['roteirista'],
      role: 'Portuguese scripts',
      work: 'um roteiro em português: gancho, corpo, fecho, legenda' },
    { name: 'Publisher', aliases: ['publisher', 'publicador'],
      role: 'publishing, only with Leo explicit yes',
      work: 'a publish checklist and draft caption — never publishes itself', needsOk: true },
    { name: 'Inbox', aliases: ['inbox', 'email', 'emails'],
      role: 'email triage, deletions only with Leo approval',
      work: 'a triage plan: what matters, what can wait, draft replies', needsOk: true },
    { name: 'Training', aliases: ['training', 'treino', 'coach', 'treinador'],
      role: 'Garmin + Infinity coach plan verdict',
      work: 'a training note grounded in the coach plan and recovery; coach is authority' }
  ];
  const byAlias = new Map();
  for (const a of AGENTS) for (const al of a.aliases) byAlias.set(al, a);
  byAlias.set('training agent', AGENTS[13]);

  function fold(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }
  function clean(s, max) {
    return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, max || 500);
  }

  // Heavy = needs Muse hands / real render / external action.
  // In-app brain produces the plan/brief; the heavy execution is
  // queued for Muse via Memory/tasks.md, honestly labelled.
  function isHeavy(agent, task) {
    if (agent && agent.heavy) return true;
    if (agent && agent.name === 'Editor' && /\b(video|vídeo|edit|monta|render|export)\b/i.test(fold(task))) return true;
    return /\b(render|export|edit (this|my|the) video|monta (este|o meu|o) video|publish|publica|post|upload|send|envia|book|reserva|buy|compra|build|implement|code|codigo|delete|remove|message|pay|cancel|transfer|call|email|apaga|apagar|deleta|deletar|paga|pagar|cancela|cancelar|transfere|transferir|remover|liga|ligar|mensagem|publicar|enviar|reservar|comprar|renderizar|exportar|postar)\b/i
      .test(fold(task));
  }

  // Parse Leo dispatch phrasing EN/PT. Anchored: an explicit assign
  // verb, or "Agent, task", or "send/give X to Agent". Ordinary
  // chat mentioning an agent returns null.
  function parseDispatch(text) {
    const raw = String(text || '').trim()
      .replace(/^(hey\s+)?jarvis[,:]?\s+/i, '');
    if (!raw || raw.length > 600) return null;
    const pt = /\b(atribui|atribuir|manda|envia|da|dá|pede|tarefa|para o|para a|edita|monta|escreve|faz)\b/i.test(raw) &&
      !/\b(assign|send|give|ask|task)\b/i.test(raw);
    const lang = pt ? 'pt' : 'en';
    let m;
    const agentOf = (name) => byAlias.get(fold(name)) || null;
    // "assign/give/send/delegate to Editor: task" / "atribui ao Editor: tarefa"
    if ((m = raw.match(/^(?:assign|delegate|give|send|hand|atribui|atribuir|delega|manda|envia|d[aá])\s+(?:this\s+|it\s+|isto\s+)?(?:to\s+|ao\s+|a\s+|para\s+(?:o\s+|a\s+)?)([a-zà-ÿ ]{3,24}?)\s*[:,-]\s*(.+)$/i))) {
      const a = agentOf(m[1]); const task = clean(m[2]);
      if (a && task.length >= 3) return mk(a, task, lang);
    }
    // "ask Editor to task" / "pede ao Editor para tarefa"
    if ((m = raw.match(/^(?:ask|pede|pedir)\s+(?:ao\s+|a\s+|para\s+(?:o\s+|a\s+)?)?([a-zà-ÿ ]{3,24}?)\s+(?:to|para|que)\s+(.+)$/i))) {
      const a = agentOf(m[1]); const task = clean(m[2]);
      if (a && task.length >= 3) return mk(a, task, lang);
    }
    // "Editor: task" / "Editor, task" — full agent names only and
    // an imperative task, so ordinary chat ("Training, I did legs",
    // "Email: from William", "Sound: the mic is broken") stays chat.
    if ((m = raw.match(/^([a-zà-ÿ ]{3,24}?)\s*[:,]\s*(.+)$/i))) {
      const FULL = ['chief of staff','scout','builder','senior dev','editor',
        'designer','director','cinematographer','sound designer',
        'scriptwriter','roteirista','publisher','inbox','training'];
      const task = clean(m[2]);
      const imperative = /^(edit|write|make|create|research|design|plan|draft|check|review|build|monta|edita|escreve|faz|cria|pesquisa|desenha|planeia|revê|reve|verifica|prepara|give|tell|find|look|prepare|suggest|improve|fix|cut|add|start|do|delete|pay|send|publish|post|book|buy|apaga|paga|publica)\b/i
        .test(task);
      if (FULL.includes(fold(m[1])) && imperative && task.length >= 3) {
        const a = agentOf(m[1]); if (a) return mk(a, task, lang);
      }
    }
    // "send this video to Editor" / "manda este vídeo para o Editor"
    if ((m = raw.match(/^(?:send|give|manda|envia|d[aá])\s+(.+?)\s+(?:to|para\s+(?:o\s+|a\s+)?|ao\s+)([a-zà-ÿ ]{3,24})$/i))) {
      const a = agentOf(m[2]); const task = clean(m[1]);
      if (a && task.length >= 3) return mk(a, task, lang);
    }
    return null;
  }
  function mk(agent, task, lang) {
    return { type: 'agent-task', agent: agent.name, task,
      heavy: isHeavy(agent, task), needsOk: !!agent.needsOk, lang };
  }

  // One queue line for Memory/tasks.md. Status words are the
  // contract Muse reads: [queued] [working] [done] [handoff].
  function taskEntry(agentName, task, status, dateISO, note) {
    // 'Muse' is the bridge addressee (v0.26), not a roster agent:
    // direct Muse requests queue as "- [handoff] Muse: task".
    const a = AGENTS.find(x => x.name === agentName) ||
      (agentName === 'Muse' ? { name: 'Muse' } : null);
    if (!a) return null;
    const t = clean(task, 400);
    if (t.length < 3) return null;
    const st = ['queued', 'working', 'done', 'handoff', 'needs-ok'].includes(status)
      ? status : 'queued';
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || '')) ? dateISO : '';
    const n = clean(note, 200);
    return '- [' + st + '] ' + a.name + ': ' + t +
      (d ? ' (' + d + ')' : '') + (n ? ' — ' + n : '') + '\n';
  }
  function parseTasks(text) {
    const out = [];
    for (const line of String(text || '').split('\n')) {
      const m = line.match(/^-\s*\[(queued|working|done|handoff|needs-ok)\]\s*([^:]{2,30}):\s*(.+)$/i);
      if (m) out.push({ status: m[1].toLowerCase(), agent: m[2].trim(),
        task: m[3].trim().slice(0, 400) });
    }
    return out.slice(-100);
  }

  // Brain prompt for the agent work product. The brain IS the
  // agent for this job; output is saved to the vault verbatim.
  function agentPrompt(agentName, task, lang) {
    const a = AGENTS.find(x => x.name === agentName);
    if (!a) return null;
    const pt = lang === 'pt';
    const t = clean(task, 500);
    if (pt) return 'És o ' + a.name + ' da equipe do Leo (' + a.role + '). ' +
      'O Leo atribuiu-te esta tarefa: ' + t + '\n' +
      'Produz o trabalho, não um plano sobre o trabalho: ' + a.work + '.\n' +
      'Natural e direto, como o Jarvis do Leo; liga aos objetivos dele só onde encaixar (canal de dinheiro, Mont Blanc setembro 2027, vídeos a começar em cerca de uma semana). ' +
      'Nunca afirmes que publicaste, enviaste, reservaste, compraste, apagaste, pagaste, cancelaste, mandaste mensagem ou renderizaste algo — isso precisa do OK dele e das mãos do Muse. ' +
      'Se faltar informação, entrega o melhor possível e diz no fim, numa linha, o que precisas dele. Responde em português.';
    return 'You are Leo\'s ' + a.name + ' (' + a.role + '). ' +
      'Leo assigned you this task: ' + t + '\n' +
      'Produce the work itself, not a plan about the work: ' + a.work + '.\n' +
      'Natural and direct, like Leo\'s Jarvis; connect to his goals only where it genuinely fits (money channel, Mont Blanc September 2027, videos starting in about a week). ' +
      'Never claim you published, sent, booked, bought, deleted, paid, cancelled, messaged or rendered anything — that needs his OK and Muse hands. ' +
      'If information is missing, deliver the best possible and end with one line on what you need from him. Answer in English.';
  }

  const api = { AGENTS, parseDispatch, taskEntry, parseTasks, agentPrompt, isHeavy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisDispatch = api;
})(typeof window !== 'undefined' ? window : globalThis);
