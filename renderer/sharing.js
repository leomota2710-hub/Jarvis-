// Sharing permissions as the window shows them. The main process (guard/) keeps and
// enforces them; this only asks, labels and draws Settings.
(function (global) {
  'use strict';
  const NAMES = { health: ['saúde', 'health'], location: ['localização', 'location'], profile: ['perfil', 'profile'], memories: ['memórias', 'memories'],
    decisions: ['decisões', 'decisions'], reminders: ['lembretes', 'reminders'], email: ['e-mail', 'email'], calendar: ['agenda', 'calendar'],
    history: ['histórico', 'history'], audio: ['áudio', 'audio'] };
  // Which private data each part of the briefing carries.
  const PARTS = { weather: 'location', health: 'health', inbox: 'email', agenda: 'calendar', reminders: 'reminders', projects: 'memories', agents: 'memories' };
  function briefing(input, allowed, compose) {
    const ok = id => PARTS[id] === undefined ? id === 'news' : !!allowed[PARTS[id]];
    const note = allowed.calendar && allowed.memories && allowed.email && allowed.health && allowed.location ? input.note : null;
    const only = [...Object.keys(PARTS).filter(ok), 'news'];
    const day = compose({ ...input, only, note: note || input.emptyNote,
      events: allowed.calendar ? input.events : [], googleStatus: allowed.calendar ? input.googleStatus : undefined,
      watchtower: note ? input.watchtower : null, weather: allowed.location ? input.weather : null, health: allowed.health ? input.health : null,
      mail: allowed.email ? input.mail : null, reminders: allowed.reminders ? input.reminders : null,
      goals: allowed.memories ? input.goals : null, core: allowed.memories ? input.core : null, about: null,
      formal: allowed.profile ? input.formal : true });
    const share = [...new Set(day.sections.filter(s => PARTS[s.id] && s.say).map(s => PARTS[s.id]))];
    if (note && share.length) share.push('memories');
    // The waking time and the tone of the opening come from his health.
    if (allowed.health && input.health && input.health.connected) share.push('health');
    const held = Object.keys(PARTS).filter(id => !ok(id)).map(id => PARTS[id]);
    return { text: day.text, share: [...new Set(share)], held: [...new Set(held)] };
  }
  const INTENTS = { reminder: 'reminders', 'list-reminders': 'reminders', 'cancel-reminder': 'reminders', 'snooze-reminder': 'reminders',
    'screen-look': 'memories', 'clipboard-summarise': 'memories', 'remember-task': 'memories', note: 'memories', 'find-file': 'memories', 'open-file-result': 'memories', 'open-path': 'memories' };
  const forIntent = (i) => !i ? [] : INTENTS[i.type] ? [INTENTS[i.type]] : i.type === 'timer' && i.label ? ['reminders'] : [];
  function forRecall(vault, local, profile) {
    const out = new Set();
    for (const n of [...(vault?.rows || []), ...(local?.notes || [])]) {
      const p = String(n.path || (n.folder ? n.folder + '/' : '') + (n.title || '') + '.md'), t = String(n.excerpt || n.snippet || n.text || '');
      out.add(/(^|\/)Memory\/profile(\.md)?$/i.test(p) ? 'profile' : /(^|\/)decisions(\.md|\/)/i.test(p) ? 'decisions' : 'memories');
      if (/(^|\/)Memory\/briefing/i.test(p)) out.add('calendar');
      if (/training|health|sa[uú]de|sono|sleep|garmin|medic|doen|disease|diagnos|injur|les[aã]o/i.test(p + ' ' + t)) out.add('health');
    }
    if (!out.size) out.add(profile ? 'profile' : 'memories');
    return [...out];
  }
  const names = (list, lang) => (list || []).map(c => (NAMES[c] || [c, c])[lang === 'pt' ? 0 : 1]).join(', ');

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function mount(box, call, lang) {
    const pt = lang === 'pt', L = (a, b) => pt ? a : b, label = x => pt ? x.pt : x.en;
    const status = el('p', 'hint'); status.setAttribute('role', 'status');
    let shown = null;
    const act = async (action, value) => {
      box.querySelectorAll('input,button').forEach(n => { n.disabled = true; });
      const r = action === 'list' ? value : await call(action, value);
      status.textContent = r.ok || r.error === 'declined' ? '' : L('Não foi possível salvar.', 'That could not be saved.');
      if (r.ok) shown = r;
      draw();
    };
    function draw() {
      if (!shown || !shown.ok) { box.replaceChildren(el('p', 'hint', L('Permissões indisponíveis: nada privado é compartilhado.', 'Permissions unavailable: nothing private is shared.'))); return; }
      const legend = el('legend', null, L('Permissões de compartilhamento', 'Sharing permissions'));
      const intro = el('p', 'hint', L('O que pode sair deste Mac para uma IA externa. Tudo começa desligado e vale na hora. O orçamento não libera nada aqui. ' +
        'Para a IA lembrar das mensagens anteriores, libere Histórico. Para falar com o JARVIS, libere Áudio. Conversas comuns funcionam sem o resto.',
        'What may leave this Mac for an external AI. Everything starts off and applies at once. A budget grants nothing here. ' +
        'For the AI to remember earlier messages, allow History. To talk to JARVIS, allow Audio. Ordinary conversation works without the rest.'));
      const rows = shown.categories.map(c => {
        const row = el('div', 'shareRow'); row.dataset.category = c.id; row.style.margin = '10px 0';
        row.append(el('strong', null, label(c)));
        const cells = el('div'); cells.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px 14px';
        for (const id of c.purposes) {
          const p = shown.purposes.find(x => x.id === id), l = el('label', 'check'), i = el('input');
          i.type = 'checkbox'; i.dataset.purpose = id; i.checked = (shown.grants[c.id] || []).includes(id);
          i.setAttribute('aria-label', label(c) + ': ' + label(p));
          i.addEventListener('change', () => void (i.checked ? act('grant', { category: c.id, purposes: [id] }) : act('revoke', { category: c.id, purpose: id })));
          l.append(i, ' ' + label(p)); cells.append(l);
        }
        const all = c.purposes.filter(id => id !== 'search' && id !== 'weather'), more = el('button', null, L('Liberar usos', 'Allow uses'));
        more.type = 'button'; more.disabled = all.every(id => (shown.grants[c.id] || []).includes(id));
        more.addEventListener('click', () => void act('grant', { category: c.id, purposes: all }));
        cells.append(more); row.append(cells); return row;
      });
      const off = el('button', null, L('Revogar tudo', 'Revoke all')); off.type = 'button'; off.id = 'shareRevokeAll';
      off.disabled = !Object.keys(shown.grants).length;
      off.addEventListener('click', () => void act('revoke', { category: '*' }));
      box.replaceChildren(legend, intro, ...rows, off, status);
    }
    return call('list').then(r => act('list', r));
  }
  const api = { briefing, forIntent, forRecall, names, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisSharing = api;
})(typeof window !== 'undefined' ? window : globalThis);
