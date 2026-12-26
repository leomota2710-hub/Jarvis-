// The video line: one idea goes through four agents, and the owner decides at
// the gate after each one. The store applies these rules, so no screen can skip
// a gate. A step is one ordinary mission, with the same ceilings, queue and review.
(function (global) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Brain = node ? require('./brain.js') : global.JarvisBrain;
  const LIMITS = { idea: 1000, note: 800, text: 12000, lines: 60 };
  // uses: the approved steps that this one receives. simple: arranges finished work,
  // so the cheapest model does it.
  const STEPS = [
    { id: 'reference', pt: 'Referência', en: 'Reference', uses: [] },
    { id: 'script', agent: 'roteirista', pt: 'Roteiro', en: 'Script', uses: [0] },
    { id: 'edit', agent: 'editor', pt: 'Plano de edição', en: 'Edit plan', uses: [1] },
    { id: 'package', agent: 'publisher', pt: 'Pacote de publicação', en: 'Publishing package', uses: [1, 2], simple: true }
  ];
  const SOURCES = ['scout', 'argos'];
  const owner = (line, i) => STEPS[i].agent || line.source;
  const modelFor = (i, main) => (STEPS[i].simple ? 'claude-haiku-5-5' : main);
  const emptyStep = () => ({ missions: [], past: [], approved: null, previous: '', note: '' });
  const create = ({ id, idea, url, lang, source, created }) => ({ id, idea, url: url || '', lang, source, created, at: 0, steps: STEPS.map(emptyStep) });
  const finished = line => line.at >= STEPS.length;

  const lastOf = (step, missions) => missions.find(m => m.id === step.missions.at(-1)) || null;
  // waiting, ready, queued, running, gate, changes, failed or approved.
  function stateOf(line, i, missions) {
    if (i < line.at) return 'approved';
    if (i > line.at) return 'waiting';
    const m = lastOf(line.steps[i], missions);
    if (!m) return 'ready';
    if (m.status === 'queued' || m.status === 'running') return m.status;
    if (m.verdict === 'rejected') return 'changes';
    return m.report ? 'gate' : 'failed';
  }
  const canStart = state => ['ready', 'changes', 'failed'].includes(state);
  // Every try counts, also the ones he sent back.
  function costOf(step, missions) {
    let spent = 0, held = 0;
    for (const id of [...step.past, ...step.missions]) { const m = missions.find(x => x.id === id); if (m) { spent += m.spent || 0; held += m.held || 0; } }
    return { spent, held };
  }

  // The order for the current step. Approved work travels as it was approved.
  function order(line, missions, nameOf) {
    const i = line.at, step = line.steps[i], pt = line.lang === 'pt', to = owner(line, i), idea = '\n\n' + (pt ? 'Ideia: ' : 'Idea: ') + line.idea;
    const goal = {
      reference: line.source === 'argos' ? (pt ? 'Analise esta referência para um Reel do meu canal.' : 'Analyse this reference for a Reel on my channel.')
        : pt ? 'Pesquise a base de um Reel do meu canal. Confirme os fatos e, se couber, uma citação com autor e obra. Diga o que não confirmou.' : 'Research the basis of a Reel for my channel. Confirm the facts and, if it fits, a quotation with its author and work. Say what you could not confirm.',
      script: pt ? 'Escreva o roteiro completo do Reel a partir da referência aprovada.' : 'Write the complete script of the Reel from the approved reference.',
      edit: pt ? 'Planeje a edição do roteiro aprovado, segundo a segundo.' : 'Plan the edit of the approved script, second by second.',
      package: pt ? 'Prepare o pacote de publicação a partir do roteiro e do plano de edição aprovados.' : 'Prepare the publishing package from the approved script and edit plan.'
    }[STEPS[i].id];
    const last = lastOf(step, missions);
    return { to, lang: line.lang, step: i, previous: step.note ? step.previous : '', reference: last && last.reference,
      goal: goal + idea + (step.note ? '\n\n' + (pt ? 'Corrija a versão anterior e mantenha o resto. Mudança pedida: ' : 'Correct the previous version and keep the rest. Change requested: ') + step.note : ''),
      inputs: STEPS[i].uses.map(n => ({ from: nameOf(owner(line, n)), text: line.steps[n].approved.text })) };
  }

  const clean = (value, min, max) => {
    const s = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim() : '';
    return s.length >= min && s.length <= max && Brain.redactSecrets(s) === s ? s : null;
  };
  // Changes the line in place. Returns the mission he judged, or an error.
  function decide(line, missions, p, at) {
    const i = p.step, step = line.steps[i], m = step && lastOf(step, missions), state = step && stateOf(line, i, missions);
    // The version he read must be the one he judges.
    if (!m || m.id !== p.missionId || !m.report || missions.some(x => line.steps.some(s => s.missions.includes(x.id)) && ['queued', 'running'].includes(x.status))) return { error: 'state' };
    if (p.accept === true) {
      if (state !== 'gate') return { error: 'state' };
      const text = p.text === undefined ? m.report.slice(0, LIMITS.text) : clean(p.text, 8, LIMITS.text);
      if (!text) return { error: 'invalid' };
      step.approved = { text, at, edited: p.text !== undefined && text !== m.report.trim() }; step.note = ''; step.previous = ''; line.at = i + 1;
      return { mission: m, verdict: 'accepted' };
    }
    const note = clean(p.note, 3, LIMITS.note);
    if (p.accept !== false || !['gate', 'approved'].includes(state)) return { error: 'state' };
    if (!note) return { error: 'invalid' };
    step.previous = step.approved ? step.approved.text : m.report.slice(0, LIMITS.text); step.note = note; step.approved = null; line.at = i;
    // What came after was built on the version he sent back.
    for (const s of line.steps.slice(i + 1)) Object.assign(s, { ...emptyStep(), past: [...s.past, ...s.missions] });
    return { mission: m, verdict: 'rejected' };
  }
  const api = { LIMITS, STEPS, SOURCES, owner, modelFor, create, finished, lastOf, stateOf, canStart, costOf, order, clean, decide };
  if (node) module.exports = api;
  global.JarvisLine = api;
})(typeof window !== 'undefined' ? window : globalThis);
