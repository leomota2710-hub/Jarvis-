// Being called by name, from the window's side: when the microphone waits for
// "Jarvis", what happens once it is heard, and when a live conversation is over.
// Loaded after app.js, whose functions it uses. The listening itself: wakeword.js.
(function () {
  'use strict';
  const W = window.JarvisWakeWord, QUIET = [15, 30, 60, 120], WITHOUT_NAME = 120, NAME_ONLY = 12, SURE = 0.98;
  const SENSITIVITY = ['low', 'normal', 'high'], pt = () => lastLang === 'pt';
  settings.wakeWord = settings.wakeWord === true;
  if (!SENSITIVITY.includes(settings.wakeSensitivity)) settings.wakeSensitivity = 'normal';
  if (!QUIET.includes(settings.liveQuiet)) settings.liveQuiet = 30;

  let answering = null; // {live: started conversation or null, dropped}
  let heardInTest = null;
  const key = () => JarvisBrain.normalizeKeys(settings.keys).keys.openai;

  // Two short notes, made here: he knows at once that he was heard, before any reply.
  function chime() {
    try {
      const c = new AudioContext(), out = c.createGain(); out.gain.value = 0.09; out.connect(c.destination);
      [[659.25, 0], [987.77, 0.09]].forEach(([f, at]) => {
        const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
        o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.35);
      });
      setTimeout(() => c.close().catch(() => {}), 700);
    } catch { /* only a sound */ }
  }

  const listener = window.jarvisAPI?.wake && navigator.mediaDevices?.getUserMedia ? W.createListener({
    api: window.jarvisAPI.wake, media: navigator.mediaDevices, Context: AudioContext,
    // Never a surprise permission question: the button asks, waiting does not.
    allowed: async () => (await window.jarvisAPI.micStatus().catch(() => null))?.status === 'granted',
    onState: paint, onHeard, onRequest
  }) : null;

  const busy = () => realtimeActive || realtimeStarting || classicStarting || voiceLoop.active || !!recorder || transcribing || !!ear || heldTurns.length > 0 || !!answering;
  function check() { listener?.want((settings.wakeWord || !!heardInTest) && !busy(), { sensitivity: settings.wakeSensitivity }); }

  function onHeard(score) {
    if (heardInTest) { heardInTest(); return false; }
    if (busy()) return false;
    // His own name in what the Mac's voice is saying is not a call.
    if (speakingNow && /jarvis/i.test(history.at(-1)?.content || '')) return false;
    stopSpeaking(); chime();
    setOrb('listening', pt() ? 'Pois não?' : 'Yes?');
    const mine = answering = { live: null, dropped: false, room: paidRoom(0.1), sure: score >= SURE };
    // The conversation connects while he is still talking, so the reply comes sooner.
    if (settings.realtimeVoice !== false && key()) mine.live = startRealtime(true).catch(() => {});
    return true;
  }
  async function onRequest(frames) {
    const mine = answering;
    try {
      if (!mine || mine.dropped) return;
      if (!key()) {
        setOrb('idle', 'Systems online');
        addMsg('assistant', pt() ? 'Ouvi você chamar' + sirWord() + ', mas a voz precisa da chave da OpenAI em Settings.' : 'I heard you' + sirWord() + ', but voice needs your OpenAI key in Settings.');
        return;
      }
      // Outside the ceiling he is asked once, for the conversation; he then repeats the request.
      const free = await mine.room === 'ok';
      let words = frames && free ? await clipWords([W.toPcm24(frames)], 'conversation') : '';
      const mistaken = words && !mine.sure && !W.named(words);
      if (W.spokenOnly(words)) words = '';
      await mine.live;
      if (mistaken && !mine.dropped) { // people talking, not to him: leave without a word
        if (realtimeActive) stopRealtime(true); else setOrb('idle', 'Systems online');
        return;
      }
      if (mine.dropped) return;
      if (!free && mine.live && !realtimeActive) { setOrb('idle', 'Systems online'); return; }
      if (realtimeActive && realtimeClient) {
        firstWait = !words; quietSince = Date.now();
        realtimeClient.setMuted(false);
        if (words) { voiceRead = ''; realtimeClient.hear(words); } else setOrb('listening', pt() ? 'Ouvindo…' : 'Listening…');
      } else if (words && !classicStarting && !voiceLoop.active) {
        setOrb('idle', 'Systems online');
        await ask(words, { voice: true });
      } else if (!mine.live) { answering = null; await startClassicTalk(); }
      else if (!busyWithVoice()) setOrb('idle', 'Systems online');
    } finally { if (answering === mine) answering = null; check(); }
  }
  const busyWithVoice = () => realtimeActive || classicStarting || voiceLoop.active;
  // The Talk button always wins over a call that is still being heard.
  $('#talkBtn').addEventListener('click', () => {
    if (!answering) return;
    answering.dropped = true; answering = null; listener?.cancel();
    if (!realtimeActive && !realtimeStarting) setOrb('idle', 'Systems online');
  }, true);

  // ---------- When a live conversation is over ----------
  // A quiet line costs nothing by itself, but every noise in the room could start
  // a paid reply. So it closes after a silence, or when he says that is all.
  let quietSince = 0, talking = false, firstWait = false, leaving = 0;
  function event(client, ev) {
    if (client !== realtimeClient) return;
    if (ev.type === 'input_audio_buffer.speech_started') { talking = true; firstWait = false; leaving = 0; quietSince = Date.now(); }
    if (ev.type === 'input_audio_buffer.speech_stopped') { talking = false; quietSince = Date.now(); }
  }
  function state(client, now) {
    quietSince = Date.now();
    if (now === 'connecting' || now === 'reconnecting') { talking = false; firstWait = false; leaving = 0; }
    // His last word was said and heard: close.
    if (now === 'listening' && leaving && !talking) end(client);
  }
  function said(client, words) { leaving = W.saysGoodbye(words) ? Date.now() : 0; }
  function end(client) {
    if (client !== realtimeClient) return;
    leaving = 0; stopRealtime(true);
  }
  function watch() {
    check();
    const c = realtimeClient;
    if (!realtimeActive || !c?.connected || talking || c.state !== 'listening' || answering) return;
    if (leaving) { if (Date.now() - leaving > 8000) end(c); return; }
    if (pendingConfirm || pendingPrompt) return; // he was asked something
    const limit = firstWait ? NAME_ONLY : settings.wakeWord ? settings.liveQuiet : Math.max(WITHOUT_NAME, settings.liveQuiet);
    if (Date.now() - quietSince > limit * 1000) end(c);
  }
  setInterval(watch, 700);
  // Timers slow down in a hidden window; a change of the Talk button does not.
  const talkLabel = setTalk;
  setTalk = function (label) { talkLabel(label); queueMicrotask(check); };

  // ---------- Another voice, asked for by voice ----------
  async function changeVoice(wanted) {
    const now = JarvisVoice.normalizeVoiceProfile(settings.realtimeVoiceName);
    const next = wanted === 'female' ? (JarvisVoice.isFeminineVoice(now) ? now : 'marin') : wanted === 'male' ? (JarvisVoice.isFeminineVoice(now) ? 'cedar' : now) : JarvisVoice.normalizeVoiceProfile(wanted);
    if (next === now) return { ok: true, message: 'That is already your voice.' };
    settings.realtimeVoiceName = next; store.set('settings', settings);
    // A session keeps the voice it started with, so a new one takes over.
    setTimeout(async () => {
      if (!realtimeActive) return;
      stopRealtime(true);
      await startRealtime(true);
      if (realtimeActive && realtimeClient) {
        realtimeClient.setMuted(false); quietSince = Date.now();
        realtimeClient.reportResult('Your voice was just changed to ' + next + ' at User\'s request. Say one short line in it, and carry on.');
      }
    }, 60);
    return { ok: true, message: 'Changing now. Say nothing more: the new voice will speak.' };
  }

  // ---------- Button and Settings ----------
  const button = $('#wakeBtn');
  function paint() {
    const s = listener?.state || 'unavailable', on = settings.wakeWord, live = realtimeActive || voiceLoop.active;
    const text = !on ? (pt() ? 'Atender por “Jarvis”: desligado' : 'Answer to “Jarvis”: off')
      : live || s === 'hearing' ? (pt() ? 'Em conversa' : 'In conversation')
      : s === 'waiting' ? (pt() ? 'Diga “Jarvis”' : 'Say “Jarvis”')
      : s === 'unavailable' ? (pt() ? 'Microfone indisponível' : 'Microphone unavailable') : (pt() ? 'Em pausa' : 'Paused');
    button.dataset.state = !on ? 'off' : live ? 'live' : s;
    button.setAttribute('aria-pressed', String(on));
    document.body.dataset.wake = button.dataset.state; // the same dot on the message bar, for when a panel covers the button
    $('#composerMic').title = on ? text : 'Talk to Jarvis';
    button.querySelector('span').textContent = text;
    button.title = on ? (pt() ? 'O microfone está aberto, só neste Mac, à espera do nome. Clique para desligar.' : 'The microphone is open, on this Mac only, waiting for the name. Click to turn it off.')
      : (pt() ? 'Clique para chamar o JARVIS pelo nome. Nada sai do Mac antes disso.' : 'Click to call JARVIS by name. Nothing leaves this Mac before that.');
  }
  async function turn(on) {
    if (on) {
      const perm = await window.jarvisAPI?.requestMic?.().catch(() => null);
      if (!listener || (perm && !perm.ok)) {
        addMsg('assistant', listener ? JarvisVoice.micDeniedMessage(perm.status, perm.appName) : 'Calling JARVIS by name is not available in this build.');
        if (listener && perm.status !== 'restricted') window.jarvisAPI.openMicSettings?.().catch(() => {});
        return false;
      }
    }
    settings.wakeWord = on; store.set('settings', settings);
    if (on && !key()) addMsg('assistant', pt() ? 'Vou ouvir o nome' + sirWord() + ', mas para conversar por voz falta a chave da OpenAI em Settings.' : 'I will listen for the name' + sirWord() + ', but talking needs your OpenAI key in Settings.');
    check(); paint();
    return true;
  }
  button.addEventListener('click', () => void turn(!settings.wakeWord));

  function fillSettings() {
    $('#wakeWord').checked = settings.wakeWord;
    $('#wakeSensitivity').value = settings.wakeSensitivity;
    $('#liveQuiet').value = String(settings.liveQuiet);
    $('#wakeTestStatus').textContent = '';
  }
  function readSettings() {
    const on = $('#wakeWord').checked;
    settings.wakeSensitivity = SENSITIVITY.includes($('#wakeSensitivity').value) ? $('#wakeSensitivity').value : 'normal';
    settings.liveQuiet = QUIET.includes(Number($('#liveQuiet').value)) ? Number($('#liveQuiet').value) : 30;
    if (on !== settings.wakeWord) void turn(on); else check();
  }
  // Free check of his own accent: how many of his calls are heard in 20 seconds.
  $('#wakeTest').addEventListener('click', async () => {
    const status = $('#wakeTestStatus');
    if (heardInTest) return;
    if (busy()) { status.textContent = 'End the voice conversation first.'; return; }
    const perm = await window.jarvisAPI?.requestMic?.().catch(() => null);
    if (!listener || (perm && !perm.ok)) { status.textContent = 'The microphone is not available.'; return; }
    const saved = settings.wakeSensitivity; settings.wakeSensitivity = $('#wakeSensitivity').value;
    let n = 0; const show = left => { status.textContent = 'Say “Jarvis” five times, with a pause between. Heard: ' + n + (left ? ' (' + left + ' s left)' : '. If some were missed, choose a higher sensitivity.'); };
    let left = 20; heardInTest = () => { n++; chime(); show(left); };
    check(); show(left);
    const timer = setInterval(() => {
      if (--left > 0 && $('#settings').open) { show(left); return; }
      clearInterval(timer); heardInTest = null; settings.wakeSensitivity = saved; show(0); check(); paint();
    }, 1000);
  });
  // One line in the chosen voice. Paid, a fraction of a cent, inside the ceiling.
  $('#previewVoice').addEventListener('click', async () => {
    if (busy()) { $('#wakeTestStatus').textContent = 'End the voice conversation first.'; return; }
    previewVoice = $('#realtimeVoiceName').value;
    try { await speak(pt() ? 'Às suas ordens, senhor. Esta é a minha voz. Prometo usá-la com moderação, o que já é mais do que se pode dizer de muita gente.' : 'At your service, Sir. This is my voice. I promise to use it sparingly, which is more than can be said for most people.', true); }
    finally { previewVoice = ''; }
  });

  window.JarvisCalling = { event, state, said, changeVoice, fillSettings, readSettings, get listener() { return listener; } };
  paint(); check();
})();
