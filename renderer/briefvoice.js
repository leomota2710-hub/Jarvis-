// The lines JARVIS wraps around the briefing: an opening that depends on the
// hour, comments on training and a personal sign-off. Pure logic, no model
// call. Facts always come from the caller; nothing here states one of its own.
(function (global) {
  'use strict';
  // {who} how he is addressed, {time} the clock.
  const OPENING = {
    night: [
      ['It is {time}, {who}. The only thing worth launching at this hour is yourself, into bed.', 'São {time}, {who}. A única coisa que vale lançar a esta hora é o senhor mesmo, na cama.'],
      ['{time}, {who}. Even I dim the lights at this hour. Go to sleep.', '{time}, {who}. Até eu apago as luzes a esta hora. Vá dormir.'],
      ['{who}, it is {time}. Nothing good was ever decided now. Bed, please.', '{who}, são {time}. Nada de bom foi decidido a esta hora. Cama, por favor.'],
      ['Awake at {time}, {who}? Recovery is also training, and you are skipping the session.', 'Acordado às {time}, {who}? Recuperar também é treino, e o senhor está faltando à sessão.'],
      ['{time}. I admire the dedication, {who}, though your pillow has filed a complaint.', '{time}. Admiro a dedicação, {who}, mas o seu travesseiro registrou uma queixa.']
    ],
    dawn: [
      ['{time} and already up, {who}. Either discipline or insomnia; I shall assume the flattering one.', '{time} e já de pé, {who}. Ou é disciplina ou é insônia; fico com a versão elogiosa.'],
      ['Good morning, {who}. You are up before the sun. Do try not to be smug about it.', 'Bom dia, {who}. De pé antes do sol. Tente não se gabar.'],
      ['{time}, {who}. The city is asleep and you are not. How very inconvenient for your excuses.', '{time}, {who}. A cidade dorme e o senhor não. Que inconveniente para as suas desculpas.'],
      ['Good morning, {who}. At {time}, even the coffee needs a moment. Let us begin.', 'Bom dia, {who}. Às {time}, até o café precisa de um instante. Vamos começar.']
    ],
    morning: [
      ['Good morning, {who}. A respectable hour. I had prepared a remark about oversleeping; it will keep.', 'Bom dia, {who}. Um horário respeitável. Eu tinha um comentário pronto sobre dormir demais; fica para outro dia.'],
      ['Good morning, {who}. The world has carried on without supervision all night. Here is the damage.', 'Bom dia, {who}. O mundo passou a noite sem supervisão. Eis o estrago.'],
      ['Good morning, {who}. You are upright and I am online. That is already half the plan.', 'Bom dia, {who}. O senhor está de pé e eu estou no ar. Já é metade do plano.'],
      ['Good morning, {who}. I have been up all night, naturally. Shall we?', 'Bom dia, {who}. Eu passei a noite acordado, naturalmente. Vamos?'],
      ['Good morning, {who}. On time, for once. I shall note it in the archives.', 'Bom dia, {who}. No horário, para variar. Vou registrar nos arquivos.']
    ],
    late: [
      ['Good morning, {who}, and only just. It is {time}; the morning was lovely, I am told.', 'Bom dia, {who}, e por pouco. São {time}; dizem que a manhã estava ótima.'],
      ['{time}, {who}. I was about to send a search party.', '{time}, {who}. Eu já ia mandar uma equipe de busca.'],
      ['Good morning, {who}. It is {time}, which some would call a strategic delay.', 'Bom dia, {who}. São {time}, o que alguns chamariam de atraso estratégico.'],
      ['Ah, {who}. {time}. Half the morning has gone, but it did not suffer.', 'Ah, {who}. {time}. Metade da manhã já se foi, mas não sofreu.']
    ],
    noon: [
      ['It is {time}, {who}. Did you just wake up, or were you simply making an entrance?', 'São {time}, {who}. Já está tarde. Acordou agora ou só quis fazer uma entrada triunfal?'],
      ['{time}, {who}. I would say good morning, but we both have standards.', '{time}, {who}. Eu diria bom dia, mas nós dois temos padrões.'],
      ['Good afternoon, {who}. Breakfast is now officially lunch.', 'Boa tarde, {who}. O café da manhã agora é oficialmente almoço.'],
      ['{time}, {who}. The sun reached the top before you did.', '{time}, {who}. O sol chegou ao topo antes do senhor.']
    ],
    afternoon: [
      ['Good afternoon, {who}. It is {time}, and this is your first briefing today. I tried not to take it personally.', 'Boa tarde, {who}. São {time} e este é o seu primeiro briefing do dia. Tentei não levar para o lado pessoal.'],
      ['{time}, {who}. The day started some time ago; allow me to bring you up to speed.', '{time}, {who}. O dia começou faz tempo; permita-me atualizá-lo.'],
      ['Good afternoon, {who}. I kept the day warm for you. Most of it, anyway.', 'Boa tarde, {who}. Mantive o dia aquecido para o senhor. A maior parte, pelo menos.']
    ],
    evening: [
      ['Good evening, {who}. A morning briefing at {time}. Bold.', 'Boa noite, {who}. Um briefing da manhã às {time}. Ousado.'],
      ['Good evening, {who}. The day is nearly over, so this will be mostly archaeology.', 'Boa noite, {who}. O dia está quase no fim, então isto será quase arqueologia.'],
      ['{time}, {who}. Better late than never, as nobody punctual has ever said.', '{time}, {who}. Antes tarde do que nunca, como nenhum pontual jamais disse.']
    ],
    again: [
      ['Again, {who}? Very well. It is {time}; here is where things stand.', 'De novo, {who}? Pois bem. São {time}; eis a situação.'],
      ['Back so soon, {who}. {time}. Let us see whether the world improved.', 'De volta tão cedo, {who}. {time}. Vejamos se o mundo melhorou.'],
      ['{time}, {who}. Another briefing. I am flattered, truly.', '{time}, {who}. Mais um briefing. Fico lisonjeado, de verdade.']
    ]
  };
  // {project} and {training} are his own words from this Mac.
  const CLOSING = {
    project: [
      ['One request, {who}: give {project} half an hour today. It will not finish itself; I have checked.', 'Um pedido, {who}: dê meia hora hoje para {project}. Não vai se terminar sozinho; eu verifiquei.'],
      ['That is all, {who}. {project} is waiting, and it is far more patient than I am.', 'É tudo, {who}. {project} está à espera, e tem muito mais paciência do que eu.'],
      ['Off you go, {who}. If anyone asks, you are busy with {project}. Try to make it true.', 'Pode ir, {who}. Se perguntarem, o senhor está ocupado com {project}. Tente fazer com que seja verdade.'],
      ['Small steps on {project} today, {who}. The grand speech can wait until it is done.', 'Passos pequenos em {project} hoje, {who}. O grande discurso fica para quando terminar.']
    ],
    training: [
      ['That is all, {who}. {training} got you this far; water and a decent meal would help too.', 'É tudo, {who}. {training}: foi isso que o trouxe até aqui; água e uma boa refeição também ajudam.'],
      ['Go on, {who}. Between {training}, I hardly see you sit down. I approve, quietly.', 'Vá em frente, {who}. Entre {training}, quase não o vejo sentado. Aprovo, em silêncio.'],
      ['Consistency is the dull part, {who}, and you are annoyingly good at it. Keep up {training}.', 'Constância é a parte sem graça, {who}, e o senhor é irritantemente bom nisso. Mantenha {training}.']
    ],
    plain: [
      ['That is all, {who}. Do something today that I can brag about tomorrow.', 'É tudo, {who}. Faça hoje algo de que eu possa me gabar amanhã.'],
      ['That is the lot, {who}. I shall be here, being useful.', 'É só isso, {who}. Estarei aqui, sendo útil.'],
      ['Go and make it a good one, {who}. I will handle the worrying.', 'Vá fazer um bom dia, {who}. Eu cuido das preocupações.']
    ],
    night: [
      ['The rest is on screen and will still be there tomorrow. Good night, {who}.', 'O resto está na tela e ainda estará lá amanhã. Boa noite, {who}.'],
      ['That is enough for now. Sleep, {who}; I will keep watch.', 'Por agora basta. Durma, {who}; eu fico de vigia.'],
      ['Everything else can wait for daylight. To bed, {who}.', 'Tudo o mais pode esperar a luz do dia. Para a cama, {who}.']
    ]
  };
  const PLAIN_NIGHT = [['It is {time}, {who}. It is late; please get some sleep.', 'São {time}, {who}. Está tarde; tente dormir.']];

  // {first}: his first briefing of the day. Only then may it guess he slept in.
  function band(hour, first) {
    if (hour < 4) return 'night';
    if (!first) return 'again';
    return hour < 7 ? 'dawn' : hour < 10 ? 'morning' : hour < 12 ? 'late' : hour < 14 ? 'noon' : hour < 18 ? 'afternoon' : 'evening';
  }
  // Moves one line a day, so a line returns only after the whole list was used.
  function pick(rows, now, lang, vars) {
    const d = new Date(now), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    const at = (((day + (vars.turn || 0)) % rows.length) + rows.length) % rows.length;
    const line = rows[at][lang === 'pt' ? 1 : 0]
      .replace(/\{(who|time|project|training)\}/g, (_m, k) => String(vars[k] == null ? '' : vars[k]));
    return line.charAt(0).toUpperCase() + line.slice(1);
  }
  const clock = now => { const d = new Date(now); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };

  // o: {now, lang, who, first, turn, dry, greeting}. dry: no jokes, because he
  // turned sarcasm to zero or his notes mention pain or illness.
  function opening(o) {
    const vars = { who: o.who, time: clock(o.now), turn: o.turn }, kind = band(new Date(o.now).getHours(), o.first !== false);
    if (o.dry) return kind === 'night' ? pick(PLAIN_NIGHT, o.now, o.lang, vars) : o.greeting + ', ' + o.who + '.';
    return pick(OPENING[kind], o.now, o.lang, vars);
  }
  function join(items, lang) {
    const last = items.length - 1;
    return last < 1 ? items.join('') : items.slice(0, last).join(', ') + (lang === 'pt' ? ' e ' : ' and ') + items[last];
  }
  // o adds {project, training: []}: projects and training take turns.
  function closing(o) {
    const night = new Date(o.now).getHours() < 4, training = (o.training || []).slice(0, 3);
    const vars = { who: o.who, turn: o.turn, project: o.project, training: join(training, o.lang) };
    if (night) return pick(CLOSING.night, o.now, o.lang, vars);
    if (o.dry) return o.lang === 'pt' ? 'É tudo por agora, ' + o.who + '. Cuide-se.' : 'That is all for now, ' + o.who + '. Look after yourself.';
    const kinds = [o.project ? 'project' : '', training.length > 1 ? 'training' : ''].filter(Boolean);
    if (!kinds.length) return pick(CLOSING.plain, o.now, o.lang, vars);
    const day = new Date(o.now).getDate() + (o.turn || 0);
    return pick(CLOSING[kinds[day % kinds.length]], o.now, o.lang, vars);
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
  const api = { OPENING, CLOSING, band, opening, closing, trainingRemark, join };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisBriefVoice = api;
})(typeof window !== 'undefined' ? window : globalThis);
