// Jarvis in-app panels (v0.15.0, Leo 2026-12-21): clicking a nav
// item opens a real screen inside Jarvis — it never copies a
// message into the chat. Pure logic only: the Projects panel data
// (building Jarvis itself, stage by stage) and vault-fed panel
// extraction for Briefing/Saúde/Flights/Snus/Memória.
// Honesty rules: stages are labelled stages, not a measured
// percentage; panel lines come only from the vault briefing note,
// with a clear empty state when Muse has not written data there
// yet. Nothing here invents numbers, dates or progress.
// Works in renderer (window.JarvisPanels) and Node (tests).
(function (global) {
  'use strict';

  // Building Jarvis itself. Status truthfully reflects the shipped
  // app: v0.14 is what Leo runs today, v0.15 (this build) is the
  // clean front end + right rail + panels, the rest is next.
  // Update a stage's status only in the commit that ships it.
  const JARVIS_STAGES = [
    { id: 'foundation', status: 'done',
      title: 'Foundation',
      detail: 'Brains (Muse, Claude, ChatGPT), voice, shared memory bridge, agent roster — shipped up to v0.14.' },
    { id: 'clean-front-end', status: 'current',
      title: 'Clean front end + right rail',
      detail: 'v0.15: calm header and drawer, Galway weather, news and agents on the right, nav opens real panels like this one.' },
    { id: 'packaged-app', status: 'next',
      title: 'Packaged app + auto-open',
      detail: 'A proper Mac app that opens itself when the Mac starts — no Terminal, keys stored safely.' },
    { id: 'memory-seeded', status: 'next',
      title: 'Memory fully seeded',
      detail: 'Vault briefing written daily with real inbox, shifts, training and commitments, so every panel shows live data.' },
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
  // What needs doing now, in order. Leo's steps and Muse's steps
  // are labelled so it is obvious whose move it is.
  const JARVIS_NEXT_STEPS = [
    { who: 'Leo', text: 'Test v0.15 on the MacBook: clean header, right rail, click Projetos and the other menu items.' },
    { who: 'Leo', text: 'Approve the GitHub push when the test looks right.' },
    { who: 'Muse', text: 'Seed the vault briefing (Memory/briefing.md) so Briefing, Saúde, Flights and Snus panels show real data.' },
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
      'sleep', 'sono', 'recovery', 'mont blanc', 'corrida', 'run'],
    flights: ['flight', 'voo', 'voos', 'sardinia', 'sardenha',
      'olbia', 'alghero', 'ryanair', 'trip', 'viagem'],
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
    noteSections, topicLines, emptyState, TOPICS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisPanels = api;
})(typeof window !== 'undefined' ? window : globalThis);
