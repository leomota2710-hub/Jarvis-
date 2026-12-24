'use strict';
// Read-only look at one Gmail inbox over IMAP. It opens the mailbox with
// EXAMINE (nothing can be marked, moved or deleted), and fetches only sender,
// subject and date. Message bodies are never requested. What counts as
// important is Gmail's own marking, so no AI model reads the mail.
const tls = require('node:tls');
const HOST = 'imap.gmail.com', PORT = 993, TIMEOUT = 15000, MAX_BYTES = 1000000;
const UNREAD = 'in:inbox is:unread newer_than:2d -category:promotions -category:social';
const IMPORTANT = 'in:inbox is:unread newer_than:3d {is:important is:starred} -category:promotions -category:social';

const validUser = v => typeof v === 'string' && v.length <= 254 && /^[^\s@"\\\x00-\x1f]+@[^\s@"\\\x00-\x1f]+\.[^\s@"\\\x00-\x1f]+$/.test(v);
// Google shows app passwords as four groups of four letters.
const cleanPassword = v => typeof v === 'string' && /^[a-z]{16}$/i.test(v.replace(/\s+/g, '')) ? v.replace(/\s+/g, '') : null;
const fail = code => Object.assign(Error(code), { code });

function decodeWords(raw) {
  // Raw 8-bit headers are UTF-8 today; encoded words name their charset.
  const s = Buffer.from(raw, 'latin1').toString('utf8').replace(/(\?=)\s+(=\?)/g, '$1$2');
  return s.replace(/=\?([^?*\s]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi, (all, charset, kind, text) => {
    try {
      const bytes = kind.toLowerCase() === 'b' ? Buffer.from(text, 'base64')
        : Buffer.from(text.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (_m, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
      return new TextDecoder(charset).decode(bytes);
    } catch { return all; }
  });
}
const plain = (s, max) => decodeWords(s).replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
// Sign-in codes sent by email are never shown, spoken or passed on.
const hideCodes = s => /\b(code|codigo|código|otp|pin|verification|verifica\w*|passcode|senha)\b/i.test(s) ? s.replace(/\b(?=[A-Z0-9-]*\d)[A-Z0-9]{2,}(?:-[A-Z0-9]+)*\b/g, m => m.replace(/-/g, '').length >= 4 ? '••••' : m) : s;
function parseHeaders(text) {
  const out = {};
  for (const line of text.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const m = /^(from|subject|date):\s*(.*)$/i.exec(line);
    if (m && !(m[1].toLowerCase() in out)) out[m[1].toLowerCase()] = m[2];
  }
  const from = plain(out.from || '', 300), named = /^"?([^"<]*?)"?\s*<([^>]*)>/.exec(from);
  const at = Date.parse(out.date || '');
  return { from: ((named && (named[1].trim() || named[2])) || from).slice(0, 80), subject: hideCodes(plain(out.subject || '', 160)), date: Number.isFinite(at) ? at : null };
}

// One request at a time. A response is a list of parts, where text sent as a
// counted literal is kept apart, so mail content can never pass for a reply.
function session(socket) {
  let buffer = Buffer.alloc(0), received = 0, waiting = null, dead = null, n = 0;
  let parts = [], line = '';
  function pump() {
    while (waiting) {
      const end = buffer.indexOf('\r\n');
      if (end < 0) return;
      const text = buffer.toString('latin1', 0, end), literal = /\{(\d+)\}$/.exec(text);
      if (literal) {
        const size = Number(literal[1]);
        if (size > MAX_BYTES) return stop(fail('protocol'));
        if (buffer.length < end + 2 + size) return;
        line += text.slice(0, literal.index);
        parts.push({ line, literal: buffer.toString('latin1', end + 2, end + 2 + size) }); line = '';
        buffer = buffer.subarray(end + 2 + size);
        continue;
      }
      buffer = buffer.subarray(end + 2); line += text;
      const full = line; line = '';
      const done = waiting.tag ? new RegExp('^' + waiting.tag + ' (OK|NO|BAD)\\b', 'i').exec(full) : /^\* (OK|PREAUTH|BYE)\b/i.exec(full);
      if (!done) { parts.push({ line: full }); continue; }
      const { resolve, reject, code } = waiting, got = parts;
      waiting = null; parts = [];
      if (/^(OK|PREAUTH)$/i.test(done[1])) resolve(got); else reject(fail(code));
    }
  }
  function stop(err) { dead = dead || err; if (waiting) { const { reject } = waiting; waiting = null; reject(dead); } socket.destroy(); }
  socket.on('data', chunk => {
    received += chunk.length;
    if (received > MAX_BYTES) return stop(fail('protocol'));
    buffer = Buffer.concat([buffer, chunk]); pump();
  });
  socket.on('error', () => stop(fail('offline')));
  socket.on('close', () => stop(fail('offline')));
  const wait = (tag, code) => new Promise((resolve, reject) => { if (dead) return reject(dead); waiting = { tag, code, resolve, reject }; pump(); });
  return {
    greeting: () => wait('', 'offline'), stop,
    send(command, code = 'protocol') { const tag = 'J' + (++n), reply = wait(tag, code); if (!dead) socket.write(tag + ' ' + command + '\r\n'); return reply; }
  };
}
const quote = s => '"' + s.replace(/[\\"]/g, '\\$&') + '"';
const ids = parts => (parts.map(p => /^\* SEARCH\b(.*)$/i.exec(p.line)).find(Boolean)?.[1].match(/\d+/g) || []).map(Number);

async function readInbox({ user, password }, { connect = tls.connect, max = 5, loginOnly = false } = {}) {
  const pass = cleanPassword(password);
  if (!validUser(user) || !pass) return { ok: false, error: 'invalid' };
  const socket = connect({ host: HOST, port: PORT, servername: HOST });
  const imap = session(socket), timer = setTimeout(() => imap.stop(fail('timeout')), TIMEOUT);
  try {
    await imap.greeting();
    await imap.send('LOGIN ' + quote(user) + ' ' + quote(pass), 'login');
    if (loginOnly) return { ok: true };
    await imap.send('EXAMINE INBOX');
    const search = async q => ids(await imap.send('SEARCH X-GM-RAW ' + quote(q)));
    const unread = await search(UNREAD), important = await search(IMPORTANT), items = [];
    if (important.length) {
      const wanted = important.sort((a, b) => b - a).slice(0, max);
      const rows = await imap.send('FETCH ' + wanted.join(',') + ' (BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])');
      for (const r of rows) if (r.literal && /^\* \d+ FETCH\b/i.test(r.line)) items.push({ id: Number(/\d+/.exec(r.line)[0]), ...parseHeaders(r.literal) });
      items.sort((a, b) => b.id - a.id);
    }
    return { ok: true, unread: new Set([...unread, ...important]).size, importantCount: important.length, important: items.map(({ id, ...rest }) => rest), checkedAt: Date.now() };
  } catch (err) { return { ok: false, error: ['login', 'timeout', 'offline'].includes(err.code) ? err.code : 'protocol' }; }
  finally { clearTimeout(timer); imap.stop(fail('offline')); }
}
module.exports = { readInbox, parseHeaders, validUser, cleanPassword, HOST };
