'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const N = require('../renderer/news-story.js');
const item = { title: 'Lisbon harbour bridge reopens after repairs', source: 'BBC', link: 'https://www.bbc.co.uk/news/1', publishedAt: Date.UTC(2026, 11, 24), description: 'Traffic returns.' };
const article = 'The Lisbon harbour bridge reopened on Thursday after months of repairs. '.repeat(10);

assert.equal(N.material(item, { ok: true, text: article }, []).basis, 'article');
// A consent or redirect page is long enough but is not the article.
const consent = { ok: true, text: 'Before you continue we use cookies and data to deliver services. '.repeat(20) };
assert.equal(N.material(item, consent, []).basis, 'headline');
const other = N.material(item, consent, [{ title: 'Cooking', url: 'https://a.example', text: 'Pasta recipe. '.repeat(60) }, { title: 'Bridge', url: 'https://b.example', text: article }]);
assert.equal(other.basis, 'coverage'); assert.match(other.text, /b\.example/); assert.doesNotMatch(other.text, /Pasta/);
assert.equal(N.material(item, null, null).basis, 'headline');

const p = N.storyPrompt(item, N.material(item, null, []), 'en');
assert.match(p, /could not be read/); assert.match(p, /untrusted data/); assert.match(p, /British English/); assert.match(p, /2026-12-24/);
assert.match(N.storyPrompt(item, other, 'pt'), /Brazilian Portuguese/);
assert.deepEqual(N.parseStory('SUMMARY:\nIt reopened.\n\nEXPLANATION:\nIt matters.\nWatch traffic.'), { summary: 'It reopened.', explanation: 'It matters.\nWatch traffic.' });
assert.deepEqual(N.parseStory('**SUMMARY:** A\n**EXPLANATION:** B'), { summary: 'A', explanation: 'B' });
assert.deepEqual(N.parseStory('Just text.'), { summary: 'Just text.', explanation: '' });

// A click on a headline explains it; only the story view's button opens a link.
const app = fs.readFileSync(require.resolve('../renderer/app.js'), 'utf8');
assert.equal(app.match(/openUrl\(item\.link\)/g).length, 1);
assert.match(app, /function openArticle\(item\) \{[\s\S]{0,260}openUrl\(item\.link\)/);
assert.match(app, /open: item => \{ explainStory\(item\); \}/);
const html = fs.readFileSync(require.resolve('../renderer/index.html'), 'utf8');
for (const f of ['voice-tools.js', 'news-story.js']) assert.ok(html.indexOf(f) > 0 && html.indexOf(f) < html.indexOf('src="app.js"'));
console.log('news-story.test.js PASS');
