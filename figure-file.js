'use strict';
// Header and size checks for the local three-panel humanoid format. The image
// decoder still validates pixel data. These checks cover import AND later reads.
const LIMIT = 24 * 1024 * 1024;
const PIXELS = 16_000_000;
function valid(b) {
  if (!Buffer.isBuffer(b) || b.length <= 33 || b.length > LIMIT ||
      b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a ||
      b.readUInt32BE(8) !== 13 || b.toString('ascii', 12, 16) !== 'IHDR') return false;
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  return w > 180 && h > 60 && w % 3 === 0 && w >= h * 1.2 && w <= 12000 && h <= 6000 && w * h <= PIXELS;
}
// A valid header is not a valid image. Verify decoding before replacing a
// known-good local file; never expose decoded pixels outside the app.
function decoded(b, nativeImage) {
  if (!valid(b)) return false;
  try {
    const image = nativeImage.createFromBuffer(b);
    if (image.isEmpty()) return false;
    const { width, height } = image.getSize();
    return width === b.readUInt32BE(16) && height === b.readUInt32BE(20);
  } catch { return false; }
}
module.exports = { LIMIT, valid, decoded };
