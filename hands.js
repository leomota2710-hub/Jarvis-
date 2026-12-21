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
