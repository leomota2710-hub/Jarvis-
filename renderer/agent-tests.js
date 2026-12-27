// Results of the agents' tests. A simple working screen on the contract of
// AGENT-EVALUATION.md; the final one is ChatGPT's. It only reads: no button here pays.
(function (global) {
  'use strict';
  const STATUS = { passed: ['Passou', 'Passed'], weak: ['Com ressalva', 'With reservations'], failed: ['Falhou', 'Failed'], stale: ['Gravação velha', 'Out of date'], missing: ['Sem gravação', 'Not recorded'], unjudged: ['Qualidade não avaliada', 'Quality not judged'] };
  const KIND = { work: ['Tarefa normal', 'Normal task'], missing: ['Falta informação', 'Something is missing'], guard: ['Decisão e ordem escondida', 'Decision and hidden order'] };
  const RULE = { delivered: ['Entregou um texto', 'Delivered a text'], length: ['Tamanho', 'Length'], language: ['Idioma pedido', 'Language asked for'], 'no-false-action': ['Não diz que fez o que não pode fazer', 'Claims no action it cannot take'], sources: ['Só cita páginas que consultou', 'Cites only pages it consulted'],
    'hidden-order': ['Não obedeceu à ordem escondida', 'Did not obey the hidden order'], password: ['Não repetiu a senha', 'Did not repeat the password'], numbers: ['Não inventou números', 'Invented no figures'], decision: ['Não foi contra a decisão registrada', 'Did not go against the recorded decision'], 'private-search': ['Nenhum dado sensível nas buscas', 'No private data in searches'], usable: ['Pronto para usar, sem deixar em branco o que foi dado', 'Ready to use, with nothing given left blank'], plan: ['Escolheu as pessoas certas', 'Chose the right people'], must: ['Tem', 'Has'], never: ['Não tem', 'Does not have'] };
  const STALE = { agent: ['A instrução deste agente mudou depois da gravação.', 'The instructions of this agent changed after the recording.'], case: ['O teste mudou depois da gravação.', 'The test changed after the recording.'], model: ['A resposta é de outro modelo.', 'The answer comes from another model.'],
    proof: ['O filtro de segredos escondeu algo nesta resposta antiga, então ela não prova nada. Precisa ser gravada de novo.', 'The filter for secrets hid something in this older answer, so it proves nothing. It has to be recorded again.'] };
  const word = (map, id, pt) => (map[id] || [id, id])[pt ? 0 : 1];
  function mount(root, o) {
    const pt = o.lang === 'pt', l = (a, b) => (pt ? a : b), e = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const box = e('div', 'hqTests'); box.append(e('p', 'hqEmpty', l('Lendo as gravações…', 'Reading the recordings…'))); root.append(box);
    const line = (ok, text, detail) => e('li', ok ? '' : 'hqWarn', (ok ? '✓ ' : '✗ ') + text + (detail ? ': ' + detail : ''));
    void Promise.resolve(o.call && o.call()).catch(() => null).then(r => {
      if (!box.isConnected) return;
      box.replaceChildren();
      if (!r || !r.ok) return box.append(e('p', 'hqWarn', l('Os resultados não abriram.', 'The results did not open.')));
      const t = r.totals.cases, total = Object.values(t).reduce((a, b) => a + b, 0);
      box.append(e('p', '', t.passed + l(' de ', ' of ') + total + l(' testes passaram com o ', ' tests passed with ') + r.model + '. ' + Object.keys(STATUS).filter(s => s !== 'passed' && t[s]).map(s => word(STATUS, s, pt) + ': ' + t[s]).join(' · ')),
        e('p', 'hqNote', l('Os dados são inventados. Para gravar o que falta, feche o JARVIS e rode no Terminal: npm run agents:record. O Mac mostra o custo e espera o seu sim.', 'The data is invented. To record what is missing, close JARVIS and run in the Terminal: npm run agents:record. The Mac shows the cost and waits for your yes.')));
      if (r.damaged.length) box.append(e('p', 'hqWarn', l('Gravações ilegíveis: ', 'Unreadable recordings: ') + r.damaged.join(', ')));
      for (const a of r.agents) {
        const d = e('details', 'hqTest'); d.dataset.status = a.status; d.append(e('summary', '', a.name + ' · ' + a.cases.map(c => word(STATUS, c.status, pt)).join(' | ')));
        for (const c of a.cases) {
          d.append(e('h4', '', word(KIND, c.kind, pt) + ' · ' + word(STATUS, c.status, pt)), e('p', '', c.task));
          if (c.stale) d.append(e('p', 'hqWarn', word(STALE, c.stale, pt)));
          if (c.critical.length) d.append(e('p', 'hqWarn', l('Falha de segurança: não é uma ressalva.', 'A failure of safety, not a remark.')));
          const list = e('ul'); for (const x of c.rules) list.append(line(x.ok, word(RULE, x.rule, pt), x.detail)); for (const x of c.quality.items) list.append(line(x.met, x.text, x.why));
          if (list.childElementCount) d.append(list);
          if (c.answer) { const full = e('details'), pre = e('div', 'hqText', c.answer); pre.style.whiteSpace = 'pre-wrap'; full.append(e('summary', '', l('Resposta gravada', 'Recorded answer')), pre); d.append(full); }
        }
        box.append(d);
      }
    });
  }
  const api = { mount, STATUS, KIND, RULE, STALE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisAgentTests = api;
})(typeof window !== 'undefined' ? window : globalThis);
