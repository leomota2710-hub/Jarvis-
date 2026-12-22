// Jarvis "hands": validated, approval-gated Mac actions.
// Read-only scans run freely. Destructive actions require an exact-target
// confirmation in the renderer AND are re-validated here. Nothing is ever
// rm -rf'd: apps/caches go to the Trash via shell.trashItem (recoverable).
const path = require('path');
const os = require('os');

// ---------- pure parsers (unit-tested with mock output) ----------
function parseDu(output) { // "123456\t/path" lines, KB
  return String(output || '').split('\n').filter(Boolean).map(line => {
    const m = line.match(/^(\d+)\s+(.+)$/);
    return m ? { sizeKB: Number(m[1]), path: m[2].trim() } : null;
  }).filter(Boolean).sort((a, b) => b.sizeKB - a.sizeKB);
}
function parseDf(output) { // df -k /  -> total/used/avail KB
  const lines = String(output || '').trim().split('\n');
  const parts = (lines[1] || '').trim().split(/\s+/);
  const nums = parts.slice(1, 4).map(Number);
  if (nums.some(isNaN)) return null;
  return { totalKB: nums[0], usedKB: nums[1], freeKB: nums[2] };
}
function parseSwVers(output) {
  const get = k => { const m = String(output).match(new RegExp(k + ':\\s*(.+)')); return m ? m[1].trim() : ''; };
  return { product: get('ProductName'), version: get('ProductVersion'), build: get('BuildVersion') };
}
function parseLoginItems(output) { // osascript list, comma separated
  return String(output || '').split(',').map(s => s.trim()).filter(Boolean);
}
function fmtGB(kb) { return (kb / 1048576).toFixed(1) + ' GB'; }

// ---------- safety validation ----------
const APP_DIRS = () => ['/Applications', path.join(os.homedir(), 'Applications')];
function isTrashableApp(p) {
  if (typeof p !== 'string' || !p.endsWith('.app')) return false;
  const resolved = path.resolve(p);
  // must be a direct child of an Applications folder, never a system app
  return APP_DIRS().some(d => path.dirname(resolved) === d) &&
    !resolved.startsWith('/System') && !resolved.startsWith('/Applications/Utilities');
}
function isTrashableCache(p) {
  if (typeof p !== 'string') return false;
  const resolved = path.resolve(p);
  const cacheRoot = path.join(os.homedir(), 'Library', 'Caches');
  return resolved.startsWith(cacheRoot + path.sep) && resolved !== cacheRoot;
}

function isInstalledApp(p) {
  if (typeof p !== 'string' || !p.endsWith('.app')) return false;
  const resolved = path.resolve(p);
  return APP_DIRS().some(d => path.dirname(resolved) === d) && !resolved.startsWith('/System');
}
module.exports = { parseDu, parseDf, parseSwVers, parseLoginItems, fmtGB, isTrashableApp, isTrashableCache, isInstalledApp, APP_DIRS };

// ---------- v0.22 safe hands: main-process re-validation ----------
// The renderer intent parser (renderer/intents.js) is never
// trusted: every argument is checked again here before main acts.
const intents = require('./renderer/intents');

// Canonical allowlisted app name -> candidate .app paths, in
// order. Anything not exactly on the list resolves to null.
function appCandidates(name) {
  if (typeof name !== 'string' || !intents.APP_NAMES.includes(name)) return null;
  const bundle = name + '.app';
  return [
    path.join('/Applications', bundle),
    path.join(os.homedir(), 'Applications', bundle),
    path.join('/System/Applications', bundle),
    path.join('/System/Applications/Utilities', bundle)
  ];
}

// Resolve a renderer-supplied relative path inside a fixed root
// (vault or home). Rejects absolute paths, "..", NUL and empty
// segments; the result must be the root itself or strictly
// inside it. Symlink escape is checked by the caller with
// fs.realpath on both root and target.
function resolveContained(root, rel) {
  if (typeof root !== 'string' || !root || typeof rel !== 'string') return null;
  if (rel.includes('\0') || path.isAbsolute(rel) || rel.startsWith('~')) return null;
  const cleanRel = rel.replace(/\\/g, '/');
  if (cleanRel.split('/').some(seg => seg === '..')) return null;
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, cleanRel);
  if (resolved !== resolvedRoot && !resolved.startsWith(resolvedRoot + path.sep))
    return null;
  return resolved;
}

// Files Jarvis may open from a vault/home path: notes and common
// documents/images only — never executables, scripts or bundles.
// Must cover every extension power.js shapeFileResults can
// return, or "open file N" fails on a file Jarvis just listed.
const OPENABLE_EXT = new Set(['.md', '.txt', '.pdf', '.rtf', '.doc',
  '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.csv', '.odt', '.ods',
  '.odp', '.epub', '.png', '.jpg', '.jpeg', '.gif', '.webp',
  '.heic', '.heif', '.bmp', '.tif', '.tiff', '.mp3', '.m4a',
  '.wav', '.flac', '.ogg', '.aac', '.mp4', '.mov', '.m4v',
  '.webm', '.avi', '.mkv', '.zip']);
function isOpenableFile(p) {
  return typeof p === 'string' && OPENABLE_EXT.has(path.extname(p).toLowerCase());
}

// Directories Jarvis may open: plain folders only. On macOS an
// .app (or .workflow/.bundle/...) IS a directory and
// shell.openPath launches it, so any dotted basename below the
// root is refused — the parser only ever sends known plain
// folders (Downloads, Documents, vault Memory/Inbox/...).
// The root itself is exempt from the dot rule (a vault folder
// may legitimately be named e.g. "my.vault") but never from
// the bundle rule.
const BUNDLE_EXT = new Set(['.app', '.workflow', '.bundle', '.plugin',
  '.appex', '.xpc', '.service', '.action', '.kext', '.framework', '.pkg', '.mpkg']);
function isOpenableDirectory(p, isRoot) {
  if (typeof p !== 'string' || !p) return false;
  if (BUNDLE_EXT.has(path.extname(p).toLowerCase())) return false;
  if (!isRoot && path.basename(p).includes('.')) return false;
  return true;
}

// Volume: integer 0..100 only. The osascript command is a fixed
// template built from this validated integer in main — no part
// of Leo's text ever reaches the script.
function validVolumeLevel(v) {
  return Number.isInteger(v) && v >= 0 && v <= 100 ? v : null;
}
function volumeScript(level) {
  const n = validVolumeLevel(level);
  return n === null ? null : 'set volume output volume ' + n;
}
function parseCurrentVolume(output) {
  const m = String(output || '').match(/output volume:(\d{1,3})/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 0 && n <= 100 ? n : null;
}

module.exports.appCandidates = appCandidates;
module.exports.resolveContained = resolveContained;
module.exports.isOpenableFile = isOpenableFile;
module.exports.isOpenableDirectory = isOpenableDirectory;
module.exports.validVolumeLevel = validVolumeLevel;
module.exports.volumeScript = volumeScript;
module.exports.parseCurrentVolume = parseCurrentVolume;

// Home-scope opens are limited to the safe document folders
// (the known folders the parser sends + the file-search
// folders in power.js). Containment in home alone is not
// enough: a symlink inside Documents pointing at
// ~/Library/... or ~/.ssh/... resolves inside home, so the
// REAL target must stay inside the real safe folder.
const SAFE_HOME_FOLDERS = ['Documents', 'Downloads', 'Desktop',
  'Pictures', 'Movies', 'Music'];
function isInsideSafeHomeFolder(realHome, realTarget) {
  if (typeof realHome !== 'string' || typeof realTarget !== 'string')
    return false;
  return SAFE_HOME_FOLDERS.some(folder => {
    const root = path.join(realHome, folder);
    return realTarget === root ||
      realTarget.startsWith(root + path.sep);
  });
}
module.exports.SAFE_HOME_FOLDERS = SAFE_HOME_FOLDERS;
module.exports.isInsideSafeHomeFolder = isInsideSafeHomeFolder;
