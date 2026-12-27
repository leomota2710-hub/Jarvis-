(function (global) {
  'use strict';

  function fold(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ').trim();
  }

  // ---------- app allowlist ----------
  // Folded alias -> canonical .app name. Main resolves the name
  // against /Applications, ~/Applications, /System/Applications
  // (in that order) and opens the first that exists. Terminal,
  // shell and security tools are deliberately NOT here.
  const APPS = {
    'safari': 'Safari', 'chrome': 'Google Chrome',
    'google chrome': 'Google Chrome', 'firefox': 'Firefox',
    'spotify': 'Spotify', 'music': 'Music', 'musica': 'Music',
    'apple music': 'Music', 'notes': 'Notes', 'notas': 'Notes',
    'calendar': 'Calendar', 'calendario': 'Calendar',
    'agenda': 'Calendar', 'mail': 'Mail', 'email': 'Mail',
    'correio': 'Mail', 'messages': 'Messages',
    'mensagens': 'Messages', 'whatsapp': 'WhatsApp',
    'finder': 'Finder', 'arquivos': 'Finder', 'ficheiros': 'Finder',
    'photos': 'Photos', 'fotos': 'Photos', 'maps': 'Maps',
    'mapas': 'Maps', 'calculator': 'Calculator',
    'calculadora': 'Calculator', 'clock': 'Clock',
    'relogio': 'Clock', 'preview': 'Preview', 'obsidian': 'Obsidian',
    'visual studio code': 'Visual Studio Code', 'vs code': 'Visual Studio Code',
    'code': 'Visual Studio Code', 'discord': 'Discord',
    'telegram': 'Telegram', 'slack': 'Slack', 'zoom': 'Zoom',
    'notion': 'Notion', 'treinus': 'Treinus', 'garmin': 'Garmin Connect',
    'pages': 'Pages', 'numbers': 'Numbers', 'keynote': 'Keynote',
    'weather': 'Weather', 'reminders': 'Reminders',
    'lembretes': 'Reminders'
  };
  const APP_NAMES = [...new Set(Object.values(APPS))];

  const FOLDERS = {
    'downloads': { scope: 'home', rel: 'Downloads', label: 'Downloads' },
    'documents': { scope: 'home', rel: 'Documents', label: 'Documents' },
    'documentos': { scope: 'home', rel: 'Documents', label: 'Documents' },
    'desktop': { scope: 'home', rel: 'Desktop', label: 'Desktop' },
    'ambiente de trabalho': { scope: 'home', rel: 'Desktop', label: 'Desktop' },
    'pictures': { scope: 'home', rel: 'Pictures', label: 'Pictures' },
    'imagens': { scope: 'home', rel: 'Pictures', label: 'Pictures' },
    'vault': { scope: 'vault', rel: '', label: 'jarvis-memory vault' },
    'cofre': { scope: 'vault', rel: '', label: 'jarvis-memory vault' },
    'inbox': { scope: 'vault', rel: 'Inbox', label: 'vault Inbox' },
    'memory folder': { scope: 'vault', rel: 'Memory', label: 'vault Memory' },
    'journal': { scope: 'vault', rel: 'Memory/journal', label: 'vault journal' }
  };
  const NOTES = {
    'briefing': 'Memory/briefing.md', 'training': 'Memory/training.md',
    'treino': 'Memory/training.md', 'profile': 'Memory/profile.md',
    'perfil': 'Memory/profile.md', 'agents': 'Memory/agents.md',
    'agentes': 'Memory/agents.md', 'decisions': 'Memory/decisions.md',
    'decisoes': 'Memory/decisions.md'
  };

  // ---------- URL validation (shared renderer + main) ----------
  // Special-use IPv4 ranges (RFC 6890): loopback, private,
  // link-local, CGNAT, benchmarking, documentation, multicast
  // and reserved space must never be fetched or opened.
  function isSpecialIPv4(a, b, c) {
    return a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113) ||
      a >= 224;
  }
  const SPECIAL_TLDS = new Set(['local', 'internal', 'intranet',
    'home', 'lan', 'corp', 'private', 'invalid', 'test',
    'example', 'onion', 'alt', 'localhost']);
  function isPrivateHost(host) {
    // A trailing dot is the same host ("localhost." ==
    // "localhost") — strip it before any suffix check, or every
    // check below is bypassed by one character.
    const h = String(host || '').toLowerCase()
      .replace(/^\[|\]$/g, '').replace(/\.+$/, '');
    if (!h) return true;
    if (h === 'localhost' || h.endsWith('.localhost')) return true;
    if (SPECIAL_TLDS.has(h.split('.').pop())) return true;
    if (h.includes(':')) return true; // IPv6 literals: fail closed
    const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (m) {
      const oct = m.slice(1).map(Number);
      if (oct.some(n => n > 255)) return true;
      return isSpecialIPv4(oct[0], oct[1], oct[2]);
    }
    // Embedded-IP hostnames (127.0.0.1.nip.io style) resolve to
    // private addresses despite looking public; encoded single-
    // label forms (2130706433 / 0x7f000001 as a subdomain) too.
    const parseOctet = v => /^0x/i.test(v) ? parseInt(v, 16)
      : /^0\d+$/.test(v) && /^[0-7]+$/.test(v) ? parseInt(v, 8)
      : Number(v);
    for (const quad of h.matchAll(
        /(0x[0-9a-f]+|\d{1,4})\.(0x[0-9a-f]+|\d{1,4})\.(0x[0-9a-f]+|\d{1,4})\.(0x[0-9a-f]+|\d{1,4})/g)) {
      const oct = quad.slice(1).map(parseOctet);
      if (oct.every(n => n <= 255) &&
          isSpecialIPv4(oct[0], oct[1], oct[2])) return true;
    }
    if (h.split('.').some(label =>
        /^0x[0-9a-f]+$/.test(label) || /^\d{8,}$/.test(label)))
      return true;
    return false;
  }
  // Returns normalised https href or null. https on port 443
  // only, no embedded credentials, no loopback/private/special
  // hosts (a spoken "open 192.168.1.1" must not reach a router
  // admin page, and a fetched page must not port-scan), bounded.
  function validateUrl(raw) {
    if (typeof raw !== 'string') return null;
    const s = raw.trim();
    if (!s || s.length > 2048 || /[\s<>"'`\\]/.test(s)) return null;
    let u;
    try { u = new URL(s); } catch { return null; }
    if (u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    if (u.port && u.port !== '443') return null;
    const host = u.hostname.toLowerCase().replace(/\.+$/, '');
    if (!host.includes('.') || host.includes('_')) return null;
    if (isPrivateHost(host)) return null;
    return u.href;
  }

  // ---------- duration parsing (timer, EN + PT) ----------
  const UNIT_SECONDS = {
    second: 1, seconds: 1, sec: 1, secs: 1, segundo: 1, segundos: 1,
    minute: 60, minutes: 60, min: 60, mins: 60, minuto: 60, minutos: 60,
    hour: 3600, hours: 3600, hr: 3600, hrs: 3600, hora: 3600, horas: 3600
  };
  const WORD_NUMBERS = {
    a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
    seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20,
    thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90,
    um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
    seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15,
    vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60
  };
  // "10 minutes", "1 hour 30 minutes", "meia hora", "90 seconds",
  // "1h30", "10 min". Returns seconds (5..43200) or null.
  function parseDuration(text) {
    const t = fold(text);
    if (!t) return null;
    if (/\bmeia hora\b|\bhalf an hour\b/.test(t)) return 1800;
    let total = 0, found = false;
    const hm = t.match(/\b(\d{1,2})\s*h\s*(\d{1,2})\s*(?:m|min)?\b/);
    if (hm && !/\b(hora|horas|hour|hours)\b/.test(t)) {
      total = Number(hm[1]) * 3600 + Number(hm[2]) * 60; found = true;
    } else {
      const re = /(\d+(?:[.,]\d+)?|[a-z]+)\s*(seconds?|secs?|segundos?|minutes?|mins?|minutos?|hours?|hrs?|horas?)\b/g;
      let m;
      while ((m = re.exec(t)) !== null) {
        const n = /^\d/.test(m[1])
          ? Number(m[1].replace(',', '.'))
          : WORD_NUMBERS[m[1]];
        if (!n || !UNIT_SECONDS[m[2]]) continue;
        total += n * UNIT_SECONDS[m[2]]; found = true;
      }
    }
    if (!found) return null;
    total = Math.round(total);
    if (total < 5 || total > 43200) return null;
    return total;
  }

  // ---------- tiers ----------
  // What he asks for is done at once. A card is left only for what cannot be taken
  // back: a picture of the screen or copied text leaving the Mac (no filter can tell
  // what is in them), a deleted reminder, work handed to Muse, which acts with his
  // accounts, and an order nobody could read with certainty.
  const CONFIRM_TYPES = new Set(['screen-look', 'clipboard-summarise', 'cancel-reminder', 'order']);
  const leavesForMuse = i => i.type === 'agent-task' && !!(i.bridge || i.heavy || i.needsOk);
  // An address that a model wrote, not him, is shown before it is opened.
  // He asked for the internet, but his sentence speaks of himself: he sees the exact words
  // that would leave the Mac first.
  const aboutHim = i => i.type === 'research' && !!i.web && /@|\d{6,}|(?:^|[^\wÀ-ÿ])(?:eu|mim|meus?|minhas?|i|my|me|mine)(?![\wÀ-ÿ])/i.test(i.query);
  const modelAddress = i => i.via === 'brain' && ['open-url', 'search-open-first', 'read-page'].includes(i.type);
  function tierFor(intent) {
    if (!intent) return null;
    if (intent.type === 'denied') return 'denied';
    return CONFIRM_TYPES.has(intent.type) || leavesForMuse(intent) || modelAddress(intent) || aboutHim(intent) ? 'confirm' : 'auto';
  }
  function requiresConfirmation(intent) { return tierFor(intent) === 'confirm'; }

  const remindersModule = () => global.JarvisReminders ||
    (typeof module !== 'undefined' && typeof require === 'function'
      ? (() => { try { return require('./reminders.js'); } catch { return null; } })()
      : null);
  // A reminder, or the question that completes it (which keeps the draft).
  function reminderIntent(r, lang) {
    return r.ask ? { type: 'denied', reason: 'reminder-' + r.ask, pending: 'reminder', draft: r, lang }
      : { type: 'reminder', text: r.text, due: r.due, repeat: r.repeat, lang };
  }

  function denied(reason, lang) { return { type: 'denied', reason, lang }; }

  // Strip a leading address ("Jarvis,", "hey Jarvis") and trailing
  // please / punctuation for anchored matching. Argument text is
  // taken from the ORIGINAL string where case matters (queries,
  // note text), so callers match on raw and fold only for verbs.
  function stripAddress(raw) {
    return String(raw || '').trim()
      .replace(/^(hey|ola|oi)?\s*jarvis[,:]?\s+/i, '')
      .replace(/^(please|por favor)[, ]+/i, '')
      .replace(/^(can|could|would) you\s+/i, '')
      .replace(/^(?:(?:voc[êe]|vc)\s+)?(?:pode(?:ria|s)?|podia|consegues?)\s+(?:me\s+)?/i, '')
      .replace(/^(?:me\s+)(?=abr|mostr|toc|p[õo]e|procur|busc|pesquis|anot)/i, '')
      .replace(/[, ]+(please|por favor)[.!?]*$/i, '')
      .trim();
  }

  function parseIntent(text, now) {
    const raw0 = String(text || '').trim();
    if (!raw0 || raw0.length > 600) return null;
    const raw = stripAddress(raw0);
    const t = fold(raw).replace(/[.!?]+$/, '');
    const pt = /\b(abre|abrir|mostra|pesquisa|procura|toca|anota|aponta|poe|define|temporizador|lembra|volume para|brilho|silencia|nota de|segundos|minutos|horas|cofre|cancela|confirma|clica|primeiro|primeira|resultado|ecra|tela|bloqueia|pausa|proxima|seguinte|anterior|resume|encontra|onde)\b/.test(t);
    const lang = pt ? 'pt' : 'en';
    let m;

    // ----- v0.26 Jarvis -> Muse bridge -----
    // Explicit Muse requests first: "ask Muse to send an email"
    // is a bridge job (confirm card, vault queue, Muse approval
    // gates), not the in-app send refusal below. Anchored phrasing
    // only (bridge.js); Muse mentioned in chat stays chat.
    {
      const B = global.JarvisBridge ||
        (typeof module !== 'undefined' && typeof require === 'function'
          ? (() => { try { return require('./bridge.js'); } catch { return null; } })()
          : null);
      const b = B && B.parseBridgeRequest(raw);
      if (b) return b;
    }

    // "Lembra que eu prefiro treinar de manhã" is something to know about him, not a
    // task. It waits for his approval in Memory, like any other suggestion.
    if ((m = raw.match(/^(?:lembr[ae](?:-se)?(?: de)? que|guarda que|n[aã]o (?:se )?esque[cç][ea] que|remember(?: that)?)\s+((?:(?:eu\s+)?(?:prefiro|n[aã]o gosto de|gosto de)|i (?:prefer|like|dislike))\s.{3,300})$/i)) && !/[?\n]/.test(raw)) {
      const said = m[1].replace(/[.!\s]+$/, '');
      return { type: 'remember-preference', text: said.charAt(0).toUpperCase() + said.slice(1), lang };
    }

    // ----- v0.36 reminders: before the refusals, because "delete my
    // reminder" is allowed and "remind me to send an email" is not a send.
    {
      const R = remindersModule();
      const manage = R && R.parseManage(raw);
      if (manage) return Object.assign(manage, { lang });
      const r = R && R.parse(raw, now);
      if (r) return reminderIntent(r, lang);
    }

    // ----- explicitly refused capabilities (honest, not silent) -----
    if (/^(run|execute|executa|executar|corre)\b.*\b(command|comando|shell|terminal|script)\b/.test(t) ||
        /^(open|abre|abrir)\s+(o\s+|the\s+)?(terminal|iterm|console|consola)\b/.test(t))
      return denied('shell', lang);
    if (/^(delete|remove|apaga|apagar|elimina|eliminar)\b/.test(t) &&
        !/^delete (app|cache) \d+$/.test(t))
      return denied('delete', lang);
    if (/^(send|envia|enviar|manda|mandar)\b.*\b(email|e-mail|message|mensagem|whatsapp|sms)\b/.test(t))
      return denied('send', lang);
    if (/^(set|define|poe|ajusta|muda)\b.*\b(brightness|brilho)\b/.test(t) ||
        /^(brightness|brilho)\b/.test(t))
      return denied('brightness', lang);


    {
      const D = global.JarvisDispatch ||
        (typeof module !== 'undefined' && typeof require === 'function'
          ? (() => { try { return require('./dispatch.js'); } catch { return null; } })()
          : null);
      const d = D && D.parseDispatch(raw);
      if (d) return d;
    }

    if ((m = raw.match(/^(?:look at (?:my |the )?screen and|olha para (?:o meu |o )?ecr[ãa] e)\s+(.+)$/i)))
      return { type: 'screen-look', question: m[1].trim().slice(0, 300), lang };
    if (/^(what'?s|what is|o que) (on |esta |está |ha |há )?(on |no |na )?(my |o meu |meu )?(screen|ecra|ecrã|tela)/.test(t) ||
        /^(look at|see|check|describe|olha para|ve|vê|descreve) (my |the |o meu |meu |o )?(screen|ecra|ecrã|tela)\b/.test(t) ||
        /^(take|tira|faz|make|capture|captura)\b.*\b(screenshot|screen ?shot|captura de ecra|captura de ecrã|print screen|print)\b/.test(t) ||
        /^(screenshot|screen ?shot)$/.test(t))
      return { type: 'screen-look', question: '', lang };
    if (/^(summari[sz]e|resume|resumir|read|le|lê)\b.*\b(clipboard|area de transferencia|área de transferência)\b/.test(t) ||
        /^(what'?s|o que) (in|esta|está) (my |na minha |minha )?(clipboard|area de transferencia|área de transferência)/.test(t))
      return { type: 'clipboard-summarise', lang };
    // "Na internet" asks for the answer, with its sources, not for a Google page.
    if (!/\b(?:and|then|e|depois)\s+(?:open|click|abre|abrir|clica)\b.*\b(?:first|primeir[oa])\b/i.test(raw) &&
        ((m = raw.match(/^(?:procur|busc|pesquis)(?:a|e|ar|ue|que|quise)?\s+(?:a[ií]\s+)?(?:na\s+(?:internet|web|rede)|online)\s*[:,]?\s+(?:(?:sobre|por(?!\s+qu[eê])|pelo|pela)\s+)?(.+)$/i)) ||
         (m = raw.match(/^(?:procur|busc|pesquis)(?:a|e|ar|ue|que)?\s+(?:(?:sobre|por(?!\s+qu[eê]))\s+)?(.+?)\s+(?:na\s+(?:internet|web|rede)|online)[.!?]*$/i)) ||
         (m = raw.match(/^(?:search|look)\s+(?:on\s+)?(?:the\s+internet|online)\s+(?:for\s+)?(.+)$/i)))) {
      const q = m[1].trim().replace(/[.!?]+$/, '');
      if (q.length >= 2 && q.length <= 300) return { type: 'research', query: q, web: true, lang };
    }
    // Research mode: explicit research/investigate only; ordinary
    // "research shows..." stays chat. Scout fetches real sources.
    if ((m = raw.match(/^(?:deep research|research|investigate|pesquisa|pesquise|pesquisar|investiga|investigue|investigar)[:\s]+(?:sobre\s+|about\s+|on\s+)?(.+)$/i)) &&
        !/^(shows|suggests|indicates|is|was|are|were|has|have|seems|means|can|could|will|would|should|mostra|indica|sugere|parece|significa)\b/i.test(m[1].trim())) {
      const q = m[1].trim().replace(/[.!?]+$/, '');
      // 'pesquisa por X' is the old web-search phrasing — keep it search.
      if (q.length >= 2 && q.length <= 300 && !/^(por|no google|on google|no youtube)\b/i.test(q) &&
        !/\b(and|then|e|depois)\s+(open|click|abre|abrir|clica)\b.*\b(first|primeiro)\b/i.test(q))
        return { type: 'research', query: q, lang };
    }
    if ((m = raw.match(/^(?:find|locate|where is|where'?s|procura|encontra|onde esta|onde está)\s+(?:my\s+|the\s+|o\s+|a\s+|meu\s+|minha\s+)?(?:file\s+|ficheiro\s+|arquivo\s+)?(.+)$/i)) &&
        /\b(file|ficheiro|arquivo|payslip|recibo|pdf|document|documento|photo|foto|contract|contrato)\b/i.test(raw)) {
      const q = m[1].trim().replace(/[.!?]+$/, '').replace(/\s+(file|ficheiro|arquivo)$/i, '');
      if (q && q.length <= 120) return { type: 'find-file', query: q, lang };
    }
    if ((m = t.match(/^(?:open|abre|abrir)\s+(?:file|ficheiro|arquivo|result|resultado)?\s*(\d{1,2})$/)) ||
        (m = t.match(/^(?:open|abre|abrir)\s+(?:the\s+|o\s+)?(\d{1,2})(?:st|nd|rd|th|o|a)?\s+(?:file|ficheiro|arquivo|result|resultado)$/)))
      return { type: 'open-file-result', index: Number(m[1]), lang };
    // Remember as a vault-briefing task (confirm: a write). With a time,
    // or worded as "remind me", it is a reminder (above) and rings.
    if ((m = raw.match(/^(?:remember|lembra(?:-te)?(?:\s+de)?|nao esquece|não esquece)\s+(?:that\s+|que\s+)?(.+)$/i)) &&
        !/^(what|o que)\b/i.test(raw)) {
      let text2 = m[1].trim().replace(/[.!?]+$/, '').replace(/^to\s+/i, '');
      let due = '';
      const dueM = text2.match(/\b(tomorrow|today|tonight|next week|amanha|amanhã|hoje|esta noite|semana que vem)(?![\wÀ-ÿ])/i);
      if (dueM) { due = dueM[1]; text2 = text2.replace(dueM[0], '').replace(/\s+/g, ' ').trim().replace(/^(?:to|de)\s+/i, ''); }
      if (text2.length >= 2 && text2.length <= 500)
        return { type: 'remember-task', text: text2, due, lang };
    }
    if (/^(pause|resume|play\/pause|pausa|pausar|retoma|continuar a musica|continuar a música)( (the )?(music|musica|música|spotify))?$/.test(t))
      return { type: 'media-control', action: 'play-pause', lang };
    if (/^(next|skip|proxima|próxima|seguinte)( (song|track|musica|música|faixa))?$/.test(t))
      return { type: 'media-control', action: 'next', lang };
    if (/^(previous|back|anterior|volta)( (song|track|musica|música|faixa))?$/.test(t))
      return { type: 'media-control', action: 'previous', lang };
    if (/^(stop|para|parar)( (the )?(music|musica|música|spotify))$/.test(t))
      return { type: 'media-control', action: 'stop', lang };
    if (/^(lock|bloqueia|tranca)( (the|my|o|meu))? ?(screen|mac|ecra|ecrã|computador)?$/.test(t) &&
        /\b(lock|bloqueia|tranca)\b/.test(t) && /\b(screen|mac|ecra|ecrã|computador)\b/.test(t))
      return { type: 'lock-screen', lang };
    // Read/summarise a page by URL; no URL -> ask (pending).
    if (/^(read|summari[sz]e|resume|le|lê)\s+(this\s+|esta\s+)?(page|pagina|página|site|article|artigo)$/.test(t))
      return { type: 'denied', reason: 'page-url', pending: 'read-page', lang };
    if ((m = raw.match(/^(?:read|summari[sz]e|resume|le|lê)\s+(?:this\s+|esta\s+)?(?:page\s+|pagina\s+|página\s+|site\s+|article\s+|artigo\s+)?(\S+)$/i)) &&
        (/^https:/i.test(m[1]) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(m[1]))) {
      const url = validateUrl(/^https:/i.test(m[1]) ? m[1] : 'https://' + m[1]);
      return url ? { type: 'read-page', url, lang } : denied('url', lang);
    }

    // ----- volume (confirm tier; fixed osascript in main) -----
    if (/^(mute|silencia|silenciar|cala o som)$/.test(t))
      return { type: 'volume', level: 0, lang };
    if (/^(unmute|tira o silencio|poe o som)$/.test(t))
      return { type: 'volume', level: 30, lang };
    if ((m = t.match(/^(?:set\s+)?(?:the\s+)?volume\s+(?:to\s+|para\s+|em\s+)?(\d{1,3})\s*%?$/)) ||
        (m = t.match(/^(?:define|poe|ajusta|muda)\s+(?:o\s+)?volume\s+(?:para\s+|em\s+)?(\d{1,3})\s*%?$/))) {
      const level = Number(m[1]);
      if (level > 100) return denied('volume-range', lang);
      return { type: 'volume', level, lang };
    }
    if (/^(volume up|turn (the )?volume up|aumenta o volume|volume mais alto)$/.test(t))
      return { type: 'volume', delta: 10, lang };
    if (/^(volume down|turn (the )?volume down|baixa o volume|diminui o volume)$/.test(t))
      return { type: 'volume', delta: -10, lang };

    if (/^(list|show|mostra|quais sao|que)\b.*\b(timers?|temporizadores)\b/.test(t) ||
        /^(my timers|os meus timers|timers ativos)$/.test(t))
      return { type: 'list-timers', lang };
    if (/^(cancel|stop|cancela|cancelar|para|parar)\b.*\b(timers?|temporizadores)\b/.test(t))
      return { type: 'cancel-timers', lang };
    const timerMatch =
      raw.match(/^(?:set|start|create|put)\s+(?:a\s+|the\s+|an\s+)?timer\s*(?:for\s+)?(.+)$/i) ||
      raw.match(/^timer\s+(?:for\s+)?(.+)$/i) ||
      raw.match(/^(?:p[õo]e|define|cria|inicia|come[çc]a|mete)\s+(?:um\s+|o\s+)?(?:timer|temporizador)\s*(?:de\s+|para\s+)?(.+)$/i) ||
      raw.match(/^(?:temporizador|timer)\s+(?:de\s+|para\s+)?(.+)$/i) ||
      raw.match(/^remind me in\s+(.+?)(?:\s+to\s+(.+))?$/i) ||
      raw.match(/^lembra-?me\s+(?:daqui\s+)?(?:a|em)\s+(.+?)(?:\s+de\s+(.+))?$/i);
    if (/^(set|start|create|put) (a |the |an )?timer$/.test(t) ||
        /^timer$/.test(t) ||
        /^(poe|define|cria|mete) (um |o )?(timer|temporizador)$/.test(t) ||
        /^temporizador$/.test(t))
      return { type: 'denied', reason: 'timer-duration', pending: 'timer', label: '', lang };
    if (timerMatch) {
      const rest = timerMatch[1].trim();
      const bare = rest.match(/^(\d{1,3})$/);
      const seconds = parseDuration(rest) ||
        (bare && Number(bare[1]) >= 1 && Number(bare[1]) <= 720 ? Number(bare[1]) * 60 : null);
      if (seconds) {
        let label = (timerMatch[2] || '').trim();
        if (!label) {
          const tail = rest.match(/\b(?:for|para)\s+(?:the\s+|a\s+|o\s+)?([a-zA-ZÀ-ÿ][\wÀ-ÿ ]{0,40})$/i);
          const head = rest.match(/^([a-zA-ZÀ-ÿ][\wÀ-ÿ ]{0,40}?)\s+\d/);
          const cand = (tail && !parseDuration(tail[0])) ? tail[1]
            : (head && !/^(timer|temporizador)$/i.test(head[1].trim())) ? head[1] : '';
          label = cand.replace(/\b(minutes?|mins?|minutos?|seconds?|segundos?|hours?|horas?|de|para|for)\b/gi, '').trim();
          if (/^(me|mim)$/i.test(label)) label = '';
        }
        return { type: 'timer', seconds, label: label.slice(0, 60), lang };
      }
      // No usable duration: ask AND remember (pending), keeping any
      // label ("set a timer for pasta" -> "10 minutes" completes it).
      if (/timer|temporizador|remind|lembra/.test(t)) {
        const lbl = rest.replace(/^(for|para|de)\s+(the\s+|a\s+|o\s+)?/i, '').trim();
        return { type: 'denied', reason: 'timer-duration', pending: 'timer',
          label: /^[a-zA-ZÀ-ÿ][\wÀ-ÿ ]{0,40}$/.test(lbl) ? lbl : '', lang };
      }
    }

    // ----- note capture (confirm tier: a write) -----
    if ((m = raw.match(/^(?:take a note|note down|make a note|note)\s*[:,-]?\s+(.+)$/i)) ||
        (m = raw.match(/^(?:anota|aponta|regista|guarda esta nota)\s*[:,-]?\s+(.+)$/i))) {
      const noteText = m[1].trim();
      if (noteText.length >= 2 && noteText.length <= 1000)
        return { type: 'note', text: noteText, lang };
      return denied('note-length', lang);
    }

    // ----- music (auto: opens Spotify search; honest in result) --
    if ((m = raw.match(/^play\s+(.+?)\s+on\s+spotify$/i)) ||
        (m = raw.match(/^play\s+(?:the\s+song\s+|some\s+music\s+by\s+|music\s+by\s+)(.+)$/i)) ||
        (m = raw.match(/^(?:toca|p[õo]e)\s+(?:a\s+m[úu]sica\s+|m[úu]sica\s+de\s+|m[úu]sica\s+)?(.+)$/i))) {
      const q = m[1].trim().replace(/[.!?]+$/, '');
      if (q && q.length <= 120 && !/^(music|musica)$/i.test(fold(q)))
        return { type: 'music', query: q, lang };
      return { type: 'music', query: '', lang };
    }
    if (/^(play music|play some music|put on some music|toca musica|poe musica|poe uma musica)$/.test(t))
      return { type: 'music', query: '', lang };

    // ----- compound: search + open first result (auto) -----
    // Tail = "and/then open|click the first link/result" (EN) or
    // "e/depois abre|clica no primeiro link/resultado" (PT). The
    // query capture is non-greedy but the tail is end-anchored, so
    // "search fish and chips and open first link" keeps the full
    // query, while a plain "search how to open first link" (no
    // conjunction) stays an ordinary search below.
    const FIRST_TAIL =
      '(?:,?\\s+(?:and|then|e|depois|e\\s+depois)\\s+(?:please\\s+|por\\s+favor\\s+)?' +
      '(?:(?:open|click(?:\\s+on)?|go\\s+to)\\s+(?:the\\s+)?(?:first|1st|top)\\s+(?:link|result|hit|site|page|one)?' +
      '|(?:abre|abrir|clica(?:\\s+(?:em|no|na))?|vai\\s+para)\\s+(?:o\\s+|a\\s+)?primeir[oa]\\s*(?:link|resultado|site|p[áa]gina)?))';
    const compound =
      raw.match(new RegExp('^(?:open|abre|abrir)\\s+(?:the\\s+|o\\s+)?google(?:\\.com)?[\\s,]+(?:(?:and|e)\\s+)?(?:search|pesquisa|procura|busca)\\s+(?:for\\s+|por\\s+)?(.+?)' + FIRST_TAIL + '[.!?]*$', 'i')) ||
      raw.match(new RegExp('^(?:search|google|pesquisa|procura|busca|look\\s+up)\\s+(?:(?:on|in|no|na)\\s+google\\s+)?(?:for\\s+|por\\s+)?(.+?)' + FIRST_TAIL + '[.!?]*$', 'i'));
    if (compound) {
      const q = compound[1].trim().replace(/[.!?]+$/, '')
        .replace(/\s+(?:on|in|no|na)\s+google$/i, '')
        .replace(/^["“”']|["“”']$/g, '').trim();
      if (q && q.length <= 200 && fold(q) !== 'google')
        return { type: 'search-open-first', query: q, lang };
      return { type: 'denied', reason: 'search-query',
        pending: 'search-open-first', lang };
    }
    if (/^(?:search|google|pesquisa|procura|busca)(?:\s+(?:on|in|no|na)\s+google)?(?:\s+(?:for|por))?\s*(?:,?\s+(?:and|then|e|depois)\s+(?:open|click|abre|abrir|clica)\b.*)$/i.test(raw) &&
        /\b(?:first|1st|top|primeir[oa])\b/i.test(raw))
      return { type: 'denied', reason: 'search-query',
        pending: 'search-open-first', lang };
    // Bare "open/click the first link/result" — parent resolves
    // via its remembered last search (see header). Must precede
    // the generic open-match, which would deny it as unknown.
    if (/^(?:open|click(?:\s+on)?|go\s+to)\s+(?:the\s+)?(?:first|1st|top)\s*(?:link|result|hit|site|page|one)?$/i.test(t) ||
        /^(?:abre|abrir|clica(?:\s+(?:em|no|na))?|vai\s+para)\s+(?:o\s+|a\s+)?primeir[oa]\s*(?:link|resultado|site|pagina)?$/i.test(t))
      return { type: 'open-first-result', lang };

    if (/^(open|abre|abrir)\s+(o\s+|the\s+)?google(\.com)?$/.test(t))
      return { type: 'open-url', url: 'https://www.google.com/', lang };
    if (/^(search|google|pesquisa|procura|busca)(\s+(on|in|no|na)\s+google)?$/.test(t) ||
        /^(search|pesquisa|procura|busca)\s+(on|in|no|na)\s+google\s+(for|por)$/.test(t))
      return { type: 'denied', reason: 'search-query', pending: 'search', lang };
    if ((m = raw.match(/^search\s+(?:on\s+|in\s+)?google\s+(?:for\s+)?(.+)$/i)) ||
        (m = raw.match(/^search\s+(?:the\s+web\s+)?for\s+(.+?)\s+on\s+google$/i)) ||
        (m = raw.match(/^search\s+(.+?)\s+on\s+google$/i)) ||
        (m = raw.match(/^search\s+(?:the\s+web\s+)?for\s+(.+)$/i)) ||
        (m = raw.match(/^google\s+(?:for\s+)?(.+)$/i)) ||
        (m = raw.match(/^search\s+(.+)$/i)) ||
        (m = raw.match(/^(?:pesquisa|procura|busca)\s+(?:no\s+google\s+)?(?:por\s+)?(.+?)(?:\s+no\s+google)?$/i))) {
      const q = m[1].trim().replace(/[.!?]+$/, '');
      if (q && q.length <= 200) return { type: 'search', query: q, lang };
      return { type: 'denied', reason: 'search-query', pending: 'search', lang };
    }

    // ----- open: website / app / folder / note / vault file -----
    const openMatch = raw.match(/^(?:open|launch|start|abre|abrir|inicia|lan[çc]a)\s+(?:the\s+|o\s+|a\s+|os\s+|as\s+)?(.+)$/i);
    if (openMatch) {
      const argRaw = openMatch[1].trim().replace(/[.!?]+$/, '');
      const arg = fold(argRaw).replace(/\s+(app|application|aplicacao|programa)$/, '')
        .replace(/^(app|application|aplicacao|programa)\s+/, '');
      // Dangerous scheme spelled out: refuse by name.
      if (/^[a-z][a-z0-9+.-]*:/i.test(argRaw) && !/^https:/i.test(argRaw))
        return denied('scheme', lang);
      if (/^https:/i.test(argRaw)) {
        const url = validateUrl(argRaw);
        return url ? { type: 'open-url', url, lang } : denied('url', lang);
      }
      if (/^\d{1,3}(\.\d{1,3}){3}([:/]\S*)?$/.test(argRaw))
        return denied('url', lang);
      // Bare domain: youtube.com, openai.com/chat ...
      if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(argRaw) &&
          /\.(com|org|net|io|ai|dev|app|co|pt|ie|uk|gov|edu|info|me|tv|gg|xyz)(\/|$)/i.test(argRaw)) {
        const url = validateUrl('https://' + argRaw);
        return url ? { type: 'open-url', url, lang } : denied('url', lang);
      }
      const siteMatch = arg.match(/^(?:website|site|pagina|webpage)\s+(.+)$/);
      if (siteMatch) {
        const dom = siteMatch[1].replace(/\s+/g, '');
        const url = validateUrl('https://' + dom);
        return url ? { type: 'open-url', url, lang } : denied('url', lang);
      }
      // Folder: "downloads", "downloads folder", "pasta downloads"
      const folderArg = arg.replace(/\s+(folder|pasta)$/, '')
        .replace(/^(folder|pasta)\s+/, '').replace(/^my\s+/, '').replace(/^a\s+minha\s+/, '');
      if (Object.hasOwn(FOLDERS, folderArg)) {
        const f = FOLDERS[folderArg];
        return { type: 'open-path', scope: f.scope, rel: f.rel, label: f.label, lang };
      }
      // Vault note: requires the word note/nota so panel names
      // ("open briefing", "open training") stay with the panels.
      const noteArg = arg.replace(/\s+(note|nota)$/, '')
        .replace(/^(note|nota)\s+(de\s+|do\s+|da\s+)?/, '');
      if (noteArg !== arg && Object.hasOwn(NOTES, noteArg))
        return { type: 'open-path', scope: 'vault', rel: NOTES[noteArg],
          label: NOTES[noteArg], lang };
      // Explicit relative vault/home file: Memory/training.md
      if (/^[\wÀ-ÿ][\wÀ-ÿ .-]*(\/[\wÀ-ÿ][\wÀ-ÿ .-]*)+\.(md|txt|pdf|png|jpg|jpeg)$/i.test(argRaw) &&
          !argRaw.includes('..'))
        return { type: 'open-path', scope: 'vault', rel: argRaw,
          label: argRaw, lang };
      if (argRaw.includes('..') || argRaw.startsWith('/') || argRaw.startsWith('~'))
        return denied('path', lang);
      // App allowlist (exact alias only).
      if (Object.hasOwn(APPS, arg)) return { type: 'open-app', app: APPS[arg], lang };
      // "open <something>" we cannot do safely: say so instead of
      // letting the brain pretend. Panel names are excluded by
      // app.js ordering only if we return null for them here.
      if (/^(projects?|projetos|briefing|memory|memoria|agents?|agentes|flights?|voos|training|treino|saude|health|snus|channel|canal|panel|painel|settings|definicoes|menu|chat|second brain|segundo cerebro|office|escritorio|watchtower|hands|maos)$/.test(arg))
        return null;
      return denied('open-unknown', lang);
    }
    return null;
  }

  // Answer to a pending question Jarvis just asked ("How long?" /
  // "Search for what?"). Only consulted while that prompt is live,
  // so a bare "10 minutes" never hijacks ordinary conversation.
  function parsePendingReply(text, pending, now) {
    if (!pending || !pending.kind) return null;
    const raw = stripAddress(text);
    const t = fold(raw).replace(/[.!?]+$/, '');
    if (!t || /^(cancel|cancela|never mind|esquece|deixa)$/.test(t)) return null;
    if (pending.kind === 'timer') {
      const full = parseIntent(raw);
      if (full && full.type === 'timer') return full;
      const bare = t.match(/^(\d{1,3})$/);
      const seconds = parseDuration(raw) ||
        (bare && Number(bare[1]) >= 1 && Number(bare[1]) <= 720 ? Number(bare[1]) * 60 : null);
      if (!seconds) return null;
      return { type: 'timer', seconds, label: pending.label || '',
        lang: pending.lang || 'en' };
    }
    if (pending.kind === 'reminder') {
      // A complete new request replaces the question.
      if (parseIntent(raw, now)) return null;
      const R = remindersModule();
      const r = R && R.complete(pending.draft, raw, now);
      return r ? reminderIntent(r, pending.lang || 'en') : null;
    }
    if (pending.kind === 'read-page') {
      const q = raw.trim().replace(/[.!?]+$/, '');
      const url = validateUrl(/^https:/i.test(q) ? q : 'https://' + q);
      return url ? { type: 'read-page', url, lang: pending.lang || 'en' } : null;
    }
    if (pending.kind === 'search' || pending.kind === 'search-open-first') {
      const q = raw.trim().replace(/[.!?]+$/, '');
      if (!q || q.length > 200) return null;
      return { type: pending.kind, query: q, lang: pending.lang || 'en' };
    }
    return null;
  }

  // Spoken/typed answer to a pending confirm card. Only consulted
  // while a card is pending, and only exact short replies count.
  // loose: the card is the last thing said, so everyday yes and no count too.
  function parseConfirmReply(text, loose) {
    const t = fold(stripAddress(text)).replace(/[.!?]+$/, '');
    if (loose) {
      const w = t.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
      if (/^(?:(?:sim|yes|ok|okay|claro|isso|isso ai|pode|pode sim|pode ser|pode ir|pode mandar|pode fazer|manda|manda ver|manda bala|bora|vai|vai la|vai em frente|beleza|blz|fechou|com certeza|por favor|please|sure|of course|do it|go|go for it|sounds good|jarvis)(?: |$))+$/.test(w) && !/^(?:por favor|please|jarvis| )+$/.test(w)) return 'confirm';
      if (/^(?:(?:nao|no|melhor nao|agora nao|nao precisa|nao quero|deixa|deixa pra la|deixa quieto|esquece|cancela|para|not now|don't|leave it|jarvis|obrigado|obrigada|thanks)(?: |$))+$/.test(w) && !/^(?:jarvis|obrigad[oa]|thanks)$/.test(w)) return 'cancel';
    }
    if (/^(confirm|confirmed|yes|yeah|do it|go ahead|confirma|confirmo|sim|faz isso|pode|podes)$/.test(t))
      return 'confirm';
    if (/^(cancel|cancelled|no|nope|stop|never mind|cancela|cancelar|nao|para|deixa|esquece)$/.test(t))
      return 'cancel';
    return null;
  }

  function fmtDuration(seconds) {
    const s = Math.max(0, Math.round(seconds));
    const h = Math.floor(s / 3600), min = Math.floor((s % 3600) / 60), sec = s % 60;
    if (h) return h + 'h' + (min ? ' ' + min + 'm' : '');
    if (min) return min + 'm' + (sec ? ' ' + sec + 's' : '');
    return sec + 's';
  }

  // Exact action description for the confirm card / result line.
  function describeIntent(intent, lang) {
    const pt = (lang || intent.lang) === 'pt';
    switch (intent.type) {
      case 'open-app': return pt ? 'Abrir a app ' + intent.app : 'Open the ' + intent.app + ' app';
      case 'open-url': return (pt ? 'Abrir ' : 'Open ') + intent.url;
      case 'open-path': return (pt ? 'Abrir ' : 'Open ') + intent.label;
      case 'search': return (pt ? 'Pesquisar no Google: ' : 'Search Google for: ') + intent.query;
      case 'search-open-first': return pt
        ? 'Pesquisar no Google e abrir o primeiro resultado: ' + intent.query
        : 'Search Google and open the first result: ' + intent.query;
      case 'open-first-result': return pt
        ? 'Abrir o primeiro resultado da última pesquisa'
        : 'Open the first result of the last search';
      case 'music': return intent.query
        ? (pt ? 'Abrir o Spotify e pesquisar: ' : 'Open Spotify and search: ') + intent.query
        : (pt ? 'Abrir o Spotify' : 'Open Spotify');
      case 'note': return (pt ? 'Guardar esta nota no Inbox do cofre: "' : 'Save this note to the vault Inbox: "') + intent.text + '"';
      case 'timer': return (pt ? 'Timer de ' : 'Timer for ') + fmtDuration(intent.seconds) +
        (intent.label ? ' — ' + intent.label : '');
      case 'reminder': return (pt ? 'Lembrete: ' : 'Reminder: ') + intent.text + ', ' +
        remindersModule().whenLabel(intent, pt ? 'pt' : 'en');
      case 'list-reminders': return pt ? 'Mostrar os lembretes' : 'Show the reminders';
      case 'snooze-reminder': return pt ? 'Adiar o lembrete por ' + intent.minutes + ' min' : 'Snooze the reminder for ' + intent.minutes + ' min';
      case 'cancel-reminder': return intent.all ? (pt ? 'Cancelar todos os lembretes' : 'Cancel all reminders')
        : (pt ? 'Cancelar o lembrete: ' : 'Cancel the reminder: ') + intent.query;
      case 'list-timers': return pt ? 'Mostrar os timers ativos' : 'Show active timers';
      case 'cancel-timers': return pt ? 'Cancelar todos os timers ativos' : 'Cancel all active timers';
      case 'volume': return intent.level != null
        ? (pt ? 'Pôr o volume em ' : 'Set the volume to ') + intent.level + '%'
        : (pt ? 'Ajustar o volume ' : 'Adjust the volume ') +
          (intent.delta > 0 ? '+' : '') + intent.delta + '%';
      case 'screen-look': return pt ? 'Capturar o ecrã e enviar a imagem ao cérebro de visão para descrever (não fica guardada)' : 'Capture the screen and send the image to the vision brain to describe (not saved)';
      case 'clipboard-summarise': return pt ? 'Ler a área de transferência e resumir com o cérebro (sem memória/histórico)' : 'Read the clipboard and summarise it with the brain (no memory/history sent)';
      case 'remember-preference': return (pt ? 'Guardar na memória: ' : 'Keep in memory: ') + intent.text;
      case 'research': return (pt ? 'Pesquisar: ' : 'Research: ') + intent.query;
      case 'read-page': return (pt ? 'Ler e resumir esta página (sem memória/histórico): ' : 'Read and summarise this page (no memory/history sent): ') + intent.url;
      case 'find-file': return (pt ? 'Procurar ficheiro: ' : 'Find file: ') + intent.query;
      case 'open-file-result': return (pt ? 'Abrir o ficheiro ' : 'Open file ') + intent.index + (pt ? ' da lista' : ' from the list');
      case 'remember-task': return (pt ? 'Guardar no briefing do cofre: "' : 'Save to the vault briefing: "') + intent.text + '"' + (intent.due ? ' (' + intent.due + ')' : '');
      case 'media-control': return (pt ? 'Controlo de música: ' : 'Media control: ') + intent.action;
      case 'lock-screen': return pt ? 'Bloquear o ecrã do Mac' : 'Lock the Mac screen';
      case 'agent-task':
        if (intent.bridge) return pt
          ? 'Enviar ao Muse pela ponte: ' + intent.task +
            ' (fila no cofre Memory/tasks.md + sincronização automática; o Muse verifica mais ou menos a cada 15 minutos e aprovações acontecem no chat do Muse)'
          : 'Send to Muse via the bridge: ' + intent.task +
            ' (queued in vault Memory/tasks.md + auto-sync; Muse checks about every 15 minutes and approvals happen in Muse chat)';
        return pt
        ? 'Atribuir ao ' + intent.agent + ': ' + intent.task +
          ' (fila no cofre Memory/tasks.md; trabalho guardado no cofre' +
          (intent.heavy ? '; execução pesada vai para o Muse' : '') + ')'
        : 'Assign to ' + intent.agent + ': ' + intent.task +
          ' (queued in vault Memory/tasks.md; work product saved to vault' +
          (intent.heavy ? '; heavy execution handed to Muse' : '') + ')';
      case 'order': return (pt ? 'Ordem para ' : 'Order for ') + (typeof intent.label === 'string' ? intent.label : intent.label[pt ? 'pt' : 'en']) + ': ' + intent.goal +
        (intent.cost ? (pt ? ' (custo estimado: ' : ' (estimated cost: ') + intent.cost + ')' : '');
      default: return intent.type;
    }
  }

  function deniedLine(intent, lang) {
    const pt = (lang || intent.lang) === 'pt';
    const lines = {
      'shell': pt ? 'Não corro comandos de terminal nem abro o Terminal, senhor — as minhas mãos são uma lista fixa de ações seguras. Diz "o que consegues controlar?" para veres a lista.'
        : 'I do not run shell commands or open Terminal, Sir — my hands are a fixed allowlist of safe actions. Say "what can you control?" for the list.',
      'delete': pt ? 'Não apago ficheiros de dentro da app, senhor — pela ponte, diz "pede ao Muse para apagar..." e ele trata disso com o teu OK. Só a lista do Mac health move uma app/cache exata para o Lixo, depois de confirmares o caminho.'
        : 'I do not delete files from inside the app, Sir — via the bridge, say "ask Muse to delete..." and he handles it with your OK. Only the Mac health list moves one exact app/cache to the Trash, after you confirm the path.',
      'send': pt ? 'Não envio emails nem mensagens de dentro da app, senhor — mas pela ponte consigo: diz "pede ao Muse para enviar..." e ele trata disso com o teu OK no chat do Muse.'
        : 'I do not send email or messages from inside the app, Sir — but via the bridge I can: say "ask Muse to send..." and he handles it with your OK in Muse chat.',
      'page-url': pt ? 'Qual é o endereço da página, senhor? Cola o link, ou copia o texto e diz "resume a área de transferência".'
        : 'What is the page address, Sir? Paste the link, or copy the text and say "summarise my clipboard".',
      'brightness': pt ? 'O brilho do ecrã não tem uma forma segura e padrão de controlar em Macs Intel, senhor — usa as teclas F1/F2. O volume consigo: "volume para 40".'
        : 'Screen brightness has no safe standard control on Intel Macs, Sir — F1/F2 keys it is. Volume I can do: "set volume to 40".',
      'scheme': pt ? 'Só abro sites https, senhor — esse tipo de link está bloqueado por segurança.'
        : 'I only open https websites, Sir — that kind of link is blocked for safety.',
      'url': pt ? 'Esse endereço não passou na verificação de segurança (só https público, sem credenciais embutidas), senhor.'
        : 'That address did not pass the safety check (public https only, no embedded credentials), Sir.',
      'path': pt ? 'Só abro pastas conhecidas e notas dentro do cofre, senhor — caminhos absolutos ou com ".." estão bloqueados.'
        : 'I only open known folders and notes inside the vault, Sir — absolute paths and ".." are blocked.',
      'open-unknown': pt ? 'Isso não está na minha lista de apps/pastas que posso abrir, senhor. Posso abrir apps comuns (Safari, Spotify, Obsidian, Notas…), sites https, pastas conhecidas e notas do cofre — diz "o que consegues controlar?".'
        : 'That is not on my list of apps/folders I can open, Sir. I can open common apps (Safari, Spotify, Obsidian, Notes…), https sites, known folders and vault notes — say "what can you control?".',
      'reminder-time': pt ? 'A que horas devo lembrar, senhor?' : 'At what time should I remind you, Sir?',
      'reminder-future': pt ? 'Esse horário já passou, senhor. Para quando devo marcar?' : 'That time has already passed, Sir. When should I set it for?',
      'reminder-text': pt ? 'Do que devo lembrar, senhor?' : 'What should I remind you of, Sir?',
      'timer-duration': pt ? 'Quanto tempo, senhor? Diz só a duração — por exemplo "10 minutos".'
        : 'How long, Sir? Just say the duration — for example "10 minutes".',
      'search-query': pt ? 'Pesquisar o quê no Google, senhor?'
        : 'Search Google for what, Sir?',
      'no-last-search': pt ? 'Ainda não tenho uma pesquisa anterior nesta sessão, senhor — diz-me o que pesquisar e abro logo o primeiro resultado.'
        : 'I have no earlier search this session yet, Sir — tell me what to search and I will open the first result straight away.',
      'note-length': pt ? 'Essa nota é demasiado longa ou curta para guardar assim, senhor — tenta uma frase mais curta.'
        : 'That note is too long or too short to file like that, Sir — try a shorter line.',
      'volume-range': pt ? 'O volume vai de 0 a 100, senhor.' : 'Volume runs 0 to 100, Sir.'
    };
    return lines[intent.reason] || (pt ? 'Não consigo fazer isso com segurança, senhor.' : 'I cannot do that safely, Sir.');
  }

  // Google "I'm Feeling Lucky" URL for search-open-first /
  // open-first-result execution: btnI makes Google redirect to
  // the top result instead of showing the results page. Pure and
  // bounded like the query slot; null for an unusable query.
  // Parent: hands.openUrl(luckyUrl(query)) after remembering the
  // query as lastSearch (btnI can still land on results — see
  // header caveat — so the retry path must stay available).
  function luckyUrl(query) {
    if (typeof query !== 'string') return null;
    const q = query.trim();
    if (!q || q.length > 200) return null;
    return 'https://www.google.com/search?q=' + encodeURIComponent(q) +
      '&btnI=' + encodeURIComponent("I'm Feeling Lucky").replace(/'/g, '%27');
  }

  const api = { APPS, APP_NAMES, FOLDERS, NOTES, fold, validateUrl,
    isPrivateHost, parseDuration, parseIntent, parseConfirmReply, parsePendingReply, reminderIntent,
    tierFor, requiresConfirmation, describeIntent, deniedLine, fmtDuration, luckyUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisIntents = api;
})(typeof window !== 'undefined' ? window : globalThis);
