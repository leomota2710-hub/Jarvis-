'use strict';
// The flag of the paid tests in the real app, with an invented key: the process asks with a
// question of the Mac, Cancel is the default, and after a No nothing went out and nothing
// was charged. The question is answered here, and there is no network.
//   electron test/e2e/agent-tests-approval.js <new empty folder>
const electron = require('electron'), { app, dialog, safeStorage } = electron;
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const base = path.resolve(process.argv[process.argv.findIndex(a => a.endsWith('agent-tests-approval.js')) + 1] || '');
if (!base || fs.existsSync(base) && fs.readdirSync(base).length) { console.error('usage: agent-tests-approval.js <new empty folder>'); process.exit(2); }
const data = path.join(base, 'data'); fs.mkdirSync(data, { recursive: true }); app.setPath('userData', data);
const exit = app.exit.bind(app); setTimeout(() => { console.error('TIMEOUT'); exit(1); }, 60000);
let asked = [], calls = 0; dialog.showMessageBox = async o => { asked.push(o); return { response: o.cancelId }; }; globalThis.fetch = async () => { calls++; throw Error('no network in this test'); };
const file = path.join(__dirname, '../../evaluation/recordings.json'), before = fs.readFileSync(file, 'utf8');
app.whenReady().then(async () => {
  // A test machine has no keychain: an invented one, only here.
  Object.assign(safeStorage, { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: s => Buffer.from('v10' + s), decryptString: b => String(b).slice(3) });
  await require('../../credentials').createCredentialStore(safeStorage, data).save({ anthropic: 'sk-ant-invented-key-000000000000' });
  app.exit = code => { try {
    assert.equal(asked.length, 1, 'one question'); assert.equal(asked[0].defaultId, 0); assert.match(asked[0].detail, /Limite: US\$/); assert.equal(calls, 0, 'nothing went out'); assert.equal(code, 1);
    const store = require('../../mnemonic-store').createStore(data, () => new Date(), safeStorage); assert.equal(store.dispatch('company-get').spent, 0); store.close();
    assert.equal(fs.readFileSync(file, 'utf8'), before, 'the recordings did not change'); console.log('ok: the flag alone pays nothing\nAPPROVAL OK'); exit(0);
  } catch (e) { console.error('APPROVAL FAILED', e); exit(1); } };
  process.argv.push('--agent-tests=' + JSON.stringify({ ids: ['scout'], model: 'claude-sonnet-5-6', again: true, limit: 20, approved: true }));
  require('../../main.js');
}).catch(e => { console.error('APPROVAL FAILED', e); exit(1); });
