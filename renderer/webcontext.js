// What he means by "isso", "o outro" or "meu projeto" when he asks for the internet. It is worked
// out here, on the Mac, from what was said and from his own data: nothing in this file is sent.
// The sentence for the search engine never holds his notes; what the AI would need to know about
// him is a separate summary, which he sees and chooses to send or not.
(function (global) {
  'use strict';
  const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const tidy = s => String(s || '').replace(/\s+/g, ' ').replace(/\s+([,.;:?!])/g, '$1').trim().replace(/[\s,;:.?!]+$/, '');
  const START = '(?<![\\p{L}\\p{N}])', END = '(?![\\p{L}\\p{N}])', re = (body, flags) => new RegExp(START + '(?:' + body + ')' + END, flags || 'iu');

  // ---------- "isso", "dele", "essa barraca" ----------
  const TIME = 'semana|m[eê]s|ano|noite|tarde|manh[aã]|dia|fim|hora|momento|temporada|ver[aã]o|inverno|week|month|year|morning|evening|weekend|season|time';
  const WORDS = [
    [re('(?:disso|disto|daquilo|del[ea]s?)'), 'de '], [re('(?:nisso|nisto|naquilo|nel[ea]s?)'), 'em '],
    [re('(?:isso|isto|aquilo)'), ''], [re('(?<=(?:sobre|para|pra|com|entre|contra|por)\\s)el[ea]s?'), ''],
    [re('(?<=(?:about|of|for|on|with|in)\\s)(?:it|that|this|them|those)(?=\\s*[?.!]*$)'), ''], [/^(?:it|that|this|them|those)(?=\s*[?.!]*$)/i, '']
  ];
  const NAMED = re(`([dn]?)(?:ess[ea]s?|aquel[ea]s?)\\s+(?!(?:${TIME})${END})(\\p{L}+)`);
  const refers = q => WORDS.some(([r]) => r.test(q)) || NAMED.test(q);
  function resolve(query, topic) {
    let q = query;
    for (const [r, before] of WORDS) if (r.test(q)) q = q.replace(r, () => before + topic);
    const m = NAMED.exec(q);
    if (m) q = q.replace(NAMED, () => plain(topic).includes(plain(m[2]).replace(/s$/, '')) ? ({ d: 'de ', n: 'em ' }[m[1].toLowerCase()] || '') + topic : ({ d: 'de ', n: 'em ' }[m[1].toLowerCase()] || '') + m[2] + ' ' + topic);
    return tidy(q).slice(0, 300);
  }

  // The subject of something he said, without "o que você acha de" and the like.
  const LEAD = /^(?:(?:hey|ei|oi|ol[aá]|ok)[, ]+)?(?:jarvis[, ]+)?(?:e |mas |ent[aã]o )?(?:(?:pesquis|procur|busc)(?:a|e|ar|ue|que|quise)(?: na internet)?(?: sobre)?|(?:search|look)(?: the internet| online)?(?: for)?|research|(?:eu )?(?:estou|t[oô]|ando) (?:pensando em|querendo)|(?:eu )?(?:quero|queria|gostaria de|preciso(?: de)?|pretendo|penso em|vou)|(?:o )?que (?:voc[eê]|vc) (?:acha|pensa|sabe) (?:de|do|da|dos|das|sobre)|(?:me )?(?:fala|fale|conta|conte|explica|explique|diz|diga)(?: mais)?(?: sobre| de| do| da)?|voc[eê] conhece|(?:o )?que [eé]|what do you (?:think|know) (?:of|about)|tell me (?:more )?about|i(?:'m| am) thinking (?:of|about)|i (?:want|need)(?: to)?|do you know|what is) /i;
  const SMALL = new Set('sim nao claro pode isso esse essa outro outra anterior obrigado obrigada valeu continua para beleza certo okay yes thanks that this other previous'.split(' '));
  function subject(text) {
    let s = tidy(String(text || '').split(/(?<=[.?!])\s|\n/)[0]);
    for (let i = 0; i < 3 && LEAD.test(s + ' '); i++) s = s.replace(LEAD, '');
    if (refers(s) || PROJECT.test(s) || !plain(s).split(' ').some(w => w.length > 3 && !SMALL.has(w))) return '';
    return s.slice(0, 120).trim();
  }

  // ---------- "para o meu projeto" ----------
  const PROJECT = re('(?:(?:para|pra|pro|no|do|ao|em|com|de|for|in|of|with)\\s+)?(?:o\\s+)?(?:meu|nosso|my|our)\\s+(?:projeto|project)');
  const PROJECT_NAMED = new RegExp(PROJECT.source + '(?:\\s+(?:de|do|da|of|called|chamado)\\s+([^,?.!]+))?', 'iu');
  // names: [{title, text}], in his order. Which one he means, or why it is not known.
  function project(query, said, names) {
    const m = PROJECT_NAMED.exec(query); if (!m) return null;
    const rows = (names || []).filter(p => p && p.title), called = plain(m[1]), hit = text => rows.filter(p => { const t = plain(p.title), w = t.split(' ').filter(x => x.length > 3); return text && (text.includes(t) || w.length && w.every(x => text.includes(x))); });
    const rest = tidy(query.replace(PROJECT_NAMED, ' '));
    let found = called ? rows.filter(p => plain(p.title).includes(called) || called.includes(plain(p.title))) : [];
    if (!called) { found = hit(plain(query)); for (const s of said) { if (found.length) break; found = hit(plain(s)); } if (!found.length && rows.length === 1) found = rows; }
    return found.length === 1 ? { rest, one: found[0] } : { rest, one: null, many: found.length > 1 ? found : called ? [] : rows };
  }

  // said: what he talked about, newest first, his approved searches included.
  // Returns the sentence to show, where it came from, and what is missing.
  function propose(query, { said = [], projects = null } = {}) {
    let q = tidy(query), from = '';
    if (refers(q)) {
      from = said.map(subject).find(Boolean) || '';
      if (!from) return { query: q, missing: 'subject' };
      q = resolve(q, from);
    }
    const p = project(q, said, projects);
    if (!p) return { query: q, from };
    if (!p.one && p.many.length > 1) return { query: p.rest || q, from, missing: 'project', many: p.many.map(x => x.title) };
    return { query: p.rest || q, from, project: p.one, unknown: !p.one };
  }

  // The least the AI would need to know, in one line. extra: approved memories and decisions that match.
  function summary(p, extra, lang) {
    const parts = [p && (lang === 'pt' ? 'Projeto: ' : 'Project: ') + tidy(p.title) + (p.next ? (lang === 'pt' ? '; próximo passo: ' : '; next step: ') + tidy(p.next) : ''), ...(extra || []).slice(0, 2).map(x => tidy(x).slice(0, 140))].filter(Boolean);
    // An address or a number to reach someone is never needed to answer.
    return parts.join('. ').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[...]').replace(/\+?\d[\d\s().-]{7,}\d/g, '[...]').slice(0, 400);
  }

  // ---------- after an answer from the internet ----------
  const OTHER = /^(?:e |and |mas )?(?:(?:o|a|os|as|the) )?(?:outr[oa]s?|anterior|other|other one|previous|previous one|pesquisa anterior|previous search)$/;
  const COMPARE = /^(?:e )?(?:agora )?(?:compar[ae]r?|compare|faz(?:er)? (?:uma )?comparacao)\b.*\b(?:anterior|outr[oa]s?|dois|duas|eles|elas|previous|other|them|both|two)$|^(?:e )?qual (?:e )?a diferenca (?:entre (?:eles|elas|os dois|as duas)|para (?:o|a) (?:outr[oa]|anterior))$|^what(?: s| is) the difference(?: between them)?$/;
  const PICK = /^(?:e |mas |and )?(?:entao )?(?:qual|quais|which)(?: one)?(?: (?:e|sao|is|deles|delas|dos dois|das duas|desses|dessas|of them))*(?: (?:o|a|os|as|the))? (?:melhor|pior|melhores|best|better|worst|cheapest|mais \w+|menos \w+)(?: (?:deles|delas|dos dois|das duas|of them))?(?: (?:para|pra|pro|no|for|em) .+)?$/;
  // "qual serve ao meu projeto?": the same choice, said by what it has to fit.
  const FITS = /^(?:e |mas |and )?(?:entao )?(?:qual|quais|which)(?: one| ones)?(?: (?:deles|delas|dos dois|das duas|of them))?(?: me| nos)? (?:serve\w*|combina\w*|atende\w*|funciona\w*|encaixa\w*|compensa\w*|vale a pena|fits?|suits?|works?)(?: (?:melhor|mais|better|best))?(?: (?:ao|a|aos|para|pra|pro|no|na|com|em|for|in|with|my|our) .+)?$/;
  const MORE = /^(?:e |and |mas )(?:quanto|quando|onde|qual|quais|como|por que|quem|pesa|serve|funciona|tem|dura|vale|custa|isso|ele|ela|eles|elas|how|when|where|which|why|who|does|is|are|it|they)\b/;
  // Which of the searches he names, by a word of their own: "voltando às barracas", "a Alfa".
  function named(text, queries) {
    const has = new Set(plain(text).split(' ')), words = q => plain(q).split(' ').filter(w => w.length > 3 && !SMALL.has(w)), near = w => has.has(w) || has.has(w + 's') || has.has(w.replace(/s$/, ''));
    const hits = queries.map((q, i) => ({ i, n: words(q).filter(near).length })).filter(x => x.n), most = Math.max(0, ...hits.map(x => x.n));
    const several = /\b(?:compar\w*|diferenca|difference|qual|quais|which)\b/.test(plain(text));
    return (several ? hits : hits.filter(x => x.n === most)).sort((a, b) => b.n - a.n || a.i - b.i).map(x => x.i);
  }
  // Two searches are meant by "qual é melhor?" and "compare"; one by anything else.
  function follow(text, byName) {
    const raw = String(text || '').replace(/^\s*(?:(?:e|mas|então|ok),?\s+)?(?:voltando|volta|de volta|sobre|quanto|back to|about)\s[^,.:?!]{2,60}[,.:]\s*/i, ''); if (raw.length > 160) return null;
    const t = plain(raw).replace(/^(?:(?:hey|ei|oi|ola|ok) )?jarvis /, '').replace(/ (?:jarvis|por favor|please|senhor|sir)$/, '');
    if (OTHER.test(t)) return { type: 'other' };
    if (COMPARE.test(t)) return { type: 'compare' };
    if (PICK.test(t) || FITS.test(t)) return { type: 'pick' };
    if (byName && /^(?:e )?(?:agora )?compar/.test(t)) return { type: 'compare' };
    if (byName && /^(?:e )?(?:qual|quais|which)\b.*\b(?:melhor|melhores|pior|better|best|worst|mais|menos)\b/.test(t)) return { type: 'pick' };
    if (byName && raw !== String(text || '') && t) return { type: 'more' };
    return MORE.test(t) || (t.split(' ').length <= 10 && refers(raw)) ? { type: 'more' } : null;
  }

  const api = { refers, resolve, subject, propose, summary, follow, named };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisWebContext = api;
})(typeof window !== 'undefined' ? window : globalThis);
