'use strict';
// Review fixes after 3f6b85b7. Invented phrases only.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createNotes } = require('../notes');
const { readVault } = require('../vault-read');
const { createPresence } = require('../cortex/identity');
const { looksLike } = require('../cortex/decisions');
const I = require('../renderer/intelligence');

const app = () => fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
const speakSrc = () => {
  const src = app();
  return src.slice(src.indexOf('async function speak('), src.indexOf('async function ask('));
};

test('Cedar is the only spoken voice, and a failed Cedar reply stays in writing', () => {
  const speak = speakSrc();
  assert.match(speak, /voice:\s*(?:'cedar'|JarvisVoice\.TTS_VOICE)/);
  assert.equal(speak.includes('speakSystem('), false);
  assert.equal(speak.includes('synthesizeSpeechWithLocalFallback'), false);
  assert.equal(speak.includes('Mac voice'), false);
  assert.equal(speak.includes('voz do Mac'), false);
  assert.match(speak, /allow\(/);
  assert.match(speak, /paidRoom\(/);
  assert.match(app(), /liveHeld\s*=\s*true/);
});

test('private memory speech needs authorization and sends only the spoken text', () => {
  const speak = speakSrc();
  assert.match(speak, /private/);
  assert.match(speak, /notShared\(share, 'voice'\)/);
  assert.equal(speak.includes('confirm('), false);
  assert.match(speak, /providerCall\('speak'/);
  assert.match(speak, /holdId/);
  const priv = speak.slice(speak.indexOf('private'));
  assert.match(speak, /voice:\s*(?:'cedar'|JarvisVoice\.TTS_VOICE)/);
  assert.doesNotMatch(priv, /history:/);
  assert.equal(speak.includes('apiKey'), false);
  const src = app();
  assert.match(src, /speak\(reply,\s*true,[\s\S]{0,80}private:\s*true/);
});

test('old private recall stays in the stored history and out of providers, summaries and voice context', () => {
  const stored = [
    { role: 'user', content: 'O que você lembra sobre o marcador inventado?' },
    { role: 'assistant', content: 'Da memória partilhada, senhor:\n\n**Notes/Marker.md**\nmarcador inventado secreto' },
    { role: 'user', content: 'What time is the invented meeting?' },
    { role: 'assistant', content: 'The invented meeting is at noon.' }
  ];
  const before = JSON.stringify(stored);
  const shared = I.shareableHistory(stored);
  assert.equal(JSON.stringify(stored), before);
  assert.deepEqual(shared.map(m => m.content), [
    'What time is the invented meeting?',
    'The invented meeting is at noon.'
  ]);
  const summary = I.summariseTurns(stored, '2026-12-29');
  assert.match(summary, /invented meeting/);
  assert.doesNotMatch(summary, /marcador inventado|lembra sobre|memória partilhada/);
  const src = app();
  assert.match(src, /shareableHistory/);
  assert.match(src, /history:\s*brainHistory\(\)/);
  assert.match(src, /brainHistory\(\)\.slice\(-12\)/);
  assert.equal(src.includes('history = JarvisIntelligence.shareableHistory'), false);
});

test('voice and text excerpts stay within 160 and 900, including decomposed text and a path-only match', async t => {
  const body = ('cafe\u0301 ').repeat(220);
  assert.ok(body.length > 900);
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'memory-review-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'Sport'), { recursive: true });
  fs.writeFileSync(path.join(root, 'Sport', 'Turquesa.md'), '# Path only\n' + body);
  const state = { at: 1e6 };
  const key = createPresence({ now: () => state.at, typed: 5000, talk: 120000 });
  const notes = createNotes({
    resolve: async p => p === root ? root : null,
    read: async r => readVault(r),
    hidden: looksLike,
    recording: () => false,
    clicked: () => false,
    typed: v => key.take(v)
  });
  key.touch();
  const voice = await notes.search({ vaultPath: root, query: 'turquesa', recall: true, voice: true });
  key.touch();
  const chat = await notes.search({ vaultPath: root, query: 'turquesa', recall: true });
  assert.equal(voice.ok, true);
  assert.equal(chat.ok, true);
  assert.equal(voice.rows.length, 1);
  assert.ok((voice.rows[0].snippet || '').length <= 160, 'voice ' + (voice.rows[0].snippet || '').length);
  assert.ok((chat.rows[0].excerpt || '').length <= 900, 'text ' + (chat.rows[0].excerpt || '').length);
  assert.equal(/[\u0300-\u036f]/.test((voice.rows[0].snippet || '').slice(-1)), false);
  assert.equal(/[\u0300-\u036f]/.test((chat.rows[0].excerpt || '').slice(-1)), false);
  const directVoice = I.recallExcerpt({ path: 'Sport/Turquesa.md', text: body }, 'turquesa', 160);
  const directText = I.recallExcerpt({ path: 'Sport/Turquesa.md', text: body }, 'turquesa', 900);
  assert.ok(directVoice.length <= 160, 'direct voice ' + directVoice.length);
  assert.ok(directText.length <= 900, 'direct text ' + directText.length);
});
