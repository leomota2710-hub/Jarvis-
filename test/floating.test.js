'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const F = require('../renderer/floating.js');

// --- commands EN + PT ---
assert.deepStrictEqual(F.detectCommand('mini mode'), { type: 'mini-on', lang: 'en' });
assert.deepStrictEqual(F.detectCommand('Jarvis, go floating'), { type: 'mini-on', lang: 'en' });
assert.deepStrictEqual(F.detectCommand('float on top'), { type: 'mini-on', lang: 'en' });
assert.deepStrictEqual(F.detectCommand('modo mini'), { type: 'mini-on', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('modo flutuante'), { type: 'mini-on', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('fica flutuante'), { type: 'mini-on', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('full mode'), { type: 'mini-off', lang: 'en' });
assert.deepStrictEqual(F.detectCommand('expand'), { type: 'mini-off', lang: 'en' });
assert.deepStrictEqual(F.detectCommand('modo completo'), { type: 'mini-off', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('volta ao normal'), { type: 'mini-off', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('toggle mini'), { type: 'mini-toggle', lang: 'en' });
assert.deepStrictEqual(F.detectCommand('connections'), { type: 'connections', lang: 'en' });
assert.deepStrictEqual(F.detectCommand("what's connected?"), { type: 'connections', lang: 'en' });
assert.deepStrictEqual(F.detectCommand('conexões'), { type: 'connections', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('o que está conectado?'), { type: 'connections', lang: 'pt' });
// ordinary chat is not hijacked
assert.strictEqual(F.detectCommand('what is mini mode in retail?'), null);
assert.strictEqual(F.detectCommand('I love floating shelves'), null);
assert.strictEqual(F.detectCommand('expand on that idea'), null);
assert.strictEqual(F.detectCommand('connections are everything in business'), null);
assert.strictEqual(F.detectCommand(''), null);
assert.strictEqual(F.detectCommand(null), null);

// --- avatar colours: presets, custom, corrupt storage ---
assert.deepStrictEqual(F.normalizeAvatar(null), { preset: 'arc', custom: '', migrated: true, migrated12: true, migrated13: true });
assert.deepStrictEqual(F.normalizeAvatar({ preset: 'nope', custom: 'red' }),
  { preset: 'arc', custom: '', migrated: true, migrated12: true, migrated13: true });
assert.deepStrictEqual(F.normalizeAvatar({ preset: 'gold', custom: '#FF8800' }),
  { preset: 'gold', custom: '#ff8800', migrated: true, migrated12: true, migrated13: true });
assert.deepStrictEqual(F.normalizeAvatar({ preset: '__proto__' }), { preset: 'arc', custom: '', migrated: true, migrated12: true, migrated13: true });
assert.deepStrictEqual(F.resolveColours({ preset: 'emerald', migrated12: true }),
  { accent: '#34d399', accent2: '#a7f3d0' }); // explicit emerald kept
assert.deepStrictEqual(F.resolveColours({ preset: 'emerald' }),
  { accent: '#38bdf8', accent2: '#a78bfa' }); // v0.13 blue migration
const custom = F.resolveColours({ preset: 'arc', custom: '#000000' });
assert.strictEqual(custom.accent, '#000000');
assert.ok(/^#[0-9a-f]{6}$/.test(custom.accent2) && custom.accent2 !== '#000000');
assert.strictEqual(F.validHex('#12345'), '');
assert.strictEqual(F.validHex('javascript:alert(1)'), '');
for (const p of Object.values(F.COLOUR_PRESETS)) {
  assert.ok(F.validHex(p.accent) && F.validHex(p.accent2));
}

// --- mini geometry stays on screen ---
assert.deepStrictEqual(F.miniBoundsFor({ x: 0, y: 0, width: 1440, height: 900 }),
  { x: 1136, y: 516, width: 280, height: 360 });
const clamped = F.clampBounds({ x: 99999, y: -50, width: 280, height: 360 },
  { x: 0, y: 25, width: 1280, height: 800 });
assert.ok(clamped.x + clamped.width <= 1280 && clamped.y >= 25);
assert.deepStrictEqual(F.clampBounds(null, null).width, 280);

// --- connections: booleans only, external honestly via Muse ---
const model = F.connectionsModel({
  brains: { meta: true, anthropic: false, openai: 'sk-SECRET-VALUE' },
  vaultSet: true, localVoiceEnabled: false, electron: true
}, 'en');
const byId = Object.fromEntries(model.rows.map(r => [r.id, r]));
assert.strictEqual(byId['brain-meta'].status, 'configured');
assert.strictEqual(byId['brain-anthropic'].status, 'not-configured');
// a key STRING is not a boolean: never counted, never echoed
assert.strictEqual(byId['brain-openai'].status, 'not-configured');
assert.ok(!JSON.stringify(model).includes('sk-SECRET-VALUE'));
for (const id of ['whatsapp', 'gmail', 'calendar', 'notion', 'zapier', 'spotify']) {
  assert.strictEqual(byId[id].status, 'via-muse', id);
  assert.ok(byId[id].detail.includes('via Muse chat'), id);
}
assert.strictEqual(byId['screen-recorder'].status, 'not-built');
assert.strictEqual(model.counts.configured, 3);
assert.strictEqual(model.counts.viaMuse, 6);
assert.ok(F.connectionsSummary(model, 'en').includes('3 configured'));
assert.ok(F.connectionsSummary(model, 'pt').includes('via chat do Muse'));
const empty = F.connectionsModel(null, 'en');
assert.strictEqual(empty.counts.configured, 0);

// --- Mac health row: facts only, username never surfaces ---
const health = F.systemHealthCheck({ ok: true, user: 'secretuser',
  macos: { product: 'macOS', version: '15.1' }, chip: 'Intel Core i5', ramGB: 16,
  disk: { totalKB: 100 * 1048576, freeKB: 40 * 1048576 } }, 'en');
assert.strictEqual(health.status, 'pass');
assert.ok(health.detail.includes('macOS 15.1') && health.detail.includes('40.0 GB'));
assert.ok(!JSON.stringify(health).includes('secretuser'));
assert.strictEqual(F.systemHealthCheck({ ok: true,
  disk: { totalKB: 100, freeKB: 7 } }, 'en').status, 'warn');
assert.strictEqual(F.systemHealthCheck({ ok: true,
  disk: { totalKB: 100, freeKB: 2 } }, 'en').status, 'fail');
assert.strictEqual(F.systemHealthCheck(null, 'pt').status, 'info');

// --- wiring: main/preload/renderer contract (static, no Electron) ---
const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'renderer', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'renderer', 'app.js'), 'utf8');
assert.ok(main.includes("ipcMain.handle('window:setMini'"), 'main mini IPC');
assert.ok(main.includes('setAlwaysOnTop'), 'mini stays on top');
// v0.24 gated eyes: desktopCapturer exists ONLY behind the
// sender-checked eyes:capture handler (confirm card in renderer).
assert.ok(main.includes("ipcMain.handle('eyes:capture'"), 'gated eyes IPC present');
assert.strictEqual((main.match(/desktopCapturer\.getSources/g) || []).length, 1,
  'exactly one capture call site');
assert.ok(preload.includes('setMiniMode'), 'preload exposes setMiniMode');
assert.ok(html.includes('floating.js'), 'index loads floating.js');
assert.ok(html.includes('id="miniBtn"') && html.includes('id="connectionsBtn"'), 'chips present');
assert.ok(html.includes('id="avatarPreset"') && html.includes('id="avatarCustom"'),
  'Settings colour controls present');
assert.ok(app.includes('JarvisFloating.detectCommand'), 'app routes floating commands');
assert.ok(app.includes('settings.avatar'), 'avatar persists in settings');

// --- Senior Dev regressions (v0.9.0 review) ---
assert.deepStrictEqual(F.detectCommand('mini mode please'), { type: 'mini-on', lang: 'en' });
assert.deepStrictEqual(F.detectCommand('modo flutuante por favor'), { type: 'mini-on', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('alternar modo flutuante'), { type: 'mini-toggle', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('entra em modo mini'), { type: 'mini-on', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('sai do modo mini'), { type: 'mini-off', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('fica por cima'), { type: 'mini-on', lang: 'pt' });
assert.deepStrictEqual(F.detectCommand('mostra-me as conexões'), { type: 'connections', lang: 'pt' });
assert.strictEqual(F.detectCommand('please expand on that'), null);
// formal toggle: Sir/senhor only when formal, Leo when explicitly off
assert.ok(F.connectionsSummary(model, 'en', true).endsWith('Sir.'));
assert.ok(F.connectionsSummary(model, 'en', false).endsWith('Leo.'));
assert.ok(F.connectionsSummary(model, 'pt', true).endsWith('senhor.'));
assert.ok(F.connectionsSummary(model, 'pt', false).endsWith('Leo.'));
assert.ok(!F.connectionsSummary(null, 'en').includes('undefined'));
// hostile storage getters cannot crash boot normalisation
const hostile = {}; Object.defineProperty(hostile, 'preset',
  { get() { throw new Error('boom'); } });
assert.deepStrictEqual(F.normalizeAvatar(hostile), { preset: 'arc', custom: '', migrated: true, migrated12: true, migrated13: true });
// zero coordinates on a secondary display are real coordinates
assert.strictEqual(F.clampBounds({ x: 0, y: 0, width: 280, height: 360 },
  { x: -1440, y: 0, width: 2880, height: 900 }).x, 0);
// Mac health: missing product never prints "undefined", disk sane
const h2 = F.systemHealthCheck({ ok: true, macos: { version: '15.1' },
  disk: { totalKB: 100, freeKB: 250 } }, 'en');
assert.ok(!h2.detail.includes('undefined') && h2.detail.includes('(100%)'));
assert.strictEqual(F.systemHealthCheck({ ok: true,
  disk: { totalKB: 100, freeKB: -5 } }, 'en').status, 'unknown');
// wiring regressions: failure never desyncs layout/window, scenes exclusive
assert.ok(app.includes("result === 'failed'"), 'mini IPC failure handled');
assert.ok(app.includes('settings.formalPersona'), 'connections summary honours formal');
assert.ok(main.includes('e.sender !== mainWin.webContents'), 'mini IPC sender checked');
assert.ok(main.includes('getNormalBounds'), 'maximized/fullscreen bounds restored');
assert.ok(!main.includes('getDisplayMedia'), 'no screen capture surface added');

console.log('floating.test.js: all assertions passed');

assert.deepStrictEqual(F.normalizeAvatar({preset:'arc'}),{preset:'arc',custom:'',migrated:true,migrated12:true,migrated13:true},'arc default migrates');
assert.strictEqual(F.DEFAULT_AVATAR.preset,'arc');
assert.deepStrictEqual(F.normalizeAvatar({preset:'arc',custom:'',migrated:true,migrated12:true,migrated13:true}),{preset:'arc',custom:'',migrated:true,migrated12:true,migrated13:true},'explicit Arc persists');
