// "Decisão: ..." read word for word, with no AI. The window uses it to recognise the
// request; the main process reads the same words again and only trusts its own reading.
(function (global) {
  'use strict';
  const LABELS = { motivo: 'reason', razao: 'reason', reason: 'reason', recusado: 'refused', recusada: 'refused', recusei: 'refused', rejected: 'refused', area: 'area', substitui: 'replaces', replaces: 'replaces' };
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const flat = s => String(s || '').replace(/\s+/g, ' ').trim();
  const HEAD = /^(?:jarvis\s*[,!:.]?\s+)?(?:(decis[aã]o|decision)(?:\s+(t[eé]cnica))?|(technical)\s+decision)\s*/i;
  function parse(raw, opts) {
    const text = String(raw || '').trim(), m = HEAD.exec(text);
    if (!m || text.length > 4000) return null;
    // A transcript has the punctuation the listener chose; typed words need the colon.
    const rest = (opts && opts.voice ? /^[:,.–—-]+\s*([\s\S]+)$/ : /^:\s*([\s\S]+)$/).exec(text.slice(m[0].length));
    if (!rest || /\?\s*$/.test(rest[1])) return null;
    const out = { technical: !!(m[2] || m[3]), lang: /^d.*[aã]o$/i.test(m[1] || '') ? 'pt' : 'en', decision: '', refused: '', reason: '', area: '', replaces: '' };
    const parts = rest[1].split(/(?:^|[\s.;,])(motivo|raz[aã]o|reason|recusad[oa]|recusei|rejected|[aá]rea|substitui|replaces)\s*:/i);
    out.decision = flat(parts[0]);
    for (let i = 1; i < parts.length; i += 2) { const k = LABELS[fold(parts[i])]; if (k && !out[k]) out[k] = flat(parts[i + 1]).replace(/[.;,]$/, ''); }
    // The reason he gave inside the sentence counts as said; anything else is "not given".
    if (!out.reason) out.reason = flat(/(?:^|\s)(?:porque|because)\s+(.{4,})$/i.exec(out.decision)?.[1]);
    return out.decision.length >= 4 && out.decision.length <= 600 ? out : null;
  }
  // The answer to "which one holds?". Only read while that question is open.
  function choice(raw) {
    const t = fold(raw).replace(/[.!]+$/, '').replace(/^jarvis[, ]+/, '');
    if (/^(?:(?:vale|fica|mantem|manter|quero)\s+)?(?:a\s+)?(?:nova|new one|the new one|new)(?:\s+(?:vale|holds))?$/.test(t)) return 'new';
    if (/^(?:(?:vale|fica|mantem|manter|quero)\s+)?(?:a\s+)?(?:antiga|anterior|old one|the old one|old)(?:\s+(?:vale|holds))?$/.test(t)) return 'old';
    if (/^(?:(?:valem|ficam|manter|quero)\s+)?(?:as duas|ambas|both|keep both)(?:\s+valem)?$/.test(t)) return 'both';
    return null;
  }
  // "O que eu decidi sobre X?" and "minhas decisões".
  function asked(raw) {
    const s = flat(raw).replace(/[?.!]+$/, ''), t = fold(s);
    if (/^(?:abr[ae] |abrir |mostr[ae](?:-me)? |ver |open |show (?:me )?)?(?:as )?(?:minhas decisoes|my decisions)$/.test(t)) return { topic: '', lang: /decisoes/.test(t) ? 'pt' : 'en' };
    const m = /^(?:o que (?:e que )?(?:eu )?(?:ja )?decidi (?:sobre|para|de|do|da)|(?:quais (?:sao )?)?(?:as )?minhas decis[oõ]es (?:sobre|para|de|do|da)|what (?:did|have) i (?:already )?decided?(?: about| on| for)|my decisions (?:about|on|for))\s+(.{2,80})$/i.exec(s);
    return m ? { topic: m[1].trim(), lang: /decid(?:i)\b|decis[oõ]es/i.test(s) ? 'pt' : 'en' } : null;
  }
  // Decisions that no exception lifts: they protect safety, privacy or the truth. Read from every word
  // of the record, wide on purpose: in doubt there is no exception, and he can still change the decision.
  const FIRM = {
    safety: /\b(?:seguranca|safe|safely|safety|unsafe|secur\w*|insecure|passwords?|senhas?|credenc\w*|credential\w*|tokens?|(?:api|access|secret) keys?|chaves? (?:de|da|do|api|secreta)\w*|criptograf\w*|encrypt\w*|backups?|hack\w*|fraud\w*|golpes?|scams?|perig\w*|danger\w*|hazard\w*|accident\w*|acident\w*|injur\w*|lesao|lesoes|machuc\w*|burns?|queimad\w*|emergenc\w*|allerg\w*|alergi\w*|autoriz\w*|authori[sz]\w*|(?:my|minha|his) (?:approval|aprovacao|permission|permissao)|sem (?:aprovacao|permissao)|without (?:approval|permission))\b/,
    privacy: /\b(?:privacy|privacidade|private|privad\w*|personal (?:data|details|information)|dados|(?:student|customer|client|user|health|contact) (?:data|details|list|lists)|confiden\w*|sigil\w*|secret\w*|segred\w*|consent\w*|in writing|por escrito|(?:not|never|who|have|has) agreed?|(?:nao|quem|que) (?:autoriz|concord)\w*|lgpd|gdpr|leaks?|leaked|vaz(?:ar|a|ou|amento)s?|expos\w*|phone numbers?|telefones?|birthdays?|home address|endereco)\b/,
    truth: /\b(?:true|truth\w*|untrue|verdad\w*|false\w*|fals[oa]s?|lies?|lying|menti\w*|honest\w*|dishonest\w*|desonest\w*|invent\w*|fabricat\w*|fake\w*|mislead\w*|decei\w*|deceptive|engan\w*|unproven|(?:sem|without) (?:provas?|proof)|sources?|fontes?|exagger\w*|exager\w*|(?:never|no|not|nunca|nao|sem|without) (?:promis|promet|guarant|garant)\w*)\b/
  };
  const firmOf = (...texts) => { const t = fold(texts.join(' \n ')).replace(/['’]/g, ' '); return Object.keys(FIRM).find(k => FIRM[k].test(t)) || ''; };
  const api = { parse, choice, asked, fold, flat, firmOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisDecisionWords = api;
})(typeof window !== 'undefined' ? window : globalThis);
