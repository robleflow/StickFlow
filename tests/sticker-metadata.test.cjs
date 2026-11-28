const { test } = require('node:test');
const assert = require('node:assert/strict');
const utils = import('../editor/sticker-metadata.js');
function chunks(data) {
  const b = Buffer.from(data), result = [];
  for (let o = 12; o < b.length;) { const n = b.readUInt32LE(o + 4); result.push({ name: b.toString('ascii', o, o + 4), payload: b.subarray(o + 8, o + 8 + n), raw: b.subarray(o, o + 8 + n + n % 2) }); o += 8 + n + n % 2; }
  return result;
}
function webp(parts) { const body = Buffer.concat(parts.map(([name, payload]) => { const h = Buffer.alloc(8); h.write(name); h.writeUInt32LE(payload.length, 4); return Buffer.concat([h, payload, Buffer.alloc(payload.length % 2)]); })); const h = Buffer.alloc(12); h.write('RIFF'); h.writeUInt32LE(body.length + 4, 4); h.write('WEBP', 8); return Buffer.concat([h, body]); }
test('el WebP guarda paquete, autor y URL sin alterar sus fotogramas y sin duplicar EXIF', async () => {
  const { addStickerMetadata, STICKER_METADATA } = await utils;
  const vp8l = Buffer.alloc(5); vp8l[0] = 0x2f; vp8l.writeUInt32LE(511 | (511 << 14) | 0x10000000, 1);
  const extended = Buffer.alloc(10); extended[0] = 0x12; extended.writeUIntLE(511, 4, 3); extended.writeUIntLE(511, 7, 3);
  for (const input of [webp([['VP8L', vp8l]]), webp([['VP8X', extended], ['ANIM', Buffer.alloc(6)], ['ANMF', Buffer.alloc(20, 5)]])]) {
    const result = Buffer.from(addStickerMetadata(input)), parsed = chunks(result);
    assert.equal(result.readUInt32LE(4) + 8, result.length);
    assert(parsed.find(p => p.name === 'VP8X').payload[0] & 8);
    const exif = parsed.find(p => p.name === 'EXIF').payload;
    assert.equal(exif.readUInt16LE(10), 0x5741);
    assert.deepEqual(JSON.parse(exif.subarray(22).toString('utf8')), STICKER_METADATA);
    for (const part of chunks(input).filter(p => p.name !== 'VP8X')) assert.deepEqual(parsed.find(p => p.name === part.name).raw, part.raw);
    assert.deepEqual(Buffer.from(addStickerMetadata(result)), result);
  }
});
test('no se añaden metadatos a un WebP truncado o inválido', async () => {
  const { addStickerMetadata } = await utils;
  assert.throws(() => addStickerMetadata(Buffer.from('not webp')));
  const truncated = webp([['VP8 ', Buffer.alloc(10)]]).subarray(0, 20);
  assert.throws(() => addStickerMetadata(truncated));
});
