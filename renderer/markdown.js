// Jarvis safe markdown (v0.16.0): renders a small, safe subset of
// markdown in Jarvis replies (bold/italic/lists/code/headings/
// blockquotes) instead of showing raw ** marks. XSS-safe by
// construction: all model text is HTML-escaped FIRST, code spans
// are extracted before any formatting, and the only tags emitted
// are the fixed ones below — no raw HTML, no links, no images
// from model output can ever reach the DOM.
// Pure logic: renderer (window.JarvisMarkdown) and Node tests.
(function (global) {
  'use strict';

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Inline formatting on ALREADY-escaped text. Code spans are
  // stashed first so ** inside `code` stays literal.
  function inline(escaped) {
    const stash = [];
    let s = escaped.replace(/`([^`\n]+)`/g, (_, code) => {
      stash.push('<code>' + code + '</code>');
      return '\u0001' + (stash.length - 1) + '\u0002';
    });
    // Links/images never become elements: keep only the visible
    // text (model output must not navigate Leo anywhere).
    s = s.replace(/!?\[([^\]\n]{0,300})\]\([^)\n]{0,500}\)/g, '$1');
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^_\w])_([^_\n]+)_(?![\w])/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
    return s.replace(/\u0001(\d+)\u0002/g, (_, i) => stash[Number(i)] || '');
  }

  // Block rendering: fenced code, headings, lists, blockquotes,
  // paragraphs. Anything unrecognised stays plain escaped text.
  function render(text) {
    const src = String(text == null ? '' : text)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
      .replace(/\r\n?/g, '\n');
    const lines = src.split('\n');
    const out = [];
    let para = [], list = null, quote = [], fence = null;
    const flushPara = () => {
      if (para.length) out.push('<p>' + para.map(l => inline(escapeHtml(l))).join('<br>') + '</p>');
      para = [];
    };
    const flushList = () => {
      if (list) out.push('<' + list.tag +
        (list.tag === 'ol' && list.start > 1 ? ' start="' + list.start + '"' : '') + '>' +
        list.items.map(i => '<li>' + inline(escapeHtml(i)) + '</li>').join('') +
        '</' + list.tag + '>');
      list = null;
    };
    const flushQuote = () => {
      if (quote.length) out.push('<blockquote>' +
        quote.map(l => inline(escapeHtml(l))).join('<br>') + '</blockquote>');
      quote = [];
    };
    const flushAll = () => { flushPara(); flushList(); flushQuote(); };

    for (const line of lines) {
      if (fence !== null) {
        if (/^\s*```/.test(line)) {
          out.push('<pre><code>' + escapeHtml(fence.join('\n')) + '</code></pre>');
          fence = null;
        } else fence.push(line);
        continue;
      }
      if (/^\s*```/.test(line)) { flushAll(); fence = []; continue; }
      const heading = line.match(/^(#{1,4})\s+(.*)$/);
      const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
      const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
      const quoted = line.match(/^\s*>\s?(.*)$/);
      if (!line.trim()) { flushAll(); continue; }
      if (heading) {
        flushAll();
        const level = Math.min(4, heading[1].length + 2); // h3..h4 in chat
        out.push('<h' + level + '>' + inline(escapeHtml(heading[2].trim())) + '</h' + level + '>');
      } else if (bullet || numbered) {
        flushPara(); flushQuote();
        const tag = bullet ? 'ul' : 'ol';
        if (!list || list.tag !== tag) { flushList();
          list = { tag, items: [], start: numbered ? Number(numbered[1]) : 1 }; }
        list.items.push((bullet ? bullet[1] : numbered[2]).trim());
      } else if (quoted) {
        flushPara(); flushList(); quote.push(quoted[1]);
      } else {
        flushList(); flushQuote(); para.push(line.trim());
      }
    }
    if (fence !== null) out.push('<pre><code>' + escapeHtml(fence.join('\n')) + '</code></pre>');
    flushAll();
    return out.join('');
  }

  const api = { escapeHtml, render };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisMarkdown = api;
})(typeof window !== 'undefined' ? window : globalThis);
