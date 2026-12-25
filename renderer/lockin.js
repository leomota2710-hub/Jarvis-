// Lock In: a session of quiet work. Music from Spotify, a calm screen with the
// time and the task, and everything that is not urgent held until he leaves.
// The logic here is pure and tested; app.js supplies Spotify, voice and storage.
(function (global) {
  'use strict';
  // Spotify's own "Classical Essentials". He can put any playlist in Settings.
  const PLAYLIST = 'https://open.spotify.com/playlist/37i9dQZF1DWWEJlAGA9gs0';
  const DEFAULTS = Object.freeze({ music: true, playlist: PLAYLIST, volume: 45, macFocus: true });
  function settings(raw) {
    const r = raw && typeof raw === 'object' ? raw : {}, v = Number(r.volume);
    return { music: r.music !== false, playlist: typeof r.playlist === 'string' && r.playlist.trim() ? r.playlist.trim().slice(0, 300) : PLAYLIST,
      volume: Number.isFinite(v) && r.volume !== '' && r.volume != null ? Math.min(100, Math.max(5, Math.round(v))) : DEFAULTS.volume, macFocus: r.macFocus !== false };
  }

  const NUMBERS = { um: 1, uma: 1, one: 1, an: 1, a: 1, dois: 2, duas: 2, two: 2, tres: 3, three: 3, quatro: 4, four: 4, cinco: 5, five: 5, dez: 10, ten: 10, quinze: 15, fifteen: 15, vinte: 20, twenty: 20, 'vinte e cinco': 25, 'twenty five': 25, trinta: 30, thirty: 30, quarenta: 40, forty: 40, 'quarenta e cinco': 45, 'forty five': 45, cinquenta: 50, fifty: 50, sessenta: 60, sixty: 60, noventa: 90, ninety: 90 };
  const AMOUNT = '(\\d{1,3}(?:[.,]5)?|' + Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|') + ')';
  const number = s => NUMBERS[s] ?? Number(String(s).replace(',', '.'));
  // Takes "for 50 minutes" / "por uma hora e meia" out of the words.
  function takeMinutes(t) {
    const rules = [
      [/(?:\b(?:for|por|durante|de) )?\b(?:half an hour|meia hora)\b/, () => 30],
      [new RegExp('(?:\\b(?:for|por|durante|de) )?\\b' + AMOUNT + ' ?(?:hours?|horas?|h) (?:and a half|e meia)\\b'), m => number(m[1]) * 60 + 30],
      [/(?:\b(?:for|por|durante|de) )?\b(\d{1,2}) ?h ?(\d{2})\b/, m => Number(m[1]) * 60 + Number(m[2])],
      [new RegExp('(?:\\b(?:for|por|durante|de) )?\\b' + AMOUNT + ' ?(?:hours?|horas?|h)\\b'), m => number(m[1]) * 60],
      [new RegExp('(?:\\b(?:for|por|durante|de) )?\\b' + AMOUNT + ' ?(?:minutes?|minutos?|mins?)\\b'), m => number(m[1])]
    ];
    for (const [re, read] of rules) {
      const m = re.exec(t); if (!m) continue;
      const minutes = Math.round(read(m)); if (!(minutes >= 1 && minutes <= 720)) return { rest: t, minutes: null };
      return { rest: (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(), minutes };
    }
    return { rest: t, minutes: null };
  }
  // The ways speech recognition writes it, besides "lock in".
  const NAME = '(?:lock(?:ed)?[ -]?in|locking|lokin|loquin|lock em)';
  const START = new RegExp('^(?:(?:let s|lets|let me|i want to|i need to|time to|vamos|quero|bora|preciso|vou) )?(?:(?:start|begin|enter|activate|turn on|go into|open|ativa|ative|ativar|inicia|inicie|iniciar|comeca|comece|comecar|liga|ligue|ligar|entra|entre|entrar|abre|abrir|faz|faca|fazer|dar|da) )?(?:(?:the|a|an|o|um|em|no|in|into|modo|my|meu) ){0,3}' + NAME + '(?: mode| session| now| agora)?(?: (?:please|por favor))?(.*)$');
  const FOCUS = /^(?:(?:start|enter|activate|turn on|ativa|ative|ativar|inicia|iniciar|liga|ligar|entra|entrar) )?(?:(?:the|o|em|no|um) )?(?:focus mode|modo (?:de )?foco)(?: on)?(.*)$/;
  const STOP = new RegExp('^(?:(?:exit|leave|end|stop|finish|quit|close|cancel|turn off|sair|sai|saia|encerra|encerre|encerrar|termina|termine|terminar|para|pare|parar|desliga|desligue|desligar|fecha|fechar|acaba|acabar|cancela|cancelar) )(?:(?:the|o|a|do|da|de|com|my|meu|modo) ){0,3}(?:' + NAME + '|focus|foco|focus mode)(?: mode| session)?$|^lock(?:ed)?[ -]?out$|^' + NAME + ' (?:mode )?off$');
  // Only while a session is on, so these stay ordinary words the rest of the time.
  const DONE = /^(?:i m done|i am done|done|that s it|that is it|i m finished|unlock|terminei|acabei|pronto terminei|ja terminei|pode sair|pode parar|chega)$/;
  const PT = /\b(?:por|durante|minutos?|horas?|modo|foco|ativa|ative|ativar|inicia|iniciar|liga|ligar|entra|entrar|quero|vamos|bora|vou|preciso|para|pra|sair|sai|encerra|encerrar|termina|terminar|terminei|acabei|parar?|desliga|desligar|agora|meu|comeca|comecar|faz|em|no|escrever|estudar|treinar|editar)\b/;
  // {action: 'start', minutes, task, lang}, {action: 'stop', lang} or null.
  function detect(text, opts) {
    const raw = String(text || '').trim(); if (!raw || raw.length > 240) return null;
    const flat = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9., -]/g, ' ').replace(/[.,](?!\d)/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^(?:(?:hey|ok|okay|oi|ola|e ai|jarvis|please|por favor) )+/, '').replace(/(?: (?:jarvis|please|por favor|sir))+$/, '');
    const lang = PT.test(flat) ? 'pt' : 'en';
    if (STOP.test(flat) || (opts && opts.active && DONE.test(flat))) return { action: 'stop', lang };
    const { rest, minutes } = takeMinutes(flat);
    const m = START.exec(rest) || FOCUS.exec(rest); if (!m) return null;
    const tail = m[1].trim(); let task = '';
    if (tail) {
      // A task has to be introduced; "lock in the price" is not a session.
      const t = /^(?:to|on|and|for|with|para|pra|em|no|na|e|com)\s+(.{3,120})$/.exec(tail); if (!t) return null;
      // Written as he wrote it, with accents and capitals.
      const own = raw.replace(/[.!?]+$/, ''), first = t[1].split(' ')[0], foldAt = own.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().lastIndexOf(t[1]);
      task = foldAt >= 0 && own.normalize('NFC').length === own.normalize('NFD').replace(/[\u0300-\u036f]/g, '').length ? own.normalize('NFC').slice(foldAt, foldAt + t[1].length) : first ? t[1] : '';
      task = task.charAt(0).toUpperCase() + task.slice(1);
    }
    return { action: 'start', minutes, task, lang };
  }

  function length(ms, lang) {
    const minutes = Math.max(0, Math.round(ms / 60000)), h = Math.floor(minutes / 60), m = minutes % 60, pt = lang === 'pt';
    if (!minutes) return pt ? 'menos de um minuto' : 'less than a minute';
    return [h ? h + (pt ? (h === 1 ? ' hora' : ' horas') : (h === 1 ? ' hour' : ' hours')) : '', m ? m + (pt ? (m === 1 ? ' minuto' : ' minutos') : (m === 1 ? ' minute' : ' minutes')) : ''].filter(Boolean).join(pt ? ' e ' : ' and ');
  }
  const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), two = n => String(n).padStart(2, '0'); return (h ? h + ':' + two(Math.floor(s / 60) % 60) : String(Math.floor(s / 60))) + ':' + two(s % 60); };

  const CLOSING = {
    en: ['Discipline suits you. I shall try not to look surprised.', 'The world went on without you, and hardly complained.', 'A whole session without distractions. I have made a note of the date.'],
    pt: ['A disciplina lhe cai bem. Vou tentar não parecer surpreso.', 'O mundo seguiu sem o senhor, e quase não reclamou.', 'Uma sessão inteira sem distrações. Anotei a data.'],
    short: { en: 'That was brief. Every empire starts somewhere.', pt: 'Foi breve. Todo império começa em algum lugar.' }
  };
  // What he missed, from what was really held. Nothing is guessed: a source that
  // could not be read is left out of the "nothing new" line.
  // s: {ms, task, reminders: [text], agents: [text], notices: number, emails: number|null, headlines: [title]|null, turn, formal, hidden}
  function summary(s, lang) {
    const pt = lang === 'pt', sir = s.formal === false ? '' : pt ? ', senhor' : ', Sir', out = [];
    out.push((pt ? 'Bem-vindo de volta' : 'Welcome back') + sir + '. ' + (pt ? 'Foram ' : 'That was ') + length(s.ms, lang) + (s.task && !s.hidden ? (pt ? ' em: ' : ' on: ') + s.task.replace(/[.!?]+$/, '') : '') + '.');
    const news = [];
    const r = s.reminders || [], a = s.agents || [], h = s.headlines || [];
    if (r.length) news.push((pt ? (r.length === 1 ? 'Um lembrete tocou' : r.length + ' lembretes tocaram') : (r.length === 1 ? 'One reminder rang' : r.length + ' reminders rang')) + (s.hidden ? '.' : ': ' + r.slice(0, 3).join('; ') + '.'));
    if (a.length) news.push((pt ? (a.length === 1 ? 'Os agentes têm um resultado' : 'Os agentes têm ' + a.length + ' resultados') : (a.length === 1 ? 'The agents have one result' : 'The agents have ' + a.length + ' results')) + (s.hidden ? '.' : ': ' + a.slice(0, 3).join('; ') + '.'));
    if (s.emails > 0) news.push(pt ? (s.emails === 1 ? 'Chegou um e-mail importante.' : 'Chegaram ' + s.emails + ' e-mails importantes.') : (s.emails === 1 ? 'One important email arrived.' : s.emails + ' important emails arrived.'));
    if (h.length) news.push((pt ? (h.length === 1 ? 'Uma manchete nova: ' : h.length + ' manchetes novas. A mais recente: ') : (h.length === 1 ? 'One new headline: ' : h.length + ' new headlines. The latest: ')) + h[0].replace(/[.!?]+$/, '') + '.');
    if (!news.length) news.push(pt ? 'Nada chegou ao JARVIS nesse tempo.' : 'Nothing reached JARVIS in the meantime.');
    out.push(...news);
    const lines = CLOSING[pt ? 'pt' : 'en'], last = s.ms < 5 * 60000 ? CLOSING.short[pt ? 'pt' : 'en'] : lines[(Number(s.turn) || 0) % lines.length];
    out.push(s.formal === false ? last.replace('sem o senhor', 'sem você') : last);
    return out.join(' ');
  }
  const MUSIC = {
    missing: ['O Spotify não está instalado neste Mac. O Lock In segue sem música.', 'Spotify is not installed on this Mac. Lock In goes on without music.'],
    permission: ['O macOS não deixou o JARVIS controlar o Spotify. Permita em Ajustes do Sistema > Privacidade e Segurança > Automação e entre no Lock In de novo.', 'macOS did not let JARVIS control Spotify. Allow it in System Settings > Privacy & Security > Automation, then start Lock In again.'],
    silent: ['O Spotify abriu, mas a música não começou. Veja se você entrou na sua conta lá, ou aperte o play.', 'Spotify opened but the music did not start. Check that you are signed in there, or press play.'],
    link: ['O link da playlist em Settings não é do Spotify. O Lock In segue sem música.', 'The playlist link in Settings is not a Spotify link. Lock In goes on without music.'],
    recording: ['Sem música do Spotify durante a gravação: ela pode gerar bloqueio por direitos autorais no vídeo.', 'No Spotify music while recording: it can bring a copyright claim on the video.'],
    other: ['O Spotify não respondeu. O Lock In segue sem música.', 'Spotify did not answer. Lock In goes on without music.']
  };
  const musicNote = (error, lang) => (MUSIC[error] || MUSIC.other)[lang === 'pt' ? 0 : 1];

  // ---------- The session ----------
  let session = null, view = null;
  const active = () => !!session;
  function begin(o) { session = { since: o.now, minutes: o.minutes || null, task: o.task || '', reminders: [], agents: [], later: [] }; return session; }
  function end(now) { const s = session; session = null; return s && Object.assign(s, { ms: now - s.since }); }
  // Keeps something for the summary; run (optional) happens when he leaves.
  function hold(kind, text, run) { if (!session) return false; if (text && (kind === 'reminders' || kind === 'agents')) session[kind].push(String(text).replace(/\s+/g, ' ').trim().slice(0, 140)); if (run) session.later.push(run); return true; }
  const left = now => session && session.minutes ? session.since + session.minutes * 60000 - now : null;

  // ---------- The screen ----------
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  // hooks: {lang, hidden, task, exit(), talk(), setTask(text), music(action, value), volume, timeUp()}
  function mount(hooks) {
    unmount();
    const pt = hooks.lang === 'pt', l = (a, b) => pt ? a : b;
    const button = (label, fn, cls) => { const b = el('button', cls || 'lockButton', label); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const root = el('section', ''); root.id = 'lockin'; root.setAttribute('aria-label', 'Lock In');
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), dial = el('div', 'lockDial'), time = el('div', 'lockTime'), count = el('div', 'lockCount');
    ring.setAttribute('viewBox', '0 0 200 200'); ring.setAttribute('aria-hidden', 'true');
    const circle = cls => { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('cx', 100); c.setAttribute('cy', 100); c.setAttribute('r', 96); c.setAttribute('class', cls); c.setAttribute('pathLength', 1); ring.append(c); return c; };
    circle('lockTrack'); const progress = circle('lockProgress');
    dial.append(el('i', 'lockGlow'), ring, time, count);
    const task = el('input', 'lockTask'); task.type = 'text'; task.maxLength = 120; task.value = hooks.hidden ? '' : hooks.task || ''; task.placeholder = l('Em que você vai trabalhar?', 'What are you working on?'); task.setAttribute('aria-label', task.placeholder); task.hidden = !!hooks.hidden;
    task.addEventListener('change', () => hooks.setTask(task.value.trim())); task.addEventListener('keydown', ev => { if (ev.key === 'Enter') task.blur(); });
    const note = el('p', 'lockNote'); note.setAttribute('role', 'status');
    const music = el('div', 'lockMusic'), song = el('span', 'lockSong'), volume = el('input'); music.hidden = true;
    volume.type = 'range'; volume.min = 5; volume.max = 100; volume.value = hooks.volume; volume.setAttribute('aria-label', l('Volume da música', 'Music volume')); volume.addEventListener('change', () => hooks.music('volume', Number(volume.value)));
    const play = button(l('Pausar', 'Pause'), async () => { play.disabled = true; showMusic(await hooks.music('toggle')); play.disabled = false; });
    music.append(song, play, button(l('Próxima', 'Next'), async () => showMusic(await hooks.music('next'))), volume);
    const row = el('div', 'lockRow'); row.append(button(l('Falar com o JARVIS', 'Talk to JARVIS'), hooks.talk), button(l('Sair do Lock In', 'Leave Lock In'), hooks.exit, 'lockButton main'));
    root.append(dial, task, note, music, row); document.body.append(root); document.body.classList.add('locked-in');
    function showMusic(r) {
      if (!r) return;
      if (!r.ok) { note.textContent = musicNote(r.error, hooks.lang); return; }
      music.hidden = false; song.textContent = [r.track, r.artist].filter(Boolean).join(' · ') || 'Spotify'; play.textContent = r.playing ? l('Pausar', 'Pause') : l('Tocar', 'Play');
    }
    let asked = 0;
    function tick() {
      if (!session) return;
      const now = Date.now(), remaining = left(now);
      time.textContent = new Date(now).toLocaleTimeString(pt ? 'pt-BR' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
      count.textContent = remaining === null ? clock(now - session.since) : clock(remaining);
      progress.style.strokeDashoffset = remaining === null ? 1 - ((now - session.since) % 3600000) / 3600000 : Math.min(1, 1 - Math.max(0, remaining) / (session.minutes * 60000)) - 0;
      if (remaining !== null && remaining <= 0) { hooks.timeUp(); return; }
      // The song title, twice a minute and only while the screen is in view.
      if (!music.hidden && !document.hidden && now - asked > 30000) { asked = now; hooks.music('status').then(r => { if (session && r?.ok) showMusic(r); }).catch(() => {}); }
    }
    const timer = setInterval(tick, 1000); tick();
    const caption = el('p', 'lockCaption'); note.after(caption); let captionTimer = 0;
    view = { root, showMusic,
      caption: text => { clearTimeout(captionTimer); caption.textContent = text; captionTimer = setTimeout(() => { caption.textContent = ''; }, 14000); },
      dnd: () => { note.textContent = l('Não Perturbe do Mac ligado.', 'Mac Do Not Disturb is on.'); },
      // Recording began: his task leaves the screen, and so does the music.
      record: () => { task.hidden = true; music.hidden = true; note.textContent = musicNote('recording', hooks.lang); },
      note: text => { note.textContent = text; }, task: text => { task.value = text; }, stop() { clearInterval(timer); root.remove(); document.body.classList.remove('locked-in'); } };
    row.lastChild.focus({ preventScroll: true });
    return view;
  }
  function unmount() { view?.stop(); view = null; }
  const api = { DEFAULTS, PLAYLIST, settings, detect, length, clock, summary, musicNote, active, begin, end, hold, left, mount, unmount, current: () => session, view: () => view };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisLockIn = api;
})(typeof window !== 'undefined' ? window : globalThis);
