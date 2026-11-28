// WebP RIFF + EXIF TIFF (tag privado de WhatsApp 0x5741).
// Solo modifica metadatos: no decodifica ni vuelve a comprimir los fotogramas.
export const STICKER_METADATA = Object.freeze({
  'sticker-pack-id': 'https://github.com/robleflow/StickFlow',
  'sticker-pack-name': 'Hecho con StickFlow',
  'sticker-pack-publisher': 'robleflow · github.com/robleflow/StickFlow',
  'publisher-website': 'https://github.com/robleflow/StickFlow',
  emojis: []
});
const text = new TextEncoder();
const tag = (bytes, offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
function chunk(name, payload) {
  const bytes = new Uint8Array(8 + payload.length + payload.length % 2);
  bytes.set(text.encode(name)); new DataView(bytes.buffer).setUint32(4, payload.length, true); bytes.set(payload, 8);
  return bytes;
}
export function addStickerMetadata(data) {
  const bytes = new Uint8Array(data), view = new DataView(bytes.buffer);
  if (bytes.length < 20 || tag(bytes, 0) !== 'RIFF' || tag(bytes, 8) !== 'WEBP' || view.getUint32(4, true) + 8 !== bytes.length) throw Error('WebP inválido para añadir los datos del paquete.');
  const chunks = [];
  let extended = false, width = 0, height = 0, alpha = false;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw Error('WebP incompleto.');
    const name = tag(bytes, offset), length = view.getUint32(offset + 4, true), end = offset + 8 + length + length % 2;
    if (end > bytes.length) throw Error('WebP incompleto.');
    const part = bytes.slice(offset, end), payload = offset + 8;
    if (name === 'VP8X') {
      if (length !== 10 || extended) throw Error('Cabecera WebP inválida.');
      part[8] |= 0x08; extended = true;
    }
    if (name === 'VP8 ' && length >= 10) { width = view.getUint16(payload + 6, true) & 0x3fff; height = view.getUint16(payload + 8, true) & 0x3fff; }
    if (name === 'VP8L' && length >= 5) { const bits = view.getUint32(payload + 1, true); width = (bits & 0x3fff) + 1; height = ((bits >>> 14) & 0x3fff) + 1; alpha = Boolean(bits & 0x10000000); }
    if (name === 'ALPH') alpha = true;
    if (name !== 'EXIF') chunks.push(part);
    offset = end;
  }
  if (!extended) {
    if (!width || !height) throw Error('No se pudieron leer las dimensiones del WebP.');
    const payload = new Uint8Array(10); payload[0] = 0x08 | (alpha ? 0x10 : 0);
    for (let i = 0; i < 3; i++) { payload[4 + i] = (width - 1) >>> (8 * i) & 255; payload[7 + i] = (height - 1) >>> (8 * i) & 255; }
    chunks.unshift(chunk('VP8X', payload));
  }
  const json = text.encode(JSON.stringify(STICKER_METADATA));
  const exif = new Uint8Array(22 + json.length);
  exif.set([0x49,0x49,0x2a,0,8,0,0,0,1,0,0x41,0x57,7,0,0,0,0,0,22,0,0,0]);
  new DataView(exif.buffer).setUint32(14, json.length, true); exif.set(json, 22);
  const xmp = chunks.findIndex(part => tag(part, 0) === 'XMP ');
  chunks.splice(xmp < 0 ? chunks.length : xmp, 0, chunk('EXIF', exif));
  const output = new Uint8Array(12 + chunks.reduce((n, part) => n + part.length, 0));
  output.set(text.encode('RIFF')); new DataView(output.buffer).setUint32(4, output.length - 8, true); output.set(text.encode('WEBP'), 8);
  let offset = 12; for (const part of chunks) { output.set(part, offset); offset += part.length; }
  return output;
}
