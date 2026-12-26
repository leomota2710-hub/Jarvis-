// The agents area: the company as a building. JARVIS on the top floor, one
// glass floor per team, and every person in it can be given an order here or
// from the chat. All state comes from the local store; nothing is simulated.
(function (global) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Company = node ? require('./company') : global.JarvisCompany;
  const NAMES = { 'claude-sonnet-5-6': 'Claude Sonnet 5.6', 'claude-opus-5-6': 'Claude Opus 5.6', 'claude-haiku-5-5': 'Claude Haiku 5.5' };
  const ERRORS = {
    budget: ['O limite de gasto da missão foi atingido.', 'The mission reached its spending limit.'],
    ceiling: ['O teto diário ou mensal de gasto com IA não tem espaço para isto.', 'The daily or monthly AI spending ceiling has no room for this.'],
    paused: ['Agentes pausados. Retome manualmente em Settings.', 'Agents paused. Resume manually under Settings.'],
    approval: ['Falta autorizar o gasto. Confirme na tela.', 'The cost needs approval. Confirm on screen.'],
    credit: ['A conta da Anthropic está sem créditos. Adicione créditos em console.anthropic.com e dê a ordem de novo.', 'The Anthropic account is out of credits. Add credits at console.anthropic.com and give the order again.'],
    rate: ['A Anthropic limitou os pedidos por agora. Tente de novo em alguns minutos.', 'Anthropic is limiting requests right now. Try again in a few minutes.'],
    overloaded: ['O Claude está fora do ar ou sobrecarregado. Tente de novo em alguns minutos.', 'Claude is down or overloaded. Try again in a few minutes.'],
    request: ['A Anthropic não aceitou o pedido do JARVIS.', 'Anthropic did not accept the request from JARVIS.'],
    internal: ['O JARVIS teve um erro interno e fechou a missão.', 'JARVIS had an internal error and closed the mission.'],
    key: ['A chave do Claude foi recusada. Confira em Settings.', 'The Claude key was refused. Check it in Settings.'],
    provider: ['A conexão com o Claude falhou.', 'The connection to Claude failed.'], refused: ['O Claude recusou este pedido.', 'Claude declined this request.'],
    plan: ['O plano veio ilegível. Tente de novo.', 'The plan could not be read. Try again.'], 'no-tasks': ['Ninguém na empresa consegue ajudar neste objetivo.', 'Nobody in the company can help with this goal.'],
    report: ['O relatório final não foi concluído. As entregas estão guardadas.', 'The final report was not completed. The deliverables are kept.'],
    truncated: ['A resposta passou do tamanho máximo.', 'The answer exceeded the maximum length.'], empty: ['O agente não entregou texto.', 'The agent delivered no text.'],
    dependency: ['A entrega anterior ainda não existe ou não foi aprovada.', 'The earlier deliverable is missing or not accepted.'], room: ['Não sobrou espaço para as tarefas desta equipe.', 'There was no room left for this team’s tasks.'],
    reference: ['Falta o vídeo: mande o link, escolha o arquivo ou cole a transcrição.', 'The video is missing: send the link, choose the file or paste the transcript.'],
    interrupted: ['O app foi fechado durante a missão.', 'The app was closed during the mission.'], cancelled: ['Você parou a missão.', 'You stopped the mission.'],
    unavailable: ['Indisponível. Confira a chave do Claude e a gravação de memória em Settings.', 'Unavailable. Check the Claude key and memory writing in Settings.'],
    invalid: ['Confira o texto. Senhas e chaves não são aceitas.', 'Check the text. Passwords and keys are not accepted.'], duplicate: ['Já existe um igual.', 'There is already one like it.'],
    limit: ['O limite de registros foi atingido. Exclua alguns antigos.', 'The record limit was reached. Delete some old ones.'], busy: ['Aguarde o trabalho atual terminar.', 'Wait for the current work to finish.'],
    'active-jobs': ['Este agente ainda tem tarefas abertas.', 'This agent still has open tasks.'], 'referenced-or-running': ['Em andamento, ou usada por outra tarefa.', 'Running, or used by another task.']
  };
  const errorText = (code, lang) => (ERRORS[code] || ['Não foi possível concluir.', 'It could not be completed.'])[lang === 'pt' ? 0 : 1];

  // Who is working right now, read from the saved mission.
  function live(missions) {
    const m = missions.find(x => x.status === 'running');
    if (!m) return { mission: null, at: '', person: '' };
    const t = m.tasks.find(x => x.status === 'running') || (m.step === 'review' && m.tasks.find(x => x.status === 'review' && !x.finished)) || null;
    const team = t ? (Company.teamOf(t.agent) || {}).id || 'custom' : '';
    if (m.step === 'team') return { mission: m, at: m.lead, person: 'team:' + m.lead };
    if (m.step === 'agent' && t) return { mission: m, at: team, person: t.agent.id };
    if (m.step === 'review' && t && t.team) return { mission: m, at: t.team, person: 'team:' + t.team };
    return { mission: m, at: '', person: '' };
  }

  // o: {lang, tab, mission: id to open, unseen(id), onOpen(id), order:{to,goal,force}, ready(), model(), ceo, give(p), startQueued(id), stop(), call(action,p), providers(), run(id,choice,onStart)}
  function mount(root, o) {
    const C = global.JarvisCommander, Core = global.JarvisAgentCore, W = global.JarvisWarRoom, pt = o.lang === 'pt', l = (a, b) => (pt ? a : b);
    const e = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const button = (text, fn, cls) => { const b = e('button', 'hqBtn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.onclick = fn; return b; };
    const field = (tag, label, value, max) => { const w = e('label', 'hqField'), i = e(tag, 'hqInput'); if (max) i.maxLength = max; if (value != null) i.value = value; w.append(e('span', '', label), i); return [w, i]; };
    const choose = (label, list, value) => { const [w, i] = field('select', label); for (const [v, t] of list) { const op = e('option', '', t); op.value = v; i.append(op); } i.value = value; return [w, i]; };
    const usd = n => 'US$ ' + n.toLocaleString(pt ? 'pt-BR' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const when = s => new Date(s).toLocaleString(pt ? 'pt-BR' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const say = (text, bad) => { status.textContent = text; status.classList.toggle('bad', !!bad); };
    const markdown = text => { const d = e('div', 'hqText'); d.innerHTML = global.JarvisMarkdown.render(text); return d; };
    const STATUS = { queued: l('Na fila', 'Queued'), running: l('Em andamento', 'Under way'), done: l('Concluída', 'Complete'), partial: l('Com ressalvas', 'With reservations'), question: l('Precisa de você', 'Needs you'),
      failed: l('Falhou', 'Failed'), cancelled: l('Parada', 'Stopped'), interrupted: l('Interrompida', 'Interrupted') };

    let data = { agents: [], jobs: [], missions: [] }, card = null, tab = o.tab || 'hq', chosen = (o.order && o.order.to) || '', poll = 0, gen = 0, busy = false, stamp = '', later = false;
    const drafts = {}, opened = new Set(), terms = { model: '', budget: 0 };
    if (o.order) { drafts['order:' + chosen] = o.order.goal; drafts.video = o.order.file || null; }
    let force = !!(o.order && o.order.force), reveal = o.mission || '';
    if (reveal) { tab = 'missions'; opened.add(reveal); }

    const top = e('div', 'hqTop'), count = e('p', 'hqCount'), tabs = e('div', 'hqTabs'), band = e('div', 'hqBand'), status = e('p', 'hqStatus'), view = e('div', 'hqView');
    top.append(count, tabs);
    status.setAttribute('role', 'status'); tabs.setAttribute('role', 'tablist'); band.hidden = true;
    root.append(top, band, status, view);
    const TABS = [['hq', l('Sede', 'Headquarters')], ['missions', l('Entregas', 'Deliveries')], ['card', l('Ficha', 'Company card')], ['people', l('Equipe', 'People')]];
    const tabButtons = TABS.map(([id, text]) => { const b = button(text, () => go(id), 'tab'); b.setAttribute('role', 'tab'); tabs.append(b); return [id, b]; });
    function go(id) { tab = id; say(''); paint(); }

    async function load() {
      clearTimeout(poll);
      const n = ++gen, [r, c] = await Promise.all([o.call('core-list'), o.call('company-get')]);
      if (!root.isConnected || n !== gen) return;
      if (!r.ok || !c.ok) { view.replaceChildren(e('p', 'hqEmpty', l('A memória local não abriu.', 'Local memory did not open.')), button(l('Tentar de novo', 'Try again'), load)); return; }
      data = r; card = c;
      const next = JSON.stringify([r.agents.map(a => [a.id, a.name]), r.jobs.map(j => [j.id, j.status, j.cost]), r.missions.map(m => [m.id, m.status, m.step, m.lead, m.spent, m.tasks.map(t => t.status)]), c.items, c.settings, c.spent, c.dailySpent]);
      if (next !== stamp) { stamp = next; paint(true); }
      if ([...r.jobs, ...r.missions].some(x => x.status === 'running')) poll = setTimeout(tick, 1500);
    }
    function tick() {
      if (!root.isConnected) return;
      const hidden = document.hidden || root.closest('#panelView')?.hidden;
      if (hidden) { poll = setTimeout(tick, 2500); return; }
      void load();
    }
    async function act(action, p, done) {
      if (busy) return { ok: false }; busy = true;
      try {
        const r = await o.call(action, p); if (!root.isConnected) return r;
        say(r.ok ? done || '' : errorText(r.error, o.lang), !r.ok); busy = false;
        if (r.ok) { stamp = ''; await load(); } return r;
      } finally { busy = false; }
    }
    const typing = () => { const a = document.activeElement; return a && view.contains(a) && /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName); };
    // New data never repaints a field he is writing in; it waits for the blur.
    view.addEventListener('focusout', () => setTimeout(() => { if (later && !typing() && root.isConnected) { later = false; paint(); } }, 150));
    function paint(fromPoll) {
      const now = live(data.missions), specialists = data.agents.filter(a => a.id !== 'chief').length;
      count.textContent = specialists + l(' especialistas, ', ' specialists, ') + Company.TEAMS.length + l(' diretores. ', ' directors. ') + (now.mission ? l('Missão em andamento.', 'Mission under way.') : l('Todos à espera de uma ordem.', 'Everyone is waiting for an order.'));
      for (const [id, b] of tabButtons) { b.classList.toggle('on', id === tab); b.setAttribute('aria-selected', String(id === tab)); }
      countNew();
      paintBand(now);
      if (fromPoll && typing()) { later = true; if (tab === 'hq') light(now); return; }
      const keep = view.scrollTop;
      view.replaceChildren(); view.className = 'hqView v-' + tab; view.dataset.lang = pt ? 'pt' : 'en';
      ({ hq: paintHQ, missions: paintMissions, card: paintCard, people: paintPeople })[tab](now);
      view.scrollTop = keep;
      const target = reveal && tab === 'missions' && view.querySelector('[data-mission="' + reveal + '"]');
      if (target) { reveal = ''; target.scrollIntoView({ block: 'start' }); target.querySelector('summary').focus({ preventScroll: true }); }
    }

    // ---- The mission under way, visible from every tab ----
    function paintBand(now) {
      const m = now.mission; band.hidden = !m; if (!m) return;
      const who = now.person ? Company.label(now.person, data.agents, o.lang) : 'JARVIS';
      const doing = { plan: l(' está dividindo o trabalho', ' is dividing the work'), team: l(' está planejando com a equipe', ' is planning with the team'), agent: l(' está trabalhando', ' is working'), review: l(' está conferindo a entrega', ' is checking the deliverable'), report: l(' está escrevendo o relatório', ' is writing the report') }[m.step] || '';
      const text = e('div', 'hqBandText'); text.append(e('strong', '', who + doing), e('p', '', m.goal));
      const steps = e('div', 'hqDots'); steps.setAttribute('aria-label', m.tasks.filter(t => t.finished).length + '/' + m.tasks.length);
      for (const t of m.tasks) { const d = e('i', t.status); d.title = t.agent.name; steps.append(d); }
      band.replaceChildren(text, steps, e('span', 'hqMoney', usd(m.spent + m.held) + l(' de ', ' of ') + usd(m.budget)), button(l('Parar', 'Stop'), () => { o.stop(); say(l('Missão parada e agentes pausados. Para novas ordens, retome em Settings.', 'Mission stopped and agents paused. For new orders, resume in Settings.')); }));
    }

    // ---- The building ----
    const SVG = 'http://www.w3.org/2000/svg';
    const svg = (tag, attrs, ...kids) => { const n = document.createElementNS(SVG, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n; };
    function bust(mark, lead) {
      const t = svg('text', { x: 24, y: 47, 'text-anchor': 'middle' }); t.textContent = mark;
      const s = svg('svg', { viewBox: '0 0 48 56', 'aria-hidden': 'true' }, svg('path', { class: 'body', d: 'M4 55C4 39 11 30 24 30s20 9 20 25z' }), svg('circle', { class: 'body', cx: 24, cy: 16, r: 10 }),
        svg('path', { class: 'scan', d: 'M15 13h18M14.5 17h19M16 21h16M9 40h30M6 44h36M5 48h38M4 52h40' }));
      if (lead) s.append(svg('path', { class: 'collar', d: 'M16 32l8 8 8-8' }));
      s.append(t); return s;
    }
    const label = name => { const n = e('span', 'hqName'); n.append(e('span', '', name)); return n; };
    function person(id, name, mark, role, cls) {
      const b = e('button', 'hqPerson' + (cls ? ' ' + cls : '')); b.type = 'button'; b.dataset.id = id;
      b.append(bust(mark, cls === 'lead'), label(name)); b.title = role;
      b.onclick = () => { chosen = id; force = false; for (const p of view.querySelectorAll('.hqPerson,.hqCore')) p.classList.toggle('chosen', p.dataset.id === chosen); paintDesk(); };
      if (chosen === id) b.classList.add('chosen');
      return b;
    }
    function recentStates() {
      const day = Date.now() - 86400000, m = data.missions.filter(x => x.status !== 'queued' && (!x.finished || Date.parse(x.finished) > day)).slice(0, 1), map = new Map();
      for (const j of data.jobs) if (['running', 'review', 'queued'].includes(j.status)) map.set(j.agent.id, j.status);
      for (const x of m) for (const t of x.tasks) map.set(t.agent.id, t.status);
      return map;
    }
    let desk = null;
    function paintHQ(now) {
      const tower = e('div', 'hqTower'), roof = e('div', 'hqRoof'), core = e('button', 'hqCore');
      core.type = 'button'; core.dataset.id = ''; if (chosen === '') core.classList.add('chosen');
      core.append(svg('svg', { viewBox: '-60 -60 120 120', 'aria-hidden': 'true' }, svg('circle', { class: 'r1', r: 54 }), svg('circle', { class: 'r2', r: 43 }), svg('circle', { class: 'r3', r: 31 }), svg('circle', { class: 'heart', r: 15 })));
      const own = e('span', 'hqCoreName'); own.append(e('strong', '', 'JARVIS'), e('small', '', l('Comanda a empresa', 'Runs the company'))); core.append(own);
      core.onclick = () => { chosen = ''; force = false; paint(); };
      const ceo = e('div', 'hqCeo'); ceo.append(e('strong', '', o.ceo && o.ceo !== 'User' ? o.ceo : l('Você', 'You')), e('small', '', 'CEO'));
      roof.append(ceo, core); tower.append(roof, e('div', 'hqShaft'));
      const floor = (id, name, people, wide) => {
        const f = e('section', 'hqFloor' + (wide ? ' wide' : '') + (id === 'custom' ? ' crew' : '')); f.dataset.team = id; f.setAttribute('aria-label', name);
        const h = e('div', 'hqFloorName'); h.append(e('strong', '', name), e('small', ''));
        const pads = e('div', 'hqPads'); pads.append(...people); f.append(pads, h); tower.append(f);
      };
      for (const t of Company.TEAMS) {
        const people = t.members.map(id => data.agents.find(a => a.id === id && a.builtin)).filter(Boolean).map(a => { const i = W.identity(a); return person(a.id, a.name, i.mark, i[pt ? 'pt' : 'en']); });
        // The big team fills a storey, its director in the middle, in front of the lift.
        const wide = people.length > 4; people.splice(wide ? Math.floor(people.length / 2) : 0, 0, person('team:' + t.id, l('Diretor', 'Director'), '✦', t.lead[pt ? 'pt' : 'en'], 'lead'));
        floor(t.id, pt ? t.pt : t.en, people, wide);
      }
      const hired = data.agents.filter(a => a.id !== 'chief' && !Company.teamOf(a));
      const hire = person('hire', l('Contratar', 'Hire'), '+', l('Criar um agente seu', 'Create an agent of your own'), 'vacant'); hire.onclick = () => go('people');
      floor('custom', l('Seus agentes', 'Your agents'), [...hired.map(a => person(a.id, a.name, W.identity(a).mark, a.mission)), hire], hired.length > 3);
      desk = e('aside', 'hqDesk'); view.append(tower, desk); paintDesk(); light(now);
    }
    // Only classes change here, so a poll never rebuilds the building.
    function light(now) {
      const tower = view.querySelector('.hqTower'); if (!tower) return;
      const states = recentStates(), STATE = ['running', 'review', 'queued', 'accepted', 'rejected', 'failed'];
      tower.classList.toggle('busy', !!now.mission);
      tower.querySelector('.hqCore').classList.toggle('running', !!now.mission && !now.person);
      for (const p of tower.querySelectorAll('.hqPerson')) { const s = now.person === p.dataset.id ? 'running' : states.get(p.dataset.id) === 'running' && now.mission ? '' : states.get(p.dataset.id); for (const x of STATE) p.classList.toggle(x, x === s); }
      let target = null;
      for (const f of tower.querySelectorAll('.hqFloor')) {
        const on = !!now.mission && now.at === f.dataset.team; f.classList.toggle('on', on); if (on) target = f;
        f.querySelector('small').textContent = on ? l('Trabalhando', 'Working') : '';
      }
      const shaft = tower.querySelector('.hqShaft'); shaft.classList.toggle('on', !!target);
      if (target) shaft.style.setProperty('--to', Math.max(0, target.offsetTop + target.offsetHeight / 2 - shaft.offsetTop) + 'px');
    }

    // ---- The desk: whoever he picked, and the order for them ----
    function paintDesk() {
      const box = desk, t = chosen.startsWith('team:') ? Company.team(chosen.slice(5)) : null, a = chosen && !t ? data.agents.find(x => x.id === chosen) : null;
      if (chosen && !t && !a) chosen = '';
      const name = Company.label(chosen, data.agents, o.lang), boss = a && Company.teamOf(a);
      box.replaceChildren(e('h4', '', name));
      box.append(e('p', 'hqRole', t ? l('Planeja, distribui e confere o trabalho da equipe. Responde ao JARVIS.', 'Plans, assigns and checks the team’s work. Reports to JARVIS.')
        : a ? a.mission + ' ' + (boss ? l('Responde ao ', 'Reports to the ') + boss.lead[pt ? 'pt' : 'en'] + '.' : l('Responde ao JARVIS.', 'Reports to JARVIS.'))
        : l('Divide a sua ordem entre os diretores, confere tudo e traz um só relatório.', 'Splits your order among the directors, checks everything and brings one report.')));
      if (a) box.append(e('p', 'hqTool', C.needsReference(a) ? l('Lê a referência que você manda, pesquisa na web e escreve. O vídeo não é baixado do site.', 'Reads the reference you send, searches the web and writes. The video is not downloaded from the site.') : C.canSearch(a) ? l('Pesquisa na web e escreve.', 'Searches the web and writes.') : l('Escreve. Não acessa contas, arquivos nem a web.', 'Writes. No access to accounts, files or the web.')));
      box.append(orderForm(chosen, name));
      const call = e('p', 'hqCall'); call.append(l('No chat: ', 'In the chat: '), e('q', '', (chosen ? name : l('Empresa', 'Company')) + ': ' + l('sua ordem', 'your order'))); box.append(call);
      const done = data.missions.filter(m => m.finished && (t ? m.to === chosen || m.teams.some(x => x.id === t.id) : a ? m.tasks.some(x => x.agent.id === a.id && x.result) : m.report)).slice(0, 3);
      if (done.length) {
        box.append(e('h5', '', l('Últimas entregas', 'Latest deliveries')));
        for (const m of done) box.append(button(m.goal, () => { opened.add(m.id); go('missions'); view.querySelector('[data-mission="' + m.id + '"]')?.scrollIntoView({ block: 'start' }); }, 'row'));
      }
      if (a && !a.builtin) box.append(button(l('Excluir agente', 'Delete agent'), () => removeAgent(a), 'quiet'));
    }
    function orderForm(to, name) {
      const form = e('form', 'hqOrder'), key = 'order:' + to, [w, goal] = field('textarea', l('Ordem para ', 'Order for ') + name, drafts[key] || '', C.LIMITS.goal);
      const watch = C.needsReference(data.agents.find(a => a.id === to));
      goal.rows = 4; goal.required = !watch; goal.placeholder = watch ? l('Cole o link do vídeo e diga o que quer saber.', 'Paste the link of the video and say what you want to know.') : l('O que você quer pronto?', 'What do you want done?');
      goal.oninput = () => { drafts[key] = goal.value; };
      goal.onkeydown = ev => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); form.requestSubmit(); } };
      const model = () => terms.model || o.model(), left = card.left, fits = () => C.budgetsFor(model()).filter(b => left === null || b <= left);
      // Nothing fits the ceiling: he may still order it, but the question says so.
      const over = () => !fits().length, options = () => over() ? C.budgetsFor(model()) : fits();
      const budget = () => options().includes(terms.budget) ? terms.budget : C.defaultBudget(model(), to, over() ? null : left);
      const cost = e('p', 'hqCost'), more = e('details', 'hqMore');
      const [mw, ms] = choose(l('Modelo', 'Model'), C.MODELS.map(id => [id, NAMES[id] || id]), model()), [bw, bs] = choose(l('Limite desta missão', 'Limit for this mission'), [], '');
      const send = e('button', 'hqBtn main', l('Dar ordem', 'Give the order')); send.type = 'submit';
      const refresh = () => {
        const est = C.estimate(model(), to), b = budget();
        bs.replaceChildren(...options().map(x => { const op = e('option', '', usd(x)); op.value = String(x); return op; })); bs.value = String(b);
        cost.textContent = (over() ? errorText('ceiling', o.lang) + ' ' + l('Só começa com a sua autorização. ', 'It only starts with your approval. ') : '') + l('Estimativa de ', 'Estimated ') + usd(est.low) + l(' a ', ' to ') + usd(est.high) + l('. Limite: ', '. Limit: ') + usd(b) + '.';
        send.disabled = !b || !o.ready();
      };
      ms.onchange = () => { terms.model = ms.value; terms.budget = 0; refresh(); }; bs.onchange = () => { terms.budget = Number(bs.value); refresh(); };
      more.append(e('summary', '', l('Modelo e limite', 'Model and limit')), mw, bw);
      form.append(w);
      if (watch) {
        const name = () => drafts.video ? l('Vídeo escolhido: ', 'Chosen video: ') + drafts.video.name : l('Escolher o arquivo do vídeo', 'Choose the video file');
        const pick = button(name(), () => o.pickVideo(file => { drafts.video = file; pick.textContent = name(); }));
        const [tw, said] = field('textarea', l('Ou cole a transcrição', 'Or paste the transcript'), drafts.transcript || '', global.JarvisReference.LIMITS.speech);
        said.rows = 2; said.oninput = () => { drafts.transcript = said.value; };
        form.append(pick, tw, e('p', 'hqNote', l('Do Instagram e do TikTok o link costuma mostrar só a legenda: prefira o arquivo, de até 8 minutos. Imagens paradas vão para a Anthropic e o áudio para a OpenAI.', 'On Instagram and TikTok a link usually shows only the caption: prefer the file, up to 8 minutes. Still pictures go to Anthropic and the audio to OpenAI.')));
      }
      form.append(cost, more, send); refresh();
      if (!o.ready()) form.append(e('p', 'hqWarn', errorText('unavailable', o.lang)));
      form.onsubmit = async ev => {
        ev.preventDefault();
        const clean = watch ? goal.value.trim() || (drafts.video || drafts.transcript ? l('Analisar a referência', 'Analyse the reference') : '') : C.cleanGoal(goal.value), est = C.estimate(model(), to), b = budget();
        if (!clean && watch) return say(global.JarvisReference.missingLine(null, o.lang), true);
        if (!clean) return say(l('Descreva a ordem em pelo menos 8 letras, sem senhas ou chaves.', 'Describe the order in at least 8 characters, without passwords or keys.'), true);
        // Inside the monthly ceiling he set, his order is the authorisation.
        const above = over(), ask = above || !(card.settings.ceiling > 0);
        if (ask && !confirm((above ? l('ACIMA DO TETO: restam ', 'ABOVE THE CEILING: ') + usd(left) + l('.\n\n', ' left.\n\n') : '') + l('Autorizar esta missão com ', 'Authorise this mission with ') + (NAMES[model()] || model()) + '?\n\n' + l('Custo estimado: ', 'Estimated cost: ') + usd(est.low) + l(' a ', ' to ') + usd(est.high) + l('. Limite: ', '. Limit: ') + usd(b) + '.\n\n' + privacy())) return;
        send.disabled = true;
        const r = await o.give({ to, goal: clean, model: model(), budget: b, lang: o.lang, force, confirmed: ask, over: above, ...(watch ? { file: drafts.video, transcript: drafts.transcript, onRead: () => say(l('Lendo o vídeo. Pode levar um minuto.', 'Reading the video. It may take a minute.')) } : {}) });
        if (!root.isConnected) return;
        if (r.ok && watch) { drafts.video = null; drafts.transcript = ''; }
        if (r.ok) { drafts[key] = ''; goal.value = ''; force = false; goal.blur(); }
        say(r.ok ? (r.mission.status === 'queued' ? card.settings.ceiling > 0 ? l('Na fila. Começa quando a missão atual terminar.', 'Queued. It starts when the current mission ends.') : l('Na fila. Autorize o início em Entregas.', 'Queued. Authorize the start under Deliveries.') : l('Ordem dada. Pode fechar esta tela: um aviso aparece quando o resultado estiver pronto.', 'Order given. You may close this screen: a notice appears when the result is ready.')) : r.missing || errorText(r.error, o.lang), !r.ok);
        send.disabled = false; await load();
      };
      return form;
    }
    const privacy = () => l('São consultas pagas à Anthropic com a sua ordem e as entregas dos agentes', 'These are paid requests to Anthropic with your order and the agents’ deliverables') +
      (card.settings.enabled ? l(', mais a Ficha da empresa e o manual do canal', ', plus the company card and the channel manual') : '') +
      (card.settings.enabled && card.settings.projects ? l(', com seus projetos e treinos', ', with your projects and training') : '') + l('. As buscas passam por um filtro de dados pessoais e vão para DuckDuckGo ou Bing. Nada é publicado, enviado ou comprado.', '. Searches pass a personal data filter and go to DuckDuckGo or Bing. Nothing is published, sent or bought.');
    function removeAgent(a) { if (confirm(l('Excluir este agente? As entregas dele ficam guardadas.', 'Delete this agent? Its deliveries are kept.'))) { if (chosen === a.id) chosen = ''; void act('core-agent-remove', { id: a.id }, l('Agente excluído.', 'Agent deleted.')); } }

    // ---- Missions ----
    function fold(key, summary, cls) { const d = e('details', cls || 'hqFold'); d.open = opened.has(key); d.append(e('summary', '', summary)); d.ontoggle = () => { d.open ? opened.add(key) : opened.delete(key); }; return d; }
    function paintMissions() {
      const queue = data.missions.filter(m => m.status === 'queued').reverse(), rest = data.missions.filter(m => m.status !== 'queued');
      if (!data.missions.length) view.append(e('p', 'hqEmpty', l('Nenhuma entrega ainda. Escolha alguém na Sede ou escreva no chat, por exemplo: “Scout: quem fala de filosofia no Instagram?”', 'No deliveries yet. Pick someone at Headquarters or write in the chat, for example: “Scout: who talks about philosophy on Instagram?”')));
      if (queue.length) {
        view.append(e('h4', '', l('Na fila', 'Queued')));
        for (const m of queue) { const row = e('div', 'hqQueued'); row.append(e('strong', '', Company.label(m.to, data.agents, o.lang)), e('p', '', m.goal), button(l('Começar', 'Start'), async () => { const r = await o.startQueued(m.id); say(r.ok ? '' : errorText(r.error, o.lang), !r.ok); await load(); }), button(l('Tirar da fila', 'Remove'), () => act('core-mission-remove', { id: m.id }), 'quiet')); view.append(row); }
      }
      if (rest.length && queue.length) view.append(e('h4', '', l('Entregas', 'Deliveries')));
      for (const m of rest) view.append(missionCard(m));
      view.append(singleTasks());
    }
    const plain = t => t.replace(/[#*_`>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
    function countNew() { const n = data.missions.filter(isNew).length; tabButtons[1][1].textContent = TABS[1][1] + (n ? ' (' + n + ')' : ''); }
    const isNew = m => !!(o.unseen && o.unseen(m));
    const seen = (m, d) => { if (!isNew(m)) return; o.onOpen(m); d.querySelector('.hqNew')?.remove(); countNew(); };
    function missionCard(m) {
      const d = e('details', 'hqMission ' + m.status); d.dataset.mission = m.id; d.open = opened.has(m.id);
      d.ontoggle = () => { d.open ? opened.add(m.id) : opened.delete(m.id); if (d.open && d.children.length === 1) fill(); if (d.open) seen(m, d); };
      const s = e('summary'), text = e('span', 'hqGoal'); text.append(e('strong', '', m.goal), e('small', '', Company.label(m.to, data.agents, o.lang) + ' · ' + when(m.created) + ' · ' + usd(m.spent) + (m.held ? l(' + até ', ' + up to ') + usd(m.held) + l(' sem confirmação', ' unconfirmed') : '')));
      const taste = m.report || m.objection;
      if (taste) text.append(e('span', 'hqTaste', plain(taste)));
      else if (m.error && m.error !== 'cancelled') text.append(e('span', 'hqTaste', errorText(m.error, o.lang)));
      if (isNew(m)) s.append(text, e('span', 'hqNew', l('Novo', 'New')), e('span', 'hqState', STATUS[m.status])); else s.append(text, e('span', 'hqState', STATUS[m.status]));
      s.append(e('span', 'hqBtn hqOpen')); d.append(s);
      const fill = () => {
        if (m.error && m.error !== 'cancelled') { d.append(e('p', 'hqWarn', errorText(m.error, o.lang))); if (m.errorDetail) d.append(e('p', 'hqNote', l('Resposta da Anthropic: ', 'Anthropic said: ') + m.errorDetail)); }
        if (m.reference && m.reference.url) d.append(e('p', 'hqNote', l('Referência: ', 'Reference: ') + (m.reference.title ? m.reference.title + ' · ' : '') + m.reference.url));
        if (m.approach) d.append(e('p', 'hqApproach', m.approach));
        if (m.status === 'question') {
          d.append(markdown(m.objection + (m.betterGoal ? '\n\n**' + l('Sugestão:', 'Suggestion:') + '** ' + m.betterGoal : '')));
          const bar = e('div', 'hqBar'), use = goal => { chosen = m.to; drafts['order:' + m.to] = goal; force = true; tab = 'hq'; paint(); view.querySelector('.hqOrder textarea')?.focus(); };
          if (m.betterGoal) bar.append(button(l('Usar a sugestão', 'Use the suggestion'), () => use(m.betterGoal), 'main'));
          bar.append(button(l('Fazer do meu jeito', 'Do it my way'), () => use(m.goal))); d.append(bar);
        }
        if (m.report) d.append(markdown(m.report));
        if (m.teams.some(t => t.error)) for (const t of m.teams.filter(x => x.error)) d.append(e('p', 'hqWarn', Company.label('team:' + t.id, data.agents, o.lang) + ': ' + errorText(t.error, o.lang)));
        if (m.tasks.length) {
          const steps = fold('steps:' + m.id, l('Como a equipe trabalhou', 'How the team worked'));
          if (m.status === 'running' || !m.report) steps.open = true;
          for (const t of m.tasks) steps.append(step(t, m.id)); d.append(steps);
        }
        if (m.status === 'running') return;
        const bar = e('div', 'hqBar');
        if (m.report) {
          bar.append(button(l('Copiar', 'Copy'), async () => { try { await navigator.clipboard.writeText(m.report); say(l('Copiado.', 'Copied.')); } catch { say(l('Não foi possível copiar.', 'Could not copy.'), true); } }));
          const f = e('form', 'hqLesson'), key = 'lesson:' + m.id, [w, i] = field('input', l('O que você mudaria? A equipe lembra na próxima.', 'What would you change? The team remembers it next time.'), drafts[key] || '', Company.LIMITS.item);
          i.oninput = () => { drafts[key] = i.value; }; i.required = true; const ok = e('button', 'hqBtn', l('Ensinar', 'Teach')); ok.type = 'submit';
          f.onsubmit = async ev => { ev.preventDefault(); const r = await act('company-item-save', { kind: 'rule', scope: 'all', text: i.value }, card.settings.enabled ? l('Guardado na Ficha. Vale a partir da próxima missão.', 'Saved to the card. It applies from the next mission.') : l('Guardado, mas a Ficha está desligada: ligue-a para a equipe ler.', 'Saved, but the card is off: turn it on so the team reads it.')); if (r.ok) drafts[key] = ''; };
          f.append(w, ok); d.append(f);
        }
        bar.append(button(l('Excluir missão', 'Delete mission'), () => { if (confirm(l('Excluir esta missão e as entregas dela?', 'Delete this mission and its deliverables?'))) void act('core-mission-remove', { id: m.id }); }, 'quiet')); d.append(bar);
      };
      if (d.open) fill();
      return d;
    }
    function step(t, id) {
      const STEP = { queued: l('Na fila', 'Queued'), running: l('Trabalhando', 'Working'), review: l('Sem aprovação', 'Not reviewed'), accepted: l('Aprovado', 'Approved'), rejected: l('Não aprovado', 'Not approved'), failed: l('Falhou', 'Failed'), cancelled: l('Cancelado', 'Cancelled'), interrupted: l('Interrompido', 'Interrupted') };
      const box = e('div', 'hqStep ' + t.status), h = e('div'); h.append(e('strong', '', t.agent.name), e('span', 'hqState', STEP[t.status] || t.status)); box.append(h, e('p', '', t.task));
      if (t.error) box.append(e('p', 'hqWarn', errorText(t.error, o.lang)));
      if (t.feedback) box.append(e('p', 'hqNote', (t.team ? Company.label('team:' + t.team, data.agents, o.lang) : 'JARVIS') + ': ' + t.feedback));
      if (t.result) {
        const d = fold(id + ':' + t.n, l('Entrega', 'Deliverable') + (t.revised ? l(', corrigida', ', revised') : '')); d.append(markdown(t.result));
        if (t.sources.length) d.append(e('p', 'hqNote', l('Páginas abertas:', 'Pages opened:')), ...t.sources.map(s => e('p', 'hqNote', s.title + ' · ' + s.url)));
        box.append(d);
      }
      return box;
    }

    // ---- Single tasks: one agent, any connected brain, each run approved by hand ----
    function singleTasks() {
      const box = fold('single', l('Tarefas avulsas, com qualquer cérebro', 'Single tasks, with any brain') + (data.jobs.length ? ' · ' + data.jobs.length : ''));
      box.append(e('p', 'hqNote', l('Uma tarefa por vez, sem ferramentas. Dentro do teto mensal, o botão já executa; sem teto, há uma confirmação.', 'One task at a time, without tools. Inside the monthly ceiling the button runs it; without one, it asks first.')));
      const f = e('form', 'hqGrid'), [aw, agent] = choose(l('Agente', 'Agent'), data.agents.filter(a => !C.needsReference(a)).map(a => [a.id, a.name]), drafts.jobAgent || data.agents[0].id), accepted = data.jobs.filter(j => j.status === 'accepted');
      const [pw, parent] = choose(l('Usar entrega aprovada', 'Use an accepted deliverable'), [['', l('Nenhuma', 'None')], ...accepted.map(j => [j.id, j.agent.name + ' · ' + j.task.slice(0, 80)])], ''), [tw, task] = field('textarea', l('Tarefa', 'Task'), drafts.job || '', 600);
      task.required = true; task.rows = 2; tw.classList.add('wide'); task.oninput = () => { drafts.job = task.value; }; agent.onchange = () => { drafts.jobAgent = agent.value; };
      const add = e('button', 'hqBtn', l('Adicionar', 'Add')); add.type = 'submit'; f.append(aw, pw, tw, add);
      f.onsubmit = async ev => { ev.preventDefault(); const r = await act('core-job-create', { agentId: agent.value, task: task.value, parentId: parent.value, lang: o.lang }, l('Tarefa na fila. Nenhuma consulta paga ainda.', 'Task queued. No paid request yet.')); if (r.ok) drafts.job = ''; };
      box.append(f); for (const j of data.jobs) box.append(jobCard(j)); return box;
    }
    function jobCard(j) {
      const NAME = { queued: l('Na fila', 'Queued'), running: l('Executando', 'Running'), review: l('A revisar', 'Review'), accepted: l('Aprovado', 'Accepted'), failed: l('Falhou', 'Failed'), interrupted: l('Interrompido', 'Interrupted'), cancelled: l('Cancelado', 'Cancelled'), rejected: l('Rejeitado', 'Rejected') };
      const box = e('div', 'hqStep ' + j.status), h = e('div'), bar = e('div', 'hqBar'); h.append(e('strong', '', j.agent.name), e('span', 'hqState', NAME[j.status])); box.append(h, e('p', '', j.task));
      const prior = data.jobs.find(x => x.id === j.parentId);
      if (prior) { const d = fold('in:' + j.id, l('Entrega usada: ', 'Deliverable used: ') + prior.agent.name); d.append(markdown(Core.dependencyText(prior))); box.append(d); }
      if (j.provider) box.append(e('p', 'hqNote', j.provider + ' · ' + j.model + ' · ' + (typeof j.cost === 'number' ? global.JarvisIntelligence.formatCost(j.cost) : l('custo não confirmado', 'cost unconfirmed'))));
      if (j.result) { const d = fold('out:' + j.id, l('Entrega', 'Deliverable')); if (j.status === 'review') d.open = true; d.append(markdown(j.result)); box.append(d); }
      if (j.error) box.append(e('p', 'hqWarn', errorText(j.error, o.lang)));
      if (j.status === 'queued') {
        const providers = o.providers(), [w, p] = choose(l('Cérebro', 'Brain'), providers.map(v => [v.provider, v.label + ' · ' + v.model]), providers[0] && providers[0].provider);
        const run = button(l('Executar', 'Run'), async () => {
          const pick = providers.find(v => v.provider === p.value); if (busy || !pick) return;
          const cap = pick.provider === 'anthropic' ? global.JarvisBrain.claudeMaxTokens(Core.MAX_OUTPUT) : Core.MAX_OUTPUT, guess = Core.estimateReserve(pick.model, pick.provider, Core.prompt(j, prior));
          const fits = card.settings.ceiling > 0 && guess !== null && guess <= card.left;
          if (!fits && !confirm(l('Autorizar uma consulta paga a ', 'Authorise one paid request to ') + pick.label + ' / ' + pick.model + '?\n\n' + l('Estimativa, não teto: ', 'Estimate, not a ceiling: ') + global.JarvisIntelligence.formatCost(guess) + '. ' + l('Até ' + cap + ' tokens de saída. Vão a tarefa, a missão do agente e a entrega anterior escolhida. A Ficha e as suas notas não são enviadas.', 'Up to ' + cap + ' output tokens. The task, the agent’s mission and the chosen earlier deliverable are sent. The company card and your notes are not.'))) return;
          busy = true; run.disabled = true;
          try { const r = await o.run(j.id, pick, () => { say(l('Agente trabalhando…', 'Agent working…')); void load(); }); if (root.isConnected) say(r.ok ? l('Terminou. Confira a entrega.', 'Finished. Check the deliverable.') : errorText(r.error, o.lang), !r.ok); }
          finally { busy = false; if (root.isConnected) { stamp = ''; await load(); } }
        }, 'main');
        run.disabled = !providers.length || busy || [...data.jobs, ...data.missions].some(x => x.status === 'running');
        if (!providers.length) box.append(e('p', 'hqWarn', l('Conecte um cérebro em Settings.', 'Connect a brain in Settings.')));
        bar.append(w, run, button(l('Cancelar', 'Cancel'), () => act('core-cancel', { id: j.id }), 'quiet'));
      }
      if (j.status === 'review') bar.append(button(l('Aprovar', 'Accept'), () => act('core-review', { id: j.id, accept: true }), 'main'), button(l('Rejeitar', 'Reject'), () => act('core-review', { id: j.id, accept: false })));
      if (j.status !== 'running') bar.append(button(l('Excluir', 'Delete'), () => { if (confirm(l('Excluir este registro?', 'Delete this record?'))) void act('core-remove', { id: j.id }); }, 'quiet'));
      box.append(bar); return box;
    }

    // ---- The company card ----
    function paintCard() {
      const s = card.settings, KIND = { about: l('Quem você é', 'Who you are'), priority: l('Prioridades', 'Priorities'), decision: l('Decisões tomadas', 'Decisions made'), rule: l('Suas regras', 'Your rules') };
      const SCOPE = { all: l('Toda a empresa', 'Whole company'), health: l('Só missão direta de Performance', 'Direct Performance mission only'), finance: l('Só missão direta de Negócios', 'Direct Business mission only') };
      const toggle = (key, text, note) => { const w = e('label', 'hqToggle'), i = e('input'), t = e('span'); i.type = 'checkbox'; i.checked = s[key]; i.onchange = () => { const on = i.checked; i.blur(); void act('company-settings', { [key]: on }); }; t.append(e('strong', '', text), e('small', '', note)); w.append(i, t); return w; };
      const side = e('div', 'hqCardSide'), main = e('div', 'hqCardMain');
      side.append(toggle('enabled', l('A equipe lê a Ficha', 'The team reads the card'), l('Fica guardada neste Mac. Ligada, o texto vai para a Anthropic em cada missão.', 'Stored on this Mac. When on, the text goes to Anthropic with every mission.')),
        toggle('projects', l('Incluir meus projetos e treinos', 'Include my projects and training'), l('Os que o JARVIS já conhece: ', 'The ones JARVIS already knows: ') + card.projects.length + '.'));
      if (!card.allowed) side.append(e('p', 'hqWarn', l('O uso da memória está desligado em Memory, então a Ficha não é enviada.', 'Memory use is off under Memory, so the card is not sent.')));
      const money = e('form', 'hqMoneyBox'), state = card.state, used = s.ceiling ? Math.min(1, card.spent / s.ceiling) : 0, bar = e('div', 'hqMeter ' + state), fillBar = e('i'); fillBar.style.transform = 'scaleX(' + used + ')'; bar.append(fillBar);
      const [cw, ceiling] = field('input', l('Teto por mês, em US$', 'Monthly ceiling, in US$'), s.ceiling || ''); ceiling.type = 'number'; ceiling.min = '0'; ceiling.max = '1000'; ceiling.step = '1'; ceiling.placeholder = l('sem teto', 'none');
      const [dw, daily] = field('input', l('Teto por dia, em US$', 'Daily ceiling, in US$'), s.dailyCeiling || ''); daily.type='number'; daily.min='0'; daily.max='1000'; daily.step='0.01';
      const keep = e('button', 'hqBtn', l('Salvar tetos', 'Save ceilings')); keep.type = 'submit'; money.onsubmit = ev => { ev.preventDefault(); ceiling.blur(); daily.blur(); void act('company-settings', { ceiling: Number(ceiling.value) || 0, dailyCeiling: Number(daily.value) || 0 }, l('Tetos salvos.', 'Ceilings saved.')); };
      money.append(e('h4', '', l('Gasto estimado com IA neste mês', 'Estimated AI spending this month')), e('p', 'hqBig', usd(card.spent)), bar, e('p', 'hqNote', (s.ceiling > 0 ? l('Conta agentes, chat, pesquisa e voz. Dentro do teto mensal, o JARVIS trabalha sem perguntar; acima dele, pergunta. ', 'Counts agents, chat, research and voice. Within the monthly ceiling JARVIS works without asking; above it, it asks. ') : l('Sem teto mensal, o JARVIS pede a sua autorização antes de gastar. ', 'Without a monthly ceiling, JARVIS asks before it spends. ')) + l('Os valores são estimativas, não limites do provedor.', 'The figures are estimates, not provider limits.')), e('p','hqNote',l('Hoje: ', 'Today: ')+usd(card.dailySpent||0)), cw, dw, keep);
      side.append(money);
      const form = e('form', 'hqGrid'), [kw, kind] = choose(l('Tipo', 'Kind'), Company.KINDS.map(k => [k, KIND[k]]), drafts.kind || 'priority'), [sw, scope] = choose(l('Quem lê', 'Who reads it'), Object.keys(Company.SCOPES).map(k => [k, SCOPE[k]]), drafts.scope || 'all'), [tw, text] = field('input', l('O que a equipe deve saber', 'What the team should know'), drafts.item || '', Company.LIMITS.item);
      text.required = true; tw.classList.add('wide'); text.oninput = () => { drafts.item = text.value; }; kind.onchange = () => { drafts.kind = kind.value; }; scope.onchange = () => { drafts.scope = scope.value; };
      const add = e('button', 'hqBtn main', l('Adicionar', 'Add')); add.type = 'submit'; form.append(tw, kw, sw, add);
      form.onsubmit = async ev => { ev.preventDefault(); const r = await act('company-item-save', { kind: kind.value, scope: scope.value, text: text.value }); if (r.ok) { drafts.item = ''; text.value = ''; later = false; text.blur(); paint(); } };
      main.append(form);
      if (!card.items.length) main.append(e('p', 'hqEmpty', l('A Ficha está vazia. Comece por uma prioridade.', 'The card is empty. Start with a priority.')));
      for (const k of Company.KINDS) {
        const list = card.items.filter(i => i.kind === k); if (!list.length) continue;
        main.append(e('h4', '', KIND[k]));
        for (const i of list) {
          const row = e('div', 'hqItem' + (i.share ? '' : ' off')); row.append(e('p', '', i.text));
          if (i.scope !== 'all') row.append(e('small', '', SCOPE[i.scope]));
          row.append(button(i.share ? l('Ocultar', 'Hide') : l('Mostrar', 'Show'), () => act('company-item-save', { ...i, share: !i.share }), 'quiet'), button(l('Excluir', 'Delete'), () => { if (confirm(l('Excluir da Ficha?', 'Delete from the card?'))) void act('company-item-remove', { id: i.id }); }, 'quiet'));
          main.append(row);
        }
      }
      main.append(businessForm(s));
      const manual = e('form', 'hqManual'), [mw, area] = field('textarea', l('Manual do canal, lido pela equipe de Conteúdo e pelo JARVIS', 'Channel manual, read by the Content team and JARVIS'), drafts.manual ?? s.manual, Company.LIMITS.manual); area.rows = 10; area.oninput = () => { drafts.manual = area.value; };
      const save = e('button', 'hqBtn', l('Salvar manual', 'Save manual')); save.type = 'submit'; manual.append(mw, save);
      manual.onsubmit = async ev => { ev.preventDefault(); if (s.manual && !area.value.trim() && !confirm(l('Apagar o manual do canal?', 'Erase the channel manual?'))) return; const r = await act('company-settings', { manual: area.value }, l('Manual salvo.', 'Manual saved.')); if (r.ok) delete drafts.manual; };
      main.append(manual); view.append(main, side);
    }

    // The business, field by field, each with the only ones who read it.
    function businessForm(s) {
      const form = e('form', 'hqManual'), values = drafts.business ||= {}, HINT = { offer: l('O que você vende ou vai vender', 'What you sell or will sell'), client: l('Para quem é, e o problema que essa pessoa tem', 'Who it is for, and the problem they have'), price: l('Preços e condições', 'Prices and terms'),
        voice: l('Como a marca fala, e o que nunca diz', 'How the brand speaks, and what it never says'), tools: l('Programas e serviços que você usa', 'Programs and services you use'), projects: l('O que está em andamento e o próximo passo de cada um', 'What is under way and the next step of each') };
      const readers = f => f.direct ? l('Lê: só a equipe de ', 'Read by: only the ') + f.teams.map(id => Company.team(id)[pt ? 'pt' : 'en']).join(', ') + l(', em ordem direta a ela.', ' team, in an order given straight to it.')
        : l('Lê: ', 'Read by: ') + [...(f.jarvis ? ['JARVIS'] : []), ...f.teams.map(id => Company.team(id)[pt ? 'pt' : 'en']), ...(f.hired ? [l('agentes que você criou', 'agents you created')] : [])].join(', ') + '.';
      form.append(e('h4', '', l('Seu negócio', 'Your business')), e('p', 'hqNote', l('Fica só neste Mac. Com a Ficha ligada, cada campo vai para a Anthropic nas missões de quem o lê. Deixe vazio o que ainda não existe.', 'Stays on this Mac. With the card on, each field goes to Anthropic in the missions of those who read it. Leave empty what does not exist yet.')));
      for (const f of Company.BUSINESS) {
        const [w, i] = field('textarea', f[pt ? 'pt' : 'en'], values[f.id] ?? s.business[f.id], Company.LIMITS.field);
        i.rows = 2; i.placeholder = HINT[f.id]; i.oninput = () => { values[f.id] = i.value; }; w.append(e('small', '', readers(f))); form.append(w);
      }
      const save = e('button', 'hqBtn', l('Salvar negócio', 'Save business')); save.type = 'submit'; form.append(save);
      form.onsubmit = async ev => { ev.preventDefault(); save.focus(); const r = await act('company-settings', { business: { ...values } }, l('Negócio salvo.', 'Business saved.')); if (r.ok) delete drafts.business; };
      return form;
    }

    // ---- People ----
    function paintPeople() {
      const f = e('form', 'hqGrid hqHire'), made = drafts.hire ||= { name: '', mission: '', output: '' };
      const make = (tag, key, label, hint, max) => { const [w, i] = field(tag, label, made[key], max); i.placeholder = hint; i.required = true; i.oninput = () => { made[key] = i.value; }; if (tag === 'textarea') i.rows = 2; return w; };
      const hire = e('button', 'hqBtn main', l('Contratar', 'Hire')); hire.type = 'submit';
      f.append(make('input', 'name', l('Nome', 'Name'), l('Ex.: Tradutor', 'E.g. Translator'), 60), make('textarea', 'mission', l('O que faz', 'What it does'), l('Ex.: traduzir meus roteiros para o inglês', 'E.g. translate my scripts into English'), 600), make('textarea', 'output', l('O que entrega', 'What it delivers'), l('Ex.: roteiro traduzido, com os tempos', 'E.g. translated script, with timings'), 600), hire);
      f.onsubmit = async ev => { ev.preventDefault(); const name = made.name.trim(), r = await act('core-agent-create', made, l('Contratado. No chat, escreva “', 'Hired. In the chat, write “') + name + ': …”'); if (r.ok) { delete drafts.hire; paint(); } };
      view.append(e('h4', '', l('Contratar um agente', 'Hire an agent')), f, e('h4', '', l('Como chamar cada um no chat', 'How to call each one in the chat')));
      const list = e('div', 'hqRoster'), row = (name, role, to, own) => { const r = e('div', 'hqMember'); r.append(e('strong', '', name + ':'), e('p', '', role), button(l('Dar ordem', 'Give an order'), () => { chosen = to; go('hq'); view.querySelector('.hqOrder textarea')?.focus(); })); if (own) r.append(button(l('Excluir', 'Delete'), () => removeAgent(own), 'quiet')); list.append(r); };
      row(l('Empresa', 'Company'), l('O JARVIS divide entre os diretores e traz um só relatório.', 'JARVIS splits it among the directors and brings one report.'), '');
      for (const t of Company.TEAMS) { row(t.lead[pt ? 'pt' : 'en'], l('Dirige a equipe de ', 'Leads the team for ') + (pt ? t.pt : t.en) + '.', 'team:' + t.id); for (const id of t.members) { const a = data.agents.find(x => x.id === id && x.builtin); if (a) row(a.name, a.mission, a.id); } }
      for (const a of data.agents.filter(x => x.id !== 'chief' && !Company.teamOf(x))) row(a.name, a.mission, a.id, a.builtin ? null : a);
      view.append(list, e('p', 'hqNote', l('Também funciona: “peça ao Scout para…”, “@Scout …”, “quero que o Scout…”. Para acompanhar, “status da missão”. Para parar, “pare a missão”.', 'These work too: “ask Scout to…”, “@Scout …”, “I want Scout to…”. To follow up, “mission status”. To stop, “stop the mission”.')));
    }
    void load();
    return { note: text => { if (!root.isConnected) return false; say(text); stamp = ''; void load(); return true; } };
  }
  const api = { mount, errorText, live };
  if (node) module.exports = api;
  global.JarvisHQ = api;
})(typeof window !== 'undefined' ? window : globalThis);
