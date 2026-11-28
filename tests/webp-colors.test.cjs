const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
test('la exportación web de un video vertical recortado conserva el color fuera del core', async t => {
  const coreURL = pathToFileURL(path.resolve(__dirname, '../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js')).href;
  globalThis.self = globalThis; globalThis.location = { href: coreURL };
  const core = await (await import(coreURL)).default({ wasmBinary: fs.readFileSync(path.resolve(__dirname, '../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm')), mainScriptUrlOrBlob: coreURL + '#' + btoa(JSON.stringify({ wasmURL: 'file:///ffmpeg-core.wasm' })) });
  const exec = (...args) => { core.reset(); core.exec('-v', 'error', ...args); };
  core.FS.writeFile('portrait.mp4', fs.readFileSync(path.join(__dirname, 'fixtures/color-portrait.mp4')));
  core.reset(); core.ffprobe('-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', 'portrait.mp4', '-o', 'metadata.json');
  exec('-i', 'portrait.mp4', '-vf', 'fps=20,scale=144:82:force_original_aspect_ratio=decrease,pad=144:82:(ow-iw)/2:(oh-ih)/2,tile=12x1', '-frames:v', '1', '-an', 'thumbs.jpg');
  exec('-i', 'portrait.mp4', '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', 'wave.raw');
  const { visualFilterArgs } = await import('../editor/media-utils.js');
  const filter = 'fps=15,crop=iw*0.883:ih*0.589:iw*0.08:ih*0.03:exact=1,scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,setsar=1';
  exec('-ss', '0', '-i', 'portrait.mp4', ...visualFilterArgs(filter), '-t', '0.6', '-c:v', 'libwebp', '-lossless', '0', '-q:v', '15', '-loop', '0', '-an', 'output.webp');
  const webp = Buffer.from(core.FS.readFile('output.webp'));
  let payload;
  for (let o = 12; o + 8 <= webp.length;) { const n = webp.readUInt32LE(o + 4); if (webp.toString('ascii', o, o + 4) === 'ANMF') { payload = webp.subarray(o + 24, o + 8 + n); break; } o += 8 + n + n % 2; }
  assert(payload);
  const header = Buffer.alloc(12); header.write('RIFF'); header.writeUInt32LE(payload.length + 4, 4); header.write('WEBP', 8);
  const decoder = spawnSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'], { input: Buffer.concat([header, payload]), maxBuffer: 2 * 1024 * 1024, windowsHide: true });
  if (decoder.error?.code === 'ENOENT') { t.diagnostic('FFmpeg externo no instalado: el contenido también se comprueba en el runner de navegador.'); return; }
  assert.equal(decoder.status, 0, decoder.stderr.toString());
  let colorful = 0;
  for (let o = 0; o < decoder.stdout.length; o += 3) if (Math.max(...decoder.stdout.subarray(o, o + 3)) - Math.min(...decoder.stdout.subarray(o, o + 3)) > 20) colorful++;
  assert(colorful > 10000, 'El video no debe perder su crominancia después de recortar');
});
