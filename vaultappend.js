// Append-only daily-note writer for Leo's private Obsidian vault:
// Memory/journal/YYYY-MM-DD.md (shared-memory journal) and
// Inbox/YYYY-MM-DD.md (second-brain capture). Pure Node (no
// Electron) so the safety rules are unit-tested with real files.
//
// Safety rules, re-validated here in the main process — the
// renderer is never trusted with a path:
// - The vault folder must already exist (a typo'd or deleted path
//   is refused, never silently recreated) and be absolute.
// - The subfolder is a fixed whitelist from main.js, never a
//   renderer-supplied path segment; the filename comes only from
//   a real calendar date (2026-02-30 is refused, not filed).
// - Symlinks are refused at every step: a symlinked Inbox/ or
//   journal folder, or a symlinked daily file, can never redirect
//   the append outside the vault (lexical path checks alone
//   cannot see that). The final file is opened O_NOFOLLOW.
// - Append-only, bounded entry, new files created 0600 (the vault
//   is private), errors are generic — no absolute paths are ever
//   returned to the renderer, chat history or a caption.
'use strict';
const fs = require('fs/promises');
const { constants } = require('fs');
const path = require('path');

const MAX_ENTRY_CHARS = 5000;
const PART_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

function isRealDateISO(dateISO) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateISO || ''));
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31)
    return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 &&
    dt.getUTCDate() === d;
}

function inside(parent, child) {
  return child === parent || child.startsWith(parent + path.sep);
}

// opts: {vaultPath, subdirParts, dateISO, entry, header,
//        entryPattern (optional RegExp the entry must match)}
// Returns {ok:true, file:'Inbox/2026-12-21.md'} or
// {ok:false, error:'<generic, path-free reason>'}.
async function appendDailyNote(opts) {
  const o = opts || {};
  const fail = (error) => ({ ok: false, error });
  try {
    if (typeof o.vaultPath !== 'string' || !o.vaultPath ||
        o.vaultPath.length > 1000 || o.vaultPath.includes('\0') ||
        !path.isAbsolute(o.vaultPath))
      return fail('Invalid vault path');
    if (!Array.isArray(o.subdirParts) || !o.subdirParts.length ||
        o.subdirParts.length > 3 ||
        !o.subdirParts.every(p => typeof p === 'string' && PART_RE.test(p)))
      return fail('Invalid vault folder');
    if (!isRealDateISO(o.dateISO)) return fail('Invalid date');
    if (typeof o.entry !== 'string' || !o.entry.trim() ||
        o.entry.length > MAX_ENTRY_CHARS || o.entry.includes('\0'))
      return fail('Invalid entry');
    if (o.entryPattern && !o.entryPattern.test(o.entry))
      return fail('Invalid entry shape');
    const header = typeof o.header === 'string' && o.header.length <= 100
      ? o.header : '';

    // The vault itself must already exist as a real directory.
    let vaultReal;
    try {
      vaultReal = await fs.realpath(o.vaultPath);
      if (!(await fs.stat(vaultReal)).isDirectory())
        return fail('Vault folder not found');
    } catch { return fail('Vault folder not found'); }

    // Walk/create the fixed subfolder, refusing any symlink or
    // non-directory already in the way (checked BEFORE mkdir, so
    // nothing is ever created through a link to outside).
    let dir = vaultReal;
    for (const part of o.subdirParts) {
      dir = path.join(dir, part);
      let st = null;
      try { st = await fs.lstat(dir); } catch { st = null; }
      if (st) {
        if (st.isSymbolicLink() || !st.isDirectory())
          return fail('Vault folder refused');
      } else {
        await fs.mkdir(dir);
      }
    }
    const dirReal = await fs.realpath(dir);
    if (!inside(vaultReal, dirReal) || dirReal === vaultReal)
      return fail('Path outside vault');

    const file = path.join(dirReal, o.dateISO + '.md');
    let fst = null;
    try { fst = await fs.lstat(file); } catch { fst = null; }
    if (fst && (fst.isSymbolicLink() || !fst.isFile()))
      return fail('Vault file refused');

    const flags = constants.O_WRONLY | constants.O_CREAT |
      constants.O_APPEND | (constants.O_NOFOLLOW || 0);
    const handle = await fs.open(file, flags, 0o600);
    try {
      const size = (await handle.stat()).size;
      await handle.write((size === 0 ? header : '') + o.entry, null, 'utf8');
    } finally { await handle.close(); }
    return { ok: true,
      file: o.subdirParts.join('/') + '/' + o.dateISO + '.md' };
  } catch {
    return fail('Vault append failed');
  }
}

module.exports = { appendDailyNote, isRealDateISO, MAX_ENTRY_CHARS };

// v0.24 remember/remind: append ONE checkbox task to the fixed
// Memory/briefing.md (never a renderer path). Same symlink /
// O_NOFOLLOW / bounded / path-free-error rules as daily notes.
async function appendBriefingTask(opts) {
  const o = opts || {};
  const fail = (error) => ({ ok: false, error });
  try {
    if (typeof o.vaultPath !== 'string' || !o.vaultPath ||
        o.vaultPath.length > 1000 || o.vaultPath.includes('\0') ||
        !path.isAbsolute(o.vaultPath)) return fail('Invalid vault path');
    if (typeof o.entry !== 'string' || o.entry.length > 700 ||
        !/^\n- \[ \] [^\n\r\0]{2,600}\n$/.test(o.entry))
      return fail('Invalid task shape');
    let vaultReal;
    try {
      vaultReal = await fs.realpath(o.vaultPath);
      if (!(await fs.stat(vaultReal)).isDirectory()) return fail('Vault folder not found');
    } catch { return fail('Vault folder not found'); }
    const dir = path.join(vaultReal, 'Memory');
    let st = null;
    try { st = await fs.lstat(dir); } catch { st = null; }
    if (st) {
      if (st.isSymbolicLink() || !st.isDirectory()) return fail('Vault folder refused');
    } else await fs.mkdir(dir);
    const dirReal = await fs.realpath(dir);
    if (!inside(vaultReal, dirReal) || dirReal === vaultReal) return fail('Path outside vault');
    const file = path.join(dirReal, 'briefing.md');
    let fst = null;
    try { fst = await fs.lstat(file); } catch { fst = null; }
    if (fst && (fst.isSymbolicLink() || !fst.isFile())) return fail('Vault file refused');
    const flags = constants.O_WRONLY | constants.O_CREAT |
      constants.O_APPEND | (constants.O_NOFOLLOW || 0);
    const handle = await fs.open(file, flags, 0o600);
    try {
      const size = (await handle.stat()).size;
      await handle.write((size === 0 ? '# Briefing\n' : '') + o.entry, null, 'utf8');
    } finally { await handle.close(); }
    return { ok: true, file: 'Memory/briefing.md' };
  } catch { return fail('Vault append failed'); }
}
module.exports.appendBriefingTask = appendBriefingTask;

// v0.25 agent dispatch: append to FIXED vault files only —
// Memory/tasks.md (queue), Memory/agents.md (status reports),
// Memory/work/<agent>-<date>.md (work products). Renderer picks a
// kind + agent slug from a fixed set, never a path. Same symlink /
// O_NOFOLLOW / bounded / path-free rules.
const AGENT_SLUGS = new Set(['chief-of-staff', 'scout', 'builder',
  'senior-dev', 'editor', 'designer', 'director', 'cinematographer',
  'sound-designer', 'scriptwriter', 'roteirista', 'publisher',
  'inbox', 'training']);
async function appendVaultNote(opts) {
  const o = opts || {};
  const fail = (error) => ({ ok: false, error });
  try {
    if (typeof o.vaultPath !== 'string' || !o.vaultPath ||
        o.vaultPath.length > 1000 || o.vaultPath.includes('\0') ||
        !path.isAbsolute(o.vaultPath)) return fail('Invalid vault path');
    const kind = o.kind;
    if (!['tasks', 'agents', 'work'].includes(kind)) return fail('Invalid note kind');
    const max = kind === 'work' ? 16000 : 1200;
    if (typeof o.entry !== 'string' || !o.entry.trim() ||
        o.entry.length > max || o.entry.includes('\0'))
      return fail('Invalid entry');
    if (kind === 'tasks' &&
        !/^- \[(queued|working|done|handoff|needs-ok)\] [^\n\r]{3,700}\n$/.test(o.entry))
      return fail('Invalid task shape');
    if (kind === 'agents' && !/^- [^\n\r]{3,500}\n$/.test(o.entry))
      return fail('Invalid report shape');
    let rel;
    if (kind === 'tasks') rel = ['Memory', 'tasks.md'];
    else if (kind === 'agents') rel = ['Memory', 'agents.md'];
    else {
      if (!AGENT_SLUGS.has(o.agent) || !isRealDateISO(o.dateISO))
        return fail('Invalid work note');
      rel = ['Memory', 'work', o.agent + '-' + o.dateISO + '.md'];
    }
    let vaultReal;
    try {
      vaultReal = await fs.realpath(o.vaultPath);
      if (!(await fs.stat(vaultReal)).isDirectory()) return fail('Vault folder not found');
    } catch { return fail('Vault folder not found'); }
    let dir = vaultReal;
    for (const part of rel.slice(0, -1)) {
      dir = path.join(dir, part);
      let st = null;
      try { st = await fs.lstat(dir); } catch { st = null; }
      if (st) {
        if (st.isSymbolicLink() || !st.isDirectory()) return fail('Vault folder refused');
      } else await fs.mkdir(dir);
    }
    const dirReal = await fs.realpath(dir);
    if (!inside(vaultReal, dirReal) || dirReal === vaultReal) return fail('Path outside vault');
    const file = path.join(dirReal, rel[rel.length - 1]);
    let fst = null;
    try { fst = await fs.lstat(file); } catch { fst = null; }
    if (fst && (fst.isSymbolicLink() || !fst.isFile())) return fail('Vault file refused');
    const flags = constants.O_WRONLY | constants.O_CREAT |
      constants.O_APPEND | (constants.O_NOFOLLOW || 0);
    const handle = await fs.open(file, flags, 0o600);
    try {
      const size = (await handle.stat()).size;
      const header = size === 0
        ? (kind === 'tasks' ? '# Agent tasks\nUpdated: queue for Jarvis agents + Muse handoff\n\n'
          : kind === 'agents' ? '# Agents\n\n' : '')
        : '';
      await handle.write(header + o.entry, null, 'utf8');
    } finally { await handle.close(); }
    return { ok: true, file: rel.join('/') };
  } catch { return fail('Vault append failed'); }
}
module.exports.appendVaultNote = appendVaultNote;
module.exports.AGENT_SLUGS = AGENT_SLUGS;
