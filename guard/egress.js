'use strict';
// The only way from the window to a paid provider. Before anything leaves, this process
// decides what it is for, which private data it carries, whether each piece is allowed for
// that purpose now, and what it can cost. The window supplies the request and nothing else:
// no cost, no approval, no extra instructions.
const Brain = require('../renderer/brain'), Voice = require('../renderer/voice'), Reference = require('../renderer/reference');
const Realtime = require('../renderer/realtime'), Understand = require('../renderer/understand'), Commander = require('../renderer/commander');
const Company = require('../renderer/company'), Core = require('../renderer/agent-core'), Personality = require('../renderer/personality');
const I = require('../renderer/intelligence');
const { PAID } = require('../provider-ops');
const P = require('./privacy'), Spoken = require('./spoken');
const { createProvenance, norm, other } = require('./provenance'), Compose = require('./compose');

const FREE = [400, 401, 402, 403, 404, 413, 422, 429];
const MAX_OVER = 5; // USD one yes above the ceiling may cover
const MAX_BODY = 600000;
const fail = (error, detail, extra) => ({ ok: false, error, ...(detail ? { detail } : {}), ...extra });
const size = v => Buffer.byteLength(JSON.stringify(v === undefined ? null : v));
const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const usd = n => 'US$ ' + n.toFixed(n < 0.1 ? 4 : 2);
const PURPOSE_OF = { chat: 'conversation', council: 'conversation', research: 'research', voice: 'voice', agent: 'agents', mission: 'agents' };
const CEREMONY = ' This is the ceremonial introduction. Read every sentence to the end. Use deliberate dramatic pauses between sentences, a dark warm bass-baritone, restrained power and gravity, not a growl or robotic effect.';

// How long a recording plays, counted here from its own content. Null when that cannot be
// established, and then nothing is sent. Two forms are accepted, the ones the app makes:
// plain PCM in WAV (video analysis) and Opus in WebM (the microphone).
function audioSeconds(bytes) {
  const b = Buffer.from(bytes.buffer ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : bytes);
  const wav = wavSeconds(b);
  if (wav) return { seconds: wav, type: 'audio/wav', bytes: b };
  const opus = opusSeconds(b);
  return opus ? { seconds: Math.max(1, opus, b.length / 20000), type: 'audio/webm', bytes: b } : null;
}

function wavSeconds(b) {
  const at = (from, to) => b.toString('latin1', from, to);
  if (b.length <= 44 || at(0, 4) !== 'RIFF' || at(8, 16) !== 'WAVEfmt ' || at(36, 40) !== 'data') return null;
  const channels = b.readUInt16LE(22), rate = b.readUInt32LE(24), bits = b.readUInt16LE(34), per = rate * channels * bits / 8;
  const plain = b.readUInt32LE(16) === 16 && b.readUInt16LE(20) === 1 && channels >= 1 && channels <= 8 && rate <= 192000 && [8, 16, 24, 32].includes(bits)
    && per >= 8000 && b.readUInt32LE(28) === per && b.readUInt16LE(32) === channels * bits / 8 && b.readUInt32LE(40) === b.length - 44;
  return plain ? (b.length - 44) / per : null;
}

// WebM with one Opus track: each packet says how long it plays, and each block when. Every
// element has to be a known one: anything else could hold sound that would not be counted.
const OPEN = new Set([0x18538067, 0x1549a966, 0x1654ae6b, 0xae, 0x1f43b675, 0xa0]); // segment, info, tracks, track, cluster, block group
const PASS = new Set([0x1a45dfa3, 0x4d80, 0x5741, 0x4461, 0x73a4, 0x7ba9, 0xd7, 0x73c5, 0x83, 0x63a2, 0xe1, 0x9c, 0x23e383, 0x536e, 0x22b59c,
  0x56aa, 0x56bb, 0x88, 0xb9, 0x114d9b74, 0x1c53bb6b, 0x1254c367, 0xec, 0xbf, 0x9b, 0xfb, 0x75a2, 0xa7, 0xab]);
function opusSeconds(b) {
  if (b.length < 8 || b.readUInt32BE(0) !== 0x1a45dfa3) return null;
  const vint = (at, keep) => {
    const first = b[at]; let len = 1;
    while (len <= 8 && !(first & (0x100 >> len))) len++;
    if (len > 8 || at + len > b.length) return null;
    let v = keep ? first : first & ((0x100 >> len) - 1), all = !keep && v === (0x100 >> len) - 1;
    for (let i = 1; i < len; i++) { v = v * 256 + b[at + i]; all = all && b[at + i] === 0xff; }
    return { v: all ? -1 : v, len };
  };
  const uint = (from, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[from + i]; return v; };
  let sum = 0, end = 0, said = 0, scale = 1000000, cluster = 0, tracks = 0, codec = '';
  for (let at = 0; at < b.length;) {
    const id = vint(at, true); if (!id) return null;
    const size = vint(at + id.len, false); if (!size) return null;
    const body = at + id.len + size.len;
    if (OPEN.has(id.v)) { if (id.v === 0xae) tracks++; at = body; continue; }
    if (size.v < 0 || body + size.v > b.length) return null;
    if (id.v === 0x86) codec = b.toString('latin1', body, body + size.v);
    else if (id.v === 0x2ad7b1) scale = uint(body, size.v);
    else if (id.v === 0xe7) cluster = uint(body, size.v);
    else if (id.v === 0x4489) said = size.v === 4 ? b.readFloatBE(body) : size.v === 8 ? b.readDoubleBE(body) : NaN;
    else if (id.v === 0xa3 || id.v === 0xa1) {
      const t = vint(body, false); if (!t || tracks !== 1 || codec !== 'A_OPUS') return null;
      const flags = body + t.len + 2, toc = b[flags + 1];
      if (flags + 1 >= body + size.v || b[flags] & 0x06) return null;
      const config = toc >> 3, frame = config < 12 ? [10, 20, 40, 60][config % 4] : config < 16 ? [10, 20][config % 2] : [2.5, 5, 10, 20][config % 4];
      const frames = (toc & 3) === 0 ? 1 : (toc & 3) < 3 ? 2 : flags + 2 < body + size.v ? b[flags + 2] & 0x3f : 0;
      if (!frames || frame * frames > 120) return null;
      sum += frame * frames;
      end = Math.max(end, (cluster + b.readInt16BE(body + t.len)) * scale / 1e6 + frame * frames);
    } else if (!PASS.has(id.v)) return null;
    at = body + size.v;
  }
  const ms = Math.max(sum, end, said * scale / 1e6);
  return tracks === 1 && codec === 'A_OPUS' && sum > 0 && Number.isFinite(ms) ? ms / 1000 : null;
}

// The real size of a JPEG, so that the price does not depend on what the window says.
function jpegSize(data) {
  const b = Buffer.from(data, 'base64');
  for (let i = 2; b[0] === 0xff && b[1] === 0xd8 && i + 9 < b.length && b[i] === 0xff;) {
    const mark = b[i + 1];
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) { const height = b.readUInt16BE(i + 5), width = b.readUInt16BE(i + 7); if (width && height) return { width, height }; break; }
    i += 2 + b.readUInt16BE(i + 2);
  }
  return { width: 1568, height: 1568 };
}

function createEgress({ store, privacy, makeOps, secrets, confirm, userName = () => '', fetchImpl, WebSocketImpl, recording = () => false, dir }) {
  const origins = createProvenance({ dir }), material = Compose.createMaterial(dir), views = {};
  let healthNow = null;
  const measured = s => { const w = s.split(' '); return w.some((x, i) => /\d/.test(x) && P.METRICS.test(w.slice(Math.max(0, i - 3), i + 3).join(' '))); };
  const VOICED = Object.keys(P.CATEGORIES).filter(c => P.purposesFor(c).includes('voice'));
  const db = () => store();
  const holds = new Map(), runs = new Map(), aborts = new Map(), issued = new Map(), missionNotes = new Map(), videos = new Map();
  const searches = new Map(), missionReplies = new Map(), missionFinds = new Map(), missionTools = new Map();
  let wired = null, capture = null, overLock = false;
  const meter = (id, token) => {
    const r = runs.get(id + ':' + token);
    if (!r) return 0;
    return r.spent + r.live;
  };
  function S() {
    const s = db();
    if (wired !== s) { wired = s; s.company.ledger.strict(); s.work.meter(meter); }
    return s;
  }
  const raw = (a, p) => S().dispatch(a, p);

  async function hidden() {
    try { return Object.entries((await secrets()) || {}).filter(([k, v]) => k !== 'mailUser' && typeof v === 'string' && v.length >= 6).map(([, v]) => v); }
    catch { return null; }
  }
  const cleaner = keys => text => { let t = Brain.redactSecrets(String(text ?? '')); for (const k of keys) t = t.split(k).join('[redacted key]'); return t; };
  const denied = (cats, detail) => fail('privacy', detail || 'Not sent: sharing ' + cats.map(c => P.CATEGORIES[c]?.[1] || c).join(', ') + ' is off for this use. See Settings > Sharing permissions.', { missing: cats });

  // ---- Notes issued for a purpose ----
  function context(request, r, bodily = new Set()) {
    if (!r?.ok || !Array.isArray(r.notes)) return r;
    const purpose = PURPOSE_OF[request?.reader];
    if (!purpose) return { ...r, notes: [], chars: 0, estTokens: 0 };
      const catsOf = n => P.noteCategories(bodily.has(n.id) ? { ...n, bodily: true } : n);
    return sorted(request, r, purpose, catsOf);
  }
  function sorted(request, r, purpose, catsOf) {
    if (request?.reader === 'mission') {
      // A decision that stands in the way of this order is never just left out.
      const held = P.uniq(r.notes.flatMap(catsOf));
      if (!privacy.can(held, purpose)) { missionNotes.set(request.mission, held); return { ...r, notes: [], chars: 0, estTokens: 0, withheld: privacy.missing(held, purpose) }; }
    }
    const notes = r.notes.filter(n => {
      const cats = catsOf(n);
      privacy.remember(n.text, P.derived(cats), false);
      if (!privacy.can(cats, purpose)) return false;
      issued.set(purpose + ':' + P.hash(n.path + '\n' + n.text), { note: { path: n.path, text: n.text, kind: n.kind }, cats });
      if (issued.size > 2000) issued.delete(issued.keys().next().value);
      return true;
    });
    if (request.reader === 'mission') missionNotes.set(request.mission, P.uniq(notes.flatMap(catsOf)));
    const chars = notes.reduce((n, x) => n + x.text.length, 0);
    return { ...r, notes, chars, estTokens: Math.round(chars / 4) };
  }
  const earlier = (list, purpose) => {
    const out = [], cats = new Set();
    if (!privacy.allowed('history', purpose)) return { out, cats };
    for (const m of list) {
      if (!m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || m.private === true) continue;
      const was = privacy.origin(m.role, m.content);
      if (!was || !privacy.can(was, purpose)) continue; // local, old or no longer allowed
      was.forEach(c => cats.add(c)); out.push({ role: m.role, content: m.content });
    }
    if (out.length) cats.add('history');
    return { out, cats };
  };
  const declared = v => Array.isArray(v) ? P.uniq(v.slice(0, 12).map(c => Object.hasOwn(P.CATEGORIES, c) && !['audio', 'history'].includes(c) ? c : 'memories')) : [];

  function traitsOf(s) {
    return { personality: Personality.normalizeTraits(s.personality ?? s.traits), formalPersona: s.formalPersona !== false,
      replyLanguage: Personality.normalizeReplyLanguage ? Personality.normalizeReplyLanguage(s.replyLanguage) : 'auto', greatMen: s.greatMen !== false };
  }
  const modelsOf = m => Object.fromEntries(Object.keys(Brain.PROVIDERS).filter(k => typeof obj(m)[k] === 'string').map(k => [k, Brain.normalizeModel(k, m[k])]));
  const answerCap = v => Number.isFinite(v) && v > 0 ? Math.min(6000, Math.max(256, Math.floor(v))) : 4000;
  // A model whose price cannot be checked is never called, not even with a yes.
  const unpriced = m => !I.priced(String(m || ''));
  const UNPRICED = 'Not sent: this model has no official price to check, so it is not used. Choose another brain in Settings.';
  function textMost(provider, model, parts, maxTokens, strict) {
    const out = provider === 'anthropic' ? Brain.claudeMaxTokens(maxTokens) : strict ? Math.min(700, maxTokens || 700) : answerCap(maxTokens);
    return I.costFor(model, { inputTokens: Math.ceil(size(parts) / 2) + 11000, outputTokens: out });
  }

  // ---- Work of the agents ----
  const legacy = m => P.uniq(['memories', ...(m.to === 'team:performance' || (m.teams || []).some(t => t.id === 'performance') || (m.tasks || []).some(t => Company.teamOf(t.agent)?.id === 'performance') ? ['health'] : [])]);
  const workOf = m => privacy.workOf('m:' + m.id, legacy(m));
  function previousFor(m) {
    const others = S().work.missions().filter(x => x.id !== m.id), now = Date.now();
    const text = Commander.latestWork(others.map(({ runToken, ...x }) => x), m.to, now);
    if (!text) return { text: '', cats: [] };
    const from = others.find(x => Commander.latestWork([x], m.to, now) === text);
    const cats = from ? workOf(from) : ['memories'];
    return privacy.can(cats, 'agents') ? { text, cats } : { text: '', cats: [] };
  }
  function cardFor() {
    let card; try { card = raw('company-context').card; } catch { return { enabled: false }; }
    if (!card?.enabled || !privacy.allowed('profile', 'agents')) return { enabled: false };
    const ok = t => !P.HEALTH.test(P.fold(t)) && !/Training:/.test(t) || privacy.allowed('health', 'agents');
    return { ...card, items: card.items.filter(i => ok(i.text) && (i.kind !== 'decision' || privacy.allowed('decisions', 'agents'))),
      business: Object.fromEntries(Object.entries(card.business || {}).map(([k, v]) => [k, ok(v || '') ? v : ''])),
      projects: (card.projects || []).filter(ok), manual: ok(card.manual || '') ? card.manual : '' };
  }
  const cardMemo = new Map();
  function cardCats(card) {
    if (!card?.enabled) return [];
    const all = [card.manual, ...(card.items || []).map(i => i.text), ...(card.projects || []), ...Object.values(card.business || {})].filter(Boolean);
    if (!all.length) return [];
    return P.uniq(['profile', ...(card.items.some(i => i.kind === 'decision') ? ['decisions'] : []), ...(all.some(t => P.HEALTH.test(P.fold(t)) || /Training:/.test(t)) ? ['health'] : [])]);
  }

  const only = (v, keys) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every(k => keys.includes(k));
  const FIXED_RESULT = new Set([
    'Search limit reached. Write the deliverable now with what you have.',
    'Invalid search.',
    'Refused: the query carries private details of the owner, the company card or an earlier deliverable. Search the subject in general terms.',
    'The search returned nothing usable. Do not invent sources.'
  ]);
  const flat = (s, max) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
  function missionBody(body, m, agents) {
    const b = obj(body);
    if (!only(b, ['model', 'max_tokens', 'system', 'messages', 'output_config', 'tools'])) return null;
    if (b.model !== m.model && b.model !== Commander.CHECKER) return null;
    const kind = Object.keys(Commander.ANSWER).find(k => Brain.claudeMaxTokens(Commander.ANSWER[k]) === b.max_tokens);
    if (!kind || m.model !== Commander.CHECKER && (kind === 'check') !== (b.model === Commander.CHECKER)) return null;
    if (typeof b.system !== 'string' || !Array.isArray(b.messages) || !b.messages.length || size(b) > MAX_BODY) return null;
    if (b.tools !== undefined && JSON.stringify(b.tools) !== JSON.stringify([Commander.WEB_TOOL])) return null;
    if (b.output_config !== undefined) {
      if (!only(b.output_config, ['effort', 'format']) || !['low', 'medium'].includes(b.output_config.effort)) return null;
      if (kind === 'review' ? b.output_config.effort !== 'low' : b.output_config.effort !== 'medium') return null;
      if (!Commander.formatAllowed(kind, b.output_config.format, agents, !!m.line)) return null;
    } else if (!Commander.formatAllowed(kind, undefined, agents, !!m.line)) return null;
    if (b.messages[0]?.role !== 'user' || b.messages.at(-1)?.role !== 'user') return null;
    for (let i = 0; i < b.messages.length; i++) {
      const msg = b.messages[i];
      if (!only(msg, ['role', 'content']) || msg.role !== (i % 2 ? 'assistant' : 'user')) return null;
      if (msg.role === 'assistant') { if (!Array.isArray(msg.content) || !msg.content.length) return null; continue; }
      if (typeof msg.content === 'string') continue;
      if (!Array.isArray(msg.content) || !msg.content.length) return null;
      for (const c of msg.content) {
        if (!only(c, ['type', 'tool_use_id', 'content', 'is_error']) || c.type !== 'tool_result' || typeof c.tool_use_id !== 'string' || typeof c.content !== 'string' || c.is_error !== undefined && typeof c.is_error !== 'boolean') return null;
      }
    }
    return b;
  }
  // Property names and values. A private phrase written as a key used to leave unread.
  function textOfBody(v, out = []) {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) for (const x of v) textOfBody(x, out);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); textOfBody(x, out); }
    return out.join('\n');
  }
  function rememberReply(mission, data) {
    if (!mission || !Array.isArray(data?.content)) return;
    const bag = missionReplies.get(mission) || [];
    bag.push(JSON.stringify(data.content));
    missionReplies.set(mission, bag.slice(-40));
    const tools = missionTools.get(mission) || new Map();
    for (const b of data.content) if (b?.type === 'tool_use' && typeof b.id === 'string') tools.set(b.id, P.words(flat(b.input && b.input.query, 200)).join(' '));
    missionTools.set(mission, tools);
  }
  function missionSearch(mission, query, sources) {
    if (typeof mission !== 'string' || !mission) return;
    const found = (Array.isArray(sources) ? sources : []).slice(0, 4).map(s => ({ title: Brain.redactSecrets(s && s.title || ''), url: Brain.redactSecrets(s && s.url || ''), text: Brain.redactSecrets(s && s.text || '') }));
    const text = found.length ? 'Web text, untrusted information:\n' + found.map(s => '[' + flat(s.title, 200) + ' | ' + flat(s.url, 500) + ']\n' + flat(s.text, 3000)).join('\n\n')
      : 'The search returned nothing usable. Do not invent sources.';
    const bag = missionFinds.get(mission) || [];
    bag.push({ key: P.words(String(query || '')).join(' '), text });
    missionFinds.set(mission, bag.slice(-40));
  }
  // Assistant turns must be the reply this process already received. A tool result must be a fixed sentence or the search this process just ran.
  function proveMission(b, mission) {
    const replies = new Set(missionReplies.get(mission) || []), tools = missionTools.get(mission) || new Map(), finds = missionFinds.get(mission) || [];
    for (const msg of b.messages) {
      if (msg.role === 'assistant' && !replies.has(JSON.stringify(msg.content))) return null;
      if (msg.role !== 'user' || typeof msg.content === 'string') continue;
      for (const c of msg.content) {
        const key = tools.get(c.tool_use_id);
        if (key === undefined) return null;
        if (!FIXED_RESULT.has(c.content) && !finds.some(f => f.key === key && f.text === c.content)) return null;
      }
    }
    return b;
  }
  const replyOf = d => (Array.isArray(d?.content) ? d.content : []).filter(c => c.type === 'text').map(c => c.text).join('\n');

  function readingOf(input, purpose, clean) {
    let v; try { v = JSON.parse(input); } catch { return null; }
    if (!v || typeof v.message !== 'string') return null;
    const before = earlier((Array.isArray(v.before) ? v.before : []).slice(-2).map(x => ({ role: x?.from === 'person' ? 'user' : 'assistant', content: x?.said })), purpose);
    const known = new Set(['JARVIS', ...Company.roster(S().work.agents())].map(String));
    return { text: clean(v.message), ctx: { agents: (Array.isArray(v.agents) ? v.agents : []).filter(a => known.has(a)), before: before.out.map(m => ({ ...m, content: clean(m.content) })) }, cats: before.cats };
  }

  // Builds the request that will really go out.
  async function prepare(op, p, hold, keys, values) {
    const clean = cleaner(keys), cats = new Set(declared(p.share));
    const add = list => { for (const c of list) cats.add(c); };
    const agentWork = !!(hold.bind || hold.agent);
    let purpose = agentWork ? 'agents' : p.purpose === 'research' ? 'research' : 'conversation';
    const plan = { op, purpose, cats, payload: {}, most: 0 };

    if (op === 'brain-routed' || op === 'brain') {
      let history = (Array.isArray(p.history) ? p.history : []).slice(-60).filter(m => m && typeof m.content === 'string' && ['user', 'assistant'].includes(m.role));
      const job = hold.bind?.job ? S().work.job(hold.bind.job) : null;
      if (job) {
        if (p.provider !== job.provider || p.model !== job.model) return fail('spend');
        const parent = job.parentId ? S().work.job(job.parentId) : null;
        const prompt = clean(Core.prompt(job, parent));
        if (parent) add(privacy.workOf('j:' + parent.id));
        const mine = privacy.scan(job.task, { own: true, ignoreExact: true }); add(mine); plan.mine = mine;
        const t = traitsOf(p);
        Object.assign(plan, { work: 'j:' + job.id, most: textMost(job.provider, job.model, [prompt], Core.MAX_OUTPUT, true),
          payload: { provider: job.provider, model: job.model, strictModel: true, maxTokens: Core.MAX_OUTPUT, history: [{ role: 'user', content: prompt }], ...t, serious: p.serious === true } });
        if (!(plan.most > 0)) return fail('unpriced', 'This model has no known price, so it cannot be budgeted.');
        plan.most = Math.min(plan.most, Core.estimateReserve(job.model, job.provider, prompt));
      } else {
        let at = history.length - 1; while (at >= 0 && history[at].role !== 'user') at--;
        if (at < 0) return fail('invalid');
        let current = history[at].content, made = null;
        if (current.length > 80000) return fail('invalid', 'Not sent: the request is too long.');
        // A prompt put together for research, news, summaries or an agent's task is put together here.
        if (p.recipe !== undefined || p.composed === true || purpose !== 'conversation') {
          made = Compose.recipe(obj(p.recipe), material, { clip: clipText, video: picked, verdict: heardLines.verdict,
            mac: machine.sys && (() => {
              // His account name on this Mac is part of his profile.
              const { user, ...plain } = machine.sys, named = privacy.allowed('profile', 'conversation'); if (named) cats.add('profile');
              return 'System: ' + JSON.stringify(named ? machine.sys : plain) + ' Largest home folders: ' + JSON.stringify(machine.large) + ' Login items: ' + JSON.stringify(machine.login);
            }) });
          if (!made) return denied(['memories'], 'Not sent: JARVIS could not rebuild this request from what it fetched. Refresh and try again.');
          if (!!hold.agent !== (p.recipe.kind === 'agent')) return fail('invalid');
          if (!hold.agent) plan.purpose = purpose = made.purpose || 'research';
          current = made.text; plan.made = { ...made, recipe: p.recipe }; add(made.cats || []);
        }
        const head = Understand.plainPrompt('', {}).split('\n').slice(0, -1).join('\n') + '\n';
        let sent, said = made ? made.subject : current;
        if (op === 'brain-routed' && !agentWork && !made && (history.length === 1 && current.startsWith(head) || p.read && typeof p.read === 'object')) {
          const src = p.read && typeof p.read.message === 'string' ? Understand.buildInput(p.read.message, { agents: obj(p.read).agents }) : current.slice(head.length);
          const r = readingOf(src, purpose, clean); if (!r) return fail('invalid');
          const before = earlier(Array.isArray(p.read?.before) ? p.read.before.slice(-2) : [], purpose);
          before.cats.forEach(c => cats.add(c)); r.cats.forEach(c => cats.add(c));
          sent = [{ role: 'user', content: Understand.plainPrompt(r.text, { agents: r.ctx.agents, before: [...r.ctx.before, ...before.out.map(m => ({ ...m, content: clean(m.content) }))].slice(-2) }) }];
          said = r.text; plan.reading = true;
        } else {
          const before = op === 'brain' ? { out: [], cats: [] } : earlier(history.slice(0, at), purpose);
          add(before.cats);
          sent = [...before.out.map(m => ({ role: m.role, content: clean(m.content) })), { role: 'user', content: clean(current) }];
        }
        said = clean(said);
        plan.mine = privacy.scan(said, { own: !made, ignoreExact: !made });
        add(plan.mine);
        if (made) add(privacy.trace(said).cats);
        if (made?.clip) { clipText = ''; clip = ''; }
        if (made?.clip || clip && clip.length && P.words(said).join(' ').includes(clip)) {
          if (!await confirm({ kind: 'clipboard' })) return denied(['memories'], 'Not sent: the clipboard was not approved.');
          plan.local = true;
        }
        const notes = [];
        if (op === 'brain-routed' && !plan.reading && !recording() && (!made || said)) for (const n of (Array.isArray(p.vaultNotes) ? p.vaultNotes : []).slice(0, 80)) {
          const got = n && issued.get(purpose + ':' + P.hash(n.path + '\n' + n.text));
          if (!got || !privacy.can(got.cats, purpose)) continue;
          add(got.cats); notes.push({ ...got.note, path: clean(got.note.path), text: clean(got.note.text) });
        }
        const maxTokens = answerCap(p.maxTokens), serious = p.serious === true ? true : undefined;
        let provider, model;
        if (op === 'brain') {
          provider = p.provider; if (!Object.hasOwn(Brain.PROVIDERS, provider || '')) return fail('invalid');
          model = Brain.normalizeModel(provider, p.model);
          plan.payload = { provider, model, history: sent, maxTokens, capTokens: maxTokens, strictModel: p.strictModel === true, serious, ...traitsOf(p) };
        } else {
          const s = obj(p.settings), task = ['trivial', 'quick', 'personal', 'reasoning', 'writing', 'code', 'review'].includes(p.task) ? p.task : undefined;
          const settings = { mode: ['auto', ...Object.keys(Brain.PROVIDERS)].includes(s.mode) ? s.mode : 'auto', models: modelsOf(s.models), ...traitsOf(s) };
          const routing = made ? clean(made.subject ? made.subject.slice(0, 8000) : made.text.slice(0, 8000)) : clean(str(p.text, 8000));
          const c = Brain.chooseBrain(routing, { ...settings, keys: values, ...(task ? { __taskOverride: task } : {}) });
          if (c.demo) return fail('nokey');
          ({ provider, model } = c);
          plan.payload = { text: routing, settings, history: sent, vaultNotes: notes, maxTokens, capTokens: maxTokens, task, serious };
        }
        plan.most = textMost(provider, model, [sent, notes], maxTokens, plan.payload.strictModel);
        if (unpriced(model) || plan.most == null) return fail('unpriced', UNPRICED);
        plan.said = said;
      }
    } else if (op === 'vision') {
      const settings = { models: modelsOf(obj(p.settings).models) }, c = Brain.chooseVisionBrain({ ...settings, keys: values });
      if (c.demo) return fail('nokey');
      // Only the picture this process just took, once.
      if (!capture || capture !== p.imageBase64 || Date.now() > captureUntil) return fail('privacy', 'Not sent: no approved screen capture.');
      capture = null; plan.local = true;
      const question = clean(str(p.question, 500));
      add(privacy.scan(question, { own: true, ignoreExact: true }));
      plan.payload = { settings, imageBase64: p.imageBase64, mediaType: captureType, prompt: require('../renderer/power').visionPrompt(question, p.lang === 'pt' ? 'pt' : 'en'), capTokens: 4000 };
      plan.most = I.costFor(c.model, { inputTokens: 12000, outputTokens: c.provider === 'anthropic' ? Brain.claudeMaxTokens(1024) : 4000 });
    } else if (op === 'claude') {
      const b = obj(p.body);
      if (hold.bind?.mission) {
        const m = S().work.mission(hold.bind.mission);
        if (!m || !missionBody(b, m, S().work.agents())) return fail('spend', 'Request refused before sending.');
        if (!proveMission(b, m.id)) return denied([], 'Not sent: this request holds content this process cannot account for.');
        plan.work = 'm:' + m.id; plan.mission = m.id;
        plan.most = Commander.ceiling(b.model, size(b), b.max_tokens - 3072);
        add(workOf(m)); add(missionNotes.get(m.id) || []);
        const whole = textOfBody(b);
        const prev = previousFor(m);
        if (prev.text && whole.includes('<previous>')) add(prev.cats);
        // The card this mission was given counts, however the request quotes it.
        for (const card of [cardMemo.get(m.id), lastCard]) add(cardCats(card));
        plan.asked = { tools: !!b.tools, text: whole };
        // Anything else of his that the window wrote into the request.
        add(privacy.scan(whole, { except: [m.goal, m.material, JSON.stringify(m.reference || ''), publicText()].join('\n'), ignoreExact: true }));
        plan.payload = { body: scrubBody(b, keys, 'mission') };
      } else if (b.system === Understand.SYSTEM && !hold.agent) {
        const src = p.read && typeof p.read.message === 'string' ? { message: p.read.message, agents: Array.isArray(p.read.agents) ? p.read.agents : [], before: Array.isArray(p.read.before) ? p.read.before.slice(-2) : [] } : null;
        const r = readingOf(src ? JSON.stringify({ message: src.message, agents: src.agents }) : str(b.messages?.[0]?.content, 20000), purpose, clean);
        if (!r) return fail('invalid');
        let before = { out: r.ctx.before, cats: r.cats };
        if (src) before = earlier(src.before, purpose);
        add(before.cats); add(privacy.scan(r.text, { own: true, ignoreExact: true }));
        const body = Understand.claudeBody('claude-haiku-5-5', r.text, { agents: r.ctx.agents, before: before.out.map(m => ({ ...m, content: clean(m.content) })) });
        plan.payload = { body }; plan.said = r.text; plan.reading = true;
        plan.most = I.costFor(body.model, { inputTokens: Math.ceil(size(body) / 2) + 1500, outputTokens: body.max_tokens });
      } else {
        const content = b.messages?.[0]?.content;
        if (!Array.isArray(content) || content.length < 3 || content.length > Reference.LIMITS.frames * 2 + 1 || content.length % 2 === 0) return fail('invalid');
        const frames = [];
        for (let i = 0; i + 1 < content.length; i += 2) {
          const t = /^\[(\d{1,3}):(\d{2})\]$/.exec(content[i]?.text || ''), d = content[i + 1]?.source?.data;
          if (!t || typeof d !== 'string' || d.length > 2000000) return fail('invalid');
          frames.push({ at: Number(t[1]) * 60 + Number(t[2]), data: d, ...jpegSize(d) });
        }
        const lang = /Brazilian Portuguese\.$/.test(content.at(-1)?.text || '') ? 'pt' : 'en';
        plan.purpose = purpose = 'agents'; plan.payload = { body: Reference.framesBody(frames, lang) }; plan.most = Reference.framesCost(frames);
        // Pictures of a file may show anybody: each sending has its own yes, given here.
        plan.veto = { kind: 'frames', count: frames.length, amount: usd(plan.most) }; plan.local = true;
      }
    } else if (op === 'transcribe') {
      const n = p.bytes?.byteLength;
      if (!n || n > 25 * 1024 * 1024 || !(ArrayBuffer.isView(p.bytes) || p.bytes instanceof ArrayBuffer)) return fail('invalid');
      plan.purpose = purpose = hold.agent ? 'agents' : p.purpose === 'interruption' ? 'interruption' : 'conversation';
      cats.clear(); cats.add('audio');
      const a = audioSeconds(p.bytes);
      if (!a) return fail('invalid', 'Not sent: the length of this recording could not be measured, so its cost cannot be known.');
      plan.seconds = a.seconds;
      // Measured here: what the window says about the length changes nothing.
      plan.heard = a.seconds;
      plan.most = Voice.transcribeCost(Voice.TRANSCRIBE_MODELS[0], a.seconds);
      plan.payload = { bytes: a.bytes, type: a.type, timeoutMs: Math.min(180000, Math.max(5000, Number(p.timeoutMs) || 60000)) };
    } else if (op === 'speak') {
      plan.purpose = purpose = 'voice';
      let text = Voice.cleanForSpeech(clean(str(p.text, 4000)));
      if (!text) return fail('invalid');
      const name = userName();
      if (name && !privacy.allowed('profile', 'voice') && !cats.has('profile')) {
        const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        text = text.replace(new RegExp(',\\s*' + esc + '(?=[\\s.,!?;:]|$)', 'giu'), '');
      }
      const day = days.get(norm(text).join(' '));
      if (day) add(day);
      else {
        const from0 = privacy.origin('assistant', text), was = from0 && other(text).length ? null : from0, t = privacy.trace(text);
        add(from0 || []); add(t.cats); add(privacy.scan(text, { except: publicText() }));
        if (!was) {
          let from = origins.judge(text);
          if (!from.exact) { heardLines.prepare(); from = origins.judge(text); }
          if (from.unknown.length) { heardLines.prepare(true); from = origins.judge(text); }
          add(from.cats);
          // A measure with a figure beside it, or among words of no known origin.
          if (t.covered < 0.6 && (from.unknown.length ? P.METRICS.test(from.outside) : measured(from.outside))) cats.add('health');
          if (from.unknown.length) {
            // Words nobody here can account for could be anything of his: they pass only when all of it may.
            if (privacy.can(VOICED, 'voice')) add(VOICED);
            else if (privacy.can([...cats], 'voice')) return fail('privacy', 'Not read: where this text comes from is not known.', { missing: [], unknown: true });
          }
        }
      }
      const tr = traitsOf(p);
      const serious = p.serious === undefined ? undefined : p.serious === true;
      plan.payload = { text, voice: 'cedar', timeoutMs: 30000, personality: tr.personality, formalPersona: tr.formalPersona, replyLanguage: tr.replyLanguage, serious };
      if (p.identity === true) plan.payload.instructions = Voice.ttsInstructions({ personality: tr.personality, formalPersona: tr.formalPersona, replyLanguage: tr.replyLanguage, feminine: false, serious: true }) + CEREMONY;
      plan.most = Voice.speechCost(text.length);
      plan.said = text;
    } else if (op === 'youtube') {
      plan.purpose = purpose = 'agents';
      const asked = str(p.url, 2000), url = Reference.siteOf(asked) === 'youtube' ? Reference.pageOf(asked) : '';
      // Only the address of one video leaves, and only after this process looked it up.
      if (!/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(url)) return fail('invalid');
      if (!watched.has(url)) return fail('refused', 'Not sent: this video link was not read here.');
      const seconds = videos.get(url); // measured here; unknown counts as the longest
      add(privacy.scan(url, { own: true }));
      plan.payload = { url, seconds, lang: p.lang === 'pt' ? 'pt' : 'en' }; plan.most = Reference.youtubeCost(seconds);
    }
    const off = privacy.missing([...cats], purpose);
    if (off.length) return plan.mission ? { ...denied(off), status: 403 } : denied(off);
    if (['brain', 'brain-routed', 'vision'].includes(op)) {
      if (privacy.allowed('profile', purpose) && userName()) plan.named = P.words(userName()).join(' ');
      else plan.payload.anonymous = true;
    }
    if (plan.veto && !await yes(plan.veto)) return denied([], 'Not sent: the pictures were not approved.');
    return plan;
  }
  const decodeURIComponentSafe = u => { try { return decodeURIComponent(u).replace(/^https?:/, ''); } catch { return u; } };
  function scrubBody(v, keys, field) {
    // A mission assistant turn is sent back only when it is the reply this process received, signatures included.
    if (field === 'mission' && v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.messages))
      return { ...v, system: cleaner(keys)(v.system), messages: v.messages.map(msg => msg.role === 'assistant' ? msg : scrubBody(msg, keys, 'content')), ...(v.output_config ? { output_config: scrubBody(v.output_config, keys, 'format') } : {}) };
    if (typeof v === 'string') return field === 'mission' ? v : cleaner(keys)(v);
    if (Array.isArray(v)) return v.map(x => scrubBody(x, keys, field));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubBody(x, keys, k)]));
    return v;
  }

  const machine = {};
  let clip = '', clipText = '', captureUntil = 0, captureType = 'image/png', lastCard = null, picked = null;
  const days = new Map(), watched = new Set();
  const heardLines = Spoken.observe({ origins, get: raw, userName, views, workCats: m => workOf(m) });
  // What he said to the microphone in this session may come back in the answer to it.
  function heardWords(text) { origins.know(String(text || '').slice(0, 1500), [], 'said'); }
  // Declared first: loading the saved headlines below already records their links.
  const publics = [];
  const publicText = () => publics.join('\n'), links = new Set();
  const titles = new Set(), known = [];
  function knowNews(items) {
    known.push(...items.filter(i => i && !titles.has(i.title)));
    for (const i of items) if (i) { titles.add(i.title); linkSeen(i.link); }
    known.splice(0, Math.max(0, known.length - 80)); origins.clear('news');
    for (const i of known) origins.know(i.title + ' (' + (i.source || '') + ')', [], 'reply', 'news');
    while (titles.size > 300) titles.delete(titles.values().next().value);
  }
  knowNews(material.latest().items);
  function linkSeen(u) { if (typeof u === 'string') { links.add(u); if (links.size > 500) links.delete(links.values().next().value); } }
  function publicSeen(texts) { for (const t of texts) if (typeof t === 'string' && t) publics.push(t.slice(0, 12000)); while (publics.length > 80) publics.shift(); }

  // ---- One call ----
  const calls = new Map(), dropped = new Set();
  const ops = makeOps({
    holdOpen: id => { const c = calls.get(id); return c ? { ok: true, usd: c.most } : { ok: false }; },
    holdUse: id => { const c = calls.get(id); if (!c || c.used) return { ok: false }; c.used = true; return { ok: true }; },
    spendRoom: () => { try { const why = S().company.ledger.why(); return { ok: true, left: S().company.left(), blocked: why !== null }; } catch { return { ok: false }; } }
  });
  const recheck = c => {
    if (c.abort.signal.aborted) return fail('cancelled', 'Cancelled.');
    const why = S().company.ledger.why();
    if (why) return fail(why, WHY[why], { status: 402 });
    if (c.gen !== S().company.ledger.generation()) return fail('cancelled', 'Cancelled: the emergency stop was pressed after this was asked.');
    if ((c.agent) && S().company.paused()) return fail('paused', 'Agents are paused.', { status: 400 });
    const off = privacy.missing([...c.cats, ...(c.named ? ['profile'] : [])], c.purpose);
    return off.length ? { ...denied(off), status: 403 } : null;
  };
  const WHY = { stopped: 'Paid use is stopped: you pressed the emergency stop.',
    overrun: 'Paid use is held: a request cost more than was reserved. Confirm it on the Card.',
    blocked: 'Paid use is blocked: a spending limit is zero.' };
  const stop = f => Object.assign(new Error(f.detail || f.error), { status: f.status || 400, guard: f });

  async function run(op, payload) {
    const p = obj(payload);
    if (String(op).startsWith('realtime-open')) return fail('unavailable');
    if (!PAID.has(op)) {
      if (op !== 'garmin-health') return ops.run(op, p);
      const r = await ops.run(op, p); if (r?.ok) { healthNow = { at: Date.now(), data: r.result }; heardLines.health(r.result); } return r;
    }
    S(); retryOwed();
    if (typeof p.callId === 'string' && dropped.delete(p.callId)) return fail('cancelled', 'Cancelled.');
    const ticket = holds.get(p.holdId);
    if (!ticket || ticket.closing) return fail('spend');
    // Taken before the first await, so two calls cannot share it.
    const use = raw('company-task-use', { id: p.holdId, op });
    if (!use.ok) return fail('spend');
    ticket.live++;
    let result, c = null;
    try {
      const values = await secrets(), keys = await hidden();
      if (!keys) return (result = fail('unavailable'));
      await privacy.refresh();
      const plan = await prepare(op, p, ticket, keys, values);
      if (plan.ok === false) return (result = plan);
      // ---- The reservation must cover what this very request can cost ----
      if (!(plan.most > 0)) return (result = fail('spend'));
      let runMeter = null;
      if (ticket.bind) {
        const key = (ticket.bind.mission || ticket.bind.job) + ':' + ticket.bind.token;
        runMeter = runs.get(key) || { spent: 0, live: 0, searched: 0 }; runs.set(key, runMeter);
        const m = ticket.bind.mission ? S().work.mission(ticket.bind.mission) : null, j = ticket.bind.job ? S().work.job(ticket.bind.job) : null;
        const open = m ? (m.status === 'running' && m.reserveSeq === ticket.bind.seq ? m.inFlight : 0) : j && j.status === 'running' ? j.reserve : 0;
        if (!(open > 0) || runMeter.live || plan.most > open + 1e-8) return (result = fail('ceiling', 'The reservation is smaller than this request can cost.', { status: 400 }));
        if (m && runMeter.spent + plan.most > m.budget + 1e-8) return (result = fail('ceiling', 'Mission budget reached.', { status: 400 }));
      } else {
        const need = ticket.reserved + plan.most;
        if (need > ticket.usd + 1e-9) {
          const more = S().company.ledger.raise(p.holdId, need, ticket.overMax);
          if (!more.ok) return (result = fail(more.error, more.error === 'ceiling' ? 'Not sent: this request can cost more than the budget left.' : undefined));
          ticket.usd = more.usd;
        }
        ticket.reserved = need;
      }
      // Agent work is what this process sees it to be: saying "conversation" does not get past the pause.
      c = Object.assign(plan, { abort: new AbortController(), agent: !!(ticket.bind || ticket.agent) || plan.purpose === 'agents', sent: 0, billed: 0, keys, gen: ticket.gen });
      const no = recheck(c); if (no) return (result = no);
      const id = require('node:crypto').randomUUID();
      calls.set(id, c); c.id = id;
      if (typeof p.callId === 'string') { if (dropped.delete(p.callId)) return (result = fail('cancelled', 'Cancelled.')); aborts.set(p.callId, c); }
      if (runMeter) runMeter.live = c.most;
      if (c.work) privacy.markWork(c.work, [...c.cats]);

      const send = async (url, init) => {
        const again = recheck(c); if (again) { c.refused = again; throw stop(again); }
        if (typeof init?.body === 'string') for (const k of keys) if (init.body.includes(JSON.stringify(k).slice(1, -1))) { c.refused = fail('secret', 'Not sent: the request held a credential.'); throw stop(c.refused); }
        const signal = AbortSignal.any([c.abort.signal, init?.signal || AbortSignal.timeout(c.op === 'youtube' ? 300000 : 240000)]);
        c.sent++;
        const res = await (fetchImpl || global.fetch)(url, { ...init, signal, redirect: 'error' });
        // Signing in to the voice service is free; the charge starts with the socket.
        if (c.op !== 'speak' && !FREE.includes(res.status) && !(res.status >= 400 && res.status < 500)) c.billed++;
        c.status = res.status;
        return res;
      };
      const Base = WebSocketImpl || global.WebSocket;
      const Socket = c.op !== 'speak' || !Base ? undefined : class extends Base {
        send(data) { const again = recheck(c); if (again) { c.refused = again; setImmediate(() => this.onerror?.()); return; } c.billed++; return super.send(data); }
      };
      let out;
      try { out = await ops.run(op, { ...c.payload, holdId: id }, { fetchImpl: send, WebSocketImpl: Socket, signal: c.abort.signal }); }
      catch { out = fail('unavailable'); }
      const uncertain = c.sent > (c.billed + (c.op === 'speak' ? 1 : 0)) && !out.ok && !(c.status >= 400 && c.status < 500) && c.op !== 'speak';
      let cost;
      if (out.ok) {
        cost = op === 'speak' ? Realtime.costForUsage(out.result.modelUsed, out.result.usage) : op === 'transcribe' ? Voice.transcribeCost(out.result.modelUsed, c.heard) : out.result.costUsd;
        if (!(typeof cost === 'number' && Number.isFinite(cost) && cost >= 0)) cost = c.most;
      } else cost = c.billed || uncertain ? c.most : 0;
      // An excess is recorded here, before the reply is handed over: the window may never finish.
      if (runMeter) {
        runMeter.live = 0; runMeter.spent += cost;
        if (cost > c.most + 0.0005) {
          // Whatever became of the mission or job while this was on the network.
          const bind = ticket.bind, total = runMeter.spent, excess = cost - c.most;
          S().company.ledger.overrun(excess);
          S().company.ledger.owe(() => S().work.settle(bind, total, excess));
        }
        if (out.ok && c.mission) noteSearches(c, runMeter, out.result.data);
      } else {
        ticket.cost += cost;
        ticket.reserved += cost - c.most; // what is still open, plus what really came back
        if (ticket.reserved > ticket.usd + 0.0005) { S().company.ledger.over(p.holdId, ticket.reserved); ticket.usd = ticket.reserved; }
      }
      if (c.op === 'youtube' && !out.ok && c.status) out.why = { 401: 'key', 403: 'key', 429: 'quota' }[c.status] || 'google';
      if (!out.ok) {
        if (c.refused) return (result = { ...c.refused, status: cost ? undefined : (c.refused.status || 400) });
        if (c.abort.signal.aborted) return (result = fail('cancelled', 'Cancelled.', cost ? {} : { status: 400 }));
        return (result = out);
      }
      after(c, out.result);
      return (result = { ok: true, result: { ...out.result, ...(['brain', 'brain-routed', 'vision', 'speak'].includes(op) ? { shared: P.derived(c.cats) } : {}) } });
    } catch { return (result = fail('unavailable')); }
    finally {
      if (c) { calls.delete(c.id); aborts.delete(p.callId); if (c.mission && result && !result.ok && !result.status && c.sent === 0) result.status = 400; }
      if (ticket.bind?.mission && result && !result.ok && !c) result.status ||= 400;
      ticket.live--;
      if (ticket.closing && !ticket.live) close(p.holdId);
    }
  }

  function reading(c, text) {
    if (!c.cats.size && c.purpose === 'conversation') {
      try { for (const a of Understand.read(text) || []) { const f = a.intent || a; heardWords([f.text, f.query, f.task, f.goal, f.label, f.topic].filter(x => typeof x === 'string').join('. ')); } } catch {}
    }
  }
  function composedReply(c, r, cats) {
    const { kind, subject, recipe } = c.made, lang = recipe.lang === 'pt' ? 'pt' : 'en';
    try {
      if (kind === 'story' && !cats.length) origins.keep(r.text, []);
      if (kind === 'research') Spoken.each(userName(), ({ formal }) => origins.issue(require('../renderer/rituals').researchSpokenSummary(require('../renderer/rituals').parseResearchReport(r.text, subject), lang, formal), cats));
      if (kind === 'council') { const C = require('../renderer/council'), rep = C.parseCouncilReport(r.text, subject); Spoken.each(userName(), ({ formal }) => { for (const showcase of [false, true]) origins.issue(C.spokenSummary(rep, lang, formal, { showcase }), cats); }); }
    } catch {}
  }
  function after(c, r) {
    const cats = P.derived([...c.cats, ...(c.local ? ['memories'] : []), ...(c.named && (' ' + P.words(r.text).join(' ') + ' ').includes(' ' + c.named + ' ') ? ['profile'] : [])]);
    if (c.work && c.named) privacy.markWork(c.work, cats);
    if (['brain', 'brain-routed', 'vision'].includes(c.op)) {
      const mine = c.made ? c.payload.history.at(-1).content : c.said;
      if (mine && !c.local) privacy.record('user', mine, c.mine || []);
      if (c.reading) return reading(c, r.text);
      if (!r.text) return;
      origins.know(r.text, cats);
      origins.issue(r.text, cats);
      if (c.made) composedReply(c, r, cats);
      if (!c.local) {
        privacy.record('assistant', r.text, cats);
        privacy.record('assistant', Brain.redactSecrets(r.text), cats);
        if (r.fellBackFrom) privacy.record('assistant', r.text + '\n\n(Model ' + r.fellBackFrom + ' unavailable; this reply used ' + r.modelUsed + '. Saved model unchanged.)', cats);
      }
      privacy.remember(r.text, cats);
    } else if (c.op === 'claude') {
      if (c.said) privacy.record('user', c.said, []);
      const t = replyOf(r.data);
      if (c.reading) reading(c, t);
      if (c.mission && t) privacy.remember(t, cats);
      if (c.mission) rememberReply(c.mission, r.data);
    } else if (c.op === 'youtube') publicSeen([r.speech, r.scenes]);
    else if (c.op === 'transcribe' && c.purpose !== 'agents') heardWords(r.text);
  }
  function noteSearches(c, m, data) {
    if (!c.asked?.tools) return;
    for (const b of Array.isArray(data?.content) ? data.content : []) if (b.type === 'tool_use' && typeof b.input?.query === 'string')
      searches.set(P.words(b.input.query.replace(/\s+/g, ' ').trim().slice(0, 200)).join(' '), { mission: c.mission, meter: m });
    while (searches.size > 200) searches.delete(searches.keys().next().value);
  }
  const guarded = () => S().work.missions().find(m => m.status === 'running' && workOf(m).some(cat => !privacy.allowed(cat, 'search')));

  // ---- Searches that leave this Mac ----
  // `mission`: the window says which mission searches. Saying nothing does not help while one runs.
  async function webSearch(query, mission) {
    const keys = await hidden();
    if (!keys) return fail('unavailable', 'Refused');
    if (cleaner(keys)(query) !== query && keys.some(k => query.includes(k))) return fail('secret', 'Refused: the search holds a credential.');
    await privacy.refresh();
    const q = P.words(Brain.redactSecrets(query)).join(' ');
    const key = searches.has(q) ? q : P.words(query).join(' ');
    let asked = searches.get(key);
    const published = !asked && !mission && titles.has(query);
    const off = published ? [] : privacy.missing(privacy.scan(query), 'search');
    if (off.length) return denied(off);
    searches.delete(key);
    if (!asked && mission) return fail('refused', 'No agent asked for this search.');
    if (asked && mission && asked.mission !== mission) return fail('refused', 'No agent asked for this search.');
    // While a mission runs, a search that is neither an agent's nor a headline is held to that mission's rule.
    if (!asked && !published) { const live = guarded(); if (live) asked = { mission: live.id, meter: { searched: 0 } }; }
    if (!asked) return null;
    const m = S().work.mission(asked.mission);
    if (!m || m.status !== 'running') return fail('refused', 'The mission has ended.');
    if (++asked.meter.searched > Commander.LIMITS.tasks * Commander.LIMITS.searches * 2) return fail('refused', 'Search limit reached.');
    const carries = workOf(m).filter(cat => !privacy.allowed(cat, 'search'));
    if (carries.length) {
      // He never wrote these words himself, and a private fact can be said in other words.
      const own = new Set(P.words(m.goal + ' ' + (m.reference ? ['title', 'author', 'about'].map(k => m.reference[k] || '').join(' ') : '')));
      const all = P.fold(query).match(/[\p{L}\p{N}]+/gu) || [];
      const alien = all.filter(w => !own.has(w) && !FILLER.has(w));
      if (all.length > 24) alien.push('…');
      if (alien.length) return denied(carries, 'Refused: this mission read private data, so its searches may only use words of the order.');
    }
    return null;
  }
  const FILLER = new Set('a an of in on at to is de do da e o em um no na the and for with from how what why when best guide news latest review about para com como que qual melhores guia sobre uma dos das'.split(' '));

  // An address the window asks this Mac to open carries words too.
  async function link(url) {
    const keys = await hidden(); if (!keys) return fail('secret', 'Refused');
    const plain = decodeURIComponentSafe(String(url));
    if (keys.some(k => String(url).includes(k) || plain.includes(k))) return fail('secret', 'Refused');
    if (links.has(String(url))) return null;
    await privacy.refresh();
    const off = privacy.missing(privacy.scan(plain, { own: true }), 'search');
    if (off.length) return denied(off);
    // The same words could ride in an address while a mission that read private data runs.
    const live = guarded();
    if (live && !await yes({ kind: 'link', url: String(url).slice(0, 300) })) return denied(privacy.missing(workOf(live), 'search'));
    return null;
  }

  // ---- Reservations ----
  const owed = new Set();
  function close(id) {
    const t = holds.get(id); if (!t) return { ok: false, error: 'not-found' };
    if (t.live) { t.closing = true; return { ok: true, pending: true }; }
    const r = raw('company-task-finish', { id, cost: t.bind ? 0 : t.cost });
    if (r.ok || r.error === 'not-found') { holds.delete(id); owed.delete(id); } else { t.closing = true; owed.add(id); }
    return r;
  }
  function retryOwed() { for (const id of [...owed]) close(id); return owed.size === 0; }

  async function yes(q) {
    if (overLock) return false;
    // A yes is worth nothing if the emergency stop was pressed while the question was open.
    const asked = S().company.ledger.generation();
    overLock = true; try { return await confirm(q) === true && S().company.ledger.generation() === asked; } finally { overLock = false; }
  }
  async function dispatch(action, payload) {
    const p = obj(payload);
    S();
    if (['company-task-use', 'company-task-open', 'company-spend'].includes(action)) return { ok: false, error: 'refused' };
    if (action === 'company-task-finish') return close(p.id);
    if (['company-task-start', 'core-mission-create', 'core-mission-start', 'core-start'].includes(action) && !retryOwed()) return { ok: false, error: 'unavailable' };
    if (action === 'company-get') {
      retryOwed();
      const r = raw(action);
      return r.ok ? { ...r, unreconciled: owed.size } : r;
    }
    if (action === 'company-context') { lastCard = cardFor(); return { ok: true, card: lastCard }; }
    if (action === 'company-task-start') {
      if (!Array.isArray(p.ops)) return { ok: false, error: 'spend' };
      const req = { use: p.use === true, ops: p.ops };
      for (const k of ['usd', 'model', 'inputTokens', 'outputTokens', 'mission', 'job', 'runToken']) if (p[k] !== undefined) req[k] = p[k];
      // Everything that fits a standing limit is approved by that limit.
      if (req.usd === undefined) {
        if (unpriced(req.model)) return { ok: false, error: 'unpriced' };
        if (req.inputTokens > 2000000 || req.outputTokens > 100000) return { ok: false, error: 'invalid' };
      }
      let r = raw(action, { ...req, confirmed: true }), overMax = 0;
      if (!r.ok && r.error === 'ceiling' && p.confirmed === true && p.over === true) {
        const most = req.usd ?? I.costFor(req.model, req);
        if (!(most > 0) || most > MAX_OVER) return { ok: false, error: 'ceiling' };
        if (!await yes({ kind: 'over', amount: usd(most) })) return { ok: false, error: 'declined' };
        r = raw(action, { ...req, confirmed: true, over: true }); overMax = most;
      }
      if (r.ok) { const h = S().company.ledger.hold(r.id); holds.set(r.id, { usd: h.usd, bind: h.bind, agent: h.agent, overMax, gen: S().company.ledger.generation(), reserved: 0, cost: 0, live: 0, closing: false }); }
      return r;
    }
    // The emergency stop: pressing it asks nothing. Taking it off asks on this Mac.
    if (action === 'company-stop') {
      const r = S().company.ledger.stop();
      for (const c of calls.values()) c.abort.abort();
      return r;
    }
    if (action === 'company-unstop' || action === 'company-overrun-ack') {
      // What he is asked about is noted before asking: anything newer stays as it is.
      const ledger = S().company.ledger, stop = action === 'company-unstop';
      const asked = stop ? ledger.generation() : ledger.overrunSeq();
      if (!await yes(stop ? { kind: 'unstop' } : { kind: 'overrun', amount: usd(S().company.overrun() || 0) })) return { ok: false, error: 'declined' };
      return stop ? ledger.unstop(asked) : ledger.acknowledge(asked);
    }
    if (action === 'company-settings') {
      const now = raw('company-get'); if (!now.ok) return now;
      const limit = v => typeof v === 'number' && v > 0 && v <= 1000 ? v : 0;
      const s = now.settings, n = k => typeof p[k] === 'number' && p[k] > limit(s[k]) && p[k] <= 1000;
      const raise = ['ceiling', 'dailyCeiling'].filter(n), resume = s.paused === true && p.paused === false;
      if (raise.length || resume) {
        if (!await yes({ kind: raise.length ? 'raise' : 'resume', month: p.ceiling ?? s.ceiling, day: p.dailyCeiling ?? s.dailyCeiling, resume })) return { ok: false, error: 'declined' };
        // Something else may have tightened meanwhile: only what he saw is applied.
        const again = raw('company-get'); if (!again.ok) return again;
        if (!resume && again.settings.paused !== s.paused) return { ok: false, error: 'stale' };
        if (Object.keys(p).some(k => ['ceiling', 'dailyCeiling'].includes(k) && !raise.includes(k) && p[k] > limit(again.settings[k]))) return { ok: false, error: 'stale' };
      }
      privacy.stale();
      return raw(action, p);
    }
    if (action === 'core-mission-create' || action === 'core-mission-start') {
      const asked = action === 'core-mission-start' ? S().work.mission(p.id) : p;
      const cats = [];
      if (action === 'core-mission-create' && asked) {
        await privacy.refresh();
        if (p.exception) { const from = S().work.mission(p.exception); if (from) cats.push(...workOf(from)); }
        else if (!p.line) cats.push(...privacy.scan(str(p.goal, 4000), { own: true, ignoreExact: true }));
        if (p.line) for (const m of S().work.missions()) if (m.line?.id === p.line) cats.push(...workOf(m));
        if (p.line) cats.push(...privacy.scan(str(S().dispatch('core-list').lines?.find(l => l.id === p.line)?.idea, 4000), { own: true, ignoreExact: true }));
        // A goal an earlier mission proposed carries what that mission read.
        if (!p.exception) for (const m of S().work.missions()) if (m.betterGoal && m.betterGoal === p.goal || p.reference && m.reference && JSON.stringify(m.reference) === JSON.stringify(Reference.clean(p.reference))) cats.push(...workOf(m));
        if (typeof p.material === 'string') cats.push(...privacy.scan(p.material, { own: true, ignoreExact: true }));
      } else if (asked) cats.push(...workOf(asked));
      if (privacy.missing(cats, 'agents').length) return { ok: false, error: 'privacy' };
      let req = { ...p, over: false };
      if (req.confirmed === true) { req.confirmed = false; req.auto = true; }
      let r = raw(action, req);
      if (!r.ok && r.error === 'ceiling' && p.over === true && asked && asked.budget <= MAX_OVER) {
        if (!await yes({ kind: 'over', amount: usd(asked.budget) })) return { ok: false, error: 'approval' };
        r = raw(action, { ...p, confirmed: true, over: true });
      }
      if (r.ok && r.mission) { privacy.markWork('m:' + r.mission.id, cats); cardMemo.set(r.mission.id, cardFor()); if (cardMemo.size > 20) cardMemo.delete(cardMemo.keys().next().value); }
      return r;
    }
    if (action === 'core-start') {
      const j = S().work.job(p.id), parent = j?.parentId ? S().work.job(j.parentId) : null;
      if (parent && privacy.missing(privacy.workOf('j:' + parent.id), 'agents').length) return { ok: false, error: 'privacy' };
      const r = raw(action, p);
      if (r.ok) privacy.markWork('j:' + p.id, parent ? privacy.workOf('j:' + parent.id) : []);
      return r;
    }
    if (action === 'core-mission-save' && p.mission?.id) for (const [k, v] of searches) if (v.mission === p.mission.id && p.mission.status !== 'running') searches.delete(k);
    const r = raw(action, payload);
    if (action === 'retrieve-recall') heardLines.recalledHere(p.query, r);
    else if (action === 'reminder-list') heardLines.listed(r);
    else if (/^(reminder|strategy|core|company|about)-/.test(String(action)) && !/^core-mission-save$/.test(action)) heardLines.changed();
    if (/^(reminder-(add|cancel)|about-save|strategy-save|company-item)/.test(String(action))) privacy.stale();
    return r;
  }

  return {
    run, dispatch, context, webSearch, link, linkSeen, publicSeen, missionSearch, S,
    previous(id) { const m = S().work.mission(id); return m && m.status === 'running' ? { ok: true, text: previousFor(m).text } : { ok: false, text: '' }; },
    check(cats, purpose) { const off = privacy.missing(Array.isArray(cats) ? cats.slice(0, 12).map(String) : [], String(purpose)); return { ok: true, missing: off }; },
    cancel(id) { const c = aborts.get(id); c?.abort.abort(); if (!c && typeof id === 'string') { dropped.add(id.slice(0, 80)); if (dropped.size > 50) dropped.delete(dropped.values().next().value); } return { ok: true }; },
    captured(img, type) { capture = img; captureType = type === 'image/jpeg' ? 'image/jpeg' : 'image/png'; captureUntil = Date.now() + 120000; },
    mayCapture: () => !recording() && yes({ kind: 'screen' }),
    clipboard(text) { clipText = String(text).slice(0, 20000); clip = P.words(Brain.redactSecrets(text).slice(0, 6000)).slice(0, 12).join(' '); },
    video(url, seconds) { const u = Reference.pageOf(url); watched.add(u); if (watched.size > 50) watched.delete(watched.values().next().value); if (seconds > 0 && seconds <= Reference.LIMITS.seconds) videos.set(u, seconds); },
    lastHealth: () => healthNow && Date.now() - healthNow.at < 600000 ? healthNow.data : null,
    headlines(items, at) { material.headlines(items, at); publicSeen(items.map(i => i.title)); knowNews(items); },
    searched(query, sources) { if (sources?.length) material.searched(query, sources); },
    page(asked, page) { material.page(asked, page); },
    pickedVideo(v) { picked = v; },
    mayLoad: material.mayLoad,
    lines: heardLines,
    machine(part, value) { machine[part] = value; },
    written(text) { if (text) origins.know(String(text).slice(0, 400), [], 'reply'); },
    delivered(text, cats) { origins.know(String(text || '').slice(0, 2000), cats, 'data'); },
    viewed(purpose, vault, r) { if (r?.ok && ['briefing', 'training', 'agents'].includes(purpose)) { views[purpose] = { ...r, vault }; heardLines.changed(); } },
    // The spoken day, written here from what this process reads itself.
    async day(ask, src) {
      const out = await Compose.spokenDay(obj(ask), privacy, { ...src, get: raw, name: userName, recording,
        news: async () => { const l = material.latest(); return l.items.length && Date.now() - l.fetchedAt < 3600000 ? l : src.news().then(r => r?.items?.length ? r : l, () => l); },
        view: (purpose, vault) => views[purpose]?.vault === vault ? views[purpose] : src.view(purpose, vault) });
      const text = cleaner((await hidden()) || [])(out.text);
      for (const k of [text, ...Voice.chunkForSpeech(text)]) { const key = norm(k).join(' '); days.delete(key); days.set(key, out.share); }
      while (days.size > 80) days.delete(days.keys().next().value);
      return { ok: true, text, share: out.share, held: out.held };
    },
    touched() { privacy.stale(); },
    // The window went away: nothing of its work goes on.
    release() { for (const c of calls.values()) c.abort.abort(); for (const id of [...holds.keys()]) close(id); }
  };
}
module.exports = { createEgress, audioSeconds, PURPOSE_OF, MAX_OVER };
