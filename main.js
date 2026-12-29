const { app, BrowserWindow, ipcMain, dialog, session, screen, systemPreferences, desktopCapturer, clipboard, safeStorage, nativeImage, Notification, powerMonitor, utilityProcess, shell: electronShell } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { createCredentialStore } = require('./credentials');
const { acquireSingleInstance, focusOrCreate } = require('./single-instance');
// The paid tests of the agents, started by scripts/test-agents.js: no window, nothing
// else of the app, and nothing is paid before he says yes to a question of the Mac.
if (process.argv.some(a => a.startsWith('--agent-tests='))) { require('./evaluation/app').start({ app, safeStorage, dialog }); return; }
// Quit a duplicate process before it registers IPC or touches local state.
if (!acquireSingleInstance(app, () => focusOrCreate(() => mainWin, createWindow))) return;
const { PROFILE_PATH, readLocalProfile, macFirstName } = require('./local-profile');
const localProfile = readLocalProfile();
let cachedName;
const userName = () => cachedName ??= localProfile.userName || macFirstName() || '';
ipcMain.on('profile:read', e => {
  e.returnValue = isOurSender(e) ? {weather:localProfile.weather,scheduledJobs:localProfile.scheduledJobs,legacyGoals:localProfile.legacyGoals,missionLabels:localProfile.missionLabels,userName:userName()} : {};
});
let credentialStore;
function credentials() { return credentialStore || (credentialStore = createCredentialStore(safeStorage, app.getPath('userData'))); }
const { configured } = require('./provider-ops');
const { migrateCredentials, resolveCredentialConflict } = require('./credential-migrate');
let credentialsBlocked = false;
let conflictedKeys = new Set();
const OP_KEYS = {
  claude: ['anthropic'], vision: ['anthropic'], transcribe: ['openai'], speak: ['openai'], youtube: ['google'],
  'garmin-health': ['garmin'], 'garmin-runs': ['garmin'], 'garmin-run-file': ['garmin'],
  'realtime-open': ['openai'], 'realtime-answer': ['openai'], 'realtime-ready': ['openai'], 'brain-routed': ['meta', 'anthropic', 'openai']
};
function blockedIntegration(op, payload) {
  const names = op === 'brain' ? [payload && payload.provider] : OP_KEYS[op] || [];
  return names.some(name => conflictedKeys.has(name));
}
async function askCredentialChoice(conflicts) {
  const choices = {};
  for (const name of conflicts) {
    const answer = await dialog.showMessageBox({
      type: 'question', buttons: ['Keep the saved key', 'Use the older local copy', 'Decide later'],
      defaultId: 2, cancelId: 2,
      message: 'Two different keys were found for ' + name + '.',
      detail: 'Both copies were kept. This integration stays blocked until you choose. The values are not shown.'
    });
    if (answer.response === 0) choices[name] = 'vault';
    else if (answer.response === 1) choices[name] = 'local';
    else return null;
  }
  return choices;
}
function credentialStatus(exists, values) {
  return { ok: true, exists, configured: configured(values) };
}
ipcMain.handle('credentials:load', async e => {
  if (!isOurSender(e)) return { ok: false };
  try {
    const { exists, values } = await credentials().load();
    return credentialStatus(exists, values);
  } catch { return { ok: false }; }
});
ipcMain.handle('credentials:save', async (e, values) => {
  if (!isOurSender(e)) return { ok: false };
  // The window may send a new AI, Google or Garmin key only to save or replace it. The reply never includes the value.
  try {
    const current = (await credentials().load()).values;
    const next = { ...current };
    const clear = values && values.clear && typeof values.clear === 'object' ? values.clear : {};
    for (const name of ['meta', 'anthropic', 'openai', 'google', 'garmin']) {
      if (clear[name] === true) next[name] = '';
      else if (typeof values?.[name] === 'string' && values[name].trim()) next[name] = values[name].trim();
    }
    await credentials().save(next); sentinel().forget('health');
    const saved = await credentials().load();
    credentialsBlocked = false;
    return credentialStatus(saved.exists, saved.values);
  } catch { return { ok: false }; }
});
ipcMain.handle('credentials:migrate', async (e, residue) => {
  if (!isOurSender(e)) return { ok: false };
  try {
    const result = await migrateCredentials(credentials(), residue);
    if (result.error === 'conflict') {
      conflictedKeys = new Set(result.conflicts);
      credentialsBlocked = false;
      const choices = await askCredentialChoice(result.conflicts);
      if (!choices) return result;
      const resolved = await resolveCredentialConflict(credentials(), residue, choices);
      if (resolved.ok) conflictedKeys = new Set();
      return resolved;
    }
    credentialsBlocked = result.ok !== true;
    if (result.ok) conflictedKeys = new Set();
    return result;
  } catch { credentialsBlocked = true; return { ok: false, error: 'unavailable' }; }
});
// Everything that goes to an AI provider, and every reservation of money, passes here (guard/).
const sharing = require('./guard/questions');
const askHere = async q => {
  const o = sharing.question(q);
  if (!o || !mainWin || mainWin.isDestroyed() || quiet.active('recording')) return false;
  return (await dialog.showMessageBox(mainWin, o)).response === 1;
};
const mailTexts = rows => (rows || []).flatMap(r => [r.subject, r.from]).filter(t => t && t.split(/\s+/).length > 1);
function watchedTexts() {
  if (!sentinelNow) return [];
  return [...mailTexts(sentinelNow.source('mail')?.rows).map(t => ['email', t]),
    ...(sentinelNow.events() || []).map(r => ['calendar', r.title])];
}
let privacyNow, egressNow, runningBuild;
const build = () => runningBuild ||= require('./guard/build-id').buildId(__dirname);
function privacy() {
  return privacyNow ||= require('./guard/privacy').createPrivacy({ dir: app.getPath('userData'), confirm: askHere,
    sources: async () => {
      const vaults = (await vaultAccess().scope()).paths.slice(0, 5), technical = await cortexRoot();
      return sharing.privateSources({ store: memoryStore(), profile: localProfile, name: userName(), readVault, looksLike,
        vaults: technical ? [...vaults, { path: technical, technical: true }] : vaults, extra: watchedTexts() });
    } });
}
function providers() {
  return egressNow ||= require('./guard/egress').createEgress({
    dir: app.getPath('userData'), store: memoryStore, privacy: privacy(), confirm: askHere, userName, recording: () => quiet.active('recording'),
    secrets: async () => (await credentials().load()).values,
    makeOps: money => require('./provider-ops').createProviderOps({ loadCredentials: () => credentials().load(), ...money })
  });
}
const outside = async check => { try { return await check(providers()); } catch { return { ok: false, detail: 'Refused' }; } };
const noting = (r, fn) => { try { fn(providers(), r); } catch {} return r; };
let weatherNow;
const weather = () => weatherNow ||= require('./guard/compose').createWeather({ config: localProfile.weather, privacy: privacy() });
const endWork = () => { try { egressNow?.release(); } catch {} };
ipcMain.handle('guard:do', async (e, action, value) => {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  const v = value && typeof value === 'object' ? value : {};
  try {
    switch (action) {
      case 'list': return privacy().list();
      case 'grant': return await privacy().grant(v.category, Array.isArray(v.purposes) ? v.purposes.slice(0, 8) : []);
      case 'revoke': return privacy().revoke(v.category, v.purpose);
      case 'check': return providers().check(v.categories, v.purpose);
      case 'cancel': return egressNow ? egressNow.cancel(v.id) : { ok: true };
      case 'previous': return providers().previous(String(v.id || ''));
      case 'build': return { ok: true, ...build() };
      case 'weather': return await weather().get(v.full === true, v.fresh === true);
      case 'online': try { await fetch('https://api.openai.com/', { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(4000) }); return { ok: true }; } catch { return { ok: false }; }
      case 'day': return await providers().day(v, {
        weather: () => weather().day(), news: loadNews, mail: inboxNow, events: eventsNow,
        has: async k => !credentialsBlocked && !conflictedKeys.has(k) && !!(await credentials().load()).values[k],
        health: async () => { const had = providers().lastHealth(); if (had) return had; const r = await providers().run('garmin-health', { performance: true }); return r.ok ? r.result : { error: redactSecrets(String(r.detail || r.error || '')).slice(0, 160) }; },
        view: async (purpose, vaultPath) => noting(await notes.view({ purpose, vaultPath }), (g, r) => g.viewed(purpose, vaultPath, r))
      });
      default: return { ok: false, error: 'invalid' };
    }
  } catch { return { ok: false, error: 'unavailable' }; }
});
ipcMain.handle('provider:do', async (e, op, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  if (credentialsBlocked) return { ok: false, error: 'blocked' };
  if (typeof op !== 'string') return { ok: false, error: 'invalid' };
  if (blockedIntegration(op, payload)) return { ok: false, error: 'conflict' };
  try { return await providers().run(op, payload); }
  catch { return { ok: false, error: 'unavailable' }; }
});
// Gmail, read-only (mail-reader.js). Off until he connects it in Settings.
const mail = require('./mail-reader');
ipcMain.handle('mail:status', async e => {
  if (!isOurSender(e)) return { ok: false };
  try { const v = (await credentials().load()).values; return { ok: true, connected: !!(v.mailUser && v.mailPassword), user: v.mailUser }; }
  catch { return { ok: false }; }
});
ipcMain.handle('mail:connect', async (e, input) => {
  if (!isOurSender(e)) return { ok: false };
  const user = String(input?.user || '').trim(), password = mail.cleanPassword(input?.password);
  if (!mail.validUser(user) || !password) return { ok: false, error: 'invalid' };
  try {
    const { values } = await credentials().load(); // secure storage first: no login that could not be kept
    const test = await mail.readInbox({ user, password }, { loginOnly: true });
    if (!test.ok) return test;
    await credentials().save({ ...values, mailUser: user, mailPassword: password });
    sentinel().forget('mail');
    return { ok: true, user };
  } catch { return { ok: false, error: 'storage' }; }
});
ipcMain.handle('mail:disconnect', async e => {
  if (!isOurSender(e)) return { ok: false };
  try { await credentials().save({ ...(await credentials().load()).values, mailUser: '', mailPassword: '' }); sentinel().forget('mail'); return { ok: true }; }
  catch { return { ok: false, error: 'storage' }; }
});
const inboxNow = async () => {
  try {
    const v = (await credentials().load()).values;
    if (!v.mailUser || !v.mailPassword) return { ok: true, connected: false };
    const inbox = await mail.readInbox({ user: v.mailUser, password: v.mailPassword });
    if (inbox.ok) privacy().observe('mail', 'email', mailTexts(inbox.important));
    return { connected: true, ...inbox };
  } catch { return { ok: false, error: 'storage' }; }
};
ipcMain.handle('mail:check', async e => {
  if (!isOurSender(e)) return { ok: false };
  return inboxNow();
});

let mainWin = null, miniMode = false, fullBounds = null;
let fullWasMaximized = false, fullWasFullScreen = false;
const floating = require('./renderer/floating');

function createWindow() {
  if (mainWin && !mainWin.isDestroyed()) return focusOrCreate(() => mainWin, createWindow);
  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 640,
    backgroundColor: '#000000', title: 'Jarvis',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });
  // The renderer is a local file with API keys in local storage: it
  // must never navigate away or open windows. External links go
  // through the explicit, approval-gated hands IPC instead.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    event.preventDefault();
  });
  mainWin = win;
  // Real keys and clicks, seen by this process: whatever changes a decision needs one.
  win.webContents.on('input-event', (_e, input) => { if (isPress(input)) presence.touch();
    if (['mouseDown', 'rawKeyDown', 'keyDown', 'char', 'touchStart'].includes(input.type)) noteTyped.touch();
    if (['mouseDown', 'touchStart'].includes(input.type) || ['rawKeyDown', 'keyDown'].includes(input.type) && ['Enter', ' '].includes(input.key)) noteClicked.touch(); });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html')); miniMode = false; fullBounds = null;
  fullWasMaximized = false; fullWasFullScreen = false;
  require('./slow-start').watch(win, options => dialog.showMessageBox(options));
  win.webContents.on('did-start-loading', () => { endQuiet(); endWork(); });
  win.webContents.on('render-process-gone', endWork);
  win.on('closed', () => { endQuiet(); endWork(); systemVoice.stop(); wakeHost.stop(); if (mainWin === win) mainWin = null; });
}

ipcMain.handle('window:setMini', async (e, on) => {
  // Only our own window may move itself; boolean payload only.
  if (typeof on !== 'boolean' || !mainWin || mainWin.isDestroyed() ||
      !e || e.sender !== mainWin.webContents)
    return { ok: false, mini: miniMode };
  if (on === miniMode) return { ok: true, mini: miniMode };
  if (on) {
    fullBounds = mainWin.getNormalBounds();
    fullWasMaximized = mainWin.isMaximized();
    fullWasFullScreen = mainWin.isFullScreen();
    if (fullWasFullScreen) mainWin.setFullScreen(false);
    if (fullWasMaximized) mainWin.unmaximize();
    const area = screen.getDisplayMatching(fullBounds).workArea;
    mainWin.setMinimumSize(floating.MINI_SIZE.width, floating.MINI_SIZE.height);
    mainWin.setBounds(floating.miniBoundsFor(area));
    mainWin.setAlwaysOnTop(true, 'floating');
    // Float over other apps on every Space, like a desktop companion.
    try { mainWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch {}
    mainWin.setResizable(false);
  } else {
    mainWin.setAlwaysOnTop(false);
    try { mainWin.setVisibleOnAllWorkspaces(false); } catch {}
    mainWin.setResizable(true);
    mainWin.setMinimumSize(900, 640);
    if (fullBounds) {
      const area = screen.getDisplayMatching(fullBounds).workArea;
      mainWin.setBounds(floating.clampBounds(fullBounds, area));
    }
    if (fullWasMaximized) mainWin.maximize();
    if (fullWasFullScreen) mainWin.setFullScreen(true);
    fullBounds = null; fullWasMaximized = false; fullWasFullScreen = false;
  }
  miniMode = on;
  return { ok: true, mini: miniMode };
});

// ---------- Microphone permission (Talk button) ----------
// Two gates must both open or getUserMedia fails instantly:
// 1. Chromium session permission: Electron asks the embedder, and with
//    no handler it denies by default. Grant media only to our own
//    local renderer (file://), deny everything else.
// 2. macOS TCC: askForMediaAccess shows the one-time system prompt.
//    Packaged builds declare NSMicrophoneUsageDescription (package.json
//    build.mac.extendInfo) + audio-input entitlement; dev runs via
//    npm start inherit Electron.app's plist and appear as "Electron"
//    in System Settings > Privacy & Security > Microphone.
function configureMediaPermissions() {
  const ses = session.defaultSession;
  const isOurRenderer = (url) => typeof url === 'string' && url.startsWith('file://');
  // The window reaches no server by itself. The one exception is a news picture this process found.
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, done) => {
    let pass = false; try { pass = d.resourceType === 'image' && d.method === 'GET' && d.url.startsWith('https://') && providers().mayLoad(d.url); } catch {}
    done({ cancel: !pass });
  });
  // Audio only: Jarvis never needs the camera. If a request asks for
  // video, deny it even from our own renderer.
  const audioOnly = (details) => {
    const types = details && details.mediaTypes;
    return !Array.isArray(types) || (types.includes('audio') && !types.includes('video'));
  };
  ses.setPermissionRequestHandler((_wc, permission, callback, details) => {
    // This lets JARVIS hear, and authorises nothing else: the window can ask for it by itself.
    callback(permission === 'media' && audioOnly(details) && isOurRenderer(details && details.requestingUrl));
  });
  ses.setPermissionCheckHandler((_wc, permission, requestingOrigin, details) =>
    permission === 'media' && audioOnly(details) && isOurRenderer(requestingOrigin));
}
function micStatus() {
  if (process.platform !== 'darwin') return 'granted';
  try { return systemPreferences.getMediaAccessStatus('microphone'); }
  catch { return 'unknown'; }
}
ipcMain.handle('mic:request', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const appName = app.isPackaged ? app.getName() : 'Electron';
  if (process.platform !== 'darwin') return { ok: true, status: 'granted', appName };
  let status = micStatus();
  if (status === 'not-determined') {
    try { await systemPreferences.askForMediaAccess('microphone'); } catch { /* fall through to status */ }
    status = micStatus();
  }
  return { ok: status === 'granted', status, appName };
});
// Read-only status for "system check": never prompts, never opens settings.
ipcMain.handle('mic:status', async (e) => !isOurSender(e) ? { ok: false, error: 'Refused' } : ({
  status: micStatus(),
  appName: app.isPackaged ? app.getName() : 'Electron',
  version: app.getVersion(),
  build: build().label
}));
ipcMain.handle('mic:openSettings', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  if (process.platform !== 'darwin') return { ok: false };
  await electronShell.openExternal(
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone');
  return { ok: true };
});

// Cedar is the only voice. The Mac's own and the local server's stay silent here too.
const systemVoice=require('./system-voice').createSystemVoice();
ipcMain.handle('systemVoice:speak', ()=>({ok:false,error:'cedar-only'}));
ipcMain.handle('systemVoice:stop', e=>{if(!isOurSender(e))return {ok:false};systemVoice.stop();return {ok:true};});
app.on('before-quit',()=>systemVoice.stop());

// Why the voice changed, kept in a small file on this Mac (npm run voice).
ipcMain.handle('voice:log', (e, entry) => isOurSender(e) ? require('./voice-log').add(app.getPath('userData'), { ...entry, version: app.getVersion() }) : { ok: false });

// Waiting to be called by name (wakeword/). The sound comes from the window, is
// read by a process of its own on this Mac, and is never stored or sent.
const wakeHost = require('./wakeword/host').createWakeHost({
  fork: () => utilityProcess.fork(path.join(__dirname, 'wakeword', 'process.js'), [], { serviceName: 'Jarvis wake word' }),
  tell: event => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('wake:event', event); }
});
ipcMain.handle('wake:start', (e, options) => isOurSender(e) ? wakeHost.start(options) : { ok: false });
ipcMain.on('wake:sound', (e, samples) => { if (isOurSender(e)) wakeHost.sound(samples); });
ipcMain.on('wake:stop', e => { if (isOurSender(e)) wakeHost.stop(); });
app.on('before-quit', () => wakeHost.stop());

const localVoice = require('./renderer/localvoice');
ipcMain.handle('localVoice:tts', async () => ({ ok: false, error: 'cedar-only' }));
ipcMain.handle('localVoice:probe', async (_e, payload) => {
  if (!isOurSender(_e)) return { ok: false, error: 'Refused' };
  try {
    const probe = await localVoice.probeLocalVoice({
      baseUrl: payload && payload.baseUrl });
    return Object.assign({ ok: true }, probe);
  } catch (err) {
    return { ok: false, reachable: false, error: String((err && err.message) || err) };
  }
});

// ---------- Right rail news (v0.15) ----------
// Headlines for the rail, fetched here in main against the fixed
// NEWS_FEEDS allowlist in renderer/rail.js (BBC/CNN/Fox primary;
// G1/NYT secondary). The renderer cannot
// supply a URL, so
// this can never become a general fetch proxy; the renderer CSP
// connects to nothing. Each feed is
// time-boxed and size-capped; a dead feed is reported by name and
// the rest still render. Only our own window may ask.
const rail = require('./renderer/rail');
async function fetchFeed(feed) {
  const res = await fetch(feed.url, {
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'Jarvis/0.15 (personal desktop app; RSS reader)' }
  });
  if (!res.ok) throw new Error(feed.source + ' ' + res.status);
  // Redirects may not leave the feed's own hosts, and the body is
  // refused up front when it declares an absurd size.
  if (res.url && !rail.linkAllowed(res.url, feed.source) &&
      !(feed.feedHosts || feed.hosts).some(h => { try {
        const host = new URL(res.url).hostname.toLowerCase();
        return host === h || host.endsWith('.' + h);
      } catch { return false; } }))
    throw new Error(feed.source + ' redirected off-allowlist');
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > 2000000)
    throw new Error(feed.source + ' feed too large');
  const text = await res.text();
  return rail.parseRss(text.slice(0, 600000), feed.source, feed.take);
}
async function loadNews() {
  const settled = await Promise.allSettled(rail.NEWS_FEEDS.map(fetchFeed));
  const lists = [], failed = [];
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value.length) lists.push(r.value);
    else failed.push(rail.NEWS_FEEDS[i].source);
  });
  const items = rail.mergeHeadlines(lists, 25);
  const fetchedAt = Date.now();
  noting(items, g => g.headlines(items, fetchedAt));
  return { ok: items.length > 0, items, failed, fetchedAt,
    error: items.length ? null : 'No headlines returned' };
}
ipcMain.handle('rail:news', async (e) => isOurSender(e) ? loadNews() : { ok: false, error: 'Refused', items: [] });

app.whenReady().then(async () => {
  // After an engine update macOS asks once for the keychain password, and the app
  // stands still until it is answered. Asked here, before the window exists: a
  // window caught half way through loading would stay blank.
  if (process.platform === 'darwin') {
    const asked = Date.now();
    try { safeStorage.isEncryptionAvailable(); } catch {}
    // Chromium restarts one of its services after standing still; let it finish.
    if (Date.now() - asked > 2000) await new Promise(r => setTimeout(r, 2000));
  }
  configureMediaPermissions(); createWindow();
  reminderClock.check();
  powerMonitor.on('resume', () => reminderClock.check());
});
app.on('before-quit', () => reminderClock.stop());
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (app.isReady()) focusOrCreate(() => mainWin, createWindow); });

// Obsidian vault: pick a folder
ipcMain.handle('vault:pick', async (e) => {
  if (!isOurSender(e)) return null;
  const r = await dialog.showOpenDialog({ properties: ['openDirectory'], title: 'Choose your Obsidian vault folder' });
  if (r.canceled || !r.filePaths.length) return null;
  await vaultAccess().grant(r.filePaths[0]); return r.filePaths[0];
});

// Every markdown note, read here and never handed over whole (see notes/index.js below).
const { readVault } = require('./vault-read');
// Which folder may be read or written as his vault (cortex/identity.js).
const { createIdentity, createPresence, isPress, createVaultAccess } = require('./cortex/identity');
const { createDecisions, looksLike } = require('./cortex/decisions');
let vaultGate;
function vaultAccess() {
  return vaultGate ||= createVaultAccess({
    file: path.join(app.getPath('userData'), 'vault-access.json'), currentFile: path.join(app.getPath('userData'), 'vault-current.json'), forgottenFile: path.join(app.getPath('userData'), 'vault-forgotten.json'),
    verified: async p => (await inspectVault(p, undefined, localProfile.memoryRemote)).verifiedRemote,
    ask: async p => (await dialog.showMessageBox(mainWin, { type: 'question', buttons: ['Allow / Permitir', 'No / Não'], defaultId: 1, cancelId: 1,
      message: 'Use this folder as your memory vault?\nUsar esta pasta como o seu cofre de memória?',
      detail: p + '\n\nJARVIS asks once for a folder that is not the clone of your private repository.\nO JARVIS pergunta uma vez quando a pasta não é o clone do seu repositório privado.' })).response === 0
  });
}
// The real, authorised path for one operation. Nothing keeps it for the next one.
const vaultRoot = p => vaultAccess().resolve(p);
// "Shared memory" in Settings, told by the window when it opens and at every change.
// Until then nothing is written: every writer of notes below asks here.
let memoryWriting = false;
ipcMain.handle('memory:writing', (e, on) => { if (isOurSender(e)) memoryWriting = on === true; return { ok: true, on: memoryWriting }; });
async function vaultForWriting(p) {
  if (!memoryWriting) return { error: 'Memory writing is off in Settings' };
  const root = await vaultRoot(p); return root ? { root } : { error: 'Refused' };
}

// Vault daily-note writes (journal + second-brain capture) share
// one hardened append-only writer (vaultappend.js): the vault must
// already exist, the subfolder is fixed here (never a renderer
// path), the filename comes from a real calendar date, symlinks
// are refused at every step so an append can never be redirected
// outside the vault, entries are bounded, and errors never carry
// absolute paths back to the renderer. Only our own window may
// write. Secrets are redacted again here in main (the renderer
// redacts first) so a buggy/compromised renderer cannot file a
// key into the private vault.
const { appendDailyNote, appendBriefingTask, appendVaultNote } = require('./vaultappend');
const { redactSecrets } = require('./renderer/brain');
function isOurSender(e) {
  // Only the page of the app itself, never a frame inside it.
  return !!(mainWin && !mainWin.isDestroyed() && e &&
    e.sender === mainWin.webContents && e.senderFrame && !e.senderFrame.parent);
}
let mnemonicStore;
function memoryStore() {
  if (!mnemonicStore) {
    mnemonicStore = require('./mnemonic-store').createStore(app.getPath('userData'),()=>new Date(),safeStorage);
    mnemonicStore.company.ledger.strict();
    // His own projects and training, from a private file that is not in this folder.
    try { mnemonicStore.about.importFile(path.join(path.dirname(PROFILE_PATH), 'about.json')); } catch {}
    try { mnemonicStore.company.importFile(path.join(path.dirname(PROFILE_PATH), 'company.json')); } catch {}
  }
  return mnemonicStore;
}
ipcMain.handle('mnemosyne:action', async (e, action, payload) => {
  if (!isOurSender(e)) return {ok:false,error:'refused'};
  // An approved memory has one door only, with a person, the Mac's question and the decisions.
  if (action === 'add') return executive.memory('add', { text: payload?.text, type: payload?.kind, lang: payload?.lang, vaultPath: payload?.vaultPath });
  // Removing stays possible; writing anything new about him does not.
  if (!memoryWriting && ['suggest','reflection-save','strategy-save'].includes(action)) return {ok:false,error:'off'};
  try {
    const r = await providers().dispatch(action,payload);
    if (typeof action === 'string' && action.startsWith('reminder-') && action !== 'reminder-list') reminderClock.arm();
    return r;
  }
  catch { return {ok:false,error:'unavailable'}; }
});
// Results of the agents' tests, read from the recordings of this folder. Free, and there is no channel that pays.
ipcMain.handle('agent-tests:report', async e => {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  try { return await require('./evaluation/engine').report(); } catch { return { ok: false, error: 'unavailable' }; }
});
// Read-only diagnostics: no paid/network calls and no raw paths or secrets.
ipcMain.handle('system:diagnostics',async e=>{
 if(!isOurSender(e))return {ok:false,error:'refused'};
 const D=require('./diagnostics');
 const result={ok:true,at:Date.now(),platform:process.platform,arch:process.arch,
  version:app.getVersion(),build:build(),metrics:D.summarizeMetrics(app.getAppMetrics()),gpu:null,secureStorage:false,
  configured:null,memory:null,agents:null};
 try{result.gpu=app.getGPUFeatureStatus()?.gpu_compositing||null;}catch{}
 try{result.secureStorage=require('./memory-sealed').available(safeStorage);result.configured=D.services((await credentials().load()).values);}catch{}
 try{
  const s=memoryStore(),info=s.dispatch('backup-status'),c=s.dispatch('company-get'),a=s.dispatch('core-list');
  result.memory={count:info.count,last:info.last,failed:info.failed,legacyCount:info.legacyCount||0};
  result.agents={paused:c.settings.paused===true,active:[...a.missions,...a.jobs].filter(x=>x.status==='running').length,queued:[...a.missions,...a.jobs].filter(x=>x.status==='queued').length,remaining:c.left,dailySpent:c.dailySpent,monthlySpent:c.spent};
 }catch{}
 return result;
});
// Reminders ring here, not in the window, so a closed or hidden window does
// not silence them. The app itself still has to be open.
const notifyMac = require('./mac-notify').createNotifier({
  Notification, execFile: require('child_process').execFile,
  onClick: () => focusOrCreate(() => mainWin, createWindow)
});
// Lock In and the recording mode hold them back (quiet.js).
const quiet = require('./quiet').createQuiet({ notify: notifyMac, execFile: require('child_process').execFile });
const spotify = require('./spotify').createSpotify({ execFile: require('child_process').execFile,
  front: () => { if (mainWin && !mainWin.isDestroyed() && mainWin.isVisible()) { app.focus({ steal: true }); mainWin.focus(); } } });
ipcMain.handle('quiet:set', async (e, mode, active) => isOurSender(e) ? quiet.set(mode, active === true) : { ok: false });
ipcMain.handle('quiet:focus', async (e, active) => isOurSender(e) ? quiet.macFocus(active === true) : { ok: false });
ipcMain.handle('spotify:do', async (e, action, value) => {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  switch (action) {
    case 'play': return quiet.active('recording') ? { ok: false, error: 'recording' } : spotify.play(value || {});
    case 'volume': return spotify.setVolume(value);
    case 'duck': return spotify.duck(value === true);
    case 'toggle': return spotify.toggle();
    case 'next': return spotify.next();
    case 'status': return spotify.installed() ? spotify.status() : { ok: false, error: 'missing' };
    case 'rest': return spotify.rest();
    default: return { ok: false, error: 'refused' };
  }
});
// The window went away in the middle of a session: nothing may stay silenced.
function endQuiet() { quiet.clear(); void quiet.macFocus(false); void spotify.rest(); }
app.on('before-quit', endQuiet);
// Sentinel (sentinel/): reads his sources by fixed rules and says what needs him.
// It joins the clock below and has no way to send, mark, buy or change anything.
let sentinelNow;
function sentinel() {
  if (sentinelNow) return sentinelNow;
  const mine = async fn => fn((await credentials().load()).values);
  return sentinelNow = require('./sentinel/engine').createSentinel({
    store: require('./sentinel/store').createSentinelStore(app.getPath('userData')),
    notify: note => quiet.gate(note, 'sentinel'),
    busy: () => quiet.active('lockin') || quiet.active('recording'),
    changed: () => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('sentinel:changed'); },
    local: require('./sentinel/sources').local(() => memoryStore()),
    remote: require('./sentinel/sources').remote({ credentials: mine, news: () => loadNews() })
  });
}
ipcMain.handle('sentinel:do', async (e, action, value) => {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  try {
    const s = sentinel();
    switch (action) {
      case 'snapshot': s.setLang(value); return noting(s.snapshot(), (g, r) => g.lines.sentinel(r));
      case 'refresh': await s.refresh(true); return s.snapshot();
      case 'answer': return s.act(String(value?.id || ''), value?.action);
      case 'prefs': { const r = s.setPrefs(value); reminderClock.arm(); return r; }
      case 'calendar': { const ok = s.setCalendar(value); if (ok) privacy().observe('calendar', 'calendar', value.map(x => x?.title).filter(t => typeof t === 'string' && t.trim().split(/\s+/).length > 2)); return { ok }; }
      case 'events': return await eventsNow();
      default: return { ok: false, error: 'refused' };
    }
  } catch { return { ok: false, error: 'unavailable' }; }
});
async function eventsNow() {
  const s=sentinel(),{values}=await credentials().load(),g=s.source('google');
  const state=!values.calendarUrl||!s.prefs().enabled?'off':g.state;
  return {ok:true,rows: state==='ok'||state==='stale'?s.events():null,source:{state,at:g.at||null,skipped:g.skipped||0}};
}
// Google Calendar, read-only (sentinel/ical.js). The address never goes to the window.
ipcMain.handle('gcal:do', async (e, action, value) => {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  try {
    const { values } = await credentials().load();
    if (action === 'status') return { ok: true, connected: !!values.calendarUrl, source: values.calendarUrl ? sentinel().source('google').state : 'off' };
    if (action === 'disconnect') { await credentials().save({ ...values, calendarUrl: '' }); sentinel().forget('google'); return { ok: true, connected: false }; }
    if (action !== 'connect') return { ok: false, error: 'refused' };
    const Cal = require('./sentinel/ical'), url = Cal.checkAddress(value);
    if (!url) return { ok: false, error: 'invalid' };
    const test = await Cal.readCalendar(url, require('./sentinel/sources').span());
    if (!test.ok) return test;
    await credentials().save({ ...(await credentials().load()).values, calendarUrl: url });
    sentinel().forget('google'); void sentinel().refresh();
    return { ok: true, connected: true, count: test.events.length, skipped: test.skipped };
  } catch { return { ok: false, error: 'storage' }; }
});
app.on('before-quit', () => { try { sentinelNow?.close(); } catch {} });
// Once a week, that there are memories to review (executive/weekly.js).
let weeklyJob;
const weeklyReview = () => weeklyJob ||= memoryStore().weekly.job({ waiting: () => memoryStore().ledger.waiting(), notify: note => quiet.gate(note, 'review') });
const reminderClock = require('./reminder-scheduler').createScheduler({
  jobs: [{ next: () => sentinel().next(), tick: () => sentinel().tick() }, { next: () => weeklyReview().next(), tick: () => weeklyReview().tick() }],
  reminders: () => memoryStore().reminders, notify: note => quiet.gate(note, 'reminder'),
  emit: rang => { if (mainWin && !mainWin.isDestroyed()) { noting(rang, g => g.lines.rang(rang)); mainWin.webContents.send('reminder:rang', rang); } }
});
// Only a finished countdown or the test button; both send short plain text.
ipcMain.handle('mac:notify', (e, body, kind) => isOurSender(e) && typeof body === 'string' && body.trim()
  ? { ok: quiet.gate({ title: 'JARVIS', body: body.trim() }, kind) } : { ok: false });
// Export: the user picks the destination in the native dialog; the renderer
// never supplies a path and never receives the exported contents.
ipcMain.handle('mnemosyne:export', async (e, lang) => {
  if (!isOurSender(e)) return {ok:false,error:'refused'};
  try {
    const pt = lang === 'pt';
    const day = require('./memory-backup').dayKey(new Date());
    const pick = await dialog.showSaveDialog(mainWin, {
      title: pt ? 'Exportar memória local' : 'Export local memory',
      message: pt ? 'O arquivo contém dados pessoais sem criptografia. Guarde em local privado.' : 'The file holds personal data, unencrypted. Keep it somewhere private.',
      defaultPath: path.join(app.getPath('documents'), 'jarvis-memoria-' + day + '.json'),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (pick.canceled || !pick.filePath) return {ok:false,error:'cancelled'};
    await fs.writeFile(pick.filePath, JSON.stringify(memoryStore().exportData(), null, 2), { mode: 0o600 });
    return {ok:true,file:path.basename(pick.filePath)};
  } catch { return {ok:false,error:'export-failed'}; }
});
ipcMain.handle('mnemosyne:recover-copy',async(e,name,lang)=>{
 if(!isOurSender(e))return {ok:false,error:'refused'};
 try{
  const store=memoryStore(),info=store.dispatch('backup-status');
  if(!info.files?.includes(name))return {ok:false,error:'invalid'};
  const pt=lang==='pt',pick=await dialog.showSaveDialog(mainWin,{
   title:pt?'Preparar cópia para recuperação':'Prepare recovery copy',
   message:pt?'Cópia SQLite sem criptografia. Escolha um novo arquivo privado. A memória em uso não será alterada.':'Unencrypted SQLite copy. Choose a new private file. The active memory will not change.',
   defaultPath:path.join(app.getPath('documents'),'jarvis-recovery-'+name.slice(7,17)+'.sqlite'),
   filters:[{name:'SQLite',extensions:['sqlite']}]
  });
  if(pick.canceled||!pick.filePath)return {ok:false,error:'cancelled'};
  return store.recoverCopy(name,pick.filePath);
 }catch{return {ok:false,error:'recovery-failed'};}
});
app.on('before-quit',()=>{try{mnemonicStore?.close();}catch{}});
ipcMain.handle('vault:appendJournal', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { vaultPath, dateISO, entry } = payload || {};
  const to = await vaultForWriting(vaultPath); if (to.error) return { ok: false, error: to.error };
  return appendDailyNote({
    vaultPath: to.root, dateISO, subdirParts: ['Memory', 'journal'],
    header: '# ' + dateISO + '\n',
    entry: typeof entry === 'string' ? redactSecrets(entry) : entry
  });
});

function filed(r) { return r?.ok && typeof r.file === 'string' ? noting(r, g => g.written(r.file)) : r; }
ipcMain.handle('vault:appendInbox', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { vaultPath, dateISO, entry } = payload || {};
  const to = await vaultForWriting(vaultPath); if (to.error) return { ok: false, error: to.error };
  return appendDailyNote({
    vaultPath: to.root, dateISO, subdirParts: ['Inbox'],
    header: '# Inbox ' + dateISO + '\n',
    entry: typeof entry === 'string' ? redactSecrets(entry) : entry,
    entryPattern: /^\n- (?:\d{2}:\d{2} )?[^\n\r\0]{1,2100}\n$/
  }).then(filed);
});

// Conversation summaries (v0.18): older chat turns summarised
// locally into Memory/conversations/YYYY-MM-DD.md, same hardened
// append-only writer, fixed subfolder, redacted in main too.
ipcMain.handle('vault:appendConversation', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { vaultPath, dateISO, entry } = payload || {};
  const to = await vaultForWriting(vaultPath); if (to.error) return { ok: false, error: to.error };
  return appendDailyNote({
    vaultPath: to.root, dateISO, subdirParts: ['Memory', 'conversations'],
    header: '# Conversations ' + dateISO + '\n',
    entry: typeof entry === 'string' ? redactSecrets(entry) : entry
  });
});

// Agent dispatch (v0.25): fixed vault files only (tasks queue,
// agents reports, work products) via appendVaultNote; redacted here.
ipcMain.handle('vault:appendNote', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { vaultPath, kind, agent, dateISO, entry } = payload || {};
  const to = await vaultForWriting(vaultPath); if (to.error) return { ok: false, error: to.error };
  return appendVaultNote({ vaultPath: to.root, kind, agent, dateISO,
    entry: typeof entry === 'string' ? redactSecrets(entry) : entry }).then(filed);
});

// The picture for the humanoid mode: one PNG that he picks, copied into the
// app's own folder. It is never part of the repository and never leaves the Mac.
const figurePath = () => path.join(app.getPath('userData'), 'figure.png');
const { LIMIT: FIGURE_LIMIT, valid: isPng, decoded: decodeFigure } = require('./figure-file.js');
const figureUrl = b => 'data:image/png;base64,' + b.toString('base64');
ipcMain.handle('figure:choose', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const r = await dialog.showOpenDialog({ properties: ['openFile'], title: 'Choose the humanoid file', filters: [{ name: 'PNG', extensions: ['png'] }] });
  if (r.canceled || !r.filePaths.length) return { ok: false, cancelled: true };
  try {
    if ((await fs.stat(r.filePaths[0])).size > FIGURE_LIMIT) return { ok: false, error: 'too large' };
    const bytes = await fs.readFile(r.filePaths[0]);
    // Three equal parts side by side: width and height are in the PNG's first bytes.
    if (!isPng(bytes)) return { ok: false, error: 'not a figure' };
    if (!decodeFigure(bytes, nativeImage)) return { ok: false, error: 'unreadable PNG' };
    // Never truncate the figure already on disk: a failed import keeps it.
    const tempDir = await fs.mkdtemp(path.join(app.getPath('userData'), '.figure-'));
    try {
      const temp = path.join(tempDir, 'figure.png');
      await fs.writeFile(temp, bytes, { mode: 0o600 });
      await fs.rename(temp, figurePath());
    } finally { await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {}); }
    return { ok: true, url: figureUrl(bytes) };
  } catch { return { ok: false, error: 'unreadable' }; }
});
ipcMain.handle('figure:read', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  let exists = false;
  try {
    const stat = await fs.stat(figurePath()); exists = true;
    if (stat.size > FIGURE_LIMIT) return { ok: false, exists, error: 'too large' };
    const bytes = await fs.readFile(figurePath());
    return isPng(bytes) && decodeFigure(bytes, nativeImage) ? { ok: true, exists, url: figureUrl(bytes) } : { ok: false, exists, error: 'not a figure' };
  } catch { return { ok: false, exists, error: exists ? 'unreadable' : 'missing' }; }
});
ipcMain.handle('figure:forget', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  try { await fs.rm(figurePath(), { force: true }); return { ok: true }; }
  catch { return { ok: false, error: 'could not remove file' }; }
});

let pickedVideoPath = null;
ipcMain.handle('editor:pickVideo', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const r = await dialog.showOpenDialog({
    properties: ['openFile'], title: 'Choose the video for Editor',
    filters: [{ name: 'Video', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv'] }] });
  if (r.canceled || !r.filePaths.length) return { ok: false, cancelled: true };
  pickedVideoPath = r.filePaths[0];
  noting(null, g => g.pickedVideo({ name: path.basename(pickedVideoPath) }));
  let size = null;
  try { size = (await fs.stat(pickedVideoPath)).size; } catch { size = null; }
  return { ok: true, name: path.basename(pickedVideoPath), size };
});
ipcMain.handle('editor:probe', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { execFile: ef } = require('child_process');
  const run = (cmd, args) => new Promise(res => ef(cmd, args,
    { timeout: 15000, maxBuffer: 1e6 }, (err, stdout, stderr) =>
      res({ ok: !err, out: String(stdout || '') + String(stderr || '') })));
  const ff = await run('ffmpeg', ['-version']);
  let duration = null;
  if (pickedVideoPath) {
    const pr = await run('ffprobe', ['-v', 'error', '-show_entries',
      'format=duration', '-of', 'csv=p=0', pickedVideoPath]);
    const d = parseFloat(pr.out);
    if (pr.ok && Number.isFinite(d)) duration = Math.round(d);
  }
  return noting({ ok: true, ffmpeg: ff.ok,
    ffmpegVersion: ff.ok ? ff.out.split('\n')[0].slice(0, 80) : null,
    video: pickedVideoPath ? path.basename(pickedVideoPath) : null, duration },
    (g, r) => { if (r.video) g.pickedVideo({ name: r.video, duration, ffmpeg: r.ffmpeg, version: r.ffmpegVersion }); });
});

// The video editor (video/). The window sends choices, never paths: every file
// and folder comes from a dialog opened here.
let videoEditor = null;
const video = () => videoEditor ||= require('./video/editor').createEditor({
  dataDir: path.join(app.getPath('userData'), 'video'), outDir: path.join(app.getPath('videos'), 'JARVIS'),
  tell: event => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('video:event', event); }
});
app.on('before-quit', () => videoEditor?.cancel());
ipcMain.handle('video:do', async (e, action, data) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const v = video(), d = data && typeof data === 'object' ? data : {};
  const pick = async (title, name, extensions) => {
    const r = await dialog.showOpenDialog(mainWin, { title, properties: [extensions ? 'openFile' : 'openDirectory'], ...(extensions ? { filters: [{ name, extensions }] } : {}) });
    return r.canceled ? null : r.filePaths[0] || null;
  };
  const chosen = async (file, use) => file ? use(file) : { ok: false, error: 'dismissed' };
  const films = ['mp4', 'mov', 'm4v', 'webm', 'mkv'], stills = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'];
  try {
    switch (action) {
      case 'status': return v.status();
      case 'install': return await v.install();
      case 'cancel': return v.cancel();
      case 'start': return await chosen(await pick('Choose the video to edit', 'Video', films), f => v.start(f, typeof d.script === 'string' ? d.script : ''));
      case 'edit': return v.edit(d);
      case 'asset': return await chosen(await pick('Choose the B-roll', 'Video or picture', [...films, ...stills]), f => v.setAsset(d.cue, f));
      case 'folder': return await chosen(await pick('Choose the folder with your B-roll'), f => v.setFolder(f));
      case 'music': return await chosen(await pick('Choose the music', 'Music', ['mp3', 'm4a', 'wav', 'aac', 'ogg', 'oga', 'flac', 'opus']), f => v.setMusic(f));
      case 'search': { const no = await outside(g => g.webSearch(String(d.query || '').slice(0, 300))); if (no) return { ok: false, error: no.error, detail: no.detail }; return await v.search(d.kind === 'audio' ? 'audio' : 'image', d.query); }
      case 'choose': return await v.choose(d.n, d.cue);
      case 'preview': return await v.preview(d.t);
      case 'export': return await v.exportVideo();
      case 'cover': return await v.nextCover();
      case 'play': case 'reveal': {
        const dir = v.outputDir(); if (!dir) return { ok: false, error: 'none' };
        const file = path.join(dir, 'video.mp4');
        if (action === 'reveal') { electronShell.showItemInFolder(file); return { ok: true }; }
        const err = await electronShell.openPath(file); return err ? { ok: false, error: 'failed', detail: err } : { ok: true };
      }
      default: return { ok: false, error: 'invalid' };
    }
  } catch (err) { return { ok: false, error: 'failed', detail: String((err && err.message) || err).slice(0, 300) }; }
});

ipcMain.handle('vault:appendBriefingTask', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { vaultPath, entry } = payload || {};
  const to = await vaultForWriting(vaultPath); if (to.error) return { ok: false, error: to.error };
  return appendBriefingTask({
    vaultPath: to.root,
    entry: typeof entry === 'string' ? redactSecrets(entry) : entry
  });
});

// Vault info for "system check": path exists? git repo? sync remote?
// Only the remote's repo name is returned — never the full URL, which
// could carry a username or embedded credentials.
ipcMain.handle('vault:info', async (e, vaultPath) => {
  if (!isOurSender(e)) return { ok:false, error:'Refused' };
  try { return await inspectVault(vaultPath, undefined, localProfile.memoryRemote); }
  catch { return { ok:false, verifiedRemote:false, verificationIssue:'check-failed' }; }
});

// Shared-memory bridge: sync vault <-> private jarvis-memory repo (sync.js)
const { syncVault, inspectVault } = require('./sync');
ipcMain.handle('vault:sync', async (_e, vaultPath) => {
  try {
    const root = isOurSender(_e) && await vaultRoot(vaultPath); if (!root) return { ok: false, error: 'Refused' };
    const technical = await syncCortex().catch(() => ({ ok: false }));
    return { ...await syncVault(root, undefined, undefined, localProfile.memoryRemote), cortex: technical ? technical.ok : null };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});

// ---------- Cortex: the one door to his memory (cortex/) ----------
// What goes from the notes and the local database to an AI model is chosen here,
// by who asks. The technical vault is optional and must be a clone of the private
// jarvis-cortex repository named in the local profile.
const records = require('./cortex/records');
let cortexChecked = null;
async function cortexRoot() {
  if (!localProfile.cortexPath) return null;
  cortexChecked ||= inspectVault(localProfile.cortexPath, undefined, localProfile.cortexRemote, 'jarvis-cortex').then(r => r.verifiedRemote, () => false);
  if (await cortexChecked) return localProfile.cortexPath;
  cortexChecked = null; return null;
}
async function syncCortex() { const root = await cortexRoot(); return root && await require('./cortex/privacy').hiddenFromStrangers(localProfile.cortexRemote) ? syncVault(root, undefined, undefined, localProfile.cortexRemote, 'jarvis-cortex') : null; }
// His decisions (cortex/decisions.js). Each operation brings its own vault, checked above;
// the window never chooses a file or a record's fields.
const cardTerms = () => {
  const s = memoryStore(), c = s.dispatch('company-get'), a = s.dispatch('about-get');
  return [...(c.items || []).map(i => i.text), ...Object.values(c.settings?.business || {}).flatMap(v => String(v || '').split(/\n+/)), ...(a.about ? [...a.about.training, ...a.about.notes] : [])];
};
const decisions = createDecisions({
  technical: cortexRoot, redact: redactSecrets, terms: cardTerms,
  known: () => { try { return memoryStore().dispatch('list').rows.map(r => r.text); } catch { return []; } },
  sent: syncCortex, writing: () => memoryWriting,
  confirm: async plan => {
    const o = mainWin && !mainWin.isDestroyed() && !quiet.active('recording') && describe(plan, plan.lang === 'pt');
    return !!o && (await dialog.showMessageBox(mainWin, o)).response === 1 && memoryWriting && !quiet.active('recording');
  }
});
const { describe, describeMemory } = require('./cortex/confirm');
// Each change spends its own key or click. For a decision said aloud it may be up to two minutes
// old: time to press Talk, speak and be transcribed. The microphone never stands for one.
const presence = createPresence({ talk: 120000 });
// The same for his notes: a click on something opens one note, a key or a click makes one search.
// By voice it is still one search for each, up to two minutes later.
const noteClicked = createPresence({ typed: 5000 }), noteTyped = createPresence({ talk: 120000 });
// Reading needs our window. Whatever changes a decision also needs a person at the Mac.
ipcMain.handle('decisions:do', async (e, action, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  const p = payload && typeof payload === 'object' ? payload : {};
  return noting(await decide(e, action, payload), (g, r) => { if (r && (p.voice === true || action === 'list' && p.speak === true)) g.lines.decided(action, p, r); });
});
async function decide(e, action, payload) {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  if (quiet.active('recording')) return { ok: false, error: 'recording' };
  const p = payload && typeof payload === 'object' ? payload : {};
  const change = ['say', 'settle', 'settle-all', 'withdraw', 'import'].includes(action);
  if (change && !memoryWriting) return { ok: false, error: 'off' };
  if (change && !presence.take(p.voice === true && ['say', 'settle'].includes(action))) return { ok: false, error: 'person' };
  try {
    // No path: only the technical vault. A path that is wrong or refused: nothing at all.
    const vault = p.vaultPath ? await vaultRoot(p.vaultPath) : null;
    if (p.vaultPath && !vault) return { ok: false, error: 'vault' };
    const op = { vault, lang: p.lang === 'pt' ? 'pt' : 'en' }; // the language of the question
    switch (action) {
      case 'list': return await decisions.list({ space: p.space, area: p.area, state: p.state, query: typeof p.query === 'string' ? p.query : '', ...op });
      case 'history': return await decisions.history({ id: p.id, ...op });
      case 'say': return await decisions.say({ text: p.text, voice: p.voice === true, ...op });
      case 'settle': return await decisions.settle({ id: p.id, choice: p.choice, text: p.text, against: p.against, ...op });
      case 'settle-all': return await decisions.settleAll({ ids: p.ids, ...op });
      case 'withdraw': return await decisions.withdraw({ id: p.id, ...op });
      case 'import': {
        if (!vault) return { ok: false, error: 'missing' };
        const pick = await dialog.showOpenDialog(mainWin, { properties: ['openFile'], title: 'Choose the file with your decisions', filters: [{ name: 'Markdown', extensions: ['md', 'txt'] }] });
        if (pick.canceled || !pick.filePaths.length) return { ok: false, error: 'cancelled' };
        if ((await fs.stat(pick.filePaths[0])).size > 400000) return { ok: false, error: 'limit' };
        return memoryWriting ? await decisions.bring({ text: await fs.readFile(pick.filePaths[0], 'utf8'), ...op }) : { ok: false, error: 'off' };
      }
      default: return { ok: false, error: 'invalid' };
    }
  } catch { return { ok: false, error: 'unavailable' }; }
}
// The Executive Intelligence screen: weekly review, versions and bin (executive/index.js).
const executive = require('./executive').createExecutive({
  store: memoryStore, presence, writing: () => memoryWriting, recording: () => quiet.active('recording'), rearm: () => reminderClock.arm(),
  // Which vaults count is known here, not in the window (executive/scope.js).
  decisions: require('./executive/scope').createReach({ resolve: vaultRoot, scope: () => vaultAccess().scope(), list: o => decisions.list(o), technical: () => !!localProfile.cortexPath, personal: () => !!localProfile.memoryRemote }),
  vaults: { vaults: () => vaultAccess().vaults(), forget: (id, revision) => vaultAccess().forget(id, revision) },
  confirm: async plan => {
    const pages = describeMemory(plan, plan.lang === 'pt');
    if (!pages) return false;
    // Every page needs its own yes. A recording that starts meanwhile closes the question.
    for (const page of pages) if (!mainWin || mainWin.isDestroyed() || quiet.active('recording') || (await dialog.showMessageBox(mainWin, page)).response !== 1) return false;
    return true;
  }
});
ipcMain.handle('executive:review', (e, payload) => isOurSender(e) ? executive.review(payload) : { ok: false, error: 'refused' });
ipcMain.handle('executive:memory', (e, action, payload) => isOurSender(e) ? executive.memory(action, payload) : { ok: false, error: 'refused' });
const gate = require('./cortex/gate').createGate({
  identify: createIdentity({
    core: () => memoryStore().dispatch('core-list'),
    paused: () => memoryStore().dispatch('company-get').settings?.paused === true
  }),
  decisions,
  readPersonal: readVault, // cortex:context hands over the checked path
  readTechnical: async () => { const root = await cortexRoot(); return root ? readVault(root) : null; },
  local: ({ query, aboutOnly }) => {
    const ask = (action, payload) => { try { const r = memoryStore().dispatch(action, payload); return r.ok ? r.notes : []; } catch { return []; } };
    return [...(aboutOnly ? [] : [...ask('retrieve', { query, maxChars: 2400 }), ...ask('strategy-context', { query })]), ...ask('about-context')];
  },
  recording: () => quiet.active('recording')
});
// The records of his decisions go to the window only through decisions:do.
const notes = require('./notes').createNotes({
  resolve: vaultRoot, read: readVault, hidden: looksLike, recording: () => quiet.active('recording'),
  clicked: () => noteClicked.take(false), typed: voice => noteTyped.take(voice), others: () => gate.log()
});
for (const what of ['map', 'open', 'search', 'view', 'log'])
  ipcMain.handle('notes:' + what, async (e, payload) => {
    if (!isOurSender(e)) return { ok: false, error: 'refused' };
    const r = await notes[what](payload);
    if (what === 'search' && payload?.recall === true && Array.isArray(r?.rows)) {
      // What was recalled here is recognised if the window asks for it to be read aloud.
      const S = require('./renderer/sharing');
      for (const n of r.rows) privacy().remember(n.excerpt || n.snippet || '', S.forRecall({ rows: [n] }, null, false), false);
    }
    if (what === 'search' && payload?.recall === true) noting(r, g => g.lines.recalledThere(payload.query, r));
    if (what === 'view') noting(r, g => g.viewed(payload?.purpose, payload?.vaultPath, r));
    return r;
  });
ipcMain.handle('cortex:context', async (e, request) => {
  if (!isOurSender(e)) return { ok: false, error: 'refused', notes: [] };
  try {
    const vaultPath = request?.vaultPath ? await vaultRoot(request.vaultPath) || '' : '', r = await gate.context({ ...request, vaultPath });
    // A decision about health or training also needs the health permission, however it is worded.
    const bodily = new Set();
    if (r?.notes?.some(n => n.kind === 'decision')) for (const d of (await decisions.list({ space: 'personal', vault: vaultPath || undefined })).rows) if (['health', 'training'].includes(d.area)) bodily.add(d.id);
    return providers().context(request, r, bodily);
  } catch { return { ok: false, error: 'unavailable', notes: [] }; }
});
ipcMain.handle('cortex:status', async (e, vaultPath) => {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  try { return await gate.status(vaultPath ? await vaultRoot(vaultPath) : null); } catch { return { ok: false, error: 'unavailable' }; }
});
// A handoff he dictated for the engineers. It is written as his own words.
ipcMain.handle('cortex:handoff', async (e, text) => {
  if (!isOurSender(e)) return { ok: false, error: 'refused' };
  if (quiet.active('recording')) return { ok: false, error: 'recording' };
  if (!memoryWriting) return { ok: false, error: 'off' };
  try {
    const root = await cortexRoot(); if (!root) return { ok: false, error: 'missing' };
    const said = String(text || '').trim(), terms = cardTerms();
    const done = await records.write(root, { type: 'handoffs', author: 'leonardo', state: 'approved', origin: 'said to JARVIS', title: said.split(/\n|(?<=[.!?])\s/)[0].slice(0, 100), text: said }, { redact: redactSecrets, terms });
    if (!done.ok) return done;
    const sent = await syncCortex().catch(() => null); noting(done, g => g.lines.handoff(done.id)); return { ...done, sent: !!sent?.ok };
  } catch { return { ok: false, error: 'unavailable' }; }
});

// ---------- Jarvis hands: Mac actions with approval gates ----------
const { shell } = require('electron');
const { execFile } = require('child_process');
const os = require('os');
const hands = require('./hands');
const run = (cmd, args) => new Promise(res => execFile(cmd, args, { timeout: 60000, maxBuffer: 4e6 },
  (err, stdout) => res({ ok: !err, out: String(stdout || '') })));

ipcMain.handle('hands:systemInfo', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const [sw, df] = await Promise.all([run('/usr/bin/sw_vers', []), run('/bin/df', ['-k', '/'])]);
  return noting({ ok: true, macos: hands.parseSwVers(sw.out), chip: os.cpus()[0]?.model || os.arch(),
    ramGB: Math.round(os.totalmem() / 1073741824), disk: hands.parseDf(df.out), user: os.userInfo().username }, (g, r) => { g.machine('sys', r); for (const l of ['en', 'pt']) g.written(floating.systemHealthCheck(r, l).detail); });
});
ipcMain.handle('hands:listApps', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const apps = [];
  for (const dir of hands.APP_DIRS()) {
    let names = []; try { names = (await fs.readdir(dir)).filter(n => n.endsWith('.app')).slice(0, 300); } catch {}
    for (const n of names) {
      const p = path.join(dir, n);
      const d = await run('/usr/bin/du', ['-sk', p]);
      const parsed = hands.parseDu(d.out);
      apps.push({ name: n.replace(/\.app$/, ''), path: p, sizeKB: parsed[0]?.sizeKB || 0,
        trashable: hands.isTrashableApp(p) });
    }
  }
  return { ok: true, apps: apps.sort((a, b) => b.sizeKB - a.sizeKB) };
});
ipcMain.handle('hands:largeFiles', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const home = os.homedir();
  const r = await run('/usr/bin/du', ['-sk', ...['Downloads','Documents','Desktop','Movies','Library/Caches'].map(d => path.join(home, d))]);
  return noting({ ok: true, items: hands.parseDu(r.out) }, (g, x) => g.machine('large', x.items));
});
ipcMain.handle('hands:loginItems', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const r = await run('/usr/bin/osascript', ['-e', 'tell application "System Events" to get the name of every login item']);
  return noting({ ok: r.ok, items: hands.parseLoginItems(r.out) }, (g, x) => g.machine('login', x.items));
});
ipcMain.handle('hands:caches', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const root = path.join(os.homedir(), 'Library', 'Caches');
  let names = []; try { names = (await fs.readdir(root)).slice(0, 200); } catch {}
  const items = [];
  for (const n of names) { const p = path.join(root, n);
    const d = await run('/usr/bin/du', ['-sk', p]); const parsed = hands.parseDu(d.out);
    if (parsed[0]?.sizeKB > 10240) items.push({ name: n, path: p, sizeKB: parsed[0].sizeKB }); }
  return { ok: true, items: items.sort((a, b) => b.sizeKB - a.sizeKB).slice(0, 20) };
});
// v0.22 safe hands: the renderer intent parser is never trusted.
// URLs are re-validated here (https only, no embedded credentials,
// no loopback/private hosts), apps must be exactly on the
// allowlist, paths must resolve inside the vault/home with no
// symlink escape, and volume is a fixed osascript template built
// from a validated integer. execFile argv only, never a shell.
const intentsMain = require('./renderer/intents');
ipcMain.handle('hands:openUrl', async (e, url) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const safe = intentsMain.validateUrl(url);
  if (!safe) return { ok: false, error: 'Only public https URLs' };
  const no = await outside(g => g.link(safe)); if (no) return { ok: false, error: no.detail };
  await shell.openExternal(safe); return { ok: true };
});
ipcMain.handle('hands:openNamedApp', async (e, name) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const candidates = hands.appCandidates(name);
  if (!candidates) return { ok: false, error: 'App not on the allowlist' };
  for (const p of candidates) {
    try { if (!(await fs.stat(p)).isDirectory()) continue; } catch { continue; }
    const err = await shell.openPath(p);
    return err ? { ok: false, error: err } : { ok: true, app: name };
  }
  return { ok: false, error: name + ' is not installed in /Applications' };
});
ipcMain.handle('hands:openContainedPath', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { scope, rel, vaultPath } = payload || {};
  const root = scope === 'vault' ? await vaultRoot(vaultPath)
    : scope === 'home' ? os.homedir() : null;
  if (!root || typeof root !== 'string')
    return { ok: false, error: scope === 'vault' ? 'No vault connected' : 'Refused' };
  const target = hands.resolveContained(root, typeof rel === 'string' ? rel : '');
  if (!target) return { ok: false, error: 'Path refused' };
  let realRoot, realTarget, stat;
  try {
    realRoot = await fs.realpath(root);
    realTarget = await fs.realpath(target);
    stat = await fs.stat(realTarget);
  } catch { return { ok: false, error: 'Not found: ' + (rel || root) }; }
  // Symlink escape: the real target must stay inside the real root.
  if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep))
    return { ok: false, error: 'Path refused (symlink leaves the vault/home)' };
  // Home scope is narrower still: only the safe document
  // folders. A symlink in Documents pointing at ~/Library or
  // ~/.ssh resolves inside home but must never open.
  if (scope === 'home' &&
      !hands.isInsideSafeHomeFolder(realRoot, realTarget))
    return { ok: false, error: 'Only Documents/Downloads/Desktop/Pictures/Movies/Music can be opened from home' };
  if (stat.isDirectory()) {
    // A .app bundle is a directory on macOS and openPath would
    // launch it — plain folders only, never bundles.
    if (!hands.isOpenableDirectory(realTarget, realTarget === realRoot))
      return { ok: false, error: 'Only plain folders can be opened, never app bundles' };
  } else if (!hands.isOpenableFile(realTarget)) {
    return { ok: false, error: 'Only folders and note/document files can be opened' };
  }
  const err = await shell.openPath(realTarget);
  return err ? { ok: false, error: err } : { ok: true };
});
ipcMain.handle('hands:setVolume', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  if (process.platform !== 'darwin') return { ok: false, error: 'Volume control is macOS only' };
  let level = hands.validVolumeLevel(payload && payload.level);
  if (level === null && payload && (payload.delta === 10 || payload.delta === -10)) {
    const cur = await run('/usr/bin/osascript', ['-e', 'get volume settings']);
    const now = hands.parseCurrentVolume(cur.out);
    if (now === null) return { ok: false, error: 'Could not read the current volume' };
    level = Math.min(100, Math.max(0, now + payload.delta));
  }
  const script = hands.volumeScript(level);
  if (!script) return { ok: false, error: 'Volume must be 0-100' };
  const r = await run('/usr/bin/osascript', ['-e', script]);
  return r.ok ? { ok: true, level } : { ok: false, error: 'osascript refused the volume change' };
});
ipcMain.handle('hands:searchWeb', async (_e, q) => {
  if (!isOurSender(_e)) return { ok: false, error: 'Refused' };
  if (typeof q !== 'string' || !q.trim() || q.length > 200) return { ok: false };
  const no = await outside(g => g.webSearch(q.trim())); if (no) return { ok: false, error: no.detail };
  await shell.openExternal('https://www.google.com/search?q=' + encodeURIComponent(q.trim()));
  return { ok: true };
});
ipcMain.handle('hands:openApp', async (_e, p) => {
  if (!isOurSender(_e)) return { ok: false, error: 'Refused' };
  if (!hands.isInstalledApp(p)) return { ok: false, error: 'Only apps in /Applications can be opened' };
  const err = await shell.openPath(p); return { ok: !err, error: err || undefined };
});
// Destructive: renderer must show exact target + confirmation first.
// Re-validated here; Trash only (recoverable), never permanent delete.
ipcMain.handle('hands:trashApp', async (_e, p) => {
  if (!isOurSender(_e)) return { ok: false, error: 'Refused' };
  if (!hands.isTrashableApp(p)) return { ok: false, error: 'Refused: not a user-installed app in /Applications' };
  try { await shell.trashItem(p); return { ok: true, trashed: p }; }
  catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('hands:trashCache', async (_e, p) => {
  if (!isOurSender(_e)) return { ok: false, error: 'Refused' };
  if (!hands.isTrashableCache(p)) return { ok: false, error: 'Refused: not inside ~/Library/Caches' };
  try { await shell.trashItem(p); return { ok: true, trashed: p }; }
  catch (err) { return { ok: false, error: String(err.message || err) }; }
});


const power = require('./renderer/power');
ipcMain.handle('eyes:capture', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  if (process.platform !== 'darwin')
    return { ok: false, error: 'Screen capture is macOS only in this build' };
  let status = 'unknown';
  try { status = systemPreferences.getMediaAccessStatus('screen'); } catch {}
  if (status === 'denied' || status === 'restricted')
    return { ok: false, permission: status,
      error: 'Screen Recording permission is ' + status + ' for ' +
        (app.isPackaged ? app.getName() : 'Electron') +
        '. System Settings > Privacy & Security > Screen & System Audio Recording: enable it, then quit and reopen Jarvis.' };
  // The card in the window is not proof: this process asks for itself before looking.
  if (!await outside(g => g.mayCapture()).then(a => a === true)) return { ok: false, cancelled: true, error: 'Screen capture not approved.' };
  const primary = screen.getPrimaryDisplay();
  const scale = Math.min(1, 1600 / Math.max(1, primary.bounds.width));
  const thumbSize = {
    width: Math.max(320, Math.round(primary.bounds.width * scale)),
    height: Math.max(200, Math.round(primary.bounds.height * scale))
  };
  let sources;
  try {
    sources = await desktopCapturer.getSources(
      { types: ['screen'], thumbnailSize: thumbSize, fetchWindowIcons: false });
  } catch (err) {
    return { ok: false, permission: status,
      error: 'Screen capture failed (' + String((err && err.message) || err) +
        '). Check Screen Recording permission for ' +
        (app.isPackaged ? app.getName() : 'Electron') + ' in System Settings.' };
  }
  const src = (sources || []).find(x => String(x.display_id) === String(primary.id)) ||
    (sources || [])[0];
  if (!src || !src.thumbnail || src.thumbnail.isEmpty())
    return { ok: false, permission: status,
      error: 'No screen image returned — macOS Screen Recording permission is probably not granted yet for ' +
        (app.isPackaged ? app.getName() : 'Electron') +
        ' (System Settings > Privacy & Security > Screen & System Audio Recording), or the display is asleep.' };
  let img = src.thumbnail;
  const size = img.getSize();
  if (size.width > 1600) img = img.resize({ width: 1600 });
  let buf = img.toPNG(), mediaType = 'image/png';
  if (buf.length > 5500000) { buf = img.toJPEG(80); mediaType = 'image/jpeg'; }
  const imageBase64 = buf.toString('base64');
  try { providers().captured(imageBase64, mediaType); } catch {}
  return { ok: true, permission: status, mediaType, imageBase64,
    width: img.getSize().width, height: img.getSize().height };
});
ipcMain.handle('eyes:openScreenSettings', async (e) => {
  if (!isOurSender(e) || process.platform !== 'darwin') return { ok: false };
  await electronShell.openExternal(
    'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
  return { ok: true };
});
// Clipboard read ONLY behind the renderer's confirm card.
ipcMain.handle('eyes:clipboard', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const text = String(await clipboard.readText() || '');
  try { providers().clipboard(text); } catch {}
  return { ok: true, text: text.slice(0, 20000), truncated: text.length > 20000,
    chars: text.length };
});

// Research fetch: main-only, no keys. Search hits fixed hosts
// (DuckDuckGo HTML, Bing RSS fallback); source pages must pass
// the same public-https validation as openUrl on EVERY redirect
// hop. Size/time/content-type capped; text extracted by the
// pure parser in renderer/power.js. The renderer cannot supply
// a search URL, only a bounded query or one validated page URL.
async function fetchCapped(url, maxBytes, deadline) {
  let current = url;
  for (let hop = 0; hop <= 3; hop++) {
    const safe = intentsMain.validateUrl(current);
    if (!safe) throw new Error('URL refused by safety check');
    const remaining = deadline ? deadline - Date.now() : 10000;
    if (remaining <= 0) throw new Error('Research timed out');
    const res = await fetch(safe, {
      redirect: 'manual',
      signal: AbortSignal.timeout(Math.min(10000, remaining)),
      headers: { 'User-Agent': 'Jarvis/0.24 (personal desktop app; research reader)',
        'Accept': 'text/html,application/xhtml+xml,text/plain,application/rss+xml,application/xml' }
    });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Redirect without location');
      current = new URL(loc, safe).href;
      continue;
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const type = String(res.headers.get('content-type') || '').toLowerCase();
    if (type && !/^(text\/|application\/(xhtml\+xml|xml|rss\+xml|atom\+xml)\b)/.test(type))
      throw new Error('Not a readable page (' + type.split(';')[0] + ')');
    const declared = Number(res.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > maxBytes * 2)
      throw new Error('Page too large');
    const reader = res.body && res.body.getReader ? res.body.getReader() : null;
    if (!reader) return { url: safe, text: (await res.text()).slice(0, maxBytes) };
    const chunks = []; let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (total + value.length > maxBytes) {
        // Keep the capped prefix (a single huge chunk must not
        // yield an empty page), then stop reading.
        chunks.push(Buffer.from(value.subarray(0, maxBytes - total)));
        try { await reader.cancel(); } catch {}
        break;
      }
      total += value.length;
      chunks.push(Buffer.from(value));
    }
    return { url: safe, text: Buffer.concat(chunks).toString('utf8') };
  }
  throw new Error('Too many redirects');
}
ipcMain.handle('research:fetch', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused', sources: [] };
  const query = payload && typeof payload.query === 'string'
    ? payload.query.trim().slice(0, 300) : '';
  if (query.length < 2) return { ok: false, error: 'Query too short', sources: [] };
  const mission = typeof payload.mission === 'string' ? payload.mission.slice(0, 80) : '';
  const no = await outside(g => g.webSearch(query, mission));
  if (no) { if (mission) { try { providers().missionSearch(mission, query, []); } catch {} } return { ok: false, error: no.detail, refused: no.error, sources: [] }; }
  return noting(seenOutside(await searchOutside(query)), (g, r) => {
    if (mission) g.missionSearch(mission, query, r.ok ? r.sources : []);
    else if (r.ok) g.searched(query, r.sources);
  });
});
// Public text read here: quoting it back is not a leak.
function seenOutside(r) {
  try { const g = providers(), rows = r.sources || [r]; g.publicSeen(rows.flatMap(s => [s.title, s.text, s.page, s.about, s.speech])); rows.forEach(s => g.linkSeen(s.url)); } catch {}
  return r;
}
async function searchOutside(query) {
  let results = [], engine = 'DuckDuckGo';
  const deadline = Date.now() + 60000; // whole research, not per hop
  try {
    const ddg = await fetchCapped(
      'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query), 800000, deadline);
    results = power.parseDuckResults(ddg.text);
  } catch { results = []; }
  if (!results.length) {
    engine = 'Bing';
    try {
      const bing = await fetchCapped(
        'https://www.bing.com/search?format=rss&q=' + encodeURIComponent(query), 800000, deadline);
      results = power.parseBingRss(bing.text);
    } catch { results = []; }
  }
  if (!results.length)
    return { ok: false, engine, sources: [],
      error: 'No search results returned (search engines may be blocking this Mac right now)' };
  const sources = [];
  for (const r of results.slice(0, 4)) {
    try {
      const page = await fetchCapped(r.url, 900000, deadline);
      const ex = power.extractPage(page.text, page.url);
      if (ex && ex.text && ex.text.length >= 120)
        sources.push({ title: ex.title || r.title, url: page.url,
          snippet: r.snippet || '', text: ex.text.slice(0, 6000) });
    } catch { /* one dead source never sinks the research */ }
  }
  if (!sources.length) {
    // Snippets only is still real, cited evidence — labelled so.
    return { ok: true, engine, snippetOnly: true,
      sources: results.slice(0, 4).map(r => ({ title: r.title, url: r.url,
        snippet: r.snippet || '', text: r.snippet || '' })) };
  }
  return { ok: true, engine, snippetOnly: false, sources };
}
// A reference link for Argos: the public page and, on YouTube, its captions. No
// video is downloaded and no login is used.
ipcMain.handle('reference:read', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const Reference = require('./renderer/reference'), url = intentsMain.validateUrl(payload && payload.url);
  if (!url) return { ok: false, error: 'link' };
  if (await outside(g => g.link(url))) return { ok: false, error: 'link' };
  const found = { ok: true, source: 'link', url, site: Reference.siteOf(url) }, deadline = Date.now() + 25000;
  try {
    const page = await fetchCapped(Reference.pageOf(url), 3000000, deadline), read = Reference.fromPage(page.text, url);
    Object.assign(found, { title: read.title, author: read.author, about: read.about, seconds: read.seconds, page: read.page });
    if (read.captions) {
      const speech = Reference.readCaptions((await fetchCapped(read.captions, 900000, deadline)).text);
      if (speech) Object.assign(found, { speech, heard: 'captions' });
    }
  } catch { found.unreached = !found.title && !found.about; /* what was read so far is reported as it is */ }
  try { providers().video(url, found.seconds); } catch {}
  return seenOutside(found);
});
ipcMain.handle('research:page', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const url = intentsMain.validateUrl(payload && payload.url);
  if (!url) return { ok: false, error: 'Only public https URLs' };
  const no = await outside(g => g.link(url)); if (no) return { ok: false, error: no.detail };
  try {
    const page = await fetchCapped(url, 900000, Date.now() + 25000);
    const ex = power.extractPage(page.text, page.url);
    if (!ex || !ex.text || ex.text.length < 40)
      return { ok: false, error: 'No readable text on that page (it may need JavaScript or a login)' };
    return noting(seenOutside({ ok: true, title: ex.title, url: page.url, text: ex.text.slice(0, 12000), images: power.extractImages(page.text, page.url) }), (g, r) => g.page(url, r));
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
});

// Files find (Spotlight): argv only, sanitised query, results
// shaped/filtered by power.js (home docs folders, safe types).
ipcMain.handle('hands:findFiles', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused', files: [] };
  if (process.platform !== 'darwin')
    return { ok: false, error: 'Spotlight file search is macOS only', files: [] };
  const q = power.sanitizeFileQuery(payload && payload.query);
  if (!q || q.length < 2)
    return { ok: false, error: 'Query refused', files: [] };
  const r = await new Promise(res => execFile('/usr/bin/mdfind',
    ['-onlyin', os.homedir(), q],
    { timeout: 15000, maxBuffer: 1000000 },
    (err, stdout) => res({ ok: !err, out: String(stdout || '') })));
  if (!r.ok && !r.out.trim())
    return { ok: false, error: 'Spotlight search failed', files: [] };
  const files = power.shapeFileResults(r.out.split('\n'), os.homedir());
  if (files.length) noting(files, g => { g.delivered(files[0].name, ['memories']); for (const f of files.slice(0, 10)) g.delivered(f.rel, ['memories']); });
  return { ok: true, files, query: q };
});
ipcMain.handle('hands:media', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  if (process.platform !== 'darwin') return { ok: false, error: 'macOS only' };
  const script = power.mediaScript(payload && payload.action);
  if (!script) return { ok: false, error: 'Media action not on the allowlist' };
  const r = await run('/usr/bin/osascript', ['-e', script]);
  return r.ok && String(r.out).trim() === 'true'
    ? { ok: true, action: payload.action }
    : { ok: false, error: 'No Spotify/Music playback to control, or macOS refused' };
});
ipcMain.handle('hands:lock', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  if (process.platform !== 'darwin') return { ok: false, error: 'macOS only' };
  const r = await run('/usr/bin/osascript', ['-e', power.lockScript()]);
  return r.ok ? { ok: true } : { ok: false, error: 'macOS refused the lock command' };
});
