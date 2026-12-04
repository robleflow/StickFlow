const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const root = __dirname, port = Number(process.env.STICKER_PORT || 43921);
// El portable usa sus herramientas incluidas, aunque no existan en PATH.
if (fs.existsSync(path.join(root, 'tools', 'ffmpeg.exe'))) process.env.PATH = [path.join(root, 'runtime'), path.join(root, 'tools'), process.env.PATH || ''].join(path.delimiter);
const origin = `http://127.0.0.1:${port}`;
const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'stickflow-'));
const outputRoot = path.join(root, 'exports');
fs.mkdirSync(outputRoot, { recursive: true });
const assets = new Map(), jobs = new Map(), presets = new Map();
const id = () => crypto.randomBytes(12).toString('hex');
const videoExt = new Set(['.mp4', '.mov', '.webm', '.mkv', '.avi', '.gif']);
const imageExt = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const audioExt = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.opus', '.flac']);
function run(command, args, binary = false) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    const out = [], err = []; let size = 0;
    child.stdout.on('data', b => { size += b.length; if (size > 64 * 1024 * 1024) child.kill(); else out.push(b); });
    child.stderr.on('data', b => { if (err.reduce((n, x) => n + x.length, 0) < 64000) err.push(b); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(binary ? Buffer.concat(out) : Buffer.concat(out).toString('utf8')) : reject(Error(Buffer.concat(err).toString('utf8').slice(-3000) || Buffer.concat(out).toString('utf8').slice(-3000) || `Fallo de ${command}: ${code}`)));
  });
}
async function register(file, name) {
  const extension = path.extname(name).toLowerCase();
  const kind = videoExt.has(extension) ? 'video' : imageExt.has(extension) ? 'image' : audioExt.has(extension) ? 'audio' : null;
  if (!kind) throw Error('Formato no compatible. Usa video, imagen o audio.');
  const probe = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', file]));
  const duration = Number(probe.format?.duration) || 0;
  if (kind !== 'image' && !(duration >= 0.2)) throw Error('El archivo no tiene una duracion valida.');
  const asset = { id: id(), path: file, name, kind, duration, hasAudio: probe.streams.some(s => s.codec_type === 'audio'), extension, work: {} };
  if (kind === 'audio' && !asset.hasAudio) throw Error('El archivo no contiene audio.');
  assets.set(asset.id, asset);
  return publicAsset(asset);
}
function publicAsset(a) { return { id: a.id, name: a.name, kind: a.kind, duration: a.duration, hasAudio: a.hasAudio, url: `/media/${a.id}` }; }
function json(res, status, value) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); }
async function body(req) { let text = ''; for await (const chunk of req) { text += chunk; if (text.length > 450000) throw Error('Peticion demasiado grande.'); } return JSON.parse(text); }
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.json': 'application/json' };
async function serve(req, res, file, download) {
  const stat = await fsp.stat(file), headers = { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
  if (download) headers['Content-Disposition'] = `attachment; filename="${download}"`;
  let start = 0, end = stat.size - 1, status = 200;
  if (req.headers.range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if (!match || Number(match[1]) >= stat.size) { res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); res.end(); return; }
    start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), end) : end; status = 206;
    if (end < start) { res.writeHead(416); res.end(); return; }
    headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
  }
  headers['Content-Length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') res.end(); else fs.createReadStream(file, { start, end }).pipe(res);
}
async function cached(a, key, build) {
  if (!a.work[key]) a.work[key] = build().catch(error => { delete a.work[key]; throw error; });
  return a.work[key];
}
const server = http.createServer(async (req, res) => {
  try {
    if (req.headers.host !== `127.0.0.1:${port}` && req.headers.host !== `localhost:${port}`) return json(res, 403, { error: 'Host no valido.' });
    if (req.headers.origin && req.headers.origin !== origin) return json(res, 403, { error: 'Origen no valido.' });
    const url = new URL(req.url, origin), parts = url.pathname.split('/').filter(Boolean);
    if (req.method === 'POST' && req.headers['x-sticker-local'] !== '1') return json(res, 403, { error: 'Peticion no autorizada.' });
    if (url.pathname === '/api/health') return json(res, 200, { app: 'stickflow', version: 3, release: '0.4.6' });
    if (url.pathname === '/runtime-config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }); res.end("globalThis.STICKFLOW_MODE = 'server';"); return; }
    if (parts[0] === 'assets' && parts.length === 2 && ['stickflow-mark.svg', 'stickflow-logo.svg', 'stickflow-logo-light.svg', 'stickflow-mark-256.png', 'stickflow-mark-512.png', 'stickflow.ico'].includes(parts[1])) return await serve(req, res, path.join(root, 'editor/assets', parts[1]));
    if (url.pathname === '/tutorial') { res.writeHead(302, { Location: '/tutorial/' }); res.end(); return; }
    if (url.pathname === '/tutorial/') return await serve(req, res, path.join(root, 'editor/tutorial/index.html'));
    if (parts[0] === 'tutorial' && ['tutorial.js', 'tutorial.css'].includes(parts[1]) && parts.length === 2) return await serve(req, res, path.join(root, 'editor/tutorial', parts[1]));
    if (url.pathname === '/brand/') return await serve(req, res, path.join(root, 'brand/index.html'));
    if (url.pathname === '/api/upload' && req.method === 'POST') {
      const name = path.basename(url.searchParams.get('name') || 'archivo');
      if (!videoExt.has(path.extname(name).toLowerCase()) && !imageExt.has(path.extname(name).toLowerCase()) && !audioExt.has(path.extname(name).toLowerCase())) throw Error('Formato no compatible.');
      const file = path.join(cache, id() + path.extname(name).toLowerCase());
      let size = 0;
      req.on('data', b => { size += b.length; if (size > 1024 ** 3) req.destroy(Error('Archivo mayor a 1 GB.')); });
      await pipeline(req, fs.createWriteStream(file));
      return json(res, 200, await register(file, name));
    }
    if (url.pathname === '/api/preset' && req.method === 'POST') {
      const { files } = await body(req);
      if (!Array.isArray(files) || files.length > 2) throw Error('Selecciona una imagen o video y un audio opcional.');
      const registered = [];
      for (const file of files) registered.push(await register(path.resolve(file), path.basename(file)));
      const preset = id(); presets.set(preset, registered); return json(res, 200, { preset });
    }
    if (parts[0] === 'api' && parts[1] === 'preset' && req.method === 'GET') return json(res, 200, presets.get(parts[2]) || []);
    if (parts[0] === 'media') {
      const asset = assets.get(parts[1]); if (!asset) return json(res, 404, { error: 'Archivo no encontrado.' });
      return await serve(req, res, asset.path);
    }
    if (parts[0] === 'api' && ['thumbs', 'wave', 'preview'].includes(parts[1])) {
      const asset = assets.get(parts[2]); if (!asset) throw Error('Archivo no encontrado.');
      if (parts[1] === 'thumbs') {
        const file = await cached(asset, 'thumbs', async () => {
          const file = path.join(cache, asset.id + '-thumbs.jpg');
          await run('ffmpeg', ['-v', 'error', '-nostdin', '-i', asset.path, '-vf', `fps=${12 / asset.duration},scale=144:82:force_original_aspect_ratio=decrease,pad=144:82:(ow-iw)/2:(oh-ih)/2,tile=12x1`, '-frames:v', '1', '-an', '-y', file]); return file;
        }); return await serve(req, res, file);
      }
      if (parts[1] === 'wave') {
        if (!asset.hasAudio) return json(res, 200, []);
        const peaks = await cached(asset, 'wave', async () => {
          const pcm = await run('ffmpeg', ['-v', 'error', '-nostdin', '-i', asset.path, '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', 'pipe:1'], true);
          const bins = 500, samples = pcm.length / 4, values = [];
          for (let i = 0; i < bins; i++) { let max = 0; for (let n = Math.floor(i * samples / bins); n < Math.floor((i + 1) * samples / bins); n++) max = Math.max(max, Math.abs(pcm.readFloatLE(n * 4))); values.push(max); }
          const max = Math.max(...values, 0.001); return values.map(x => x / max);
        }); return json(res, 200, peaks);
      }
      const file = await cached(asset, 'preview', async () => {
        const file = path.join(cache, asset.id + '-preview.mp4');
        await run('ffmpeg', ['-v', 'error', '-nostdin', '-i', asset.path, '-vf', 'scale=640:640:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', '-y', file]); return file;
      }); return await serve(req, res, file);
    }
    if (url.pathname === '/api/export' && req.method === 'POST') {
      const config = await body(req), visual = assets.get(config.visual), audio = config.audio ? assets.get(config.audio) : null;
      if (!visual || visual.kind === 'audio') throw Error('Selecciona una imagen o video.');
      if (config.audio && !audio) throw Error('Audio no encontrado.');
      const { addStickerMetadata } = await import('./editor/sticker-metadata.js');
      const { exportPlan, decodeTextOverlay } = await import('./editor/media-utils.js');
      const overlay = decodeTextOverlay(config.textOverlay);
      const { start, audioStart, duration, crop, includeAudio, mode } = exportPlan(config, visual, audio);
      const jobId = id(), directory = path.join(outputRoot, jobId);
      const job = { id: jobId, status: 'working', mode, includeAudio }; jobs.set(jobId, job);
      const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'crear_sticker.ps1'), '-Duration', String(duration), '-OutputDirectory', directory];
      if (visual.kind === 'video') args.push('-VisualStart', String(start));
      if (!includeAudio) args.push('-WithoutAudio');
      if (includeAudio && audio) args.push('-AudioStart', String(audioStart));
      if (crop) args.push('-Crop', JSON.stringify(crop));
      const overlayPath = overlay ? path.join(cache, jobId + '-text.png') : null;
      if (overlay) { await fsp.writeFile(overlayPath, overlay); args.push('-TextOverlay', overlayPath); }
      args.push(visual.path); if (includeAudio && audio) args.push(audio.path);
      run('powershell.exe', args).then(async () => { const webpPath = path.join(directory, 'sticker.webp'); const branded = addStickerMetadata(await fsp.readFile(webpPath)); if (branded.length > (visual.kind === 'video' ? 512000 : 102400)) throw Error('El sticker supera el tamaño máximo. Elige un tramo más corto.'); await fsp.writeFile(webpPath, branded); const manifest = JSON.parse((await fsp.readFile(path.join(directory, 'seleccion.json'), 'utf8')).replace(/^\uFEFF/, '')); job.detail = manifest.compressionDetail; job.status = 'done'; job.files = (includeAudio ? ['sticker.webp', 'audio.ogg'] : ['sticker.webp']).map(name => ({ name, url: `/download/${jobId}/${name}` })); job.directory = directory; }).catch(error => { job.status = 'error'; job.error = error.message; }).finally(() => { if (overlayPath) fsp.unlink(overlayPath).catch(() => {}); });
      return json(res, 202, job);
    }
    if (parts[0] === 'api' && parts[1] === 'job') { const job = jobs.get(parts[2]); return json(res, job ? 200 : 404, job || { error: 'Exportacion no encontrada.' }); }
    if (parts[0] === 'download' && jobs.get(parts[1])?.status === 'done' && jobs.get(parts[1]).files.some(file => file.name === parts[2])) return await serve(req, res, path.join(outputRoot, parts[1], parts[2]), parts[2]);
    const staticFiles = { '/': 'editor/index.html', '/editor.css': 'editor/editor.css', '/editor.js': 'editor/editor.js', '/bridge.js': 'editor/bridge.js', '/conversion-control.js': 'editor/conversion-control.js', '/text-editor.js': 'editor/text-editor.js', '/crop-editor.js': 'editor/crop-editor.js', '/media-utils.js': 'editor/media-utils.js', '/sticker-metadata.js': 'editor/sticker-metadata.js', '/favicon.svg': 'editor/favicon.svg', '/marcador': 'sound-sticker-marcador.txt', '/marcador.txt': 'sound-sticker-marcador.txt' };
    if (staticFiles[url.pathname]) return await serve(req, res, path.join(root, staticFiles[url.pathname]));
    json(res, 404, { error: 'No encontrado.' });
  } catch (error) { if (!res.headersSent && !res.destroyed) json(res, 400, { error: error.message }); else if (!res.destroyed) res.end(); }
});
server.requestTimeout = 0;
server.listen(port, '127.0.0.1', () => console.log(`StickFlow: ${origin}`));
server.on('error', error => { console.error(error.message); process.exit(1); });
