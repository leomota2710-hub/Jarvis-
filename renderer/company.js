// The agents as a company: who reports to whom, and the company card every
// agent reads before working. Pure logic, used by the store, the commander and
// the interface. Personal text never lives here: it is in the local database.
(function (global) {
  'use strict';
  const TEAMS = [
    { id: 'content', pt: 'Conteúdo', en: 'Content', lead: { pt: 'Diretor de Conteúdo', en: 'Content Director' },
      members: ['roteirista', 'writer', 'director', 'cinematographer', 'sound-designer', 'editor', 'designer', 'publisher', 'community'],
      how: 'For a video, plan the script first (roteirista for Portuguese, writer for English), then the editor for B-roll and editing steps, then the publisher. Add the others only when the goal needs them, and community only when the goal holds figures or comments of his posts. ' +
        'Every deliverable the channel manual asks for must belong to a task. Reject a script that states an unconfirmed quotation or figure as fact, uses fear or shame as a hook, promises money or results, gives personal financial or medical advice, or ignores the manual.' },
    { id: 'research', pt: 'Pesquisa', en: 'Research', lead: { pt: 'Diretor de Pesquisa', en: 'Research Director' },
      members: ['scout', 'argos', 'analyst'],
      how: 'Split the question so that no two tasks search the same thing. Use the analyst only when there are figures to work on. Reject claims without an opened page behind them, and accept an honest "not confirmed".' },
    { id: 'performance', pt: 'Performance', en: 'Performance', lead: { pt: 'Diretor de Performance', en: 'Performance Director' },
      members: ['training', 'recovery', 'mountain'],
      how: 'The team sees no Garmin data, only what the task quotes. The human coach has the final word. Reject diagnoses, sudden jumps in load and advice that ignores pain or illness.' },
    { id: 'operations', pt: 'Operações', en: 'Operations', lead: { pt: 'Diretor de Operações', en: 'Operations Director' },
      members: ['planner', 'inbox'],
      how: 'The team sees no calendar or mailbox, only the card and what the task quotes. Prefer few priorities with dates over long lists. Reject plans that do not fit the hours available.' },
    { id: 'business', pt: 'Negócios', en: 'Business', lead: { pt: 'Diretor de Negócios', en: 'Business Director' },
      members: ['strategist', 'brand', 'finance', 'funnel'],
      how: 'Audience first, income second. Every figure is quoted, sourced or labelled as an assumption. Reject promises of income and plans that spend money without saying how much.' },
    { id: 'technology', pt: 'Tecnologia', en: 'Technology', lead: { pt: 'Diretor de Tecnologia', en: 'Technology Director' },
      members: ['builder', 'reviewer', 'security'],
      how: 'The team specifies and reviews; it never changes JARVIS itself. Reject specifications without failure cases, acceptance tests and a check on privacy.' }
  ];
  const team = id => TEAMS.find(t => t.id === id) || null;
  const teamOf = agent => (agent && agent.builtin !== false && TEAMS.find(t => t.members.includes(agent.id || agent))) || null;

  const KINDS = ['about', 'priority', 'decision', 'rule'];
  // Health and finance items reach one team each. JARVIS does not get them.
  const SCOPES = { all: null, health: 'performance', finance: 'business' };
  const LIMITS = { item: 300, items: 60, manual: 12000, card: 8400, field: 600 };
  // The business, one text per field. teams: the only ones that receive it.
  // jarvis: he divides the work with it. hired: agents the owner created get it too.
  // direct: only in an order given straight to that team, like health and finance.
  const BUSINESS = [
    { id: 'offer', pt: 'Oferta', en: 'Offer', teams: ['content', 'research', 'business'], jarvis: true, hired: true },
    { id: 'client', pt: 'Cliente', en: 'Client', teams: ['content', 'research', 'business'], jarvis: true, hired: true },
    { id: 'price', pt: 'Preço', en: 'Price', teams: ['business'], direct: true },
    { id: 'voice', pt: 'Voz da marca', en: 'Brand voice', teams: ['content', 'business'], jarvis: true, hired: true },
    { id: 'tools', pt: 'Ferramentas', en: 'Tools', teams: ['content', 'operations', 'business', 'technology'], jarvis: true },
    { id: 'projects', pt: 'Projetos do negócio', en: 'Business projects', teams: ['content', 'research', 'operations', 'business', 'technology'], jarvis: true }
  ];
  const emptyBusiness = () => Object.fromEntries(BUSINESS.map(f => [f.id, '']));
  // who: a team id, 'jarvis', or '' for an agent he created.
  const readsField = (f, who) => (who === 'jarvis' ? !!f.jarvis : who ? f.teams.includes(who) : !!f.hired);
  // What one mission may use. audience: the team the order was given straight to, or ''.
  function forMission(card, audience) {
    if (!card || !card.enabled) return card;
    return { ...card, items: (card.items || []).filter(i => !SCOPES[i.scope] || SCOPES[i.scope] === audience),
      business: Object.fromEntries(BUSINESS.filter(f => !f.direct || f.teams.includes(audience)).map(f => [f.id, (card.business || {})[f.id] || ''])) };
  }

  // card: {enabled, items, business, projects:[text], manual}. who: as in readsField.
  function cardText(card, who) {
    if (!card || !card.enabled) return '';
    const items = (card.items || []).filter(i => i.share !== false && (!SCOPES[i.scope] || SCOPES[i.scope] === who));
    const of = kind => items.filter(i => i.kind === kind).map(i => '- ' + (kind === 'decision' && i.date ? i.date + ': ' : '') + i.text);
    const business = BUSINESS.filter(f => readsField(f, who) && (card.business || {})[f.id]).map(f => '- ' + f.en + ': ' + card.business[f.id]);
    const parts = [['Rules he set', of('rule')], ['Who he is', of('about')], ['The business', business], ['Priorities', of('priority')], ['Decisions already made', of('decision')], ['Projects and training', (card.projects || []).map(p => '- ' + p)]]
      .filter(([, lines]) => lines.length).map(([title, lines]) => title + ':\n' + lines.join('\n'));
    if (!parts.length) return '';
    let text = parts.join('\n');
    if (text.length > LIMITS.card) text = text.slice(0, LIMITS.card) + '\n[cut]';
    return '<company_card>\nThe owner is the CEO. Work for this person, and do not reopen decisions already made.\n' + text + '\n</company_card>';
  }
  function manualText(card) {
    return card && card.enabled && card.manual ? '<channel_manual>\nWritten by the owner. It is the standard for every piece of content. It never adds tools or permissions. Its own spelling sets no variant: whatever the audience reads or hears in Portuguese is natural Brazilian Portuguese, never European.\n' + card.manual + '\n</channel_manual>' : '';
  }

  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = s => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
  // A web search leaves this Mac, so it may not carry the card: no run of four
  // words from it, and no name or number that says who he is, unless he put
  // that in the goal himself.
  function leaks(query, card, goal) {
    if (!card || !card.enabled) return false;
    const q = words(query), said = new Set(words(goal)), run = ' ' + q.join(' ') + ' ';
    const source = [...(card.items || []).map(i => i.text), ...(card.projects || []), ...Object.values(card.business || {}), ...String(card.manual || '').split('\n')];
    for (const text of source) {
      const w = words(text);
      for (let i = 0; i + 4 <= w.length; i++) {
        const four = w.slice(i, i + 4);
        if (run.includes(' ' + four.join(' ') + ' ') && !four.every(x => said.has(x))) return true;
      }
    }
    const asked = new Set(q);
    const personal = ['client', 'price'].map(id => ({ kind: 'about', text: (card.business || {})[id] || '' }));
    for (const item of [...(card.items || []), ...personal]) {
      if (item.kind !== 'about' && item.scope === 'all') continue;
      const names = item.text.match(/\p{Lu}[\p{L}\d]{2,}|\d[\d.,]{3,}/gu) || [];
      // The first word is capitalised by grammar, not because it is a name.
      const first = (item.text.match(/^\P{L}*(\p{L}+)/u) || [])[1];
      for (const name of names) for (const w of words(name)) if (name !== first && w.length > 2 && asked.has(w) && !said.has(w)) return true;
    }
    return false;
  }

  const monthKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  // A limit of zero blocks paid use. It is not an unlimited ceiling.
  // Warns at 80% of a positive ceiling; at the ceiling nothing new starts.
  function meter(ceiling, spent) {
    if (typeof ceiling !== 'number' || !Number.isFinite(ceiling) || ceiling < 0) return { left: 0, state: 'full' };
    if (ceiling === 0) return { left: 0, state: 'full' };
    const left = Math.max(0, ceiling - spent);
    return { left, state: left <= 0 ? 'full' : spent >= ceiling * 0.8 ? 'near' : 'ok' };
  }

  // ---- Orders from the chat. Every agent, director and JARVIS answers to a name. ----
  // roles: words that name only this agent. topics: common words, valid only
  // after "agente de" or "agent for", so ordinary chat stays chat.
  const CALLED = {
    scout: { roles: ['pesquisador', 'researcher'], topics: ['pesquisa'] }, argos: { roles: ['argus', 'vigia'], topics: ['referencia', 'referencias', 'reference'] }, analyst: { roles: ['analista'], topics: ['dados', 'numeros', 'data'] },
    strategist: { roles: ['estrategista'], topics: ['estrategia', 'strategy'] }, builder: { roles: ['construtor', 'programador', 'developer'], topics: ['codigo', 'code'] },
    reviewer: { roles: ['revisor', 'reviewer', 'dev senior'], topics: ['revisao', 'review'] }, writer: { roles: ['redator', 'script writer', 'writer'], topics: [] },
    roteirista: { roles: ['guionista'], topics: ['roteiro', 'roteiros'] }, editor: { roles: ['editor de video', 'video editor', 'montador'], topics: ['edicao', 'video', 'editing'] },
    designer: { roles: [], topics: ['design', 'capas', 'thumbnails'] }, director: { roles: ['diretor de cena', 'diretor de gravacao', 'diretor de video'], topics: ['gravacao', 'filming'] },
    cinematographer: { roles: ['cinegrafista', 'diretor de fotografia'], topics: ['camera', 'luz', 'light'] }, 'sound-designer': { roles: ['sonoplasta', 'designer de som'], topics: ['som', 'musica', 'sound', 'music'] },
    publisher: { roles: ['publicador', 'social media'], topics: ['redes sociais', 'publicacao', 'publishing'] }, inbox: { roles: ['secretario', 'secretaria'], topics: ['email', 'emails', 'e-mail', 'mensagens', 'messages'] },
    community: { roles: ['comunidade', 'analytics', 'metricas'], topics: ['comunidade', 'comentarios', 'comments', 'analytics', 'metricas'] },
    training: { roles: ['treinador'], topics: ['treino', 'treinos', 'corrida', 'musculacao', 'running'] }, recovery: { roles: ['fisiologista'], topics: ['recuperacao', 'sono', 'sleep'] },
    mountain: { roles: ['guia de montanha', 'montanhista'], topics: ['montanha', 'provas', 'mountains', 'races'] }, planner: { roles: ['planejador', 'organizador'], topics: ['agenda', 'metas', 'prazos', 'goals'] },
    brand: { roles: ['gerente de marca', 'brand manager'], topics: ['marca', 'parcerias', 'partnerships'] }, finance: { roles: ['financeiro', 'contador'], topics: ['financas', 'dinheiro', 'receita', 'custos', 'money'] },
    funnel: { roles: ['funil', 'produto', 'product'], topics: ['funil', 'produto', 'oferta', 'vendas', 'product', 'sales'] },
    security: { roles: ['agente seguranca'], topics: ['seguranca', 'privacidade', 'privacy'] },
    chief: { roles: ['chief', 'chefe de gabinete', 'comandante', 'commander', 'empresa', 'company', 'diretoria', 'agentes', 'agents', 'todos os agentes', 'all agents', 'equipe', 'time todo', 'team'], topics: [] }
  };
  // Same length as the original, so positions still point into his own words.
  const flatten = s => String(s || '').normalize('NFC').replace(/[^\u0000-\u007f]/g, c => { const f = fold(c); return f.length === 1 ? f : c; }).toLowerCase();
  const esc = s => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
  const VERB = '(?:pede|peca|pedir|manda|mande|mandar|diz|diga|fala|fale|ordena|ordene|coloca|coloque|bota|bote|poe|ponha|aciona|acione|delega|delegue|atribui|atribua|passa|passe|usa|use|ask|tell|have|get|let|order|assign|delegate|give)';
  const LEAD = '(?:(?:pro|pra|para|ao|aos|a|as|o|os|to|the|com|com o|with)\\s+){0,2}';
  const LINK = '(?:\\s*[:,]\\s*|\\s+(?:para que|para|pra|que|to|a tarefa de|the task of)\\s+)';
  const DOES = '(?:edit|write|make|create|research|design|plan|draft|check|review|build|prepare|suggest|improve|find|look|give|cut|analy[sz]e|compare|list|explain|study|edite|edita|escreva|escreve|faca|faz|crie|cria|pesquise|pesquisa|desenhe|desenha|planeje|planeja|planeie|planeia|reveja|reve|revise|verifique|verifica|prepare|prepara|sugira|sugere|melhore|melhora|procure|procura|analise|analisa|compare|compara|liste|lista|explique|explica|monte|monta|estude|estuda|organize|organiza|calcule|calcula|me (?:de|da|mostre|mostra|faca|faz|traga|traz)|quero|preciso)';
  function names(agents) {
    const list = [];
    const add = (to, label, words) => { for (const w of words) if (w) list.push({ to, label, own: label === w, name: flatten(w).trim() }); };
    for (const t of TEAMS) add('team:' + t.id, t.lead, [t.lead.pt, t.lead.en, ...[t.pt, t.en].flatMap(n => ['equipe de ' + n, 'time de ' + n, n + ' team', 'diretor de ' + n, 'diretora de ' + n])]);
    for (const a of agents) {
      const called = (a.builtin && CALLED[a.id]) || { roles: [], topics: [] };
      add(a.id === 'chief' ? '' : a.id, a.id === 'chief' ? 'JARVIS' : a.name, [a.name, ...called.roles, 'agente ' + a.name, ...called.topics.flatMap(x => ['agente de ' + x, 'agente do ' + x, 'agente da ' + x, x + ' agent'])]);
    }
    return list.sort((a, b) => b.name.length - a.name.length || b.own - a.own);
  }
  const roster = agents => [...agents.filter(a => a.id !== 'chief').map(a => a.name), ...TEAMS.map(t => t.lead.en)];
  function label(to, agents, lang) {
    if (!to) return 'JARVIS';
    const t = to.startsWith('team:') ? team(to.slice(5)) : null;
    return t ? t.lead[lang === 'pt' ? 'pt' : 'en'] : (agents.find(a => a.id === to) || { name: lang === 'pt' ? 'Agente removido' : 'Removed agent' }).name;
  }
  // JARVIS speaks English unless asked, but an order written in Portuguese gets its work in Portuguese.
  const PT = /\b(?:um|uma|uns|umas|o|os|da|dos|das|na|nos|nas|de|para|pra|sobre|com|que|meu|minha|meus|minhas|como|quem|qual|fazer|escreva|escreve|crie|faca|quero|ideias?|ess[ea]|isso|isto)\b/g;
  // A link says nothing about the language, and "youtube.com" would count as a Portuguese word.
  const orderLang = (said, lang) => { const goal = String(said || '').replace(/https?:\/\/\S+/gi, ' ').trim(); return lang === 'pt' || /[ãõç]/i.test(String(goal)) || /^(?:anali[sz][ae]|veja|olh[ae]|assist[ae])\b/.test(fold(goal)) || (fold(goal).match(PT) || []).length >= 2 ? 'pt' : 'en'; };
  // The first word of a piece of work: "pesquisar", "escreva", "find". Anything else
  // after an agent's name ("fique mais bonito", "que eu to doente") may be a remark.
  const WORK = /^(?:(?:please|por favor|me|nos|to)\s+)*(?:pesquis|investig|anali[sz]|analys|escrev|reescrev|cri(?:a|e|ar|em)\b|fa(?:z|ca|cam|zer)\b|prepar|mont|edit|revis|rev(?:er|eja|ê)\b|corrij|corrig|compar|list|resum|busc|procur|ach(?:a|e|ar)\b|encontr|levant|sug(?:ir|er)|planej|planei|organiz|calcul|estud|explic|melhor(?:a|e|ar)\b|desenh|verific|traduz|trag|traz|mostr|dar?\b|mand(?:a|e|ar)\b|defin|avali|otimiz|gera|gere|write|rewrite|make|creat|research|design|plan|draft|check|review|build|find|look|give|cut|explain|study|suggest|improve|summar|translat|get|bring|show|turn|develop|outline|estimate|optimi)/;
  // After a name, a remark, a doubt or an idea for later is not work to pay for by itself.
  const HEDGE = /\b(?:sera que|talvez|quem sabe|maybe|perhaps|what if|i wonder|wondering)\b/;
  // "Not now", "if there is time", "ask me first": it says when, not what. The subject of
  // the work may hold the same words ("research what to do if it rains") and stays clear.
  const COURTESY = /(?:[\s,.!]+(?:por favor|pf|please|jarvis|obrigad[oa]|valeu|thanks|thank you|ta|ok|okay|sir|senhor|viu))*[\s,.!?]*$/;
  const PAUSE = '(?:agora nao|nao agora|ainda nao|nao ainda|hoje nao|nao hoje|outra hora|outro dia|mais tarde|not now|not yet|not today|some other time|another day|later)';
  // A moment to come. "Only tomorrow", "from Monday on" and "not before 6" put the work off;
  // "a plan for Monday" and "what opens only on Monday" are the subject and stay clear.
  const DAY = '(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
  const MOMENT = '(?:(?:de |para |pra |a partir de |from |for |until |ate )?(?:amanha|tomorrow|tonight|depois|mais tarde|later|after|once|when|if|quando|se|caso|assim que|daqui a|semana que vem|mes que vem|next (?:week|month|' + DAY + ')|this (?:evening|afternoon|weekend))|(?:hoje )?(?:a|de|na|no|pela|in the|at|this) ?(?:noite|tarde|manha|evening|night|afternoon|morning|fim de semana|weekend|proxim[ao])|(?:(?:a|na|no|on|para|pra|de|a partir de|from) )?(?:proxim[ao] )?' + DAY + '|(?:as|at|a partir das|after) \\d+h?|proxim[ao]|(?:em|in) (?:\\d+|an?|uma?|duas|dois|two|a few|alguns|algumas) (?:minut|hora|hour|dia|day|semana|week)[a-z]*)';
  const LATER = [
    new RegExp('(?<!\\b(?:que|quem|porque|why|who|that|which)\\s)\\b(?:so|somente|apenas|unicamente|only)\\s+(?:(?:comec|inici|faz|fac|execut|start|do)[a-z]*\\s+(?:isso |isto |it |this )?)?' + MOMENT + '\\b'),
    new RegExp('\\b(?:nao antes d[eao]s?|not (?:before|until|till))\\b'),
    new RegExp('(?:^|[,;.(:-]\\s*)(?:(?:mas|but|e|and)\\s+)?(?:(?:comec|inici|deix|start|begin|leave|faz|fac|do)[a-z]*\\s+(?:isso |isto |it |this )?)?(?:a partir d[eao]s?|starting|from|para|pra|for|until)?\\s*' + '(?:amanha|tomorrow|mais tarde|later|semana que vem|mes que vem|next (?:week|month)|daqui a|(?:na |no |on )?(?:proxim[ao] |next )?' + DAY + ')\\b'),
    // The sentence ends on the moment, with or without an hour, and nothing before it makes it the subject.
    new RegExp('^(?:(?!\\b(?:que|como|quem|what|how|who|why|e|and|antes|before|(?:de|for|para|pra|of) (?:amanha|tomorrow|' + DAY + '))\\b).)*(?<!\\b(?:de|do|da|para|pra|for|of|ate|by|until)\\s)\\b(?:amanha|tomorrow|depois|tonight|hoje a (?:noite|tarde)|semana que vem|mes que vem|next (?:week|month|' + DAY + ')|(?:na|no|on) ' + DAY + '|(?=(?:as|at) \\d))' +
      '(?: (?:cedo|early|(?:de|a|pela|in the) (?:manha|tarde|noite|morning|afternoon|evening)|(?:morning|afternoon|evening|night)))?(?: ?(?:(?:la )?pelas|as|at|around|depois das|after) \\d[\\dh:.]*(?: ?(?:horas?|am|pm|(?:da|de) (?:manha|tarde|noite)))?)?$'),
    /^[a-z]+ (?:amanha|tomorrow)\b/,
    new RegExp('\\b' + PAUSE + '$'), new RegExp('(?:^|[,;.(]\\s*|\\b(?:mas|but|porem|so|only|isso|isto|it|this|that)\\s+)(?:so |only )?' + PAUSE + '\\b'),
    /(?:[,;.(]\s*|\b(?:mas|but|porem|isso|isto|it|this)\s+)(?:so |only )?(?:amanha|tomorrow|depois|semana que vem|next week)(?=$|\s*[,;.])/,
    /[,;(]\s*(?:(?:mas|but|so|only|e|and)\s+)*(?:se|if|caso|quando|when|talvez|maybe|perhaps|quem sabe|sera|unless)\b/,
    /\b(?:se|if|quando|when|caso|assim que|as soon as)\s+(?:(?:voce|vc|a gente|you|we)\s+)?(?:der(?: tempo| pra| para)?$|der tempo\b|(?:puder|puderes|conseguir|quiser|can|could)$|(?:sobrar|tiver|houver)(?: um| algum)? tempo\b|(?:for )?possivel\b|possible\b|(?:have|get)(?: some| the| a)? (?:time|chance)\b|there(?:'s| is) time\b)/,
    /\b(?:se|if|quando|when|depois que|assim que|after|once|until|ate)\s+(?:eu|i)\s+(?:te )?(?:confirmar|autorizar|aprovar|mandar|disser|pedir|avisar|confirm|approve|say|tell|ask)\b/,
    /\b(?:espera (?:eu|por mim|a minha|minha)|wait for (?:me|my)|antes (?:me )?(?:pergunt|confirm|avis)[a-z]*|me (?:pergunt|avis|confirm)[a-z]* antes|antes de (?:comecar|iniciar)|ask me (?:first|before)|before (?:you )?start(?:ing)?|nao (?:comec|inici)[a-z]*|(?:don't|do not|dont) start|te (?:aviso|confirmo|digo)|let you know|ainda (?:estou|to|tou) (?:pensando|decidindo|vendo)|still (?:thinking|deciding)|a menos que|unless)\b/
  ];
  // He takes it back or refuses it, in any part of the sentence.
  const REFUSED = [
    /(?:^|[,;.:!?(-]\s*|\b(?:mas|but|porem|e|and)\s+)(?:nao|no|nem pensar|nunca|jamais|never)(?=$|\s*[,;.!])/, /\b(?:nao|or not|ou nao|melhor nao|better not)$/,
    /(?:^|[,;.:!?(-]\s*|\b(?:mas|but|porem|e|and|ou|or)\s+)(?:esquec[ae]|cancel[ae]?|desist[a-z]*|deixa (?:quieto|isso)|mudei de ideia|never ?mind|forget (?:it|that|about)|scrap (?:it|that)|i changed my mind|changed my mind|no need|hold (?:on|off)|esper[ae]|wait)\b/,
    /\bdeixa (?:pra|para) la\b/, /^(?:nunca|jamais|nem)\b/,
    /\b(?:nao|nunca|never|don't|do not|dont|didn't)\s+(?:(?:e|eh|era) (?:pra|para)|precis[a-z]*|quero|queria|need|want|faz[a-z]*|fac[a-z]*|execut[a-z]*|rod[ae]|gast[a-z]*|start|run it|do (?:it|that|this|anything)|spend)\b/,
    /(?:^|[,;.:!?(-]\s*|\b(?:mas|but|ou|or)\s+)(?:(?:eu |ainda )*nao sei|sei la|nao tenho certeza|(?:i'm |i am )?not sure|i (?:don't|dont) know)\b/, /\b(?:talvez|maybe|perhaps|quem sabe|eu acho|acho|i guess|i think)$/
  ];
  // Without the form of an order, any "not" or "stop" keeps an AI's reading from being certain.
  // A bare "no" is left out: in Portuguese it means "in the". Refusals with it are in REFUSED.
  const NO = /\b(?:nao|nunca|jamais|nem|never|not|don't|dont|esper[ae]|wait|stop|pare|parem|evite|avoid|esquec[ae]|cancel[ae]?)\b/;
  const postponed = said => { const t = said.replace(COURTESY, ''); return LATER.some(re => re.test(t)) || REFUSED.some(re => re.test(t)); };
  const ASKED = /^(?:(?:por favor|please)[, ]+)?(?:(?:(?:voce|vc|you) )?(?:pode|poderia|can|could|would|will)(?: (?:voce|vc|you))? )?(?:(?:por favor|please)[, ]+)?/;
  // "pesquisou", "resumiu", "escreveu", "edited": it already happened.
  const PAST = /^(?:[a-z]{2,}[oi]u|fez|fizeram|deu|leu|escreveu|entendeu|respondeu|resolveu|did|made|wrote|researched|edited|created|fixed|finished|improved)\b/;
  const REMARK = /^(?:(?:muito |very |many )?(?:obrigad[oa]|valeu|vlw|thanks|thank you|parabens|congratulations|gostei|adorei|amei|bom trabalho|good (?:job|work)|well done|i (?:like|love)d?|nao gostei)\b|(?:perfeito|perfect|otimo|excelente|excellent|legal|beleza|show|great|nice|cool|ok|okay)(?: [a-z]+)?[\s.!]*$|(?:voce|vc|you|estou|tou|vou|estava|tava|esta|foi|era|i am|i'm|i was|you're|se|if|caso)\s)/;
  function workIn(goal) {
    const said = fold(goal).replace(/\s+/g, ' ').trim(), rest = said.replace(ASKED, ''), work = WORK.test(rest) && !PAST.test(rest);
    return { work, unsure: postponed(said) || (!work && (HEDGE.test(said) || PAST.test(said) || REMARK.test(said) || /\?$/.test(said))) };
  }
  // Did he doubt or postpone it, in his own words? What an AI makes of them does not settle that.
  function doubted(said, agents) {
    const own = parseOrder(said, agents), t = fold(said).replace(/\s+/g, ' ').trim();
    return own && own.type === 'order' ? workIn(own.goal).unsure : HEDGE.test(t) || NO.test(t) || postponed(t) || postponed(t.replace(/^[^:]{1,60}:\s*/, ''));
  }
  // Returns {type:'order', to, label, goal, sure}, {type:'stop'}, {type:'status'} or null.
  // sure false: he named an agent, but maybe without asking for paid work.
  function parseOrder(text, agents) {
    const raw = String(text || '').normalize('NFC').trim().replace(/^(?:hey\s+|ei\s+|ol[aá]\s+|oi\s+)?jarvis[,:]?\s+/i, '').replace(/^(?:por favor|please)[,:]?\s+/i, '');
    if (!raw || raw.length > 2200) return null;
    // Negative or hypothetical phrasing is never interpreted as an implicit order.
    // The form still requires explicit confirmation, even for an unambiguous order.
    const flat = flatten(raw).replace(/\n/g, ' ');
    if (/^(?:para|pare|parar|cancela|cancele|cancelar|interrompe|interrompa|stop|cancel|abort)\s+(?:a |as |o |os |the |all )?(?:missao|missoes|agentes|mission|missions|agents)(?: atual| agora| now)?[.!]*$/.test(flat)) return { type: 'stop' };
    if (/^(?:(?:qual (?:e )?o |me da o |what is the |what's the )?(?:status|estado|andamento) (?:da |das |dos |of the )(?:missao|missoes|agentes|empresa|mission|missions|agents|company)|mission status|agent status|(?:o que|que) (?:os agentes|a equipe) (?:estao|esta) fazendo|what are the agents (?:doing|working on)|como (?:esta|vai|anda) a missao)[?.!]*$/.test(flat)) return { type: 'status' };
    if (/^(?:(?:me )?(?:mostra|mostre|abre|abra|ver|show|open|see)(?: me)? )?(?:(?:as |os |the |my |minhas |meus )?(?:ultimas |ultimos |latest )?)(?:entregas|resultados|deliveries|results)(?: (?:dos agentes|da equipe|da empresa|of the agents|of the company))?[.!?]*$/.test(flat)) return { type: 'deliveries' };
    const reel = /^reel\s*:\s*/.exec(flat);
    if (reel && (flat.slice(reel[0].length).match(/[a-z0-9]/g) || []).length < 3) return null;
    if (reel) return { type: 'order', to: '', label: 'JARVIS', sure: true, goal: 'Prepare a complete Reel for my channel, ready to record and edit, from this idea: ' + raw.slice(reel[0].length).trim() };
    // One idea, step by step, with his decision between the steps.
    const line = /^(?:pipeline|linha de (?:producao|videos?)|production line|video line)\s*:\s*/.exec(flat);
    if (line) return raw.length - line[0].length >= 8 ? { type: 'line', idea: raw.slice(line[0].length).trim() } : null;
    const all = names(agents), N = '(' + all.map(n => esc(n.name)).join('|') + ')';
    const forms = [
      '^(?:o |a |the )?' + N + '\\s*:\\s*', '^@' + N + '[,:]?\\s+',
      '^' + VERB + '\\s+' + LEAD + N + LINK, '^' + VERB + '\\s+' + LEAD + N + '\\s+(?=[a-z]{2,}(?:ar|er|ir|or)\\b)',
      '^(?:eu )?(?:quero|preciso|gostaria) que (?:o |a |os |as )?' + N + '\\s+', "^i(?: want|\\s+need|'d like) (?:the )?" + N + '\\s+to\\s+',
      '^(?:o |a |the )?' + N + '\\s*,\\s*(?=' + DOES + '\\b)',
      // "argos analisa esse video https://…": a link after the name is work, comma or not.
      '^(?:o |a |the )?' + N + '\\s*,?\\s+(?=.*https?://)'
    ];
    for (const [i, form] of forms.entries()) {
      const m = new RegExp(form).exec(flat);
      if (!m) continue;
      const hit = all.find(n => n.name === m[1]), goal = raw.slice(m[0].length).trim();
      if (hit && goal.length >= 3) {
        if (/^(?:nao|not|never|don't|do not|dont|no (?:more|need|longer)|sem|without|avoid|evite|stop|pare|deixe|wait|espere)\b/i.test(fold(goal))) return null;
        const { work, unsure } = workIn(goal);
        return { type: 'order', to: hit.to, label: hit.label, goal, sure: !unsure && (i < 2 || work || (hit.to === 'argos' && /https?:\/\//i.test(goal))) };
      }
    }
    return null;
  }

  // ---- Is the order the voice model wrote the one he spoke? ----
  const NUMBERS = { dois: 2, duas: 2, two: 2, tres: 3, three: 3, quatro: 4, four: 4, cinco: 5, five: 5, seis: 6, six: 6, sete: 7, seven: 7, oito: 8, eight: 8, nove: 9, nine: 9, dez: 10, ten: 10, vinte: 20, twenty: 20, trinta: 30, thirty: 30 };
  const FILLER = new Set('para pra pro por com que uma uns umas dos das nos nas ele ela isso esse essa este esta the and for with that this him her his you your meu minha meus minhas seu sua sobre about mais more favor please jarvis pede peca pedir manda mande mandar fala diz ask tell have get let quero queria preciso want need faz faca fazer make agente agent equipe time team ver'.split(' '));
  const NEGATION = /^(?:nao|nunca|sem|not|never|without|dont|doesnt|cannot|cant|except|exceto|menos)$/;
  const tokens = text => (fold(text).replace(/['’]/g, '').match(/[a-z0-9]+/g) || []).map(w => String(NUMBERS[w] || w));
  const alike = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))) || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));
  // One wrong, missing or extra letter, as transcripts have ("Scott" for Scout).
  function nearly(a, b) {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  }
  function named(said, to, agents) {
    const words = tokens(said), all = names(agents), has = (n, same) => { const w = tokens(n); return w.length > 0 && words.some((_, i) => w.every((x, j) => words[i + j] !== undefined && same(words[i + j], x))); };
    if (all.some(n => n.to === to && has(n.name, nearly))) return true;
    // "Jarvis, prepare a plan" is for the company, unless he named somebody.
    return to === '' && words.includes('jarvis') && !all.some(n => n.to && has(n.name, (a, b) => a === b));
  }
  // True when he named that recipient and the task holds what he said: most of
  // its words, the same numbers, and no "not" or "without" lost on the way. A doubt is no order.
  function heard(said, order, agents) {
    if (!said || doubted(said, agents) || !named(said, order.to, agents)) return false;
    const spoken = tokens(said), task = tokens(order.goal), digits = list => [...new Set(list.filter(w => /^\d+$/.test(w)))].sort().join();
    if (digits(spoken) !== digits(task) || spoken.some(w => NEGATION.test(w)) !== task.some(w => NEGATION.test(w))) return false;
    const work = [...new Set(task)].filter(w => w.length > 2 && !/^\d+$/.test(w) && !FILLER.has(w) && !NEGATION.test(w));
    return work.length > 0 && work.filter(w => spoken.some(s => alike(s, w))).length / work.length >= 0.6;
  }

  // A start time is not the subject of the work. "clima de amanhã" stays immediate;
  // "amanhã às 10" does not. The clock is injected so tests can freeze it.
  const MEAL = /\b(?:depois do almoco|depois do jantar|depois da janta|depois do cafe(?: da manha)?|after lunch|after dinner|after breakfast)\b/;
  const OFFSET = /\b(?:daqui a|in|em)\s+(\d+|uma?|duas|dois|tres|quatro|cinco|dez|one|two|three|four|five|ten|an?)\s+(minutos?|minutes?|horas?|hours?)\b/;
  const NUM = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, dez: 10, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10 };
  const DAYS = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const CONDITION = /\b(?:se der tempo|if you have time|quando puder|when you can|se possivel|if possible|quando eu confirmar|when i confirm|ask me first|me pergunta antes)\b/;
  const NOT_NOW = /\b(?:nao agora|agora nao|not now|ainda nao|not yet|nao faca ainda)\b/;
  const TIMEWORD = /\b(?:amanha|tomorrow|depois|later|mais tarde|segunda|monday|terca|tuesday|quarta|wednesday|quinta|thursday|sexta|friday|sabado|saturday|domingo|sunday|noite|tonight|semana que vem|next week|not before|nao antes)\b|(?:as|at)\s*\d|\d{1,2}h\b/;
  const pad = n => String(n).padStart(2, '0');
  function subjectMoment(t) {
    if (/\bdepois\s+(?:resum|pesquis|escrev|analis|mont|edit|fac|faz)/.test(t)) return true;
    if (/\b(?:de|do|da|para|pra|for|of)\s+(?:amanha|tomorrow)\b/.test(t) && !/\b(?:so|somente|apenas|only)\s+(?:amanha|tomorrow)\b/.test(t) && !/(?:^|:\s*)(?:amanha|tomorrow)\b/.test(t)) return true;
    if (/\b(?:plano|plan)\b/.test(t) && /\b(?:a partir de|from)\s+(?:segunda|monday)\b/.test(t)) return true;
    if (/\b(?:abre|aberta|opens?)\b/.test(t) && /\b(?:segunda|monday|amanha|tomorrow)\b/.test(t)) return true;
    if (/\bfrom monday to friday\b/.test(t) || /\bdepois d[oa]s?\s+(?:prova|30)\b/.test(t)) return true;
    return false;
  }
  function clockOf(t) {
    let m = t.match(/\b(\d{1,2})(?::(\d{2})|h(\d{2})?)?\s*(am|pm)\b/);
    if (m) {
      let h = +m[1]; const min = +(m[2] || m[3] || 0);
      if (m[4] === 'pm' && h < 12) h += 12;
      if (m[4] === 'am' && h === 12) h = 0;
      return h > 23 || min > 59 ? null : { h, min, explicit: true };
    }
    m = t.match(/\b(?:as|at|pelas|depois das|after)\s*(\d{1,2})(?::(\d{2})|h(\d{2})?)?\b/) || t.match(/\b(\d{1,2})h(\d{2})?\b/) || t.match(/\b(\d{1,2}):(\d{2})\b/) || t.match(/\b(?:not before|nao antes d[ae]s?)\s+(\d{1,2})\b/);
    if (!m) return null;
    const h = +m[1], min = +(m[2] || m[3] || 0);
    return h > 23 || min > 59 ? null : { h, min, explicit: h > 12 || /h|:/.test(m[0]) };
  }
  const atOn = (base, dayOffset, clock) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset, clock.h, clock.min, 0, 0);
  function formatWhen(ms, lang) {
    const d = new Date(ms);
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + (lang === 'pt' ? ' às ' : ' at ') + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  const futureAt = at => ({ kind: 'future', at: at.getTime(), label: { pt: formatWhen(at.getTime(), 'pt'), en: formatWhen(at.getTime(), 'en') } });
  function scheduleOf(said, now) {
    const clockNow = now instanceof Date ? now : new Date(now == null ? Date.now() : now);
    const t = fold(said).replace(/\s+/g, ' ').trim();
    if (!t) return { kind: 'now' };
    // A date that belongs to the subject stays immediate. A pause, a condition,
    // "daqui a pouco" or "próxima semana" is not authorization to start now.
    const held = NOT_NOW.test(t) || CONDITION.test(t) || /\b(?:daqui a pouco|in a (?:bit|little while|moment)|proxima semana)\b/.test(t);
    if (held) return { kind: 'ambiguous', ask: 'time' };
    if (subjectMoment(t)) return { kind: 'now' };
    const meal = MEAL.exec(t);
    if (meal && !/\b(?:sobre|about|cardapio|menu)\b/.test(t)) return { kind: 'ambiguous', ask: 'time', hint: meal[0] };
    const off = OFFSET.exec(t);
    if (off && !/\b(?:o que|what|sobre|about)\b/.test(t)) {
      const n = NUM[off[1]] || +off[1];
      if (!n) return { kind: 'ambiguous', ask: 'time' };
      return futureAt(new Date(clockNow.getTime() + (/min/.test(off[2]) ? n * 60000 : n * 3600000)));
    }
    const timed = (postponed(t) && TIMEWORD.test(t)) || /\b(?:faz isso depois|do it later|do this later)\b/.test(t);
    const bareClock = /\b(?:as|at)\s*\d/.test(t);
    if (!timed && !bareClock) return { kind: 'now' };
    const clock = clockOf(t);
    let dayOffset = null;
    if (/\b(?:depois de amanha|day after tomorrow)\b/.test(t)) dayOffset = 2;
    else if (/\b(?:amanha|tomorrow)\b/.test(t)) dayOffset = 1;
    else {
      const day = t.match(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
      if (day) {
        dayOffset = (DAYS[day[1]] - clockNow.getDay() + 7) % 7;
        if (dayOffset === 0 && (!clock || atOn(clockNow, 0, clock) <= clockNow)) dayOffset = 7;
      }
    }
    if (clock && dayOffset != null) {
      const at = atOn(clockNow, dayOffset, clock);
      return at <= clockNow ? { kind: 'ambiguous', ask: 'time', dayOffset } : futureAt(at);
    }
    if (clock && dayOffset == null) {
      let at = atOn(clockNow, 0, clock);
      if (at <= clockNow && clock.h <= 12 && !clock.explicit) return { kind: 'ambiguous', ask: 'time' };
      if (at <= clockNow) at = atOn(clockNow, 1, clock);
      return at <= clockNow ? { kind: 'ambiguous', ask: 'time' } : futureAt(at);
    }
    return { kind: 'ambiguous', ask: 'time', dayOffset };
  }
  function timeReplyOf(reply, now, hint) {
    const t = fold(reply).replace(/\s+/g, ' ').trim();
    if (/^(?:nao|no|cancela|cancelar|cancel|deixa)\b/.test(t)) return { cancel: true };
    const clock = clockOf(t) || clockOf('as ' + t) || (/^\d{1,2}$/.test(t) ? { h: +t, min: 0, explicit: +t > 12 } : null);
    if (!clock || clock.h > 23) return null;
    let day = hint && hint.dayOffset != null ? hint.dayOffset : 0;
    if (/\b(?:amanha|tomorrow)\b/.test(t)) day = 1;
    let at = atOn(now instanceof Date ? now : new Date(now), day, clock);
    const base = now instanceof Date ? now : new Date(now);
    if (at <= base && day === 0 && clock.h <= 12 && !clock.explicit) return null;
    if (at <= base && day === 0) at = atOn(base, 1, clock);
    return at <= base ? null : futureAt(at);
  }
  // Future work never starts here. There is no order scheduler to record it.
  function scheduleHold(said, now, opt) {
    opt = opt || {};
    const lang = opt.lang === 'en' ? 'en' : 'pt';
    const clockNow = now instanceof Date ? now : new Date(now == null ? Date.now() : now);
    if (opt.decision === 'no' || opt.decision === 'cancel')
      return { start: false, reason: 'cancelled', line: lang === 'pt' ? 'Cancelado. Nada foi iniciado.' : 'Cancelled. Nothing was started.' };
    let when = scheduleOf(said, clockNow);
    if (when.kind === 'ambiguous' && opt.timeReply) {
      const answered = timeReplyOf(opt.timeReply, clockNow, when);
      if (answered && answered.cancel) return { start: false, reason: 'cancelled', when, line: lang === 'pt' ? 'Cancelado. Nada foi iniciado.' : 'Cancelled. Nothing was started.' };
      if (answered) when = answered;
    }
    if (when.kind === 'now') return { start: true, reason: 'now', when };
    if (when.kind === 'ambiguous' && (NOT_NOW.test(fold(said)) || CONDITION.test(fold(said)) || /\b(?:daqui a pouco|in a (?:bit|little while|moment)|proxima semana)\b/.test(fold(said))))
      return { start: false, reason: 'later', when, line: lang === 'pt' ? 'Isso não começa agora. Nada foi iniciado e nada foi guardado.' : 'This does not start now. Nothing was started and nothing was saved.' };
    if (when.kind === 'ambiguous')
      return { start: false, reason: 'ask-time', when, line: lang === 'pt' ? 'Esse horário é ambíguo. A que horas devo fazer isso? Nada começou.' : 'That time is ambiguous. What time should I do this? Nothing started.' };
    const shown = when.label[lang];
    return { start: false, reason: 'unavailable', when, line: lang === 'pt'
      ? 'Entendi para ' + shown + '. O agendamento de ordens não está disponível, então não comecei e não guardei a tarefa.'
      : 'I understood ' + shown + '. Order scheduling is not available, so I did not start and did not save the task.' };
  }

  const api = { heard, named, doubted, TEAMS, KINDS, SCOPES, LIMITS, BUSINESS, emptyBusiness, forMission, team, teamOf, cardText, manualText, leaks, monthKey, meter, fold, parseOrder, orderLang, label, roster, scheduleOf, scheduleHold };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisCompany = api;
})(typeof window !== 'undefined' ? window : globalThis);
