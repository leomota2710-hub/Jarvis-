'use strict';
// Persistent private-speech setting and old recall phrases. Invented text only.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const I = require('../renderer/intelligence');

const app = () => fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
const html = () => fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
const speakSrc = () => {
  const src = app();
  return src.slice(src.indexOf('async function speak('), src.indexOf('async function ask('));
};

test('old questions from the previous detector stay out of shareable history', () => {
  const stored = [
    { role: 'user', content: 'O que voce sabe sobre marcador ficticio?' },
    { role: 'assistant', content: 'Resposta antiga sobre o marcador ficticio.' },
    { role: 'user', content: 'Lembras-te de marcador ficticio?' },
    { role: 'assistant', content: 'Outra resposta antiga sobre o marcador ficticio.' },
    { role: 'user', content: 'What time is the invented meeting?' },
    { role: 'assistant', content: 'The invented meeting is at noon.' }
  ];
  const before = JSON.stringify(stored);
  assert.equal(I.detectLocalIntent(stored[0].content), null);
  assert.equal(I.detectLocalIntent(stored[2].content), null);
  const shared = I.shareableHistory(stored);
  assert.equal(JSON.stringify(stored), before);
  assert.deepEqual(shared.map(m => m.content), [
    'What time is the invented meeting?',
    'The invented meeting is at noon.'
  ]);
  const summary = I.summariseTurns(stored, '2026-12-29');
  assert.match(summary, /invented meeting/);
  assert.doesNotMatch(summary, /marcador ficticio|sabe sobre|Lembras-te/);
});

test('private speech uses a persistent setting, not a conversation prompt', () => {
  const src = app();
  const speak = speakSrc();
  assert.match(html(), /id="sharingSettings"/);
  assert.equal(html().includes('cedarPrivateSpeech'), false);
  assert.match(speak, /notShared\(share, 'voice'\)/);
  assert.equal(speak.includes('confirm('), false);
  assert.equal(src.includes('approvePrivateSpeech'), false);
  assert.match(src, /function approveChat\(/);
  assert.match(src, /Authorize start of this mission/);
  assert.match(speak, /voice:\s*(?:'cedar'|JarvisVoice\.TTS_VOICE)/);
  assert.equal(speak.includes('speakSystem('), false);
});
