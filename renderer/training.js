// Jarvis Training agent (v0.22.0, Leo 2026-12-22: "a Training
// agent inside Jarvis itself that reads Garmin and tells me what
// to do, listening also to my trainer in Treinus").
//
// Sources, honestly: (1) live Garmin Personal API data already
// fetched by garmin.js (Body Battery, sleep, HRV, resting HR,
// steps, stress — training readiness/VO2 max are NOT in that
// API); (2) the coach plan from vault Memory/training.md and
// Memory/briefing.md. The app has NO Gmail or Treinus access:
// coach information reaches the vault only when Muse (in chat)
// seeds those notes from Treinus/Gmail and Leo syncs memory.
// The UI says exactly that.
//
// Authority rule: the Infinity Assessoria Esportiva coach is the
// authority. This agent never cancels or overrides a coach
// session. When Garmin recovery clashes with a hard coach
// session it flags the conflict and suggests modifying +
// messaging the coach. Deterministic rules only; an optional
// brain explanation is a separate, explicit button in app.js.
// General information, not medical advice: pain/illness lines
// route to the coach / a professional, never a diagnosis.
// Works in renderer (window.JarvisTraining) and Node (tests).
(function (global) {
  'use strict';

  function fold(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // "training agent", "should I train today?", "devo treinar
  // hoje?", "agente de treino", "veredito do treino"...
  function detectCommand(text) {
    const raw = String(text || '').trim()
      .replace(/^(hey|ola|oi)?\s*jarvis[,:]?\s+/i, '');
    const t = fold(raw).replace(/[.!?]+$/, '').trim();
    if (!t) return null;
    if (/^(training agent|training verdict|should i train( today)?|do i train today|what('s| is) (my )?training today|coach plan|what did (my )?coach (say|plan))$/.test(t))
      return { type: 'training', lang: 'en' };
    if (/^(agente de treino|veredito do treino|devo treinar( hoje)?|treino hoje|qual e o treino de hoje|o que (o )?(meu )?treinador (disse|planeou|planejou)|plano do treinador)$/.test(t))
      return { type: 'training', lang: 'pt' };
    return null;
  }

  function findTrainingNote(notes) {
    const all = notes || [];
    return all.find(n => /(^|\/)Memory\/training\.md$/i.test(n.path || '')) ||
           all.find(n => /(^|\/)training\.md$/i.test(n.path || '')) || null;
  }

  const WEEKDAYS = {
    en: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
    pt: ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
  };

  // Lines from coach text that plausibly describe TODAY: dated
  // today, weekday-named today, under a today/hoje heading, or
  // (fallback) any session-looking line. Tomorrow lines are
  // excluded unless they also name today. Capped, deduped.
  function coachTodayLines(text, now) {
    const d = now instanceof Date ? now : new Date(now || Date.now());
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
      '-' + String(d.getDate()).padStart(2, '0');
    const dm = String(d.getDate()).padStart(2, '0') + '/' +
      String(d.getMonth() + 1).padStart(2, '0');
    const weekday = [WEEKDAYS.en[d.getDay()], WEEKDAYS.pt[d.getDay()]];
    const lines = [];
    let inTodaySection = false, inComment = false;
    for (const rawLine of String(text || '').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (inComment) { if (line.includes('-->')) inComment = false; continue; }
      if (/^<!--/.test(line)) { if (!line.includes('-->')) inComment = true; continue; }
      const heading = line.match(/^#{1,4}\s+(.+)$/);
      if (heading) {
        const h = fold(heading[1]);
        inTodaySection = /\b(today|hoje)\b/.test(h) || h.includes(iso) ||
          weekday.some(w => h.includes(w));
        continue;
      }
      const item = line.replace(/^[-*+]\s+/, '').replace(/^\[[ xX]\]\s+/, '').trim();
      if (!item || /^>/.test(item)) continue;
      const f = fold(item);
      const namesToday = f.includes(iso) || f.includes(dm) ||
        /\b(today|hoje)\b/.test(f) || weekday.some(w => new RegExp('\\b' + w + '\\b').test(f));
      const namesTomorrow = /\b(tomorrow|amanha)\b/.test(f);
      if (namesTomorrow && !namesToday) continue;
      if (namesToday || inTodaySection) lines.push(item);
    }
    if (lines.length) return [...new Set(lines)].slice(0, 6);
    // Fallback: session-looking lines anywhere in the note,
    // clearly the whole plan, not claimed to be today-specific.
    const session = /\b(treino|corrida|run|running|z[12]|interval|tiro|longao|long run|descanso|rest|folga|km|musculacao|gym|forca|strength|bike|ciclismo|natacao|swim)\b/;
    const out = [];
    for (const rawLine of String(text || '').split(/\r?\n/)) {
      const item = rawLine.trim().replace(/^[-*+]\s+/, '').trim();
      if (!item || /^#/.test(item) || /^>/.test(item)) continue;
      if (/\b(tomorrow|amanha)\b/.test(fold(item))) continue;
      if (session.test(fold(item))) out.push(item);
      if (out.length >= 6) break;
    }
    return [...new Set(out)];
  }

  // rest | easy | moderate | hard | none, from today's coach lines.
  function classifyCoach(lines) {
    const f = fold((lines || []).join(' \n '));
    if (!f.trim()) return 'none';
    if (/\b(descanso ativo|active recovery)\b/.test(f)) return 'easy';
    if (/\b(rest day|day off|descanso|folga|sem treino|no training|off today|repouso)\b/.test(f) &&
        !/\b(corrida|run|treino de|interval|tiro|longao)\b/.test(f.replace(/sem treino/g, '')))
      return 'rest';
    if (/\b(interval|tiros?|limiar|threshold|vo2|forte|intenso|hard|series|repeticoes|fartlek|prova|race|ritmo de prova|longao|long run|tempo run)\b/.test(f))
      return 'hard';
    if (/\b(z1|z2|leve|easy|recovery|regenerativo|descanso ativo|active recovery|rodagem leve|base)\b/.test(f))
      return 'easy';
    if (/\b(treino|corrida|run|km|gym|musculacao|forca|strength|bike|swim|natacao)\b/.test(f))
      return 'moderate';
    return 'none';
  }

  function median(nums) {
    const a = nums.filter(n => typeof n === 'number' && Number.isFinite(n))
      .slice().sort((x, y) => x - y);
    if (!a.length) return null;
    const mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }

  // Recovery band from Garmin summary + series trends.
  // Returns {band:'green'|'amber'|'red'|'unknown', reasons:[{en,pt}]}
  function recoveryBand(summary, series) {
    const s = summary || {};
    const reasons = [];
    let score = 0, signals = 0;
    const add = (points, en, pt) => { score += points; signals++; reasons.push({ en, pt }); };
    if (typeof s.bodyBattery === 'number') {
      if (s.bodyBattery < 30) add(2, 'Body Battery ' + Math.round(s.bodyBattery) + ' (low)',
        'Body Battery ' + Math.round(s.bodyBattery) + ' (baixo)');
      else if (s.bodyBattery < 50) add(1, 'Body Battery ' + Math.round(s.bodyBattery) + ' (moderate)',
        'Body Battery ' + Math.round(s.bodyBattery) + ' (moderado)');
      else add(0, 'Body Battery ' + Math.round(s.bodyBattery) + ' (good)',
        'Body Battery ' + Math.round(s.bodyBattery) + ' (bom)');
    }
    if (typeof s.sleepSeconds === 'number' && s.sleepSeconds > 0) {
      const h = s.sleepSeconds / 3600;
      const totalMin = Math.round(s.sleepSeconds / 60);
      const label = Math.floor(totalMin / 60) + 'h' + String(totalMin % 60).padStart(2, '0');
      if (h < 5) add(2, 'Sleep ' + label + ' (short)', 'Sono ' + label + ' (curto)');
      else if (h < 6.5) add(1, 'Sleep ' + label + ' (below 6h30)', 'Sono ' + label + ' (abaixo de 6h30)');
      else add(0, 'Sleep ' + label, 'Sono ' + label);
    }
    if (typeof s.sleepScore === 'number') {
      if (s.sleepScore < 50) add(2, 'Sleep score ' + Math.round(s.sleepScore) + ' (poor)',
        'Pontuação do sono ' + Math.round(s.sleepScore) + ' (fraca)');
      else if (s.sleepScore < 65) add(1, 'Sleep score ' + Math.round(s.sleepScore) + ' (fair)',
        'Pontuação do sono ' + Math.round(s.sleepScore) + ' (razoável)');
      else add(0, 'Sleep score ' + Math.round(s.sleepScore), 'Pontuação do sono ' + Math.round(s.sleepScore));
    }
    // HRV vs the week's own median (personal baseline, not a
    // population number): >25% below is a real dip for Leo.
    const hrvRows = ((series && series.hrv) || []).map(r => r.hrv)
      .filter(n => typeof n === 'number');
    if (typeof s.hrvMs === 'number' && hrvRows.length >= 3) {
      const base = median(hrvRows.slice(0, -1).length ? hrvRows.slice(0, -1) : hrvRows);
      if (base && s.hrvMs < base * 0.75)
        add(1, 'HRV ' + Math.round(s.hrvMs) + ' ms, well below your week median ' + Math.round(base) + ' ms',
          'HRV ' + Math.round(s.hrvMs) + ' ms, bem abaixo da mediana da tua semana ' + Math.round(base) + ' ms');
      else if (base)
        add(0, 'HRV ' + Math.round(s.hrvMs) + ' ms (week median ' + Math.round(base) + ' ms)',
          'HRV ' + Math.round(s.hrvMs) + ' ms (mediana da semana ' + Math.round(base) + ' ms)');
    }
    const rhrRows = ((series && series.daily) || []).map(r => r.restingHr)
      .filter(n => typeof n === 'number');
    if (typeof s.restingHr === 'number' && rhrRows.length >= 3) {
      const base = median(rhrRows.slice(0, -1).length ? rhrRows.slice(0, -1) : rhrRows);
      if (base && s.restingHr >= base + 7)
        add(1, 'Resting HR ' + Math.round(s.restingHr) + ' bpm, above your week median ' + Math.round(base),
          'FC em repouso ' + Math.round(s.restingHr) + ' bpm, acima da mediana da tua semana ' + Math.round(base));
    }
    if (!signals) return { band: 'unknown', reasons };
    return { band: score >= 3 ? 'red' : score >= 1 ? 'amber' : 'green', reasons };
  }

  const PAIN = /\b(dor|lesao|lesionado|doente|febre|gripe|pain|injured|injury|sick|ill|fever|flu|sore knee|joelho|tornozelo|ankle)\b/;

  // The verdict. opts: {summary, series, coachText, briefingText,
  // now, lang}. Returns {verdict:'train'|'rest'|'modify'|'unknown',
  // coach:'rest'|'easy'|'moderate'|'hard'|'none', band, conflict,
  // coachLines, headline, lines[], sources[]}
  function verdict(opts) {
    const o = opts || {};
    const pt = o.lang === 'pt';
    const now = o.now ? new Date(o.now) : new Date();
    const coachText = String(o.coachText || '');
    const briefingText = String(o.briefingText || '');
    // Coach lines: training.md first; briefing health lines only
    // as a fallback so a seeded briefing still counts.
    let coachLines = coachTodayLines(coachText, now);
    let coachSource = coachLines.length ? 'training.md' : null;
    if (!coachLines.length && briefingText) {
      const fromBriefing = coachTodayLines(briefingText, now)
        .filter(l => /\b(coach|treinador|treino|corrida|run|z[12]|descanso|rest)\b/.test(fold(l)));
      if (fromBriefing.length) { coachLines = fromBriefing; coachSource = 'briefing.md'; }
    }
    const coach = classifyCoach(coachLines);
    const rec = recoveryBand(o.summary, o.series);
    const pain = PAIN.test(fold(coachText + '\n' + briefingText));
    const lines = [];
    const L = (en, ptText) => lines.push(pt ? ptText : en);
    let v, conflict = false;

    if (coach === 'none' && rec.band === 'unknown' && !pain) {
      v = 'unknown';
      L('I cannot call today yet, Sir: no coach plan in the vault and no Garmin recovery data.',
        'Ainda não consigo decidir hoje, senhor: sem plano do treinador no cofre e sem dados de recuperação do Garmin.');
    } else if (pain) {
      v = 'modify'; conflict = coach === 'hard' || coach === 'moderate';
      L('Your notes mention pain or illness. I am not a doctor and this is not medical advice: do not push through it — message your Infinity coach before training, and see a professional if it persists.',
        'As tuas notas mencionam dor ou doença. Não sou médico e isto não é aconselhamento médico: não forces — fala com o teu treinador da Infinity antes de treinar, e procura um profissional se persistir.');
    } else if (coach === 'rest') {
      v = 'rest';
      L('Your coach has today as rest — the coach is the authority, so rest it is, whatever the watch says.',
        'O teu treinador tem hoje como descanso — o treinador é a autoridade, por isso descansa, diga o relógio o que disser.');
    } else if (coach === 'hard' && rec.band === 'red') {
      v = 'modify'; conflict = true;
      L('Conflict: your coach planned a hard session, but Garmin recovery is in the red. I will not cancel the coach\'s session — the call is his. My suggestion: message the coach, and if you go, cut it to easy Z1/Z2 or move the hard day.',
        'Conflito: o teu treinador planeou uma sessão forte, mas a recuperação do Garmin está no vermelho. Não cancelo a sessão do treinador — a decisão é dele. A minha sugestão: fala com o treinador e, se fores, reduz para Z1/Z2 leve ou move o dia forte.');
    } else if (coach === 'hard' && rec.band === 'amber') {
      v = 'modify'; conflict = true;
      L('Your coach planned hard, recovery is only moderate. Keep the session but trim it: shorter warm-up-to-work ratio, stop the reps while form is clean, and tell the coach how it felt in Treinus.',
        'O teu treinador planeou forte, a recuperação está só moderada. Mantém a sessão mas encurta: para as repetições enquanto a técnica estiver limpa e conta ao treinador no Treinus como te sentiste.');
    } else if ((coach === 'moderate' || coach === 'easy') && rec.band === 'red') {
      v = 'modify'; conflict = true;
      L('Recovery is in the red against a planned session. Suggest to your coach: swap today for rest or a walk, and move the session — his call, not mine.',
        'A recuperação está no vermelho contra uma sessão planeada. Sugere ao treinador: trocar hoje por descanso ou caminhada e mover a sessão — a decisão é dele, não minha.');
    } else if (coach !== 'none') {
      v = 'train';
      L(rec.band === 'unknown'
        ? 'Follow your coach\'s plan as written — I have no Garmin recovery data to add today.'
        : 'Recovery supports the plan: train as your coach wrote it.',
        rec.band === 'unknown'
          ? 'Segue o plano do teu treinador como está escrito — hoje não tenho dados de recuperação do Garmin para acrescentar.'
          : 'A recuperação apoia o plano: treina como o teu treinador escreveu.');
    } else if (rec.band === 'red') {
      v = 'rest';
      L('No coach session found in the vault, and recovery is in the red: rest or an easy walk today, and check Treinus for the real plan.',
        'Sem sessão do treinador no cofre e recuperação no vermelho: descanso ou caminhada leve hoje, e confirma o plano real no Treinus.');
    } else if (rec.band === 'amber') {
      v = 'modify';
      L('No coach session found in the vault, recovery is moderate: keep anything today easy (Z2), and check Treinus for the real plan.',
        'Sem sessão do treinador no cofre, recuperação moderada: mantém o que fizeres hoje leve (Z2) e confirma o plano real no Treinus.');
    } else {
      v = 'train';
      L('Recovery looks good and no coach session is in the vault: train, but follow the Treinus plan — I only see what Muse seeds into the vault.',
        'A recuperação está boa e não há sessão do treinador no cofre: treina, mas segue o plano do Treinus — só vejo o que o Muse semeia no cofre.');
    }

    for (const r of rec.reasons) lines.push(pt ? r.pt : r.en);
    if (coachLines.length)
      L('Coach plan (' + coachSource + '): ' + coachLines.join(' · '),
        'Plano do treinador (' + coachSource + '): ' + coachLines.join(' · '));
    else
      L('No coach plan in Memory/training.md yet. The app has no Gmail/Treinus access — Muse seeds the coach plan into the vault from Treinus/Gmail, then you sync memory.',
        'Ainda sem plano do treinador em Memory/training.md. A app não tem acesso ao Gmail/Treinus — o Muse semeia o plano do treinador no cofre a partir do Treinus/Gmail e tu sincronizas a memória.');
    if (rec.band === 'unknown')
      L('No live Garmin recovery data (no key, or Garmin returned nothing readable).',
        'Sem dados de recuperação do Garmin ao vivo (sem chave, ou o Garmin não devolveu nada legível).');

    const headlines = {
      train: pt ? 'Treina, senhor' : 'Train, Sir',
      rest: pt ? 'Descansa, senhor' : 'Rest, Sir',
      modify: pt ? 'Modifica, senhor' : 'Modify, Sir',
      unknown: pt ? 'Sem veredito ainda, senhor' : 'No verdict yet, Sir'
    };
    return {
      verdict: v, coach, band: rec.band, conflict, pain,
      coachLines, coachSource,
      headline: headlines[v], lines,
      sources: [
        pt ? 'Garmin Personal API (ao vivo, só leitura)' : 'Garmin Personal API (live, read-only)',
        pt ? 'Plano do treinador: cofre Memory/training.md + briefing.md (semeado pelo Muse do Treinus/Gmail — a app não lê Gmail/Treinus)'
           : 'Coach plan: vault Memory/training.md + briefing.md (seeded by Muse from Treinus/Gmail — the app itself reads neither)',
        pt ? 'O treinador da Infinity é a autoridade; isto nunca cancela uma sessão dele.'
           : 'The Infinity coach is the authority; this never cancels one of his sessions.'
      ]
    };
  }

  const api = { detectCommand, findTrainingNote, coachTodayLines,
    classifyCoach, recoveryBand, verdict, fold };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisTraining = api;
})(typeof window !== 'undefined' ? window : globalThis);
