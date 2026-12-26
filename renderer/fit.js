// The file a Garmin watch records: a ZIP that holds one FIT file. Only what the
// run scene needs is read: time, place, height, heart, distance and speed.
(function (global) {
  'use strict';
  const MAX_ZIP = 25e6, MAX_FIT = 80e6;
  const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
  // The FIT entry of the ZIP, found through its central directory.
  function entry(bytes) {
    const v = view(bytes); let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error('not a ZIP file');
    let at = v.getUint32(end + 16, true);
    for (let n = v.getUint16(end + 10, true); n > 0; n--) {
      if (at + 46 > bytes.length || v.getUint32(at, true) !== 0x02014b50) throw new Error('damaged ZIP file');
      const method = v.getUint16(at + 10, true), packed = v.getUint32(at + 20, true), size = v.getUint32(at + 24, true), name = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
      if (/\.fit$/i.test(String.fromCharCode(...bytes.subarray(at + 46, at + 46 + name)))) {
        if (local + 30 > bytes.length) throw new Error('damaged ZIP file');
        const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        if (from + packed > bytes.length) throw new Error('damaged ZIP file');
        if (size > MAX_FIT) throw new Error('activity file too large');
        return { method, data: bytes.subarray(from, from + packed) };
      }
      at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    throw new Error('no FIT file in the ZIP');
  }
  async function inflate(data) {
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let size = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > MAX_FIT) { void reader.cancel(); throw new Error('activity file too large'); } parts.push(value); }
    const out = new Uint8Array(size); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
  const isFit = b => b.length > 14 && b[8] === 46 && b[9] === 70 && b[10] === 73 && b[11] === 84;
  async function open(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.length > MAX_ZIP) throw new Error('activity file too large');
    if (isFit(bytes)) return bytes;
    const e = entry(bytes);
    if (e.method !== 0 && e.method !== 8) throw new Error('unknown ZIP compression');
    const fit = e.method ? await inflate(e.data) : e.data;
    if (!isFit(fit)) throw new Error('not a FIT file');
    return fit;
  }
  // The number types of the format that these fields use; the invalid value is absent data.
  const TYPES = { 0x00: [1, 'getUint8', 0xff], 0x02: [1, 'getUint8', 0xff], 0x83: [2, 'getInt16', 0x7fff], 0x84: [2, 'getUint16', 0xffff], 0x85: [4, 'getInt32', 0x7fffffff], 0x86: [4, 'getUint32', 0xffffffff] };
  const RECORD = { 253: 't', 0: 'lat', 1: 'lon', 2: 'alt', 78: 'alt', 3: 'heart', 5: 'dist', 6: 'speed', 73: 'speed' };
  const DEGREES = 180 / 2147483648;
  const scale = { lat: v => v * DEGREES, lon: v => v * DEGREES, alt: v => v / 5 - 500, dist: v => v / 100, speed: v => v / 1000 };
  // Every record of the activity as [{t, lat, lon, alt, heart, dist, speed}]; t in seconds.
  function records(bytes) {
    if (!isFit(bytes)) throw new Error('not a FIT file');
    const v = view(bytes), start = bytes[0], end = Math.min(bytes.length, start + v.getUint32(4, true)), kinds = {}, out = []; let at = start, clock = 0;
    while (at < end) {
      const head = bytes[at++], short = head & 0x80, local = short ? head >> 5 & 3 : head & 15;
      if (!short && head & 0x40) {
        if (at + 5 > end) break;
        const big = bytes[at + 1] === 1, global = v.getUint16(at + 2, !big), fields = []; let n = bytes[at + 4], size = 0; at += 5;
        for (; n > 0 && at + 3 <= end; n--, at += 3) { fields.push({ id: bytes[at], size: bytes[at + 1], type: bytes[at + 2], from: size }); size += bytes[at + 1]; }
        if (head & 0x20) { let d = bytes[at++]; for (; d > 0 && at + 3 <= end; d--, at += 3) size += bytes[at + 1]; }
        kinds[local] = { big, global, size, fields }; continue;
      }
      const kind = kinds[local]; if (!kind || at + kind.size > end) break;
      const row = {};
      if (short) { const o = head & 31; clock += (o - (clock & 31) + 32) & 31; row.t = clock; }
      for (const f of kind.fields) {
        const type = TYPES[f.type], name = f.id === 253 ? 't' : kind.global === 20 ? RECORD[f.id] : null;
        if (!name || !type || f.size !== type[0]) continue;
        const raw = v[type[1]](at + f.from, !kind.big); if (raw === type[2]) continue;
        // The finer height and speed win over the older fields.
        if (row[name] !== undefined && f.id < 73) continue;
        row[name] = scale[name] ? scale[name](raw) : raw;
      }
      at += kind.size;
      if (row.t) clock = row.t;
      if (kind.global === 20) out.push(row);
    }
    return out;
  }
  const api = { open, records, entry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JarvisFit = api;
})(typeof window !== 'undefined' ? window : globalThis);
