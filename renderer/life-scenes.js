// Two scenes from what he already keeps in JARVIS: his goals as a range of peaks
// made of points, and the company of agents as a constellation around JARVIS.
// Both show saved state only. cinema.js holds the stage; scenes.js opens them.
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const button = (label, fn, cls) => { const b = el('button', cls || 'cinButton', label); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rnd = i => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
  const seedOf = s => [...String(s)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);

  // ---------- Pure parts ----------
  // "Show my goals", "mostra os agentes": 'goals', 'agents' or null for other talk.
  function asks(text) {
    const t = fold(text).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^(?:(?:hey|ok|jarvis|please|por favor|agora|now|can you|could you|voce pode|pode|me|quero ver|i want to see|let me see|let s see|deixa eu ver) )+/, '').replace(/(?: (?:jarvis|please|por favor|sir|agora|now|pra mim|para mim|na tela|on screen))+$/, '');
    const verb = '(?:show|open|display|see|mostra|mostre|mostrar|abre|abra|abrir|ver|veja) (?:me )?', the = '(?:(?:the|my|all|a|as|o|os|minhas?|meus?|todas|todos|of|de|da|das|dos) )*';
    if (new RegExp('^' + verb + the + '(?:goals?|metas?|objetivos?|mountains?|montanhas?)(?: ' + the + '(?:goals?|metas?))?$').test(t) || /^(?:my goals|minhas metas)$/.test(t)) return 'goals';
    if (new RegExp('^' + verb + the + '(?:agents?|agentes?|company|empresa|constellation|constelacao)(?: ' + the + '(?:agents?|agentes?))?$').test(t) || /^(?:my agents|meus agentes)$/.test(t)) return 'agents';
    return null;
  }
  // Which of these names a sentence is about, or -1. A tie means none.
  function named(sentence, names) {
    const said = ' ' + fold(sentence).replace(/[^a-z0-9]+/g, ' ') + ' '; let best = -1, top = 0, tie = false;
    names.forEach((name, i) => {
      const words = [...new Set(fold(name).match(/[a-z0-9]{4,}/g) || [])]; if (!words.length) return;
      const share = words.filter(w => said.includes(' ' + w + ' ')).length / words.length;
      if (share > top) { top = share; best = i; tie = false; } else if (share === top && share > 0) tie = true;
    });
    return top >= .5 && !tie ? best : -1;
  }
  // Checked steps over all steps; a finished goal is at the summit.
  const climbed = g => g.status === 'completed' ? 1 : g.milestones.length ? g.milestones.filter(m => m.done).length / g.milestones.length : 0;
  // What to draw for the company: every team, who works in it, who is busy now.
  function crew(agents, missions, Company, live) {
    const now = live(missions), nodes = Company.TEAMS.map(t => ({ id: t.id, pt: t.pt, en: t.en, people: [] })), own = { id: 'custom', pt: 'Seus agentes', en: 'Your agents', people: [] };
    for (const a of agents) { if (a.id === 'chief') continue; const t = Company.teamOf(a); (nodes.find(n => t && n.id === t.id) || own).people.push({ id: a.id, name: a.name, busy: now.person === a.id }); }
    if (own.people.length) nodes.push(own);
    for (const n of nodes) n.busy = !!now.mission && (now.at === n.id || n.people.some(p => p.busy));
    return { nodes, mission: now.mission, planning: !!now.mission && !now.at };
  }

  // ---------- A canvas that runs only while it is seen ----------
  // paint(ctx, w, h, seconds, dt) returns true while something is still moving fast.
  function stage(canvas, performance, paint) {
    const ctx = canvas.getContext('2d'), still = global.matchMedia('(prefers-reduced-motion: reduce)'); let raf = 0, last = 0, w = 0, h = 0, dpr = 1, dead = false, lively = true, t = 0;
    const calm = () => still.matches || performance() === 'eco';
    function draw(dt) { t += dt; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); lively = paint(ctx, w, h, t, dt, calm()); }
    function tick(now) {
      raf = 0; if (dead || document.hidden || !canvas.isConnected) return;
      if (now - last >= 1000 / (lively ? 40 : 20) - 3) { const dt = Math.min(.08, (now - last) / 1000); last = now; draw(dt); }
      raf = requestAnimationFrame(tick);
    }
    function wake() { if (dead || !w) return; if (calm()) { draw(5); return; } if (!raf) { last = performance_now(); raf = requestAnimationFrame(tick); } }
    const performance_now = () => global.performance.now();
    function fit() { w = canvas.clientWidth; h = canvas.clientHeight; if (!w || !h) return; dpr = Math.min(global.devicePixelRatio || 1, performance() === 'eco' ? 1 : 1.6); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); draw(0); wake(); }
    const watch = new ResizeObserver(fit); watch.observe(canvas); document.addEventListener('visibilitychange', wake);
    return { wake, size: () => [w, h], stop() { dead = true; cancelAnimationFrame(raf); watch.disconnect(); document.removeEventListener('visibilitychange', wake); } };
  }

  // ---------- Goals ----------
  const PW = 900, PH = 620;
  // The surface of one mountain: x and z from -1 to 1, height from 0 to 1.
  function surface(seed) {
    const a = rnd(seed) * 6, b = rnd(seed + 3) * 6, c = rnd(seed + 7) * 6;
    return (x, z) => {
      const r = Math.hypot(x, z * .9), th = Math.atan2(z, x), ridge = .5 + .5 * Math.cos(th * 5 + a + 1.6 * Math.sin(r * 4 + b)), fine = Math.sin(x * 17 + a) * Math.sin(z * 15 + b) + .5 * Math.sin(x * 37 + c) * Math.sin(z * 33 + a);
      const cone = Math.max(0, 1 - r); return Math.max(0, Math.pow(cone, 1.35) * (.80 + .20 * ridge * (.35 + r)) * 1 + fine * .035 * Math.min(1, r * 5) * cone * 1.6);
    };
  }
  const flat = (x, y, z) => { const d = 1 / (1 + z * .16); return [PW / 2 + x * PW * .47 * d, PH * .80 - y * PH * .72 * d - z * PH * .13]; };
  // Drawn once for each goal; later frames only move the picture.
  function mountain(goal) {
    const c = document.createElement('canvas'); c.width = PW; c.height = PH; const ctx = c.getContext('2d'), at = surface(seedOf(goal.id || goal.title)), done = goal.status === 'completed', ROWS = 74;
    // From the back row to the front one, so that near slopes hide what lies behind.
    for (let i = 0; i < ROWS; i++) {
      const z = 1 - 2 * i / (ROWS - 1), line = [];
      for (let x = -1; x <= 1.0001; x += .0085) line.push([x, at(x, z)]);
      ctx.beginPath(); line.forEach(([x, y], k) => { const p = flat(x, y, z); k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
      const end = flat(1, 0, z), start = flat(-1, 0, z); ctx.lineTo(end[0], end[1] + 30); ctx.lineTo(start[0], start[1] + 30); ctx.closePath(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,.93)'; ctx.fill(); ctx.globalCompositeOperation = 'source-over';
      line.forEach(([x, y], k) => {
        if (y < .004 && Math.hypot(x, z) > .97) return;
        const p = flat(x + (rnd(i * 251 + k) - .5) * .004, y, z), slope = (at(x + .02, z) - at(x - .02, z)) / .04, lit = Math.max(0, Math.min(1, .52 - slope * .34)), alpha = (.26 + .86 * lit * lit) * Math.min(1, (1 - Math.hypot(x, z * .9)) * 5 + .06) * (.45 + .55 * y + .12);
        ctx.fillStyle = done ? 'rgba(226,240,255,' + alpha + ')' : 'rgba(' + Math.round(110 + 110 * y) + ',' + Math.round(158 + 72 * y) + ',' + Math.round(226 + 26 * y) + ',' + alpha + ')';
        const s = 1.25 + rnd(k * 7 + i) * .95; ctx.fillRect(p[0], p[1], s, s);
      });
    }
    // The way up, on the side that faces him.
    const way = Array.from({ length: 81 }, (_, k) => { const u = k / 80, r = .80 * (1 - u), th = -Math.PI / 2 + .62 * Math.sin(u * 8.5) * (1 - u * .4), x = r * Math.cos(th), z = r * Math.sin(th); return flat(x, at(x, z) + .008, z); });
    return { picture: c, way };
  }
  const along = (way, u) => { const f = Math.max(0, Math.min(1, u)) * 80, i = Math.min(79, Math.floor(f)), k = f - i; return [way[i][0] + (way[i + 1][0] - way[i][0]) * k, way[i][1] + (way[i + 1][1] - way[i][1]) * k]; };

  // o: {goals (in order), lang, covered, reveal(), performance(), today, date(key), start}
  function goals(o) {
    const pt = o.lang === 'pt', l = (a, b) => pt ? a : b, node = el('article', 'goalScene'), view = el('div', 'goalView'), canvas = el('canvas'), card = el('section', 'goalCard'), row = el('div', 'goalPick');
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', l('Suas metas como montanhas', 'Your goals as mountains')); view.append(canvas); node.append(view, card, row);
    const list = o.goals.map(g => ({ g, part: climbed(g), art: null })); let at = Math.max(0, o.start || 0), eye = at, grown = 0, seen = 0;
    const picks = list.map(({ g }, i) => { const b = button(o.covered ? l('Meta ', 'Goal ') + (i + 1) : g.title, () => focus(i), 'goalName'); row.append(b); return b; });
    function paint(ctx, w, h, t, dt, calm) {
      const k = 1 - Math.exp(-dt * 4.2); eye += (at - eye) * k; seen = Math.min(1, seen + dt / 1.0); grown += (1 - grown) * (1 - Math.exp(-dt * 1.7)); if (calm) { eye = at; seen = grown = 1; }
      const size = Math.min(w / PW * .82, h / PH * 1.02);
      const order = list.map((x, i) => [Math.abs(i - eye), i]).filter(x => x[0] < 3.4).sort((a, b) => b[0] - a[0]);
      for (const [far, i] of order) {
        const x = list[i], near = Math.max(0, 1 - far), s = size * (1 / (1 + far * .62)), cx = w / 2 + (i - eye) * w * .33 / (1 + far * .12), base = h * .98 - Math.min(3, far) * h * .115;
        if (!x.art) x.art = mountain(x.g);
        const left = cx - PW / 2 * s, top = base - PH * .93 * s; ctx.globalAlpha = seen * Math.max(.12, 1 - far * .36) * (x.g.status === 'paused' ? .55 : 1);
        ctx.drawImage(x.art.picture, left, top, PW * s, PH * s);
        if (near < .05) continue;
        const spot = u => { const p = along(x.art.way, u); return [left + p[0] * s, top + p[1] * s]; }, trace = (a, b) => { ctx.beginPath(); for (let u = a; u < b; u += .0125) { const p = spot(u); u === a ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]); } const e = spot(b); ctx.lineTo(e[0], e[1]); };
        const up = x.part * grown; ctx.globalAlpha = near * seen; ctx.lineCap = ctx.lineJoin = 'round';
        if (x.part < 1) { trace(x.part, 1); ctx.setLineDash([2, 7]); ctx.strokeStyle = 'rgba(190,215,250,.55)'; ctx.lineWidth = 1.8; ctx.stroke(); ctx.setLineDash([]); }
        if (up > .003) { trace(0, up); ctx.strokeStyle = 'rgba(150,200,255,.22)'; ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = '#eaf4ff'; ctx.lineWidth = 3; ctx.stroke(); }
        const n = x.g.milestones.length; for (let m = 1; m <= n; m++) { const p = spot(m / n), on = m / n <= up + .001; ctx.beginPath(); ctx.arc(p[0], p[1], on ? 4.4 : 3.8, 0, TAU); ctx.fillStyle = on ? '#fff' : '#060b16'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = on ? '#fff' : 'rgba(190,215,250,.8)'; ctx.stroke(); }
        // Where he stands today.
        const p = spot(up), r = 15 + (calm ? 0 : 5 * Math.sin(t * 2)), g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); g.addColorStop(0, '#fff'); g.addColorStop(.22, 'rgba(210,232,255,.85)'); g.addColorStop(1, 'rgba(120,175,245,0)'); ctx.fillStyle = g; ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1; return Math.abs(at - eye) > .004 || seen < 1 || grown < .985;
    }
    const run = stage(canvas, o.performance, paint);
    function write() {
      const { g } = list[at], open = g.milestones.filter(m => !m.done), next = open.slice().sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))[0]; card.replaceChildren();
      picks.forEach((b, i) => b.setAttribute('aria-pressed', String(i === at)));
      if (o.covered) { card.append(el('p', 'goalLine', l('Suas metas estão cobertas durante a gravação.', 'Your goals are covered while you record.')), button(l('Mostrar na câmera', 'Show on camera'), o.reveal)); return; }
      const late = g.due && g.due < o.today && g.status === 'active', count = g.milestones.length;
      card.append(el('h3', '', g.title));
      const facts = [g.status === 'completed' ? l('Meta alcançada', 'Summit reached') : g.status === 'paused' ? l('Em pausa', 'Paused') : '', g.due ? (late ? l('Prazo vencido em ', 'Was due ') : l('Até ', 'By ')) + o.date(g.due) : l('Sem prazo', 'No date'),
        count ? l((count - open.length) + ' de ' + count + (count === 1 ? ' etapa' : ' etapas'), (count - open.length) + ' of ' + count + (count === 1 ? ' step' : ' steps')) : l('Nenhuma etapa escrita', 'No steps written')].filter(Boolean);
      card.append(el('p', 'goalFacts', facts.join(' · ')));
      if (g.blocker) card.append(el('p', 'goalLine', l('Travada por: ', 'Blocked by: ') + g.blocker));
      if (next && g.status !== 'completed') { const p = el('p', 'goalLine'); p.append(el('span', '', l('Próxima etapa ', 'Next step ')), document.createTextNode(next.text + (next.due ? ', ' + o.date(next.due) : ''))); card.append(p); }
    }
    function focus(i) { if (!list[i] || i === at) return; at = i; grown = 0; write(); picks[i].scrollIntoView({ block: 'nearest', inline: 'nearest' }); run.wake(); }
    write();
    return { node, stop: run.stop, move: d => focus((at + d + list.length) % list.length), line(text) { const i = o.covered ? -1 : named(text, o.goals.map(g => g.title)); if (i >= 0) focus(i); } };
  }

  // ---------- The company ----------
  // o: {lang, covered, reveal(), performance(), call() -> {agents, missions}, Company, live, open(mission), office(), status(task)}
  function company(o) {
    const pt = o.lang === 'pt', l = (a, b) => pt ? a : b, node = el('article', 'crewScene'), view = el('div', 'crewView'), canvas = el('canvas'), names = el('div', 'crewNames'), side = el('aside', 'crewSide');
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', l('A empresa de agentes em volta do JARVIS', 'The company of agents around JARVIS')); view.append(canvas, names); node.append(view, side); side.setAttribute('aria-live', 'polite');
    let data = null, stamp = '', timer = 0, dead = false, seen = 0, labels = [];
    const place = (i, n, w, h, t, calm) => { const a = -Math.PI / 2 + i / n * TAU + (calm ? 0 : Math.sin(t * .13) * .05), x = Math.cos(a), y = Math.sin(a); return [w / 2 + x * w * .34, h * .5 + y * h * .345, a]; };
    const dot = (ctx, x, y, r, inner, outer) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, inner); g.addColorStop(1, outer); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    function paint(ctx, w, h, t, dt, calm) {
      if (!data) return false;
      seen = calm ? 1 : Math.min(1, seen + dt / 1.3); const cx = w / 2, cy = h * .5, n = data.nodes.length, any = !!data.mission, out = 1 - Math.pow(1 - seen, 3);
      data.nodes.forEach((team, i) => {
        const full = place(i, n, w, h, t, calm), x = cx + (full[0] - cx) * out, y = cy + (full[1] - cy) * out, on = team.busy; ctx.globalAlpha = seen;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.strokeStyle = on ? 'rgba(190,220,255,.65)' : 'rgba(120,160,215,.16)'; ctx.lineWidth = on ? 1.8 : 1; ctx.stroke();
        dot(ctx, x, y, on ? 46 : 26, on ? 'rgba(190,222,255,.50)' : 'rgba(120,165,230,.24)', 'rgba(90,140,220,0)'); ctx.beginPath(); ctx.arc(x, y, on ? 7 : 5, 0, TAU); ctx.fillStyle = on ? '#fff' : '#8fb2e2'; ctx.fill();
        team.people.forEach((p, k) => {
          const a = k / team.people.length * TAU + i + (calm ? 0 : t * (on ? .16 : .05)), px = x + Math.cos(a) * 52, py = y + Math.sin(a) * 40; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(px, py); ctx.strokeStyle = p.busy ? 'rgba(220,236,255,.8)' : 'rgba(120,160,215,.13)'; ctx.lineWidth = 1; ctx.stroke();
          if (p.busy) dot(ctx, px, py, 18, 'rgba(255,255,255,.75)', 'rgba(150,200,255,0)'); ctx.beginPath(); ctx.arc(px, py, p.busy ? 4 : 2.3, 0, TAU); ctx.fillStyle = p.busy ? '#fff' : 'rgba(160,192,236,.72)'; ctx.fill();
        });
        // Work travels out from JARVIS to whoever has it now.
        if (on && !calm) for (let k = 0; k < 5; k++) { const u = (t * .42 + k / 5) % 1; dot(ctx, cx + (x - cx) * u, cy + (y - cy) * u, 7, 'rgba(255,236,196,' + Math.sin(u * Math.PI) + ')', 'rgba(243,192,120,0)'); }
      });
      const beat = calm ? 0 : Math.sin(t * (any ? 2.6 : 1.1)); ctx.globalAlpha = 1; dot(ctx, cx, cy, 92 + beat * 7, 'rgba(243,192,120,.42)', 'rgba(243,192,120,0)'); dot(ctx, cx, cy, 24 + beat * 2, '#fff6e2', 'rgba(243,192,120,0)');
      if (data.planning && !calm) { const u = t * .5 % 1; ctx.beginPath(); ctx.arc(cx, cy, 24 + u * 74, 0, TAU); ctx.strokeStyle = 'rgba(243,192,120,' + (1 - u) * .55 + ')'; ctx.lineWidth = 1.4; ctx.stroke(); }
      labels.forEach((b, i) => { const p = place(i, n, w, h, calm ? 0 : t, calm); b.style.transform = 'translate(' + (cx + (p[0] - cx) * out).toFixed(1) + 'px,' + (cy + (p[1] - cy) * out + 52).toFixed(1) + 'px) translateX(-50%)'; b.style.opacity = seen; });
      return seen < 1;
    }
    const run = stage(canvas, o.performance, paint);
    function write(missions) {
      names.replaceChildren(...(labels = data.nodes.map(n => { const s = el('span', n.busy ? 'busy' : '', pt ? n.pt : n.en); return s; }))); side.replaceChildren();
      const m = data.mission, last = missions.find(x => x.finished), waiting = missions.filter(x => x.status === 'queued').length;
      side.append(el('p', 'cinKicker', m ? l('Em missão', 'On a mission') : l('Ninguém trabalhando agora', 'Nobody is working right now')));
      if (o.covered && (m || last)) side.append(el('p', 'goalLine', l('As ordens estão cobertas durante a gravação.', 'The orders are covered while you record.')), button(l('Mostrar na câmera', 'Show on camera'), o.reveal));
      else if (m) {
        side.append(el('h3', 'crewGoal', m.goal)); const ol = el('ol', 'crewTasks');
        for (const t of m.tasks) { const li = el('li', t.status === 'running' ? 'on' : t.finished ? 'done' : ''); li.append(el('b', '', t.agent.name), el('span', '', o.status(t))); ol.append(li); }
        if (m.tasks.length) side.append(ol); else side.append(el('p', 'goalLine', l('JARVIS está montando o plano.', 'JARVIS is drawing up the plan.')));
        side.append(button(l('Acompanhar', 'Follow'), () => o.open(m)));
      } else if (last) side.append(el('p', 'goalFacts', l('Última entrega', 'Latest delivery')), el('h3', 'crewGoal', last.goal), button(l('Abrir o resultado', 'Open the result'), () => o.open(last)));
      else side.append(el('p', 'goalLine', l('Dê a primeira ordem falando o nome de uma equipe.', 'Give the first order by naming a team.')));
      if (waiting) side.append(el('p', 'cinNote', waiting + l(' na fila', ' queued')));
    }
    async function load() {
      clearTimeout(timer); if (dead) return;
      if (!document.hidden) {
        const r = await o.call().catch(() => null); if (dead) return;
        if (!r || !r.ok) { if (!data) side.replaceChildren(el('p', 'goalLine', l('A memória local não abriu.', 'Local memory did not open.'))); }
        else { const next = JSON.stringify([r.agents.map(a => a.id), r.missions.map(m => [m.id, m.status, m.step, m.lead, m.tasks.map(t => t.status)])]); if (next !== stamp) { stamp = next; data = crew(r.agents, r.missions, o.Company, o.live); write(r.missions); run.wake(); } }
      }
      timer = setTimeout(load, data && data.mission ? 1500 : 4000);
    }
    void load();
    return { node, stop() { dead = true; clearTimeout(timer); run.stop(); } };
  }
  const api = { asks, named, climbed, crew, goals, company };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisLifeScenes = api;
})(typeof window !== 'undefined' ? window : globalThis);
