const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { pathToFileURL } = require('node:url');

test('el core distribuido genera WebP y Opus mono de 48 kHz y lee su JSON de metadatos', async () => {
  // Prueba de codecs del core con MEMFS; no simula la compatibilidad del navegador.
  const coreURL = pathToFileURL(path.resolve(__dirname, '../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js')).href;
  globalThis.self = globalThis;
  globalThis.location = { href: coreURL };
  const createCore = (await import(coreURL)).default;
  const core = await createCore({ wasmBinary: fs.readFileSync(path.resolve(__dirname, '../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm')), mainScriptUrlOrBlob: coreURL + '#' + btoa(JSON.stringify({ wasmURL: 'file:///ffmpeg-core.wasm' })) });
  const logs = []; core.setLogger(({ message }) => logs.push(message));
  const samples = 4800, wave = Buffer.alloc(44 + samples * 2);
  wave.write('RIFF'); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8); wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22); wave.writeUInt32LE(48000, 24); wave.writeUInt32LE(96000, 28); wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34); wave.write('data', 36); wave.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) wave.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 880 * i / 48000) * 10000), 44 + i * 2);
  core.FS.writeFile('input.wav', wave);
  core.ffprobe('-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', 'input.wav', '-o', 'probe.json');
  const metadata = JSON.parse(core.FS.readFile('probe.json', { encoding: 'utf8' }));
  assert.equal(metadata.streams[0].codec_type, 'audio'); assert.equal(Number(metadata.format.duration), 0.1);
  core.reset(); core.exec('-v', 'error', '-i', 'input.wav', '-c:a', 'libopus', '-ac', '1', '-ar', '48000', '-application', 'audio', 'output.ogg');
  const opus = core.FS.readFile('output.ogg'), payload = 27 + opus[26];
  assert.equal(Buffer.from(opus.slice(payload, payload + 8)).toString(), 'OpusHead'); assert.equal(opus[payload + 9], 1); assert.equal(new DataView(opus.buffer, opus.byteOffset).getUint32(payload + 12, true), 48000);
  core.reset(); core.exec('-v', 'error', '-i', 'input.wav', '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', 'wave.raw');
  const pcm = core.FS.readFile('wave.raw'), data = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let peak = 0; for (let offset = 0; offset < pcm.length; offset += 4) peak = Math.max(peak, Math.abs(data.getFloat32(offset, true)));
  assert(peak > 0.2, 'La extraccion de onda no debe eliminar las frecuencias de voz y musica');
  core.reset(); core.exec('-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=32x32', '-t', '0.4', '-vf', 'fps=10,scale=512:512', '-c:v', 'libwebp', '-loop', '0', 'output.webp');
  const webp = core.FS.readFile('output.webp'); assert.equal(Buffer.from(webp.slice(8, 12)).toString(), 'WEBP'); assert(webp.length > 0);
  // Comprobar el encuadre por su contenido, no solo por sus dimensiones.
  core.reset(); core.exec('-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=128x64', '-vf', 'drawbox=x=64:y=0:w=64:h=64:color=blue:t=fill,crop=iw*0.5:ih*1:iw*0.5:ih*0:exact=1,scale=512:512', '-frames:v', '1', '-c:v', 'libwebp', 'cropped.webp');
  core.reset(); core.exec('-v', 'error', '-i', 'cropped.webp', '-vf', 'scale=1:1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pixel.raw');
  // La misma capa PNG que pinta el navegador debe conservar alpha y color.
  const { visualFilterArgs } = await import('../editor/media-utils.js');
  core.FS.writeFile('text.png', require('./overlay-fixture.cjs')());
  core.reset(); core.exec('-v', 'error', '-i', 'cropped.webp', ...visualFilterArgs('format=rgba', 'text.png'), '-frames:v', '1', '-c:v', 'libwebp', '-lossless', '1', 'text.webp');
  core.reset(); core.exec('-v', 'error', '-i', 'text.webp', '-vf', 'crop=1:1:350:350:exact=1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'text-pixel.raw');
  const textPixel = core.FS.readFile('text-pixel.raw'); assert(textPixel.every(n => n > 240), 'La exportación WebAssembly debe incluir el fondo blanco del texto');
  core.reset(); core.exec('-v', 'error', '-i', 'text.webp', '-vf', 'crop=1:1:100:100:exact=1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'alpha-pixel.raw');
  const alphaPixel = core.FS.readFile('alpha-pixel.raw'); assert(alphaPixel[2] > 200 && alphaPixel[0] < 30, 'El área transparente de la capa debe conservar el visual');
  core.reset(); core.exec('-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=512x512:r=10', ...visualFilterArgs('format=rgba', 'text.png'), '-t', '0.8', '-c:v', 'libwebp', '-loop', '0', 'animated-text.webp');
  const animatedText = core.FS.readFile('animated-text.webp'); assert(Buffer.from(animatedText).includes(Buffer.from('ANIM')), 'El texto debe conservar la animación');
  const pixel = core.FS.readFile('pixel.raw'); assert(pixel[2] > 200 && pixel[0] < 30, 'El recorte WebAssembly debe conservar solo la mitad azul');
  const { ANIMATION_PROFILES, animationFilter } = await import('../editor/media-utils.js');
  const gradient = Uint8Array.from({ length: 256 * 3 }, (_, i) => (Math.floor(i / 3) * [1, 3, 7][i % 3]) % 256);
  core.FS.writeFile('gradient.rgb', gradient);
  core.reset(); core.exec('-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', '256x1', '-i', 'gradient.rgb', '-vf', animationFilter('format=rgba', { ...ANIMATION_PROFILES.at(-1), detail: 512 }), '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'preserved.rgb');
  const preserved = core.FS.readFile('preserved.rgb');
  for (let channel = 0; channel < 3; channel++) {
    const values = new Set(); for (let i = channel; i < preserved.length; i += 3) values.add(preserved[i]);
    assert(values.size > 128, 'Los perfiles comprimidos no deben posterizar ni destruir los niveles de color');
  }
  core.reset(); core.exec('-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=128x128:r=15', ...visualFilterArgs('format=rgba'), '-t', '0.4', '-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', '22', '-loop', '0', 'anim-enc.webp');
  const animEnc = core.FS.readFile('anim-enc.webp');
  assert(Buffer.from(animEnc).includes(Buffer.from('ANIM')), 'libwebp_anim debe generar animaciones WebP válidas en WebAssembly');
});
