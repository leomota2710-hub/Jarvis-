// The run on the big stage: the way he ran rises in three dimensions while its
// figures count up beside it. cinema.js holds the stage, route.js does the sums.
(function (global) {
  'use strict';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const TAU = Math.PI * 2, STEPS = 7, DRAW = 3600;
  const clock = s => { const n = Math.round(s), h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), x = String(n % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
  // Slow to fast in one hue, from deep blue to almost white.
  const SHADE = Array.from({ length: STEPS }, (_, i) => { const t = i / (STEPS - 1); return 'rgb(' + [58 + 180 * t, 104 + 140 * t, 178 + 77 * t].map(Math.round) + ')'; });
  // Which shade each stretch gets: by where its speed falls among all of the run.
  function shades(parts) {
    const known = parts.flat().map(p => p.speed).filter(v => v > .3).sort((a, b) => a - b); if (known.length < 20) return null;
    const lo = known[Math.floor(known.length * .08)], hi = known[Math.floor(known.length * .92)]; if (hi - lo < .15) return null;
    return v => v > .3 ? Math.max(0, Math.min(STEPS - 1, Math.floor((v - lo) / (hi - lo) * STEPS))) : 0;
  }
  // canvas, shape from route.js, {performance()}. Runs only while it is seen.
  function draw(canvas, shape, o) {
    const ctx = canvas.getContext('2d'), still = global.matchMedia('(prefers-reduced-motion: reduce)'), eco = () => o.performance() === 'eco';
    const all = shape.parts.flat(), shade = shades(shape.parts), lift = shape.climbs > 4 ? Math.min(6, shape.span * .34 / shape.climbs) : 0;
    let raf = 0, dead = false, begun = 0, last = 0, w = 0, h = 0, dpr = 1, angle = -.5, drag = null;
    const count = all.length;
    function frame(progress) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const k = Math.min(w * .43, h * .56) / shape.span, cos = Math.cos(angle), sin = Math.sin(angle), tilt = .52, cx = w / 2, cy = h * .56;
      const at = (p, z) => { const x = p.x * cos - p.y * sin, y = p.x * sin + p.y * cos, d = 1 / (1 + y / shape.span * .20); return [cx + x * k * d, cy - y * k * tilt * d - z * lift * k * .8 * d]; };
      const upTo = progress * count; let i = 0, tip = null;
      const bands = SHADE.map(() => new Path2D()), curtain = new Path2D(), ground = new Path2D();
      for (const part of shape.parts) {
        let before = null; const wall = [];
        for (const p of part) {
          if (i++ > upTo) break;
          const top = at(p, p.z), base = at(p, 0); wall.push([top, base]);
          if (before) { const path = bands[shade ? shade(p.speed) : STEPS - 2]; path.moveTo(before[0], before[1]); path.lineTo(top[0], top[1]); ground.lineTo(base[0], base[1]); } else ground.moveTo(base[0], base[1]);
          before = top; tip = [top, base];
        }
        if (lift && wall.length > 1) for (let j = 1; j < wall.length; j++) { const [a, b] = wall[j - 1], [c, d] = wall[j]; curtain.moveTo(a[0], a[1]); curtain.lineTo(c[0], c[1]); curtain.lineTo(d[0], d[1]); curtain.lineTo(b[0], b[1]); curtain.closePath(); }
      }
      ctx.lineJoin = ctx.lineCap = 'round';
      if (lift) { ctx.fillStyle = 'rgba(96,156,232,.10)'; ctx.fill(curtain); }
      ctx.strokeStyle = 'rgba(120,170,235,.28)'; ctx.lineWidth = 1; ctx.stroke(ground);
      ctx.globalAlpha = .16; ctx.lineWidth = 11; bands.forEach((p, n) => { ctx.strokeStyle = SHADE[n]; ctx.stroke(p); });
      ctx.globalAlpha = 1; ctx.lineWidth = 3.4; bands.forEach((p, n) => { ctx.strokeStyle = SHADE[n]; ctx.stroke(p); });
      if (tip && progress < 1) { const g = ctx.createRadialGradient(tip[0][0], tip[0][1], 0, tip[0][0], tip[0][1], 22); g.addColorStop(0, '#fff'); g.addColorStop(.2, 'rgba(214,232,255,.75)'); g.addColorStop(1, 'rgba(120,170,235,0)'); ctx.fillStyle = g; ctx.fillRect(tip[0][0] - 22, tip[0][1] - 22, 44, 44); }
      if (progress >= 1 && !shape.hidden) for (const [p, open] of [[all[0], true], [all[count - 1], false]]) { const [x, y] = at(p, p.z); ctx.beginPath(); ctx.arc(x, y, 5.5, 0, TAU); ctx.fillStyle = open ? '#04070e' : '#fff'; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    }
    function fit() { w = canvas.clientWidth; h = canvas.clientHeight; if (!w || !h) return; dpr = Math.min(global.devicePixelRatio || 1, eco() ? 1 : 1.6); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); if (!raf) frame(1); wake(); }
    function tick(now) {
      raf = 0; if (dead || !canvas.isConnected || document.hidden) return;
      if (!begun) begun = last = now;
      const drawing = now - begun < DRAW, gap = 1000 / (drawing || drag ? 40 : 20);
      if (now - last >= gap - 3 || now === begun) { const dt = Math.min(.1, (now - last) / 1000); last = now; if (!drag) angle += dt * (drawing ? .22 : .07); const t = Math.min(1, (now - begun) / DRAW); frame(1 - Math.pow(1 - t, 2.2)); }
      raf = requestAnimationFrame(tick);
    }
    function wake() {
      if (dead || raf || !w) return;
      if (still.matches || eco()) { if (!drag) frame(1); return; }
      last = 0; raf = requestAnimationFrame(t => { last = t; tick(t); });
    }
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, angle }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!drag) return; angle = drag.angle + (e.clientX - drag.x) * .008; if (!raf) frame(1); });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
    const watch = new ResizeObserver(fit); watch.observe(canvas); document.addEventListener('visibilitychange', wake);
    return { paced: !!shade, raised: lift, stop() { dead = true; cancelAnimationFrame(raf); watch.disconnect(); document.removeEventListener('visibilitychange', wake); } };
  }
  // A figure that counts up to its value; at once when motion is reduced.
  function count(node, value, show, still) {
    if (still) { node.textContent = show(value); return; }
    const begin = performance.now(), run = now => { const t = Math.min(1, (now - begin) / 1100), e = 1 - Math.pow(1 - t, 3); node.textContent = show(value * e); if (t < 1 && node.isConnected) requestAnimationFrame(run); };
    node.textContent = show(0); requestAnimationFrame(run); setTimeout(() => { node.textContent = show(value); }, 1250);
  }
  // o: {run, lang, trim, covered, performance, reveal()}. run comes from JarvisGarmin.runs.
  function build(o) {
    const pt = o.lang === 'pt', l = (a, b) => pt ? a : b, r = o.run, node = el('article', 'runScene'), left = el('div', 'runWay'), right = el('div', 'runFigures'), still = global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const n = (v, d) => v.toLocaleString(pt ? 'pt-BR' : 'en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }), pace = global.JarvisGarmin.paceText;
    const status = el('p', 'runStatus', l('Buscando o trajeto no Garmin…', 'Fetching the route from Garmin…')); status.setAttribute('role', 'status'); left.append(status);
    let view = null, gone = false;
    if (o.covered) {
      const b = el('button', 'cinButton', l('Mostrar os números na câmera', 'Show the figures on camera')); b.type = 'button'; b.addEventListener('click', o.reveal);
      right.append(el('p', 'runCovered', l('Os números desta corrida estão cobertos durante a gravação.', 'The figures of this run are covered while you record.')), b);
    } else {
      const when = new Date(r.start + (r.gmt ? 'Z' : '')), big = el('p', 'runDistance'), value = el('b'), stats = el('dl', 'runStats');
      right.append(el('p', 'cinKicker', new Intl.DateTimeFormat(pt ? 'pt-BR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', ...(r.gmt ? { timeZone: 'UTC' } : {}) }).format(when) + (r.gmt ? ' GMT' : '')));
      if (r.unsure) right.append(el('p', 'cinNote', l('Ordem incerta: o Garmin não deu o fuso de uma corrida próxima.', 'Order uncertain: Garmin gave no time zone for a run close to this one.')));
      if (r.km !== null) { big.append(value, el('span', '', ' km')); right.append(big); count(value, r.km, v => n(v, 2), still); }
      for (const [name, v, show] of [[l('Tempo', 'Time'), r.seconds, clock], [l('Ritmo', 'Pace'), r.pace, v => pace(v) + ' /km'], [l('Coração', 'Heart rate'), r.heart, v => n(v, 0) + ' bpm'], [l('Subida', 'Climb'), r.climb, v => n(v, 0) + ' m']]) {
        if (v === null) continue; const box = el('div'), dd = el('dd'); box.append(el('dt', '', name), dd); stats.append(box); count(dd, v, show, still);
      }
      right.append(stats);
    }
    function splits(list) {
      if (o.covered || list.length < 2) return;
      const box = el('section', 'runSplits'), rows = list.map(s => ({ ...s, pace: s.seconds / s.km })), whole = rows.filter(s => s.km === 1), best = Math.min(...(whole.length ? whole : rows).map(s => s.pace)), worst = Math.max(...rows.map(s => s.pace));
      box.append(el('h3', '', l('Cada quilômetro', 'Each kilometre')));
      const table = el('ol');
      rows.forEach((s, i) => {
        const row = el('li'), track = el('span', 'cinTrack'), fill = el('i'); if (s.pace === best && s.km === 1) row.className = 'best';
        // Longer is faster. The shortest bar is not zero, so the values stand beside it.
        fill.style.width = (worst - best < 1 ? 100 : 38 + 62 * (worst - s.pace) / (worst - best)) + '%'; fill.style.animationDelay = Math.min(900, i * 45) + 'ms'; track.append(fill);
        row.append(el('span', 'runKm', s.km === 1 ? String(i + 1) : n(s.km, 1)), track, el('b', '', pace(s.pace)), el('span', 'runBeat', s.heart ? n(s.heart, 0) + ' bpm' : '')); table.append(row);
      });
      box.append(table, el('p', 'cinNote', l('Barra maior, quilômetro mais rápido.', 'Longer bar, faster kilometre.'))); right.append(box);
    }
    node.append(left, right);
    return { node,
      route(records) {
        if (gone) return false;
        const shape = global.JarvisRoute.shape(records, { hide: o.trim, turn: 1 + Math.random() * 4 }); splits(global.JarvisRoute.splits(records));
        if (!shape) { status.textContent = o.trim ? l('Trajeto oculto: a corrida ficou toda perto do início ou do fim.', 'Route hidden: the whole run stayed close to its start or end.') : l('Esta corrida não tem GPS, então não há trajeto para mostrar.', 'This run has no GPS, so there is no route to show.'); return false; }
        const canvas = el('canvas'); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', l('Trajeto da corrida em três dimensões', 'The route of the run in three dimensions')); left.prepend(canvas); view = draw(canvas, shape, o);
        const notes = [view.paced ? l('Trecho mais claro, mais rápido', 'Lighter is faster') : '', view.raised >= 1.5 ? l('altura ampliada ', 'height drawn ') + n(view.raised, 0) + '×' : '', o.trim ? l('início e fim ocultos', 'start and end hidden') : ''].filter(Boolean).join(' · ');
        status.textContent = notes; return true;
      },
      fail(message) { if (!gone) status.textContent = message; },
      stop() { gone = true; view?.stop(); } };
  }
  const api = { build, shades, clock };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisRunScene = api;
})(typeof window !== 'undefined' ? window : globalThis);
