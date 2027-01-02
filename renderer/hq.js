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
    stopped: ['A parada de emergência está ligada. Nada pago é enviado.', 'The emergency stop is on. Nothing paid is sent.'],
    overrun: ['Um pedido custou mais do que foi reservado. Confirme no Card para liberar o uso pago.', 'A request cost more than was reserved. Confirm on the Card to allow paid use again.'],
    unpriced: ['Este modelo não tem preço oficial para conferir, então não é usado. Escolha outro em Settings.', 'This model has no official price to check, so it is not used. Choose another in Settings.'],
    ceiling: ['O teto diário ou mensal de gasto com IA não tem espaço para isto.', 'The daily or monthly AI spending ceiling has no room for this.'],
    blocked: ['O limite diário ou mensal está em zero, ou não pôde ser lido. Uso pago bloqueado.', 'The daily or monthly limit is zero, or could not be read. Paid use is blocked.'],
    paused: ['Agentes pausados. Retome manualmente em Settings.', 'Agents paused. Resume manually under Settings.'],
    privacy: ['Esta ordem envolve dados pessoais. Permita o compartilhamento com Agentes em Settings.', 'This order involves personal data. Allow sharing with Agents in Settings.'],
    declined: ['Não autorizado.', 'Not authorized.'],
    off: ['Não foi salvo: a gravação de memória está desligada em Settings, ou o modo de apresentação está ligado.', 'Not saved: memory writing is off in Settings, or presentation mode is on.'],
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
    blocked: ['A entrega foi retida: a conferência disse que não era segura de usar.', 'The deliverable was held back: the check said it was not safe to use.'], decision: ['Contraria uma decisão sua e espera a sua resposta.', 'It goes against a decision of yours and waits for your answer.'],
    exception: ['Esta exceção já foi usada ou não vale mais. Dê a ordem de novo.', 'This exception was already used or no longer holds. Give the order again.'],
    'no-exception': ['Esta decisão não admite exceção. Mantenha ou mude a decisão.', 'This decision admits no exception. Keep it or change it.'],
    dependency: ['A entrega anterior ainda não existe ou não foi aprovada.', 'The earlier deliverable is missing or not accepted.'], room: ['Não sobrou espaço para as tarefas desta equipe.', 'There was no room left for this team’s tasks.'],
    reference: ['Falta o vídeo: mande o link, escolha o arquivo ou cole a transcrição.', 'The video is missing: send the link, choose the file or paste the transcript.'],
    interrupted: ['O app foi fechado durante a missão.', 'The app was closed during the mission.'], cancelled: ['Você parou a missão.', 'You stopped the mission.'],
    unavailable: ['Indisponível. Confira a chave do Claude e a gravação de memória em Settings.', 'Unavailable. Check the Claude key and memory writing in Settings.'],
    schedule: ['O agendamento de ordens não está disponível. Nada começou.', 'Order scheduling is not available. Nothing started.'],
    invalid: ['Confira o texto. Senhas e chaves não são aceitas.', 'Check the text. Passwords and keys are not accepted.'], duplicate: ['Já existe um igual.', 'There is already one like it.'],
    limit: ['O limite de registros foi atingido. Exclua alguns antigos.', 'The record limit was reached. Delete some old ones.'], busy: ['Aguarde o trabalho atual terminar.', 'Wait for the current work to finish.'],
    'active-jobs': ['Este agente ainda tem tarefas abertas.', 'This agent still has open tasks.'], 'referenced-or-running': ['Em andamento, ou usada por outra tarefa.', 'Running, or used by another task.']
  };
  const errorText = (code, lang) => (ERRORS[code] || ['Não foi possível concluir.', 'It could not be completed.'])[lang === 'pt' ? 0 : 1];

  // Why the exception is not offered, in his words.
  const noException = (m, lang) => {
    const pt = lang === 'pt', why = m.conflict && m.conflict.why;
    return why === 'firm' ? (pt ? 'Esta decisão protege a segurança, a privacidade, a verdade ou os direitos de outras pessoas e não admite exceção. Mantenha a decisão ou mude a decisão.' : 'This decision protects safety, privacy, the truth or the rights of other people and admits no exception. Keep it or change it.')
      : why === 'unclear' ? (pt ? 'Não sei ao certo qual decisão está em jogo, então não abro exceção. Dê a ordem de novo e diga qual é.' : 'I cannot tell for certain which decision is at stake, so I allow no exception. Give the order again and say which one.') : errorText('exception', lang);
  };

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
    const C = global.JarvisCommander, Core = global.JarvisAgentCore, W = global.JarvisWarRoom, Line = global.JarvisLine, pt = o.lang === 'pt', l = (a, b) => (pt ? a : b);
    const e = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const button = (text, fn, cls) => { const b = e('button', 'hqBtn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.onclick = fn; return b; };
    const field = (tag, label, value, max) => { const w = e('label', 'hqField'), i = e(tag, 'hqInput'); if (max) i.maxLength = max; if (value != null) i.value = value; w.append(e('span', '', label), i); return [w, i]; };
    const choose = (label, list, value) => { const [w, i] = field('select', label); for (const [v, t] of list) { const op = e('option', '', t); op.value = v; i.append(op); } i.value = value; return [w, i]; };
    const usd = n => 'US$ ' + n.toLocaleString(pt ? 'pt-BR' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const when = s => new Date(s).toLocaleString(pt ? 'pt-BR' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const say = (text, bad) => { notSaved = null; status.textContent = text; status.classList.toggle('bad', !!bad); };
    const markdown = text => { const d = e('div', 'hqText'); d.innerHTML = global.JarvisMarkdown.render(text); return d; };
    const STATUS = { queued: l('Na fila', 'Queued'), running: l('Em andamento', 'Under way'), done: l('Concluída', 'Complete'), partial: l('Com ressalvas', 'With reservations'), question: l('Precisa de você', 'Needs you'),
      failed: l('Falhou', 'Failed'), cancelled: l('Parada', 'Stopped'), interrupted: l('Interrompida', 'Interrupted') };

    let data = { agents: [], jobs: [], missions: [], lines: [], stepwise: false }, card = null, tab = o.tab || 'hq', chosen = (o.order && o.order.to) || '', poll = 0, gen = 0, busy = false, stamp = '', later = false, notSaved = null, restoring = false, missed = false;
    const drafts = {}, opened = new Set(), offered = new Set(), terms = { model: '', budget: 0 };
    if (o.order) { drafts['order:' + chosen] = o.order.goal; drafts.video = o.order.file || null; }
    // except: the order that stopped at a decision, when he chose one exception for it.
    let force = !!(o.order && o.order.force), except = o.order && o.order.exception ? { id: o.order.exception, goal: o.order.goal } : null, reveal = o.mission || '';
    if (reveal) { if (tab !== 'line') tab = 'missions'; opened.add(tab === 'line' ? 'line:' + reveal : reveal); }

    const top = e('div', 'hqTop'), count = e('p', 'hqCount'), tabs = e('div', 'hqTabs'), band = e('div', 'hqBand'), status = e('p', 'hqStatus'), view = e('div', 'hqView');
    top.append(count, tabs);
    status.setAttribute('role', 'status'); tabs.setAttribute('role', 'tablist'); band.hidden = true;
    root.append(top, band, status, view);
    const TABS = [['hq', l('Sede', 'Headquarters')], ['missions', l('Entregas', 'Deliveries')], ['line', l('Linha de vídeos', 'Video line')], ['figures', l('Números', 'Figures')], ['card', l('Ficha', 'Company card')], ['people', l('Equipe', 'People')], ['tests', l('Testes', 'Tests')]];
    const tabButtons = TABS.map(([id, text]) => { const b = button(text, () => go(id), 'tab'); b.setAttribute('role', 'tab'); tabs.append(b); return [id, b]; });
    function go(id) { tab = id; say(''); paint(); }

    // The warning of a save that failed states the ceilings of the card that was read, and follows the next ones.
    const sayNotSaved = (why, c) => {
      const known = !!c && c.ok === true && c.limitsOk === true;
      const force = known ? l('Continuam: ', 'Still in force: ') + usd(c.settings.ceiling) + l(' por mês, ', ' a month, ') + usd(c.settings.dailyCeiling) + l(' por dia.', ' a day.') : l('Não foi possível confirmar os tetos em vigor.', 'The ceilings in force could not be confirmed.');
      say([l('Tetos NÃO salvos.', 'Ceilings NOT saved.'), why, force].filter(Boolean).join(' '), true); notSaved = why;
    };
    async function load() {
      if (restoring) { missed = true; return; } // One read at a time while a failed save is put right.
      clearTimeout(poll);
      const n = ++gen, [r, c] = await Promise.all([o.call('core-list'), o.call('company-get')]);
      if (!root.isConnected || n !== gen) return;
      if (notSaved !== null) sayNotSaved(notSaved, c);
      if (!r.ok || !c.ok) { view.replaceChildren(e('p', 'hqEmpty', l('A memória local não abriu.', 'Local memory did not open.')), button(l('Tentar de novo', 'Try again'), load)); return; }
      // A video that needs him opens by itself, once: closed by him, it stays closed.
      for (const x of r.lines) {
        const need = o.moving && o.moving(x.id) ? '' : Line.needs(x, r.missions, r.stepwise), key = need && [x.id, need, x.at, x.steps[x.at].missions.at(-1)].join();
        if (need && !offered.has(key)) { offered.add(key); opened.add('line:' + x.id); if (need === 'review') opened.add('step:' + x.id + ':1'); }
      }
      data = r; card = c;
      const next = JSON.stringify([r.agents.map(a => [a.id, a.name]), r.jobs.map(j => [j.id, j.status, j.cost]), r.missions.map(m => [m.id, m.status, m.step, m.lead, m.spent, m.tasks.map(t => t.status)]), c.items, c.settings, c.spent, c.dailySpent, r.lines, r.stepwise, r.missions.map(m => m.verdict)]);
      if (next !== stamp) { stamp = next; paint(true); } else for (const n of view.querySelectorAll('[data-since]')) n.textContent = since(n.dataset.since);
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
      const now = live(data.missions), calling = data.lines.filter(needOf).length, specialists = data.agents.filter(a => a.id !== 'chief').length;
      count.textContent = specialists + l(' especialistas, ', ' specialists, ') + Company.TEAMS.length + l(' diretores. ', ' directors. ') + (now.mission ? l('Missão em andamento.', 'Mission under way.') : calling ? calling + (calling > 1 ? l(' vídeos esperam você.', ' videos are waiting for you.') : l(' vídeo espera você.', ' video is waiting for you.')) : l('Todos à espera de uma ordem.', 'Everyone is waiting for an order.'));
      for (const [id, b] of tabButtons) { b.classList.toggle('on', id === tab); b.setAttribute('aria-selected', String(id === tab)); }
      countNew();
      paintBand(now);
      if (fromPoll && typing()) { later = true; if (tab === 'hq') light(now); return; }
      const keep = view.scrollTop;
      view.replaceChildren(); view.className = 'hqView v-' + tab; view.dataset.lang = pt ? 'pt' : 'en';
      ({ hq: paintHQ, missions: paintMissions, line: paintLine, figures: paintFigures, card: paintCard, people: paintPeople, tests: () => global.JarvisAgentTests.mount(view, { lang: o.lang, call: o.tests }) })[tab](now);
      view.scrollTop = keep;
      const target = reveal && ['missions', 'line'].includes(tab) && view.querySelector('[data-mission="' + reveal + '"]');
      if (target) { reveal = ''; ((target.dataset.need !== 'review' && target.querySelector('[data-state=gate]')) || target).scrollIntoView({ block: 'start' }); target.querySelector('summary').focus({ preventScroll: true }); }
    }

    // ---- The mission under way, visible from every tab ----
    function paintBand(now) {
      const m = now.mission; band.hidden = !m; if (!m) return;
      const who = now.person ? Company.label(now.person, data.agents, o.lang) : 'JARVIS';
      const doing = { plan: l(' está dividindo o trabalho', ' is dividing the work'), team: l(' está planejando com a equipe', ' is planning with the team'), agent: l(' está trabalhando', ' is working'), review: l(' está conferindo a entrega', ' is checking the deliverable'), report: l(' está escrevendo o relatório', ' is writing the report'), check: l(' está conferindo o relatório', ' is checking the report') }[m.step] || '';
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
      b.onclick = () => { chosen = id; force = false; except = null; for (const p of view.querySelectorAll('.hqPerson,.hqCore')) p.classList.toggle('chosen', p.dataset.id === chosen); paintDesk(); };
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
      core.onclick = () => { chosen = ''; force = false; except = null; paint(); };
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
      const reads = C.takesMaterial(data.agents.find(a => a.id === to));
      if (reads) {
        const [tw, pasted] = field('textarea', l('Números e comentários dos seus posts', 'Figures and comments of your posts'), drafts.material || '', C.LIMITS.material);
        pasted.rows = 5; pasted.placeholder = l('Cole aqui, por exemplo: visualizações, tempo médio, salvos, e os comentários um por linha.', 'Paste here, for example: views, average watch time, saves, and the comments one per line.'); pasted.oninput = () => { drafts.material = pasted.value; };
        form.append(tw, e('p', 'hqNote', l('O texto vai para a Anthropic. Tire telefones e e-mails de outras pessoas.', 'The text goes to Anthropic. Take out other people’s phone numbers and email addresses.')));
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
        // The exception is for the order as it was. Other words are another order, and it asks again.
        const once = !!except && except.goal === clean;
        if (ask && !confirmSpend(model(), est, b, above)) return;
        send.disabled = true;
        const r = await o.give({ to, goal: clean, model: model(), budget: b, lang: o.lang, force, ...(once ? { exception: except.id } : {}), confirmed: ask, over: above, ...(reads && drafts.material ? { material: drafts.material } : {}), ...(watch ? { file: drafts.video, transcript: drafts.transcript, onRead: () => say(l('Lendo o vídeo. Pode levar um minuto.', 'Reading the video. It may take a minute.')) } : {}) });
        if (!root.isConnected) return;
        if (r.ok && reads) drafts.material = '';
        if (r.ok && watch) { drafts.video = null; drafts.transcript = ''; }
        if (r.ok) { drafts[key] = ''; goal.value = ''; force = false; except = null; goal.blur(); }
        say(r.ok ? (r.mission.status === 'queued' ? card.settings.ceiling > 0 ? l('Na fila. Começa quando a missão atual terminar.', 'Queued. It starts when the current mission ends.') : l('Na fila. Autorize o início em Entregas.', 'Queued. Authorize the start under Deliveries.') : l('Ordem dada. Pode fechar esta tela: um aviso aparece quando o resultado estiver pronto.', 'Order given. You may close this screen: a notice appears when the result is ready.')) : r.missing || errorText(r.error, o.lang), !r.ok);
        send.disabled = false; await load();
      };
      return form;
    }
    const confirmSpend = (model, est, b, above) => confirm((above ? l('ACIMA DO TETO: restam ', 'ABOVE THE CEILING: ') + usd(card.left) + l('.\n\n', ' left.\n\n') : '') + l('Autorizar esta missão com ', 'Authorise this mission with ') + (NAMES[model] || model) + '?\n\n' + l('Custo estimado: ', 'Estimated cost: ') + usd(est.low) + l(' a ', ' to ') + usd(est.high) + l('. Limite: ', '. Limit: ') + usd(b) + '.\n\n' + privacy());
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
    function countNew() { const n = data.missions.filter(m => isNew(m) && !m.line).length; tabButtons[1][1].textContent = TABS[1][1] + (n ? ' (' + n + ')' : ''); const g = data.lines.filter(needOf).length; tabButtons[2][1].textContent = TABS[2][1] + (g ? ' (' + g + ')' : ''); }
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
        if (m.material) { const f = fold('material:' + m.id, l('O que você colou', 'What you pasted')); f.append(e('p', 'hqPasted', m.material)); d.append(f); }
        if (m.approach) d.append(e('p', 'hqApproach', m.approach));
        if (m.status === 'question' || m.against && !lineOf(m) && m.status !== 'running') {
          if (m.status === 'question') d.append(markdown(m.objection + (m.betterGoal ? '\n\n**' + l('Sugestão:', 'Suggestion:') + '** ' + m.betterGoal : '')));
          const bar = e('div', 'hqBar'), use = (goal, once) => { chosen = m.to; drafts['order:' + m.to] = goal; force = true; except = once ? { id: m.id, goal } : null; tab = 'hq'; paint(); view.querySelector('.hqOrder textarea')?.focus(); };
          if (m.betterGoal) bar.append(button(l('Usar a sugestão', 'Use the suggestion'), () => use(m.betterGoal), 'main'));
          if (!m.against) bar.append(button(l('Fazer do meu jeito', 'Do it my way'), () => use(m.goal)));
          else {
            d.append(e('p', 'hqWarn', l('Espera por você: o pedido contraria uma decisão sua. Sem a sua resposta, nada contrário é preparado.', 'It waits for you: the order goes against a decision of yours. Without your answer, nothing contrary is prepared.')));
            if (m.conflict && m.conflict.exception) bar.append(button(l('Exceção só para esta ordem', 'Exception for this order only'), () => use(m.goal, true))); else d.append(e('p', 'hqNote', noException(m, o.lang)));
            if (o.replaceDecision) bar.append(button(l('Mudar a decisão', 'Change the decision'), () => o.replaceDecision(m)));
          }
          d.append(bar);
        }
        if (m.report) d.append(markdown(m.report));
        if (m.teams.some(t => t.error)) for (const t of m.teams.filter(x => x.error)) d.append(e('p', 'hqWarn', Company.label('team:' + t.id, data.agents, o.lang) + ': ' + errorText(t.error, o.lang)));
        if (m.tasks.length) {
          const steps = fold('steps:' + m.id, l('Como a equipe trabalhou', 'How the team worked'));
          if (m.status === 'running' || !m.report) steps.open = true;
          for (const t of m.tasks) steps.append(step(t, m.id)); d.append(steps);
        }
        if (m.status === 'running') return;
        const bar = e('div', 'hqBar'), inLine = lineOf(m);
        if (inLine) bar.append(button(l('Abrir a linha', 'Open the line'), () => showLine(inLine.id), 'main'));
        if (m.report) {
          bar.append(button(l('Copiar', 'Copy'), async () => { try { await navigator.clipboard.writeText(m.report); say(l('Copiado.', 'Copied.')); } catch { say(l('Não foi possível copiar.', 'Could not copy.'), true); } }));
          if (!inLine) {
            bar.append(button(l('Aceitar', 'Accept'), () => act('core-mission-verdict', { id: m.id, accept: true }, l('Aceita. Conta em Números.', 'Accepted. It counts in Figures.')), m.verdict === 'accepted' ? 'main' : ''), button(l('Rejeitar', 'Reject'), () => act('core-mission-verdict', { id: m.id, accept: false }, l('Rejeitada. Conta em Números.', 'Rejected. It counts in Figures.')), m.verdict === 'rejected' ? 'main' : ''));
          }
          const f = e('form', 'hqLesson'), key = 'lesson:' + m.id, [w, i] = field('input', l('O que você mudaria? A equipe lembra na próxima.', 'What would you change? The team remembers it next time.'), drafts[key] || '', Company.LIMITS.item);
          i.oninput = () => { drafts[key] = i.value; }; i.required = true; const ok = e('button', 'hqBtn', l('Ensinar', 'Teach')); ok.type = 'submit';
          f.onsubmit = async ev => { ev.preventDefault(); const r = await act('company-item-save', { kind: 'rule', scope: 'all', text: i.value }, card.settings.enabled ? l('Guardado na Ficha. Vale a partir da próxima missão.', 'Saved to the card. It applies from the next mission.') : l('Guardado, mas a Ficha está desligada: ligue-a para a equipe ler.', 'Saved, but the card is off: turn it on so the team reads it.')); if (r.ok) drafts[key] = ''; };
          f.append(w, ok); d.append(f);
        }
        if (!inLine) bar.append(button(l('Excluir missão', 'Delete mission'), () => { if (confirm(l('Excluir esta missão e as entregas dela? O texto some; agente, tempo e custo continuam em Números.', 'Delete this mission and its deliverables? The text goes; agent, time and cost stay in Figures.'))) void act('core-mission-remove', { id: m.id }); }, 'quiet')); d.append(bar);
      };
      if (d.open) fill();
      return d;
    }
    function step(t, id) {
      const STEP = { queued: l('Na fila', 'Queued'), running: l('Trabalhando', 'Working'), review: l('Sem aprovação', 'Not reviewed'), accepted: l('Aprovado', 'Approved'), rejected: l('Não aprovado', 'Not approved'), failed: l('Falhou', 'Failed'), cancelled: l('Cancelado', 'Cancelled'), interrupted: l('Interrompido', 'Interrupted') };
      const box = e('div', 'hqStep ' + t.status), h = e('div'); h.append(e('strong', '', t.agent.name), e('span', 'hqState', STEP[t.status] || t.status)); box.append(h, e('p', '', t.task));
      if (t.error || t.blocked) box.append(e('p', 'hqWarn', errorText(t.error || (t.blocked === 'decision' ? 'decision' : 'blocked'), o.lang)));
      if (t.feedback) box.append(e('p', 'hqNote', (t.team ? Company.label('team:' + t.team, data.agents, o.lang) : 'JARVIS') + ': ' + t.feedback));
      if (t.result) {
        const d = fold(id + ':' + t.n, (t.blocked ? l('Entrega retida, não usada por ninguém', 'Held back, used by nobody') : l('Entrega', 'Deliverable')) + (t.revised ? l(', corrigida', ', revised') : '')); d.append(markdown(t.result));
        if (t.sources.length) d.append(e('p', 'hqNote', l('Páginas abertas:', 'Pages opened:')), ...t.sources.map(s => e('p', 'hqNote', s.title + ' · ' + s.url)));
        box.append(d);
      }
      return box;
    }


    // ---- The video line: four agents by themselves, and his one review at the end ----
    const needOf = x => (o.moving && o.moving(x.id) ? '' : Line.needs(x, data.missions, data.stepwise));
    const lineOf = m => data.lines.find(x => x.steps.some(s => s.missions.includes(m.id) || s.past.includes(m.id)));
    const showLine = id => { opened.add('line:' + id); reveal = id; go('line'); };
    const nameOf = id => (data.agents.find(a => a.id === id) || { name: id }).name;
    const small = n => (n > 0 && n < 0.01 ? '< ' + usd(0.01) : usd(n));
    const costText = c => small(c.spent) + (c.held ? l(' + até ', ' + up to ') + small(c.held) + l(' sem confirmação', ' unconfirmed') : '');
    const mainModel = () => terms.model || o.model();
    // The same approval as any order: none inside the monthly ceiling.
    function authorise(model, to) {
      if (card.blocked === true || card.limitsOk === false) return null;
      const fit = C.budgetsFor(model).filter(b => card.left === null || b <= card.left), over = !fit.length, budget = C.defaultBudget(model, to, over ? null : card.left), ask = over;
      return ask && !confirmSpend(model, C.estimate(model, to), budget, over) ? null : { model, budget, confirmed: ask, over };
    }
    // Without a ceiling he is asked once, for every step that is left. Above it, step by step.
    function authoriseLine(line) {
      const at = i => ({ model: Line.modelFor(i, mainModel()), to: Line.owner(line, i) }), first = at(line.at);
      if (card.blocked === true || card.limitsOk === false) return null;
      if (card.settings.ceiling > 0 || card.left !== null || data.stepwise) return authorise(first.model, first.to);
      const left = Line.STEPS.map((s, i) => i).slice(line.at).map(at), est = left.map(x => C.estimate(x.model, x.to)), sum = f => est.reduce((n, x) => n + x[f], 0), most = left.reduce((n, x) => n + C.defaultBudget(x.model, x.to, null), 0);
      if (!confirm(l('Autorizar este vídeo até o fim, com ', 'Authorise this video to the end, with ') + (NAMES[mainModel()] || mainModel()) + '?\n\n' + l('Etapas que faltam: ', 'Steps left: ') + left.length + l('. Custo estimado: ', '. Estimated cost: ') + usd(sum('low')) + l(' a ', ' to ') + usd(sum('high')) + l('. Limite: ', '. Limit: ') + usd(most) + '.\n\n' + privacy())) return null;
      o.approveLine(line.id);
      return { model: first.model, budget: C.defaultBudget(first.model, first.to, null), confirmed: true, over: false };
    }
    const since = at => { const n = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 1000)); return n < 60 ? n + ' s' : Math.floor(n / 60) + ' min ' + n % 60 + ' s'; };
    const why = drafts.why = {};
    // What would stop this step now, in words, or ''.
    function blocker(line, model) {
      if (!o.ready()) return errorText('unavailable', o.lang);
      if (card.settings.paused) return errorText('paused', o.lang);
      if (card.left !== null && !C.budgetsFor(model).some(b => b <= card.left)) return errorText('ceiling', o.lang) + l(' Só começa com a sua autorização.', ' It only starts with your approval.');
      return card.settings.ceiling > 0 ? '' : l('Sem teto mensal, o vídeo pede a sua autorização antes de gastar.', 'Without a monthly ceiling, the video asks for your approval before it spends.');
    }
    // One line on every card: what it is waiting for, or why it stopped.
    function waiting(line, state, m) {
      const box = e('p', 'hqWhy'), who = nameOf(Line.owner(line, line.at)), run = data.missions.find(x => x.status === 'running') || data.jobs.find(x => x.status === 'running');
      if (state === 'running') { const n = e('span', '', m.started ? since(m.started) : ''); if (m.started) n.dataset.since = m.started; box.append(m.step === 'review' ? l('O JARVIS está conferindo a entrega de ', 'JARVIS is checking the delivery from ') + who + '. ' : who + l(' está trabalhando. ', ' is working. '), l('Tempo até agora: ', 'Time so far: '), n, l('. Uma pesquisa pode levar alguns minutos.', '. Research can take a few minutes.')); }
      else if (state === 'gate') {
        const need = needOf(line), t = m.tasks[0] || {};
        box.append(need === 'review' ? l('Está tudo pronto. Leia o roteiro e o pacote e aprove uma vez só. Para mudar uma parte, peça na etapa dela.', 'Everything is ready. Read the script and the package, then approve once. To change one part, ask for it in its step.')
          : need === 'decide' ? l('A entrega chegou. Leia e decida.', 'The delivery is here. Read it and decide.')
            : need === 'problem' ? l('Parou aqui: ', 'It stopped here: ') + ((m.against ? errorText('decision', o.lang) : '') || t.problem || t.feedback || (m.error ? errorText(m.error, o.lang) : l('o JARVIS não conseguiu conferir esta etapa.', 'JARVIS could not check this step.')))
              : l('Esta etapa está pronta e o vídeo pode seguir sozinho até o fim.', 'This step is done and the video can go on by itself to the end.'));
      }
      else if (state === 'queued') box.append(run ? l('Espera terminar: ', 'Waiting for this to finish: ') + (run.goal || run.task) : blocker(line, m.model) || l('Está na fila e ainda não começou.', 'It is queued and has not started.'));
      else box.append([why[line.id] || (o.lineStop && o.lineStop(line.id)) || '', line.source === 'argos' && !line.at && !line.url && !(m && m.reference) && state === 'ready' ? global.JarvisReference.missingLine(null, o.lang) : '', why[line.id] ? '' : blocker(line, Line.modelFor(line.at, mainModel()))].filter(Boolean).join(' ') || l('Ainda não começou.', 'It has not started yet.'));
      return box;
    }
    async function startStep(line) {
      const stop = text => { why[line.id] = text; say(text, true); stamp = ''; return load().then(() => say(text, true)); };
      delete why[line.id];
      try { await tryStep(line, stop); } catch (err) { console.error('The step did not start:', err); await stop(errorText('internal', o.lang)); }
    }
    async function tryStep(line, stop) {
      const to = Line.owner(line, line.at), video = drafts['video:' + line.id], ok = authoriseLine(line);
      if (!ok) return stop(l('Não começou: você não autorizou o gasto.', 'It did not start: you did not approve the cost.'));
      say(to === 'argos' && video ? l('Lendo o vídeo. Pode levar um minuto.', 'Reading the video. It may take a minute.') : l('Dando a ordem…', 'Giving the order…'));
      const r = await o.startLine({ line: line.id, ...ok, ...(to === 'argos' ? { file: video && video.file, transcript: video && video.text } : {}) });
      if (r.ok) delete drafts['video:' + line.id];
      if (!root.isConnected) return;
      if (!r.ok) return stop(r.missing || errorText(r.error, o.lang));
      stamp = ''; await load();
      say(nameOf(to) + (r.mission.status === 'queued' ? l(' está na fila.', ' is queued.') : l(' está trabalhando. Um aviso aparece quando o vídeo estiver pronto.', ' is working. A notice appears when the video is ready.')));
    }
    // What Argos needs: a link is in the line; a file or a transcript is kept until the reading.
    function videoFields(key) {
      const v = drafts[key] ||= { file: null, text: '' }, name = () => (v.file ? l('Vídeo escolhido: ', 'Chosen video: ') + v.file.name : l('Escolher o arquivo do vídeo', 'Choose the video file'));
      const pick = button(name(), () => o.pickVideo(file => { v.file = file; pick.textContent = name(); })), [tw, said] = field('textarea', l('Ou cole a transcrição', 'Or paste the transcript'), v.text, global.JarvisReference.LIMITS.speech);
      said.rows = 2; said.oninput = () => { v.text = said.value; };
      return [pick, tw];
    }
    function paintLine() {
      const f = e('form', 'hqLineForm'), d = drafts.line ||= { idea: '', source: 'scout' };
      const [iw, idea] = field('textarea', l('Ideia do vídeo', 'Idea for the video'), d.idea, Line.LIMITS.idea), [sw, source] = choose(l('De onde parte', 'Where it starts'), [['scout', l('Scout pesquisa a ideia', 'Scout researches the idea')], ['argos', l('Argos estuda um vídeo de referência', 'Argos studies a reference video')]], d.source);
      idea.rows = 3; idea.oninput = () => { d.idea = idea.value; };
      const watch = e('div', 'hqLineVideo'), send = e('button', 'hqBtn main', l('Começar', 'Start')); send.type = 'submit'; send.disabled = !o.ready();
      const show = () => { const on = source.value === 'argos'; watch.replaceChildren(...(on ? videoFields('newVideo') : [])); idea.placeholder = on ? l('Cole o link do vídeo e diga o que quer aproveitar. O arquivo é mais seguro que o link.', 'Paste the link of the video and say what you want from it. The file is safer than the link.') : l('Ex.: por que a disciplina vence a motivação', 'E.g. why discipline beats motivation'); };
      source.onchange = () => { d.source = source.value; show(); }; show();
      const all = Line.STEPS.map((s, i) => C.estimate(Line.modelFor(i, mainModel()), s.agent || 'scout'));
      f.append(e('p', 'hqNote', l('Referência, roteiro, plano de edição e pacote de publicação. Os agentes vão sozinhos até o fim, e você aprova uma vez só. Nada é publicado.', 'Reference, script, edit plan and publishing package. The agents go to the end by themselves, and you approve once. Nothing is published.')), iw, sw, watch,
        e('p', 'hqCost', l('Estimativa do vídeo inteiro: ', 'Estimate for the whole video: ') + usd(all.reduce((n, x) => n + x.low, 0)) + l(' a ', ' to ') + usd(all.reduce((n, x) => n + x.high, 0)) + l(' com ', ' with ') + (NAMES[mainModel()] || mainModel()) + l('. Uma mudança refaz a etapa e as seguintes.', '. A change repeats that step and the later ones.')), send);
      const each = e('label', 'hqToggle'), box = e('input'), words = e('span'); box.type = 'checkbox'; box.checked = data.stepwise;
      box.onchange = () => { const on = box.checked; box.blur(); void act('company-settings', { stepwise: on }); };
      words.append(e('strong', '', l('Parar em cada etapa para eu aprovar', 'Stop after each step for my approval')), e('small', '', l('Desligado, só para antes do fim se houver um problema.', 'When off, it only stops before the end if there is a problem.'))); each.append(box, words); f.append(each);
      if (!o.ready()) f.append(e('p', 'hqWarn', errorText('unavailable', o.lang)));
      f.onsubmit = async ev => {
        ev.preventDefault(); if (busy) return;
        const v = drafts.newVideo || {}, on = source.value === 'argos', part = on ? global.JarvisReference.split(d.idea) : { url: '', rest: d.idea };
        if (on && !part.url && !v.file && !String(v.text || '').trim()) return say(global.JarvisReference.missingLine(null, o.lang), true);
        const text = part.rest.trim().length >= 8 ? part.rest : on ? l('Adaptar esta referência ao meu canal', 'Adapt this reference to my channel') + (part.rest.trim() ? ': ' + part.rest.trim() : '') : part.rest;
        send.disabled = true; idea.blur();
        const r = await act('core-line-create', { idea: text, url: part.url, source: source.value, lang: Company.orderLang(text, o.lang) });
        if (!r.ok) { send.disabled = false; return; }
        if (on) drafts['video:' + r.line.id] = v;
        delete drafts.newVideo; d.idea = ''; opened.add('line:' + r.line.id); await startStep(r.line);
      };
      // What needs him comes before the form, so he sees it without scrolling.
      const calling = data.lines.filter(needOf);
      for (const line of calling) view.append(lineCard(line));
      view.append(f);
      if (!data.lines.length) view.append(e('p', 'hqEmpty', l('Nenhum vídeo na linha. No chat, também funciona: “Pipeline: a sua ideia”.', 'No video in the line yet. In the chat this works too: “Pipeline: your idea”.')));
      for (const line of data.lines) if (!calling.includes(line)) view.append(lineCard(line));
    }
    const NEED = { review: l('Pronto para revisar', 'Ready to review'), decide: l('Falta a sua aprovação', 'Needs your approval'), problem: l('Precisa de você', 'Needs you'), stopped: l('Parado no meio', 'Stopped halfway') };
    const LINE = { waiting: l('Espera', 'Waiting'), ready: l('Pronta para começar', 'Ready to start'), queued: l('Na fila', 'Queued'), running: l('Trabalhando', 'Working'), gate: l('Falta a sua aprovação', 'Needs your approval'), changes: l('Você pediu mudança', 'You asked for a change'), failed: l('Falhou', 'Failed'), approved: l('Aprovada por você', 'Approved by you') };
    const stateText = (line, i, state) => (state === 'gate' ? NEED[needOf(line)] || LINE.approved : state === 'approved' && line.steps[i].approved.auto ? l('Feita', 'Done') : state === 'failed' && Line.lastOf(line.steps[i], data.missions).error === 'cancelled' ? STATUS.cancelled : LINE[state]);
    const LOOK = { gate: 'review', approved: 'accepted', changes: 'queued', ready: 'queued', waiting: 'queued' };
    function lineCard(line) {
      const key = 'line:' + line.id, over = Line.finished(line), state = over ? '' : Line.stateOf(line, line.at, data.missions), d = e('details', 'hqMission ' + (over ? 'done' : state === 'gate' ? 'question' : state)); d.dataset.mission = line.id; d.dataset.need = over ? '' : needOf(line); d.open = opened.has(key);
      const total = line.steps.map(s => Line.costOf(s, data.missions)).reduce((a, b) => ({ spent: a.spent + b.spent, held: a.held + b.held })), s = e('summary'), text = e('span', 'hqGoal');
      text.append(e('strong', '', line.idea), e('small', '', (over ? '' : l('Etapa ', 'Step ') + (line.at + 1) + l(' de ', ' of ') + Line.STEPS.length + ': ' + Line.STEPS[line.at][pt ? 'pt' : 'en'] + ' · ' + nameOf(Line.owner(line, line.at)) + ' · ') + costText(total)));
      s.append(text, e('span', 'hqState', over ? l('Pronto para você publicar', 'Ready for you to publish') : stateText(line, line.at, state)), e('span', 'hqBtn hqOpen' + (d.dataset.need && !d.open ? ' main' : ''))); d.append(s);
      const fill = () => {
        for (let i = 0; i < Line.STEPS.length; i++) d.append(lineStep(line, i));
        const bar = e('div', 'hqBar');
        if (over) {
          d.append(e('p', 'hqApproach', l('Tudo aprovado. O JARVIS não publicou nada: a postagem é sua.', 'Everything is approved. JARVIS has published nothing: posting is yours.')));
          bar.append(copy(line.steps.at(-1).approved.text, l('Copiar o pacote', 'Copy the package'), 'main'), button(l('Depois de postar, analisar os números', 'After posting, analyse the figures'), () => { chosen = 'community'; drafts['order:community'] = l('Analise o resultado deste vídeo: ', 'Analyse the result of this video: ') + line.idea; go('hq'); view.querySelector('.hqOrder')?.scrollIntoView({ block: 'center' }); }));
        }
        bar.append(button(l('Tirar da linha', 'Remove from the line'), () => { if (confirm(l('Tirar este vídeo da linha? As entregas continuam em Entregas.', 'Remove this video from the line? The deliveries stay under Deliveries.'))) void act('core-line-remove', { id: line.id }); }, 'quiet')); d.append(bar);
      };
      s.addEventListener('click', () => { if (!d.open) lineSeen(line); });
      d.ontoggle = () => { d.open ? opened.add(key) : opened.delete(key); s.lastChild.classList.toggle('main', !d.open && !!d.dataset.need); if (d.open && d.children.length === 1) fill(); };
      if (d.open) fill();
      return d;
    }
    // A card that is merely open on screen has not been read: only his click counts.
    const lineSeen = line => { if (o.onOpen) for (const m of data.missions) if (isNew(m) && line.steps.some(x => x.missions.includes(m.id))) o.onOpen(m); };
    const copy = (text, label, cls) => button(label, async () => { try { await navigator.clipboard.writeText(text); say(l('Copiado.', 'Copied.')); } catch { say(l('Não foi possível copiar.', 'Could not copy.'), true); } }, cls);
    function lineStep(line, i) {
      const S = Line.STEPS[i], step = line.steps[i], state = Line.stateOf(line, i, data.missions), m = Line.lastOf(step, data.missions), cost = Line.costOf(step, data.missions), tries = step.past.length + step.missions.length;
      const box = e('div', 'hqStep ' + (LOOK[state] || state)), h = e('div'), bar = e('div', 'hqBar'); box.dataset.state = state;
      h.append(e('strong', '', (i + 1) + '. ' + S[pt ? 'pt' : 'en'] + ' · ' + nameOf(Line.owner(line, i))), e('span', 'hqState', stateText(line, i, state))); box.append(h);
      if (tries) box.append(e('p', 'hqNote', costText(cost) + (tries > 1 ? ' · ' + tries + l(' versões', ' versions') : '') + (m && m.model ? ' · ' + (NAMES[m.model] || m.model) : '')));
      if (step.note) box.append(e('p', 'hqNote', l('Mudança pedida: ', 'Change requested: ') + step.note));
      if (state === 'failed') box.append(e('p', 'hqWarn', errorText(m.error, o.lang) + (m.errorDetail ? ' ' + l('Resposta da Anthropic: ', 'Anthropic said: ') + m.errorDetail : '')));
      if (i === line.at) box.append(waiting(line, state, m));
      if (state === 'queued' && !data.missions.some(x => x.status === 'running')) { const go = button(l('Começar agora', 'Start now'), async () => { const r = await o.startQueued(m.id); if (r.ok) { delete why[line.id]; stamp = ''; await load(); } else say(errorText(r.error, o.lang), true); }, 'main'); bar.append(go); box.append(bar); }
      const change = text => {
        const f = e('form', 'hqLesson'), key = 'note:' + m.id, [w, note] = field('input', text, drafts[key] || '', Line.LIMITS.note), send = e('button', 'hqBtn', l('Pedir mudança', 'Ask for the change')); send.type = 'submit'; note.required = true; note.oninput = () => { drafts[key] = note.value; };
        f.onsubmit = async ev => {
          ev.preventDefault(); note.blur();
          const r = await act('core-line-decide', { id: line.id, step: i, missionId: m.id, accept: false, note: note.value });
          if (r.ok) { delete drafts[key]; lineSeen(line); await startStep(r.line); }
        };
        f.append(w, send); return f;
      };
      if (state === 'gate') {
        const edited = 'edit:' + m.id;
        if (m.status !== 'done' && needOf(line) !== 'problem') box.append(e('p', 'hqWarn', l('O JARVIS conferiu e deixou ressalvas. Leia antes de aprovar.', 'JARVIS checked it and has reservations. Read it before you approve.') + (m.tasks[0] && m.tasks[0].feedback ? ' ' + m.tasks[0].feedback : '')));
        if (drafts[edited] === undefined) box.append(markdown(m.report)); else { const [w, area] = field('textarea', l('Corrija à mão. É este texto que segue para a próxima etapa.', 'Correct it by hand. This is the text that goes to the next step.'), drafts[edited], Line.LIMITS.text); area.rows = 18; area.oninput = () => { drafts[edited] = area.value; }; box.append(w); }
        const next = Line.STEPS[i + 1], need = needOf(line);
        bar.append(button(!next ? l('Aprovar o vídeo', 'Approve the video') : need === 'stopped' ? l('Continuar até o fim', 'Continue to the end') : need === 'problem' ? l('Seguir mesmo assim', 'Go on anyway') : l('Aprovar e passar para ', 'Approve and pass to ') + nameOf(next.agent), async () => {
          if (need === 'stopped' && drafts[edited] === undefined) { const r = await act('core-line-advance', { id: line.id }); if (r.ok) { lineSeen(line); await startStep(r.line); } return; }
          const r = await act('core-line-decide', { id: line.id, step: i, missionId: m.id, accept: true, ...(drafts[edited] !== undefined ? { text: drafts[edited] } : {}) }, next ? '' : l('Vídeo aprovado. Nada foi publicado.', 'Video approved. Nothing was published.'));
          if (r.ok) { delete drafts[edited]; lineSeen(line); if (next) await startStep(r.line); }
        }, 'main'), button(drafts[edited] === undefined ? l('Corrigir à mão', 'Edit by hand') : l('Descartar a correção', 'Discard my edit'), () => { if (drafts[edited] === undefined) drafts[edited] = m.report.slice(0, Line.LIMITS.text); else delete drafts[edited]; paint(); }));
        box.append(bar, change(l('O que ', 'What should ') + nameOf(Line.owner(line, i)) + l(' deve mudar?', ' change?')));
      } else if (Line.canStart(state)) {
        if (Line.owner(line, i) === 'argos' && !(m && m.reference)) box.append(...videoFields('video:' + line.id));
        const go = button(state === 'ready' ? l('Começar esta etapa', 'Start this step') : l('Tentar de novo', 'Try again'), () => startStep(line), 'main'); go.disabled = !o.ready(); bar.append(go); box.append(bar);
      } else if (state === 'approved') {
        const key = 'fix:' + line.id + ':' + i, idle = !data.missions.some(x => ['queued', 'running'].includes(x.status) && line.steps.some(y => y.missions.includes(x.id)));
        if (step.approved.auto && m && m.status !== 'done') box.append(e('p', 'hqWarn', l('Ressalva do JARVIS: ', 'JARVIS’s reservation: ') + (m.tasks[0] && m.tasks[0].feedback || '')));
        const f = fold('step:' + line.id + ':' + i, l('Ler o texto', 'Read the text') + (step.approved.edited ? l(', com a sua correção', ', with your edit') : ''));
        if (drafts[key] === undefined || !idle) f.append(markdown(step.approved.text)); else { const [w, area] = field('textarea', l('Corrija à mão. As etapas seguintes ficam como estão.', 'Correct it by hand. The later steps stay as they are.'), drafts[key], Line.LIMITS.text); area.rows = 18; area.oninput = () => { drafts[key] = area.value; }; f.append(w); }
        box.append(f);
        if (idle && m) {
          if (drafts[key] !== undefined) bar.append(button(l('Salvar a correção', 'Save my edit'), async () => { const r = await act('core-line-decide', { id: line.id, step: i, missionId: m.id, accept: true, text: drafts[key] }, l('Correção salva.', 'Edit saved.')); if (r.ok) { delete drafts[key]; paint(); } }, 'main'));
          bar.append(button(drafts[key] === undefined ? l('Corrigir à mão', 'Edit by hand') : l('Descartar a correção', 'Discard my edit'), () => { if (drafts[key] === undefined) { drafts[key] = step.approved.text; opened.add('step:' + line.id + ':' + i); } else delete drafts[key]; paint(); }));
        }
        bar.append(copy(step.approved.text, l('Copiar', 'Copy')));
        if (S.id === 'script' && o.editVideo) bar.append(button(l('Editar minha gravação com este roteiro', 'Edit my recording with this script'), () => o.editVideo(step.approved.text)));
        const again = fold('again:' + line.id + ':' + i, l('Pedir mudança nesta parte', 'Ask for a change in this part')), later = line.steps.slice(i + 1).some(x => x.missions.length);
        again.append(change(l('O que deve mudar?', 'What should change?'))); if (later) again.append(e('p', 'hqNote', l('As etapas seguintes são refeitas sobre a nova versão, com novo custo.', 'The later steps are done again on the new version, at a new cost.')));
        box.append(bar, ...(idle && m ? [again] : []));
      }
      return box;
    }

    // ---- The figures: counted from what is saved, never estimated ----
    let period = 'month', figuresGen = 0;
    const lasted = n => (n === null ? l('sem dados', 'no data') : n < 1 ? Math.round(n * 60) + ' s' : Math.floor(n) + ' min' + (Math.round(n % 1 * 60) % 60 ? ' ' + Math.round(n % 1 * 60) + ' s' : ''));
    function paintFigures() {
      const now = new Date(), box = e('div'), [w, pick] = choose(l('Período', 'Period'), [['month', l('Este mês', 'This month')], ['all', l('Tudo o que está guardado', 'Everything saved')]], period), n = ++figuresGen;
      w.classList.add('hqPeriod'); pick.onchange = () => { period = pick.value; pick.blur(); paint(); }; view.append(w, box);
      void o.call('core-figures', { since: period === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1).toISOString() : '' }).then(r => {
        if (!box.isConnected || n !== figuresGen) return;
        if (!r.ok) return box.append(e('p', 'hqWarn', l('Os números não abriram.', 'The figures did not open.')));
        if (!r.missions) return box.append(e('p', 'hqEmpty', l('Nenhuma missão neste período, então não há números. Eles aparecem aqui depois da primeira ordem.', 'No missions in this period, so there are no figures. They appear here after the first order.')));
        const tile = (title, value, note) => { const t = e('div'); t.append(e('span', '', title), e('strong', '', value), e('small', '', note)); return t; }, share = (a, b) => (b ? Math.round(a / b * 100) + '%' : l('sem dados', 'no data'));
        const grid = e('div', 'hqFigures'), judged = r.accepted + r.rejected;
        grid.append(tile(l('Missões', 'Missions'), String(r.missions), r.ended + l(' terminadas, ', ' ended, ') + r.open + l(' em aberto', ' open')), tile(l('Conclusão', 'Completion'), share(r.delivered, r.ended), r.delivered + l(' de ', ' of ') + r.ended + l(' entregaram', ' delivered')),
          tile(l('Custo', 'Cost'), small(r.spent), (r.average === null ? l('sem média', 'no average') : small(r.average) + l(' por missão', ' per mission')) + (r.held ? l('; até ', '; up to ') + small(r.held) + l(' sem confirmação', ' unconfirmed') : '')), tile(l('Tempo médio', 'Average time'), lasted(r.minutes), l('do início à entrega', 'from start to delivery')),
          tile(l('Aceitas por você', 'Accepted by you'), judged ? share(r.accepted, judged) : l('sem dados', 'no data'), r.accepted + l(' aceitas, ', ' accepted, ') + r.rejected + l(' rejeitadas, ', ' rejected, ') + r.unjudged + l(' sem resposta', ' not judged')));
        const table = (title, first, rows) => {
          const t = e('table', 'hqTable'), head = e('tr'); for (const x of [first, l('Tarefas', 'Tasks'), l('Conclusão', 'Completion'), l('Custo', 'Cost'), l('Tempo médio', 'Average time'), l('Aceitas', 'Accepted'), l('Rejeitadas', 'Rejected')]) { const th = e('th', '', x); th.scope = 'col'; head.append(th); }
          const body = e('tbody'); for (const [name, x] of rows) { const tr = e('tr'), th = e('th', '', name); th.scope = 'row'; tr.append(th, ...[x.tasks, share(x.delivered, x.ended), small(x.cost), lasted(x.minutes), x.accepted, x.rejected].map(v => e('td', '', String(v)))); body.append(tr); }
          const top = e('thead'); top.append(head); t.append(top, body); const scroll = e('div', 'hqScroll'); scroll.append(t); return [e('h4', '', title), scroll];
        };
        box.append(grid);
        if (r.agents.length) box.append(...table(l('Por equipe', 'By team'), l('Equipe', 'Team'), r.teams.map(t => [t.id === 'custom' ? l('Seus agentes', 'Your agents') : Company.team(t.id)[pt ? 'pt' : 'en'], t])), ...table(l('Por agente', 'By agent'), l('Agente', 'Agent'), r.agents.map(a => [a.name, a])));
        box.append(e('p', 'hqNote', (r.command ? l('Mais ', 'Plus ') + small(r.command) + l(' do JARVIS e dos diretores, para planejar, conferir e escrever relatórios. ', ' for JARVIS and the directors, to plan, check and write reports. ') : '') + l('Contado só a partir das missões e tarefas dos agentes guardadas neste Mac. Chat, pesquisa e voz não entram: o total do mês está na Ficha. O custo vem dos tokens que cada resposta informou, pelo preço de tabela. Aceitas e rejeitadas são as suas respostas, em Entregas e na Linha de vídeos; por agente, só quando a entrega foi dele sozinho.', 'Counted only from the agents’ missions and tasks saved on this Mac. Chat, research and voice are not in it: the month’s total is on the Company card. The cost comes from the tokens each answer reported, at list price. Accepted and rejected are your own answers, under Deliveries and in the Video line; by agent, only when the delivery was theirs alone.')));
      });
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
      const [cw, ceiling] = field('input', l('Teto por mês, em US$', 'Monthly ceiling, in US$'), String(s.ceiling ?? 0)); ceiling.type = 'number'; ceiling.min = '0'; ceiling.max = '1000'; ceiling.step = '0.01'; ceiling.placeholder = '0';
      const [dw, daily] = field('input', l('Teto por dia, em US$', 'Daily ceiling, in US$'), String(s.dailyCeiling ?? 0)); daily.type='number'; daily.min='0'; daily.max='1000'; daily.step='0.01'; daily.placeholder = '0';
      // What was not saved must not stay in the fields, where it looks saved until he leaves.
      const saveCeilings = async () => {
        if (busy) return; // Held until the screen is right again, so a second press sends nothing.
        busy = true;
        try {
          // An erased or unreadable number reads as "", which Number() would turn into a zero he never typed.
          const invalid = [ceiling, daily].some(i => !i.value || !i.validity.valid);
          say('');
          const r = invalid ? { ok: false } : await o.call('company-settings', { ceiling: Number(ceiling.value), dailyCeiling: Number(daily.value) });
          if (!root.isConnected) return;
          if (r.ok) { say(l('Tetos salvos.', 'Ceilings saved.')); stamp = ''; await load(); return; }
          // One read, made now, gives both the fields and the warning. Reads already on the way are dropped.
          restoring = true; gen++; clearTimeout(poll);
          const now = await o.call('company-get').catch(() => null);
          restoring = false;
          if (!root.isConnected) return;
          const known = !!now && now.ok === true && now.limitsOk === true;
          ceiling.value = known ? String(now.settings.ceiling) : ''; daily.value = known ? String(now.settings.dailyCeiling) : '';
          stamp = '';
          if (known) { card = now; paint(true); }
          sayNotSaved(invalid ? l('Preencha os dois campos com números de 0 a 1000, com até duas casas. Para bloquear o uso pago, digite 0.', 'Fill both fields with numbers from 0 to 1000, with at most two decimals. To block paid use, type 0.') : r.error === 'declined' ? l('Para aumentar um teto, escolha "Allow / Permitir" na pergunta do Mac.', 'To raise a ceiling, choose "Allow / Permitir" in the question from your Mac.') : r.error ? errorText(r.error, o.lang) : '', now);
          if (missed || [...data.jobs, ...data.missions].some(x => x.status === 'running')) { missed = false; await load(); }
        } finally { busy = false; restoring = false; }
      };
      const keep = e('button', 'hqBtn', l('Salvar tetos', 'Save ceilings')); keep.type = 'submit'; money.noValidate = true; money.onsubmit = ev => { ev.preventDefault(); ceiling.blur(); daily.blur(); void saveCeilings(); };
      money.append(e('h4', '', l('Gasto estimado com IA neste mês', 'Estimated AI spending this month')), e('p', 'hqBig', usd(card.spent)), bar, e('p', 'hqNote', l('Zero bloqueia o uso pago. Um teto positivo conta agentes, chat, pesquisa e voz. Dentro do teto, o JARVIS trabalha sem perguntar; acima dele, pergunta. Limite ausente, inválido ou ilegível também bloqueia. ', 'Zero blocks paid use. A positive ceiling counts agents, chat, research and voice. Within the ceiling JARVIS works without asking; above it, it asks. A missing, invalid or unreadable limit also blocks. ') + l('Os valores são estimativas, não limites do provedor. A conta inclui o gasto já feito e as reservas ainda abertas.', 'The figures are estimates, not provider limits. The count includes spend already made and reservations still open.')), e('p','hqNote',l('Hoje: ', 'Today: ')+usd(card.dailySpent||0)), cw, dw, keep);
      // Stopping asks nothing; anything that lets money go out again is asked by the Mac.
      const act = (label, action, cls) => {
        const b = e('button', cls || 'hqBtn', label); b.type = 'button';
        b.onclick = async () => { const r = await o.call(action).catch(() => null); if (!root.isConnected) return; say(r?.ok ? '' : errorText(r?.error || 'unavailable', o.lang)); stamp = ''; await load(); };
        return b;
      };
      if (card.stopped) money.append(e('p', 'hqWarn', l('PARADA DE EMERGÊNCIA ligada: nenhum pedido pago sai.', 'EMERGENCY STOP is on: nothing paid is sent.')), act(l('Desligar a parada', 'Lift the stop'), 'company-unstop'));
      else money.append(act(l('Parar todo gasto com IA', 'Stop all AI spending'), 'company-stop'));
      if (card.overrun > 0 || card.overrun === 0) money.append(e('p', 'hqWarn', l('Um pedido custou mais do que foi reservado (diferença ', 'A request cost more than was reserved (difference ') + usd(card.overrun) + l('). O uso pago está retido.', '). Paid use is held.')), act(l('Conferi, liberar', 'I checked, allow'), 'company-overrun-ack'));
      if (card.clockBack) money.append(e('p', 'hqWarn', l('O relógio deste Mac está atrás do último dia com gasto. O dia continua sendo o último contado, até a data alcançá-lo.', 'This Mac\'s clock is behind the last day with spending. The day stays the last one counted until the date catches up.')));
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
    return { refresh: () => { if (root.isConnected) void load(); }, openLine: id => { if (!root.isConnected) return false; const x = data.lines.find(y => y.id === id); if (x) lineSeen(x); stamp = ''; void load().then(() => showLine(id)); return true; }, note: text => { if (!root.isConnected) return false; say(text); stamp = ''; void load(); return true; } };
  }
  const api = { mount, errorText, noException, live };
  if (node) module.exports = api;
  global.JarvisHQ = api;
})(typeof window !== 'undefined' ? window : globalThis);
