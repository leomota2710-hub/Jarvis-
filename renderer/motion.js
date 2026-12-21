// Jarvis Motion: motion-design polish for showcase/cinematic mode,
// from the @lucas_ddesign reel Leo shared (easing, pullback,
// parallax, mask reveal, split text word-by-word timed to voice,
// grain + glow). Feasible subset only: transform/opacity/clip-path,
// no blur loops, Intel-Mac friendly, prefers-reduced-motion honoured.
//
// Pure core (easings, split-text, plans) is testable in Node. The
// DOM wiring at the bottom only runs in the renderer and is additive:
// it observes #showcaseCaption AFTER app.js has set it from
// showcase.js captionForShowcase(), so redaction always happens
// BEFORE splitting, and words are rendered with textContent only
// (never innerHTML with user text). No app.js changes needed, so
// concurrent work there cannot be clobbered by this file.
// Works in renderer (window.JarvisMotion) and Node (tests).
(function (global) {
  'use strict';

  // ---------- easing ("Easy" in After Effects terms) ----------
  function clamp01(t) {
    t = Number(t);
    if (!Number.isFinite(t)) return 0;
    return t < 0 ? 0 : t > 1 ? 1 : t;
  }
  const EASINGS = {
    linear: t => clamp01(t),
    easeIn: t => { t = clamp01(t); return t * t * t; },
    easeOut: t => { t = clamp01(t); return 1 - Math.pow(1 - t, 3); },
    easeInOut: t => {
      t = clamp01(t);
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    },
    // Expo-out: fast start, long gentle settle — the pullback feel.
    easeOutExpo: t => { t = clamp01(t); return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); },
    // Slight overshoot for word pops; ends exactly at 1.
    easeOutBack: t => {
      t = clamp01(t);
      if (t === 0 || t === 1) return t;
      const c = 1.70158, u = t - 1;
      return 1 + (c + 1) * u * u * u + c * u * u;
    }
  };
  // CSS twins of the above (cubic-bezier approximations).
  const EASING_CSS = Object.freeze({
    linear: 'linear',
    easeIn: 'cubic-bezier(.55,.06,.68,.19)',
    easeOut: 'cubic-bezier(.22,.61,.36,1)',
    easeInOut: 'cubic-bezier(.65,.05,.36,1)',
    easeOutExpo: 'cubic-bezier(.16,1,.3,1)',
    easeOutBack: 'cubic-bezier(.34,1.4,.64,1)'
  });
  function ease(name, t) {
    const fn = EASINGS[name] || EASINGS.easeOut;
    return fn(t);
  }

  // ---------- reduced motion ----------
  // Accepts a boolean, a matchMedia-like function, or nothing (then
  // asks the renderer, if there is one). No signal (Node, or a broken
  // matchMedia) = not reduced: plans are data, and the renderer's
  // CSS @media block still stills everything if the OS asks.
  function prefersReducedMotion(signal) {
    if (typeof signal === 'boolean') return signal;
    if (typeof signal === 'function') {
      try { return !!(signal('(prefers-reduced-motion: reduce)') || {}).matches; }
      catch (e) { return false; }
    }
    if (typeof global.matchMedia === 'function') {
      try { return !!global.matchMedia('(prefers-reduced-motion: reduce)').matches; }
      catch (e) { return false; }
    }
    return false;
  }

  // ---------- split text (word-by-word, PT + EN) ----------
  // Tokens are whitespace-delimited and kept verbatim, so accents
  // (apresentação, senhor), punctuation and quotes survive untouched.
  // Word count is capped so a long reply cannot spawn hundreds of
  // animated spans on an Intel Mac; overflow collapses to an ellipsis.
  const MAX_CAPTION_WORDS = 42;
  function splitWords(text, opts) {
    const max = Math.max(1, (opts && Number.isFinite(opts.maxWords))
      ? Math.floor(opts.maxWords) : MAX_CAPTION_WORDS);
    const clean = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!clean) return { words: [], totalWords: 0, truncated: false };
    const all = clean.split(' ');
    const truncated = all.length > max;
    const kept = truncated ? all.slice(0, max - 1).concat('…') : all;
    return {
      words: kept.map((word, index) => ({ text: word, index })),
      totalWords: all.length,
      truncated
    };
  }

  // Caption reveal plan: each word mask-reveals (rise + fade) on a
  // stagger (<=150ms/word, so words land a little ahead of the voice
  // and stay readable), compressed for long lines so the whole
  // caption lands within ~2.6s and never lags far behind the voice.
  function captionRevealPlan(text, opts) {
    const o = opts || {};
    const reduced = prefersReducedMotion(o.reducedMotion);
    const split = splitWords(text, o);
    const n = split.words.length;
    const wordMs = reduced ? 0 : 420;
    let staggerMs = 0;
    if (!reduced && n > 1) {
      staggerMs = Math.round(Math.min(150, Math.max(34, 2200 / n)));
    }
    const words = split.words.map(w => ({
      text: w.text,
      index: w.index,
      delayMs: reduced ? 0 : w.index * staggerMs,
      durationMs: wordMs,
      easing: 'easeOut'
    }));
    return {
      animate: !reduced && n > 0,
      reducedMotion: reduced,
      words,
      totalWords: split.totalWords,
      truncated: split.truncated,
      staggerMs,
      totalMs: n ? (n - 1) * staggerMs + wordMs : 0
    };
  }

  // ---------- parallax layers ----------
  // Depths: far ridge moves least, near ridge most, humanoid between,
  // glow drifts opposite for depth. Pointer input is normalised
  // -1..1 and clamped; output is px offsets + ready transform strings.
  const PARALLAX_LAYERS = Object.freeze([
    Object.freeze({ id: 'far', depth: 6 }),
    Object.freeze({ id: 'near', depth: 14 }),
    Object.freeze({ id: 'humanoid', depth: 9 }),
    Object.freeze({ id: 'glow', depth: -5 })
  ]);
  function round2(v) { return Math.round(v * 100) / 100; }
  function parallaxOffsets(nx, ny, opts) {
    const o = opts || {};
    const reduced = prefersReducedMotion(o.reducedMotion);
    const intensity = Number.isFinite(o.intensity)
      ? Math.max(0, Math.min(2, o.intensity)) : 1;
    const cx = reduced ? 0 : Math.max(-1, Math.min(1, Number(nx) || 0));
    const cy = reduced ? 0 : Math.max(-1, Math.min(1, Number(ny) || 0));
    const layers = {};
    for (const layer of PARALLAX_LAYERS) {
      // Layers drift against the pointer (camera moves, world lags).
      const x = round2(-cx * layer.depth * intensity);
      const y = round2(-cy * layer.depth * 0.55 * intensity);
      layers[layer.id] = {
        x, y, depth: layer.depth,
        transform: 'translate3d(' + x + 'px,' + y + 'px,0)'
      };
    }
    return { reducedMotion: reduced, layers };
  }
  // Normalise client coords to -1..1 around the viewport centre.
  function normalisePointer(clientX, clientY, width, height) {
    const w = Number(width), h = Number(height);
    const cx = Number(clientX), cy = Number(clientY);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0 ||
        !Number.isFinite(cx) || !Number.isFinite(cy))
      return { x: 0, y: 0 };
    return {
      x: Math.max(-1, Math.min(1, (cx / w) * 2 - 1)),
      y: Math.max(-1, Math.min(1, (cy / h) * 2 - 1))
    };
  }

  // ---------- pullback (camera starts close, reveals) ----------
  // Wake/Rise gets the long pullback synced to the 2.2s materialise;
  // plain showcase entry gets a shorter one. Scale only — cheap.
  function pullbackPlan(opts) {
    const o = opts || {};
    const reduced = prefersReducedMotion(o.reducedMotion);
    const durationMs = reduced ? 0
      : (Number.isFinite(o.durationMs) ? Math.max(0, o.durationMs)
        : o.trigger === 'wake' ? 2200 : 1400);
    if (reduced || durationMs === 0) {
      return {
        animate: false, reducedMotion: reduced, durationMs: 0,
        easing: 'easeOutExpo', easingCss: EASING_CSS.easeOutExpo,
        keyframes: [{ offset: 0, scale: 1, translateYPercent: 0, opacity: 1 }]
      };
    }
    return {
      animate: true, reducedMotion: false, durationMs,
      easing: 'easeOutExpo', easingCss: EASING_CSS.easeOutExpo,
      keyframes: [
        { offset: 0, scale: 1.17, translateYPercent: 1.6, opacity: 0.55 },
        { offset: 0.55, scale: 1.045, translateYPercent: 0.5, opacity: 1 },
        { offset: 1, scale: 1, translateYPercent: 0, opacity: 1 }
      ],
      // Ridges pull back less than the humanoid (parallax depth).
      ridgeScales: { far: 1.05, near: 1.1 }
    };
  }

  // ---------- HUD wipe / mask reveal ----------
  function wipePlan(opts) {
    const o = opts || {};
    const reduced = prefersReducedMotion(o.reducedMotion);
    if (reduced) {
      return { animate: false, reducedMotion: true, durationMs: 0,
        easing: 'easeOut', easingCss: EASING_CSS.easeOut,
        keyframes: [{ offset: 0, clipPath: 'inset(0 0 0 0)', opacity: 1 }] };
    }
    return {
      animate: true, reducedMotion: false,
      durationMs: Number.isFinite(o.durationMs) ? Math.max(0, o.durationMs) : 560,
      easing: 'easeOutExpo', easingCss: EASING_CSS.easeOutExpo,
      keyframes: [
        { offset: 0, clipPath: 'inset(0 0 100% 0)', opacity: 0 },
        { offset: 1, clipPath: 'inset(0 0 0 0)', opacity: 1 }
      ]
    };
  }

  // Grain + glow overlay strengths: subtle, static (no animated
  // noise loop — that is what makes cheap edits look cheap AND
  // costs frames). CSS in styles.css mirrors these values.
  const GRAIN_GLOW = Object.freeze({ grainOpacity: 0.05, glowOpacity: 0.16 });

  const api = {
    clamp01, EASINGS, EASING_CSS, ease, prefersReducedMotion,
    MAX_CAPTION_WORDS, splitWords, captionRevealPlan,
    PARALLAX_LAYERS, parallaxOffsets, normalisePointer,
    pullbackPlan, wipePlan, GRAIN_GLOW
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisMotion = api;

  // ---------- renderer wiring (browser only, additive) ----------
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined')
    return;

  function init() {
    const caption = document.getElementById('showcaseCaption');
    const backdrop = document.getElementById('showcaseBackdrop');
    if (!caption || !backdrop) return;
    // Cache the MediaQueryList: pointermove asks on every event, and
    // building a fresh matchMedia each time is wasted work.
    let motionQuery = null;
    try {
      motionQuery = typeof global.matchMedia === 'function'
        ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    } catch (e) { motionQuery = null; }
    const reduced = () => !!(motionQuery && motionQuery.matches);

    // Grain + glow overlay inside the backdrop (aria-hidden scene).
    if (!backdrop.querySelector('.motionGrain')) {
      const grain = document.createElement('div');
      grain.className = 'motionGrain';
      grain.setAttribute('aria-hidden', 'true');
      backdrop.appendChild(grain);
    }

    // Split-text caption: app.js sets textContent from the redacted
    // captionForShowcase() string; we only re-render that already-safe
    // text as word spans. Our own render leaves .motionWord children,
    // so the observer can tell it apart from a fresh external caption
    // (which arrives as a plain text node) and never loops.
    function renderCaption() {
      const first = caption.firstChild;
      if (first && first.nodeType === 1 &&
          first.classList && first.classList.contains('motionWord')) return;
      const text = caption.textContent || '';
      // Words stay in the accessibility tree (no aria-hidden/label
      // games): the spans + spaces read as the plain caption did in
      // the aria-live region, and no stale label can outlive a line.
      caption.removeAttribute('aria-label');
      if (!text.trim()) return;
      const plan = captionRevealPlan(text, { reducedMotion: reduced() });
      if (!plan.animate) return; // plain text, exactly as app.js set it
      const frag = document.createDocumentFragment();
      plan.words.forEach((word, i) => {
        if (i > 0) frag.appendChild(document.createTextNode(' '));
        const mask = document.createElement('span');
        mask.className = 'motionWord';
        const inner = document.createElement('span');
        inner.className = 'motionWordInner';
        inner.textContent = word.text; // textContent only, never HTML
        inner.style.animationDelay = word.delayMs + 'ms';
        inner.style.animationDuration = word.durationMs + 'ms';
        mask.appendChild(inner);
        frag.appendChild(mask);
      });
      caption.replaceChildren(frag);
    }
    new MutationObserver(renderCaption)
      .observe(caption, { childList: true });
    renderCaption(); // in case a caption landed before init ran

    // Pullback on showcase entry and on Rise/materialising.
    let wasActive = document.body.classList.contains('showcase');
    let wasMaterialising = document.body.classList.contains('materialising');
    let pullbackTimer = null;
    function startPullback(trigger) {
      const plan = pullbackPlan({ trigger, reducedMotion: reduced() });
      if (!plan.animate) return;
      document.body.style.setProperty(
        '--motion-pullback-ms', plan.durationMs + 'ms');
      document.body.classList.remove('motion-pullback');
      void document.body.offsetWidth; // restart the CSS animation
      document.body.classList.add('motion-pullback');
      clearTimeout(pullbackTimer);
      pullbackTimer = setTimeout(
        () => document.body.classList.remove('motion-pullback'),
        plan.durationMs + 60);
    }
    new MutationObserver(() => {
      const active = document.body.classList.contains('showcase');
      const materialising = document.body.classList.contains('materialising');
      if (active && materialising && !wasMaterialising) startPullback('wake');
      else if (active && !wasActive) startPullback('enter');
      if (!active && wasActive) {
        if (document.body.classList.contains('motion-pullback'))
          document.body.classList.remove('motion-pullback');
        // Drop stale parallax so re-entry starts centred, not offset
        // by wherever the pointer was when showcase last closed.
        for (const v of ['--par-far-x', '--par-far-y', '--par-near-x',
          '--par-near-y', '--par-humanoid-x', '--par-humanoid-y'])
          document.body.style.removeProperty(v);
      }
      wasActive = active;
      wasMaterialising = materialising;
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    // Pointer parallax over the ridge layers + humanoid. rAF-throttled,
    // CSS vars only, showcase-only, off under reduced motion.
    let rafPending = false, lastEvent = null;
    global.addEventListener('pointermove', event => {
      if (!document.body.classList.contains('showcase') || reduced()) return;
      lastEvent = event;
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        if (!lastEvent) return;
        const p = normalisePointer(lastEvent.clientX, lastEvent.clientY,
          global.innerWidth, global.innerHeight);
        const layers = parallaxOffsets(p.x, p.y).layers;
        const style = document.body.style;
        style.setProperty('--par-far-x', layers.far.x + 'px');
        style.setProperty('--par-far-y', layers.far.y + 'px');
        style.setProperty('--par-near-x', layers.near.x + 'px');
        style.setProperty('--par-near-y', layers.near.y + 'px');
        style.setProperty('--par-humanoid-x', layers.humanoid.x + 'px');
        style.setProperty('--par-humanoid-y', layers.humanoid.y + 'px');
      });
    }, { passive: true });
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
