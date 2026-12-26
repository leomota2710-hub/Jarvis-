'use strict';
// Header and size checks for the local three-panel humanoid format. The image
// decoder still validates pixel data. These checks cover import AND later reads.
const LIMIT = 24 * 1024 * 1024;
function valid(b) {
  if (!Buffer.isBuffer(b) || b.length <= 33 || b.length > LIMIT ||
      b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a ||
      b.readUInt32BE(8) !== 13 || b.toString('ascii', 12, 16) !== 'IHDR') return false;
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  return w > 180 && h > 60 && w % 3 === 0 && w >= h * 1.2 && w <= 12000 && h <= 6000;
}
module.exports = { LIMIT, valid };
