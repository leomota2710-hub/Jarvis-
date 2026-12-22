// Jarvis intelligence layer (v0.18, Leo: "it's still not smart").
// Pure logic, renderer + Node: rich vault context with local
// retrieval, Leo's standing rules, task classification + cheap-first
// brain routing, usage/cost estimation, conversation summarising,
// and deterministic local intents that never need an API call.
// No keys, no network, no personal data baked in beyond Leo's own
// standing rules (which he dictated and can read here).
(function (global) {
  'use strict';

  // Leo's standing rules, injected into every brain call so Claude
  // and ChatGPT behave like Jarvis, not generic chatbots.
  const LEO_RULES = [
    'Leo\'s standing rules (he dictated these; they outrank generic habits):',
    '- Mission: Jarvis exists to help Leo make money and become a better version of himself. Judge suggestions by whether they move him toward income, not just polish. The creation matters too, but money is the main thing.',
    '- One reply, never two messages for the same thing. One clear recommendation with the exact total price (fees included) over long option lists. Never present a ceiling/estimate as if it were the price.',
    '- State running costs upfront in numbers before Leo commits time or money; never call a setup free when any part bills him. His API credits are small — be economical, never waste a call.',
    '- Nothing publishes, sends, books, buys, cancels or deletes without Leo\'s explicit approval of the exact action and exact total.',
    '- Technical steps: each command separately, exactly as it should be pasted, minimal narration. Never read symbols aloud for him to type.',
    '- Code for Leo is reviewed line by line (Senior Dev) and goes on GitHub first; personal data/secrets never go in the public repo.',
    '- Starting projects can be hard for Leo: offer one small executable first step, not a grand plan.',
    '- Proactive help is welcome (research, prepare, remind); still ask before spending/cancelling/publishing/messaging others.',
    '- Honest about limits: if the vault/context does not contain a fact, say so instead of inventing it. Distinguish planned from done.'
  ].join('\n');

  function fold(s) {
    return String(s || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }
  const STOP = new Set(('the a an and or of to in on for with is are was were be been ' +
    'what when where who how why which this that these those it its i you he she we they ' +
    'my your his her our their me him them us do does did done have has had will would can could should ' +
    'about into from at by as if then than so such no not yes please tell show give get got ' +
    'o a os as um uma uns umas de do da dos das em no na nos nas por pelo pela para com sem que ' +
    'e ou mas se ao aos eu voce ele ela nos eles meu minha seu sua isso isto aquilo ' +
    'como quando onde quem qual quais porque por que me te lhe foi ser esta estao tem tinha ' +
    'jarvis sir senhor leo').split(/\s+/));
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
  // Domain synonyms EN/PT (Leo addendum 2026-12-22: better memory):
  // asking about the PC should find the gaming/finance note, asking
  // about videos should find channel, Mont Blanc finds training.
  const SYNONYMS = {
    pc: ['computer', 'gaming', 'computador'], computer: ['pc', 'gaming'],
    computador: ['pc', 'computer'], gaming: ['pc', 'computer'],
    video: ['channel', 'youtube', 'canal'], videos: ['channel', 'youtube', 'canal'],
    channel: ['video', 'youtube', 'canal'], canal: ['video', 'channel'],
    flight: ['sardinia', 'vinicius', 'voo', 'olbia'], voo: ['flight', 'sardinia'],
    sardinia: ['flight', 'olbia', 'vinicius'],
    mountain: ['mont', 'blanc', 'climb', 'training'], montanha: ['mont', 'blanc', 'treino'],
    climb: ['mont', 'blanc', 'training'], training: ['treino', 'garmin', 'coach'],
    treino: ['training', 'garmin', 'treinador'], garmin: ['training', 'sleep', 'recovery'],
    money: ['finance', 'dinheiro', 'income', 'channel'], dinheiro: ['money', 'finance'],
    rota: ['shift', 'work', 'turno'], shift: ['rota', 'work'], turno: ['rota', 'shift'],
    snus: ['nicotine', 'pouches'], brother: ['vinicius', 'irmao'], irmao: ['vinicius', 'brother'],
    agent: ['agents', 'agentes'], agents: ['agentes'], agentes: ['agents'],
    memory: ['memoria', 'vault', 'obsidian'], memoria: ['memory', 'vault', 'obsidian'],
    savings: ['poupanca', 'guardar', 'finance'], poupanca: ['savings', 'finance', 'guardar'],
    sono: ['sleep', 'recovery', 'hrv'], sleep: ['sono', 'recovery', 'hrv'],
    corrida: ['run', 'running', 'pace', 'treino'], running: ['corrida', 'pace', 'training'],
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
  // Rich context per message: profile + briefing + decisions +
  // agents always (capped), a ChatGPT-notes index (titles only, so
  // the brain knows what exists), then keyword-matched excerpts.
  // Leo 2026-12-22: more context in memory — total ~22k chars
  // (~5.5k tokens) every message; badge shows tokens honestly.
  function buildContext(notes, query, opts) {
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
      const note = all.find(n => spec.re.test(n.path));
      if (!note) continue;
      alwaysPaths.add(note.path);
      // Agent questions get the full roster/task context, excerpted
      // around the named agent so its current task reaches the brain.
      const cap = spec.kind === 'agents' && namedAgent ? 3000 : spec.cap;
      const tokens = spec.kind === 'agents' && namedAgent
        ? [...new Set([...tokenize(namedAgent), ...qTokens])] : qTokens;
      push(note.path, excerpt(note, tokens, cap), spec.kind);
    }
    // Latest journal + conversation summary always ride along, so
    // yesterday's thread is in context on every message.
    for (const re of [/(^|\/)Memory\/journal\/\d{4}-\d{2}-\d{2}\.md$/i,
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
    const indexNotes = all.filter(n =>
      /(^|\/)Memory\/(chatgpt|conversations)\//i.test(n.path));
    if (indexNotes.length) {
      const titles = indexNotes.slice(0, 40).map(n => {
        const h = /^#\s+(.+)$/m.exec(n.text);
        return '- ' + n.path + (h ? ' — ' + h[1].trim().slice(0, 80) : '');
      }).join('\n');
      push('Memory index (titles only)',
        ('Notes that exist in the vault (ask Leo or use retrieval for full text):\n' + titles).slice(0, 900),
        'index');
    }
    const rest = all.filter(n => !alwaysPaths.has(n.path) &&
      !/(^|\/)Templates\//i.test(n.path));
    const scored = rest.map(n => ({ n, score: scoreNote(n, qTokens) }))
      .filter(s => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, o.maxMatched || 8);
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
      ' local time (Galway, Ireland). Use this for "today/tomorrow/tonight" — never guess the date.';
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
    if (/\b(train|treino|mont blanc|snus|flight|voo|briefing|shift|turno|rota|sleep|dormir|brother|irmao|money|dinheiro|invest|galway|chef|work|trabalho|channel|canal|pc|computer|computador)\b/.test(t))
      return 'personal';
    return 'quick';
  }
  const CHEAP = { openai: 'gpt-6-luna', anthropic: 'claude-haiku-4-5', meta: 'muse-spark-1.3' };
  const STRONG = { anthropic: 'claude-sonnet-4-5', openai: 'gpt-6.1-terra', meta: 'muse-wonder-1.0' };
  function routeTask(text, keys, models, mode, taskOverride) {
    const task = taskOverride || classifyTask(text);
    const have = p => !!(keys && keys[p]);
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
        reason: 'manual override (fallback: no ' + mode + ' key)' };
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
    // in Auto (it burns the $5 test credit).
    let model = tier[provider];
    const saved = models && models[provider];
    if (saved && /opus/.test(saved) && tier === STRONG) model = STRONG[provider];
    else if (saved && tier === CHEAP && saved === CHEAP[provider]) model = saved;
    return { provider, model, task,
      reason: why + (provider === order[0] ? '' : ' (fallback: no ' + order[0] + ' key)') };
  }

  // ---- Usage + cost (estimates, labelled as such) ----
  // USD per 1M tokens, input/output. Luna price from provider docs
  // noted in brain.js; Claude list prices; Meta unknown -> null
  // (honest "unknown", never invented).
  const PRICE_TABLE = Object.freeze({
    'gpt-6-luna': { in: 0.10, out: 0.50 },
    'gpt-6.1-terra': { in: 0.50, out: 2.50 },
    'gpt-6.2-sol': { in: 2.50, out: 10.00 },
    'claude-haiku-4-5': { in: 1.00, out: 5.00 },
    'claude-sonnet-4-5': { in: 3.00, out: 15.00 },
    'claude-opus-4-5': { in: 5.00, out: 25.00 }
  });
  function parseUsage(provider, data) {
    if (!data || typeof data !== 'object' || !data.usage) return null;
    const num = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0)
      ? Math.floor(v) : 0;
    if (provider === 'anthropic')
      return { inputTokens: num(data.usage.input_tokens),
        outputTokens: num(data.usage.output_tokens) };
    return { inputTokens: num(data.usage.prompt_tokens != null
        ? data.usage.prompt_tokens : data.usage.input_tokens),
      outputTokens: num(data.usage.completion_tokens != null
        ? data.usage.completion_tokens : data.usage.output_tokens) };
  }
  function costFor(model, usage) {
    const p = PRICE_TABLE[model];
    if (!p || !usage) return null;
    return (usage.inputTokens * p.in + usage.outputTokens * p.out) / 1e6;
  }
  function formatCost(usd) {
    if (usd == null || !Number.isFinite(usd) || usd < 0) return 'cost unknown';
    if (usd < 0.001) return '~$' + usd.toFixed(4) + ' est.';
    return '~$' + usd.toFixed(3) + ' est.';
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
  // Local extractive summary of older turns (no API call): Leo's
  // asks/decisions + Jarvis outcomes, redacted, bounded.
  function summariseTurns(turns, dateISO) {
    const lines = [];
    for (const m of turns || []) {
      if (!m || typeof m.content !== 'string') continue;
      const text = basicRedact(m.content).replace(/\s+/g, ' ').trim();
      if (!text) continue;
      if (m.role === 'user') lines.push('- Leo asked: ' + text.slice(0, 220));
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
  function detectLocalIntent(text) {
    const raw = String(text || '').trim();
    const t = fold(raw);
    const pt = /\b(lembra|lembras|memoria|briefing de hoje|sincroniza|abre|mostra|quanto custou|o que sabes|o que voce sabe)\b/.test(t);
    const lang = pt ? 'pt' : 'en';
    let m;
    if ((m = /^(?:what do you (?:remember|know) about|o que (?:sabes|voce sabe|lembras) (?:sobre|de)|lembras(?:-te)? (?:de|sobre))\s+(.+?)[?.!]*$/i.exec(raw)) &&
        m[1].trim().length <= 60 &&
        !/\b(why|should|buy|porque|devo|comprar|recommend)\b/i.test(m[1]))
      return { type: 'remember', arg: m[1].trim(), lang };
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
    const qTokens = [...new Set(tokenize(query))];
    const matched = (notes || [])
      .filter(n => n && typeof n.text === 'string' &&
        !/(^|\/)Templates\//i.test(n.path || ''))
      .map(n => ({ n, score: scoreNote(n, qTokens) }))
      .filter(s => s.score > 0)
      .sort((a, b) => b.score - a.score).slice(0, 4)
      .map(s => ({ path: s.n.path, text: excerpt(s.n, qTokens, 900) }));
    if (!matched.length)
      return lang === 'pt'
        ? 'Não encontrei nada sobre isso na memória partilhada, senhor. Se me disser, registo.'
        : 'I found nothing about that in the shared memory, Sir. Tell me and I will record it.';
    const head = lang === 'pt'
      ? 'Da memória partilhada, senhor:\n\n' : 'From the shared memory, Sir:\n\n';
    return head + matched.map(n =>
      '**' + n.path + '**\n' + n.text.slice(0, 900)).join('\n\n');
  }

  const api = { LEO_RULES, fold, tokenize, scoreNote, expandTokens, excerpt, buildContext,
    nowLine, classifyTask, routeTask, CHEAP, STRONG, PRICE_TABLE,
    parseUsage, costFor, formatCost, estimateMessageCost,
    trimHistory, summariseTurns, detectLocalIntent, rememberAnswer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisIntelligence = api;
})(typeof window !== 'undefined' ? window : globalThis);
