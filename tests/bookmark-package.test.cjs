const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
function oggPage(flags, granule, packet) { const b = Buffer.alloc(28 + packet.length); b.write('OggS'); b[5] = flags; b.writeBigUInt64LE(BigInt(granule), 6); b.writeUInt32LE(1, 14); b[26] = 1; b[27] = packet.length; packet.copy(b, 28); return b; }
test('el marcador importa un paquete, no envia mensajes y descarta archivos si el siguiente paquete falla', async () => {
  const elements = new Map();
  const element = name => { if (!elements.has(name)) elements.set(name, { style: {}, files: [], textContent: '', disabled: false }); return elements.get(name); };
  let sends = 0;
  const modules = {
    WAWebABProps: { getABPropConfigValue: () => false }, WAWebSoundStickerGating: {}, WAWebMediaMmsV4Upload: {}, WAWebMediaOpaqueData: {}, WAWebMediaStorage: {}, WAWebStickerModel: { StickerModel: class {} }, WAWebMediaStickers: { prepSticker: () => { sends++; throw Error('No debe enviar durante la importacion'); } }, WAWebSoundStickerUtils: {}, WAWebGetActiveStickerChat: () => null, WAWebWamEnumUploadOriginType: { UPLOAD_ORIGIN_TYPE: {} }
  };
  class Transfer { constructor() { this.files = []; this.items = { add: file => this.files.push(file) }; } }
  const context = vm.createContext({ window: { require: name => modules[name] }, document: { getElementById: () => null, createElement: () => ({ style: {}, querySelector: selector => element(selector.slice(1)) }), body: { appendChild: () => {} } }, File, Blob, DataTransfer: Transfer, atob, btoa, crypto, TextDecoder, Uint8Array, ArrayBuffer, DataView, alert: message => { throw Error(message); } });
  await vm.runInContext(fs.readFileSync(path.join(__dirname, '../sound-sticker.js'), 'utf8'), context);
  const visual = Buffer.from('RIFF\x04\0\0\0WEBP', 'binary');
  const head = Buffer.alloc(19); head.write('OpusHead'); head[8] = 1; head[9] = 1; head.writeUInt32LE(48000, 12);
  const audio = Buffer.concat([oggPage(2, 0, head), oggPage(4, 48000, Buffer.from([0]))]);
  const pack = new File([JSON.stringify({ format: 'stickflow', version: 1, visual: visual.toString('base64'), audio: audio.toString('base64') })], 'prueba.stickflow');
  await element('ws-package').onchange({ target: { files: [pack] } });
  assert.equal(element('ws-webp').files[0].name, 'sticker.webp');
  assert.deepEqual(Buffer.from(await element('ws-webp').files[0].arrayBuffer()), visual);
  assert.deepEqual(Buffer.from(await element('ws-audio').files[0].arrayBuffer()), audio);
  assert.equal(sends, 0);
  const silent = new File([JSON.stringify({ format: 'stickflow', version: 1, visual: visual.toString('base64'), audio: null })], 'sin-sonido.stickflow');
  await element('ws-package').onchange({ target: { files: [silent] } });
  assert.equal(element('ws-audio').files.length, 0); assert.equal(element('ws-webp').files.length, 1); assert.equal(sends, 0);
  await element('ws-package').onchange({ target: { files: [new File(['{}'], 'incorrecto.stickflow')] } });
  assert.equal(element('ws-webp').files.length, 0); assert.equal(element('ws-audio').files.length, 0); assert.equal(sends, 0);
  assert.match(element('ws-status').textContent, /Error/);
});
test('un sticker sin audio sube solo el visual y omite stickerAudio en el envio', async () => {
  const elements = new Map(); const element = name => { if (!elements.has(name)) elements.set(name, { style: {}, files: [], textContent: '', disabled: false }); return elements.get(name); };
  const uploads = []; let sent;
  class Transfer { constructor() { this.files = []; this.items = { add: file => this.files.push(file) }; } }
  const modules = {
    WAWebABProps: { getABPropConfigValue: () => false }, WAWebSoundStickerGating: {},
    WAWebMediaMmsV4Upload: { uploadMedia: async options => { uploads.push(options.mediaType); return { kind: 'success', mediaEntry: { mediaKey: 'fake-key', directPath: '/fake', encFilehash: 'fake-hash' } }; } },
    WAWebMediaOpaqueData: { createFromData: async file => file }, WAWebMediaStorage: { getOrCreateMediaObject: () => ({}) },
    WAWebStickerModel: { StickerModel: class { constructor(data) { Object.assign(this, data); this.mediaData = {}; } } },
    WAWebMediaStickers: { prepSticker: model => ({ sendToChat: async request => {
      // El envío consulta opciones generales aun cuando no hay stickerAudio.
      const accountToken = request.options.pathfinderAccountToken;
      sent = { model, options: request, accountToken };
    } }) },
    WAWebGetActiveStickerChat: () => ({ id: 'test-chat' }), WAWebWamEnumUploadOriginType: { UPLOAD_ORIGIN_TYPE: {} }
  };
  const context = vm.createContext({ window: { require: name => modules[name] }, document: { getElementById: () => null, createElement: () => ({ style: {}, querySelector: selector => element(selector.slice(1)) }), body: { appendChild: () => {} } }, File, Blob, DataTransfer: Transfer, atob, btoa, crypto, TextDecoder, Uint8Array, ArrayBuffer, DataView, alert: message => { throw Error(message); } });
  await vm.runInContext(fs.readFileSync(path.join(__dirname, '../sound-sticker.js'), 'utf8'), context);
  element('ws-webp').files = [new File([Buffer.from('RIFF\x04\0\0\0WEBP', 'binary')], 'sticker.webp')];
  await element('ws-send').onclick();
  assert.deepEqual(uploads, ['sticker']); assert(sent); assert.equal('stickerAudio' in sent.model, false);
  assert.deepEqual(Object.keys(sent.options.options), []);
  // Importar y enviar también el paquete animado sin sonido.
  const anim = Buffer.alloc(50); anim.write('RIFF'); anim.writeUInt32LE(42, 4); anim.write('WEBP', 8);
  anim.write('ANIM', 12); anim.writeUInt32LE(6, 16); anim.write('ANMF', 26); anim.writeUInt32LE(16, 30); anim[46] = 200;
  const pack = new File([JSON.stringify({ format: 'stickflow', version: 1, visual: anim.toString('base64'), audio: null })], 'animado.stickflow');
  await element('ws-package').onchange({ target: { files: [pack] } });
  sent = null;
  await element('ws-send').onclick();
  assert(sent); assert.equal(sent.model.isAnimated, true); assert.equal('stickerAudio' in sent.model, false);
  assert.deepEqual(Object.keys(sent.options.options), []);
  assert.deepEqual(uploads, ['sticker', 'sticker']);
  assert.equal(element('ws-status').textContent, 'Sticker enviado.');
});
