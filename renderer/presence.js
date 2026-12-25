// JARVIS's body on the home screen, in the chat and on the stage: decides when
// the stardust is drawn, how often, and what it reacts to. It stops when nobody
// can see it. Loaded after app.js, whose settings and voices it uses.
(function () {
  'use strict';
  const LOOKS = ['stardust', 'mind'], wrap = $('#orbWrap'), art = $('#blackHoleArt'), still = matchMedia('(prefers-reduced-motion: reduce)');
  if (!LOOKS.includes(settings.look)) settings.look = 'stardust';
  const canvas = document.createElement('canvas'); canvas.id = 'stardust'; canvas.setAttribute('aria-hidden', 'true');
  const D = JarvisStardust, grid = window.JarvisWorldGrid;
  let dust = null, failed = false, lost = false, figureLost = false, frame = 0, last = 0, clock = 0, seen = true, slowness = 0, relief = 1;
  // The figure: his own picture, shown only when he asks for it.
  const figureCanvas = document.createElement('canvas'); figureCanvas.id = 'figure'; figureCanvas.setAttribute('aria-hidden', 'true');
  let figure = null, wanted = false, stored = false, busyUntil = 0;
  const sound = JarvisLoudness.create({ Context: window.AudioContext, Offline: window.OfflineAudioContext, bandsFrom: D.bandsFrom });
  window.JarvisLight = sound;

  const performance_ = () => document.body.dataset.effectivePerformance || settings.performanceMode || 'balanced';
  const on = () => settings.look === 'stardust' && !failed && !lost;
  const showing = () => !!figure && !figureLost && (wanted || figure.state.gather > .001);
  const visible = () => (on() || showing()) && seen && !document.hidden && art.getClientRects().length > 0 && !document.body.classList.contains('mini');
  function state() {
    const waking = document.body.classList.contains('awakening') || document.body.classList.contains('materialising');
    if (waking && !wrap.dataset.wakeStart) return 'asleep';
    return wrap.dataset.state || 'idle';
  }
  const busy = s => /speaking|listening|thinking|working/.test(s) || (on() && dust.state.open < .97) || (showing() && figure.state.gather % 1 > 0);
  // The subject stays for a while after the answer, then he is a galaxy again.
  function topic(s) { if (/speaking|thinking/.test(s)) busyUntil = performance.now() + 20000; return performance.now() < busyUntil ? wrap.dataset.voidMode : 'neural'; }
  function streams() {
    const c = typeof realtimeClient === 'object' ? realtimeClient : null;
    return { voice: c?._audio?.srcObject || null, ear: c?._mic || (typeof recStream === 'object' ? recStream : null) };
  }
  function fit(body, sharp) {
    const k = Math.min(window.devicePixelRatio || 1, sharp) * relief, w = art.clientWidth, h = art.clientHeight;
    body.size(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); return w / Math.max(1, h);
  }
  function paint(dt) {
    const s = state(), q = D.quality(performance_(), busy(s)), heard = sound.now(s, streams(), clock);
    if (showing()) { figure.share(q.share); figure.step(s, heard, dt, wanted); const wide = fit(figure, q.sharp); figure.draw(Math.min(1.04, wide * 1.35)); }
    // While she stands there the stardust rests; it is what she is made of.
    if (on() && dust && !(showing() && wanted)) { dust.share(q.share); dust.step(s, heard, dt, topic(s)); const wide = fit(dust, q.sharp); dust.draw(art.clientHeight < 120 ? .8 : Math.min(.62, .36 * wide)); }
    if (figure && !showing() && figureCanvas.isConnected) { figureCanvas.remove(); document.body.classList.remove('figure'); }
  }
  // A still picture of where the movement would have led.
  function settle() { for (let i = 0; i < 90; i++) { if (on()) dust.step(state(), null, .1, topic(state())); if (showing()) figure.step(state(), null, .1, wanted); } paint(0); }
  function loop(now) {
    frame = 0; if (!visible()) { rest(); return; }
    const fps = D.quality(performance_(), busy(state())).fps;
    if (!fps || still.matches) { settle(); rest(); return; }
    if (now - last >= 1000 / fps - 4) {
      const gap = last ? now - last : 0, dt = Math.min(.1, gap / 1000); last = now; clock += dt; paint(dt);
      // Where pictures keep coming late, fewer pixels are drawn before anything stutters.
      slowness = gap > 1900 / fps ? slowness + 1 : Math.max(0, slowness - .2); if (slowness > 25 && relief > .5) { relief -= .2; slowness = 0; }
    }
    frame = requestAnimationFrame(loop);
  }
  function rest() { if (frame) cancelAnimationFrame(frame); frame = 0; last = 0; sound.close(); }
  function sync() {
    document.body.classList.toggle('stardust', on());
    if (on() && !canvas.isConnected) art.prepend(canvas); else if (!on()) canvas.remove();
    if (!on() && !showing()) { rest(); return; }
    if (on() && !dust) { dust = D.create(canvas, { land: grid ? (a, b) => grid.at(a, b) > 0 : null }); if (!dust) { failed = true; sync(); return; } }
    if (!frame && visible()) frame = requestAnimationFrame(loop);
  }
  // The graphics card can drop a canvas at any time: the drawn look takes over
  // until it comes back, never an empty box.
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; sync(); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; try { dust.rebuild(); } catch { failed = true; } sync(); });
  figureCanvas.addEventListener('webglcontextlost', e => { e.preventDefault(); figureLost = true; figureCanvas.remove(); document.body.classList.remove('figure', 'figureOn'); sync(); });
  figureCanvas.addEventListener('webglcontextrestored', () => { figureLost = false; try { figure?.rebuild(); } catch { figure = null; wanted = false; } if (figure && wanted) { document.body.classList.add('figure', 'figureOn'); art.append(figureCanvas); } sync(); });
  new MutationObserver(sync).observe(wrap, { attributes: true, attributeFilter: ['data-state', 'data-void-mode', 'data-wake-start', 'class'] });
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-view', 'data-performance', 'data-effective-performance'] });
  new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; sync(); }).observe(art);
  new ResizeObserver(() => { if (!frame) sync(); }).observe(art);
  document.addEventListener('visibilitychange', sync); still.addEventListener?.('change', sync);

  // ---------- The figure ----------
  const pt = () => lastLang === 'pt', api = window.jarvisAPI?.figure;
  const load = url => new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error('unreadable')); im.src = url; });
  function known(is) { stored = is; $('#figureBtn').hidden = !is; $('#figureForget').hidden = !is; $('#figureChoose').textContent = is ? 'Choose another file' : 'Choose its file'; }
  async function take(url) {
    const next = JarvisFigure.create(figureCanvas, await load(url)); if (!next) return false;
    figure = next; return true;
  }
  async function showFigure(want) {
    if (want && !figure) {
      const r = api ? await api.read().catch(() => null) : null; if (!r?.ok) { known(false); return { ok: false }; }
      if (!await take(r.url).catch(() => false)) return { ok: false, error: pt() ? 'Não consigo desenhar esse arquivo neste Mac.' : 'I cannot draw that file on this Mac.' };
    }
    if (!want && !figure) return { ok: true };
    wanted = !!want; $('#figureBtn').setAttribute('aria-pressed', String(wanted)); $('#figureBtn').textContent = wanted ? 'Exit Humanoid' : 'Humanoid';
    if (wanted) { document.body.classList.add('figure'); if (!figureCanvas.isConnected) art.append(figureCanvas); }
    document.body.classList.toggle('figureOn', wanted); sync(); return { ok: true };
  }
  $('#figureBtn').addEventListener('click', () => { void JarvisStage.go('figure', { on: !wanted }, { by: 'click' }).then(r => { if (!r.ok) addMsg('assistant', r.error); }); });
  $('#figureChoose').addEventListener('click', async () => {
    const note = $('#figureNote'), r = api ? await api.choose().catch(() => ({ ok: false, error: 'failed' })) : { ok: false, error: 'missing' };
    if (r.cancelled) return;
    if (!r.ok) { note.textContent = r.error === 'not a figure' ? 'That is not a humanoid file. It is one wide PNG with three parts side by side.' : 'That file could not be read (' + r.error + ').'; return; }
    figureCanvas.remove(); document.body.classList.remove('figure', 'figureOn'); wanted = false; figure = null;
    const good = await take(r.url).catch(() => false); known(good); note.textContent = good ? 'Ready. Say or type "humanoid mode", or use the Humanoid button on the home screen.' : 'That file could not be drawn.';
    if (!good) void api.forget();
  });
  $('#figureForget').addEventListener('click', async () => { await showFigure(false); figureCanvas.remove(); document.body.classList.remove('figure'); figure = null; await api?.forget(); known(false); $('#figureNote').textContent = 'Removed from this Mac’s JARVIS.'; sync(); });
  void api?.read().then(r => known(!!r?.ok)).catch(() => {});

  const plain = () => document.body.classList.toggle('plain', settings.smooth === false); plain();
  function fill() { $('#bodyLook').value = settings.look; $('#smoothUi').checked = settings.smooth !== false; }
  function save() { settings.smooth = $('#smoothUi').checked; plain(); settings.look = LOOKS.includes($('#bodyLook').value) ? $('#bodyLook').value : 'stardust'; sync(); }
  window.JarvisPresence = { sync, on, fill, save, LOOKS, showFigure, figureOn: () => wanted, get running() { return !!frame; }, get sharpness() { return relief; } };
  sync();
})();
