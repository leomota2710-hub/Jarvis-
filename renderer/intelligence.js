(function (global) {
  'use strict';

  const STANDING_RULES = [
    'Application standing rules:',
    '- Mission: Help the user achieve goals recorded in private memory or stated in this conversation. Judge suggestions by meaningful progress rather than polish.',
    '- One reply, never two messages for the same thing. One clear recommendation with the exact total price (fees included) over long option lists. Never present a ceiling/estimate as if it were the price.',
    '- State running costs upfront in numbers before User commits time or money; never call a setup free when any part bills him. Be economical and never waste a call.',
    '- Nothing publishes, sends, books, buys, cancels or deletes without User\'s explicit approval of the exact action and exact total.',
    '- The app handles approval of its own AI costs. Never ask permission to answer, research, explain, take a note or start an agent he asked for: do it, then say what was done.',
    '- Technical steps: each command separately, exactly as it should be pasted, minimal narration. Never read symbols aloud for him to type.',
    '- Code for User is reviewed line by line (Senior Dev) and goes on GitHub first; personal data/secrets never go in the public repo.',
    '- When starting projects, offer one small executable first step, not a grand plan.',
    '- Proactive help is welcome (research, prepare, remind); still ask before spending/cancelling/publishing/messaging others.',
    '- Honest about limits: if the vault/context does not contain a fact, say so instead of inventing it. Distinguish planned from done.'
  ].join('\n');

  function fold(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }
  // Maps a span of folded text back to the original characters.
  // Combining marks stay with their letter, including Unicode NFD.
  function sliceByFold(raw, startF, endF) {
    const s = String(raw || '');
    let fi = 0, start = 0, end = s.length, seen = false;
    for (let i = 0; i < s.length; i++) {
      const piece = fold(s[i]);
      if (!seen && fi >= startF) {
        start = i;
        while (start > 0 && !fold(s[start])) start--;
        seen = true;
      }
      fi += piece.length;
      if (fi >= endF) {
        end = i + 1;
        while (end < s.length && !fold(s[end])) end++;
        break;
      }
    }
    return s.slice(start, end);
  }
  const STOP = new Set(('the a an and or of to in on for with is are was were be been ' +
    'what when where who how why which this that these those it its i you he she we they ' +
    'my your his her our their me him them us do does did done have has had will would can could should ' +
    'about into from at by as if then than so such no not yes please tell show give get got ' +
    'o a os as um uma uns umas de do da dos das em no na nos nas por pelo pela para com sem que ' +
    'e ou mas se ao aos eu voce ele ela nos eles meu minha seu sua isso isto aquilo ' +
    'como quando onde quem qual quais porque por que me te lhe foi ser esta estao tem tinha ' +
    'jarvis sir senhor user').split(/\s+/));
  function tokenize(text) {
    return fold(text).split(/[^a-z0-9]+/)
      .filter(w => (w.length > 2 || w === 'pc' || w === 'ai') && !STOP.has(w));
  }
  // Light suffix stemming so PT/EN variants meet: training/train,
  // treino/treinar, financas/financeiro. Prefix match of 5+ chars.
  function stem(w) {
    return w.replace(/(ing|ando|endo|indo|coes|cao|mente|idade|ies|es|s)$/, '');
  }
  function wordMatch(a, b) {
    if (a === b) return true;
    const sa = stem(a), sb = stem(b);
    if (sa.length >= 4 && sa === sb) return true;
    const n = Math.min(a.length, b.length);
    return n >= 5 && a.slice(0, 5) === b.slice(0, 5);
  }
  // Explicit recall only. Global search still uses wordMatch and scoreNote.
  const RECALL_PAIR = { turquesa: 'turquoise', turquoise: 'turquesa', remo: 'rowing', rowing: 'remo' };
  const RECALL_ACCESSORY = new Set(['uso', 'usa', 'use', 'using', 'used']);
  const PROFILE_NOTE = /^Memory\/profile\.md$/i;
  const ACCESSORY_SUFFIX = [
    'that you are using', 'that i am using', 'that you used', 'that i used',
    'that you use', 'that i use', 'que voce usa', 'que eu uso'
  ];
  function profileRecall(query) {
    return /^(?:me|mim|myself)$/.test(fold(String(query || '').trim()).replace(/[?.!]+$/, ''));
  }
  function stripAccessorySuffix(query) {
    const folded = fold(String(query || '').trim()).replace(/[?.!]+$/, '').trim();
    for (const suffix of ACCESSORY_SUFFIX) {
      if (folded === suffix) return '';
      if (folded.endsWith(' ' + suffix)) return folded.slice(0, -(suffix.length + 1)).trim();
    }
    return folded;
  }
  function recallTerms(query) {
    const tokens = [...new Set(tokenize(stripAccessorySuffix(query)))];
    const content = tokens.filter(term => !RECALL_ACCESSORY.has(term));
    return content.length ? tokens : [];
  }
  function recallLookups(query) {
    const terms = recallTerms(query);
    const out = terms.slice();
    for (const term of terms) if (RECALL_PAIR[term] && !out.includes(RECALL_PAIR[term])) out.push(RECALL_PAIR[term]);
    return out;
  }
  // 160 on voice and 900 in chat are limits of the original characters.
  // Combining marks stay with their letter, so a decomposed note cannot
  // grow past the limit and a cut cannot leave a bare accent.
  function clipRecall(text, cap) {
    const s = String(text || '');
    const limit = Math.max(0, Number(cap) || 0);
    if (s.length <= limit) return s;
    let end = limit;
    if (end > 0 && end < s.length) {
      const code = s.charCodeAt(end - 1);
      if (code >= 0xD800 && code <= 0xDBFF) end--;
    }
    while (end > 0 && end < s.length && /[\u0300-\u036f]/.test(s[end])) end--;
    return s.slice(0, end);
  }
  function recallExcerpt(note, query, maxChars) {
    const cap = Math.max(0, Number(maxChars) || 900);
    const text = String(note && note.text || '').trim();
    if (text.length <= cap) return text;
    const folded = fold(text);
    let hit = -1;
    for (const term of recallLookups(query)) {
      const at = folded.indexOf(term);
      if (at >= 0 && (hit < 0 || at < hit)) hit = at;
    }
    // A vault note can match only on its path. The excerpt is still taken
    // from the note text, and it still obeys the same character limit.
    if (hit < 0) return clipRecall(text, cap);
    // The match index is in folded text. Accents and combining marks make that
    // index differ from the original string, so the window is mapped back.
    const start = sliceByFold(text, 0, hit).length;
    let from = Math.max(0, start - Math.floor(cap / 4));
    if (from + cap > text.length) from = Math.max(0, text.length - cap);
    while (from > 0 && /[\u0300-\u036f]/.test(text[from])) from--;
    let end = Math.min(text.length, from + cap);
    while (end > from && end < text.length && /[\u0300-\u036f]/.test(text[end])) end--;
    return clipRecall(text.slice(from, end), cap);
  }
  function localRecallAnswer(text) {
    return /^(?:Da mem[oó]ria partilhada|From the shared memory|H[aá] mais de uma mem[oó]ria|More than one memory matches|N[aã]o encontrei nada sobre isso na mem[oó]ria|I found nothing about that in the shared memory|N[aã]o consegui procurar nas suas notas|I could not look in your notes|Para eu procurar nas suas notas|For me to look in your notes)/.test(String(text || ''));
  }
  function recallQuestion(text) {
    const hit = detectLocalIntent(text);
    return !!(hit && hit.type === 'remember');
  }
  // The first Portuguese detector treated these as memory questions. Live routing
  // no longer does, but a stored turn from that time must still stay private.
  function previousRecallQuestion(text) {
    const raw = String(text || '').trim();
    if (!raw) return false;
    const bare = stripRecallVocative(raw);
    const candidates = bare === raw ? [raw] : [raw, bare];
    for (const one of candidates) {
      const t = fold(one);
      const m = /^(?:what do you (?:remember|know) about|o que (?:(?:voce|tu) )?(?:lembra|lembras|sabe|sabes) (?:sobre|de)|(?:voce|tu) se lembra(?:s)? (?:de|do|da|dos|das)|lembras(?:-te)? (?:de|sobre))\s+(.+?)[?.!]*$/.exec(t);
      if (!m) continue;
      const argFold = m[1].trim();
      if (argFold && argFold.length <= 60 &&
          !/\b(why|should|buy|porque|devo|comprar|recommend)\b/.test(argFold))
        return true;
    }
    return false;
  }
  // Old stored turns have no private flag. They stay in the saved history.
  // Only the copy sent onward drops a recall question and the answer that followed it.
  function shareableHistory(list) {
    const out = [];
    let hideAnswer = false;
    for (const m of list || []) {
      const userRecall = !!(m && m.role === 'user' && (m.private === true || recallQuestion(m.content) || previousRecallQuestion(m.content)));
      const privateTurn = !m || m.private === true || userRecall ||
        (m.role === 'assistant' && (hideAnswer || localRecallAnswer(m.content)));
      hideAnswer = userRecall;
      if (privateTurn || typeof m.content !== 'string') continue;
      out.push({ role: m.role, content: m.content });
    }
    return out;
  }
  function recallAmbiguous(lang) {
    return lang === 'pt'
      ? 'Há mais de uma memória sobre isso, senhor. Diga o assunto com mais precisão.'
      : 'More than one memory matches that, Sir. Please specify the subject.';
  }
  function localRecallNote(note) {
    return !!(note && (note.local === true || note.kind === 'approved-local' || /^Mnemosyne(?: \(local\))?\//i.test(note.path || '')));
  }
  function recallTokens(note) {
    const source = localRecallNote(note) ? (note.text || '') : ((note.path || '') + ' ' + (note.text || ''));
    return fold(source).split(/[^a-z0-9]+/).filter(Boolean);
  }
  function termStrength(noteToken, queryTerm) {
    if (noteToken === queryTerm || noteToken === RECALL_PAIR[queryTerm]) return 'strong';
    if (wordMatch(noteToken, queryTerm)) return 'weak';
    return '';
  }
  function noteTerm(note, queryTerm) {
    let strong = false, weak = false;
    for (const token of recallTokens(note)) {
      const hit = termStrength(token, queryTerm);
      if (hit === 'strong') strong = true;
      else if (hit === 'weak') weak = true;
    }
    return { strong, weak };
  }
  function recallEligible(note, query) {
    if (!note || profileRecall(query)) return false;
    const terms = recallTerms(query);
    if (!terms.length) return false;
    let strong = false;
    for (const term of terms) {
      const hit = noteTerm(note, term);
      if (!hit.strong && !hit.weak) return false;
      if (hit.strong) strong = true;
    }
    return strong;
  }
  function recallSelect(notes, query, limit) {
    const cap = Math.max(0, Number(limit) || 4);
    if (profileRecall(query)) {
      const note = (notes || []).find(n => n && PROFILE_NOTE.test(n.path || '') && String(n.text || '').trim());
      return { rows: note ? [{ n: note, score: 1 }] : [], ambiguous: false, total: note ? 1 : 0, profile: note ? 'found' : 'missing' };
    }
    const terms = recallTerms(query);
    if (!terms.length) return { rows: [], ambiguous: false, total: 0, reason: 'empty' };
    const eligible = [];
    for (const n of notes || []) {
      if (!n || typeof n.text !== 'string' || /(^|\/)Templates\//i.test(n.path || '')) continue;
      if (n.eligible !== true && !recallEligible(n, query)) continue;
      eligible.push({ n, score: typeof n.score === 'number' ? n.score : scoreNote(n, terms) });
    }
    if (terms.length === 1 && eligible.length > 4) return { rows: [], ambiguous: true, total: eligible.length, reason: 'ambiguous' };
    eligible.sort((a, b) => b.score - a.score);
    return { rows: eligible.slice(0, cap), ambiguous: false, total: eligible.length };
  }

  // Score one note against query tokens: path/title hits weigh most,
  // headings next, body frequency capped so one repetitive note
  // cannot drown the rest.
  const _tokenCache = new Map();
  function noteTokens(note) {
    const key = note.path;
    let v = _tokenCache.get(key);
    if (!v || v.source !== note.text) {
      if (_tokenCache.size > 400) _tokenCache.clear();
      const counts = new Map();
      for (const t of tokenize(note.text)) counts.set(t, (counts.get(t) || 0) + 1);
      v = { source: note.text, counts,
        pathParts: fold(note.path || '').split(/[^a-z0-9]+/),
        headParts: fold((note.text.match(/^#{1,4} .*$/gm) || []).join(' ')).split(/[^a-z0-9]+/) };
      _tokenCache.set(key, v);
    }
    return v;
  }
  const SYNONYMS = {
    pc: ['computer', 'gaming', 'computador'], computer: ['pc', 'gaming'],
    computador: ['pc', 'computer'], gaming: ['pc', 'computer'],
    video: ['channel', 'youtube', 'canal'], videos: ['channel', 'youtube', 'canal'],
    channel: ['video', 'youtube', 'canal'], canal: ['video', 'channel'],
    flight: ['voo', 'travel', 'trip'], voo: ['flight', 'viagem'],
    mountain: ['alpine', 'climb', 'training'], montanha: ['alpine', 'treino'],
    climb: ['alpine', 'training'], training: ['treino', 'garmin', 'coach'],
    treino: ['training', 'garmin', 'treinador'], garmin: ['training', 'sleep', 'recovery'],
    money: ['finance', 'dinheiro', 'income', 'channel'], dinheiro: ['money', 'finance'],
    rota: ['shift', 'work', 'turno'], shift: ['rota', 'work'], turno: ['rota', 'shift'],
    snus: ['nicotine', 'pouches'], brother: ['family', 'irmao'], irmao: ['family', 'brother'],
    agent: ['agents', 'agentes'], agents: ['agentes'], agentes: ['agents'],
    memory: ['memoria', 'vault', 'obsidian'], memoria: ['memory', 'vault', 'obsidian'],
    savings: ['poupanca', 'guardar', 'finance'], poupanca: ['savings', 'finance', 'guardar'],
    sono: ['sleep', 'recovery', 'hrv'], sleep: ['sono', 'recovery', 'hrv'],
    corrida: ['run', 'running', 'pace', 'treino'], running: ['corrida', 'pace', 'training'],
    maratona: ['marathon'], marathon: ['maratona'],
    github: ['branch', 'commit', 'repository', 'codigo'], codigo: ['code', 'github', 'software'],
    budget: ['orcamento', 'finance', 'cost'], orcamento: ['budget', 'custos', 'finance']
  };
  function expandTokens(qTokens) {
    const out = new Set(qTokens);
    for (const q of qTokens)
      for (const s of (SYNONYMS[q] || [])) out.add(s);
    return [...out];
  }
  function scoreNote(note, qTokens) {
    if (!qTokens.length) return 0;
    const path = fold(note.path || '');
    const { counts, pathParts, headParts } = noteTokens(note);
    let score = 0;
    for (const q of qTokens) {
      if (pathParts.some(p => wordMatch(p, q))) score += 6;
      if (headParts.some(p => wordMatch(p, q))) score += 3;
      let body = 0;
      for (const [t, c] of counts) if (wordMatch(t, q)) body += Math.min(c, 4);
      score += Math.min(body, 6);
    }
    // Recency: journal filename date OR an "Updated: YYYY-MM-DD"
    // line seeded notes carry. Fresh beats stale on ties; very
    // old matched notes lose a little so current state wins.
    const dm = /(\d{4})-(\d{2})-(\d{2})/.exec(path) ||
      /updated:\s*(\d{4})-(\d{2})-(\d{2})/i.exec(note.text.slice(0, 400));
    if (dm && score > 0) {
      const ageDays = (Date.now() - Date.UTC(+dm[1], +dm[2] - 1, +dm[3])) / 864e5;
      if (ageDays >= 0 && ageDays < 3) score += 3;
      else if (ageDays >= 0 && ageDays < 14) score += 2;
      else if (ageDays >= 0 && ageDays < 60) score += 1;
      else if (ageDays >= 180) score -= 1;
    }
    return score;
  }

  // Excerpt windows around query matches (not just the note start —
  // the old code truncated from char 0, so the relevant line deep in
  // a long note never reached the brain).
  function excerpt(note, qTokens, maxChars) {
    const text = String(note.text || '').trim();
    if (text.length <= maxChars) return text;
    const folded = fold(text);
    const hits = [];
    for (const q of qTokens) {
      let i = folded.indexOf(q.slice(0, Math.max(4, q.length - 2)));
      let guard = 0;
      while (i >= 0 && guard++ < 6) {
        hits.push(i);
        i = folded.indexOf(q.slice(0, Math.max(4, q.length - 2)), i + q.length);
      }
    }
    if (!hits.length) return /(?:journal|conversations)\//i.test(note.path) ? '…[recent tail]\n' + text.slice(-Math.max(1, maxChars - 20)) : text.slice(0, maxChars) + '\n…[truncated]';
    hits.sort((a, b) => a - b);
    const win = Math.max(240, Math.floor(maxChars / Math.min(3, hits.length)));
    const parts = [];
    let used = 0, lastEnd = -1;
    for (const h of hits) {
      if (used >= maxChars) break;
      const start = Math.max(0, h - Math.floor(win / 3));
      if (start < lastEnd) continue;
      const end = Math.min(text.length, start + win, start + (maxChars - used));
      parts.push((start > 0 ? '…' : '') + text.slice(start, end).trim() +
        (end < text.length ? '…' : ''));
      used += end - start; lastEnd = end;
    }
    return parts.join('\n[…]\n');
  }

  const ALWAYS = [
    { re: /(^|\/)Memory\/profile\.md$/i, cap: 3400, kind: 'profile' },
    { re: /(^|\/)Memory\/briefing\.md$/i, cap: 3400, kind: 'briefing' },
    { re: /(^|\/)Memory\/decisions\.md$/i, cap: 1600, kind: 'decisions' },
    { re: /(^|\/)Memory\/agents\.md$/i, cap: 1800, kind: 'agents' },
    { re: /(^|\/)Memory\/tasks\.md$/i, cap: 1400, kind: 'tasks' },
    { re: /(^|\/)Memory\/training\.md$/i, cap: 1300, kind: 'training' },
    { re: /(^|\/)Memory\/projects\.md$/i, cap: 1300, kind: 'projects' },
    { re: /(^|\/)Memory\/channel\.md$/i, cap: 1100, kind: 'channel' }
  ];
  const AGENT_NAMES = ['chief of staff', 'scout', 'builder', 'senior dev',
    'editor', 'designer', 'director', 'cinematographer', 'sound designer',
    'scriptwriter', 'roteirista', 'publisher', 'inbox', 'training'];
  function buildContext(notes, query, opts) {
    // core: {kind: characters} picks the standing notes and their size; without it
    // all of them ride along. recent and index can be left out; minScore asks for
    // a closer match. Who may receive what is decided in cortex/gate.js.
    const o = opts || {};
    const maxChars = o.maxChars || 22000;
    const seen = new Set();
    const all = (notes || []).filter(n => {
      if (!n || typeof n.path !== 'string' || typeof n.text !== 'string') return false;
      if (seen.has(n.path)) return false;
      seen.add(n.path); return true;
    });
    const qTokens = expandTokens([...new Set(tokenize(query))].slice(0, 24)).slice(0, 40);
    const out = [];
    let used = 0;
    const push = (path, text, kind) => {
      const chunk = String(text || '').slice(0, Math.max(0, maxChars - used));
      if (!chunk.trim()) return false;
      out.push({ path, text: chunk, kind }); used += chunk.length; return true;
    };
    const alwaysPaths = new Set();
    const foldedQuery = fold(query);
    const namedAgent = AGENT_NAMES.find(a =>
      new RegExp('\\b' + a.replace(/ /g, '\\s+') + '\\b').test(foldedQuery) &&
      (a.includes(' ') || /\b(doing|task|agent|status|assign|working|tarefa|agente)\b/.test(foldedQuery)));
    for (const spec of ALWAYS) {
      const size = o.core ? o.core[spec.kind] : spec.cap;
      if (!size) continue;
      const note = all.find(n => spec.re.test(n.path));
      if (!note) continue;
      alwaysPaths.add(note.path);
      // Agent questions get the full roster/task context, excerpted
      // around the named agent so its current task reaches the brain.
      const cap = spec.kind === 'agents' && namedAgent ? 3000 : size;
      const tokens = spec.kind === 'agents' && namedAgent
        ? [...new Set([...tokenize(namedAgent), ...qTokens])] : qTokens;
      push(note.path, excerpt(note, tokens, cap), spec.kind);
    }
    // Latest journal + conversation summary always ride along, so
    // yesterday's thread is in context on every message.
    for (const re of o.recent === false ? [] : [/(^|\/)Memory\/journal\/\d{4}-\d{2}-\d{2}\.md$/i,
                      /(^|\/)Memory\/conversations\/\d{4}-\d{2}-\d{2}\.md$/i]) {
      const recent = all.filter(n => re.test(n.path))
        .sort((a, b) => b.path.localeCompare(a.path))[0];
      if (recent && !alwaysPaths.has(recent.path)) {
        alwaysPaths.add(recent.path);
        push(recent.path, excerpt(recent, qTokens, 1400), 'recent');
      }
    }
    // Index of imported ChatGPT notes + other Memory notes: titles
    // only (cheap), so the brain can ask/say what exists honestly.
    const indexNotes = o.index === false ? [] : all.filter(n =>
      /(^|\/)Memory\/(chatgpt|conversations)\//i.test(n.path));
    if (indexNotes.length) {
      const titles = indexNotes.slice(0, 40).map(n => {
        const h = /^#\s+(.+)$/m.exec(n.text);
        return '- ' + n.path + (h ? ' — ' + h[1].trim().slice(0, 80) : '');
      }).join('\n');
      push('Memory index (titles only)',
        ('Notes that exist in the vault (ask User or use retrieval for full text):\n' + titles).slice(0, 900),
        'index');
    }
    const rest = all.filter(n => !alwaysPaths.has(n.path) &&
      !/(^|\/)Templates\//i.test(n.path));
    const scored = rest.map(n => ({ n, score: scoreNote(n, qTokens) }))
      .filter(s => s.score >= (o.minScore || 1))
      .sort((a, b) => b.score - a.score)
      .slice(0, o.maxMatched ?? 8);
    let matchedPushed = 0;
    for (const s of scored) {
      const remaining = maxChars - used;
      if (remaining < 300) break;
      const cap = Math.min(3000, remaining);
      if (push(s.n.path, excerpt(s.n, qTokens, cap), 'matched')) matchedPushed++;
    }
    return {
      notes: out,
      chars: used,
      estTokens: Math.round(used / 4),
      noteCount: out.length,
      matchedCount: matchedPushed,
      vaultCount: all.length,
      label: 'context: ' + out.length + ' notes'
    };
  }

  function nowLine(now) {
    const d = now instanceof Date ? now : new Date();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
      'August', 'September', 'October', 'November', 'December'];
    const pad = n => String(n).padStart(2, '0');
    return 'Now: ' + days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] +
      ' ' + d.getFullYear() + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) +
      ' local system time. Use this for "today/tomorrow/tonight" — never guess the date.';
  }

  // ---- Task classification + cheap-first routing ----
  // trivial/quick/personal -> cheapest brain (ChatGPT Luna, else
  // Claude Haiku); reasoning/writing/code -> Claude Sonnet;
  // review -> ChatGPT mid model. Manual mode always wins.
  function classifyTask(text) {
    const t = fold(text).trim();
    if (!t) return 'trivial';
    if (/^(hi|hello|hey|ola|oi|bom dia|boa tarde|boa noite|good (morning|afternoon|evening|night)|thanks|thank you|obrigado|obrigada|ok|okay|yes|no|sim|nao|please|por favor)[\s!.?]*$/.test(t) ||
        t.length <= 24 && /^(what time|que horas|what day|que dia)/.test(t))
      return 'trivial';
    if (/\b(review|revisa|revisar|audit|audita|second opinion|critique|find (the )?bug|what('s| is) wrong|o que esta errado)\b/.test(t))
      return 'review';
    if (/\b(code|codigo|program|debug|script|function|refactor|python|javascript|typescript|html|css|github|repo|error|bug fix|implement|build (me )?(an?|the) (app|feature|tool))\b/.test(t))
      return 'code';
    if (/\b(write|escreve|escrever|roteiro|script for|essay|draft|redige|video idea|ideia de video|hook|thumbnail|caption|legenda)\b/.test(t))
      return 'writing';
    if (/\b(why|porque|por que|explain|explica|analyse|analyze|analisa|compare|compara|should i|devo|decide|decidir|plan|plano|strategy|estrategia|think (about|through)|pensa|reason|pros and cons|vantagens)\b/.test(t) ||
        t.length > 420)
      return 'reasoning';
    if (/\b(train|treino|alpine|snus|flight|voo|briefing|shift|turno|rota|sleep|dormir|brother|irmao|money|dinheiro|invest|city|work|work|trabalho|channel|canal|pc|computer|computador)\b/.test(t))
      return 'personal';
    return 'quick';
  }
  const CHEAP = { openai: 'gpt-6-luna', anthropic: 'claude-haiku-5-5', meta: 'muse-spark-1.3' };
  const STRONG = { anthropic: 'claude-sonnet-5-6', openai: 'gpt-6.1-terra', meta: 'muse-wonder-1.0' };
  function routeTask(text, keys, models, mode, taskOverride) {
    const task = taskOverride || classifyTask(text);
    // A brain whose price cannot be checked is not used: another one answers, and says so.
    const have = p => !!(keys && keys[p]) && priced(CHEAP[p]);
    const skipped = keys && keys.meta && !priced(CHEAP.meta) ? ' (Muse has no verifiable price)' : '';
    if (mode && mode !== 'auto') {
      if (have(mode)) return { provider: mode,
        model: (models && models[mode]) || CHEAP[mode],
        task, reason: 'manual override' };
      // Manual brain has no key (e.g. key pasted in wrong field and
      // normalised elsewhere): fall back, never pick a keyless brain.
      const fb = ['openai', 'anthropic', 'meta'].find(have);
      if (!fb) return null;
      const strongTask = ['code', 'writing', 'reasoning', 'review'].includes(task);
      return { provider: fb, model: strongTask ? STRONG[fb] : CHEAP[fb], task,
        reason: 'manual override (fallback: no ' + mode + ' key)' + (mode === 'meta' ? skipped : '') };
    }
    let order, tier, why;
    if (task === 'code' || task === 'writing' || task === 'reasoning') {
      order = ['anthropic', 'openai', 'meta']; tier = STRONG;
      why = task + ' -> Claude (strong model)';
    } else if (task === 'review') {
      order = ['openai', 'anthropic', 'meta']; tier = STRONG;
      why = 'review / second opinion -> ChatGPT';
    } else {
      // trivial / quick / personal: cheapest first, protects credits.
      order = ['openai', 'anthropic', 'meta']; tier = CHEAP;
      why = task + ' -> cheapest brain';
    }
    const provider = order.find(have);
    if (!provider) return null;
    // Respect a cheaper saved model; never silently upgrade to Opus
    // in Auto; keep costs low.
    let model = tier[provider];
    const saved = models && models[provider];
    if (saved && /opus/.test(saved) && tier === STRONG) model = STRONG[provider];
    else if (saved && tier === CHEAP && saved === CHEAP[provider]) model = saved;
    return { provider, model, task,
      reason: why + (provider === order[0] ? '' : ' (fallback: no ' + order[0] + ' key)') + skipped };
  }

  // ---- Usage + cost (estimates, labelled as such) ----
  // USD per 1M tokens, input/output. Luna price from provider docs
  // noted in brain.js; Claude list prices; Meta unknown -> null
  // (honest "unknown", never invented).
  const PRICE_TABLE = Object.freeze({
    'gpt-6-luna': { in: 0.10, out: 0.50, long: { above: 272000, in: 0.20, out: 0.75 } },
    'gpt-6.1-terra': { in: 1.00, out: 5.00, long: { above: 272000, in: 2.00, out: 7.50 } },
    'gpt-6.2-sol': { in: 2.00, out: 10.00, long: { above: 272000, in: 4.00, out: 15.00 } },
    // Haiku 5.5 charges a higher rate once the prompt passes 100K tokens.
    'claude-haiku-5-5': { in: 0.10, out: 0.50, long: { above: 100000, in: 0.50, out: 2.50 } },
    'claude-sonnet-5-6': { in: 2.00, out: 10.00 },
    'claude-opus-5-6': { in: 4.00, out: 20.00 },
    // Reads public YouTube links for Argos; not a chat brain.
    'gemini-3.5-flash-lite': { in: 0.30, out: 2.50 }
  });
  function parseUsage(provider, data) {
    if (!data || typeof data !== 'object' || !data.usage) return null;
    const num = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0)
      ? Math.floor(v) : 0;
    // Cache is counted at or above its price: Anthropic reports it apart from
    // input_tokens (writes up to 2x, reads below 1x); OpenAI includes it in
    // prompt_tokens and charges a quarter more for what it writes. When it does not
    // say how much it wrote, every cacheable token it did not read is counted as written.
    if (provider === 'anthropic')
      return { inputTokens: num(data.usage.input_tokens) + 2 * num(data.usage.cache_creation_input_tokens) + num(data.usage.cache_read_input_tokens),
        outputTokens: num(data.usage.output_tokens) };
    const input = num(data.usage.prompt_tokens != null ? data.usage.prompt_tokens : data.usage.input_tokens);
    const cache = data.usage.prompt_tokens_details || data.usage.input_tokens_details || {};
    const written = cache.cache_write_tokens != null ? num(cache.cache_write_tokens) : input >= 1024 ? Math.max(0, input - num(cache.cached_tokens)) : 0;
    return { inputTokens: input + Math.ceil(written / 4),
      outputTokens: num(data.usage.completion_tokens != null
        ? data.usage.completion_tokens : data.usage.output_tokens) };
  }
  function costFor(model, usage) {
    let p = PRICE_TABLE[model];
    if (!p || !usage) return null;
    if (p.long && usage.inputTokens > p.long.above) p = p.long;
    return (usage.inputTokens * p.in + usage.outputTokens * p.out) / 1e6;
  }
  // Where each price came from and when it was read. A model with no official
  // price here is never called.
  const PRICE_CHECKED = '2027-01-02';
  const PRICE_SOURCES = Object.freeze({
    openai: 'https://developers.openai.com/api/docs/pricing',
    anthropic: 'https://platform.claude.com/docs/en/about-claude/pricing',
    google: 'https://ai.google.dev/gemini-api/docs/pricing'
  });
  const priced = model => Object.hasOwn(PRICE_TABLE, model);
  function formatCost(usd) {
    if (usd == null || !Number.isFinite(usd) || usd < 0) return 'cost unknown';
    return '~' + (usd * 100).toFixed(usd < 0.001 ? 3 : 2) + '¢ (' + '$' + usd.toFixed(usd < 0.001 ? 5 : 3) + ') est.';
  }
  // Rough per-message estimate before sending (for Settings/help).
  function estimateMessageCost(model, contextChars, historyChars, replyTokens) {
    const inputTokens = Math.round(((contextChars || 0) + (historyChars || 0) + 6000) / 4);
    return costFor(model, { inputTokens, outputTokens: replyTokens || 400 });
  }

  // ---- Conversation memory ----
  function trimHistory(history, maxTurns, maxChars) {
    const clean = (history || []).filter(m => m &&
      (m.role === 'user' || m.role === 'assistant') &&
      typeof m.content === 'string' && m.content.trim());
    let out = clean.slice(-(maxTurns || 24));
    let total = out.reduce((a, m) => a + m.content.length, 0);
    while (out.length > 2 && total > (maxChars || 24000)) {
      total -= out[0].content.length; out = out.slice(1);
    }
    return out;
  }
  function basicRedact(s) {
    return String(s || '')
      .replace(/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{8,}/g, '[redacted key]')
      .replace(/\bek_[A-Za-z0-9_-]{8,}/g, '[redacted key]')
      .replace(/\bgh[pousr]_[A-Za-z0-9]{8,}/g, '[redacted key]')
      .replace(/\bgithub_pat_[A-Za-z0-9_]{8,}/g, '[redacted key]')
      .replace(/\bBearer\s+[A-Za-z0-9._-]{4,}/gi, 'Bearer [redacted]')
      .replace(/\b(password|passphrase|senha|api[_ -]?key|access[_ -]?token|token|secret|segredo)\s*(?:[:=]|\bis\b|\be\b)?\s*\S+/gi,
        '$1: [redacted]')
      .replace(/([?&](?:key|token|access_token|api_key)=)[^&\s]+/gi, '$1[redacted]')
      .replace(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,6}(?:[ ]?[A-Z0-9]{1,3})?\b/g, '[redacted iban]')
      .replace(/\b(?:\d[ -]?){12,18}\d\b/g, '[redacted number]');
  }
  function summariseTurns(turns, dateISO) {
    const lines = [];
    for (const m of shareableHistory(turns)) {
      if (!m || typeof m.content !== 'string') continue;
      const text = basicRedact(m.content).replace(/\s+/g, ' ').trim();
      if (!text) continue;
      if (m.role === 'user') lines.push('- User asked: ' + text.slice(0, 220));
      else if (/\b(decided|approved|done|pushed|built|booked|decidi|aprovado|feito|pronto)\b/i.test(text))
        lines.push('- Jarvis: ' + text.slice(0, 220));
    }
    if (!lines.length) return '';
    // Hard cap under the vault writer's 5000-char entry limit.
    let entry = '\n## Conversation summary ' + (dateISO || '') +
      ' (local, extractive)\n' + lines.slice(-24).join('\n') + '\n';
    if (entry.length > 4500) entry = entry.slice(0, 4490).trimEnd() + '\n';
    return entry;
  }

  // ---- Deterministic local intents (no API call) ----
  // Returns {type, arg, lang} or null. Conservative: only clear
  // commands, so ordinary chat still reaches a brain.
  function stripRecallVocative(raw) {
    const t = fold(raw);
    const voc = /^(?:(?:hey|ok|okay|oi|ola|ei|jarvis)(?:\s*[,:]|\s+))+/.exec(t);
    if (!voc) return raw;
    return sliceByFold(raw, voc[0].length, t.length).trim() || raw;
  }
  const PERSONAL_NOTES_CUE = /\b(?:nas minhas notas|das minhas notas|na minha memoria)\b/;
  function stripSourceCue(arg) {
    const folded = fold(arg);
    const cue = /\s+(?:nas minhas notas|das minhas notas|na minha memoria)\s*$/.exec(folded);
    return cue ? sliceByFold(arg, 0, cue.index).trim() : arg;
  }
  function topicWithDeterminer(argFold) {
    return /^(?:o|a|os|as|um|uma|uns|umas)\b/.test(argFold);
  }
  function futureAction(argFold) {
    return /^(?:me|te|nao)\b/.test(argFold) || /\b(?:avisar|lembrete)\b/.test(argFold);
  }
  // Clear personal recall only. The Jarvis prefix is accepted here and nowhere else.
  function detectRecall(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const t = fold(raw);
    const pt = /\b(lembra|lembras|memoria|briefing de hoje|sincroniza|abre|mostra|quanto custou|o que sabes|o que voce sabe)\b/.test(t);
    const lang = pt ? 'pt' : 'en';
    const take = (hit, ptOnly) => {
      const argFold = hit[1].trim();
      const startF = hit[0].lastIndexOf(hit[1]);
      let arg = sliceByFold(raw, startF, startF + hit[1].length).replace(/[?.!]+$/, '').trim();
      arg = stripSourceCue(arg);
      const clean = fold(arg);
      if (!arg || argFold.length > 60) return null;
      if (/\b(why|should|buy|porque|devo|comprar|recommend)\b/.test(clean)) return null;
      if (/\b(?:e como|e por que|e porque|como funciona)\b/.test(clean)) return null;
      if (ptOnly && futureAction(clean)) return null;
      return { type: 'remember', arg, lang };
    };
    let m;
    if ((m = /^(?:what do you (?:remember|know) about)\s+(.+?)[?.!]*$/.exec(t))) return take(m, false);
    // "O que você lembra de/sobre X" is a clear memory question, including a proper name.
    if ((m = /^(?:o que (?:(?:voce|tu) )?(?:lembra|lembras) (?:sobre|de)|lembras(?:-te)? sobre)\s+(.+?)[?.!]*$/.exec(t)))
      return take(m, true);
    // "Se lembra do/da X" names a topic. "Se lembra de X" only recalls when X starts with a determiner.
    if ((m = /^(?:(?:voce|tu) se lembra(?:s)? (?:do|da|dos|das))\s+(.+?)[?.!]*$/.exec(t)))
      return take(m, true);
    if ((m = /^(?:(?:voce|tu) se lembra(?:s)? de|lembras-te de)\s+(.+?)[?.!]*$/.exec(t)))
      return topicWithDeterminer(m[1].trim()) ? take(m, true) : null;
    // "Sabe sobre" is general knowledge unless he names his own notes. Generic "notas" is not enough.
    if ((m = /^(?:o que (?:(?:voce|tu) )?(?:sabe|sabes) (?:sobre|de))\s+(.+?)[?.!]*$/.exec(t)) &&
        PERSONAL_NOTES_CUE.test(t))
      return take(m, true);
    return null;
  }
  function detectLocalIntent(text) {
    const raw = String(text || '').trim();
    const t = fold(raw);
    const recalled = detectRecall(raw) || (stripRecallVocative(raw) !== raw ? detectRecall(stripRecallVocative(raw)) : null);
    if (recalled) return recalled;
    const pt = /\b(lembra|lembras|memoria|briefing de hoje|sincroniza|abre|mostra|quanto custou|o que sabes|o que voce sabe)\b/.test(t);
    const lang = pt ? 'pt' : 'en';
    let m;
    // "Cortex: ..." leaves a technical message for the engineers, word for word.
    if ((m = /^cortex\s*[:,]\s*([\s\S]{8,4000})$/i.exec(raw)))
      return { type: 'cortex', arg: m[1].trim(), lang: /[ãõçáéíóúâêô]|\b(o|os|as|que|para|com|nao|uma?)\b/i.test(m[1]) ? 'pt' : 'en' };
    if (/^(?:please )?(?:sync (?:the )?memory|synchroni[sz]e memory|sincroniza(?:r)? (?:a )?memoria)(?: please| por favor)?[!. ]*$/i.test(t))
      return { type: 'sync', arg: '', lang };
    if (/^(?:today'?s briefing|briefing(?: de hoje)?|show (?:me )?(?:today'?s )?briefing|mostra(?:-me)? o briefing)[!. ]*$/i.test(t))
      return { type: 'briefing', arg: '', lang };
    if (/^(?:how much (?:have|did) (?:i|you|we) (?:spent|spend|cost)|quanto (?:custou|gastei|gastamos)|cost meter)[?.! ]*$/i.test(t))
      return { type: 'cost', arg: '', lang };
    if ((m = /^(?:open|show|abre|abrir|mostra(?:-me)?)\s+(?:the\s+|o\s+|a\s+)?(projects?|projetos|briefing|memory|memoria|agents?|agentes|flights?|voos|training|saude|health|snus|channel|canal)[!. ]*$/i.exec(t))) {
      const map = { project: 'projects', projects: 'projects', projetos: 'projects',
        briefing: 'briefing', memory: 'memory', memoria: 'memory',
        agent: 'agents', agents: 'agents', agentes: 'agents',
        flight: 'flights', flights: 'flights', voos: 'flights',
        training: 'training', saude: 'training', health: 'training',
        snus: 'snus', channel: 'projects', canal: 'projects' };
      return { type: 'open-panel', arg: map[fold(m[1])] || 'projects', lang };
    }
    return null;
  }
  // Local "what do you remember about X" answer from retrieval only.
  function rememberAnswer(notes, query, lang) {
    const qTokens = profileRecall(query) ? [] : recallTerms(query);
    const chosen = recallSelect(notes, query, 4);
    const matched = chosen.rows
      .map(s => ({ path: s.n.path, text: recallExcerpt(s.n, query, 900) }));
    if (!matched.length)
      return lang === 'pt'
        ? 'Não encontrei nada sobre isso na memória partilhada, senhor. Se me disser, registo.'
        : 'I found nothing about that in the shared memory, Sir. Tell me and I will record it.';
    const head = lang === 'pt'
      ? 'Da memória partilhada, senhor:\n\n' : 'From the shared memory, Sir:\n\n';
    return head + matched.map(n =>
      '**' + n.path + '**\n' + clipRecall(n.text, 900)).join('\n\n');
  }
  function recallAssemble(vault, local, query, lang, voice) {
    const terms = profileRecall(query) ? [] : recallTerms(query);
    const vaultNotes = vault && Array.isArray(vault.rows) ? vault.rows : [];
    const localNotes = local && Array.isArray(local.notes) ? local.notes : [];
    const vaultTotal = vault && vault.ok !== false ? Number(vault.total) || vaultNotes.length : 0;
    const localTotal = local && local.ok !== false ? Number(local.total) || localNotes.length : 0;
    const cap = voice ? 160 : 900;
    if ((vault && vault.ambiguous === true) || (local && local.ambiguous === true) ||
        (terms.length === 1 && vaultTotal + localTotal > 4))
      return recallAmbiguous(lang);
    const quoted = vaultNotes.map(n => ({
      path: n.path || ((n.folder ? n.folder + '/' : '') + n.title + '.md'),
      text: recallExcerpt({ path: n.path, text: n.excerpt || n.snippet || n.text || '' }, query, cap),
      score: n.score,
      eligible: true
    }));
    const recalled = localNotes.map(n => ({
      ...n,
      text: recallExcerpt(n, query, cap),
      eligible: true,
      local: true
    }));
    return rememberAnswer([...recalled, ...quoted], query, lang);
  }

  const api = { STANDING_RULES, fold, tokenize, scoreNote, expandTokens, excerpt, buildContext,
    nowLine, classifyTask, routeTask, CHEAP, STRONG, PRICE_TABLE,
    parseUsage, costFor, formatCost, estimateMessageCost, priced, PRICE_CHECKED, PRICE_SOURCES,
    trimHistory, summariseTurns, shareableHistory, detectLocalIntent, rememberAnswer,
    profileRecall, recallTerms, recallEligible, recallSelect, recallAssemble, recallExcerpt, recallLookups };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisIntelligence = api;
})(typeof window !== 'undefined' ? window : globalThis);
