'use strict';
// English by default; Portuguese only while he has asked for it.
const assert = require('node:assert/strict');
const P = require('../renderer/personality.js');

const ask = { pt: ['fala em português', 'Jarvis, fale português por favor', 'can you speak Portuguese?', 'switch to Portuguese',
  'em português', 'muda o idioma para português', 'quero que você fale em português', 'a partir de agora fala em português',
  'fala comigo em português', 'speak to me in Portuguese', 'pode falar em português?'],
en: ['volta pro inglês', 'speak English', 'in English please', 'stop speaking Portuguese', 'não fale português', 'volte a falar em inglês'] };
for (const [lang, lines] of Object.entries(ask))
  for (const line of lines) assert.equal(P.detectLanguageRequest(line), lang, line);
for (const line of ['do you speak Portuguese?', 'você fala português?', 'translate this to Portuguese', 'mostre as notícias em português',
  'how do you say cat in Portuguese', 'quero aprender inglês', 'mostre as notícias', '', null])
  assert.equal(P.detectLanguageRequest(line), null, String(line));

assert.equal(P.activeLanguage('auto'), 'en');
assert.equal(P.activeLanguage('en-GB'), 'en');
assert.equal(P.activeLanguage('pt-BR'), 'pt');
P.setRequestedLanguage('pt');
for (const pin of ['auto', 'en-GB']) {
  assert.equal(P.activeLanguage(pin), 'pt');
  assert.match(P.buildSystemPrompt(null, null, { replyLanguage: pin }), /Reply in natural Brazilian Portuguese until he asks for English/);
  assert.match(P.buildVoiceInstructions(null, { replyLanguage: pin }), /Speak in natural Brazilian Portuguese/);
}
P.setRequestedLanguage('en');
assert.equal(P.activeLanguage('pt-BR'), 'en');
P.setRequestedLanguage('anything else');
assert.equal(P.activeLanguage('pt-BR'), 'pt');

// The female profile changes the delivery only; the rules are untouched.
const him = P.buildVoiceInstructions(null, {}), her = P.buildVoiceInstructions(null, { feminine: true });
assert.match(him, /masculine/); assert.doesNotMatch(her, /masculine|baritone/); assert.match(her, /feminine, refined British accent/);
assert.equal(her.slice(her.indexOf('Approval gates')), him.slice(him.indexOf('Approval gates')));
assert.doesNotMatch(P.buildTtsInstructions({ feminine: true }), /masculine|baritone/);
const V = require('../renderer/voice.js');
assert.equal(V.normalizeVoiceProfile('marin'), 'marin'); assert.equal(V.normalizeVoiceProfile('toString'), 'cedar');
assert.ok(V.isFeminineVoice('marin')); assert.ok(!V.isFeminineVoice('cedar')); assert.ok(!V.isFeminineVoice('bad'));
console.log('language-request.test.js PASS');
