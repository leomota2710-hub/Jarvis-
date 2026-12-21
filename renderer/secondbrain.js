// Jarvis Second Brain: pure logic for the Obsidian vault view Leo
// asked for after the second-brain repos reel (vault templates,
// agent skills for notes, AI-maintained linked wiki notes,
// Zettelkasten templates, plugin lists). Original implementation —
// no third-party code, skills or template text is copied or
// installed; the vault-template/ upgrade is written for Jarvis.
//
// Honesty rules (same as council.js/office.js/watchtower.js):
// - Counts come ONLY from real vault files the existing bridge read
//   (vault:read, bounded to the first 200 notes) — paths and
//   wikilink occurrences, never note titles or text in the HUD.
// - No vault connected / folder missing / nothing readable = say so
//   plainly and show the template list as guidance, never invented
//   counts.
// - Capture ("capture: <thought>") writes ONLY on that explicit
//   command, appends the exact thought to Inbox/YYYY-MM-DD.md in
//   Leo's private vault via the journal-mirroring bridge, and only
//   while vault writing is on. No vault = honest refusal, never a
//   fake "saved".
// - Wiki notes are AI-proposed, Leo-approved: nothing in the vault
//   is created, rewritten, merged or deleted without his approval
//   of the exact change (capture of his own dictated thought is the
//   one explicit exception, and it only appends).
// - Showcase mode is counts-only: no note paths, titles or text,
//   and a capture thought (plus the realtime ack) stays off camera.
// Works in renderer (window.JarvisSecondBrain) and Node (tests).
(function (global) {
  'use strict';

  const Rituals = (typeof module !== 'undefined' && module.exports)
    ? require('./rituals.js') : global.JarvisRituals;

  function address(lang, formal) { return Rituals.address(lang, formal); }

  // Canonical templates shipped in vault-template/Templates/.
  const TEMPLATES = [
    { id: 'daily-note', path: 'Templates/daily-note.md',
      name: 'Daily note', namePt: 'Nota diária',
      use: 'one page per day: priorities, notes, reflection',
      usePt: 'uma página por dia: prioridades, notas, reflexão' },
    { id: 'zettel-note', path: 'Templates/zettel-note.md',
      name: 'Zettel / atomic note', namePt: 'Nota zettel / atómica',
      use: 'one idea in your own words, titled as a claim',
      usePt: 'uma ideia nas tuas palavras, título como afirmação' },
    { id: 'source-note', path: 'Templates/source-note.md',
      name: 'Source note', namePt: 'Nota de fonte',
      use: 'one book / article / video, summarised in your words',
      usePt: 'um livro / artigo / vídeo, resumido nas tuas palavras' },
    { id: 'decision', path: 'Templates/decision.md',
      name: 'Decision', namePt: 'Decisão',
      use: 'the choice, rejected options, review date',
      usePt: 'a escolha, opções rejeitadas, data de revisão' },
    { id: 'project', path: 'Templates/project.md',
      name: 'Project', namePt: 'Projeto',
      use: 'an outcome with a next action and milestones',
      usePt: 'um resultado com próxima ação e marcos' }
  ];

  // ---------- command detection (EN + PT, anchored) ----------
  // {type:'second-brain', lang} or {type:'capture', lang, thought}
  // — thought is null when Leo said capture without the thought
  // (app asks; it never invents one) — or null for ordinary chat.
  // Capture needs explicit syntax (colon/dash) so "capture the
  // moment" / "captura de ecrã" stay chat, exactly like council
  // ideas and office missions.
  const THOUGHT_STOPWORDS = /^(later|tomorrow|please|now|today|depois|amanh[aã]|por favor|agora|hoje)$/i;
  const MAX_THOUGHT_CHARS = 2000; // bound the vault append; thoughts are short
  function stripPrefixes(s) {
    let out = String(s || '').trim();
    for (;;) {
      const next = out
        .replace(/^(?:hey\s+|ol[aá]\s+|oi\s+)?jarvis[,:]?\s+/i, '')
        .replace(/^(?:please|por favor)[,:]?\s+/i, '')
        .trim();
      if (next === out) return out;
      out = next;
    }
  }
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
  // The thought is Leo's exact words: trailing "please"/"Jarvis"
  // are part of it ("capture: ring Jarvis"), never stripped.
  // Over-long thoughts are trimmed to the bound and FLAGGED, so
  // the saved line can say so instead of claiming an exact save.
  function cleanThought(raw) {
    const thought = String(raw || '').trim();
    if (!thought || THOUGHT_STOPWORDS.test(thought)) return null;
    return { thought: thought.slice(0, MAX_THOUGHT_CHARS),
      truncated: thought.length > MAX_THOUGHT_CHARS };
  }
  function captureResult(lang, raw) {
    const c = cleanThought(raw);
    return { type: 'capture', lang,
      thought: c ? c.thought : null,
      truncated: !!(c && c.truncated) };
  }
  function detectCommand(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const bare = stripPrefixes(raw);
    let m;
    // Capture first: it carries Leo's thought.
    if ((m = bare.match(/^(?:capture this(?: thought| idea)?|capture|note this|add to (?:the )?inbox)\s*[:\-—]\s*([\s\S]*)$/i)))
      return captureResult('en', m[1]);
    if ((m = bare.match(/^(?:captura isto|capturar isto|captura|capturar|anota isto|anotar isto|guarda isto|adiciona (?:à|a) inbox)\s*[:\-—]\s*([\s\S]*)$/i)))
      return captureResult('pt', m[1]);
    const polite = stripPoliteness(bare);
    if (/^(?:second[ -]brain|my second brain|show (?:me )?(?:my )?second brain|open (?:my )?second brain|obsidian second brain)$/i.test(polite))
      return { type: 'second-brain', lang: 'en' };
    if (/^(?:segundo c[eé]rebro|o meu segundo c[eé]rebro|meu segundo c[eé]rebro|mostra(?:-me)? o (?:meu )?segundo c[eé]rebro|abre o (?:meu )?segundo c[eé]rebro)$/i.test(polite))
      return { type: 'second-brain', lang: 'pt' };
    return null;
  }
  // Partial realtime transcripts: suppress the caption as soon as a
  // line STARTS like a capture command, before the thought has
  // streamed in. Broader than detectCommand on purpose — caption
  // safety, not parsing. Returns 'en'/'pt' or null.
  function captureCaptionLang(text) {
    const bare = stripPrefixes(text);
    if (/^(?:capture this|capture|note this|add to (?:the )?inbox)\b/i.test(bare)) return 'en';
    if (/^(?:captura isto|captura|capturar|anota isto|anotar isto|guarda isto|adiciona (?:à|a) inbox)\b/i.test(bare)) return 'pt';
    return null;
  }
  function showcaseUserCaption(lang) {
    return lang === 'pt'
      ? 'Captura para a inbox — pensamento fora de câmara'
      : 'Capture to inbox — thought off camera';
  }
  function showcaseAckCaption(lang) {
    return lang === 'pt'
      ? 'Captura registada — detalhes fora de câmara'
      : 'Capture recorded — details off camera';
  }

  // ---------- counting real vault files ----------
  // notes: [{path, text}] exactly as vault:read returns them.
  // Paths only for folder counts; text only to count [[wikilinks]].
  // No title or body text ever leaves this function.
  const VAULT_READ_CAP = 200; // main.js vault:read bound
  function normPath(p) {
    return String(p || '').replace(/\\/g, '/').replace(/^\.\//, '').trim();
  }
  function countVault(notes) {
    const list = (Array.isArray(notes) ? notes : [])
      .filter(n => n && typeof n.path === 'string' && normPath(n.path));
    const paths = list.map(n => normPath(n.path));
    const lower = paths.map(p => p.toLowerCase());
    const inFolder = (folder) =>
      lower.filter(p => p.startsWith(folder + '/')).length;
    let links = 0;
    for (const n of list) {
      // Templates/ wikilinks are shipped boilerplate, not Leo's
      // linked thinking — they never inflate the link count.
      if (normPath(n.path).toLowerCase().startsWith('templates/')) continue;
      const text = typeof n.text === 'string' ? n.text : '';
      const found = text.match(/\[\[[^\]\n]+\]\]/g);
      if (found) links += found.length;
    }
    return {
      total: list.length,
      capped: list.length >= VAULT_READ_CAP,
      inbox: inFolder('inbox'),
      // Daily capture files only (Inbox/README.md is guidance).
      inboxCaptures: lower.filter(p =>
        /^inbox\/\d{4}-\d{2}-\d{2}\.md$/.test(p)).length,
      // Wiki/README.md is guidance; index.md is a real wiki note.
      wiki: lower.filter(p => p.startsWith('wiki/') &&
        p !== 'wiki/readme.md').length,
      templatesPresent: TEMPLATES.filter(t =>
        lower.includes(t.path.toLowerCase())).length,
      templatesTotal: TEMPLATES.length,
      memory: lower.filter(p => p.startsWith('memory/') &&
        !p.startsWith('memory/journal/')).length,
      journal: lower.filter(p => p.startsWith('memory/journal/') &&
        !p.endsWith('/readme.md')).length,
      links
    };
  }
  function templateStates(notes) {
    const lower = (Array.isArray(notes) ? notes : [])
      .filter(n => n && typeof n.path === 'string')
      .map(n => normPath(n.path).toLowerCase());
    return TEMPLATES.map(t => Object.assign({}, t,
      { present: lower.includes(t.path.toLowerCase()) }));
  }

  // ---------- lines the app speaks/writes itself ----------
  function askThoughtLine(lang, formal) {
    const who = address(lang, formal);
    return lang === 'pt'
      ? 'Pronto para capturar, ' + who + ' — mas qual é o pensamento? Diz: captura: o teu pensamento.'
      : 'Ready to capture, ' + who + ' — but what is the thought? Say: capture: your thought.';
  }
  function captureSavedLine(lang, formal, file, showcase, truncated) {
    const who = address(lang, formal);
    const trimNote = truncated
      ? (lang === 'pt'
        ? ' (pensamento cortado aos ' + MAX_THOUGHT_CHARS + ' caracteres)'
        : ' (thought trimmed to ' + MAX_THOUGHT_CHARS + ' characters)')
      : '';
    if (showcase)
      return (lang === 'pt'
        ? 'Capturado para a inbox, ' + who + '. O pensamento fica fora de câmara.'
        : 'Captured to your inbox, ' + who + '. The thought stays off camera.') + trimNote;
    return (lang === 'pt'
      ? 'Capturado, ' + who + ' — guardado em ' + file + ' no teu cofre privado. Processa a inbox uma vez por semana: apagar, promover ou ligar.'
      : 'Captured, ' + who + ' — saved to ' + file + ' in your private vault. Process the inbox weekly: delete, promote or link.') + trimNote;
  }
  // Honest refusals: never claim a capture was saved when it was not.
  function captureRefusedLine(lang, formal, reason) {
    const who = address(lang, formal);
    const pt = lang === 'pt';
    if (reason === 'write-off')
      return pt
        ? 'Não capturei, ' + who + ': a escrita no cofre está desligada nas Definições. Liga-a e diz outra vez — nada foi guardado.'
        : 'Not captured, ' + who + ': vault writing is off in Settings. Switch it on and say it again — nothing was saved.';
    if (reason === 'no-bridge')
      return pt
        ? 'Não capturei, ' + who + ': a captura precisa da app Mac (npm start), não do navegador. Nada foi guardado.'
        : 'Not captured, ' + who + ': capture needs the Mac app (npm start), not a browser. Nothing was saved.';
    if (reason === 'failed')
      return pt
        ? 'A captura falhou, ' + who + ' — nada foi guardado. Verifica a pasta do cofre nas Definições e tenta outra vez.'
        : 'Capture failed, ' + who + ' — nothing was saved. Check the vault folder in Settings and try again.';
    return pt
      ? 'Não capturei, ' + who + ': nenhum cofre Obsidian ligado. Escolhe a pasta do cofre nas Definições (copia vault-template/ primeiro) e diz outra vez — nada foi guardado.'
      : 'Not captured, ' + who + ': no Obsidian vault connected. Choose the vault folder in Settings (copy vault-template/ first) and say it again — nothing was saved.';
  }
  // Markdown appended to Inbox/YYYY-MM-DD.md. The thought is Leo's
  // exact words on one bullet line (whitespace collapsed so it can
  // never break out into headings or frontmatter of its own).
  function captureEntry(opts) {
    const o = opts || {};
    const thought = String(o.thought || '')
      .replace(/\s+/g, ' ').trim().slice(0, MAX_THOUGHT_CHARS);
    const tm = /^(\d{2}):(\d{2})$/.exec(o.time || '');
    const time = (tm && Number(tm[1]) < 24 && Number(tm[2]) < 60)
      ? o.time : '';
    return '\n- ' + (time ? time + ' ' : '') + thought + '\n';
  }

  // ---------- compose the HUD view ----------
  // opts: {notes, vaultState, captureReady, lang, formal, showcase}
  // vaultState: 'connected' (folder exists, notes read) | 'none'
  // (no path set) | 'missing' (path set, folder not there) |
  // 'unreadable' (path set, no notes could be read).
  function composeSecondBrain(opts) {
    const o = opts || {};
    const pt = o.lang === 'pt';
    const who = address(o.lang, o.formal);
    const connected = o.vaultState === 'connected';
    const counts = connected ? countVault(o.notes) : null;
    const templates = connected ? templateStates(o.notes)
      : TEMPLATES.map(t => Object.assign({}, t, { present: null }));
    const honesty = pt
      ? 'Contagens só de ficheiros reais do cofre lidos pela app (primeiras ' +
        VAULT_READ_CAP + ' notas); títulos e texto das notas nunca aparecem aqui. A wiki é proposta pela IA e aprovada por ti — nada é criado, reescrito ou apagado sem o teu OK.'
      : 'Counts only from real vault files the app read (first ' +
        VAULT_READ_CAP + ' notes); note titles and text never appear here. The wiki is AI-proposed and approved by you — nothing is created, rewritten or deleted without your OK.';
    let summary;
    if (!connected) {
      summary = pt
        ? 'Segundo cérebro ainda não ligado, ' + who + ': ' +
          (o.vaultState === 'missing'
            ? 'a pasta do cofre nas Definições já não existe.'
            : o.vaultState === 'unreadable'
              ? 'a pasta do cofre está definida mas nenhuma nota pôde ser lida.'
              : 'nenhuma pasta de cofre escolhida nas Definições.') +
          ' Copia vault-template/ para uma pasta privada, abre-a no Obsidian e escolhe-a nas Definições. Não inventei contagens.'
        : 'Second brain not connected yet, ' + who + ': ' +
          (o.vaultState === 'missing'
            ? 'the vault folder in Settings no longer exists.'
            : o.vaultState === 'unreadable'
              ? 'the vault folder is set but no notes could be read.'
              : 'no vault folder chosen in Settings.') +
          ' Copy vault-template/ to a private folder, open it in Obsidian and choose it in Settings. I have not invented any counts.';
    } else if (o.showcase) {
      summary = pt
        ? 'Segundo cérebro ligado, ' + who + ': ' + counts.total + ' notas, ' +
          counts.inboxCaptures + ' dias de captura na inbox, ' +
          counts.templatesPresent + ' de ' + counts.templatesTotal +
          ' modelos, ' + counts.wiki + ' notas wiki, ' + counts.links +
          ' ligações. Detalhes fora de câmara.'
        : 'Second brain connected, ' + who + ': ' + counts.total + ' notes, ' +
          counts.inboxCaptures + ' inbox capture days, ' +
          counts.templatesPresent + ' of ' + counts.templatesTotal +
          ' templates, ' + counts.wiki + ' wiki notes, ' + counts.links +
          ' links. Details off camera.';
    } else {
      summary = pt
        ? 'Segundo cérebro ligado, ' + who + ': ' + counts.total + ' notas lidas' +
          (counts.capped ? ' (limite da app: primeiras ' + VAULT_READ_CAP + ')' : '') +
          ', ' + counts.inboxCaptures + ' dias de captura na inbox, ' +
          counts.templatesPresent + ' de ' + counts.templatesTotal + ' modelos presentes, ' +
          counts.wiki + ' notas wiki e ' + counts.links + ' ligações entre notas. ' +
          (o.captureReady
            ? 'Diz "captura: <pensamento>" e eu guardo-o na inbox.'
            : 'A captura está desligada (escrita no cofre off ou sem app Mac).')
        : 'Second brain connected, ' + who + ': ' + counts.total + ' notes read' +
          (counts.capped ? ' (app cap: first ' + VAULT_READ_CAP + ')' : '') +
          ', ' + counts.inboxCaptures + ' inbox capture days, ' +
          counts.templatesPresent + ' of ' + counts.templatesTotal + ' templates present, ' +
          counts.wiki + ' wiki notes and ' + counts.links + ' links between notes. ' +
          (o.captureReady
            ? 'Say "capture: <thought>" and I will file it in the inbox.'
            : 'Capture is off (vault writing off, or not in the Mac app).');
    }
    const sections = [];
    if (o.showcase) {
      // Counts only on camera — even when disconnected, the line is
      // a status label, never a path or note detail.
      sections.push({
        id: 'counts',
        title: pt ? 'Segundo cérebro' : 'Second brain',
        lines: connected ? [
          counts.total + (pt ? ' notas' : ' notes') +
            (counts.capped ? (pt ? ' (primeiras ' + VAULT_READ_CAP + ')' : ' (first ' + VAULT_READ_CAP + ')') : ''),
          counts.inboxCaptures + (pt ? ' dias de captura na inbox' : ' inbox capture days'),
          counts.templatesPresent + '/' + counts.templatesTotal + (pt ? ' modelos' : ' templates'),
          counts.wiki + (pt ? ' notas wiki' : ' wiki notes'),
          counts.links + (pt ? ' ligações entre notas' : ' links between notes'),
          pt ? 'Detalhes escondidos no modo cinema' : 'Details hidden in showcase'
        ] : [
          pt ? 'Cofre não ligado — sem contagens inventadas'
             : 'Vault not connected — no invented counts',
          templates.length + (pt ? ' modelos prontos no vault-template' : ' templates ready in vault-template')
        ]
      });
      return { connected, vaultState: o.vaultState || 'none', counts,
        templates: [], sections, summary, honesty };
    }
    sections.push({
      id: 'vault',
      title: pt ? 'Cofre' : 'Vault',
      lines: connected ? [
        pt ? 'Ligado — contagens de ficheiros reais lidos agora.'
           : 'Connected — counts from real files read just now.',
        counts.total + (pt ? ' notas lidas' : ' notes read') +
          (counts.capped
            ? (pt ? ' (limite da app: primeiras ' + VAULT_READ_CAP + '; pode haver mais)'
                  : ' (app cap: first ' + VAULT_READ_CAP + '; there may be more)')
            : ''),
        counts.links + (pt ? ' ligações [[wikilinks]] entre notas'
                           : ' [[wikilinks]] between notes')
      ] : [
        pt ? 'Não ligado — nenhuma contagem inventada.'
           : 'Not connected — no counts invented.',
        pt ? 'Copia vault-template/ para uma pasta privada (ex.: ~/Documents/JarvisVault), abre-a no Obsidian e escolhe-a em Settings → Obsidian vault folder.'
           : 'Copy vault-template/ to a private folder (e.g. ~/Documents/JarvisVault), open it in Obsidian, and choose it in Settings → Obsidian vault folder.',
        pt ? 'O cofre é privado: nunca o ponhas num repo público.'
           : 'The vault is private: never put it in a public repo.'
      ]
    });
    if (connected) sections.push({
      id: 'folders',
      title: pt ? 'Pastas' : 'Folders',
      lines: [
        'Inbox — ' + counts.inbox + (pt ? ' notas (' : ' notes (') +
          counts.inboxCaptures + (pt ? ' dias de captura)' : ' capture days)'),
        'Wiki — ' + counts.wiki + (pt ? ' notas' : ' notes'),
        'Templates — ' + counts.templatesPresent + '/' + counts.templatesTotal +
          (pt ? ' modelos presentes' : ' templates present'),
        'Memory — ' + counts.memory + (pt ? ' notas + ' : ' notes + ') +
          counts.journal + (pt ? ' dias de diário' : ' journal days')
      ]
    });
    sections.push({
      id: 'templates',
      title: pt ? 'Modelos' : 'Templates',
      lines: templates.map(t =>
        (pt ? t.namePt : t.name) + ' — ' + (pt ? t.usePt : t.use) + ' · ' +
        (t.present === null
          ? (pt ? 'pronto no vault-template' : 'ready in vault-template')
          : t.present ? (pt ? 'presente no cofre' : 'present in vault')
          : (counts && counts.capped)
            // Beyond the first-200 read it may exist unseen: say so.
            ? (pt ? 'não visto nas primeiras ' + VAULT_READ_CAP + ' notas lidas'
                  : 'not seen in the first ' + VAULT_READ_CAP + ' notes read')
            : (pt ? 'em falta no cofre — copia de vault-template/'
                  : 'missing from vault — copy from vault-template/')))
    });
    sections.push({
      id: 'capture',
      title: pt ? 'Captura' : 'Capture',
      lines: o.captureReady ? [
        pt ? 'Diz ou escreve "captura: <pensamento>" e eu acrescento-o, com a hora, a Inbox/AAAA-MM-DD.md no teu cofre privado.'
           : 'Say or type "capture: <thought>" and I append it, timestamped, to Inbox/YYYY-MM-DD.md in your private vault.',
        pt ? 'Só com esse comando explícito e com a escrita no cofre ligada; nunca reescrevo nem apago notas.'
           : 'Only on that explicit command and with vault writing on; I never rewrite or delete notes.',
        pt ? 'Processa a inbox uma vez por semana: apagar, promover para nota zettel/fonte/decisão/projeto, ligar na wiki.'
           : 'Process the inbox weekly: delete, promote to a zettel/source/decision/project note, link it in the wiki.'
      ] : [
        pt ? 'Captura desligada agora: precisa de cofre ligado, escrita no cofre ligada nas Definições e a app Mac.'
           : 'Capture is off right now: it needs a connected vault, vault writing on in Settings, and the Mac app.',
        pt ? 'Quando estiver ligada: "captura: <pensamento>" guarda o pensamento exato na inbox — nada é guardado sem esse comando.'
           : 'Once connected: "capture: <thought>" saves the exact thought to the inbox — nothing is saved without that command.'
      ]
    });
    sections.push({
      id: 'wiki',
      title: 'Wiki',
      lines: [
        pt ? 'Notas ligadas de uma ideia cada, destiladas do que lês (notas de fonte → notas zettel → índice Wiki/index).'
           : 'Linked one-idea notes distilled from your reading (source notes → zettel notes → Wiki/index).',
        pt ? 'A IA propõe; tu aprovas. Nada é criado, reescrito, fundido ou apagado na wiki sem o teu OK sobre a alteração exata.'
           : 'The AI proposes; you approve. Nothing is created, rewritten, merged or deleted in the wiki without your OK on the exact change.'
      ]
    });
    return { connected, vaultState: o.vaultState || 'none', counts,
      templates, sections, summary, honesty };
  }

  // Reference data: freeze so no caller mutates the shared list.
  TEMPLATES.forEach(t => Object.freeze(t));
  Object.freeze(TEMPLATES);

  const api = {
    TEMPLATES, VAULT_READ_CAP, MAX_THOUGHT_CHARS, detectCommand, captureCaptionLang,
    showcaseUserCaption, showcaseAckCaption, countVault,
    templateStates, askThoughtLine, captureSavedLine,
    captureRefusedLine, captureEntry, composeSecondBrain
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisSecondBrain = api;
})(typeof window !== 'undefined' ? window : globalThis);
