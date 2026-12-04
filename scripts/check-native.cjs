// Integracion real de Windows. Solo usa archivos sinteticos y un servidor propio.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), net = require('node:net'), assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), temp = fs.mkdtempSync(path.join(os.tmpdir(), 'stickflow-modes-'));
const run = args => { const p = spawnSync('ffmpeg', ['-v', 'error', ...args], { windowsHide: true }); if (p.status !== 0) throw Error(p.stderr.toString()); };
async function freePort() { const s = net.createServer(); await new Promise(r => s.listen(0, '127.0.0.1', r)); const p = s.address().port; await new Promise(r => s.close(r)); return p; }
(async () => {
  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [path.join(root, 'editor-server.cjs')], { cwd: root, env: { ...process.env, STICKER_PORT: String(port) }, windowsHide: true });
  let logs = ''; server.stderr.on('data', b => logs += b);
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) { try { ready = (await fetch(base + '/api/health')).ok; if (ready) break; } catch { } await new Promise(r => setTimeout(r, 100)); }
    assert(ready, logs || 'El servidor no inicio');
    run(['-f', 'lavfi', '-i', 'color=c=blue:size=96x64', '-frames:v', '1', path.join(temp, 'image.png')]);
    run(['-f', 'lavfi', '-i', 'testsrc2=size=128x96:rate=10', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path.join(temp, 'video.mp4')]);
    run(['-i', path.join(temp, 'video.mp4'), '-c:v', 'copy', '-an', path.join(temp, 'silent.mp4')]);
    run(['-f', 'lavfi', '-i', 'sine=frequency=880:sample_rate=44100', '-t', '2', path.join(temp, 'audio.wav')]);
    fs.writeFileSync(path.join(temp, 'text.png'), require('../tests/overlay-fixture.cjs')());
    const textOverlay = fs.readFileSync(path.join(temp, 'text.png')).toString('base64');
    const api = async (route, body) => { const r = await fetch(base + route, body ? { method: 'POST', headers: { 'X-Sticker-Local': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); const data = await r.json(); if (!r.ok) throw Error(data.error); return data; };
    const results = [];
    for (const [name, external, includeAudio] of [['image.png', null, false], ['video.mp4', null, false], ['silent.mp4', null, false], ['video.mp4', null, true], ['image.png', 'audio.wav', true], ['video.mp4', 'audio.wav', true]]) {
      const preset = await api('/api/preset', { files: [name, ...(external ? [external] : [])].map(n => path.join(temp, n)) });
      const [visual, audio] = await api('/api/preset/' + preset.preset);
      let job = await api('/api/export', { visual: visual.id, audio: audio?.id, includeAudio, visualStart: 0, audioStart: 0, duration: 0.8, crop: { x: 0, y: 0, width: 1, height: 1 }, textOverlay });
      for (let i = 0; i < 200 && job.status === 'working'; i++) { await new Promise(r => setTimeout(r, 100)); job = await api('/api/job/' + job.id); }
      assert.equal(job.status, 'done', job.error);
      assert.equal(job.files.length, includeAudio ? 2 : 1);
      assert.equal(fs.existsSync(path.join(job.directory, 'audio.ogg')), includeAudio);
      const webp = fs.readFileSync(path.join(job.directory, 'sticker.webp'));
      assert.equal(webp.includes(Buffer.from('ANIM')), visual.kind === 'video');
      assert(webp.includes(Buffer.from('Hecho con StickFlow')));
      assert(webp.includes(Buffer.from('github.com/robleflow/StickFlow')));
      // Componer los fotogramas ANMF en el lienzo 512×512 comprueba que la capa persiste todo el video, incluso con deltas de libwebp_anim.
      if (visual.kind === 'video') {
        const canvas = Buffer.alloc(512 * 512 * 4);
        let dispose = null;
        for (let offset = 12; offset + 8 <= webp.length;) {
          const length = webp.readUInt32LE(offset + 4);
          if (webp.toString('ascii', offset, offset + 4) === 'ANMF') {
            if (dispose) { for (let y = dispose.y; y < dispose.y + dispose.h; y++) canvas.fill(0, (y * 512 + dispose.x) * 4, (y * 512 + dispose.x + dispose.w) * 4); dispose = null; }
            const x = (webp[offset + 8] | (webp[offset + 9] << 8) | (webp[offset + 10] << 16)) * 2;
            const y = (webp[offset + 11] | (webp[offset + 12] << 8) | (webp[offset + 13] << 16)) * 2;
            const w = (webp[offset + 14] | (webp[offset + 15] << 8) | (webp[offset + 16] << 16)) + 1;
            const h = (webp[offset + 17] | (webp[offset + 18] << 8) | (webp[offset + 19] << 16)) + 1;
            const flags = webp[offset + 23], payload = webp.subarray(offset + 24, offset + 8 + length);
            const header = Buffer.alloc(12); header.write('RIFF'); header.writeUInt32LE(payload.length + 4, 4); header.write('WEBP', 8);
            fs.writeFileSync(path.join(temp, 'frame.webp'), Buffer.concat([header, payload]));
            run(['-y', '-i', path.join(temp, 'frame.webp'), '-pix_fmt', 'rgba', '-f', 'rawvideo', path.join(temp, 'frame.rgba')]);
            const raw = fs.readFileSync(path.join(temp, 'frame.rgba'));
            for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
              const s = (row * w + col) * 4, d = ((y + row) * 512 + (x + col)) * 4;
              if (flags & 2) { raw.copy(canvas, d, s, s + 4); } else {
                const a = raw[s + 3] / 255, inv = 1 - a;
                canvas[d] = Math.round(raw[s] * a + canvas[d] * inv);
                canvas[d + 1] = Math.round(raw[s + 1] * a + canvas[d + 1] * inv);
                canvas[d + 2] = Math.round(raw[s + 2] * a + canvas[d + 2] * inv);
                canvas[d + 3] = Math.round((a + (canvas[d + 3] / 255) * inv) * 255);
              }
            }
            if (flags & 1) dispose = { x, y, w, h };
          }
          offset += 8 + length + (length % 2);
        }
        const pixel = canvas.subarray((350 * 512 + 350) * 4, (350 * 512 + 350) * 4 + 3);
        assert([...pixel].every(n => n > 230), 'La capa debe quedar incorporada al sticker');
      } else {
        fs.writeFileSync(path.join(temp, 'frame.webp'), webp);
        run(['-y', '-i', path.join(temp, 'frame.webp'), '-vf', 'crop=1:1:350:350:exact=1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', path.join(temp, 'pixel.raw')]);
        assert([...fs.readFileSync(path.join(temp, 'pixel.raw'))].every(n => n > 230), 'La capa debe quedar incorporada al sticker');
      }
      const manifest = JSON.parse(fs.readFileSync(path.join(job.directory, 'seleccion.json'), 'utf8').replace(/^\uFEFF/, ''));
      assert.equal(manifest.includeAudio, includeAudio);
      if (includeAudio) {
        const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,channels,sample_rate', '-of', 'json', path.join(job.directory, 'audio.ogg')], { encoding: 'utf8', windowsHide: true });
        assert.equal(probe.status, 0); const info = JSON.parse(probe.stdout).streams[0];
        assert.equal(info.codec_name, 'opus'); assert.equal(info.channels, 1); assert.equal(info.sample_rate, '48000');
      }
      results.push({ mode: job.mode, input: name, includeAudio, files: job.files.length });
      console.log(`OK ${job.mode}: ${name}${external ? ' + audio externo' : ''}`);
    }
    fs.writeFileSync(path.join(temp, 'results.json'), JSON.stringify(results, null, 2));
    console.log('Evidencia: ' + temp);
  } finally { server.kill(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
