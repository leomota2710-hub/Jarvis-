// Jarvis rituals: pure logic for the reel-inspired commands —
// morning briefing, system check, agent nodes + timeline, research
// HUD reports, personality beats. No DOM, no network, no personal
// data: everything here is testable in Node and honest by design
// (counts come from real data passed in, never invented).
(function (global) {
  'use strict';
  const userName = () => (global.JarvisUser || (typeof require === 'function' ? require('./username.js') : null))?.name() || 'User';

  // ---------- text helpers ----------
  function stripAccents(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function norm(s) {
    return stripAccents(String(s || '').toLowerCase()).replace(/\s+/g, ' ').trim();
  }
  function looksPortuguese(text) {
    return /\b(bom dia|boa noite|boa tarde|senhor|pesquisa|pesquise|verificacao|dividam|agentes|sistema|obrigado|amanha|hoje)\b/.test(norm(text));
  }
  function address(lang, formal) {
    // Same rule as personality.js/app.js: only an explicit false
    // turns the formal persona off; undefined/corrupt stays formal.
    if (formal === false) return userName();
    return lang === 'pt' ? 'senhor' : 'sir';
  }

  // ---------- command detection (EN + PT) ----------
  // Returns {type:'briefing'|'system-check'|'agents'|'research', lang, topic?}
  // or null when the text is ordinary chat. Anchored at the start (after an
  // optional "Jarvis,") so normal sentences mentioning these words pass through.
  function detectCommand(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const t = norm(raw).replace(/[.!?]+$/, '');
    const bare = t.replace(/^(hey |ola |oi )?jarvis[,:]?\s+/, '').replace(/[, ]+jarvis$/, '')
      .replace(/[, ]+(please|por favor)$/, '');
    const lang = looksPortuguese(raw) ? 'pt' : 'en';

    // Research first: it carries a topic the other patterns must not eat.
    const research = bare.match(/^(?:deep research|research|investigate|pesquisa|pesquise|pesquisar|investiga|investigue|investigar)\s+(?:sobre\s+|about\s+|on\s+)?(.+)$/);
    if (research && research[1].trim().length >= 2 &&
        !/^(shows|suggests|indicates|is|was|are|were|has|have|seems|means|can|could|will|would|should|mostra|indica|sugere|parece|significa)\b/.test(research[1].trim())) {
      // Topic from the original text so accents/casing survive.
      const topicRaw = raw.replace(/^(?:hey\s+|ol[aá]\s+|oi\s+)?jarvis[,:]?\s+/i, '')
        .replace(/^(?:deep research|research|investigate|pesquisa|pesquise|pesquisar|investiga|investigue|investigar)\s+(?:sobre\s+|about\s+|on\s+)?/i, '')
        .replace(/[, ]+(please|por favor)$/i, '').replace(/[, ]+jarvis$/i, '')
        .replace(/[.!?]+$/, '').trim();
      return { type: 'research', lang, topic: topicRaw || research[1].trim() };
    }

    if (/^(bom dia|boa tarde|boa noite|good morning|good afternoon|good evening)$/.test(bare) ||
        /^(bom dia|good morning)( (sir|senhor|meu amigo|my friend))?[, ]+(jarvis[, ]+)?(tudo bem( com voce| contigo)?|tudo bom|como vai( voce)?|como esta(s)?( voce)?|how are you( today| doing)?|what do we have today|o que temos (para |pra )?hoje|what'?s (on )?(for |the plan )?today)$/.test(bare) ||
        /^(morning briefing|briefing da manha|meu briefing|o briefing|briefing)$/.test(bare) ||
        /^(da-me|dame|give me) (o |my )?(briefing|resumo da manha)$/.test(bare))
      return { type: 'briefing', lang };

    if (/^(system check|check systems|systems check|verificacao do sistema|verifica o sistema|checagem do sistema|checa o sistema|status do sistema|system status)$/.test(bare))
      return { type: 'system-check', lang };

    if (/^(can you |could you )?(walk me through|walk through) (all of )?(my |the |your )?agents$/.test(bare) ||
        /^(apresenta(-me)?|mostra-me) (todos )?(os )?(meus )?agentes$/.test(bare))
      return { type: 'agents', lang, walkthrough: true };
    if (/^(split up|split|dividam-se|dividam se|se dividam|agents|agentes|show agents|mostra os agentes|mostrar agentes|agent status|status dos agentes)$/.test(bare))
      return { type: 'agents', lang };

    return null;
  }

  // ---------- changelog / improvements ----------
  function isoDate(d) {
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  // Honest count: entries dated yesterday or today are "since yesterday";
  // if there are none, report the changelog total and say so.
  function improvementsSummary(entries, now) {
    const list = (entries || []).filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') &&
      typeof e.title === 'string' && e.title.trim() && e.date <= isoDate(now));
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const recent = list.filter(e => e.date >= isoDate(yesterday) && e.date <= isoDate(now));
    if (recent.length)
      return { count: recent.length, scope: 'since-yesterday', titles: recent.map(e => e.title) };
    return { count: list.length, scope: 'total', titles: list.map(e => e.title) };
  }

  // ---------- vault briefing note (Memory/briefing.md) ----------
  const SECTION_KEYS = [
    ['inbox', /^(inbox|emails?|caixa de entrada|correio)\b/],
    ['commitments', /^(commitments?|pending|pendencias?|pendentes|compromissos?|needs you|precisa de ti|a tratar)\b/],
    ['weather', /^(weather|tempo|clima|meteorologia)\b/],
    ['news', /^(news|noticias|manchetes|headlines)\b/],
    ['agenda', /^(agenda|today|hoje|calendar|calendario|shift|turno)\b/],
    ['health', /^(health|sleep|saude|sono|training|treino|garmin|recovery)\b/]
  ];
  function parseBriefingNote(text) {
    const out = { inbox: [], commitments: [], weather: [], news: [], agenda: [], health: [], updated: null, found: !!text, present: {} };
    if (!text) return out;
    let current = null, inComment = false;
    for (const rawLine of String(text).split(/\r?\n/)) {
      const line = rawLine.trim();
      if (inComment) { if (line.includes('-->')) inComment = false; continue; }
      if (/^<!--/.test(line)) { if (!line.includes('-->')) inComment = true; continue; }
      const upd = line.match(/^(?:[-*]\s*)?(?:updated|atualizado(?: em)?)\s*:\s*(.+)$/i);
      if (upd) { out.updated = upd[1].trim(); continue; }
      const heading = line.match(/^#{1,4}\s+(.+)$/) || line.match(/^\*\*(.+)\*\*:?$/);
      if (heading) {
        const h = norm(heading[1]).replace(/:$/, '');
        current = null;
        for (const [key, re] of SECTION_KEYS) if (re.test(h)) { current = key; out.present[key] = true; break; }
        continue;
      }
      if (!current || !line) continue;
      if (/^>/.test(line)) continue; // template example quotes
      const item = line.replace(/^[-*+]\s+/, '').replace(/^\[[ xX]\]\s+/, '').trim();
      if (item) out[current].push(item);
    }
    return out;
  }
  // Prefer Memory/briefing.md, then any briefing.md, then a facts file.
  function findBriefingNote(notes) {
    const all = notes || [];
    return all.find(n => /(^|\/)Memory\/briefing\.md$/i.test(n.path)) ||
           all.find(n => /(^|\/)briefing\.md$/i.test(n.path)) ||
           all.find(n => /(^|\/)(jarvis-)?facts\.md$/i.test(n.path)) ||
           null;
  }

  // ---------- morning briefing composition ----------
  function greetingFor(now, lang) {
    const h = now.getHours();
    if (lang === 'pt') return h < 12 ? 'Bom dia' : h < 19 ? 'Boa tarde' : 'Boa noite';
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  }

  function morningVerdict(note, lang, now) {
    const pt = lang === 'pt';
    const unknown = (line) => ({ state: 'unknown', attention: null, line });
    if (!note || !note.found) return unknown(pt
      ? 'Ainda não tenho dados do cofre para confirmar desvios desde ontem.'
      : 'I have no vault data yet to confirm deviations since yesterday.');
    // Negative lines ("nada pendente") are not attention items.
    const negative = /^(nada( novo| pendente| a tratar)?|nenhum(a)?( email| e-mail| pendencia| pendência)?( novo| nova)?|sem pendencias|sem pendências|nothing( new| pending)?|none|no pending( items)?|no new( emails| e-mails| messages)?|caixa sob controle|agenda livre)[.!]?$/i;
    const items = [...(note.inbox || []), ...(note.commitments || [])]
      .filter(x => !negative.test(String(x).trim()));
    if (items.length) return {
      state: 'attention', attention: items.length,
      line: pt ? 'Revisei o que ficou consolidado desde ontem. ' + items.length + (items.length === 1 ? ' item pede' : ' itens pedem') + ' a sua atenção — detalho já a seguir.'
               : 'I reviewed what was consolidated since yesterday. ' + items.length + (items.length === 1 ? ' item needs' : ' items need') + ' your attention — details follow.'
    };
    // All-clear ONLY when inbox AND commitments sections are present
    // in the note AND it was updated today or yesterday. Absent or
    // stale sections are unknown, never clear.
    const present = note.present || {};
    const updated = note.updated ? new Date(String(note.updated).slice(0, 10) + 'T12:00:00') : null;
    const ref = now ? new Date(now) : new Date();
    const fresh = updated && !isNaN(updated) &&
      (() => { const d = Math.round((new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()) -
        new Date(updated.getFullYear(), updated.getMonth(), updated.getDate())) / 86400000); return d === 0 || d === 1; })();
    if (!(present.inbox && present.commitments) || !fresh) return unknown(pt
      ? 'A nota do cofre não confirma inbox e pendências atualizados, então não vou declarar tudo limpo sem dados.'
      : 'The vault note does not confirm up-to-date inbox and commitments, so I will not declare all clear without data.');
    return {
      state: 'clear', attention: 0,
      line: pt ? 'Revisei o que ficou consolidado desde ontem. Sem desvios relevantes — nada exige interromper a sua manhã antes do briefing.'
               : 'I reviewed what was consolidated since yesterday. No relevant deviations — nothing needs to interrupt your morning before the briefing.'
    };
  }
  function identityCheck(lang) {
    const pt = lang === 'pt';
    return {
      checking: pt ? 'Um instante enquanto confirmo a identidade…' : 'One moment while I confirm identity…',
      confirmed: pt ? 'Sessão local confirmada neste Mac — sem câmera nem reconhecimento facial.'
                    : 'Local session confirmed on this Mac — no camera and no facial recognition.',
      labelChecking: pt ? 'A confirmar identidade' : 'Confirming identity',
      labelConfirmed: pt ? 'Sessão local confirmada' : 'Local session confirmed',
      labelSpeaking: pt ? 'Falando' : 'Speaking',
      labelStandby: pt ? 'Em espera' : 'Standby'
    };
  }
  // Conservative spoken agenda: exact ISO or day/month name and year,
  // or a weekday/day/month and source year; never move old entries forward.
  function todayAgenda(note,now) {
    const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
    const ptMonths=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
    const source=String(note.updated||'').match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    const fragments=(note.agenda||[]).flatMap(x=>String(x).split(/(?<=\.)\s+(?=(?:mon|tue|wed|thu|fri|sat|sun|seg|ter|qua|qui|sex|sab|dom)[a-z]*\s+\d|\d{4}-\d{2}-\d{2})/i));
    return fragments.filter(raw=>{
      const t=norm(raw);let key;
      const iso=t.match(/^(?:(?:mon|tue|wed|thu|fri|sat|sun|seg|ter|qua|qui|sex|sab|dom)[a-z]*\s+)?(\d{4}-\d{2}-\d{2})\b/);
      const named=t.match(/^(?:(?:mon|tue|wed|thu|fri|sat|sun|seg|ter|qua|qui|sex|sab|dom)[a-z]*\s+)?(\d{1,2})\s+([a-z]{3,})(?:\s+(\d{4}))?\s*:/);
      if(iso)key=iso[1];
      else if(named){
        const m=named[2].slice(0,3),month=Math.max(months.indexOf(m),ptMonths.indexOf(m))+1;
        const year=named[3]||(source&&source.slice(0,4));if(!year||!month)return false;
        key=year+'-'+String(month).padStart(2,'0')+'-'+named[1].padStart(2,'0');
      }else if(source===isoDate(now)&&/^(today|hoje)\b/.test(t))key=source;
      return key===isoDate(now);
    });
  }
  function composeBriefing(opts) {
    // opts: {now, lang, formal, changelog, briefingText or note (already parsed), hasVault}
    const now = opts.now || new Date();
    const lang = opts.lang === 'pt' ? 'pt' : 'en';
    const who = address(lang, opts.formal);
    const dateStr = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB',
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);
    const imp = improvementsSummary(opts.changelog, now);
    const note = opts.note || parseBriefingNote(opts.briefingText || '');
    const sections = [];
    const lines = [greetingFor(now, lang) + ', ' + who + '.',
      (lang === 'pt' ? 'Hoje é ' : 'Today is ') + dateStr + '.'];
    const verdict = morningVerdict(note, lang, now);
    if(opts.concise) {
      const updated=String(note.updated||'').slice(0,10);
      lines.push(lang==='pt'?'Fonte do briefing: '+(updated||'data indisponível')+'. Confirme informações que possam ter mudado.':'Briefing source: '+(updated||'date unavailable')+'. Confirm information that may have changed.');
    } else lines.push(verdict.line);
    sections.push({ id: 'verdict', title: lang === 'pt' ? 'Desde ontem' : 'Since yesterday', lines: [opts.concise?(lang==='pt'?'Resumo da última nota disponível; confirme pendências atuais.':'Summary of the latest available note; confirm current commitments.'):verdict.line] });

    if (imp.count > 0) {
      const impLine = lang === 'pt'
        ? (imp.scope === 'since-yesterday'
            ? imp.count + (imp.count === 1 ? ' melhoria' : ' melhorias') + ' desde ontem: '
            : 'Sem melhorias novas desde ontem; ' + imp.count + ' no registo até agora: ')
          + imp.titles.slice(0, 3).join('; ') + (imp.titles.length > 3 ? '; e mais.' : '.')
        : (imp.scope === 'since-yesterday'
            ? imp.count + (imp.count === 1 ? ' improvement' : ' improvements') + ' since yesterday: '
            : 'No new improvements since yesterday; ' + imp.count + ' in the changelog so far: ')
          + imp.titles.slice(0, 3).join('; ') + (imp.titles.length > 3 ? '; and more.' : '.');
      if(!opts.concise) lines.push(impLine);
      sections.push({ id: 'improvements', title: lang === 'pt' ? 'Melhorias' : 'Improvements', lines: imp.titles });
    }

    const notConnected = (what) => lang === 'pt'
      ? what + ': ainda não ligado a esta app. A triagem real vive no chat do Muse; quando houver um Memory/briefing.md no cofre, leio-o aqui. Não vou inventar números.'
      : what + ': not connected to this app yet. The real triage lives in Muse chat; add Memory/briefing.md to your vault and I will read it here. I will not invent numbers.';
    const addSection = (id, title, items, missingLine) => {
      const body = items.length ? items : (missingLine ? [missingLine] : []);
      if (!body.length) return;
      sections.push({ id, title, lines: body });
      if(opts.concise){
        const brief=body.slice(0,2).map(v=>v.length>440?v.slice(0,437)+'…':v);
        lines.push(title+': '+brief.join(' ')+(body.length>2?(lang==='pt'?' Veja os demais itens no painel.':' See remaining items in the panel.'):''));
      }else lines.push(title + ': ' + body.join(' '));
    };
    addSection('agenda', 'Agenda', opts.concise?todayAgenda(note,now):note.agenda, opts.concise?(lang==='pt'?'Nenhum compromisso com data de hoje confirmado na nota. Confira o calendário.':'No appointment dated today confirmed in the note. Check the calendar.'):null);
    addSection('health', lang === 'pt' ? 'Saúde e treino' : 'Health and training', note.health, null);
    addSection('inbox', lang === 'pt' ? 'Caixa de entrada' : 'Inbox', note.inbox,
      notConnected(lang === 'pt' ? 'Caixa de entrada' : 'Inbox'));
    addSection('commitments', lang === 'pt' ? 'Pendências' : 'Pending commitments', note.commitments,
      notConnected(lang === 'pt' ? 'Pendências' : 'Pending commitments'));
    // Weather/news only ever come from the vault note — never invented.
    addSection('weather', lang === 'pt' ? 'Tempo' : 'Weather', note.weather, null);
    addSection('news', lang === 'pt' ? 'Notícias' : 'News', note.news, null);
    if (note.updated && !opts.concise)
      lines.push((lang === 'pt' ? 'Dados do cofre atualizados em ' : 'Vault briefing data updated ') + note.updated + '.');

    return {
      text: lines.join('\n'), sections, improvements: imp, note, verdict,
      needsBrainAddendum: !note.weather.length && !note.news.length,
      lang
    };
  }
  // Prompt for the brain addendum when the vault has no weather/news:
  // compose only from shared memory, admit unknowns, invent nothing.
  function briefingBrainPrompt(lang) {
    return lang === 'pt'
      ? 'Acabei de ler o briefing local ao User, mas o cofre não tem tempo nem notícias de hoje. ' +
        'Usando APENAS o contexto da memória partilhada, acrescenta no máximo 3 frases curtas sobre o dia dele ' +
        '(turno, treino, pendências que estejam nas notas). Se algo não estiver nas notas, diz que não sabes. ' +
        'Nunca inventes tempo, notícias, números ou horários. Responde em português.'
      : 'I just read User his local briefing, but the vault has no weather or news for today. ' +
        'Using ONLY the shared-memory context, add at most 3 short sentences about his day ' +
        '(shift, training, pending items that are in the notes). If something is not in the notes, say you do not know. ' +
        'Never invent weather, news, numbers or times.';
  }

  // ---------- system check ----------
  // checks: [{id, label, status:'pass'|'warn'|'fail'|'unknown'|'info', detail}]
  // 'info' rows (optional features that are off, e.g. local voice)
  // are shown in the panel but excluded from pass/total/problems:
  // off-by-choice is not a failure and must not break "all clear".
  function aggregateSystemCheck(checks, opts) {
    const list = (checks || []).filter(c => c && c.status !== 'info');
    const lang = opts && opts.lang === 'pt' ? 'pt' : 'en';
    const who = address(lang, opts && opts.formal);
    const passed = list.filter(c => c.status === 'pass').length;
    const problems = list.filter(c => c.status !== 'pass');
    const allClear = list.length > 0 && problems.length === 0;
    let summary;
    if (allClear) {
      summary = lang === 'pt'
        ? 'Verificação do sistema completa, ' + who + ': ' + passed + ' de ' + list.length + ' testes passaram. Tudo certo.'
        : 'System check complete, ' + who + ': ' + passed + ' of ' + list.length + ' checks passed. All clear.';
    } else {
      const names = problems.map(c => c.label + (c.detail ? ' (' + c.detail + ')' : '')).join('; ');
      summary = lang === 'pt'
        ? 'Verificação do sistema, ' + who + ': ' + passed + ' de ' + list.length + ' testes passaram. Precisa de atenção: ' + names + '.'
        : 'System check, ' + who + ': ' + passed + ' of ' + list.length + ' checks passed. Needs attention: ' + names + '.';
    }
    return { allClear, passed, total: list.length, problems, summary };
  }

  // ---------- agent roster + scheduled jobs ----------
  // Honest roster: these agents run via Muse chat / scheduled jobs;
  // the app shows who exists and their last vault report, nothing live.
  const AGENTS = [
    { id: 'chief-of-staff', name: 'Chief of Staff', icon: 'CS', role: 'Coordinates the team and the day', status: 'ready' },
    { id: 'scout', name: 'Scout', icon: 'SC', role: 'Researches GitHub, Instagram and the web', status: 'ready' },
    { id: 'builder', name: 'Builder', icon: 'BU', role: 'Builds what the scouts find', status: 'ready' },
    { id: 'senior-dev', name: 'Senior Dev', icon: 'SD', role: 'Reviews every line before GitHub', status: 'ready' },
    { id: 'editor', name: 'Editor', icon: 'ED', role: 'Cuts videos: hook, captions, B-roll', status: 'ready' },
    { id: 'designer', name: 'Designer', icon: 'DE', role: 'HUD, thumbnails, channel identity', status: 'ready' },
    { id: 'director', name: 'Director', icon: 'DI', role: 'Video direction, hook and pacing', status: 'ready' },
    { id: 'cinematographer', name: 'Cinematographer', icon: 'CI', role: 'Screen recording and framing', status: 'ready' },
    { id: 'sound-designer', name: 'Sound Designer', icon: 'SO', role: 'Voice, mic and music levels', status: 'ready' },
    { id: 'scriptwriter', name: 'Scriptwriter', icon: 'SW', role: 'Demo scripts and closing lines', status: 'ready' },
    { id: 'roteirista', name: 'Roteirista', icon: 'RO', role: 'Portuguese scripts for the channel', status: 'ready' },
    { id: 'publisher', name: 'Publisher', icon: 'PU', role: 'Posts only with your explicit OK', status: 'needs-ok' },
    { id: 'inbox', name: 'Inbox', icon: 'IN', role: 'Triages email; deleting needs your OK', status: 'needs-ok' },
    { id: 'training', name: 'Training', icon: 'TR', role: 'Garmin + coach plan verdict', status: 'ready' }
  ];
  // Parse Memory/agents.md lines like "- Scout: [working] checking repos (2026-12-21)"
  function parseAgentReports(text) {
    const reports = {};
    if (!text) return reports;
    for (const rawLine of String(text).split(/\r?\n/)) {
      const m = rawLine.trim().replace(/^[-*+]\s+/, '')
        .match(/^([A-Za-z][A-Za-z ]{1,24}?)\s*:\s*(?:\[(ready|working|needs[ -]?ok|done)\]\s*)?(.+)$/i);
      if (!m) continue;
      const agent = AGENTS.find(a => norm(a.name) === norm(m[1]) || a.id === norm(m[1]).replace(/\s+/g, '-'));
      if (!agent) continue;
      let status = m[2] ? norm(m[2]).replace(/\s+/, '-') : null;
      if (status === 'done') status = 'ready';
      reports[agent.id] = { status, report: m[3].trim() };
    }
    return reports;
  }
  function agentRoster(reports) {
    return AGENTS.map(a => {
      const r = (reports || {})[a.id];
      return { ...a, status: a.status === 'needs-ok' ? 'needs-ok' : ((r && r.status) || a.status), lastReport: r ? r.report : null };
    });
  }
  // Spoken walkthrough: introduces each agent by name + role, honest
  // counts only (roster is real; nothing claims live work).
  function agentsWalkthroughLine(roster, lang, formal) {
    const who = address(lang, formal);
    const list = (roster || []).map(a => a.name + ' — ' + a.role).join('; ');
    return lang === 'pt'
      ? 'Com todo o gosto, ' + who + '. ' + (roster || []).length + ' agentes: ' + list + '. Publisher e Inbox esperam sempre pelo teu OK.'
      : 'With pleasure, ' + who + '. ' + (roster || []).length + ' agents: ' + list + '. Publisher and Inbox always wait for your OK.';
  }
  function findAgentsNote(notes) {
    const all = notes || [];
    return all.find(n => /(^|\/)Memory\/agents\.md$/i.test(n.path)) ||
           all.find(n => /(^|\/)agents\.md$/i.test(n.path)) || null;
  }

  let SCHEDULED_JOBS = [];
  function configureSchedule(jobs) {
    SCHEDULED_JOBS = Array.isArray(jobs) ? jobs.filter(j=>typeof j?.id==='string' && typeof j.label==='string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(j.time) && (j.days===null || Array.isArray(j.days)&&j.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6))).slice(0,50) : [];
  }
  function jobDateOn(job, day) {
    const [h, m] = job.time.split(':').map(Number);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0);
  }
  function jobsOnDay(now) {
    return SCHEDULED_JOBS
      .filter(j => !j.days || j.days.includes(now.getDay()))
      .map(j => ({ ...j, at: jobDateOn(j, now), dayPercent: (jobDateOn(j, now).getHours() * 60 + jobDateOn(j, now).getMinutes()) / 1440 * 100 }))
      .sort((a, b) => a.at - b.at);
  }
  function nextJob(now) {
    for (let offset = 0; offset < 8; offset++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      for (const job of jobsOnDay(day)) {
        if (job.at > now)
          return { ...job, inMinutes: Math.round((job.at - now) / 60000), tomorrow: offset === 1, inDays: offset };
      }
    }
    return null;
  }

  // ---------- research reports ----------
  function researchPrompt(topic, lang) {
    const base = 'Research report on: ' + topic + '\n' +
      'Write it as markdown HUD blocks: start with "# <title>", then 3-5 "## <heading>" sections, ' +
      'each with 2-4 short bullet points ("- "). End with a "## Sources" section ONLY if you can give real URLs ' +
      'you are confident exist; never invent a URL, a source, a number or a count. ' +
      'You have no live web browsing in this app: say plainly in the first section if this is from your knowledge ' +
      'and may be out of date. Be specific and honest about uncertainty.';
    return lang === 'pt' ? base + '\nResponde em português (títulos e pontos).' : base;
  }
  function parseResearchReport(text, topic) {
    const src = String(text || '');
    const urls = [...new Set(src.match(/https?:\/\/[^\s)\]<>"']+/g) || [])]
      .map(u => u.replace(/[.,;]+$/, ''));
    let title = topic || 'Research';
    const blocks = [];
    const sourceLines = [];
    let current = null;
    for (const rawLine of src.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const h1 = line.match(/^#\s+(.+)$/);
      const h2 = line.match(/^#{2,4}\s+(.+)$/);
      if (h1 && !blocks.length && !current) { title = h1[1].trim(); continue; }
      if (h2) {
        const heading = h2[1].trim();
        if (/^(sources|fontes|references|referencias)$/i.test(norm(heading))) { current = 'sources'; continue; }
        current = { heading, points: [] };
        blocks.push(current);
        continue;
      }
      const item = line.replace(/^[-*+]\s+/, '').replace(/^\d+[.)]\s+/, '').trim();
      if (!item) continue;
      if (current === 'sources') { sourceLines.push(item); continue; }
      if (!current) { current = { heading: 'Key points', points: [] }; blocks.push(current); }
      current.points.push(item);
    }
    const cleanBlocks = blocks.filter(b => b.points.length);
    return {
      title, blocks: cleanBlocks, sources: urls, sourceLines,
      blockCount: cleanBlocks.length, sourceCount: urls.length
    };
  }
  function researchSpokenSummary(report, lang, formal) {
    const who = address(lang, formal);
    const firstPoints = report.blocks.flatMap(b => b.points).slice(0, 3)
      .map(p => p.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const counts = lang === 'pt'
      ? 'Relatório pronto, ' + who + ': ' + report.title + '. ' + report.blockCount +
        (report.blockCount === 1 ? ' bloco' : ' blocos') + ', ' +
        (report.sourceCount ? report.sourceCount + (report.sourceCount === 1 ? ' link de fonte (não verificado)' : ' links de fontes (não verificados)')
                             : 'sem links de fontes — isto vem do conhecimento do cérebro, sem navegação ao vivo') + '.'
      : 'Report ready, ' + who + ': ' + report.title + '. ' + report.blockCount +
        (report.blockCount === 1 ? ' block' : ' blocks') + ', ' +
        (report.sourceCount ? report.sourceCount + (report.sourceCount === 1 ? ' source link (unverified)' : ' source links (unverified)')
                             : 'no source links — this is from the brain\'s knowledge, not live browsing') + '.';
    return counts + (firstPoints.length ? ' ' + firstPoints.join(' ') : '');
  }

  // ---------- personality beats ----------
  function silenceLine(lang, formal) {
    const who = address(lang, formal);
    return lang === 'pt'
      ? '...e fico a falar sozinho outra vez, ' + who + '. Quando quiser, toque em Talk.'
      : '...and I am left talking to myself again, ' + who + '. Tap Talk when you want me.';
  }
  function lateNightLine(now, lang, formal) {
    const h = now.getHours();
    if (h < 1 || h >= 5) return null;
    const who = address(lang, formal);
    const time = String(h).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    return lang === 'pt'
      ? 'São ' + time + ', ' + who + '. Trabalho a esta hora outra vez? O sono também é treino.'
      : 'It is ' + time + ', ' + who + '. Working at this hour again? Sleep is training too.';
  }

  const api = {
    stripAccents, norm, looksPortuguese, address, detectCommand,
    improvementsSummary, parseBriefingNote, findBriefingNote,
    greetingFor, todayAgenda, composeBriefing, briefingBrainPrompt, morningVerdict, identityCheck,
    aggregateSystemCheck, AGENTS, parseAgentReports, agentRoster, agentsWalkthroughLine, findAgentsNote,
    configureSchedule, get SCHEDULED_JOBS(){return SCHEDULED_JOBS;}, jobsOnDay, nextJob,
    researchPrompt, parseResearchReport, researchSpokenSummary,
    silenceLine, lateNightLine
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisRituals = api;
})(typeof window !== 'undefined' ? window : globalThis);
