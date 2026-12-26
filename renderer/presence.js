// JARVIS's body on the home screen, in the chat and on the stage: decides when
// the stardust is drawn, how often, and what it reacts to. It stops when nobody
// can see it. Loaded after app.js, whose settings and voices it uses.
(function () {
  'use strict';
  const LOOKS = ['stardust', 'mind'], wrap = $('#orbWrap'), art = $('#blackHoleArt'), still = matchMedia('(prefers-reduced-motion: reduce)');
  if (!LOOKS.includes(settings.look)) settings.look = 'stardust';
  const canvas = document.createElement('canvas'); canvas.id = 'stardust'; canvas.setAttribute('aria-hidden', 'true');
  // What he sees are plain canvases. The graphics chip draws out of sight and is
  // copied here, because macOS showed nothing of its own canvases. If the copy
  // is empty too, the processor draws the same thing with fewer points.
  const pen = canvas.getContext('2d'), chip = document.createElement('canvas'), chipFigure = document.createElement('canvas');
  const probe = document.createElement('canvas'); probe.width = 48; probe.height = 30; const probePen = probe.getContext('2d', { willReadFrequently: true });
  const D = JarvisStardust, N = JarvisNeuralCore, grid = window.JarvisWorldGrid;
  let neuralGraph = null;
  let dust = null, frame = 0, last = 0, clock = 0, seen = true, slowness = 0, relief = 1;
  // The figure: his own picture, shown only when he asks for it.
  const figureCanvas = document.createElement('canvas'); figureCanvas.id = 'figure'; figureCanvas.setAttribute('aria-hidden', 'true');
  const figurePen = figureCanvas.getContext('2d');
  let spots = null, soft = false, dustSeen = 0, figureSeen = 0, figureImage = null;
  let figure = null, wanted = false, busyUntil = 0, figureRequest = 0, choosing = false;
  const sound = JarvisLoudness.create({ Context: window.AudioContext, Offline: window.OfflineAudioContext, bandsFrom: D.bandsFrom });
  window.JarvisLight = sound;

  const performance_ = () => document.body.dataset.effectivePerformance || settings.performanceMode || 'balanced';
  const on = () => settings.look === 'stardust';
  const showing = () => !!figure && (wanted || figure.state.gather > .001);
  const visible = () => (on() || showing()) && seen && !document.hidden && art.getClientRects().length > 0 && !document.body.classList.contains('mini');
  function state() {
    const waking = document.body.classList.contains('awakening') || document.body.classList.contains('materialising');
    if (waking && !wrap.dataset.wakeStart) return 'asleep';
    return wrap.dataset.state || 'idle';
  }
  const busy = s => /speaking|listening|thinking|working/.test(s) || (on() && dust.state.open < .97) || (showing() && figure.state.gather % 1 > 0);
  // The subject stays for a while after the answer, then he is the globe of dust again.
  function topic(s) { if (/speaking|thinking/.test(s)) busyUntil = performance.now() + 20000; return performance.now() < busyUntil ? wrap.dataset.voidMode : 'neural'; }
  function streams() {
    const c = typeof realtimeClient === 'object' ? realtimeClient : null;
    return { voice: c?._audio?.srcObject || null, ear: c?._mic || (typeof recStream === 'object' ? recStream : null) };
  }
  function fit(shown, sharp) {
    const k = Math.min(window.devicePixelRatio || 1, sharp) * relief, w = art.clientWidth, h = art.clientHeight, a = Math.max(1, Math.round(w * k)), b = Math.max(1, Math.round(h * k));
    if (shown.width !== a || shown.height !== b) { shown.width = a; shown.height = b; } return w / Math.max(1, h);
  }
  function copy(body, from, to, zoom) { body.size(to.canvas.width, to.canvas.height); body.draw(zoom); to.clearRect(0, 0, to.canvas.width, to.canvas.height); to.drawImage(from, 0, 0); }
  // Is there any light in what was just put on the page?
  function lit(shown) {
    probePen.clearRect(0, 0, 48, 30); probePen.drawImage(shown, 0, 0, 48, 30); const d = probePen.getImageData(0, 0, 48, 30).data; let best = 0, sum = 0; for (let i = 0; i < d.length; i += 4) { const v = Math.max(d[i], d[i + 1], d[i + 2]) * d[i + 3] / 255; best = Math.max(best, v); sum += v; } return best > 40 && sum > 600;
  }
  function processor(why) { if (soft) return; soft = true; console.info('JARVIS is drawn by the processor: ' + why); if (figure && figureImage) { const was = figure.state; figure = JarvisFigure.simple(figureImage); if (figure) Object.assign(figure.state, was); } dust = processorDust(dust?.state); tellHow(); }
  function processorDust(was) { spots = spots || D.places(7600, grid ? (a, b) => grid.at(a, b) > 0 : () => true); const st = was || D.start(); let share = 1; return { state: st, soft: true, share: n => { share = n; }, step: (a, b, c, d) => D.step(st, a, b, c, d), draw: zoom => D.flat(pen, spots, st, zoom, Math.round(5200 * Math.max(.6, share))) }; }
  function paint(dt) {
    const s = state(), q = D.quality(performance_(), busy(s)); let heard = null; try { heard = sound.now(s, streams(), clock); } catch { /* the light can do without the sound */ }
    if (showing()) {
      figure.share(q.share); figure.step(s, heard, dt, wanted); const zoom = Math.min(1.04, fit(figureCanvas, q.sharp) * 1.35);
      if (soft) figure.draw(figurePen, zoom); else { copy(figure, chipFigure, figurePen, zoom); if (!figureSeen && figure.state.gather >= 1) { figureSeen = 1; if (!lit(figureCanvas)) processor('the figure came back empty'); } }
    }
    // While she stands there the stardust rests; it is what she is made of.
    if (on() && dust && !(showing() && wanted)) {
      dust.share(q.share); dust.step(s, heard, dt, topic(s)); const wide = fit(canvas, q.sharp), zoom = art.clientHeight < 120 ? .8 : Math.min(.74, .45 * wide);
      const blend = N.weight(dust.state);
      if (blend >= .999) pen.clearRect(0, 0, canvas.width, canvas.height);
      else {
        if (soft) dust.draw(zoom); else { copy(dust, chip, pen, zoom); if (!dustSeen && dust.state.open > .9) { dustSeen = 1; if (!lit(canvas)) processor('the stardust came back empty'); } }
        if (blend > .001) {
          pen.save(); pen.globalCompositeOperation = 'destination-out'; pen.globalAlpha = blend;
          pen.fillStyle = '#000'; pen.fillRect(0, 0, canvas.width, canvas.height); pen.restore();
        }
      }
      if (blend > .001) {
        neuralGraph = neuralGraph || N.createGraph();
        N.draw(pen, neuralGraph, dust.state, { zoom, alpha: blend, share: q.share * relief });
      }
    }
    if (figure && !showing() && figureCanvas.isConnected) { figureCanvas.remove(); document.body.classList.remove('figure'); }
  }
  // A still picture of where the movement would have led.
  function settle() { for (let i = 0; i < 90; i++) { if (on()) dust.step(state(), null, .1, topic(state())); if (showing()) figure.step(state(), null, .1, wanted); } paint(0); }
  function loop(now) {
    frame = 0; if (!visible()) { rest(); return; }
    const fps = D.quality(performance_(), busy(state())).fps;
    if (!fps || still.matches) { settle(); rest(); return; }
    if (now - last >= 1000 / fps - 4) {
      const gap = last ? now - last : 0, dt = Math.min(.1, gap / 1000); last = now; clock += dt;
      try { paint(dt); } catch (err) { if (soft) throw err; processor(String(err && err.message || err)); }
      // Where pictures keep coming late, fewer pixels and less fine detail are drawn before anything stutters.
      slowness = gap > 1900 / fps ? slowness + 1 : Math.max(0, slowness - .2); if (slowness > 25 && relief > .5) { relief -= .2; slowness = 0; }
    }
    frame = requestAnimationFrame(loop);
  }
  function rest() { if (frame) cancelAnimationFrame(frame); frame = 0; last = 0; sound.close(); }
  function sync() {
    document.body.classList.toggle('stardust', on());
    if (on() && !canvas.isConnected) art.prepend(canvas); else if (!on()) canvas.remove();
    if (!visible()) { rest(); return; }
    if (on() && !dust) {
      try { dust = soft ? processorDust() : D.create(chip, { land: grid ? (a, b) => grid.at(a, b) > 0 : null }); }
      catch { processor('WebGL initialisation failed'); }
      if (!dust) processor('no WebGL'); tellHow();
    }
    if (!frame && visible()) frame = requestAnimationFrame(loop);
  }
  // The graphics chip can drop its canvases at any time: the processor takes over.
  for (const c of [chip, chipFigure]) c.addEventListener('webglcontextlost', () => { processor('the graphics chip stopped'); sync(); });
  new MutationObserver(sync).observe(wrap, { attributes: true, attributeFilter: ['data-state', 'data-void-mode', 'data-wake-start', 'class'] });
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-view', 'data-performance', 'data-effective-performance'] });
  new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; sync(); }).observe(art);
  new ResizeObserver(() => { if (!frame) sync(); }).observe(art);
  document.addEventListener('visibilitychange', sync); still.addEventListener?.('change', sync);

  function tellHow() { const el = $('#bodyHow'); if (el) el.textContent = 'Neural Constellation: Canvas 2D with 3D perspective. Other forms: ' + (soft ? 'processor' : 'graphics chip') + '.'; }

  // ---------- The figure ----------
  const pt = () => lastLang === 'pt', api = window.jarvisAPI?.figure;
  const load = url => new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error('unreadable')); im.src = url; });
  function known(is, exists = is) { $('#figureBtn').hidden = !is; $('#figureForget').hidden = !exists; $('#figureChoose').textContent = exists ? 'Choose another file' : 'Choose its file'; }
  async function take(url, request) {
    const image = await load(url); if (request !== figureRequest) return false;
    let next = null;
    try { next = soft ? null : JarvisFigure.create(chipFigure, image); } catch { /* use the processor */ }
    if (!next) {
      next = JarvisFigure.simple(image); if (!next) return false;
      if (!soft) processor('no WebGL for the figure');
    }
    figureImage = image; figureSeen = 0; figure = next; return true;
  }
  async function showFigure(want) {
    if (choosing) return { ok: false, error: pt() ? 'Aguarde a escolha do arquivo.' : 'Wait for the file selection.' };
    const request = ++figureRequest;
    if (want && !figure) {
      const r = api ? await api.read().catch(() => null) : null;
      if (request !== figureRequest) return { ok: false, error: 'Superseded' };
      if (!r?.ok) { known(false, !!r?.exists); return { ok: false, error: pt() ? 'A figura local não está disponível.' : 'The local figure is not available.' }; }
      const good = await take(r.url, request).catch(() => false);
      if (request !== figureRequest) return { ok: false, error: 'Superseded' };
      if (!good) { known(false, true); return { ok: false, error: pt() ? 'Não consigo desenhar esse arquivo neste Mac.' : 'I cannot draw that file on this Mac.' }; }
      known(true);
    }
    wanted = !!want; $('#figureBtn').setAttribute('aria-pressed', String(wanted)); $('#figureBtn').textContent = wanted ? 'Exit Humanoid' : 'Humanoid';
    if (wanted) { document.body.classList.add('figure'); if (!figureCanvas.isConnected) art.append(figureCanvas); }
    document.body.classList.toggle('figureOn', wanted); sync(); return { ok: true };
  }
  $('#figureBtn').addEventListener('click', () => { void JarvisStage.go('figure', { on: !wanted }, { by: 'click' }).then(r => { if (!r.ok) addMsg('assistant', r.error); }); });
  function resetFigure() {
    wanted = false; figure = null; figureImage = null;
    figureCanvas.remove(); document.body.classList.remove('figure', 'figureOn');
    $('#figureBtn').setAttribute('aria-pressed', 'false'); $('#figureBtn').textContent = 'Humanoid'; sync();
  }
  async function fileAction(action) {
    if (choosing) return;
    choosing = true; const request = ++figureRequest;
    $('#figureChoose').disabled = $('#figureForget').disabled = true;
    try { await action(request); }
    finally { choosing = false; $('#figureChoose').disabled = $('#figureForget').disabled = false; }
  }
  $('#figureChoose').addEventListener('click', () => void fileAction(async request => {
    const note = $('#figureNote'), r = api ? await api.choose().catch(() => ({ ok: false, error: 'failed' })) : { ok: false, error: 'missing' };
    if (r.cancelled) return;
    if (!r.ok) { note.textContent = r.error === 'not a figure' ? 'That is not a humanoid file. It is one wide PNG with three parts side by side.' : 'That file could not be read (' + r.error + ').'; return; }
    resetFigure();
    const good = await take(r.url, request).catch(() => false); known(good, true);
    note.textContent = good ? 'Ready. Say or type "humanoid mode", or use the Humanoid button on the home screen.' : 'That file could not be drawn. Choose another file or remove it.';
  }));
  $('#figureForget').addEventListener('click', () => void fileAction(async () => {
    const r = await api?.forget().catch(() => null);
    if (!r?.ok) { $('#figureNote').textContent = 'Could not remove the file. Try again.'; return; }
    resetFigure(); known(false); $('#figureNote').textContent = 'Removed from this Mac’s JARVIS.';
  }));
  void api?.read().then(r => { if (!figureRequest) { known(!!r?.ok, !!(r?.ok || r?.exists)); if (!r?.ok && r?.exists) $('#figureNote').textContent = 'Stored figure cannot be read. Choose another file or remove it.'; } }).catch(() => {});

  const plain = () => document.body.classList.toggle('plain', settings.smooth === false); plain();
  function fill() { $('#bodyLook').value = settings.look; $('#smoothUi').checked = settings.smooth !== false; }
  function save() { settings.smooth = $('#smoothUi').checked; plain(); settings.look = LOOKS.includes($('#bodyLook').value) ? $('#bodyLook').value : 'stardust'; sync(); }
  window.JarvisPresence = { sync, on, fill, save, LOOKS, showFigure, figureOn: () => wanted, get running() { return !!frame; }, get sharpness() { return relief; }, get soft() { return soft; } };
  sync();
})();
