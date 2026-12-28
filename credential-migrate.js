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
async function migrateCredentials(store, residue) {
  const before = await store.load();
  const incoming = residue && typeof residue === 'object' ? residue : {};
  if (!before.exists && hasResidue(incoming)) {
    const next = { ...before.values };
    for (const name of FIELDS) if (typeof incoming[name] === 'string' && incoming[name] && !next[name]) next[name] = incoming[name];
    await store.save(next);
  }
  const after = await store.load();
  if (!after.exists && hasResidue(incoming)) return { ok: false, error: 'unconfirmed' };
  const confirmed = {};
  for (const name of FIELDS) {
    const wanted = typeof incoming[name] === 'string' ? incoming[name] : '';
    confirmed[name] = !wanted || after.values[name] === wanted || (!!before.exists && !!after.values[name]);
  }
  if (FIELDS.some(name => confirmed[name] !== true)) return { ok: false, error: 'unconfirmed', confirmed };
  return { ok: true, confirmed, configured: Object.fromEntries(FIELDS.map(name => [name, !!after.values[name]])) };
}
function stripSecrets(settings) {
  const next = { ...(settings && typeof settings === 'object' ? settings : {}) };
  delete next.keys; delete next.garminKey; delete next.googleKey; delete next.apiKey; delete next.provider;
  return next;
}

module.exports = { FIELDS, residueOf, hasResidue, migrateCredentials, stripSecrets };
