'use strict';
// Moves leftover renderer secrets into the vault, and confirms the vault can
// read them back, before the caller is allowed to delete the residue.
const FIELDS = ['meta', 'anthropic', 'openai', 'google', 'garmin'];

function residueOf(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const keys = src.keys && typeof src.keys === 'object' ? src.keys : {};
  const out = {};
  for (const name of ['meta', 'anthropic', 'openai']) out[name] = typeof keys[name] === 'string' ? keys[name] : '';
  if (!out[src.provider] && typeof src.apiKey === 'string' && typeof src.provider === 'string' && FIELDS.includes(src.provider)) out[src.provider] = src.apiKey;
  out.google = typeof src.googleKey === 'string' ? src.googleKey : '';
  out.garmin = typeof src.garminKey === 'string' ? src.garminKey : '';
  return out;
}
function hasResidue(residue) {
  return FIELDS.some(name => residue && residue[name]);
}
function conflictsOf(before, incoming) {
  return FIELDS.filter(name => {
    const local = typeof incoming[name] === 'string' ? incoming[name] : '';
    const vault = before.values && typeof before.values[name] === 'string' ? before.values[name] : '';
    return !!local && !!vault && local !== vault;
  });
}
async function migrateCredentials(store, residue) {
  const before = await store.load();
  const incoming = residue && typeof residue === 'object' ? residue : {};
  const conflicts = conflictsOf(before, incoming);
  if (conflicts.length) return { ok: false, error: 'conflict', conflicts };
  if (!before.exists && hasResidue(incoming)) {
    const next = { ...before.values };
    for (const name of FIELDS) if (typeof incoming[name] === 'string' && incoming[name] && !next[name]) next[name] = incoming[name];
    await store.save(next);
  } else if (before.exists && hasResidue(incoming)) {
    const next = { ...before.values };
    let fill = false;
    for (const name of FIELDS) if (typeof incoming[name] === 'string' && incoming[name] && !next[name]) { next[name] = incoming[name]; fill = true; }
    if (fill) await store.save(next);
  }
  const after = await store.load();
  if (!after.exists && hasResidue(incoming)) return { ok: false, error: 'unconfirmed' };
  const confirmed = {};
  for (const name of FIELDS) {
    const wanted = typeof incoming[name] === 'string' ? incoming[name] : '';
    confirmed[name] = !wanted || after.values[name] === wanted;
  }
  if (FIELDS.some(name => confirmed[name] !== true)) return { ok: false, error: 'unconfirmed', confirmed };
  return { ok: true, confirmed, configured: Object.fromEntries(FIELDS.map(name => [name, !!after.values[name]])) };
}
async function resolveCredentialConflict(store, residue, choices) {
  const incoming = residue && typeof residue === 'object' ? residue : {};
  const picked = choices && typeof choices === 'object' ? choices : {};
  const before = await store.load();
  const conflicts = conflictsOf(before, incoming);
  if (!conflicts.length) return migrateCredentials(store, incoming);
  if (conflicts.some(name => picked[name] !== 'vault' && picked[name] !== 'local')) return { ok: false, error: 'conflict', conflicts };
  const next = { ...before.values };
  for (const name of conflicts) if (picked[name] === 'local') next[name] = incoming[name];
  // A key that exists only in the local copy is not part of the conflict. It still has to reach the vault before success.
  for (const name of FIELDS) {
    if (conflicts.includes(name)) continue;
    const local = typeof incoming[name] === 'string' ? incoming[name] : '';
    if (local && !next[name]) next[name] = local;
  }
  await store.save(next);
  const after = await store.load();
  for (const name of conflicts) {
    const wanted = picked[name] === 'local' ? incoming[name] : before.values[name];
    if (after.values[name] !== wanted) return { ok: false, error: 'unconfirmed' };
  }
  for (const name of FIELDS) {
    if (conflicts.includes(name)) continue;
    const wanted = typeof incoming[name] === 'string' ? incoming[name] : '';
    if (wanted && after.values[name] !== wanted) return { ok: false, error: 'unconfirmed' };
  }
  return { ok: true, configured: Object.fromEntries(FIELDS.map(name => [name, !!after.values[name]])) };
}
function stripSecrets(settings) {
  const next = { ...(settings && typeof settings === 'object' ? settings : {}) };
  delete next.keys; delete next.garminKey; delete next.googleKey; delete next.apiKey; delete next.provider;
  return next;
}

module.exports = { FIELDS, residueOf, hasResidue, migrateCredentials, resolveCredentialConflict, stripSecrets };
