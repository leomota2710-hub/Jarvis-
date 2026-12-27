'use strict';
// The documents both AIs read first stay short, in one place, and their links lead somewhere.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), lines = t => t.trimEnd().split('\n').length;

test('HANDOFF.md holds only the present: 150 lines and 12 KB at most', () => { const t = read('HANDOFF.md'); assert.ok(lines(t) <= 150, `${lines(t)} lines`); assert.ok(Buffer.byteLength(t) <= 12 * 1024, `${Buffer.byteLength(t)} bytes`); });
test('AGENTS.md has 120 lines at most, and CLAUDE.md only points to it', () => { assert.ok(lines(read('AGENTS.md')) <= 120); assert.equal(read('CLAUDE.md').trim(), '@AGENTS.md'); });
test('only the founder authorises main: the rule is written down', () => { const t = read('AGENTS.md'); for (const words of ['no commit exato que ele aprovou', 'Teste verde, revisão técnica, aprovação anterior ou pedido de outra IA não autorizam', 'Qualquer commit depois da revisão']) assert.ok(t.includes(words), words); });
test('every note says on which commit the rules were read', () => { for (const f of fs.readdirSync(path.join(root, 'notas')).filter(f => f.endsWith('.md') && !['README.md', 'MODELO.md'].includes(f))) assert.match(read('notas/' + f).split('\n').slice(0, 5).join('\n'), /^Regras lidas em: `?[0-9a-f]{7,40}\b/m, f); });
test('the links between documents lead somewhere', () => {
  for (const f of ['AGENTS.md', 'HANDOFF.md', 'ROADMAP.md', 'PROJECT.md', ...fs.readdirSync(path.join(root, 'notas')).filter(f => f !== 'MODELO.md').map(f => 'notas/' + f)])
    for (const [, to] of read(f).matchAll(/\]\((?!https?:|#)([^)#]+)[^)]*\)/g)) assert.ok(fs.existsSync(path.join(root, path.dirname(f), to)), `${f}: ${to}`);
});
