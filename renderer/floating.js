// Floating mini mode + avatar colours + honest connections panel.
// Pure logic only (no DOM, no Electron): app.js wires the UI and
// main.js resizes/always-on-tops the window. Inspired by floating
// desktop assistants, kept honest: connections this app does not
// have are labelled "via Muse chat", never faked as connected.
// Works in renderer and Node (tests).
(function (global) {
  'use strict';

  // ---------- avatar colours ----------
  // Presets recolour the orb/humanoid accent. A custom hex (Settings
  // colour picker) overrides the accent; the secondary tone is a
  // lightened mix so rings/particles stay coherent. Only validated
  // #rrggbb values ever reach CSS/canvas.
  const COLOUR_PRESETS = {
    arc:     { accent: '#38bdf8', accent2: '#a78bfa' },
    gold:    { accent: '#f59e0b', accent2: '#fde68a' },
    emerald: { accent: '#34d399', accent2: '#a7f3d0' },
    violet:  { accent: '#a78bfa', accent2: '#f0abfc' },
    crimson: { accent: '#f87171', accent2: '#fca5a5' },
    ice:     { accent: '#93c5fd', accent2: '#e0f2fe' }
  };
  const DEFAULT_AVATAR = { preset: 'arc', custom: '', migrated: true, migrated12: true, migrated13: true };

  function validHex(v) {
    return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim())
      ? v.trim().toLowerCase() : '';
  }
  function mixWithWhite(hex, amount) {
    const h = validHex(hex); if (!h) return '';
    const t = Math.min(1, Math.max(0, Number(amount) || 0));
    const ch = (i) => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - t) + 255 * t)
      .toString(16).padStart(2, '0');
    return '#' + ch(1) + ch(3) + ch(5);
  }
  // Corrupt/hand-edited storage can never break the avatar: unknown
  // preset -> emerald, invalid custom -> dropped. Migration (v0.11):
  // a saved 'arc' with no custom colour was the old default, so it
  // becomes emerald to match the mountain-temple scene; Leo can
  // re-pick Arc blue in Settings any time (custom colours untouched).
  function normalizeAvatar(raw) {
    try {
      const r = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
      const custom = validHex(r.custom);
      let preset = Object.prototype.hasOwnProperty.call(COLOUR_PRESETS, r.preset)
        ? r.preset : DEFAULT_AVATAR.preset;
      // One-time migration only: after it (or an explicit Settings
      // save, which sets migrated) Arc blue can be re-picked freely.
      if (preset === 'arc' && !custom && r.migrated !== true) preset = 'emerald';
      if (preset === 'emerald' && !custom && r.migrated12 !== true) preset = 'gold'; // v0.12 orange design default, once
      if (preset === 'gold' && !custom && r.migrated13 !== true) preset = 'arc'; // v0.13 clean blue default, once
      return { preset, custom, migrated: true, migrated12: true, migrated13: true };
    } catch { return { preset: DEFAULT_AVATAR.preset, custom: '', migrated: true, migrated12: true, migrated13: true }; }
  }
  function resolveColours(raw) {
    const a = normalizeAvatar(raw);
    if (a.custom) return { accent: a.custom, accent2: mixWithWhite(a.custom, 0.45) };
    const p = COLOUR_PRESETS[a.preset];
    return { accent: p.accent, accent2: p.accent2 };
  }

  // ---------- mini window geometry ----------
  const MINI_SIZE = { width: 280, height: 360 };
  function clampBounds(bounds, area) {
    const b = bounds || {}, a = area || {};
    // Finite check, not ||: a legit 0 coordinate on a secondary
    // display must not collapse to the work-area origin.
    const num = (v, d) => Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d;
    const ax = num(a.x, 0), ay = num(a.y, 0);
    const aw = num(a.width, 0) > 0 ? num(a.width, 0) : MINI_SIZE.width;
    const ah = num(a.height, 0) > 0 ? num(a.height, 0) : MINI_SIZE.height;
    const width = Math.min(Math.max(200, Math.floor(num(b.width, MINI_SIZE.width))), Math.max(200, aw));
    const height = Math.min(Math.max(240, Math.floor(num(b.height, MINI_SIZE.height))), Math.max(240, ah));
    const x = Math.min(Math.max(num(b.x, ax), ax), ax + Math.max(0, aw - width));
    const y = Math.min(Math.max(num(b.y, ay), ay), ay + Math.max(0, ah - height));
    return { x: Math.round(x), y: Math.round(y), width, height };
  }
  // Mini docks bottom-right of the work area (clear of the Dock/menu
  // bar via workArea), draggable from there.
  function miniBoundsFor(area) {
    const a = area || {};
    const margin = 24;
    return clampBounds({
      x: (Number(a.x) || 0) + (Number(a.width) || MINI_SIZE.width) - MINI_SIZE.width - margin,
      y: (Number(a.y) || 0) + (Number(a.height) || MINI_SIZE.height) - MINI_SIZE.height - margin,
      width: MINI_SIZE.width, height: MINI_SIZE.height
    }, a);
  }

  // ---------- commands (EN + PT, anchored: chat is not hijacked) ----------
  function fold(text) {
    return String(text || '').toLowerCase().trim()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[.!?]+$/, '').replace(/\s+/g, ' ')
      .replace(/\s+(please|por favor)$/, '').replace(/,?\s+jarvis$/, '');
  }
  function detectCommand(text) {
    const s = fold(text);
    if (!s) return null;
    const pt = /\b(modo|flutuante|flutua|conexoes|ligacoes|conectado|ligado|completo|expandir|volta|fica)\b/.test(s);
    const lang = pt ? 'pt' : 'en';
    if (/^(jarvis,? )?(toggle|alternar|alterna) (o )?(modo )?(mini|floating|flutuante)( mode| modo)?$/.test(s))
      return { type: 'mini-toggle', lang };
    if (/^(jarvis,? )?(go |enter |switch to |entra no |entra em |vai para o |vai para |fica |stay )?(modo )?(mini|floating|flutuante)( mode| modo)?$/.test(s) ||
        /^(jarvis,? )?(modo )?(mini|flutuante)$/.test(s) ||
        /^(jarvis,? )?(float|flutua)( on top| por cima)?$/.test(s) ||
        /^(jarvis,? )?(stay on top|fica por cima)$/.test(s))
      return { type: 'mini-on', lang };
    if (/^(jarvis,? )?(exit |leave |sair do |sai do )?(modo )?(mini|floating|flutuante)( mode| modo)?$/.test(s) ||
        /^(jarvis,? )?(full mode|modo completo|expand|expandir|back to normal|volta ao normal|normal mode|modo normal)$/.test(s))
      return { type: 'mini-off', lang };
    if (/^(jarvis,? )?(show )?(connections|conexoes|ligacoes)$/.test(s) ||
        /^(jarvis,? )?(what is|what's|o que esta) (connected|conectado|ligado)$/.test(s) ||
        /^(jarvis,? )?mostra(-me)? (as )?(conexoes|ligacoes)$/.test(s))
      return { type: 'connections', lang };
    return null;
  }

  // ---------- connections panel (honest by construction) ----------
  // Input is BOOLEANS ONLY. A stray key string is not === true, so
  // it can never be echoed or counted as configured by accident.
  function connectionsModel(input, lang) {
    const pt = lang === 'pt';
    const L = (en, ptText) => pt ? ptText : en;
    const i = (input && typeof input === 'object') ? input : {};
    const brains = (i.brains && typeof i.brains === 'object') ? i.brains : {};
    const row = (id, label, status, detail) => ({ id, label, status, detail });
    const configured = (id, label, on, onDetail, offDetail) => row(id, label,
      on === true ? 'configured' : 'not-configured', on === true ? onDetail : offDetail);
    const viaMuse = (id, label) => row(id, label, 'via-muse',
      L('via Muse chat — not connected inside this app',
        'via chat do Muse — não ligado dentro desta app'));
    const rows = [
      configured('brain-meta', 'Muse (Meta)', brains.meta,
        L('key present in Settings (not live-tested)', 'chave presente em Settings (não testada ao vivo)'),
        L('no key in Settings', 'sem chave em Settings')),
      configured('brain-anthropic', 'Claude (Anthropic)', brains.anthropic,
        L('key present in Settings (not live-tested)', 'chave presente em Settings (não testada ao vivo)'),
        L('no key in Settings', 'sem chave em Settings')),
      configured('brain-openai', 'ChatGPT (OpenAI)', brains.openai,
        L('key present in Settings (not live-tested)', 'chave presente em Settings (não testada ao vivo)'),
        L('no key in Settings', 'sem chave em Settings')),
      configured('vault', L('Obsidian memory vault', 'Cofre de memória Obsidian'), i.vaultSet,
        L('vault folder set in Settings', 'pasta do cofre definida em Settings'),
        L('not set in Settings', 'não definido em Settings')),
      configured('local-voice', L('Local voice (optional)', 'Voz local (opcional)'), i.localVoiceEnabled,
        L('enabled in Settings (system check probes it live)', 'ativada em Settings (a verificação testa-a ao vivo)'),
        L('off in Settings', 'desativada em Settings')),
      configured('hands', L('Mac hands (gated actions)', 'Mãos no Mac (ações com aprovação)'), i.electron,
        L('Electron app: read-only scans, Trash only after exact confirmation',
          'app Electron: scans só de leitura, Lixo só após confirmação exata'),
        L('needs the Electron app (npm start)', 'precisa da app Electron (npm start)')),
      viaMuse('whatsapp', 'WhatsApp'),
      viaMuse('gmail', 'Gmail'),
      viaMuse('calendar', L('Google Calendar', 'Google Calendar')),
      viaMuse('notion', 'Notion'),
      viaMuse('zapier', 'Zapier'),
      viaMuse('spotify', 'Spotify'),
      row('screen-recorder', L('Screen recorder', 'Gravador de ecrã'), 'not-built',
        L('not built (privacy): use macOS Cmd+Shift+5 — Jarvis never records your screen',
          'não construído (privacidade): usa Cmd+Shift+5 do macOS — o Jarvis nunca grava o teu ecrã'))
    ];
    const counts = { configured: 0, notConfigured: 0, viaMuse: 0, notBuilt: 0 };
    for (const r of rows) {
      if (r.status === 'configured') counts.configured++;
      else if (r.status === 'not-configured') counts.notConfigured++;
      else if (r.status === 'via-muse') counts.viaMuse++;
      else counts.notBuilt++;
    }
    return { rows, counts };
  }
  function connectionsSummary(model, lang, formal) {
    const c = (model && model.counts) || {};
    const n = (v) => Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0;
    // Formal toggle honoured like everywhere else: only explicit
    // false drops Sir/senhor for Leo.
    const who = formal === false ? 'Leo' : (lang === 'pt' ? 'senhor' : 'Sir');
    return lang === 'pt'
      ? 'Ligações: ' + n(c.configured) + ' configuradas nesta app, ' + n(c.viaMuse) +
        ' via chat do Muse (não ligadas aqui dentro). Sem fingir, ' + who + '.'
      : 'Connections: ' + n(c.configured) + ' configured in this app, ' + n(c.viaMuse) +
        ' via Muse chat (not connected in here). No pretending, ' + who + '.';
  }

  // ---------- Mac health row for system check ----------
  // Read-only facts from hands:systemInfo. The username that IPC
  // returns is deliberately never read here (showcase privacy).
  function systemHealthCheck(sys, lang) {
    const pt = lang === 'pt';
    const L = (en, ptText) => pt ? ptText : en;
    const label = L('Mac health (read-only)', 'Saúde do Mac (só leitura)');
    if (!sys || typeof sys !== 'object' || sys.ok !== true)
      return { id: 'mac-health', label, status: 'info',
        detail: L('scan unavailable (Electron app only)', 'scan indisponível (só na app Electron)') };
    const clean = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max || 60);
    const parts = [];
    const macos = sys.macos && typeof sys.macos === 'object' ? sys.macos : {};
    const macName = [macos.product, macos.version]
      .filter(v => typeof v === 'string' && v.trim()).join(' ');
    if (macName) parts.push(clean(macName));
    if (sys.chip) parts.push(clean(sys.chip));
    const ram = Number(sys.ramGB);
    if (Number.isFinite(ram) && ram > 0) parts.push(Math.round(ram) + ' GB RAM');
    let status = 'pass';
    const disk = sys.disk && typeof sys.disk === 'object' ? sys.disk : null;
    if (disk && Number(disk.totalKB) > 0 && Number.isFinite(Number(disk.freeKB)) &&
        Number(disk.freeKB) >= 0) {
      const freePct = Math.min(100, Math.round((Number(disk.freeKB) / Number(disk.totalKB)) * 100));
      const freeGB = (Number(disk.freeKB) / 1048576).toFixed(1);
      parts.push(freeGB + ' GB ' + L('disk free', 'livres no disco') + ' (' + freePct + '%)');
      if (freePct < 5) status = 'fail'; else if (freePct < 10) status = 'warn';
    } else status = 'unknown';
    return { id: 'mac-health', label, status,
      detail: parts.filter(Boolean).join(' · ') || L('no data returned', 'sem dados') };
  }

  const api = { COLOUR_PRESETS, DEFAULT_AVATAR, MINI_SIZE, validHex, mixWithWhite,
    normalizeAvatar, resolveColours, clampBounds, miniBoundsFor, detectCommand,
    connectionsModel, connectionsSummary, systemHealthCheck };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisFloating = api;
})(typeof window !== 'undefined' ? window : globalThis);
