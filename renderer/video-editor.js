// The Editor's desk: he hands over the phone's video and his ready script, checks
// what JARVIS understood, and gets the finished Reel. The work happens in
// video/ on this Mac; this file only shows it and passes his choices on.
(function (global) {
  'use strict';
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const VERB = '(?:edit(?:a|e|ar)?|cort(?:a|e|ar)|cut|trim|legend(?:a|e|ar)|caption|mont(?:a|e|ar)|finaliz(?:a|e|ar))';
  const WANTS = new RegExp('^(?:(?:editor|jarvis|por favor|please|ei|hey)[,:]?\\s+)*(?:(?:voce )?(?:pode|consegue|can you|could you|quero que voce|i want you to|quero|preciso|vamos|let\'s|let us|me ajuda a)\\s+)?' + VERB + '\\s+(?!.*\\b(?:texto|codigo|email|foto|plano de|ideias?|plan|ideas?)\\b).{0,70}?\\b(?:videos?|reels?|gravac(?:ao|oes)|recording|footage|clipes?)\\b');
  const OPENS = /^(?:(?:abr(?:e|a|ir)|mostr(?:a|e)|open|show(?: me)?|quero|vai (?:para|pro))\s+)?(?:o |the )?(?:editor de videos?|video editor)$/;
  const MARK = /\[\s*(?:b[\s-]*rolls?|textos? (?:na|no) (?:tela|ecra)|citacao)[^\]]*?:[^\]]+\]/;
  // Only a request to edit a video of his. Talk about videos, and plans for one, stay with the chat and the agents.
  function detect(text) {
    const raw = String(text || '').trim(), first = raw.split('\n')[0], head = fold(first).replace(/[.!?]+$/, '').trim(), marked = MARK.test(fold(raw));
    if (OPENS.test(head) && !raw.includes('\n')) return { type: 'open', script: '' };
    const wants = head.length < 400 && WANTS.test(head.slice(0, 200));
    if (!wants) return null;
    if (marked) { // "edit my video with this script:" and the script below or after the colon
      const nl = raw.indexOf('\n'), colon = first.lastIndexOf(':', first.search(/\[/) < 0 ? undefined : first.search(/\[/));
      return { type: 'edit', script: (nl > 0 && !MARK.test(fold(first)) ? raw.slice(nl + 1) : colon > 0 ? raw.slice(colon + 1) : raw).trim() };
    }
    return raw.length < 200 ? { type: 'edit', script: '' } : null;
  }

  const ERRORS = {
    busy: ['Já estou trabalhando num vídeo.', 'I am already working on a video.'], cancelled: ['Parado. Nada foi perdido.', 'Stopped. Nothing was lost.'],
    tools: ['Faltam as ferramentas de vídeo.', 'The video tools are missing.'], type: ['Não consegui abrir esse arquivo. Ele pode estar incompleto ou em outro formato.', 'I could not open that file. It may be incomplete or in another format.'],
    'no-sound': ['Esse vídeo não tem som, e eu edito pela sua fala.', 'That video has no sound, and I edit by your speech.'], 'no-speech': ['Não ouvi fala nesse vídeo.', 'I heard no speech in that video.'],
    long: ['O vídeo tem mais de 30 minutos. Escolha um mais curto.', 'The video is over 30 minutes long. Choose a shorter one.'], space: ['Falta espaço no disco do Mac.', 'The Mac is out of disk space.'],
    quote: ['Uma citação está sem fonte. Diga autor e obra, ou marque que a frase é sua.', 'A quotation has no source. Give its author and work, or say the words are yours.'], source: ['Escreva autor e obra, por exemplo: Goethe, Fausto.', 'Write the author and the work, for example: Goethe, Faust.'],
    'source-gone': ['A gravação original mudou de lugar. Escolha o vídeo de novo.', 'The original recording was moved. Choose the video again.'], 'music-gone': ['O arquivo da música mudou de lugar. Escolha de novo.', 'The music file was moved. Choose it again.'],
    empty: ['Não sobrou nenhum trecho. Ligue pelo menos uma frase.', 'No line is left. Turn at least one on.'], network: ['A biblioteca de imagens não respondeu. Tente de novo ou use um arquivo seu.', 'The picture library did not answer. Try again or use a file of yours.'],
    platform: ['Este computador não é compatível com o editor.', 'This computer cannot run the editor.']
  };
  const api = { detect };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisVideo = api;
  if (typeof document === 'undefined' || !global.jarvisAPI?.video) return;

  // ---- The panel ----
  const bridge = global.jarvisAPI.video, el = hudEl;
  let body = null, state = null, draft = '', note = '', told = '', working = null, looking = 0, picker = null;
  const pt = () => lastLang === 'pt', L = (a, b) => pt() ? a : b;
  const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const why = r => { const e = ERRORS[r.error]; return e ? L(e[0], e[1]) : L('Não deu certo', 'That did not work') + (r.detail ? ': ' + r.detail : '.'); };
  const button = (label, run, kind) => { const b = el('button', 'hqBtn' + (kind ? ' ' + kind : ''), label); b.type = 'button'; b.onclick = () => void run(b); return b; };
  const row = (...kids) => { const d = el('div', 'veRow'); d.append(...kids.filter(Boolean)); return d; };
  const open = () => body && !panelStale(body);

  async function act(action, data, opts) {
    const r = await bridge.do(action, data || {});
    if (r.project !== undefined && state) state.project = r.project;
    if (r.tools && state) state.tools = r.tools;
    note = r.ok || r.error === 'dismissed' ? '' : why(r);
    if (!(opts && opts.quiet && r.ok)) draw();
    if (r.ok && r.project && !r.project.output) freshen();
    return r;
  }
  // The frame beside the lines follows every change.
  let timer = 0; const freshen = () => { clearTimeout(timer); timer = setTimeout(() => void preview(), 250); };
  const STEPS = { install: ['Baixando as ferramentas', 'Downloading the tools'], sound: ['Separando o som', 'Taking the sound out'], listen: ['Ouvindo e escrevendo as legendas', 'Listening and writing the captions'], render: ['Montando o vídeo', 'Making the video'], finish: ['Conferindo e fazendo a capa', 'Checking it and making the cover'] };
  async function long(action, data) {
    working = { step: action === 'install' ? 'install' : action === 'start' ? 'sound' : 'render', value: 0 }; note = ''; draw();
    let r; try { r = await bridge.do(action, data || {}); } catch (err) { r = { ok: false, error: 'failed', detail: String(err.message || err).slice(0, 200) }; }
    working = null;
    if (r.project !== undefined) state.project = r.project; if (r.tools) state.tools = r.tools;
    note = r.ok || r.error === 'dismissed' ? '' : why(r);
    draw(); return r;
  }
  bridge.onEvent(e => { if (e.type !== 'progress' || !working) return; working = { step: e.step, value: e.value }; if (open()) progress(body.querySelector('.veWork')); });
  function progress(box) {
    if (!box || !working) return;
    const s = STEPS[working.step] || STEPS.render, pct = Math.round((working.value || 0) * 100);
    box.querySelector('strong').textContent = L(s[0], s[1]) + (pct > 0 && pct < 100 ? ' · ' + pct + '%' : '…'); box.querySelector('progress').value = working.value || 0;
  }

  function draw() {
    if (!open()) return;
    const top = $('#panelView').scrollTop; body.textContent = ''; body.classList.add('videoDesk');
    if (working) {
      const w = el('div', 'veWork'), bar = el('progress'); bar.max = 1; w.append(el('strong'), bar, el('p', 'veDim', L('Você pode continuar usando o JARVIS.', 'You can keep using JARVIS.')), button(L('Parar', 'Stop'), () => bridge.do('cancel', {})));
      body.append(w); progress(w); return;
    }
    if (told) { body.append(el('p', 'veLead', told)); told = ''; }
    if (note) { const n = el('p', 'veNote', note); n.setAttribute('role', 'alert'); body.append(n); }
    if (!state) return;
    if (!state.tools.ok) body.append(el('p', null, L(...ERRORS.platform)));
    else if (!state.tools.ready) tools(); else if (!state.project) begin(); else { if (state.project.output) result(state.project); review(state.project); }
    $('#panelView').scrollTop = top;
  }
  function tools() {
    const mb = Math.round(state.tools.bytes / 1e6);
    body.append(el('p', 'veLead', L('Para editar aqui no Mac, preciso baixar duas ferramentas gratuitas, uma única vez: cerca de ', 'To edit on this Mac I need two free tools, downloaded once: about ') + mb + ' MB.'),
      row(button(L('Baixar as ferramentas', 'Download the tools'), async () => { const r = await long('install'); if (r.ok) draw(); }, 'main')));
  }
  function begin() {
    const area = el('textarea', 'veScript'); area.value = draft; area.rows = 12; area.placeholder = L('TÍTULO: …\n0-3s: a primeira frase\n[B-ROLL: estátua de Atlas]\n[TEXTO NA TELA: 1. Comece pequeno]', 'TÍTULO: …\n0-3s: the first line\n[B-ROLL: statue of Atlas]\n[TEXTO NA TELA: 1. Start small]');
    area.oninput = () => { draft = area.value; }; const label = el('label', 'veLabel', L('Roteiro', 'Script')); label.append(area);
    body.append(el('p', 'veLead', L('Cole o roteiro pronto e escolha o vídeo do celular. Sem roteiro, eu corto as pausas e ponho as legendas.', 'Paste the ready script and choose the video from your phone. Without a script, I cut the pauses and add the captions.')), label,
      row(button(L('Escolher o vídeo e editar', 'Choose the video and edit'), async () => { const r = await long('start', { script: draft }); if (r.ok) { draft = ''; looking = 0; freshen(); } }, 'main')),
      el('p', 'veDim', L('Tudo é feito neste Mac. A gravação original nunca é alterada, e nada é postado.', 'Everything happens on this Mac. The original recording is never changed, and nothing is posted.')));
  }

  const CHECKS = {
    length: c => [L('Duração', 'Length'), clock(c.seconds) + (c.ok ? '' : L(' (o combinado é de 35 a 60 segundos)', ' (the target is 35 to 60 seconds)'))],
    hook: c => [L('Abertura', 'Opening'), c.text ? '“' + c.text + '”' : L('sem fala no começo', 'no speech at the start')],
    title: c => [L('Título fixo', 'Fixed title'), c.ok ? L('o vídeo inteiro', 'the whole video') : L('falta escrever', 'not written yet')],
    captions: c => [L('Legendas', 'Captions'), c.ok ? L('em toda a fala', 'on all speech') : L('desligadas: sem som não se entende', 'off: it cannot be followed without sound')],
    rhythm: c => [L('Ritmo', 'Pace'), L('mais longo sem mudança: ', 'longest without a change: ') + c.seconds.toLocaleString(pt() ? 'pt-BR' : 'en') + ' s'],
    broll: c => ['B-roll', c.have + L(' de ', ' of ') + c.want + L(' pedidos no roteiro', ' asked for in the script')],
    quotes: c => [L('Citações', 'Quotations'), c.ok ? L('nenhuma sem fonte', 'none without a source') : c.missing + L(' sem fonte: preciso de você', ' without a source: I need you')],
    rights: c => [L('Direitos', 'Rights'), c.free + L(' de uso livre, ', ' free to use, ') + c.own + L(c.own === 1 ? ' arquivo seu' : ' arquivos seus', c.own === 1 ? ' file of yours' : ' files of yours') + (c.music === 'own' ? L('; confira o direito da música', '; check the rights to the music') : '')],
    script: c => [L('Roteiro', 'Script'), c.found + L(' de ', ' of ') + c.words + L(' palavras faladas', ' words spoken')],
    music: c => [L('Música', 'Music'), c.ok ? L('abaixa quando você fala', 'lowers when you speak') : L('nenhuma', 'none')]
  };
  function result(p) {
    const o = p.output, box = el('section', 'veDone'), side = el('div'), img = el('img'); img.src = o.thumb; img.alt = L('Capa do vídeo', 'Video cover');
    side.append(el('h3', null, L('Vídeo pronto', 'Video ready')), el('p', null, clock(o.seconds) + ' · ' + Math.max(1, Math.round(o.size / 1e6)) + ' MB · ' + L('em Filmes, pasta JARVIS, ', 'in Movies, JARVIS folder, ') + o.folder),
      row(button(L('Assistir', 'Watch'), () => act('play', {}, { quiet: true }), 'main'), button(L('Mostrar no Finder', 'Show in Finder'), () => act('reveal', {}, { quiet: true })), button(L('Outra foto na capa', 'Another cover photo'), async b => { b.disabled = true; await act('cover'); })),
      el('p', 'veDim', L('Junto vão a capa, a lista de fontes, o passo a passo para o CapCut e as legendas separadas. ', 'With it come the cover, the list of sources, the steps for CapCut and separate captions. ') + (o.original ? L('A gravação original não foi alterada.', 'The original recording was not changed.') : L('Atenção: a gravação original mudou durante a edição, e não fui eu.', 'Note: the original recording changed during the edit, not by me.'))));
    box.append(img, side); body.append(box);
  }
  function review(p) {
    const cols = el('div', 'veCols'), main = el('div'), side = el('aside', 'veSide');
    main.append(el('p', 'veLead', clock(p.before) + L(' de gravação viraram ', ' of recording became ') + clock(p.seconds) + '. ' + L('Confira as frases. Clique numa palavra para mudar o destaque amarelo.', 'Check the lines. Click a word to change the yellow highlight.')));
    const title = el('input', 'veTitle'); title.value = p.title; title.maxLength = 90; title.placeholder = L('Título fixo no topo', 'Fixed title at the top'); title.setAttribute('aria-label', title.placeholder);
    title.onchange = () => void act('edit', { do: 'title', text: title.value }); main.append(title);
    for (const s of p.sentences) main.append(sentence(p, s));
    if (p.auto.length) main.append(el('p', 'veDim', L('No final aparece também em texto: ', 'At the end this also appears as text: ') + p.auto[0]));
    if (p.notes.length) main.append(el('p', 'veDim', L('Pedidos do roteiro que dependem da gravação: ', 'Requests in the script that depend on the filming: ') + p.notes.join('; ')));
    side.append(look(p), checklist(p), settings(p), music(p),
      row(button(p.output ? L('Exportar de novo', 'Export again') : L('Exportar o vídeo', 'Export the video'), () => long('export'), 'main')), row(button(L('Editar outro vídeo', 'Edit another video'), () => { state.project = null; note = ''; draw(); }, 'quiet')));
    cols.append(main, side); body.append(cols);
  }
  const NOTES = { take: ['repetida depois, ficou a última', 'said again later, the last one stays'], extra: ['fora do roteiro', 'not in the script'] };
  function sentence(p, s) {
    const box = el('section', 'veLine' + (s.keep ? '' : ' off')), keep = el('input'), text = el('p', 'veWords');
    keep.type = 'checkbox'; keep.checked = s.keep; keep.setAttribute('aria-label', L('Manter esta frase', 'Keep this line')); keep.onchange = () => void act('edit', { do: 'keep', sentence: s.id, value: keep.checked });
    for (const w of s.words) {
      if (w.cut) { const b = button(w.t, () => act('edit', { do: 'cut', sentence: s.id, word: w.i })); b.className = 'veWord cut'; b.title = L('Cortada. Clique para trazer de volta.', 'Left out. Click to bring it back.'); text.append(b, ' '); continue; }
      const b = button(w.t, () => act('edit', { do: 'key', sentence: s.id, word: w.i })); b.className = 'veWord' + (w.key ? ' key' : ''); b.setAttribute('aria-pressed', String(w.key)); text.append(b, ' ');
    }
    const fix = button(L('Corrigir', 'Correct'), () => {
      const i = el('input', 'veTitle'); i.value = s.words.filter(w => !w.cut).map(w => w.t).join(' '); let sent = false; const done = () => { if (sent) return; sent = true; void act('edit', { do: 'text', sentence: s.id, text: i.value }); };
      i.onkeydown = e => { if (e.key === 'Enter') done(); if (e.key === 'Escape') { sent = true; e.stopPropagation(); draw(); } }; i.onblur = done; text.replaceWith(i); i.focus();
    }, 'quiet');
    const add = (type, label) => button(label, b => {
      const i = el('input', 'veTitle'); i.placeholder = type === 'broll' ? L('O que mostrar aqui', 'What to show here') : L('Texto na tela', 'Text on screen'); let sent = false;
      i.onkeydown = e => { if (e.key === 'Enter' && i.value.trim() && !sent) { sent = true; void act('edit', { do: 'add', sentence: s.id, type, text: i.value }); } if (e.key === 'Escape') { e.stopPropagation(); draw(); } }; b.replaceWith(i); i.focus();
    }, 'quiet');
    const line = el('div', 'veHead'); line.append(keep, text); box.append(line);
    if (s.note) box.append(el('small', 'veDim', L(...NOTES[s.note])));
    for (const c of p.cues.filter(c => c.sentence === s.id)) box.append(cue(c));
    if (s.keep) box.append(row(fix, add('broll', '+ B-roll'), add('text', L('+ Texto', '+ Text')), button(L('Ver', 'Look'), () => { const w = p.cues.find(c => c.sentence === s.id && c.start !== null); looking = w ? w.start + 0.6 : null; if (looking === null) looking = startOf(p, s); void preview(); }, 'quiet')));
    return box;
  }
  // Where a line falls in the finished video, near enough for a look at it.
  const startOf = (p, s) => { const live = p.sentences.filter(x => x.keep), n = x => x.words.filter(w => !w.cut).length, total = live.reduce((t, x) => t + n(x), 0) || 1; let before = 0; for (const x of live) { if (x === s) break; before += n(x); } return p.seconds * (before + n(s) / 2) / total; };
  function cue(c) {
    const box = el('div', 'veCue'), info = el('div'); let head = c.type === 'broll' ? 'B-roll' : c.source || c.ask ? L('Citação', 'Quotation') : L('Texto na tela', 'Text on screen');
    if (c.start !== null) head += ' · ' + clock(c.start) + L(' a ', ' to ') + clock(c.end);
    info.append(el('small', 'veDim', head), el('p', null, c.type === 'text' && (c.source || c.ask) ? '“' + c.text + '”' : c.text));
    const drop = button(L('Tirar', 'Remove'), () => act('edit', { do: 'remove', cue: c.id }), 'quiet');
    if (c.type === 'text') {
      if (c.source) info.append(el('small', null, c.source));
      if (c.ask) {
        const i = el('input', 'veTitle'); i.placeholder = L('Autor, obra', 'Author, work'); i.value = c.source; const send = () => act('edit', { do: 'source', cue: c.id, text: i.value }); i.onkeydown = e => { if (e.key === 'Enter') void send(); };
        info.append(el('p', 'veNote', L('Esta citação chegou sem fonte completa. Quem disse, e em que obra?', 'This quotation came without a full source. Who said it, and in which work?')), i, row(button(L('Guardar a fonte', 'Save the source'), send), button(L('A frase é minha', 'The words are mine'), () => act('edit', { do: 'mine', cue: c.id }))));
      }
      info.append(row(drop)); box.append(info); return box;
    }
    if (c.asset) {
      const img = el('img'); img.src = c.asset.thumb; img.alt = ''; box.append(img);
      info.append(el('small', null, c.asset.name + (c.asset.origin === 'commons' ? ' · ' + c.asset.license + ' · ' + c.asset.author : L(' · arquivo seu', ' · your file'))), row(button(c.asset.whole ? L('Encher a tela', 'Fill the screen') : L('Mostrar inteira', 'Show all of it'), () => act('edit', { do: 'whole', cue: c.id }), 'quiet'), button(L('Trocar', 'Change'), () => act('edit', { do: 'clear', cue: c.id }), 'quiet'), drop));
    } else {
      info.append(row(button(L('Usar arquivo meu', 'Use a file of mine'), () => act('asset', { cue: c.id }), c.own ? 'main' : ''), button(L('Buscar imagem livre', 'Find a free picture'), () => find('image', c.query, c.id)), drop));
      if (picker && picker.cue === c.id) info.append(shelf());
    }
    box.append(info); return box;
  }
  async function find(kind, query, cueId) {
    const mine = picker = { kind, query, cue: cueId, items: null }; draw();
    const r = await bridge.do('search', { kind, query }); if (picker !== mine) return;
    mine.items = r.ok ? r.items : []; mine.note = r.ok ? '' : why(r); draw();
  }
  function shelf() {
    const s = picker, box = el('div', 'veShelf'), i = el('input', 'veTitle'); i.value = s.query; i.setAttribute('aria-label', L('Palavras da busca', 'Search words')); i.placeholder = L('Palavras da busca, em inglês acha mais', 'Search words');
    const go = () => find(s.kind, i.value, s.cue); i.onkeydown = e => { if (e.key === 'Enter') void go(); };
    box.append(row(i, button(L('Buscar', 'Search'), go), button(L('Fechar', 'Close'), () => { picker = null; draw(); }, 'quiet')));
    if (!s.items) box.append(el('p', 'veDim', L('Buscando no acervo livre da Wikimedia…', 'Searching Wikimedia\u2019s free collection…')));
    else if (!s.items.length) box.append(el('p', 'veDim', s.note || L('Nada livre de direitos com essas palavras. Tente outras.', 'Nothing free of rights with those words. Try others.')));
    else {
      const grid = el('div', s.kind === 'image' ? 'veGrid' : 'veList');
      for (const x of s.items) {
        const b = button('', async b => { b.disabled = true; const kind = s.kind, r = await act('choose', { n: x.n, cue: s.cue }, { quiet: true }); if (r.ok) { picker = null; draw(); } else b.disabled = false; }); b.className = 'vePick'; b.title = x.title + ' · ' + x.license + ' · ' + x.author;
        if (x.thumb) { const img = el('img'); img.src = x.thumb; img.alt = x.title; b.append(img); } else b.textContent = x.title + (x.seconds ? ' · ' + clock(x.seconds) : '');
        grid.append(b);
      }
      box.append(grid, el('small', 'veDim', L('Só domínio público e CC0. Confira se a imagem é mesmo o que você quer dizer.', 'Public domain and CC0 only. Check that the picture is what you mean.')));
    }
    return box;
  }
  let shot = '';
  function look(p) {
    const box = el('div', 'veLook'), img = el('img'), range = el('input'); img.alt = L('Um quadro do vídeo pronto', 'A frame of the finished video'); if (shot) img.src = shot; else img.hidden = true;
    range.type = 'range'; range.min = 0; range.max = p.seconds.toFixed(1); range.step = 0.1; range.value = looking || 0; range.setAttribute('aria-label', L('Momento do vídeo', 'Moment of the video')); range.onchange = () => { looking = Number(range.value); void preview(); };
    box.append(img, range, el('small', 'veDim', L('Confira se nada cobre o seu rosto.', 'Check that nothing covers your face.'))); return box;
  }
  async function preview() {
    const at = looking, r = await bridge.do('preview', { t: at || 0.4 }); if (!open() || at !== looking) return;
    if (r.ok) { shot = r.image; const img = body.querySelector('.veLook img'); if (img) { img.src = shot; img.hidden = false; } const range = body.querySelector('.veLook input'); if (range) range.value = at || 0; }
  }
  function checklist(p) {
    const ul = el('ul', 'veChecks'); for (const c of p.checks) { const [name, text] = CHECKS[c.id](c), li = el('li', c.ok ? 'ok' : c.stop ? 'stop' : 'warn'); li.append(el('strong', null, name), ' ', el('span', null, text)); ul.append(li); } return ul;
  }
  function settings(p) {
    const box = el('div', 'veSet'), tick = (name, label) => { const l = el('label', 'check'), i = el('input'); i.type = 'checkbox'; i.checked = p.options[name]; i.onchange = () => void act('edit', { do: 'option', name, value: i.checked }); l.append(i, ' ' + label); box.append(l); };
    tick('captions', L('Legendas', 'Captions')); tick('zoom', L('Zoom leve nos cortes', 'Light zoom on cuts')); tick('grade', L('Cor quente e escura', 'Warm, dark colour'));
    const l = el('label', null, L('Altura das legendas ', 'Caption height ')), s = el('select'); for (const [v, t] of [['high', L('mais alta', 'higher')], ['normal', 'normal'], ['low', L('mais baixa', 'lower')]]) { const o = el('option', null, t); o.value = v; s.append(o); }
    s.value = p.options.height; s.onchange = () => void act('edit', { do: 'option', name: 'height', value: s.value }); l.append(s); box.append(l);
    if (p.cues.some(c => c.type === 'broll')) box.append(row(button(L('Pasta dos meus B-rolls', 'Folder with my B-roll'), async () => { const r = await act('folder'); if (r.ok) { told = !r.matched ? L('Nenhum arquivo dessa pasta tem no nome as palavras do roteiro. Você pode escolher um por um.', 'No file in that folder has the words of the script in its name. You can choose them one by one.') : r.matched === 1 ? L('1 B-roll do roteiro foi achado pelo nome do arquivo.', '1 B-roll in the script was found by file name.') : r.matched + L(' B-rolls do roteiro foram achados pelo nome do arquivo.', ' B-rolls in the script were found by file name.'); draw(); } })));
    return box;
  }
  function music(p) {
    const box = el('div', 'veSet');
    if (p.music) box.append(el('p', null, L('Música: ', 'Music: ') + p.music.name + (p.music.license ? ' · ' + p.music.license : '')), row(button(L('Trocar', 'Change'), () => act('music')), button(L('Tirar', 'Remove'), () => act('edit', { do: 'no-music' }), 'quiet')));
    else {
      box.append(el('p', null, p.wantsMusic ? L('Música pedida no roteiro: ', 'Music asked for in the script: ') + p.wantsMusic : L('Ainda sem música.', 'No music yet.')), row(button(L('Escolher música', 'Choose music'), () => act('music')), button(L('Buscar piano livre', 'Find free piano'), () => find('audio', 'piano classical', 0))));
      if (picker && picker.kind === 'audio') box.append(shelf());
    }
    return box;
  }

  async function show(script) {
    body = openPanel(L('Editor de vídeo', 'Video editor')); shot = '';
    if (script) draft = script;
    const r = await bridge.do('status', {}); if (!open()) return { ok: true, opened: 'video editor' };
    state = { tools: r.tools || { ok: false }, project: script ? null : r.project }; draw(); if (state.project && !working) void preview();
    return { ok: true, opened: 'video editor', message: !state.tools.ready ? 'The tools must be downloaded first, by a button on screen.' : state.project ? 'The last edit is on screen.' : 'User must paste the script and choose the video on screen.' };
  }
  api.open = script => JarvisStage.go('video', { script: script || '' });
  // Typed or read by the classic voice. True when it was a request for this desk.
  api.command = async (text, opts) => {
    const c = detect(text); if (!c) return false;
    addMsg('user', c.script ? text.trim().split('\n')[0].slice(0, 200) : text); await api.open(c.script);
    const line = api.line(!!c.script); addMsg('assistant', line); remember('assistant', line); if (opts && opts.voice) await speak(line, true, { from: opts.turn }); return true;
  };
  api.line = script => { const sir = sirWord(); return script ? L('O roteiro já está na mesa do Editor' + sir + '. Falta escolher o vídeo.', 'The script is on the Editor\u2019s desk' + sir + '. Now choose the video.') : L('O Editor está pronto' + sir + '. Cole o roteiro e escolha o vídeo.', 'The Editor is ready' + sir + '. Paste the script and choose the video.'); };
  JarvisStage.define('video', async args => show(args.script));
  document.getElementById('videoNav')?.addEventListener('click', () => void api.open());
})(typeof window !== 'undefined' ? window : globalThis);
