const test = require('node:test'), assert = require('node:assert'), zlib = require('node:zlib');
const Fit = require('../renderer/fit.js'), Route = require('../renderer/route.js');
const SEMI = 2147483648 / 180;
// A FIT file as a watch writes it: a definition, then records.
function fit(rows) {
  const def = [0x40, 0, 0, 20, 0, 7, 253, 4, 0x86, 0, 4, 0x85, 1, 4, 0x85, 2, 2, 0x84, 3, 1, 0x02, 5, 4, 0x86, 78, 4, 0x86], parts = [Buffer.from(def)];
  for (const r of rows) {
    const b = Buffer.alloc(24); b[0] = 0; b.writeUInt32LE(r.t, 1); b.writeInt32LE(r.lat === null ? 0x7fffffff : Math.round(r.lat * SEMI), 5); b.writeInt32LE(r.lon === null ? 0x7fffffff : Math.round(r.lon * SEMI), 9);
    b.writeUInt16LE(0xffff, 13); b[15] = r.heart || 0xff; b.writeUInt32LE(Math.round(r.dist * 100), 16); b.writeUInt32LE(Math.round((r.alt + 500) * 5), 20); parts.push(b);
  }
  const body = Buffer.concat(parts), head = Buffer.alloc(14); head[0] = 14; head.writeUInt32LE(body.length, 4); head.write('.FIT', 8, 'latin1');
  return Buffer.concat([head, body, Buffer.alloc(2)]);
}
function zip(name, data) {
  const packed = zlib.deflateRawSync(data), n = Buffer.from(name), local = Buffer.alloc(30), dir = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(n.length, 26);
  dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(packed.length, 20); dir.writeUInt32LE(data.length, 24); dir.writeUInt16LE(n.length, 28);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + n.length + packed.length, 16);
  return Buffer.concat([local, n, packed, dir, n, end]);
}
// Out 3 km to the north and back: 5:00 /km, in the middle of the sea.
const run = Array.from({ length: 361 }, (_, i) => { const d = i * 5 * 10 / 3, far = Math.min(d, 6000 - d); return { t: 1e9 + i * 5, lat: 10 + far / 111194.93, lon: -30, heart: 140 + (i % 3), dist: d, alt: 20 + far / 100 }; });

test('the run is read from the ZIP that Garmin sends', async () => {
  const rows = Fit.records(await Fit.open(zip('123_ACTIVITY.fit', fit(run))));
  assert.equal(rows.length, run.length);
  assert.ok(Math.abs(rows[100].lat - run[100].lat) < 1e-6 && Math.abs(rows[100].lon + 30) < 1e-6);
  assert.equal(rows[0].alt, 20); assert.equal(rows[1].heart, 141);
  assert.equal(rows[0].speed, undefined, 'what the watch did not record stays absent');
});
test('damaged or foreign files are refused, never guessed at', async () => {
  await assert.rejects(Fit.open(Buffer.from('nothing here'.repeat(9))), /not a ZIP/);
  await assert.rejects(Fit.open(zip('note.txt', Buffer.from('x'))), /no FIT file/);
  await assert.rejects(Fit.open(zip('a.fit', Buffer.from('not a fit file at all'))), /not a FIT/);
  const cut = fit(run).subarray(0, 2000); assert.ok(Fit.records(cut).length < run.length);
});
test('a run without places has no route', () => {
  assert.equal(Route.shape(run.map(r => ({ ...r, lat: undefined, lon: undefined }))), null);
  assert.equal(Route.shape([]), null);
  assert.equal(Route.splits(run.map(r => ({ ...r, lat: undefined }))).length, 6, 'its kilometres are still there');
});
test('jumps of the signal are left out', () => {
  const bad = run.slice(); bad.splice(50, 0, { ...run[50], lat: 11, lon: -29 });
  assert.equal(Route.clean(bad).length, run.length);
});
test('kilometres carry their time and heart rate', () => {
  const s = Route.splits(run); assert.equal(s.length, 6);
  for (const k of s) { assert.ok(Math.abs(k.seconds - 300) < .01); assert.ok(k.heart > 139 && k.heart < 143); }
});
test('on camera nothing near the start or the end is drawn, and no coordinate leaves', () => {
  const open = Route.shape(run), hidden = Route.shape(run, { hide: true, turn: 1 });
  assert.equal(open.parts.length, 1); assert.equal(hidden.hidden, true);
  const kept = Route.pieces(Route.clean(run), true).flat();
  assert.ok(kept.length && kept.every(p => Route.metres(run[0], p) >= Route.HIDE && Route.metres(run[360], p) >= Route.HIDE));
  assert.ok(!hidden.parts.flat().some(p => 'lat' in p || 'lon' in p));
  assert.equal(Route.shape(run.slice(0, 40), { hide: true }), null, 'a short run close to home shows nothing');
});
test('a loop that passes home halfway is cut there too', () => {
  const twice = [...run, ...run.map(r => ({ ...r, t: r.t + 2000, dist: r.dist + 6000 }))];
  assert.equal(Route.pieces(Route.clean(twice), true).length, 2);
});
