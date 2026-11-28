// PNG RGBA sin dependencias: caja blanca y el resto transparente, como Canvas.
const zlib = require('node:zlib');
function crc32(bytes) { let crc = -1; for (const b of bytes) { crc ^= b; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); } return (crc ^ -1) >>> 0; }
function chunk(type, data) { const name = Buffer.from(type), length = Buffer.alloc(4), crc = Buffer.alloc(4); length.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([name, data]))); return Buffer.concat([length, name, data, crc]); }
module.exports = function overlayFixture() {
  const raw = Buffer.alloc((512 * 4 + 1) * 512), header = Buffer.alloc(13);
  header.writeUInt32BE(512); header.writeUInt32BE(512, 4); header[8] = 8; header[9] = 6;
  for (let y = 320; y < 400; y++) for (let x = 320; x < 420; x++) raw.fill(255, y * 2049 + 1 + x * 4, y * 2049 + 1 + x * 4 + 4);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};
