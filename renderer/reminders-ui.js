// Reminders on screen: the cards that appear when one rings, and the list with
// the form in the Calendar panel. All text goes in as text, never as HTML.
(function (global) {
  'use strict';
  const R = global.JarvisReminders;
  const e = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const button = (label, fn, cls) => { const b = e('button', cls || 'dashButton', label); b.type = 'button'; b.addEventListener('click', fn); return b; };

  // opts: {lang, hidden, call(action, payload), changed()}
  function ringing(box, rows, opts) {
    const l = (pt, en) => opts.lang === 'pt' ? pt : en;
    box.replaceChildren();
    box.hidden = !rows.length;
    const act = async (action, payload) => { await opts.call(action, payload); opts.changed(); };
    for (const r of rows.slice(0, 5)) {
      const card = e('section', 'reminderCard'), row = e('div', 'reminderActions');
      card.setAttribute('role', 'alert');
      card.append(e('span', 'reminderEyebrow', R.lateLabel(r, opts.lang) || l('Lembrete · ', 'Reminder · ') + R.clock(r.due)),
        e('strong', '', opts.hidden ? l('Detalhes fora de câmera.', 'Details off camera.') : r.text));
      row.append(button(l('Feito', 'Done'), () => act('reminder-done', { id: r.id }), 'dashButton selected'),
        button(l('Adiar 10 min', 'Snooze 10 min'), () => act('reminder-snooze', { id: r.id, minutes: 10 })));
      card.append(row); box.append(card);
    }
    if (rows.length > 5) box.append(e('p', 'reminderMore', '+' + (rows.length - 5) + l(' no Calendário', ' in the Calendar panel')));
  }

  const REPEAT = { none: ['Uma vez', 'Once'], daily: ['Todos os dias', 'Every day'], weekdays: ['Segunda a sexta', 'Monday to Friday'], weekly: ['Toda semana', 'Every week'] };
  // opts: {lang, call(action, payload), changed(), notify(text)}
  function mount(section, opts) {
    const l = (pt, en) => opts.lang === 'pt' ? pt : en;
    const list = e('div'), status = e('p', 'dashMeta'), form = e('form', 'reminderForm');
    status.setAttribute('role', 'status');
    const field = (type, label) => { const i = e('input', 'dashInput'); i.type = type; i.required = true; i.setAttribute('aria-label', label); return i; };
    const text = field('text', l('Do que lembrar', 'What to remember')), date = field('date', l('Data', 'Date')), time = field('time', l('Horário', 'Time'));
    text.maxLength = R.MAX_TEXT; text.placeholder = l('Ligar para o banco', 'Call the bank');
    date.value = global.JarvisDashboard.dateKey(new Date());
    const repeat = e('select', 'dashInput'); repeat.setAttribute('aria-label', l('Repetição', 'Repeat'));
    for (const id of R.REPEATS) { const o = e('option', '', REPEAT[id][opts.lang === 'pt' ? 0 : 1]); o.value = id; repeat.append(o); }
    const add = e('button', 'dashButton selected', l('Criar lembrete', 'Set reminder')); add.type = 'submit';
    form.append(text, date, time, repeat, add);
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      let due = new Date(date.value + 'T' + time.value + ':00').getTime();
      if (!text.value.trim() || !Number.isFinite(due)) return;
      // A repeating reminder starts at its first valid time from that date on.
      if (repeat.value !== 'none') due = R.nextRepeat({ at: time.value, repeat: repeat.value, weekday: new Date(due).getDay() }, new Date(Math.max(Date.now(), due - 1)));
      const r = await opts.call('reminder-add', { text: text.value, due, repeat: repeat.value });
      status.textContent = r.ok ? l('Marcado para ', 'Set for ') + R.whenLabel(r.reminder, opts.lang) + '.'
        : r.error === 'past' ? l('Esse horário já passou.', 'That time has already passed.') : l('Não foi possível salvar o lembrete.', 'Could not save the reminder.');
      if (r.ok) { text.value = ''; opts.changed(); paint(); }
    });
    const row = (title, sub, ...buttons) => {
      const el = e('div', 'eventRow'), desc = e('div', 'eventText');
      desc.append(e('strong', '', title), e('small', '', sub)); el.append(desc, ...buttons); list.append(el);
    };
    async function paint() {
      const r = await opts.call('reminder-list');
      list.replaceChildren();
      if (!r.ok) { list.append(e('p', 'dashEmpty', l('Lembretes indisponíveis: a memória local não abriu.', 'Reminders unavailable: the local memory did not open.'))); return; }
      const act = (action, payload) => async () => { await opts.call(action, payload); opts.changed(); paint(); };
      for (const x of r.ringing) row(x.text, R.lateLabel(x, opts.lang) || l('Tocou às ', 'Rang at ') + R.clock(x.due),
        button(l('Feito', 'Done'), act('reminder-done', { id: x.id })), button(l('Adiar 10 min', 'Snooze 10 min'), act('reminder-snooze', { id: x.id, minutes: 10 })));
      r.upcoming.forEach((x, i) => row((i + 1) + '. ' + x.text, R.whenLabel(x, opts.lang), button(l('Cancelar', 'Cancel'), act('reminder-cancel', { ids: [x.id] }))));
      if (!list.children.length) list.append(e('p', 'dashEmpty', l('Nenhum lembrete marcado.', 'No reminders set.')));
    }
    const head = e('div', 'dashCardHead');
    head.append(e('h3', '', l('Lembretes', 'Reminders')), button(l('Testar aviso', 'Test alert'), async () => {
      const r = await opts.notify(l('Os avisos do JARVIS funcionam neste Mac.', 'JARVIS alerts work on this Mac.'));
      status.textContent = r && r.ok ? l('Aviso enviado. Se nada apareceu, permita o Electron em Ajustes do Sistema > Notificações.', 'Alert sent. If nothing appeared, allow Electron in System Settings > Notifications.')
        : l('Os avisos não estão disponíveis aqui.', 'Alerts are not available here.');
    }));
    section.append(head, list, form, status, e('p', 'dashMeta', l('Tocam no Mac com o JARVIS aberto, mesmo com a janela fechada. O que vencer com ele encerrado aparece na próxima abertura.',
      'They ring on the Mac while JARVIS is open, even with the window closed. Anything due while it is quit appears the next time it opens.')));
    paint();
    return { paint };
  }
  global.JarvisRemindersUI = { ringing, mount };
})(window);
