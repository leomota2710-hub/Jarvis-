// The way he ran, drawn from the file of his own watch and only on this Mac: no
// map service, nothing saved, nothing sent to a brain. All of it is pure.
(function (global) {
  'use strict';
  const RAD = Math.PI / 180, HIDE = 500;
  const metres = (a, b) => { const x = (b.lon - a.lon) * Math.cos((a.lat + b.lat) / 2 * RAD), y = b.lat - a.lat; return Math.hypot(x, y) * RAD * 6371000; };
  // Places the watch really recorded, without jumps that no runner makes.
  function clean(records) {
    const out = [];
    for (const r of records || []) {
      if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon) || Math.abs(r.lat) > 90 || Math.abs(r.lon) > 180 || (r.lat === 0 && r.lon === 0)) continue;
      const last = out[out.length - 1];
      if (last && metres(last, r) > 60 + 12 * Math.max(1, (r.t || 0) - (last.t || 0))) continue;
      out.push(r);
    }
    return out;
  }
  // On camera: nothing within 500 m of where he started or stopped, wherever in
  // the run it falls. Returns pieces, because a loop may pass home halfway.
  function pieces(points, hide) {
    if (!hide) return points.length > 1 ? [points] : [];
    const first = points[0], last = points[points.length - 1], out = []; let piece = [];
    for (const p of points) {
      if (metres(first, p) < HIDE || metres(last, p) < HIDE) { if (piece.length > 1) out.push(piece); piece = []; } else piece.push(p);
    }
    if (piece.length > 1) out.push(piece);
    return out;
  }
  // Metres from the middle of the shape, thinned to what a screen can show. On
  // camera it is turned by some angle, so the shape does not line up with a map.
  function shape(records, o) {
    const hide = !!(o && o.hide), all = clean(records), parts = pieces(all, hide), flat = parts.flat();
    if (flat.length < 8) return null;
    let a = 90, b = -90, c = 180, d = -180; for (const p of flat) { a = Math.min(a, p.lat); b = Math.max(b, p.lat); c = Math.min(c, p.lon); d = Math.max(d, p.lon); }
    const lat = (a + b) / 2, lon = (c + d) / 2, k = 111194.93, wide = k * Math.cos(lat * RAD), turn = hide ? (o.turn || 0) : 0, cos = Math.cos(turn), sin = Math.sin(turn);
    const every = Math.max(1, Math.ceil(flat.length / 700)), heights = flat.map(p => p.alt).filter(Number.isFinite), low = heights.length ? Math.min(...heights) : 0;
    const out = parts.map(part => part.filter((p, i) => i % every === 0 || i === part.length - 1).map(p => {
      const x = (p.lon - lon) * wide, y = (p.lat - lat) * k;
      return { x: x * cos - y * sin, y: x * sin + y * cos, z: Number.isFinite(p.alt) ? p.alt - low : 0, dist: p.dist, speed: p.speed, heart: p.heart };
    }));
    const span = Math.max(1, ...out.flat().map(p => Math.hypot(p.x, p.y)));
    return { parts: out, span, climbs: heights.length > flat.length / 2 ? Math.max(...heights) - low : 0, hidden: hide };
  }
  // Each kilometre: its seconds and mean heart rate, from distance and clock.
  function splits(records) {
    const rows = (records || []).filter(r => Number.isFinite(r.dist) && Number.isFinite(r.t)); if (rows.length < 2) return [];
    const out = [], begin = rows[0]; let from = { t: begin.t, dist: begin.dist }, beats = 0, count = 0, before = begin;
    for (const r of rows.slice(1)) {
      if (Number.isFinite(r.heart)) { beats += r.heart; count++; }
      while (r.dist >= begin.dist + (out.length + 1) * 1000 && r.dist > before.dist) {
        const mark = begin.dist + (out.length + 1) * 1000, t = before.t + (r.t - before.t) * (mark - before.dist) / (r.dist - before.dist);
        out.push({ km: 1, seconds: t - from.t, heart: count ? beats / count : null }); from = { t, dist: mark }; beats = 0; count = 0;
      }
      if (r.dist >= before.dist) before = r;
    }
    const rest = (before.dist - from.dist) / 1000;
    if (rest >= .2) out.push({ km: rest, seconds: before.t - from.t, heart: count ? beats / count : null });
    return out.filter(s => s.seconds > 0);
  }
  // "Mostra minha última corrida", "show me the route of my run": which run, or
  // null. Only the plain request, so talk about running still reaches a brain.
  function asks(text, open) {
    const t = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^(?:(?:hey|ok|jarvis|please|por favor|agora|now|can you|could you|voce pode|pode|me|quero ver|quero que voce|i want to see|let me see|let s see|deixa eu ver) )+/, '').replace(/(?: (?:jarvis|please|por favor|sir|agora|now|pra mim|para mim|na tela|on screen))+$/, '');
    if (open && /^(?:(?:show |me |mostra |mostre |a |the )*(?:previous|earlier|older|anterior|corrida anterior|mais antiga)(?: run| corrida| one)?|the one before(?: that)?|a de antes)$/.test(t)) return 'older';
    if (open && /^(?:(?:show |me |mostra |mostre |a |the )*(?:next|newer|proxima|proxima corrida|mais recente)(?: run| corrida| one)?)$/.test(t)) return 'newer';
    const run = '(?:runs?|running|corridas?)', way = '(?:route|map|path|track|trajeto|percurso|rota|mapa|caminho)', mine = '(?:(?:the|my|a|as|o|os|minhas?|meu|meus|da|das|do|de|of|last|latest|ultimas?|recentes?|recent|today s|hoje|de hoje|ontem|from today|3d|s) )*';
    const verb = '(?:show|open|draw|display|see|mostra|mostre|mostrar|abre|abra|abrir|desenha|desenhe|ver|veja) (?:me )?';
    return new RegExp('^(?:' + verb + ')' + mine + '(?:' + run + '|' + way + '(?: ' + mine + run + ')?)(?: (?:route|map|trajeto|de hoje|today))?$').test(t)
      || new RegExp('^' + mine + '(?:' + way + ' ' + mine + run + '|(?:last|latest|ultima) ' + run + ')$').test(t) || /^(?:ultima corrida|(?:where|onde|por onde) (?:did i run|eu corri|corri)(?: today| hoje)?)$/.test(t) ? 'latest' : null;
  }
  const api = { asks, clean, pieces, shape, splits, metres, HIDE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisRoute = api;
})(typeof window !== 'undefined' ? window : globalThis);
