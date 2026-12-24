// The mission card in the War Room: goal, authorisation with cost and limit,
// live steps, final report and past missions.
(function (global) {
  'use strict';
  // o: {lang, missions, busy, draft:{goal,model,budget}, ready(), model, start(p), stop(), remove(id), notify(text)}
  function mount(root, o) {
    const C = global.JarvisCommander, W = global.JarvisWarRoom, I = global.JarvisIntelligence, pt = o.lang === 'pt', l = (a, b) => (pt ? a : b);
    const e = (tag, cls, t) => { const n = document.createElement(tag); if (cls) n.className = cls; if (t != null) n.textContent = t; return n; };
    const button = (t, fn, cls) => { const b = e('button', cls || 'dashButton', t); b.type = 'button'; b.onclick = fn; return b; };
    const usd = n => '$' + n.toFixed(n < 0.01 ? 4 : 2);
    const NAMES = { 'claude-sonnet-5-6': 'Claude Sonnet 5.6', 'claude-opus-5-6': 'Claude Opus 5.6', 'claude-haiku-5-5': 'Claude Haiku 5.5' };
    const STATUS = { running: l('Em andamento', 'Under way'), done: l('Concluída', 'Complete'), partial: l('Concluída com ressalvas', 'Finished with reservations'),
      failed: l('Falhou', 'Failed'), cancelled: l('Cancelada', 'Cancelled'), interrupted: l('Interrompida', 'Interrupted') };
    const STEP = { plan: l('Claude está dividindo o objetivo entre os agentes…', 'Claude is dividing the goal among the agents…'),
      agent: l('Um agente está trabalhando…', 'An agent is working…'), review: l('Claude está conferindo a entrega…', 'Claude is checking the deliverable…'),
      report: l('Claude está escrevendo o relatório final…', 'Claude is writing the final report…') };
    const ERRORS = { budget: l('O limite de gasto foi atingido.', 'The spending limit was reached.'), key: l('A chave do Claude foi recusada. Confira em Settings.', 'The Claude key was refused. Check it in Settings.'),
      provider: l('A conexão com o Claude falhou.', 'The connection to Claude failed.'), refused: l('O Claude recusou este pedido.', 'Claude declined this request.'),
      plan: l('O plano veio ilegível. Tente de novo.', 'The plan could not be read. Try again.'), 'no-tasks': l('Os agentes não conseguem ajudar neste objetivo.', 'The agents cannot help with this goal.'),
      report: l('O relatório final não foi concluído. As entregas estão abaixo.', 'The final report was not completed. The deliverables are below.'),
      truncated: l('A resposta passou do tamanho máximo.', 'The answer exceeded the maximum length.'), empty: l('O agente não entregou texto.', 'The agent delivered no text.'),
      dependency: l('A entrega anterior não existe.', 'The earlier deliverable does not exist.'), cancelled: l('Você parou a missão.', 'You stopped the mission.'),
      interrupted: l('O app foi fechado durante a missão.', 'The app was closed during the mission.'), unavailable: l('Não foi possível salvar neste Mac.', 'Could not save on this Mac.') };
    const errorText = c => ERRORS[c] || l('Erro inesperado.', 'Unexpected error.');

    function card(m) {
      const box = e('div', 'cmdMission');
      box.append(e('p', 'coreJobTask', m.goal), e('p', 'dashMeta', STATUS[m.status] + ' · ' + (NAMES[m.model] || m.model) + ' · ' +
        l('gasto estimado ', 'estimated spend ') + usd(m.spent) + (m.held ? l(' + até ', ' + up to ') + usd(m.held) + l(' sem confirmação', ' unconfirmed') : '') + l(' · limite ', ' · limit ') + usd(m.budget)));
      if (m.status === 'running') { const s = e('p', 'dashMeta', STEP[m.step] || ''); s.setAttribute('role', 'status'); box.append(s, button(l('Parar missão', 'Stop mission'), o.stop)); }
      if (m.error && m.error !== 'cancelled') box.append(e('p', 'cmdWarn', errorText(m.error)));
      if (m.approach) box.append(e('p', '', m.approach));
      if (m.report) { const r = e('div', 'cmdReport'); r.innerHTML = global.JarvisMarkdown.render(m.report); box.append(r); }
      if (m.tasks.length) {
        const list = e('ol', 'cmdSteps');
        for (const t of m.tasks) {
          const state = W.STATES[t.status] || W.STATES.idle, li = e('li', 'cmdStep'), head = e('div', 'cmdStepHead');
          li.style.setProperty('--state', state[0]);
          head.append(e('strong', '', t.n + '. ' + t.agent.name), e('span', '', t.status === 'accepted' ? l('Aprovado pelo Claude', 'Approved by Claude') : t.status === 'rejected' ? l('Não aprovado', 'Not approved') : state[pt ? 1 : 2]));
          li.append(head, e('p', '', t.task));
          if (t.error) li.append(e('p', 'cmdWarn', errorText(t.error)));
          if (t.feedback) li.append(e('p', 'dashMeta', l('Claude: ', 'Claude: ') + t.feedback));
          if (t.result) {
            const d = e('details', 'dashDetails'); d.append(e('summary', '', l('Entrega', 'Deliverable') + (t.revised ? l(' (corrigida)', ' (revised)') : '')), e('pre', 'coreResult', t.result));
            if (t.sources.length) d.append(e('p', 'dashMeta', l('Páginas consultadas:', 'Pages consulted:')), ...t.sources.map(s => e('p', 'dashMeta', s.title + ' · ' + s.url)));
            li.append(d);
          }
          list.append(li);
        }
        box.append(list);
      }
      if (m.status !== 'running') box.append(button(l('Excluir missão', 'Delete mission'), () => { if (confirm(l('Excluir esta missão e as entregas dela?', 'Delete this mission and its deliverables?'))) o.remove(m.id); }));
      return box;
    }

    function composer() {
      const form = e('form', 'cmdForm'), draft = o.draft;
      if (!C.MODELS.includes(draft.model)) draft.model = o.model;
      const field = (tag, label) => { const w = e('label', 'strategyField'), i = e(tag, 'dashInput'); w.append(e('span', '', label), i); return [w, i]; };
      const [goalWrap, goal] = field('textarea', l('O que você quer que os agentes façam?', 'What should the agents do?'));
      goal.rows = 3; goal.maxLength = C.LIMITS.goal; goal.required = true; goal.value = draft.goal;
      goal.placeholder = l('Ex.: pesquisar três ideias de vídeo sobre corrida em montanha e escrever o roteiro da melhor', 'E.g. research three mountain running video ideas and write the script for the best one');
      goal.oninput = () => { draft.goal = goal.value; };
      const [modelWrap, model] = field('select', l('Modelo do Claude', 'Claude model')), [budgetWrap, budget] = field('select', l('Limite de gasto', 'Spending limit'));
      for (const id of C.MODELS) { const op = e('option', '', NAMES[id] || id); op.value = id; model.append(op); }
      model.value = draft.model;
      const note = e('p', 'dashMeta');
      const refresh = () => {
        const list = C.budgetsFor(draft.model), est = C.estimate(draft.model);
        // Default: the smallest limit above the usual cost of a full mission.
        if (!list.includes(draft.budget)) draft.budget = list.find(b => b > est.high) || list.at(-1);
        budget.replaceChildren(...list.map(b => { const op = e('option', '', usd(b)); op.value = String(b); return op; }));
        budget.value = String(draft.budget);
        note.textContent = l('Estimativa: ', 'Estimate: ') + usd(est.low) + l(' a ', ' to ') + usd(est.high) + l(' por missão. Ao chegar perto do limite, o Claude para e entrega o que já tem.', ' per mission. Near the limit, Claude stops and delivers what it has.');
      };
      model.onchange = () => { draft.model = model.value; draft.budget = 0; refresh(); };
      budget.onchange = () => { draft.budget = Number(budget.value); };
      refresh();
      const row = e('div', 'cmdRow'); row.append(modelWrap, budgetWrap);
      const submit = e('button', 'dashButton selected', l('Autorizar missão', 'Authorise mission')); submit.type = 'submit';
      submit.disabled = o.busy || !o.ready();
      form.append(goalWrap, row, note, submit);
      if (!o.ready()) form.append(e('p', 'cmdWarn', l('Conecte a chave do Claude em Settings para usar o comandante.', 'Connect your Claude key in Settings to use the commander.')));
      form.onsubmit = ev => {
        ev.preventDefault();
        const clean = C.cleanGoal(goal.value), est = C.estimate(draft.model);
        if (!clean) return o.notify(l('Descreva o objetivo em pelo menos 8 letras, sem senhas ou chaves.', 'Describe the goal in at least 8 characters, without passwords or keys.'));
        if (!confirm(l('Autorizar esta missão com ', 'Authorise this mission with ') + NAMES[draft.model] + '?\n\n' +
          l('Custo estimado: ', 'Estimated cost: ') + usd(est.low) + l(' a ', ' to ') + usd(est.high) + l('. Limite: ', '. Limit: ') + usd(draft.budget) + '.\n\n' +
          l('São várias consultas pagas à Anthropic, com o objetivo e as entregas dos agentes. As buscas vão para DuckDuckGo ou Bing. Suas notas e sua memória não são enviadas. Nada é publicado, enviado ou comprado.',
            'This makes several paid requests to Anthropic with the goal and the agents’ deliverables. Searches go to DuckDuckGo or Bing. Your notes and memory are not sent. Nothing is published, sent or bought.'))) return;
        submit.disabled = true;
        o.start({ goal: clean, model: draft.model, budget: draft.budget, lang: o.lang });
      };
      return form;
    }

    const box = e('section', 'cmdCard'), head = e('div', 'cmdHead'), title = e('div');
    title.append(e('h3', '', l('Claude no comando', 'Claude in command')), e('small', '', l('Divide o objetivo, comanda os agentes, confere cada entrega e escreve o relatório.', 'Splits the goal, commands the agents, checks each deliverable and writes the report.')));
    head.append(e('span', 'cmdMark', '✦'), title); box.append(head);
    const [latest, ...past] = o.missions, live = latest && latest.status === 'running';
    if (!live) box.append(composer());
    if (latest) box.append(card(latest));
    if (past.length) {
      const d = e('details', 'dashDetails'); d.append(e('summary', '', l('Missões anteriores · ', 'Past missions · ') + past.length));
      for (const m of past) { const one = e('details', 'dashDetails'); one.append(e('summary', '', new Date(m.created).toLocaleDateString() + ' · ' + m.goal.slice(0, 80)), card(m)); d.append(one); }
      box.append(d);
    }
    root.append(box);
  }
  global.JarvisCommanderUI = { mount };
})(typeof window !== 'undefined' ? window : globalThis);
