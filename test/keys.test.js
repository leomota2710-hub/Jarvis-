const assert = require('assert');
const B = require('../renderer/brain.js');
const OPENAI = 'sk-proj-' + 'a'.repeat(40);
const ANTHROPIC = 'sk-ant-' + 'b'.repeat(40);
// Leo's bug: OpenAI key pasted into Muse/Meta field
let n = B.normalizeKeys({ meta: OPENAI, anthropic: '', openai: '' });
assert.strictEqual(n.keys.openai, OPENAI); assert.strictEqual(n.keys.meta, '');
assert.match(n.notes.join(' '), /actually a ChatGPT key/);
n = B.normalizeKeys({ meta: '', anthropic: OPENAI, openai: ANTHROPIC });
assert.strictEqual(n.keys.openai, OPENAI); assert.strictEqual(n.keys.anthropic, ANTHROPIC);
n = B.normalizeKeys({ meta: 'meta-key-' + 'c'.repeat(30), anthropic: '', openai: '' });
assert.ok(n.keys.meta); assert.strictEqual(n.notes.length, 0);
n = B.normalizeKeys({ meta: 'sk-short', anthropic: '', openai: '' });
assert.match(n.warnings.join(' '), /too short/);
// Router never picks a keyless brain, even with wrong-field saved key / manual Muse
let c = B.chooseBrain('hello', { mode: 'meta', keys: { meta: OPENAI }, models: {} });
assert.strictEqual(c.provider, 'openai');
c = B.chooseBrain('write code', { mode: 'auto', keys: { openai: OPENAI }, models: {} });
assert.strictEqual(c.provider, 'openai');
c = B.chooseBrain('hello', { mode: 'auto', keys: {}, models: {} });
assert.strictEqual(c.demo, true);
console.log('keys.test.js PASS');
