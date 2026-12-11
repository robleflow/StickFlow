const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
test('la exportación web con miniaturas y libwebp_anim conserva el color fuera del core', async t => {
  const bridgeSource = fs.readFileSync(path.join(__dirname, '../editor/bridge.js'), 'utf8');
  assert.doesNotMatch(bridgeSource, /-thumbs\.jpg/, 'Las miniaturas web no deben invocar mjpeg porque corrompe libwebp_anim en WebAssembly');
  const coreURL = pathToFileURL(path.resolve(__dirname, '../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js')).href;
  globalThis.self = globalThis; globalThis.location = { href: coreURL };
  const core = await (await import(coreURL)).default({ wasmBinary: fs.readFileSync(path.resolve(__dirname, '../node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm')), mainScriptUrlOrBlob: coreURL + '#' + btoa(JSON.stringify({ wasmURL: 'file:///ffmpeg-core.wasm' })) });
  const exec = (...args) => { core.reset(); core.exec('-v', 'error', ...args); };
  core.FS.writeFile('portrait.mp4', fs.readFileSync(path.join(__dirname, 'fixtures/color-portrait.mp4')));
  core.reset(); core.ffprobe('-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', 'portrait.mp4', '-o', 'metadata.json');
  exec('-i', 'portrait.mp4', '-vf', 'fps=20,scale=144:82:force_original_aspect_ratio=decrease,pad=144:82:(ow-iw)/2:(oh-ih)/2,tile=12x1,format=yuva420p', '-frames:v', '1', '-c:v', 'libwebp', '-lossless', '0', '-q:v', '75', '-an', 'thumbs.webp');
  exec('-i', 'portrait.mp4', '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', 'wave.raw');
  const { visualFilterArgs, ANIMATION_PROFILES, animationFilter } = await import('../editor/media-utils.js');
  for (const [label, crop, profile] of [
    ['rect', 'crop=iw*0.883:ih*0.589:iw*0.08:ih*0.03:exact=1', ANIMATION_PROFILES[0]],
    ['square', 'crop=iw*1:ih*0.5625:iw*0:ih*0.2:exact=1', ANIMATION_PROFILES[2]]
  ]) {
    const base = `${crop},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,setsar=1,format=yuva420p`;
    exec('-ss', '0', '-i', 'portrait.mp4', ...visualFilterArgs(animationFilter(base, profile)), '-t', '0.6', '-c:v', profile.codec, '-lossless', '0', '-q:v', String(profile.quality), '-loop', '0', '-an', `${label}.webp`);
    const webp = Buffer.from(core.FS.readFile(`${label}.webp`));
    const payloads = [];
    for (let o = 12; o + 8 <= webp.length;) { const n = webp.readUInt32LE(o + 4); if (webp.toString('ascii', o, o + 4) === 'ANMF') payloads.push(webp.subarray(o + 24, o + 8 + n)); o += 8 + n + n % 2; }
    assert(payloads.length > 0);
    for (const payload of [payloads[0], payloads.at(-1)]) {
      const header = Buffer.alloc(12); header.write('RIFF'); header.writeUInt32LE(payload.length + 4, 4); header.write('WEBP', 8);
      const decoder = spawnSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'], { input: Buffer.concat([header, payload]), maxBuffer: 2 * 1024 * 1024, windowsHide: true });
      if (decoder.error?.code === 'ENOENT') { t.diagnostic('FFmpeg externo no instalado: el contenido también se comprueba en el runner de navegador.'); return; }
      assert.equal(decoder.status, 0, decoder.stderr.toString());
      let colorful = 0;
      for (let o = 0; o < decoder.stdout.length; o += 3) if (Math.max(...decoder.stdout.subarray(o, o + 3)) - Math.min(...decoder.stdout.subarray(o, o + 3)) > 20) colorful++;
      assert(colorful > 10000, `El video (${label}) no debe perder su crominancia con ${profile.codec}`);
    }
  }
});
