// Jarvis optional local voice provider (e.g. VoiceStudio, the
// open-source local ElevenLabs alternative): an OpenAI-compatible
// speech endpoint on Leo's own machine / private network.
// Default OFF. Classic TTS only — real-time voice is unchanged.
// The OpenAI key is NEVER sent to this provider: no auth header.
// Works in renderer, Electron main (require) and Node tests
// (mocked fetch, no live calls).
(function (global) {
  'use strict';

  // window.fetch throws "Illegal invocation" when extracted and
  // called with the wrong receiver (Leo live on v0.9 realtime:
  // this._fetch = global.fetch, then this._fetch() ran with the
  // client as `this`, not Window). Bind fetch — injected or
  // global — to the global object before it is ever called.
  function bindFetch(fetchImpl) {
    return typeof fetchImpl === 'function' ? fetchImpl.bind(global) : fetchImpl;
  }

  const DEFAULT_BASE_URL = 'http://127.0.0.1:3900/v1';
  const DEFAULT_LOCAL_VOICE = { enabled: false, baseUrl: DEFAULT_BASE_URL, voice: '' };
  // OpenAI-compatible servers expect a model field; the local server
  // picks its own engine/voice, so this is a compatibility token,
  // not a claim about which model runs there.
  const LOCAL_TTS_MODEL = 'tts-1';
  const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
  const MAX_VOICE_CHARS = 100;

  // ---------- private / localhost host validation ----------
  function ipv4Octets(host) {
    const parts = String(host).split('.');
    if (parts.length !== 4) return null;
    const octets = parts.map(p => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
    return octets.every(n => Number.isInteger(n) && n >= 0 && n <= 255) ? octets : null;
  }
  function isPrivateIPv4(o) {
    if (!o) return false;
    if (o[0] === 127) return true;                       // loopback /8
    if (o[0] === 10) return true;                        // private /8
    if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) return true; // private /12
    if (o[0] === 192 && o[1] === 168) return true;       // private /16
    if (o[0] === 169 && o[1] === 254) return true;       // link-local /16
    return false; // 0.0.0.0/8, CGNAT, public, multicast, reserved: no
  }
  // Expand an IPv6 literal (no brackets, optional zone stripped by
  // caller rejection) to 8 groups, or null when malformed. Embedded
  // dotted IPv4 tail (e.g. ::ffff:127.0.0.1) is supported.
  function ipv6Groups(host) {
    let h = String(host).toLowerCase();
    const v4 = h.match(/(\d+\.\d+\.\d+\.\d+)$/);
    if (v4) {
      const o = ipv4Octets(v4[1]);
      if (!o) return null;
      h = h.slice(0, h.length - v4[1].length) +
        ((o[0] << 8) | o[1]).toString(16) + ':' + ((o[2] << 8) | o[3]).toString(16);
    }
    const halves = h.split('::');
    if (halves.length > 2) return null;
    const parse = (s) => s === '' ? [] : s.split(':').map(g =>
      (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
    let groups;
    if (halves.length === 2) {
      const left = parse(halves[0]), right = parse(halves[1]);
      if (left.length + right.length > 7) return null;
      groups = left.concat(new Array(8 - left.length - right.length).fill(0), right);
    } else {
      groups = parse(h);
      if (groups.length !== 8) return null;
    }
    return groups.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? groups : null;
  }
  function isPrivateIPv6(g) {
    if (!g) return false;
    if (g.every(n => n === 0)) return false;             // :: unspecified
    if (g.slice(0, 7).every(n => n === 0) && g[7] === 1) return true; // ::1
    if ((g[0] & 0xfe00) === 0xfc00) return true;         // fc00::/7 unique-local
    if ((g[0] & 0xffc0) === 0xfe80) return true;         // fe80::/10 link-local
    // IPv4-mapped ::ffff:a.b.c.d — judge the embedded address.
    if (g.slice(0, 5).every(n => n === 0) && g[5] === 0xffff)
      return isPrivateIPv4([g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff]);
    return false;
  }
  function isPrivateHost(hostname) {
    // URL.hostname keeps [brackets] around IPv6 literals.
    const host = String(hostname || '').toLowerCase().replace(/\.$/, '')
      .replace(/^\[(.*)\]$/, '$1');
    if (!host) return false;
    if (host === 'localhost' || host.endsWith('.localhost')) return true;
    const v4 = ipv4Octets(host);
    if (v4) return isPrivateIPv4(v4);
    if (host.includes(':')) return isPrivateIPv6(ipv6Groups(host));
    // Any other DNS name (incl. .local / LAN names) is refused: it
    // could resolve publicly, and Jarvis cannot prove otherwise.
    // Use the machine's private IP address instead.
    return false;
  }

  // Validate + normalise a base URL. Returns
  // {ok:true, baseUrl} or {ok:false, error}. Localhost/private only,
  // http(s) only, no credentials/query/fragment. A pasted full
  // .../audio/speech endpoint is trimmed back to the base.
  function validateLocalVoiceUrl(raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (!text) return { ok: false, error: 'Local voice URL is empty. Use e.g. ' + DEFAULT_BASE_URL + '.' };
    let url;
    try { url = new URL(text); } catch {
      return { ok: false, error: 'Local voice URL is not a valid URL: "' + text + '". Use e.g. ' + DEFAULT_BASE_URL + '.' };
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:')
      return { ok: false, error: 'Local voice URL must start with http:// or https://.' };
    if (url.username || url.password)
      return { ok: false, error: 'Local voice URL must not contain a username or password.' };
    if (url.search || url.hash)
      return { ok: false, error: 'Local voice URL must not contain a query string or fragment.' };
    if (!isPrivateHost(url.hostname))
      return { ok: false, error: 'Local voice must be on this Mac or your private network ' +
        '(localhost, 127.x, 10.x, 172.16–31.x, 192.168.x). "' + url.hostname +
        '" is not private, so Jarvis will not send your text there. Use the machine\'s private IP address.' };
    let path = url.pathname.replace(/\/+$/, '');
    if (/\/audio\/speech$/i.test(path)) path = path.replace(/\/audio\/speech$/i, '');
    return { ok: true, baseUrl: url.origin + path };
  }

  // Settings normalisation for boot/storage: default OFF, only an
  // explicit true enables, an invalid URL disables (never silently
  // sends text somewhere unvalidated), voice name trimmed/capped.
  // The typed URL is preserved so Leo can fix it in Settings.
  function normalizeLocalVoice(raw) {
    const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    // Only a MISSING baseUrl defaults. A present-but-blank/non-string
    // value is corrupt storage: disable, never silently substitute
    // the default endpoint Leo did not ask for.
    const baseUrl = src.baseUrl === undefined ? DEFAULT_BASE_URL
      : typeof src.baseUrl === 'string' ? src.baseUrl.trim() : '';
    const check = validateLocalVoiceUrl(baseUrl);
    return {
      enabled: src.enabled === true && check.ok,
      baseUrl: check.ok ? check.baseUrl : baseUrl,
      voice: typeof src.voice === 'string' ? src.voice.trim().slice(0, MAX_VOICE_CHARS) : ''
    };
  }

  function endpoint(baseUrl, suffix) {
    const check = validateLocalVoiceUrl(baseUrl);
    if (!check.ok) { const e = new Error(check.error); e.code = 'local-voice-url'; throw e; }
    return check.baseUrl + suffix;
  }

  // The abort timer stays armed while `consume(res)` reads the
  // body: a server that sends headers then stalls must not wedge
  // the voice loop, and the size cap below is enforced while
  // streaming, not after an unbounded download.
  async function fetchWithTimeout(fetchImpl, url, opts, timeoutMs, consume) {
    const run = async (signal) => {
      const res = await fetchImpl(url, signal
        ? Object.assign({}, opts, { signal }) : opts);
      return consume ? consume(res) : res;
    };
    if (typeof AbortController === 'undefined') return run(null);
    const ctrl = new AbortController();
    // No unref(): the timeout is the bound that frees a hung
    // request, so it must keep the process honest until it fires.
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 30000);
    try { return await run(ctrl.signal); }
    catch (err) {
      if (err && err.name === 'AbortError') {
        const e = new Error('local voice timed out');
        e.code = 'local-voice-timeout'; throw e;
      }
      throw err;
    } finally { clearTimeout(timer); }
  }
  function headerOf(res, name) {
    return (res.headers && res.headers.get) ? res.headers.get(name) : null;
  }
  // Read a response body with a hard byte cap. Streams when the
  // fetch implementation supports it; mocked arrayBuffer() bodies
  // are size-checked after the fact (tests only).
  async function readBounded(res, maxBytes, what) {
    const declared = Number(headerOf(res, 'content-length'));
    if (Number.isFinite(declared) && declared > maxBytes) {
      const e = new Error('local voice sent back implausibly large ' + what);
      e.code = 'local-voice'; throw e;
    }
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks = []; let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          try { await reader.cancel(); } catch { /* already failing */ }
          const e = new Error('local voice sent back implausibly large ' + what);
          e.code = 'local-voice'; throw e;
        }
        chunks.push(value);
      }
      const out = new Uint8Array(total); let off = 0;
      for (const c of chunks) { out.set(c, off); off += c.byteLength; }
      return out.buffer;
    }
    const buf = typeof res.arrayBuffer === 'function' ? await res.arrayBuffer()
      : new TextEncoder().encode(typeof res.text === 'function' ? await res.text()
        : JSON.stringify(await res.json())).buffer;
    if (buf && buf.byteLength > maxBytes) {
      const e = new Error('local voice sent back implausibly large ' + what);
      e.code = 'local-voice'; throw e;
    }
    return buf;
  }

  // opts: {text, baseUrl, voice, fetchImpl, timeoutMs}
  // POST {base}/audio/speech, OpenAI-compatible body, NO auth header
  // (the OpenAI key must never reach a local server).
  // Returns {audio, contentType, provider:'local', modelUsed}.
  async function synthesizeLocalSpeech(opts) {
    const text = String((opts && opts.text) || '').trim();
    if (!text) throw new Error('Nothing to say out loud, Leo.');
    if (text.length > 4000) throw new Error('That reply is too long to speak in one go, Leo.');
    const url = endpoint(opts && opts.baseUrl, '/audio/speech');
    const fetchImpl = bindFetch((opts && opts.fetchImpl) || global.fetch);
    if (typeof fetchImpl !== 'function') {
      const e = new Error('no fetch available for local voice'); e.code = 'local-voice'; throw e;
    }
    const body = { model: LOCAL_TTS_MODEL, input: text, response_format: 'mp3' };
    const voice = typeof (opts && opts.voice) === 'string' ? opts.voice.trim() : '';
    if (voice) body.voice = voice.slice(0, MAX_VOICE_CHARS);
    let result;
    try {
      result = await fetchWithTimeout(fetchImpl, url, {
        method: 'POST',
        // Never follow a redirect: a private endpoint must not be
        // able to bounce Leo's reply text (307/308 keep the body)
        // to a public host. A redirect is a failure -> fallback.
        redirect: 'error',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      }, (opts && opts.timeoutMs) || 30000, async (res) => {
        if (!res.ok) {
          let msg = '';
          try {
            const raw = await readBounded(res, 64 * 1024, 'error');
            const data = JSON.parse(new TextDecoder().decode(raw));
            msg = (data && data.error && (data.error.message || data.error)) ||
              (data && data.detail) || '';
          } catch { /* non-JSON/oversize error body: status alone is the truth */ }
          const e = new Error('local voice error ' + res.status +
            (msg ? ': ' + String(msg).slice(0, 200) : ''));
          e.code = 'local-voice'; e.status = res.status; throw e;
        }
        const audio = await readBounded(res, MAX_AUDIO_BYTES, 'audio');
        if (!audio || !audio.byteLength) {
          const e = new Error('local voice sent back empty audio');
          e.code = 'local-voice'; throw e;
        }
        return { audio, contentType: headerOf(res, 'content-type') || 'audio/mpeg',
          provider: 'local', modelUsed: 'local:' + LOCAL_TTS_MODEL };
      });
    } catch (err) {
      if (err && (err.code === 'local-voice-timeout' || err.code === 'local-voice')) throw err;
      const e = new Error('local voice unreachable at ' + url.replace(/\/audio\/speech$/, '') +
        ' (' + String((err && err.message) || err) + ')');
      e.code = 'local-voice-unreachable'; throw e;
    }
    return result;
  }

  // Reachability probe for system check: GET {base}/models.
  // Never throws. Any HTTP answer means the server is there (even
  // 404: something answered; detail says so honestly); only a
  // network failure / timeout / invalid URL is unreachable.
  async function probeLocalVoice(opts) {
    const check = validateLocalVoiceUrl(opts && opts.baseUrl);
    if (!check.ok) return { reachable: false, invalidUrl: true, detail: check.error };
    const fetchImpl = bindFetch((opts && opts.fetchImpl) || global.fetch);
    if (typeof fetchImpl !== 'function')
      return { reachable: false, detail: 'no fetch available' };
    try {
      const res = await fetchWithTimeout(fetchImpl, check.baseUrl + '/models',
        { method: 'GET', redirect: 'error' }, (opts && opts.timeoutMs) || 2500);
      return { reachable: true, status: res.status, baseUrl: check.baseUrl };
    } catch (err) {
      return { reachable: false, baseUrl: check.baseUrl,
        detail: err && err.code === 'local-voice-timeout' ? 'timed out'
          : String((err && err.message) || err) };
    }
  }

  // System-check row. Disabled = 'info' (optional, not a problem,
  // excluded from pass/total by aggregateSystemCheck). Enabled but
  // unreachable/invalid = 'warn' (fallback exists, but Leo asked
  // for local voice and it is not there). Reachable = 'pass'.
  function localVoiceSystemCheck(opts) {
    const o = opts || {};
    const pt = o.lang === 'pt';
    const label = pt ? 'Voz local (opcional)' : 'Local voice (optional)';
    const settings = normalizeLocalVoice(o.settings);
    if (!settings.enabled) {
      // Distinguish "off by choice" from "typed URL was invalid".
      const rawEnabled = o.settings && o.settings.enabled === true;
      if (rawEnabled) return { id: 'local-voice', label, status: 'warn',
        detail: pt ? 'URL inválida/não privada — voz local desligada até corrigires em Settings'
                   : 'invalid/non-private URL — local voice off until fixed in Settings' };
      return { id: 'local-voice', label, status: 'info',
        detail: pt ? 'desligada — voz OpenAI/sistema em uso'
                   : 'off — OpenAI/system voice in use' };
    }
    const probe = o.probe || {};
    // Showcase privacy: the private IP never goes on camera.
    const where = o.redactBaseUrl ? (pt ? 'servidor local' : 'local server') : settings.baseUrl;
    if (probe.reachable && probe.status >= 500) return { id: 'local-voice', label, status: 'warn',
      detail: where + (pt ? ' respondeu com erro' : ' answered with an error') +
        ' (HTTP ' + probe.status + ')' +
        (pt ? ' — uso a voz OpenAI/sistema' : ' — falling back to OpenAI/system voice') };
    if (probe.reachable) return { id: 'local-voice', label, status: 'pass',
      detail: where + (pt ? ' respondeu' : ' answered') +
        (probe.status && probe.status !== 200 ? ' (HTTP ' + probe.status + ')' : '') +
        // Showcase privacy: the chosen voice name stays off camera too.
        (settings.voice && !o.redactBaseUrl ? ' · ' + settings.voice : '') };
    return { id: 'local-voice', label, status: 'warn',
      detail: where + (pt ? ' não respondeu' : ' did not answer') +
        (probe.detail ? ' (' + String(probe.detail).slice(0, 120) + ')' : '') +
        (pt ? ' — uso a voz OpenAI/sistema' : ' — falling back to OpenAI/system voice') };
  }

  const api = { DEFAULT_BASE_URL, DEFAULT_LOCAL_VOICE, LOCAL_TTS_MODEL,
    isPrivateHost, validateLocalVoiceUrl, normalizeLocalVoice,
    synthesizeLocalSpeech, probeLocalVoice, localVoiceSystemCheck };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisLocalVoice = api;
})(typeof window !== 'undefined' ? window : globalThis);
