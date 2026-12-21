'use strict';
const $ = (s) => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem('jarvis.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem('jarvis.' + k, JSON.stringify(v)); }
};
const savedSettings = store.get('settings', {});
let settings = Object.assign(
  { mode: 'auto', keys: { meta: '', anthropic: '', openai: '' },
    models: { meta: 'muse-spark-1.3', anthropic: 'claude-sonnet-4-5', openai: 'gpt-6-luna' },
    vaultPath: '', useVault: true, writeMemory: true, speakReplies: false },
  savedSettings
);
// migrate old single-key format
if (savedSettings.apiKey && savedSettings.provider) settings.keys[savedSettings.provider] = savedSettings.apiKey;
settings.keys = Object.assign({ meta: '', anthropic: '', openai: '' }, settings.keys);
const bootNorm = (typeof JarvisBrain !== 'undefined') ? JarvisBrain.normalizeKeys(settings.keys) : { keys: settings.keys, notes: [] };
settings.keys = bootNorm.keys;
settings.models = Object.assign({ meta: 'muse-spark-1.3', anthropic: 'claude-sonnet-4-5', openai: 'gpt-6-luna' }, settings.models);
for (const p of ['meta', 'anthropic', 'openai'])
  settings.models[p] = JarvisBrain.normalizeModel(p, settings.models[p]);
store.set('settings', settings);
let history = store.get('history', []);
let vaultNotes = [];

const orb = $('#orb'), orbState = $('#orbState');
// Particle humanoid (particles.js) mirrors every orb state; if it fails
// to start, the CSS orb below stays visible as the fallback.
const particleFace = (typeof JarvisParticles !== 'undefined')
  ? JarvisParticles.create($('#particleCanvas'),
      { statusEl: $('#particleStatus'), captionEl: $('#caption') })
  : null;
if (particleFace) $('#orbWrap').classList.add('particles-on');
function setOrb(state, label) {
  orb.className = state; orbState.textContent = label;
  if (particleFace) particleFace.setState(state, label);
}
function refreshBadge() {
  const b = $('#modeBadge');
  const have = JarvisBrain.connectedBrains(settings).map(k => JarvisBrain.BRAIN_NAMES[k]);
  b.textContent = have.length ? 'brains: ' + have.join(' + ') + ' · ' + settings.mode : 'demo mode — add API keys in Settings';
  b.classList.toggle('live', have.length > 0);
  document.querySelectorAll('.brainBtn').forEach(x => x.classList.toggle('active', x.dataset.mode === settings.mode));
}
function addMsg(role, text, brainLabel) {
  const div = document.createElement('div');
  div.className = 'msg ' + (role === 'user' ? 'leo' : 'jarvis');
  const who = document.createElement('span'); who.className = 'who';
  who.textContent = role === 'user' ? 'Leo' : 'Jarvis' + (brainLabel ? ' · ' + brainLabel : '');
  div.append(who, document.createTextNode(text));
  if (particleFace) particleFace.setCaption(role, text); // live caption line
  $('#messages').append(div);
  $('#messages').scrollTop = $('#messages').scrollHeight;
}

async function loadVault() {
  vaultNotes = [];
  if (!settings.vaultPath || !window.jarvisAPI) return;
  const r = await window.jarvisAPI.readVault(settings.vaultPath);
  if (r.ok) { vaultNotes = r.notes; $('#vaultStatus').textContent = 'Vault loaded: ' + vaultNotes.length + ' notes.'; }
  else $('#vaultStatus').textContent = 'Vault error: ' + r.error;
}

// Voice out: OpenAI TTS audio playback first (Electron speechSynthesis
// is silent on macOS - no voices - which is why she only typed).
// Falls back to speechSynthesis, and failures are shown, never silent.
let currentAudio = null, currentAudioUrl = null, speakingNow = false;
function stopSpeaking() {
  if (currentAudio) { try { currentAudio.pause(); } catch {} currentAudio = null; }
  if (currentAudioUrl) { URL.revokeObjectURL(currentAudioUrl); currentAudioUrl = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  speakingNow = false;
}
function playAudioBuffer(audio, contentType) {
  return new Promise((resolve, reject) => {
    const blob = new Blob([audio], { type: contentType || 'audio/mpeg' });
    currentAudioUrl = URL.createObjectURL(blob);
    const el = new Audio(currentAudioUrl);
    currentAudio = el;
    el.onended = () => { if (currentAudio === el) stopSpeaking(); resolve(); };
    el.onerror = () => { if (currentAudio === el) stopSpeaking(); reject(new Error('audio playback failed')); };
    el.play().catch(reject);
  });
}
function speakViaSynthesis(text) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) return reject(new Error('no speech engine in this build'));
    const voices = speechSynthesis.getVoices();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voices.find(v => /en[-_]GB/i.test(v.lang)) || voices.find(v => /^en/i.test(v.lang)) || null;
    u.lang = u.voice ? u.voice.lang : 'en-GB';
    let started = false;
    const timer = setTimeout(() => { if (!started) reject(new Error('system voice did not start')); }, 2500);
    u.onstart = () => { started = true; clearTimeout(timer); };
    u.onend = () => { clearTimeout(timer); resolve(); };
    u.onerror = (e) => { clearTimeout(timer); reject(new Error('system voice error: ' + (e.error || 'unknown'))); };
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  });
}
async function speak(text, force) {
  if (!settings.speakReplies && !force) return;
  const chunks = JarvisVoice.chunkForSpeech(text);
  if (!chunks.length) return;
  stopSpeaking();
  speakingNow = true;
  if (voiceLoop) voiceLoop.setPhase('speaking');
  setOrb('speaking', 'Speaking');
  setTalk(voiceLoop && voiceLoop.active ? '⏹ Stop conversation' : '🎙 Talk');
  try {
    const key = JarvisBrain.normalizeKeys(settings.keys).keys.openai;
    for (const chunk of chunks) {
      if (!speakingNow) return; // Leo tapped stop
      if (key) {
        try {
          const r = await JarvisVoice.synthesizeSpeech({ text: chunk, apiKey: key });
          if (!speakingNow) return;
          await playAudioBuffer(r.audio, r.contentType);
          continue;
        } catch (err) {
          if (err.status === 401 || err.status === 429) throw err; // visible, no silent fallback
          // model gone / playback issue: try system voice below
        }
      }
      await speakViaSynthesis(chunk);
    }
  } catch (err) {
    addMsg('assistant', 'I could not speak that reply aloud, Leo: ' + err.message);
    setOrb('idle', 'Voice reply failed — see chat');
  } finally {
    speakingNow = false;
    if (!voiceLoop || !voiceLoop.active) { setOrb('idle', 'Systems online'); setTalk('🎙 Talk'); }
  }
}

async function ask(text, opts) {
  text = String(text || '').trim(); if (!text) return;
  addMsg('user', text);
  history.push({ role: 'user', content: text });
  setOrb('thinking', 'Thinking');
  try {
    const notes = settings.useVault ? JarvisBrain.memoryContext(vaultNotes, text) : [];
    const r = await JarvisBrain.callBrainRouted({ text, settings, history, vaultNotes: notes });
    if (r.modelUsed && r.brain.provider && settings.models[r.brain.provider] !== r.modelUsed) {
      settings.models[r.brain.provider] = r.modelUsed; store.set('settings', settings);
      if (r.fellBackFrom) r.text += '\n\n(Model ' + r.fellBackFrom + ' is retired, so I switched to ' + r.modelUsed + ' and saved it.)';
    }
    addMsg('assistant', r.text, r.brain.label + ' — ' + r.brain.reason);
    history.push({ role: 'assistant', content: r.text });
    history = history.slice(-40); store.set('history', history);
    setOrb('idle', r.demo ? 'Demo mode' : 'Systems online');
    await speak(r.text, !!(opts && opts.voice)); // voice in -> voice out, awaited
    // Shared memory write: journal this exchange so every brain reads it next time
    if (settings.writeMemory && settings.vaultPath && window.jarvisAPI && window.jarvisAPI.appendJournal) {
      const now = new Date();
      const dateISO = now.toISOString().slice(0, 10);
      const entry = JarvisBrain.journalEntry({
        dateISO, time: now.toTimeString().slice(0, 5), user: text, assistant: r.text,
        brainLabel: r.brain.label, facts: JarvisBrain.extractFacts(text)
      });
      window.jarvisAPI.appendJournal({ vaultPath: settings.vaultPath, dateISO, entry })
        .then(res => { if (res && res.ok) loadVault(); })
        .catch(() => {});
    }
  } catch (err) {
    const msg = 'Brain error: ' + err.message + '\nCheck Settings (provider, model, key). Nothing was sent anywhere else.';
    addMsg('assistant', msg);
    setOrb('idle', 'Error — check Settings');
    if (opts && opts.voice) await speak('Sorry Leo, brain error. Check Settings for the key and model.', true);
  }
}

$('#composer').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#input').value; $('#input').value = ''; ask(v); });

// Chips: quick prompts
const chipPrompts = {
  briefing: 'Give me my morning briefing: my day, training, and the news that matters (AI, geopolitics, markets).',
  training: 'How should I think about training this week, around my work shifts?',
  channel: 'Give me one strong video idea for my money and self-improvement channel, with the hook first line.',
  flights: 'What is the status of the flight plan in my notes, and what is the next step?',
  snus: 'I have a craving right now. Talk me through the next 10 minutes.',
  vault: 'What do my Obsidian notes say that is most important right now?'
};
document.querySelectorAll('.chip[data-chip]').forEach(c => c.addEventListener('click', () => {
  document.querySelectorAll('.chip').forEach(x => x.classList.remove('active')); c.classList.add('active');
  if (chipPrompts[c.dataset.chip]) ask(chipPrompts[c.dataset.chip]);
  $('#input').focus();
}));

// Voice conversation: tap Talk once -> listen -> transcribe -> brain ->
// spoken reply (STATUS: SPEAKING) -> auto-listen again, hands-free.
// Tap Talk again to stop. Silence detection ends each utterance.
let recorder = null, recStream = null, recChunks = [], recTimer = null, transcribing = false;
let vadCtx = null, vadTimer = null;
function setTalk(label) { $('#talkBtn').textContent = label; }
const voiceLoop = JarvisVoice.createVoiceLoop({
  listen: () => { startRecording(); },
  stopAndSend: () => { if (recorder && recorder.state === 'recording') recorder.stop(); },
  stopAll: () => {
    stopSpeaking();
    if (recorder && recorder.state === 'recording') { recorder.onstop = () => stopTracks(); recorder.stop(); recorder = null; }
    setOrb('idle', 'Systems online'); setTalk('🎙 Talk');
    addMsg('assistant', 'Voice conversation stopped, Leo. Tap Talk when you want me again.');
  }
});
function stopTracks() {
  if (recTimer) { clearTimeout(recTimer); recTimer = null; }
  if (vadTimer) { clearInterval(vadTimer); vadTimer = null; }
  if (vadCtx) { vadCtx.close().catch(() => {}); vadCtx = null; }
  if (recStream) { recStream.getTracks().forEach(t => t.stop()); recStream = null; }
}
// End utterance after speech + ~1.8s silence; give up after 20s no speech.
function watchSilence(stream) {
  try {
    vadCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = vadCtx.createMediaStreamSource(stream);
    const analyser = vadCtx.createAnalyser(); analyser.fftSize = 512;
    src.connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    let heardSpeech = false, silentSince = null; const startedAt = Date.now();
    vadTimer = setInterval(() => {
      if (!recorder || recorder.state !== 'recording') return;
      analyser.getByteTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += (v - 128) * (v - 128);
      const rms = Math.sqrt(sum / buf.length);
      if (rms > 6) { heardSpeech = true; silentSince = null; }
      else if (heardSpeech) {
        if (!silentSince) silentSince = Date.now();
        else if (Date.now() - silentSince > 1800) recorder.stop();
      } else if (Date.now() - startedAt > 20000) {
        voiceLoop.fail(); recorder.onstop = () => stopTracks(); recorder.stop(); recorder = null;
        setOrb('idle', 'Systems online'); setTalk('🎙 Talk');
        addMsg('assistant', 'I did not hear anything, Leo, so I stopped listening. Tap Talk to try again.');
      }
    }, 150);
  } catch { /* VAD optional: tap-to-send + 60s cap still work */ }
}
async function finishRecording() {
  const rec = recorder; recorder = null;
  if (!rec) return;
  transcribing = true;
  voiceLoop.setPhase('thinking');
  setOrb('thinking', 'Transcribing…'); setTalk('⏹ Stop conversation');
  const blob = new Blob(recChunks, { type: rec.mimeType || 'audio/webm' });
  recChunks = [];
  try {
    const key = JarvisBrain.normalizeKeys(settings.keys).keys.openai;
    const r = await JarvisVoice.transcribeAudio({ blob, apiKey: key });
    await ask(r.text, { voice: true }); // reply caption + spoken aloud
    transcribing = false;
    if (voiceLoop.active) {
      setTalk('⏹ Stop & send');
      setTimeout(() => voiceLoop.replyDone(), 350); // avoid hearing own echo
    }
  } catch (err) {
    transcribing = false;
    voiceLoop.fail();
    addMsg('assistant', err.message);
    setOrb('idle', 'Voice error — type instead'); setTalk('🎙 Talk');
  }
}
async function startRecording() {
  if (recorder || transcribing || speakingNow) return;
  if (window.jarvisAPI && window.jarvisAPI.requestMic) {
    const perm = await window.jarvisAPI.requestMic().catch(() => null);
    if (perm && !perm.ok) {
      voiceLoop.fail();
      addMsg('assistant', JarvisVoice.micDeniedMessage(perm.status, perm.appName));
      setOrb('idle', 'Mic blocked — see steps above'); setTalk('🎙 Talk');
      if (perm.status !== 'restricted' && window.jarvisAPI.openMicSettings)
        window.jarvisAPI.openMicSettings().catch(() => {});
      return;
    }
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    voiceLoop.fail();
    addMsg('assistant', 'Recording is not available in this build, Leo. Type to me instead.');
    setTalk('🎙 Talk');
    return;
  }
  try {
    recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    voiceLoop.fail();
    const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
    addMsg('assistant', denied
      ? JarvisVoice.micDeniedMessage('denied', window.jarvisAPI ? 'Electron' : 'Jarvis')
      : 'Microphone error: ' + (err.message || err) + '. Type to me instead, Leo.');
    setOrb('idle', 'Mic unavailable — type instead'); setTalk('🎙 Talk');
    if (denied && window.jarvisAPI && window.jarvisAPI.openMicSettings)
      window.jarvisAPI.openMicSettings().catch(() => {});
    return;
  }
  if (!voiceLoop.active) { stopTracks(); return; } // Leo stopped while mic opened
  const mimeType = JarvisVoice.pickMimeType(
    typeof MediaRecorder.isTypeSupported === 'function' ? MediaRecorder.isTypeSupported.bind(MediaRecorder) : null);
  recChunks = [];
  recorder = new MediaRecorder(recStream, mimeType ? { mimeType } : undefined);
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
  recorder.onstop = () => { stopTracks(); finishRecording(); };
  recorder.onerror = () => { stopTracks(); recorder = null; voiceLoop.fail(); setTalk('🎙 Talk'); setOrb('idle', 'Mic error — type instead'); };
  recorder.start();
  voiceLoop.setPhase('listening');
  setOrb('listening', 'Listening… speak, then pause');
  setTalk('⏹ Stop & send');
  watchSilence(recStream);
  recTimer = setTimeout(() => { if (recorder && recorder.state === 'recording') recorder.stop(); }, 60000);
}
$('#talkBtn').addEventListener('click', () => voiceLoop.tap());

// Panels toggle: cards/Mac health stay out of the humanoid's way until asked
$('#cardsBtn')?.addEventListener('click', () => $('#cards').classList.toggle('open'));

// Brain override buttons
document.querySelectorAll('.brainBtn').forEach(b => b.addEventListener('click', () => {
  settings.mode = b.dataset.mode; store.set('settings', settings); refreshBadge();
}));

// Settings dialog
function fillModels() {
  for (const p of ['meta', 'anthropic', 'openai']) {
    const sel = $('#model-' + p); sel.innerHTML = '';
    for (const m of JarvisBrain.PROVIDERS[p].models) {
      const o = document.createElement('option'); o.value = m; o.textContent = m; sel.append(o);
    }
    sel.value = settings.models[p];
    $('#key-' + p).value = settings.keys[p];
  }
}
$('#settingsBtn').addEventListener('click', () => {
  fillModels();
  $('#vaultPath').value = settings.vaultPath;
  $('#useVault').checked = settings.useVault; $('#writeMemory').checked = settings.writeMemory !== false; $('#speakReplies').checked = settings.speakReplies;
  $('#settings').showModal();
});
$('#pickVault').addEventListener('click', async () => {
  if (!window.jarvisAPI) { $('#vaultStatus').textContent = 'Folder picker needs the Electron app (npm start).'; return; }
  const p = await window.jarvisAPI.pickVault(); if (p) $('#vaultPath').value = p;
});
$('#syncVault').addEventListener('click', async () => {
  const st = $('#vaultStatus');
  if (!window.jarvisAPI || !window.jarvisAPI.syncVault) { st.textContent = 'Sync needs the Electron app (npm start).'; return; }
  settings.vaultPath = $('#vaultPath').value.trim(); store.set('settings', settings);
  st.textContent = 'Syncing memory…';
  const r = await window.jarvisAPI.syncVault(settings.vaultPath);
  if (r.ok) { st.textContent = 'Memory synced: ' + r.steps.join(' · ') + '.'; await loadVault(); }
  else st.textContent = 'Sync stopped: ' + r.error;
});
$('#clearKey').addEventListener('click', () => { for (const p of ['meta','anthropic','openai']) $('#key-' + p).value = ''; });
$('#saveSettings').addEventListener('click', async (e) => {
  e.preventDefault();
  for (const p of ['meta', 'anthropic', 'openai']) {
    settings.keys[p] = $('#key-' + p).value.trim();
    settings.models[p] = $('#model-' + p).value;
  }
  const norm = JarvisBrain.normalizeKeys(settings.keys);
  settings.keys = norm.keys;
  for (const p of ['meta', 'anthropic', 'openai']) $('#key-' + p).value = settings.keys[p];
  settings.vaultPath = $('#vaultPath').value.trim();
  settings.useVault = $('#useVault').checked; settings.writeMemory = $('#writeMemory').checked; settings.speakReplies = $('#speakReplies').checked;
  store.set('settings', settings); refreshBadge(); await loadVault();
  $('#settings').close();
  const have = JarvisBrain.connectedBrains(settings).map(k => JarvisBrain.BRAIN_NAMES[k]);
  const extra = [...norm.notes, ...norm.warnings].join(' ');
  addMsg('assistant', (have.length ? 'Brains connected: ' + have.join(', ') + '. Keys stay on this Mac only. Auto mode chooses per task.' : 'Saved. Still in demo mode until you add an API key.') + (extra ? ' ' + extra : ''));
});

// Boot
if (bootNorm.notes.length) { store.set('settings', settings); }
refreshBadge(); loadVault();
if (bootNorm.notes.length) addMsg('assistant', bootNorm.notes.join(' ') + ' Brains connected: ' +
  JarvisBrain.connectedBrains(settings).map(k => JarvisBrain.BRAIN_NAMES[k]).join(', ') + '.');
if (history.length) history.slice(-12).forEach(m => addMsg(m.role, m.content));
else addMsg('assistant', 'Good evening, Leo. Jarvis online' + (Object.values(settings.keys).some(Boolean) ? '. Auto brain routing on.' : ' in demo mode — open Settings and paste an API key to wake my brain.'));

// ---------- Jarvis hands: Mac scans + approval-gated actions ----------
// Route chosen: intent buttons run read-only scans, results go to the brain
// for recommendations. Destructive actions NEVER come from the brain: Leo
// clicks a listed item, sees the exact target in a confirmation, and only
// then does the main process move it to Trash (recoverable). Every action
// is journalled to the vault.
const gb = kb => (kb / 1048576).toFixed(1) + ' GB';
async function logAction(text) {
  if (settings.vaultPath && window.jarvisAPI?.appendJournal) {
    const dateISO = new Date().toISOString().slice(0, 10);
    await window.jarvisAPI.appendJournal({ vaultPath: settings.vaultPath, dateISO,
      entry: '\n- [hands] ' + new Date().toISOString() + ' ' + text + '\n' }).catch(() => {});
  }
}
async function confirmTrash(kind, item) {
  const ok = window.confirm('Move to Trash?\n\n' + item.path + '\nSize: ' + gb(item.sizeKB) +
    '\n\nThis goes to the Trash (recoverable), not permanent deletion.');
  if (!ok) { addMsg('assistant', 'Cancelled. Nothing deleted.'); return; }
  const r = kind === 'app' ? await window.jarvisAPI.hands.trashApp(item.path)
                           : await window.jarvisAPI.hands.trashCache(item.path);
  await logAction((r.ok ? 'Trashed ' : 'FAILED trash ') + item.path);
  addMsg('assistant', r.ok ? 'Moved to Trash: ' + item.path + ' (' + gb(item.sizeKB) + ' freed once you empty Trash). Logged to your vault journal.'
                           : 'Could not trash it: ' + (r.error || 'unknown error'));
}
function listWithTrash(title, items, kind) {
  addMsg('assistant', title + '\n' + items.map((it, i) =>
    (i + 1) + '. ' + (it.name || it.path) + ' — ' + gb(it.sizeKB)).join('\n') +
    '\n\nTo remove one, type: delete ' + kind + ' NUMBER (I will show the exact target and ask first).');
  window.__handsList = { kind, items };
}
async function handsScan(kind) {
  if (!window.jarvisAPI?.hands) { addMsg('assistant', 'Hands only work in the installed Mac app, Leo, not in a browser.'); return; }
  addMsg('assistant', 'Scanning your Mac, read-only…');
  try {
    if (kind === 'mac' || kind === 'storage') {
      const [sys, large, login] = await Promise.all([window.jarvisAPI.hands.systemInfo(),
        window.jarvisAPI.hands.largeFiles(), window.jarvisAPI.hands.loginItems()]);
      const d = sys.disk;
      $('#macInfo').textContent = sys.macos.product + ' ' + sys.macos.version + ' · ' + sys.chip +
        ' — ' + sys.ramGB + ' GB RAM · Disk ' + gb(d.usedKB) + ' used / ' + gb(d.totalKB) +
        ' (' + gb(d.freeKB) + ' free)';
      await logAction('Mac scan: disk ' + gb(d.usedKB) + '/' + gb(d.totalKB));
      ask('Here is a read-only scan of my Mac. Give me short recommendations to improve it, biggest wins first. ' +
        'System: ' + JSON.stringify(sys) + ' Largest home folders: ' + JSON.stringify(large.items) +
        ' Login items: ' + JSON.stringify(login.items));
    } else if (kind === 'apps') {
      const r = await window.jarvisAPI.hands.listApps();
      $('#macInfo').textContent = r.apps.length + ' apps installed. Largest: ' +
        r.apps.slice(0, 3).map(a => a.name + ' ' + gb(a.sizeKB)).join(', ');
      listWithTrash('You have ' + r.apps.length + ' apps. Largest first:', r.apps.slice(0, 15), 'app');
    } else if (kind === 'caches') {
      const r = await window.jarvisAPI.hands.caches();
      listWithTrash('Clearable caches over 10 MB (safe: apps rebuild these):', r.items, 'cache');
    }
  } catch (err) { addMsg('assistant', 'Scan failed: ' + err.message); }
}
$('#checkMac')?.addEventListener('click', () => handsScan('mac'));
document.querySelectorAll('[data-hands]').forEach(b =>
  b.addEventListener('click', () => handsScan(b.dataset.hands)));
// "delete app 3" / "delete cache 2" typed commands, confirmation always shown
const origAsk = ask;
ask = async function (text, opts) {
  const m = String(text).trim().match(/^delete (app|cache) (\d+)$/i);
  if (m && window.__handsList && window.__handsList.kind === m[1].toLowerCase()) {
    const item = window.__handsList.items[Number(m[2]) - 1];
    if (item) { addMsg('user', text); return confirmTrash(m[1].toLowerCase(), item); }
  }
  const turn = (typeof JarvisParticles !== 'undefined') ? JarvisParticles.headTurnDirection(text) : null;
  if (turn !== null && particleFace) { addMsg('user', text); particleFace.turnHead(turn);
    const reply = turn === 1 ? 'Right.' : turn === -1 ? 'Left.' : 'Centre.';
    addMsg('assistant', reply); await speak(reply, !!(opts && opts.voice)); return; }
  const s = String(text).trim().match(/^search (?:the web )?for (.+)$/i);
  if (s && window.jarvisAPI?.hands) { addMsg('user', text);
    await window.jarvisAPI.hands.searchWeb(s[1]); await logAction('Web search: ' + s[1]);
    addMsg('assistant', 'Opened a web search for: ' + s[1]); return; }
  return origAsk(text, opts);
};
