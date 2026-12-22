// Jarvis Watchtower / operation view: pure logic for the proactive
// "whole operation in view" HUD — Calendar / Tasks / Inbox / Memory /
// Conflicts / next-step approval cards. No DOM, no network, no
// personal data in code.
//
// Honesty rules (same as rituals.js/showcase.js):
// - Data comes ONLY from the vault notes passed in: Memory/briefing.md
//   (agenda/commitments/inbox/health) and Memory/agents.md (agent
//   last reports). This module never reads Gmail, a calendar, or the
//   filesystem, and never invents a count, a time or a status.
// - A missing/empty source is an explicit "not connected" line, not
//   a guess. Conflict detection is a simple parser over dated/timed
//   lines already in the briefing data; it flags POSSIBLE overlaps
//   and says what it assumed.
// - Approval cards are local only: approve/dismiss records Leo's
//   decision in the app and performs NO external action (nothing is
//   sent, booked, bought, published or deleted).
// - Showcase mode is counts-only across the WHOLE returned view:
//   section lines carry numbers, cards carry no details, conflicts
//   are redacted placeholders — no personal text or times anywhere.
// - Agent waiting cards require an explicit [needs-ok] status in
//   Memory/agents.md; roster defaults never invent one.
// Works in renderer (window.JarvisWatchtower) and Node (tests).
(function (global) {
  'use strict';

  const Rituals = (typeof module !== 'undefined' && module.exports)
    ? require('./rituals.js') : global.JarvisRituals;
  const Showcase = (typeof module !== 'undefined' && module.exports)
    ? require('./showcase.js') : global.JarvisShowcase;

  function norm(s) { return Rituals.norm(s); }
  function address(lang, formal) { return Rituals.address(lang, formal); }
  // Defence in depth: even off camera, a secret shape pasted into a
  // vault note must not be echoed into the HUD/chat verbatim.
  function safeLine(text) {
    return Showcase ? Showcase.redactForShowcase(text) : String(text == null ? '' : text);
  }

  // ---------- command detection (EN + PT, anchored) ----------
  // Returns {type:'watchtower', lang} or null for ordinary chat.
  // Anchored exact phrases (optional "Jarvis,") so sentences merely
  // mentioning a watchtower, or asking what Jarvis noticed ABOUT a
  // topic, still go to the brain untouched.
  function detectCommand(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const t = norm(raw).replace(/[.!?]+$/, '');
    const bare = t.replace(/^(hey |ola |oi )?jarvis[,:]?\s+/, '')
      .replace(/[, ]+jarvis$/, '')
      .replace(/[, ]+(please|por favor)$/, '');

    if (/^(operation view|watchtower|the watchtower|(show|open)( me|-me)? (the )?(operation view|watchtower)|(show|tell)( me|-me)? what (you noticed|you've noticed|you have noticed|you see)|what have you noticed|what did you notice|what are you seeing|what do you see|anything i should know|what needs my attention)$/.test(bare))
      return { type: 'watchtower', lang: 'en' };
    if (/^(torre de vigia|a torre de vigia|vista da operacao|visao da operacao|(mostra|mostre|mostrar|abre|abra|abrir)( me|-me)? (a )?(torre de vigia|vista da operacao|visao da operacao|operacao)|(mostra|mostre|diz|diga)( me|-me)? o que (e que )?(voce |tu )?(percebeu|percebeste|notou|notaste)|o que (e que )?(voce |tu )?percebeu|o que (e que )?percebeste|o que (e que )?(voce |tu )?notou|o que (e que )?notaste|o que estas a ver|o que esta a ver|algo que eu deva saber|o que precisa da minha atencao)$/.test(bare))
      return { type: 'watchtower', lang: 'pt' };
    return null;
  }

  // ---------- dated/timed line parser (conflict detection) ----------
  // Supported, deliberately simple:
  //   dates:  2026-12-22 · 22/12/2026 · 22/12 · weekday names EN/PT
  //           (monday/segunda…) · today/tomorrow/hoje/amanhã
  //   times:  14:00 · 14h · 14h30 · 2pm · 2:30 pm
  //   ranges: 14:00-22:20 · 14:00–22:20 · 14:00 to 22:20 ·
  //           das 14h às 22h (end <= start = runs past midnight) ·
  //           2-3pm / 2:30-3pm (meridiem inherited by the bare end)
  // Durations are not clock times ("slept 7h", "7h sleep"), the
  // earliest weekday/relative mention in the line wins, and an
  // explicit invalid date (2026-13-40, 32/13) makes the line
  // untimed instead of falling back to today.
  // A single time assumes a 60-minute block (flagged as assumed).
  // No date = today, also flagged as assumed: the briefing agenda is
  // written for the day, and a possible-conflict warning beats a
  // silently missed overlap. Only the FIRST time/range in a line is
  // used, so one line can never conflict with itself.
  const WEEKDAYS = {
    sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
    sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6,
    domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6,
    dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6
  };
  function validDate(y, m, d) {
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
  }
  function dayOrdinal(dt) {
    return Math.round(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) / 86400000);
  }
  // Returns {date, assumed} or {invalid:true} for an explicit numeric
  // date that does not exist (2026-13-40, 32/13): the line is then
  // NOT a timed block at all — never fall back to today/weekday and
  // invent a conflict on the wrong day.
  function parseDatePart(text, now) {
    const t = ' ' + norm(text) + ' ';
    let m = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    if (m) {
      const d = validDate(+m[1], +m[2], +m[3]);
      return d ? { date: d, assumed: false } : { invalid: true };
    }
    m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (m) {
      let y = m[3] ? +m[3] : now.getFullYear();
      if (y < 100) y += 2000;
      const d = validDate(y, +m[2], +m[1]); // DD/MM, Leo's format
      return d ? { date: d, assumed: false } : { invalid: true };
    }
    // Relative words and weekday names/abbreviations compete by
    // position: the earliest mention in the line wins ("Friday prep
    // for Monday 18:00" is Friday's block, not Monday's). A weekday
    // token must stand alone — not inside a word ("satisfaction",
    // "sunny", "wedding") and not hyphen-glued ("sat-nav").
    const candidates = [];
    const relRe = /\b(tomorrow|amanha|today|tonight|hoje|esta noite)\b/g;
    while ((m = relRe.exec(t)) !== null) {
      const tomorrow = m[1] === 'tomorrow' || m[1] === 'amanha';
      candidates.push({ index: m.index, delta: tomorrow ? 1 : 0 });
    }
    const words = Object.keys(WEEKDAYS).sort((a, b) => b.length - a.length);
    const wdRe = new RegExp('(^|[^a-z-])(' + words.join('|') + ')(?:-feira)?(?=$|[^a-z-])', 'g');
    while ((m = wdRe.exec(t)) !== null) {
      const delta = (WEEKDAYS[m[2]] - now.getDay() + 7) % 7; // next occurrence, incl. today
      candidates.push({ index: m.index + m[1].length, delta });
    }
    if (candidates.length) {
      candidates.sort((a, b) => a.index - b.index);
      const c = candidates[0];
      return { date: new Date(now.getFullYear(), now.getMonth(), now.getDate() + c.delta),
               assumed: false };
    }
    return { date: new Date(now.getFullYear(), now.getMonth(), now.getDate()), assumed: true };
  }
  // One time token -> {hour, min, meridiem, minutes} or null. `raw`
  // is the matched token, already accent-stripped/lowercased.
  function parseTimeToken(raw) {
    const m = String(raw).replace(/\s+/g, '')
      .match(/^(\d{1,2})(?::(\d{2})|h(\d{2})?)?(am|pm)?$/);
    if (!m) return null;
    const hour = +m[1];
    const min = m[2] !== undefined ? +m[2] : (m[3] !== undefined ? +m[3] : 0);
    if (min > 59) return null;
    const meridiem = m[4] || null;
    let h = hour;
    if (meridiem) { if (h < 1 || h > 12) return null; h = (h % 12) + (meridiem === 'pm' ? 12 : 0); }
    else if (h > 23) return null;
    return { hour, min, meridiem, minutes: h * 60 + min };
  }
  function withMeridiem(tok, meridiem) {
    const h = (tok.hour % 12) + (meridiem === 'pm' ? 12 : 0);
    return h * 60 + tok.min;
  }
  // Range ends -> [startMin, endMin] or null. A meridiem on one end
  // is inherited by a bare 1–12 other end ("2-3pm" = 14:00–15:00,
  // "2:30-3pm" = 14:30–15:00), flipping the inherited end when the
  // same meridiem would run backwards ("11-1pm" = 11:00–13:00,
  // "10-6am" = 22:00–06:00 overnight, "11pm-1" = 23:00–01:00).
  function rangeMinutes(rawStart, rawEnd) {
    const a = parseTimeToken(rawStart), b = parseTimeToken(rawEnd);
    if (!a || !b) return null;
    let startMin = a.minutes, endMin = b.minutes;
    if (!!a.meridiem !== !!b.meridiem) {
      if (!a.meridiem && a.hour >= 1 && a.hour <= 12) {
        startMin = withMeridiem(a, b.meridiem);
        if (startMin >= endMin) startMin = withMeridiem(a, b.meridiem === 'pm' ? 'am' : 'pm');
      } else if (!b.meridiem && b.hour >= 1 && b.hour <= 12) {
        endMin = withMeridiem(b, a.meridiem);
        if (endMin <= startMin) endMin = withMeridiem(b, a.meridiem === 'pm' ? 'am' : 'pm');
      }
    }
    if (endMin <= startMin) endMin += 1440; // overnight block
    return [startMin, endMin];
  }
  // A duration is not a clock time: "slept 7h", "7h sleep",
  // "Slept 6h40, Body Battery 72", "dormi 7h", "worked for 8h".
  // Only an immediately adjacent duration/sleep cue counts, and a
  // clock cue right before the token ("sleep at 23h", "dormir às
  // 23h", "slept until 7:00") keeps it a time. Weak cues (for/por/
  // worked) only apply to the h-form, so "booked for 2pm" and
  // "get ready for 18:00" stay clock times; a trailing sleep cue
  // only applies to a small hour, so "23h sleep" stays bedtime.
  function isDurationContext(t, index, length, raw) {
    const before = t.slice(Math.max(0, index - 32), index);
    const after = t.slice(index + length, index + length + 32);
    if (/\b(at|as|@|until|ate|from|das|depois das)\s*$/.test(before)) return false;
    if (/\b(slept|sleep|sleeping|dormi|dormiu|dormimos|sono de|sleep of|duration of|duracao de)\s+(about\s+|around\s+|cerca de\s+|~)?$/.test(before))
      return true;
    const tok = parseTimeToken(raw);
    if (/^\d{1,2}h(\d{2})?$/.test(String(raw).replace(/\s+/g, '')) &&
        /\b(worked|trabalhei|trabalhou|for|durante|por)\s+(about\s+|around\s+|cerca de\s+|~)?$/.test(before))
      return true;
    if (tok && !tok.meridiem && tok.hour <= 12 &&
        (/^\s*(of\s+|de\s+)?(sleep|sono|duration|duracao)\b/.test(after) ||
         /^\s+(long|straight|seguidas?|seguidos?)\b/.test(after)))
      return true;
    return false;
  }
  const TIME_RE = '\\d{1,2}(?::\\d{2}|h\\d{2}|h)?(?:\\s*(?:am|pm))?';
  function parseTimedLine(line, now) {
    const text = String(line || '').trim();
    if (!text) return null;
    // Strip dates first so "2026-12-22" is never misread as a
    // 20–12 time range; the date itself is parsed separately below.
    const t = norm(text)
      .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, ' ')
      .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, ' ');
    // A bare number ("3 important emails") is not a time: a single
    // token only counts with :MM, an h, or am/pm attached, and a
    // range needs that on at least one end ("14:00-22" yes;
    // "reply to 3-4 emails" is not a time block). Candidates are
    // tried in text order; invalid clocks and durations are skipped
    // so a later real time in the same line can still count.
    const candidates = [];
    const rangeRe = new RegExp('\\b(' + TIME_RE + ')(?:\\s*(?:-|–|—)\\s*|\\s+(?:to|as|ate)\\s+)(' + TIME_RE + ')\\b', 'g');
    let m;
    while ((m = rangeRe.exec(t)) !== null) {
      if (!(/[:h]|am|pm/.test(m[1]) || /[:h]|am|pm/.test(m[2]))) continue;
      candidates.push({ index: m.index, end: m.index + m[0].length,
                        range: [m[1], m[2]], length: m[0].length });
    }
    const singleRe = /\b(\d{1,2}(?::\d{2}|h\d{2}|h)(?:\s*(?:am|pm))?|\d{1,2}\s*(?:am|pm))\b/g;
    while ((m = singleRe.exec(t)) !== null)
      candidates.push({ index: m.index, end: m.index + m[0].length,
                        single: m[1], length: m[0].length });
    candidates.sort((a, b) => a.index - b.index ||
      (a.range ? 0 : 1) - (b.range ? 0 : 1));
    let startMin = null, endMin = null, assumedEnd = false, consumedUntil = -1;
    for (const c of candidates) {
      if (c.index < consumedUntil) continue; // inside a range already tried
      if (c.range) {
        consumedUntil = c.end;
        const mins = rangeMinutes(c.range[0], c.range[1]);
        if (!mins) continue;
        startMin = mins[0]; endMin = mins[1];
        break;
      }
      if (isDurationContext(t, c.index, c.length, c.single)) continue;
      const tok = parseTimeToken(c.single);
      if (!tok) continue;
      startMin = tok.minutes; endMin = startMin + 60; assumedEnd = true;
      break;
    }
    if (startMin === null) return null;
    const parsedDate = parseDatePart(text, now || new Date());
    if (parsedDate.invalid) return null;
    const { date, assumed } = parsedDate;
    const base = dayOrdinal(date) * 1440;
    return {
      text, date, assumedDate: assumed, assumedEnd,
      start: base + startMin, end: base + endMin,
      startMin, endMin: endMin % 1440, overnight: endMin >= 1440
    };
  }
  function fmtTime(min) {
    const p = (n) => String(n).padStart(2, '0');
    return p(Math.floor(min / 60) % 24) + ':' + p(min % 60);
  }
  function fmtDate(dt, lang) {
    return new Intl.DateTimeFormat(lang === 'pt' ? 'pt-PT' : 'en-GB',
      { weekday: 'short', day: 'numeric', month: 'short' }).format(dt);
  }
  // items: [{text, source}] -> possible overlaps, earliest first.
  // Identical lines (same text repeated across sections) are deduped
  // so a fact copied into two sections is not its own conflict.
  function detectConflicts(items, now, lang) {
    const seen = new Set();
    const blocks = [];
    for (const item of items || []) {
      const key = norm(item && item.text);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const parsed = parseTimedLine(item.text, now);
      if (parsed) blocks.push(Object.assign({ source: item.source || '' }, parsed));
    }
    blocks.sort((a, b) => a.start - b.start || a.end - b.end);
    const conflicts = [];
    for (let i = 0; i < blocks.length; i++) {
      for (let j = i + 1; j < blocks.length; j++) {
        const a = blocks[i], b = blocks[j];
        if (b.start >= a.end) break; // sorted: nothing later overlaps a
        const overlapMin = Math.min(a.end, b.end) - Math.max(a.start, b.start);
        if (overlapMin <= 0) continue;
        conflicts.push({
          a, b, overlapMin,
          assumed: a.assumedDate || b.assumedDate || a.assumedEnd || b.assumedEnd,
          label: (lang === 'pt' ? 'Possível conflito ' : 'Possible conflict ') +
            fmtDate(b.date, lang) + ' ' + fmtTime(b.startMin) + '–' + fmtTime(b.endMin) +
            (lang === 'pt' ? ' (' + overlapMin + ' min de sobreposição)' :
                             ' (' + overlapMin + ' min overlap)')
        });
      }
    }
    return { blocks, conflicts };
  }

  // ---------- next-step approval cards (local only) ----------
  // Deterministic ids from content (a small hash, never the text
  // itself) so app.js can persist decisions without storing personal
  // text. Cards are derived, in priority order: conflicts first
  // (flag before they hit), then pending commitments, then agents
  // waiting for Leo's OK. Capped so the HUD stays scannable.
  // Two seeded cyrb53 hashes (~106 bits combined) instead of one
  // 32-bit djb2, so two different cards practically never collide
  // into one stored decision. Still deterministic and text-free.
  // (Ids changed vs the 32-bit scheme: a card decided under the old
  // id simply shows pending once more and can be re-decided.)
  function hash53(s, seed) {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') +
           (h1 >>> 0).toString(16).padStart(8, '0');
  }
  function cardId(kind, text) {
    const s = kind + '|' + norm(text);
    return kind + '-' + hash53(s, 0) + hash53(s, 0x9e3779b9);
  }
  const MAX_CARDS = 5;
  function buildApprovalCards(view, lang) {
    const pt = lang === 'pt';
    const cards = [];
    for (const c of view.conflicts) {
      cards.push({
        id: cardId('conflict', c.a.text + '|' + c.b.text), kind: 'conflict', status: 'pending',
        title: pt ? 'Resolver possível conflito de horário' : 'Resolve a possible scheduling conflict',
        detail: safeLine(c.a.text) + '  ×  ' + safeLine(c.b.text) + ' — ' + c.label
      });
    }
    for (const item of view.tasks) {
      cards.push({
        id: cardId('task', item), kind: 'task', status: 'pending',
        title: pt ? 'Próximo passo pendente' : 'Pending next step',
        detail: safeLine(item)
      });
    }
    for (const agent of view.agentsWaiting) {
      cards.push({
        // Report in the id: a fresh needs-ok report from the same
        // agent is a new card, not silently covered by an old OK.
        id: cardId('agent', agent.name + '|' + (agent.lastReport || '')), kind: 'agent', status: 'pending',
        title: (pt ? agent.name + ' espera pelo teu OK' : agent.name + ' is waiting for your OK'),
        detail: agent.lastReport ? safeLine(agent.lastReport)
          : (pt ? 'Sem relatório no cofre ainda.' : 'No vault report yet.')
      });
    }
    return cards.slice(0, MAX_CARDS);
  }
  // Pure decision reducer: returns a NEW card list; unknown id or
  // decision returns the list unchanged. Local state only — this is
  // the whole effect of approving/dismissing a card.
  function decideApproval(cards, id, decision) {
    if (decision !== 'approved' && decision !== 'dismissed') return cards;
    return (cards || []).map(c => c.id === id ? Object.assign({}, c, { status: decision }) : c);
  }
  function applyDecisions(cards, decisions) {
    const map = decisions || {};
    return (cards || []).map(c =>
      (map[c.id] === 'approved' || map[c.id] === 'dismissed')
        ? Object.assign({}, c, { status: map[c.id] }) : c);
  }
  // Stored decisions are capped so local storage cannot grow
  // forever: keep the most recent MAX_STORED_DECISIONS (object key
  // order = insertion order; app.js re-inserts on re-decide so a
  // fresh decision counts as newest). Ids in keepIds (the cards on
  // screen) are always retained within the cap. Invalid values and
  // non-object input are dropped, never trusted.
  const MAX_STORED_DECISIONS = 200;
  function pruneDecisions(decisions, limit, keepIds) {
    const cap = Number.isInteger(limit) && limit > 0 ? limit : MAX_STORED_DECISIONS;
    if (!decisions || typeof decisions !== 'object' || Array.isArray(decisions)) return {};
    const keep = new Set(keepIds || []);
    const entries = Object.entries(decisions)
      .filter(([, v]) => v === 'approved' || v === 'dismissed');
    if (entries.length <= cap) return Object.fromEntries(entries);
    const kept = entries.filter(([id]) => keep.has(id)).slice(-cap);
    const rest = entries.filter(([id]) => !keep.has(id));
    const room = Math.max(0, cap - kept.length);
    const chosen = new Set([...kept, ...rest.slice(rest.length - room)].map(([id]) => id));
    return Object.fromEntries(entries.filter(([id]) => chosen.has(id)));
  }
  // After a decide click, the approvals section/count must not go
  // stale: recompute pending from the cards and rewrite the section
  // (count + line) and counts.approvals in place. Returns pending.
  function refreshApprovals(view) {
    if (!view || !Array.isArray(view.cards)) return 0;
    const pending = view.cards.filter(c => c.status === 'pending').length;
    if (view.counts) view.counts.approvals = pending;
    const pt = view.lang === 'pt';
    const sec = (view.sections || []).find(s => s.id === 'approvals');
    if (sec) {
      sec.count = pending;
      if (sec.connected) {
        if (view.showcase)
          sec.lines = [pending + ' ' + (pt
            ? (pending === 1 ? 'cartão à espera do teu OK' : 'cartões à espera do teu OK') +
              ' — detalhes escondidos no modo cinema.'
            : (pending === 1 ? 'card waiting for your OK' : 'cards waiting for your OK') +
              ' — details hidden in showcase mode.')];
        else if (!view.cards.length || pending === 0)
          sec.lines = [pt ? 'Nada à espera do teu OK agora.'
                          : 'Nothing waiting for your OK right now.'];
        else sec.lines = []; // app.js renders the cards themselves
      }
    }
    return pending;
  }

  // ---------- compose the operation view ----------
  // opts: {now, lang, formal, briefingText, agentsText, hasVault,
  //        showcase, decisions}
  // Returns {sections:[{id,title,lines,count,connected}], cards,
  //          conflicts, counts, summary, lang, showcase}
  // In showcase every line is counts-only and cards lose their
  // details; `summary` (spoken/chat) follows the same rule.
  function composeWatchtower(opts) {
    const o = opts || {};
    const now = o.now || new Date();
    const lang = o.lang === 'pt' ? 'pt' : 'en';
    const pt = lang === 'pt';
    const showcase = o.showcase === true;
    const who = address(lang, o.formal);
    const note = Rituals.parseBriefingNote(o.briefingText || '');
    const hasBriefing = !!(o.briefingText && String(o.briefingText).trim());
    const hasAgents = !!(o.agentsText && String(o.agentsText).trim());
    const reports = Rituals.parseAgentReports(o.agentsText || '');
    const roster = Rituals.agentRoster(reports);
    // Waiting cards need an EXPLICIT [needs-ok] status written in
    // Memory/agents.md. The roster defaults (Publisher/Inbox are
    // needs-ok by policy) must not invent a waiting card when the
    // vault has no report/status for that agent, and a report with
    // no status is not a request for Leo's OK either.
    const agentsWaiting = hasAgents
      ? roster.filter(a => reports[a.id] && reports[a.id].status === 'needs-ok')
      : [];
    // Memory lines likewise show only what the vault says: an
    // explicit status, a report without one, or no report yet —
    // never a default status dressed up as a live report.
    const memoryLines = hasAgents
      ? roster.map(a => {
          const r = reports[a.id];
          if (r && r.status) return a.name + ' [' + r.status + '] ' + safeLine(r.report);
          if (r) return a.name + (pt ? ' [sem estado no cofre] ' : ' [no status in vault] ') +
            safeLine(r.report);
          return a.name + (pt ? ' [sem relatório no cofre ainda]'
                              : ' [no vault report yet]');
        })
      : [];

    const timed = [
      ...note.agenda.map(text => ({ text, source: 'calendar' })),
      ...note.commitments.map(text => ({ text, source: 'tasks' })),
      ...note.health.map(text => ({ text, source: 'health' }))
    ];
    const { blocks, conflicts } = detectConflicts(timed, now, lang);

    const view = { conflicts, tasks: note.commitments, agentsWaiting };
    let cards = buildApprovalCards(view, lang);
    cards = applyDecisions(cards, o.decisions);
    const pendingCards = cards.filter(c => c.status === 'pending').length;

    const notConnected = (what) => pt
      ? what + ': ainda não ligado a esta app — sem dados no cofre (Memory/briefing.md' +
        (what === 'Memória' ? ' / Memory/agents.md' : '') + '), por isso não vou inventar nada.'
      : what + ': not connected to this app yet — no vault data (Memory/briefing.md' +
        (what === 'Memory' ? ' / Memory/agents.md' : '') + '), so I will not invent anything.';
    const emptyLine = pt
      ? 'Ligado ao cofre, mas nada registado aqui ainda.'
      : 'Connected to the vault, but nothing recorded here yet.';
    const countLine = (n, one, many) => pt
      ? n + ' ' + (n === 1 ? one : many) + ' — detalhes escondidos no modo cinema.'
      : n + ' ' + (n === 1 ? one : many) + ' — details hidden in showcase mode.';

    function section(id, title, items, connected, countNouns) {
      let lines;
      if (!connected) lines = [notConnected(title)];
      else if (showcase) lines = [countLine(items.length, countNouns[0], countNouns[1])];
      else lines = items.length ? items.map(safeLine) : [emptyLine];
      return { id, title, lines, count: items.length, connected };
    }

    const conflictLines = conflicts.map(c =>
      c.label + ': “' + safeLine(c.a.text) + '” × “' + safeLine(c.b.text) + '”' +
      (c.assumed ? (pt ? ' (data/duração assumida — confirma no cofre)' :
                         ' (date/duration assumed — check the vault)') : ''));
    const sections = [
      section('calendar', pt ? 'Calendário' : 'Calendar', note.agenda, hasBriefing,
        pt ? ['item na agenda', 'itens na agenda'] : ['calendar item', 'calendar items']),
      section('tasks', pt ? 'Tarefas' : 'Tasks', note.commitments, hasBriefing,
        pt ? ['tarefa pendente', 'tarefas pendentes'] : ['pending task', 'pending tasks']),
      section('inbox', pt ? 'Caixa de entrada' : 'Inbox', note.inbox, hasBriefing,
        pt ? ['linha da inbox', 'linhas da inbox'] : ['inbox line', 'inbox lines']),
      section('memory', pt ? 'Memória' : 'Memory', memoryLines, hasAgents,
        pt ? ['agente no roster', 'agentes no roster'] : ['agent on the roster', 'agents on the roster']),
      {
        id: 'conflicts', title: pt ? 'Conflitos' : 'Conflicts', count: conflicts.length,
        connected: hasBriefing,
        lines: !hasBriefing ? [notConnected(pt ? 'Conflitos' : 'Conflicts')]
          : showcase ? [countLine(conflicts.length,
              pt ? 'possível conflito' : 'possible conflict',
              pt ? 'possíveis conflitos' : 'possible conflicts')]
          : conflicts.length ? conflictLines
          : [blocks.length
              ? (pt ? 'Sem sobreposições nos ' + blocks.length + ' blocos com hora do cofre.'
                    : 'No overlaps among the ' + blocks.length + ' timed blocks in the vault.')
              : (pt ? 'Sem linhas com data/hora no cofre ainda — nada para verificar.'
                    : 'No dated/timed lines in the vault yet — nothing to check.')]
      },
      {
        id: 'approvals', title: pt ? 'Próximos passos — aprovação' : 'Next steps — approval',
        count: pendingCards, connected: hasBriefing || hasAgents,
        lines: !(hasBriefing || hasAgents)
          ? [notConnected(pt ? 'Próximos passos' : 'Next steps')]
          : showcase ? [countLine(pendingCards,
              pt ? 'cartão à espera do teu OK' : 'card waiting for your OK',
              pt ? 'cartões à espera do teu OK' : 'cards waiting for your OK')]
          : pendingCards ? [] // app.js renders the cards themselves
          : [pt ? 'Nada à espera do teu OK agora.' : 'Nothing waiting for your OK right now.']
      }
    ];
    // The briefing "updated" stamp belongs to the Memory section
    // only when that section is actually connected (agents note
    // present) and we are off camera; appending it under a
    // "not connected" line would contradict it.
    const memorySection = sections.find(s => s.id === 'memory');
    if (note.updated && hasBriefing && hasAgents && !showcase && memorySection.connected)
      memorySection.lines = memorySection.lines.concat(
        (pt ? 'Briefing do cofre atualizado em ' : 'Vault briefing updated ') + safeLine(note.updated) + '.');

    const counts = {
      calendar: note.agenda.length, tasks: note.commitments.length,
      inbox: note.inbox.length, memory: memoryLines.length,
      conflicts: conflicts.length, approvals: pendingCards,
      timedBlocks: blocks.length
    };
    let summary;
    if (!hasBriefing && !hasAgents) {
      summary = pt
        ? 'Torre de vigia, ' + who + ': ainda não há dados do cofre ligados a esta app' +
          (o.hasVault ? ' (sem Memory/briefing.md nem Memory/agents.md no cofre)' :
                        ' (define a pasta do cofre em Settings)') +
          '. Calendário, tarefas, inbox e memória aparecem aqui quando o Muse os escrever no cofre — não vou inventar nada.'
        : 'Watchtower, ' + who + ': no vault data is connected to this app yet' +
          (o.hasVault ? ' (no Memory/briefing.md or Memory/agents.md in the vault)' :
                        ' (set the vault folder in Settings)') +
          '. Calendar, tasks, inbox and memory appear here once Muse writes them to the vault — I will not invent anything.';
    } else {
      // Only connected sources get numbers. An agents-only vault
      // must say calendar/tasks/inbox/conflicts are not connected,
      // never "0 calendar items, 0 tasks…" as if they were checked
      // and empty (and vice versa for a briefing-only vault).
      const briefingPart = !hasBriefing
        ? (pt ? 'calendário, tarefas, inbox e conflitos ainda não ligados (sem Memory/briefing.md no cofre)'
              : 'calendar, tasks, inbox and conflicts not connected (no Memory/briefing.md in the vault)')
        : pt ? counts.calendar + ' na agenda, ' +
            counts.tasks + (counts.tasks === 1 ? ' tarefa pendente, ' : ' tarefas pendentes, ') +
            counts.inbox + (counts.inbox === 1 ? ' linha da inbox, ' : ' linhas da inbox, ') +
            counts.conflicts + (counts.conflicts === 1 ? ' possível conflito' : ' possíveis conflitos')
          : counts.calendar + ' calendar item' + (counts.calendar === 1 ? '' : 's') + ', ' +
            counts.tasks + ' pending task' + (counts.tasks === 1 ? '' : 's') + ', ' +
            counts.inbox + ' inbox line' + (counts.inbox === 1 ? '' : 's') + ', ' +
            counts.conflicts + ' possible conflict' + (counts.conflicts === 1 ? '' : 's');
      const memoryPart = hasAgents ? ''
        : (pt ? '; memória/agentes ainda não ligados (sem Memory/agents.md no cofre)'
              : '; memory/agents not connected (no Memory/agents.md in the vault)');
      summary = (pt
        ? 'O que percebi, ' + who + ': ' + briefingPart +
          ' e ' + counts.approvals + (counts.approvals === 1 ? ' cartão' : ' cartões') +
          ' à espera do teu OK' + memoryPart + '. ' +
          (showcase ? 'Detalhes escondidos no modo cinema. '
                    : conflicts.length ? 'Primeiro: ' + conflictLines[0] + ' ' : '') +
          'Aprovar um cartão só regista a decisão nesta app — nada é enviado, marcado ou comprado.'
        : 'Here is what I have noticed, ' + who + ': ' + briefingPart +
          ' and ' + counts.approvals + ' card' + (counts.approvals === 1 ? '' : 's') +
          ' waiting for your OK' + memoryPart + '. ' +
          (showcase ? 'Details hidden in showcase mode. '
                    : conflicts.length ? 'First: ' + conflictLines[0] + ' ' : '') +
          'Approving a card only records the decision in this app — nothing is sent, booked or bought.');
    }

    // Showcase sanitises the WHOLE returned view, not just the
    // rendered lines: cards keep kind + status only, and conflicts
    // become redacted placeholders (length preserved for counts) —
    // no personal text, dates, times or labels anywhere in the
    // object, so JSON.stringify(view) is safe on camera too.
    const outCards = showcase
      ? cards.map(c => ({ id: c.id, kind: c.kind, status: c.status, title: null, detail: null }))
      : cards;
    const outConflicts = showcase
      ? conflicts.map(c => ({ redacted: true, assumed: c.assumed }))
      : conflicts;
    return { sections, cards: outCards, conflicts: outConflicts, counts, summary, lang, showcase,
             hasBriefing, hasAgents };
  }

  const api = {
    detectCommand, parseDatePart, parseTimedLine, detectConflicts,
    buildApprovalCards, decideApproval, applyDecisions, cardId,
    pruneDecisions, refreshApprovals,
    composeWatchtower, MAX_CARDS, MAX_STORED_DECISIONS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisWatchtower = api;
})(typeof window !== 'undefined' ? window : globalThis);
