'use strict';
const assert = require('assert');
const M = require('../renderer/markdown.js');

// Bold/italic/code render (Leo's live photo showed raw ** marks)
assert.strictEqual(M.render('**A raise can make you poorer**'),
  '<p><strong>A raise can make you poorer</strong></p>');
assert.ok(M.render('a *little* _dry_ humour').includes('<em>little</em>'));
assert.ok(M.render('a *little* _dry_ humour').includes('<em>dry</em>'));
assert.ok(M.render('use `npm start` now').includes('<code>npm start</code>'));
assert.ok(M.render('**Video idea:** do this').includes('<strong>Video idea:</strong>'));

// XSS: raw HTML from a model is escaped, never emitted
const evil = M.render('<script>alert(1)</script> <img src=x onerror=alert(2)>');
assert.ok(!evil.includes('<script>') && !evil.includes('<img'), evil);
assert.ok(evil.includes('&lt;script&gt;'));
assert.ok(!M.render('"><svg onload=alert(1)>').includes('<svg'));
assert.ok(!M.render('[click](javascript:alert(1))').includes('<a'));
assert.ok(!M.render('[click](https://example.com)').includes('href'));
assert.strictEqual(M.render('[click](https://example.com)'), '<p>click</p>');
assert.ok(!M.render('![x](https://example.com/a.png)').includes('<img'));
// Formatting cannot smuggle tags: only fixed tags are emitted
const mixed = M.render('**<b>bold</b>** and `<i>code</i>`');
assert.ok(mixed.includes('<strong>&lt;b&gt;bold&lt;/b&gt;</strong>'), mixed);
assert.ok(mixed.includes('<code>&lt;i&gt;code&lt;/i&gt;</code>'), mixed);
// ** inside code stays literal
assert.ok(M.render('`**not bold**`').includes('<code>**not bold**</code>'));

// Lists, headings, quotes, fences, paragraphs
assert.strictEqual(M.render('- one\n- two'), '<ul><li>one</li><li>two</li></ul>');
assert.strictEqual(M.render('1. one\n2. two'), '<ol><li>one</li><li>two</li></ol>');
assert.ok(M.render('## Plan').startsWith('<h4>Plan</h4>') ||
          M.render('## Plan').startsWith('<h3>Plan</h3>'));
assert.strictEqual(M.render('> quoted **words**'),
  '<blockquote>quoted <strong>words</strong></blockquote>');
assert.strictEqual(M.render('```\n<b>x</b>\n```'),
  '<pre><code>&lt;b&gt;x&lt;/b&gt;</code></pre>');
assert.strictEqual(M.render('one\n\ntwo'), '<p>one</p><p>two</p>');
assert.strictEqual(M.render('one\ntwo'), '<p>one<br>two</p>');
assert.strictEqual(M.render(''), '');
assert.strictEqual(M.render(null), '');
assert.strictEqual(M.escapeHtml('<a href="x">&\''), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
// Underscores inside words (snake_case) are not italics
assert.ok(!M.render('jarvis_memory file').includes('<em>'));

// Stash-placeholder collision: control chars in model text are stripped
assert.ok(!M.render('\u00010\u0002 `x`').includes('<code>x</code><code>'));
console.log('markdown.test.js PASS');
