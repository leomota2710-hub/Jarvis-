(function (global) {
  'use strict';

  const JARVIS_STAGES = [
    { id: 'foundation', status: 'done',
      title: 'Foundation',
      detail: 'Brains (Muse, Claude, ChatGPT), voice, shared memory bridge, agent roster — shipped through v0.16.' },
    { id: 'clean-front-end', status: 'current',
      title: 'Personal briefing',
      detail: 'v0.49.6: Concise daily briefing, prioritized news and actionable exceptions, with Neural Atlas and Sentinel calendar hardening. Verify real voice on the Mac.' },
    { id: 'packaged-app', status: 'next',
      title: 'Packaged app + auto-open',
      detail: 'A proper Mac app that opens itself when the Mac starts — no Terminal, keys stored safely.' },
    { id: 'memory-seeded', status: 'next',
      title: 'Memory fully seeded',
      detail: 'Seeded 21 Dec: briefing, agents and profile notes are in the vault. Next: written daily so every panel stays live.' },
    { id: 'wake-word', status: 'next',
      title: 'Wake word + voice polish',
      detail: '"Hey Jarvis" without pressing Talk, smoother interruptible conversation.' },
    { id: 'agents-work', status: 'next',
      title: 'Agents doing real work',
      detail: 'Scout, Builder, Editor and friends running real tasks with approval gates, status reported to the vault.' },
    { id: 'filming', status: 'next',
      title: 'Filming-ready showcase',
      detail: 'Cinematic mode polished for recording Jarvis for the channel.' }
  ];
  const JARVIS_NEXT_STEPS = [
    { who: 'Owner', text: 'Test v0.49.0 on the MacBook: ask something general, then something about your day and your decisions, and check that JARVIS still remembers you.' },
    { who: 'Owner', text: 'Test v0.48.2 on the MacBook: allow the keychain and the microphone if macOS asks again; check your memories and keys; talk, call Jarvis by name, play Spotify and set a reminder for one minute from now.' },
    { who: 'Owner', text: 'Test v0.47.0 on the MacBook: let one video run to the end, review it once, then open Figures.' },
    { who: 'Owner', text: 'Approve the GitHub push when the test looks right.' },
    { who: 'Muse', text: 'Keep the vault briefing (Memory/briefing.md) fresh daily so panels show real data.' },
    { who: 'Muse', text: 'Package Jarvis as a Mac app with "open when my Mac starts".' }
  ];
  function stageSummary(stages) {
    const list = stages || JARVIS_STAGES;
    const done = list.filter(s => s.status === 'done').length;
    const current = list.findIndex(s => s.status === 'current');
    return {
      total: list.length, done,
      currentIndex: current,
      label: current >= 0
        ? 'Stage ' + (current + 1) + ' of ' + list.length + ' — ' +
          list[current].title + ' (in progress)'
        : done + ' of ' + list.length + ' stages done'
    };
  }


  function stageProgress(stage) {
    return stage.status === 'done' ? 1 : stage.status === 'current' ? 0.5 : 0;
  }
  function overallProgress(stages) {
    const list = stages || JARVIS_STAGES;
    if (!list.length) return 0;
    return list.reduce((sum, st) => sum + stageProgress(st), 0) / list.length;
  }
  function donutSlices(stages) {
    const list = stages || JARVIS_STAGES;
    const step = list.length ? (Math.PI * 2) / list.length : 0;
    return list.map((st, i) => ({
      id: st.id, title: st.title, status: st.status,
      progress: stageProgress(st),
      start: -Math.PI / 2 + i * step,
      end: -Math.PI / 2 + (i + 1) * step
    }));
  }
  // Versions actually built, 20–22 Dec 2026 (v0.2–v0.18),
  // from the build log: v0.2–v0.8 overnight 20–21 Dec (7),
  // v0.9–v0.17 during 21 Dec (16), v0.18 night 21–22 Dec (17).
  // Cumulative count; x axis is not to time scale.
  const VERSION_HISTORY = [
    { label: '20 Dec', versions: 0 },
    { label: 'night', versions: 7 },
    { label: '21 Dec', versions: 16 },
    { label: '22 Dec', versions: 17 }
  ];
  // Map data points to SVG polyline points (pure, tested).
  function linePoints(data, width, height, pad) {
    const max = Math.max(1, ...data.map(d => d.versions));
    const innerW = width - pad * 2, innerH = height - pad * 2;
    return data.map((d, i) => ({
      x: pad + (data.length > 1 ? (i / (data.length - 1)) * innerW : innerW / 2),
      y: pad + innerH - (d.versions / max) * innerH,
      label: d.label, versions: d.versions
    }));
  }
  function agentStatusCounts(agents) {
    const counts = { working: 0, ready: 0, 'needs-ok': 0 };
    for (const a of agents || [])
      if (Object.prototype.hasOwnProperty.call(counts, a.status))
        counts[a.status]++;
    return counts;
  }

  // Generic vault-note extraction: every markdown heading becomes a
  // section; a topic pulls lines from sections whose heading (or
  // the line itself, for loose notes) matches its keywords.
  function norm(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function noteSections(text) {
    const sections = [];
    let current = null, inComment = false;
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (inComment) { if (line.includes('-->')) inComment = false; continue; }
      if (/^<!--/.test(line)) { if (!line.includes('-->')) inComment = true; continue; }
      const heading = line.match(/^#{1,4}\s+(.+)$/) ||
        line.match(/^\*\*(.+)\*\*:?$/);
      if (heading) {
        current = { title: heading[1].replace(/:$/, '').trim(), lines: [] };
        sections.push(current);
        continue;
      }
      if (!line || /^>/.test(line)) continue;
      const item = line.replace(/^[-*+]\s+/, '')
        .replace(/^\[[ xX]\]\s+/, '').trim();
      if (!item) continue;
      if (!current) {
        current = { title: '', lines: [] };
        sections.push(current);
      }
      current.lines.push(item);
    }
    return sections;
  }
  const TOPICS = {
    training: ['training', 'treino', 'health', 'saude', 'garmin',
      'sleep', 'sono', 'recovery', 'alpine', 'corrida', 'run'],
    flights: ['flight', 'voo', 'voos', 'trip', 'viagem'],
    snus: ['snus', 'nicotine', 'nicotina', 'pouches'],
    channel: ['channel', 'canal', 'youtube', 'video', 'instagram',
      'projetos', 'projects']
  };
  // Lines for a topic from the briefing note, deduped and capped.
  // Empty array = honest empty state in the panel, never filler.
  function keywordHit(haystack, keyword) {
    // Short keywords match whole words only ('run' must not pull
    // in 'brunch'); longer ones may match inside a word.
    if (keyword.length <= 4)
      return new RegExp('\\b' + keyword + '\\b').test(haystack);
    return haystack.includes(keyword);
  }
  function topicLines(text, topic, cap) {
    const keywords = TOPICS[topic] || [];
    const out = [], seen = new Set();
    for (const section of noteSections(text)) {
      const headingHit = keywords.some(k => keywordHit(norm(section.title), k));
      for (const line of section.lines) {
        if (!headingHit && !keywords.some(k => keywordHit(norm(line), k)))
          continue;
        const key = norm(line);
        if (seen.has(key)) continue;
        seen.add(key); out.push(line);
        if (out.length >= (cap || 12)) return out;
      }
    }
    return out;
  }
  function emptyState(topic, lang) {
    const pt = lang === 'pt';
    const names = {
      training: pt ? 'Saúde e treino' : 'Health and training',
      flights: 'Flights', snus: 'Snus',
      channel: pt ? 'Canal' : 'Channel'
    };
    return pt
      ? 'Sem dados de ' + (names[topic] || topic) + ' no cofre ainda. ' +
        'Quando o Muse escrever isto em Memory/briefing.md e sincronizares a memória, aparece aqui — sem números inventados.'
      : 'No ' + (names[topic] || topic) + ' data in the vault yet. ' +
        'When Muse writes it to Memory/briefing.md and you sync memory, it appears here — no invented numbers.';
  }

  const api = {
    JARVIS_STAGES, JARVIS_NEXT_STEPS, stageSummary,
    stageProgress, overallProgress, donutSlices,
    VERSION_HISTORY, linePoints, agentStatusCounts,
    noteSections, topicLines, emptyState, TOPICS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisPanels = api;
})(typeof window !== 'undefined' ? window : globalThis);
