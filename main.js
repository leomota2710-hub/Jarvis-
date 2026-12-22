const { app, BrowserWindow, ipcMain, dialog, session, screen, systemPreferences, shell: electronShell } = require('electron');
const path = require('path');
const fs = require('fs/promises');

// Floating mini mode state (renderer/floating.js holds the pure
// geometry): the full-size bounds are remembered so expanding
// returns Leo exactly where he was.
let mainWin = null, miniMode = false, fullBounds = null;
let fullWasMaximized = false, fullWasFullScreen = false;
const floating = require('./renderer/floating');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 640,
    backgroundColor: '#000000', title: 'Jarvis',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  // The renderer is a local file with API keys in local storage: it
  // must never navigate away or open windows. External links go
  // through the explicit, approval-gated hands IPC instead.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWin = win; miniMode = false; fullBounds = null;
  fullWasMaximized = false; fullWasFullScreen = false;
  win.on('closed', () => { if (mainWin === win) mainWin = null; });
}

// ---------- Floating mini mode ----------
// Compact always-on-top orb Leo can drag anywhere (CSS app-region
// in the renderer); expanding restores the saved full bounds and
// drops always-on-top. Boolean payload only; no other window
// control is exposed to the renderer.
ipcMain.handle('window:setMini', async (e, on) => {
  // Only our own window may move itself; boolean payload only.
  if (typeof on !== 'boolean' || !mainWin || mainWin.isDestroyed() ||
      !e || e.sender !== mainWin.webContents)
    return { ok: false, mini: miniMode };
  if (on === miniMode) return { ok: true, mini: miniMode };
  if (on) {
    // Normal bounds, not fullscreen/maximized bounds, so expanding
    // restores the exact window Leo had (state flags included).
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
  // Audio only: Jarvis never needs the camera. If a request asks for
  // video, deny it even from our own renderer.
  const audioOnly = (details) => {
    const types = details && details.mediaTypes;
    return !Array.isArray(types) || (types.includes('audio') && !types.includes('video'));
  };
  ses.setPermissionRequestHandler((_wc, permission, callback, details) => {
    callback(permission === 'media' && audioOnly(details) &&
      isOurRenderer(details && details.requestingUrl));
  });
  ses.setPermissionCheckHandler((_wc, permission, requestingOrigin, details) =>
    permission === 'media' && audioOnly(details) && isOurRenderer(requestingOrigin));
}
function micStatus() {
  if (process.platform !== 'darwin') return 'granted';
  try { return systemPreferences.getMediaAccessStatus('microphone'); }
  catch { return 'unknown'; }
}
// Renderer calls this on Talk click (lazy: prompt appears where Leo
// clicked, never at launch, macOS only ever asks once).
ipcMain.handle('mic:request', async () => {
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
ipcMain.handle('mic:status', async () => ({
  status: micStatus(),
  appName: app.isPackaged ? app.getName() : 'Electron',
  version: app.getVersion()
}));
ipcMain.handle('mic:openSettings', async () => {
  if (process.platform !== 'darwin') return { ok: false };
  await electronShell.openExternal(
    'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone');
  return { ok: true };
});

// ---------- Optional local voice provider (e.g. VoiceStudio) ----------
// Classic TTS only; default off in Settings. The request runs here
// in main, not the renderer: the renderer's CSP stays locked to the
// three brain APIs (no broad http: allowance for LAN addresses) and
// a local server without CORS headers still works. The shared
// validator (renderer/localvoice.js) re-checks the URL here, so a
// hand-edited settings blob can never point Jarvis at a public
// host. No API key is accepted or forwarded — local voice is
// unauthenticated on Leo's private network by design.
const localVoice = require('./renderer/localvoice');
ipcMain.handle('localVoice:tts', async (_e, payload) => {
  try {
    const { baseUrl, voice, text } = payload || {};
    if (typeof text !== 'string' || !text.trim() || text.length > 4000)
      return { ok: false, error: 'Invalid local voice text' };
    const r = await localVoice.synthesizeLocalSpeech({
      text, baseUrl, voice: typeof voice === 'string' ? voice : '' });
    return { ok: true, provider: 'local', contentType: r.contentType,
      audioBase64: Buffer.from(r.audio).toString('base64') };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err),
      status: err && err.status ? err.status : null };
  }
});
ipcMain.handle('localVoice:probe', async (_e, payload) => {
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
// NEWS_FEEDS allowlist in renderer/rail.js (BBC World/Business/
// Technology + G1 Brasil + NYT World). The renderer cannot
// supply a URL, so
// this can never become a general fetch proxy; the renderer CSP
// stays locked to the brain APIs + Open-Meteo. Each feed is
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
      !feed.hosts.some(h => { try {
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
ipcMain.handle('rail:news', async (e) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused', items: [] };
  const settled = await Promise.allSettled(rail.NEWS_FEEDS.map(fetchFeed));
  const lists = [], failed = [];
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value.length) lists.push(r.value);
    else failed.push(rail.NEWS_FEEDS[i].source);
  });
  const items = rail.mergeHeadlines(lists);
  return { ok: items.length > 0, items, failed, fetchedAt: Date.now(),
    error: items.length ? null : 'No headlines returned' };
});

app.whenReady().then(() => { configureMediaPermissions(); createWindow(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

// Obsidian vault: pick a folder
ipcMain.handle('vault:pick', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openDirectory'], title: 'Choose your Obsidian vault folder' });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
});

// Read markdown notes (bounded: max 200 files, 20k chars each) for context search
ipcMain.handle('vault:read', async (_e, vaultPath) => {
  if (!vaultPath || typeof vaultPath !== 'string') return { ok: false, error: 'No vault path set', notes: [] };
  const notes = [];
  async function walk(dir, depth) {
    if (depth > 6 || notes.length >= 200) return;
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch (err) { throw err; }
    for (const ent of entries) {
      if (notes.length >= 200) break;
      if (ent.name.startsWith('.')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) await walk(full, depth + 1);
      else if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) {
        try {
          const text = await fs.readFile(full, 'utf8');
          notes.push({ path: path.relative(vaultPath, full), text: text.slice(0, 20000) });
        } catch { /* skip unreadable */ }
      }
    }
  }
  try { await walk(vaultPath, 0); return { ok: true, notes }; }
  catch (err) { return { ok: false, error: String(err.message || err), notes: [] }; }
});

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
const { appendDailyNote } = require('./vaultappend');
const { redactSecrets } = require('./renderer/brain');
function isOurSender(e) {
  return !!(mainWin && !mainWin.isDestroyed() && e &&
    e.sender === mainWin.webContents);
}
ipcMain.handle('vault:appendJournal', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { vaultPath, dateISO, entry } = payload || {};
  return appendDailyNote({
    vaultPath, dateISO, subdirParts: ['Memory', 'journal'],
    header: '# ' + dateISO + '\n',
    entry: typeof entry === 'string' ? redactSecrets(entry) : entry
  });
});

// Second-brain capture: append to Inbox/YYYY-MM-DD.md. The renderer
// calls this only on Leo's explicit "capture: <thought>" command
// with vault writing on; the entry must be exactly one bullet line
// (secondbrain.js captureEntry shape), so a thought can never
// break out into headings/frontmatter or smuggle extra notes.
ipcMain.handle('vault:appendInbox', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { vaultPath, dateISO, entry } = payload || {};
  return appendDailyNote({
    vaultPath, dateISO, subdirParts: ['Inbox'],
    header: '# Inbox ' + dateISO + '\n',
    entry: typeof entry === 'string' ? redactSecrets(entry) : entry,
    entryPattern: /^\n- (?:\d{2}:\d{2} )?[^\n\r\0]{1,2100}\n$/
  });
});

// Conversation summaries (v0.18): older chat turns summarised
// locally into Memory/conversations/YYYY-MM-DD.md, same hardened
// append-only writer, fixed subfolder, redacted in main too.
ipcMain.handle('vault:appendConversation', async (e, payload) => {
  if (!isOurSender(e)) return { ok: false, error: 'Refused' };
  const { vaultPath, dateISO, entry } = payload || {};
  return appendDailyNote({
    vaultPath, dateISO, subdirParts: ['Memory', 'conversations'],
    header: '# Conversations ' + dateISO + '\n',
    entry: typeof entry === 'string' ? redactSecrets(entry) : entry
  });
});

// Vault info for "system check": path exists? git repo? sync remote?
// Only the remote's repo name is returned — never the full URL, which
// could carry a username or embedded credentials.
ipcMain.handle('vault:info', async (_e, vaultPath) => {
  if (!vaultPath || typeof vaultPath !== 'string') return { ok: false, error: 'No vault path set' };
  let exists = false;
  try { exists = (await fs.stat(vaultPath)).isDirectory(); } catch { exists = false; }
  if (!exists) return { ok: true, exists: false, isGit: false, remoteRepo: null };
  const { execFile: execFileCb } = require('child_process');
  const git = (args) => new Promise(res => execFileCb('git', ['-c', 'core.fsmonitor=false', ...args],
    { cwd: vaultPath, timeout: 15000, env: Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0' }) },
    (err, stdout) => res(err ? '' : String(stdout || '').trim())));
  const inside = await git(['rev-parse', '--is-inside-work-tree']);
  let remoteRepo = null, remoteHasCredentials = false;
  if (inside === 'true') {
    const url = await git(['remote', 'get-url', 'origin']);
    // Embedded credentials (https://user:TOKEN@host/...) must never reach
    // the renderer, chat history or the spoken summary.
    remoteHasCredentials = /^https?:\/\/[^/@\s]+@/i.test(url);
    if (url && !remoteHasCredentials) {
      const base = url.replace(/\/+$/, '').split(/[/:]/).pop().replace(/\.git$/, '');
      if (/^[A-Za-z0-9._-]{1,100}$/.test(base)) remoteRepo = base;
    }
  }
  return { ok: true, exists: true, isGit: inside === 'true', remoteRepo, remoteHasCredentials };
});

// Shared-memory bridge: sync vault <-> private jarvis-memory repo (sync.js)
const { syncVault } = require('./sync');
ipcMain.handle('vault:sync', async (_e, vaultPath) => {
  try { return await syncVault(vaultPath); }
  catch (err) { return { ok: false, error: String(err.message || err) }; }
});

// ---------- Jarvis hands: Mac actions with approval gates ----------
const { shell } = require('electron');
const { execFile } = require('child_process');
const os = require('os');
const hands = require('./hands');
const run = (cmd, args) => new Promise(res => execFile(cmd, args, { timeout: 60000, maxBuffer: 4e6 },
  (err, stdout) => res({ ok: !err, out: String(stdout || '') })));

ipcMain.handle('hands:systemInfo', async () => {
  const [sw, df] = await Promise.all([run('/usr/bin/sw_vers', []), run('/bin/df', ['-k', '/'])]);
  return { ok: true, macos: hands.parseSwVers(sw.out), chip: os.cpus()[0]?.model || os.arch(),
    ramGB: Math.round(os.totalmem() / 1073741824), disk: hands.parseDf(df.out), user: os.userInfo().username };
});
ipcMain.handle('hands:listApps', async () => {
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
ipcMain.handle('hands:largeFiles', async () => {
  const home = os.homedir();
  const r = await run('/usr/bin/du', ['-sk', ...['Downloads','Documents','Desktop','Movies','Library/Caches'].map(d => path.join(home, d))]);
  return { ok: true, items: hands.parseDu(r.out) };
});
ipcMain.handle('hands:loginItems', async () => {
  const r = await run('/usr/bin/osascript', ['-e', 'tell application "System Events" to get the name of every login item']);
  return { ok: r.ok, items: hands.parseLoginItems(r.out) };
});
ipcMain.handle('hands:caches', async () => {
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
  const root = scope === 'vault' ? vaultPath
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
  if (typeof q !== 'string' || !q.trim() || q.length > 200) return { ok: false };
  await shell.openExternal('https://www.google.com/search?q=' + encodeURIComponent(q.trim()));
  return { ok: true };
});
ipcMain.handle('hands:openApp', async (_e, p) => {
  if (!hands.isInstalledApp(p)) return { ok: false, error: 'Only apps in /Applications can be opened' };
  const err = await shell.openPath(p); return { ok: !err, error: err || undefined };
});
// Destructive: renderer must show exact target + confirmation first.
// Re-validated here; Trash only (recoverable), never permanent delete.
ipcMain.handle('hands:trashApp', async (_e, p) => {
  if (!hands.isTrashableApp(p)) return { ok: false, error: 'Refused: not a user-installed app in /Applications' };
  try { await shell.trashItem(p); return { ok: true, trashed: p }; }
  catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('hands:trashCache', async (_e, p) => {
  if (!hands.isTrashableCache(p)) return { ok: false, error: 'Refused: not inside ~/Library/Caches' };
  try { await shell.trashItem(p); return { ok: true, trashed: p }; }
  catch (err) { return { ok: false, error: String(err.message || err) }; }
});
