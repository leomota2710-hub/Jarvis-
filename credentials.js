// Keychain-backed encryption via Electron safeStorage. No plaintext fallback.
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const FIELDS = ['meta', 'anthropic', 'openai', 'google', 'garmin', 'mailUser', 'mailPassword', 'calendarUrl'];
function normalize(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Invalid credentials');
  const out = {};
  for (const name of FIELDS) {
    const value = input[name] == null ? '' : input[name];
    if (typeof value !== 'string' || value.length > 8192) throw Error('Invalid credentials');
    out[name] = value.trim();
  }
  return out;
}
function createCredentialStore(safeStorage, folder) {
  const file = path.join(folder, 'credentials.v1.enc');
  let chain = Promise.resolve();
  const run = fn => { const task = chain.then(fn); chain = task.catch(() => {}); return task; };
  function available() {
    if (!safeStorage.isEncryptionAvailable() ||
        (typeof safeStorage.getSelectedStorageBackend === 'function' &&
         safeStorage.getSelectedStorageBackend() === 'basic_text')) throw Error('Secure storage unavailable');
  }
  return {
    load: () => run(async () => {
      available();
      let bytes;
      try { bytes = await fs.readFile(file); }
      catch (e) { if (e.code === 'ENOENT') return { exists: false, values: normalize({}) }; throw e; }
      if (!bytes.length || bytes.length > 100000) throw Error('Invalid credential store');
      return { exists: true, values: normalize(JSON.parse(safeStorage.decryptString(bytes))) };
    }),
    save: values => run(async () => {
      available();
      const encrypted = safeStorage.encryptString(JSON.stringify(normalize(values)));
      await fs.mkdir(folder, { recursive: true, mode: 0o700 });
      const tmp = file + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
      try {
        await fs.writeFile(tmp, encrypted, { mode: 0o600, flag: 'wx' });
        await fs.rename(tmp, file);
      } finally { await fs.unlink(tmp).catch(() => {}); }
      return true;
    })
  };
}
module.exports = { createCredentialStore, normalize };
