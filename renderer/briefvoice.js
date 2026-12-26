// The lines JARVIS wraps around the briefing: an opening that depends on the
// hour, comments on training and a personal sign-off. Pure logic, no model
// call. Facts always come from the caller; nothing here states one of its own.
(function (global) {
  'use strict';
  // Original, understated lines. The clock describes the briefing, not
  // when the user woke up. No inference about discipline, sleep or lateness.
  const OPENING = {
    night: [
      ['It is {time}, {who}. Here are the essentials for now.', 'São {time}, {who}. Aqui está apenas o essencial por enquanto.'],
      ['{who}, it is {time}. Let us keep this brief.', '{who}, são {time}. Vamos manter isto breve.']
    ],
    dawn: [
      ['It is {time}. An admirably early slot for a briefing.', 'São {time}. Um horário admiravelmente cedo para um briefing.'],
      ['It is {time}. Even the briefing has a head start.', 'São {time}. Até o briefing saiu na frente.'],
      ['It is {time}. I shall spare you the fanfare.', 'São {time}. Vou dispensar a fanfarra.']
    ],
    morning: [
      ['It is {time}. I have spared you the pleasure of opening several tabs.', 'São {time}. Poupei o senhor do prazer de abrir várias abas.'],
      ['It is {time}. The executive summary is rather more civilised than an inbox.', 'São {time}. Um resumo executivo é bem mais civilizado do que uma caixa de entrada.'],
      ['It is {time}. A brief briefing. A surprisingly sensible specification.', 'São {time}. Um briefing breve. Uma especificação surpreendentemente sensata.'],
      ['It is {time}. Let us begin with information rather than enthusiasm.', 'São {time}. Vamos começar com informação, não com entusiasmo.'],
      ['It is {time}. A respectable moment for a little perspective.', 'São {time}. Um momento respeitável para colocar as coisas em perspectiva.']
    ],
    late: [
      ['It is {time}. The morning is approaching its final act.', 'São {time}. A manhã já se aproxima do último ato.'],
      ['It is {time}. Technically still a morning briefing. Rather efficient.', 'São {time}. Tecnicamente, ainda é um briefing matinal. Bastante eficiente.'],
      ['It is {time}. The briefing has acquired a certain lunchtime elegance.', 'São {time}. O briefing adquiriu uma certa elegância de horário de almoço.']
    ],
    noon: [
      ['It is {time}. Shall we call it an executive lunch briefing?', 'São {time}. Podemos chamá-lo de briefing executivo de almoço?'],
      ['It is {time}. The term morning briefing is becoming wonderfully flexible.', 'São {time}. O termo briefing matinal está ficando maravilhosamente flexível.'],
      ['It is {time}. I shall avoid the bureaucratic question of what to call this briefing.', 'São {time}. Vou evitar a questão burocrática de como chamar este briefing.']
    ],
    afternoon: [
      ['It is {time}. Our first briefing of the day has opted for an afternoon slot.', 'São {time}. Nosso primeiro briefing do dia optou por uma sessão vespertina.'],
      ['It is {time}. An afternoon briefing has the advantage of needing no introduction.', 'São {time}. Um briefing à tarde tem a vantagem de dispensar apresentações.'],
      ['It is {time}. Let us make the remaining day count.', 'São {time}. Vamos fazer valer o restante do dia.']
    ],
    evening: [
      ['It is {time}. A morning briefing with rather ambitious branding.', 'São {time}. Um briefing matinal com um posicionamento de marca bastante ambicioso.'],
      ['It is {time}. We appear to have an evening edition.', 'São {time}. Parece que temos uma edição noturna.'],
      ['It is {time}. I shall deliver the abridged edition of the day.', 'São {time}. Vou entregar a edição resumida do dia.']
    ],
    again: [
      ['It is {time}. A second opinion from the same intelligence. Economical.', 'São {time}. Uma segunda opinião da mesma inteligência. Econômico.'],
      ['It is {time}. Another briefing, without the unnecessary ceremony.', 'São {time}. Outro briefing, sem a cerimônia desnecessária.'],
      ['It is {time}. I see the executive summary has a sequel.', 'São {time}. Vejo que o resumo executivo ganhou uma continuação.']
    ]
  };
  const NEUTRAL_OPENING = [
    ['It is {time}. Here is the day at a glance.', 'São {time}. Aqui está o panorama do dia.'],
    ['It is {time}. Let us review what matters most.', 'São {time}. Vamos revisar o que mais importa.'],
    ['It is {time}. Here is your briefing.', 'São {time}. Seu briefing está pronto.']
  ];
  // Garmin's recorded sleep end is not a verified moment of waking.
  const WAKE_OPENING = {
    neutral: [
      ['At {wake}, Garmin recorded the end of your sleep. Here is your briefing at {time}.', 'Às {wake}, o Garmin registrou o fim do seu sono. Aqui está seu briefing das {time}.'],
      ['It is {time}. Your recorded sleep ended at {wake}, according to Garmin.', 'São {time}. Segundo o Garmin, o fim do seu sono foi registrado às {wake}.']
    ],
    witty: [
      ['Garmin recorded the end of your sleep at {wake}. The watch handles timestamps; I handle the editorial department.', 'O Garmin registrou o fim do seu sono às {wake}. O relógio cuida dos horários; eu cuido da redação.'],
      ['Garmin logged the end of your sleep at {wake}. The briefing, fortunately, has no snooze button.', 'O Garmin registrou o fim do seu sono às {wake}. O briefing, felizmente, não tem botão de soneca.'],
      ['According to Garmin, your sleep ended at {wake}. And now, at {time}, the slightly more talkative part of the system takes over.', 'Segundo o Garmin, o fim do seu sono foi às {wake}. E agora, às {time}, a parte um pouco mais falante do sistema assume.']
    ]
  };
  // Context-specific sign-offs use only information explicitly supplied
  // by the briefing composer. They neither assign work nor imply monitoring.
  const CLOSING = {
    project: [
      ['As for {project}, plans are excellent. Progress is even better.', 'Quanto a {project}, planos são excelentes. Progresso é ainda melhor.'],
      ['{project}, {who}. The grand speech can wait until the next milestone.', '{project}, {who}. O grande discurso pode esperar até a próxima etapa.']
    ],
    review: [
      ['{reviews} awaiting your review in the War Room. Evidently, the human element remains indispensable.', '{reviews} itens aguardam sua revisão na Sala de Comando. Ao que parece, o elemento humano continua indispensável.'],
      ['{reviews} awaiting your review, {who}. The final word still belongs to you.', '{reviews} itens aguardam sua revisão, {who}. A palavra final continua sendo sua.']
    ],
    agenda: [
      ['Your next recorded appointment is at {nextTime}. I shall leave the actual time travel to science fiction.', 'Seu próximo compromisso registrado é às {nextTime}. Vou deixar a viagem no tempo para a ficção científica.'],
      ['Your next appointment is at {nextTime}, {who}. A calendar is a charmingly inflexible technology.', 'Seu próximo compromisso é às {nextTime}, {who}. O calendário é uma tecnologia encantadoramente inflexível.']
    ],
    plain: [
      ['That is all, {who}. I have kept the report shorter than the day.', 'É tudo, {who}. Mantive o relatório mais curto do que o dia.'],
      ['Briefing complete, {who}. Brevity is an underrated luxury.', 'Briefing concluído, {who}. A brevidade é um luxo subestimado.'],
      ['All set, {who}. I shall resist the temptation to add an appendix.', 'Tudo pronto, {who}. Vou resistir à tentação de acrescentar um apêndice.']
    ],
    night: [
      ['The rest is on screen, {who}. Take care.', 'O resto está na tela, {who}. Cuide-se.'],
      ['That is enough for now, {who}. Good night.', 'Por agora basta, {who}. Boa noite.']
    ]
  };
  const NEUTRAL_CLOSING = {
    project: [
      ['All set, {who}. Your project {project} is part of the day’s overview.', 'Tudo pronto, {who}. Seu projeto {project} faz parte do panorama de hoje.'],
      ['That is all, {who}. You can return to {project} when you are ready.', 'É tudo, {who}. Pode retomar {project} quando estiver pronto.']
    ],
    review: [
      ['Briefing complete, {who}. The items awaiting review remain for your decision.', 'Briefing concluído, {who}. Os itens aguardando revisão ficam para sua decisão.'],
      ['All set, {who}. The War Room is available for your review.', 'Tudo pronto, {who}. A Sala de Comando está disponível para sua revisão.']
    ],
    agenda: [
      ['That is the picture, {who}. Your schedule is in the briefing.', 'Esse é o panorama, {who}. Seus compromissos estão no briefing.'],
      ['Briefing complete, {who}. You have your calendar for reference.', 'Briefing concluído, {who}. Sua agenda está ali para consulta.']
    ],
    plain: [
      ['That is all for now, {who}. Have a good day.', 'É tudo por agora, {who}. Tenha um bom dia.'],
      ['Briefing complete, {who}. Let us take the day one step at a time.', 'Briefing concluído, {who}. Vamos conduzir o dia um passo de cada vez.'],
      ['That is the picture, {who}. Ready when you are.', 'Esse é o panorama, {who}. À sua disposição.']
    ]
  };
  const PLAIN_NIGHT = [['It is {time}, {who}. Here is the essential information.', 'São {time}, {who}. Aqui está o essencial.']];

  function band(hour, first) {
    if (hour < 4) return 'night';
    if (!first) return 'again';
    return hour < 7 ? 'dawn' : hour < 10 ? 'morning' : hour < 12 ? 'late' : hour < 14 ? 'noon' : hour < 18 ? 'afternoon' : 'evening';
  }
  const ordinal = now => {
    const d = new Date(now);
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  };
  const turnNumber = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  // Date + briefing counter rotate without storage or random API calls.
  function pick(rows, now, lang, vars) {
    const at = ((ordinal(now) + turnNumber(vars.turn)) % rows.length + rows.length) % rows.length;
    const line = rows[at][lang === 'pt' ? 1 : 0]
      .replace(/\{(who|time|project|training|wake|reviews|nextTime)\}/g, (_m, k) => String(vars[k] == null ? '' : vars[k]));
    return line.charAt(0).toUpperCase() + line.slice(1);
  }
  const clock = now => { const d = new Date(now); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };

  // At most one humorous wrapper per briefing. Existing 0–10 sarcasm
  // slider sets frequency; even maximum leaves some straight briefings.
  function witSlot(o) {
    if (o.dry || o.publicOnly || new Date(o.now).getHours() < 4) return 'none';
    const level = Number.isFinite(o.sarcasm) ? Math.min(8, Math.max(0, Math.round(o.sarcasm))) : 4;
    const n = ordinal(o.now) + turnNumber(o.turn);
    const phase = ((n * 7) % 10 + 10) % 10;
    if (phase >= level) return 'none';
    return (n % 2 + 2) % 2 === 0 ? 'opening' : 'closing';
  }
  function opening(o) {
    const vars = { who: o.who, time: clock(o.now), turn: o.turn, wake: o.wakeTime };
    const kind = band(new Date(o.now).getHours(), o.first !== false);
    if (kind === 'night') return pick(o.dry ? PLAIN_NIGHT : OPENING.night, o.now, o.lang, vars);
    const greeting = o.greeting || (o.lang === 'pt' ? 'Olá' : 'Hello');
    if (o.dry) return greeting + ', ' + o.who + '.';
    const witty = o.witty === true;
    const wake = o.first !== false && typeof o.wakeTime === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(o.wakeTime);
    const rows = wake ? WAKE_OPENING[witty ? 'witty' : 'neutral'] : witty ? OPENING[kind] : NEUTRAL_OPENING;
    return greeting + ', ' + o.who + '. ' + pick(rows, o.now, o.lang, vars);
  }
  function join(items, lang) {
    const last = items.length - 1;
    return last < 1 ? items.join('') : items.slice(0, last).join(', ') + (lang === 'pt' ? ' e ' : ' and ') + items[last];
  }
  function closing(o) {
    const vars = { who: o.who, turn: o.turn, project: o.project, reviews: o.reviews, nextTime: o.nextTime };
    if (new Date(o.now).getHours() < 4) return pick(CLOSING.night, o.now, o.lang, vars);
    if (o.dry) return o.lang === 'pt' ? 'É tudo por agora, ' + o.who + '. Cuide-se.' : 'That is all for now, ' + o.who + '. Look after yourself.';
    const kinds = [o.reviews > 0 ? 'review' : '', o.nextTime ? 'agenda' : '', o.project ? 'project' : ''].filter(Boolean);
    const n = ordinal(o.now) + turnNumber(o.turn), kind = kinds.length ? kinds[((n % kinds.length) + kinds.length) % kinds.length] : 'plain';
    const rows = o.witty ? CLOSING[kind] : NEUTRAL_CLOSING[kind];
    // Rotate within a context as well as across contexts, even when both
    // the number of contexts and the number of variants are the same.
    const variant = Math.floor(n / Math.max(1, kinds.length));
    return pick(rows, o.now, o.lang, { ...vars, turn: ((variant - ordinal(o.now)) % rows.length + rows.length) % rows.length });
  }
  // One remark on the training record. o: {lang, who, now, turn, sleepHours,
  // idleDays (since the last recorded activity), training: [], dry}
  function trainingRemark(o) {
    if (o.dry) return '';
    const vars = { who: o.who, turn: o.turn }, say = rows => pick(rows, o.now, o.lang, vars);
    if (o.sleepHours > 0 && o.sleepHours < 6) return say([
      ['On that much sleep, {who}, easy is not a weakness; it is arithmetic.', 'Com esse sono, {who}, pegar leve não é fraqueza; é aritmética.'],
      ['Not a heroic night, {who}. Kindly do not try to be a hero today either.', 'Não foi uma noite heroica, {who}. Por gentileza, também não tente ser herói hoje.']]);
    if (o.idleDays >= 3) return say([
      ['Nothing recorded for ' + o.idleDays + ' days, {who}. The shoes are well rested, at least.', 'Nada registrado há ' + o.idleDays + ' dias, {who}. Os tênis, pelo menos, estão descansados.'],
      [o.idleDays + ' days without a recorded session, {who}. Either the watch is flat or you are.', o.idleDays + ' dias sem treino registrado, {who}. Ou o relógio está sem bateria, ou o senhor.']]);
    if (o.idleDays >= 0) return say([
      ['You are always training, {who}. I would tell you to relax, but I have met you.', 'O senhor está sempre treinando, {who}. Eu diria para relaxar, mas eu o conheço.'],
      ['Good work, {who}. Do let the muscles know that rest is also on the plan.', 'Bom trabalho, {who}. Avise os músculos de que descansar também está no plano.'],
      ['The legs have been busy, {who}. The excuses, remarkably, have not.', 'As pernas trabalharam bastante, {who}. As desculpas, curiosamente, não.']]);
    return '';
  }
  const api = { OPENING, CLOSING, band, opening, closing, witSlot, trainingRemark, join };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisBriefVoice = api;
})(typeof window !== 'undefined' ? window : globalThis);
