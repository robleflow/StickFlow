import { alignWebpDuration, cropFilter, exportPlan, decodeTextOverlay, visualFilterArgs, ANIMATION_PROFILES, animationFilter, webpAnimationStats } from './media-utils.js';
import { addStickerMetadata } from './sticker-metadata.js';
import { withDeadline, phaseProgress } from './conversion-control.js';

const realFetch = globalThis.fetch.bind(globalThis);
const isBrowser = globalThis.STICKFLOW_MODE !== 'server';
const assets = new Map(), jobs = new Map();
let enginePromise, activeEngine, serial = Promise.resolve();
const uid = () => crypto.randomUUID().replaceAll('-', '');
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const notify = text => dispatchEvent(new CustomEvent('stickflow-progress', { detail: text }));
const queue = fn => { const next = serial.then(fn, fn); serial = next.catch(() => {}); return next; };
const format = n => String(Math.floor(n * 1000000) / 1000000);
const filter = 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,setsar=1,format=yuva420p';

function resetEngine(ff) {
  if (!ff) return;
  if (activeEngine === ff) { activeEngine = null; enginePromise = null; }
  ff.terminate();
}
const workerCall = (ff, operation, signal, timeoutMs = 120000) => withDeadline(operation, { signal, timeoutMs, onStop: () => resetEngine(ff) });

async function engine() {
  if (!enginePromise) {
    let loadingEngine;
    enginePromise = (async () => {
    notify('Preparando StickFlow por primera vez. El motor se descarga automáticamente…');
    const { FFmpeg } = await import('./vendor/ffmpeg/index.js');
    const ff = new FFmpeg();
    loadingEngine = ff;
    activeEngine = ff;
    ff.stickflowLogs = [];
    ff.on('log', ({ message }) => { ff.stickflowLogs.push(message); if (ff.stickflowLogs.length > 30) ff.stickflowLogs.shift(); });
    await workerCall(ff, () => ff.load({ coreURL: new URL('./vendor/core/ffmpeg-core.js', import.meta.url).href, wasmURL: new URL('./vendor/core/ffmpeg-core.wasm', import.meta.url).href }), undefined, 60000);
    // Un reinicio recupera los archivos originales sin perder la selección del usuario.
    for (const asset of assets.values()) await workerCall(ff, async () => ff.writeFile(asset.filePath, new Uint8Array(await asset.sourceBlob.arrayBuffer())), undefined, 30000);
    return ff;
    })().catch(error => { if (activeEngine === loadingEngine) resetEngine(loadingEngine); throw Error('No se pudo cargar el motor. Comprueba tu conexión y usa un navegador actualizado. ' + error.message); });
  }
  return enginePromise;
}
async function exec(ff, args, job = null, duration = 0) {
  const progress = event => {
    if (!job || job.status !== 'working') return;
    const value = phaseProgress(event.time, duration);
    if (value !== null) job.progress = Math.max(job.progress || 0, value);
    job.updatedAt = Date.now();
  };
  ff.on('progress', progress);
  try {
    const code = await workerCall(ff, () => ff.exec(['-v', 'error', ...args], 120000), job?.controller.signal);
    if (code !== 0) throw Error('La conversión no pudo terminar. Prueba un tramo más corto o vuelve a intentarlo.');
    if (job) job.progress = 1;
  } catch (error) {
    resetEngine(ff);
    throw error;
  } finally { ff.off('progress', progress); }
}
async function memo(asset, name, fn) {
  if (!asset.work[name]) asset.work[name] = queue(fn).catch(error => { delete asset.work[name]; throw error; });
  return asset.work[name];
}
function publicAsset(a) { return { id: a.id, name: a.name, kind: a.kind, duration: a.duration, hasAudio: a.hasAudio, url: a.url }; }
async function upload(file) {
  if (!(file instanceof Blob) || !file.size) throw Error('Selecciona un archivo válido.');
  if (file.size > 100 * 1024 * 1024) throw Error('En la web, usa archivos de hasta 100 MB. Para archivos más grandes, usa StickFlow para Windows.');
  if ([...assets.values()].reduce((sum, a) => sum + a.size, 0) + file.size > 200 * 1024 * 1024) throw Error('Esta sesión ya tiene muchos archivos. Guarda tu sticker y recarga la página para comenzar otro.');
  return queue(async () => {
    const ff = await engine(), id = uid();
    const name = file.name || 'archivo', ext = name.split('.').at(-1).toLowerCase();
    const kind = ['png', 'jpg', 'jpeg', 'webp'].includes(ext) ? 'image' : ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'flac'].includes(ext) ? 'audio' : ['mp4', 'webm', 'mov', 'mkv', 'avi', 'gif'].includes(ext) ? 'video' : null;
    if (!kind) throw Error('Elige una imagen, un video o un archivo de audio compatible.');
    const filePath = id + '.' + ext, probePath = id + '.json';
    await workerCall(ff, async () => ff.writeFile(filePath, new Uint8Array(await file.arrayBuffer())));
    // El core 0.12.10 puede devolver -1 aun escribiendo un resultado valido.
    // La evidencia de lectura es el JSON y sus streams, no ese codigo aislado.
    await workerCall(ff, () => ff.ffprobe(['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', filePath, '-o', probePath], 30000), undefined, 35000);
    let probe;
    try { probe = JSON.parse(await workerCall(ff, () => ff.readFile(probePath, 'utf8'), undefined, 15000)); }
    catch { try { await workerCall(ff, () => ff.deleteFile(filePath), undefined, 3000); } catch { } throw Error('No se pudo leer el archivo. Prueba con MP4, PNG, JPG, MP3 o WAV.'); }
    finally { try { await workerCall(ff, () => ff.deleteFile(probePath), undefined, 3000); } catch { } }
    if (!Array.isArray(probe.streams) || !probe.streams.some(s => s.codec_type === (kind === 'audio' ? 'audio' : 'video'))) { await workerCall(ff, () => ff.deleteFile(filePath), undefined, 3000); throw Error('No se encontró una pista compatible en el archivo.'); }
    const duration = Number(probe.format?.duration) || 0;
    if (kind !== 'image' && duration < 0.2) { await ff.deleteFile(filePath); throw Error('El archivo debe durar al menos 0.2 segundos.'); }
    const asset = { id, name, kind, duration, hasAudio: probe.streams.some(s => s.codec_type === 'audio'), filePath, size: file.size, sourceBlob: file, url: URL.createObjectURL(file), work: {} };
    assets.set(id, asset);
    return publicAsset(asset);
  });
}
async function convert(config, job) {
  const signal = job.controller.signal;
  const ff = await withDeadline(() => engine(), { signal, timeoutMs: 90000, onStop: () => resetEngine(activeEngine) });
  const visual = assets.get(config.visual), external = config.audio ? assets.get(config.audio) : null;
  if (config.audio && !external) throw Error('Vuelve a seleccionar el audio.');
  const { audio, start, audioStart, duration, includeAudio, mode, crop } = exportPlan(config, visual, external);
  job.mode = mode; job.includeAudio = includeAudio;
  const outputFilter = cropFilter(crop) + filter;
  const output = job.id + '.webp', audioOutput = job.id + '.ogg';
  const overlay = decodeTextOverlay(config.textOverlay), overlayPath = overlay ? job.id + '-text.png' : null;
  const files = [];
  try {
    if (overlay) await workerCall(ff, () => ff.writeFile(overlayPath, overlay), signal);
    let visualData;
    job.message = 'Preparando la imagen del sticker…';
    if (visual.kind === 'video') {
      const profiles = ANIMATION_PROFILES;
      for (const [index, profile] of profiles.entries()) {
        const { fps, quality, detail, codec = 'libwebp_anim' } = profile;
        job.phase = 'video'; job.attempt = index + 1; job.attempts = profiles.length; job.progress = 0;
        job.message = `${detail < 256 ? 'Compresión intensa' : 'Convirtiendo a ' + fps + ' fps'} · intento ${job.attempt} de ${profiles.length}`;
        job.detail = detail;
        await exec(ff, ['-ss', format(start), '-i', visual.filePath, ...visualFilterArgs(animationFilter(outputFilter, profile), overlayPath), '-t', format(duration), '-c:v', codec, '-lossless', '0', '-q:v', String(quality), '-loop', '0', '-an', output], job, duration);
        visualData = addStickerMetadata(await workerCall(ff, () => ff.readFile(output), signal));
        if (visualData.length <= 512000) break;
      }
      if (visualData.length > 512000) throw Error('El archivo supera el límite de 500 KiB del sticker incluso con compresión máxima. No se ha recortado tu selección.');
      visualData = alignWebpDuration(visualData, Math.round(duration * 1000));
      job.fps = webpAnimationStats(visualData).fps;
    } else {
      for (const [index, quality] of [85, 60, 35, 10].entries()) {
        job.phase = 'image'; job.attempt = index + 1; job.attempts = 4; job.progress = null;
        job.message = `Preparando imagen · intento ${job.attempt} de 4`;
        await exec(ff, ['-i', visual.filePath, ...visualFilterArgs(outputFilter, overlayPath), '-frames:v', '1', '-c:v', 'libwebp', '-lossless', '0', '-q:v', String(quality), '-an', output], job);
        visualData = addStickerMetadata(await workerCall(ff, () => ff.readFile(output), signal)); if (visualData.length <= 102400) break;
      }
      if (visualData.length > 102400) throw Error('La imagen tiene demasiado detalle. Prueba con una imagen más sencilla.');
    }
    files.push({ name: 'sticker.webp', url: URL.createObjectURL(new Blob([visualData], { type: 'image/webp' })) });
    if (includeAudio) {
      job.message = 'Añadiendo el sonido…';
      job.phase = 'audio'; job.progress = 0;
      await exec(ff, ['-ss', format(audioStart), '-i', audio.filePath, '-t', format(duration), '-map', '0:a:0', '-vn', '-af', 'aresample=48000:async=1:first_pts=0,apad', '-c:a', 'libopus', '-ac', '1', '-ar', '48000', '-b:a', '64k', '-application', 'audio', '-f', 'ogg', audioOutput], job, duration);
      const audioData = await workerCall(ff, () => ff.readFile(audioOutput), signal);
      files.push({ name: 'audio.ogg', url: URL.createObjectURL(new Blob([audioData], { type: 'audio/ogg' })) });
    }
    if (signal.aborted || job.status !== 'working') return;
    job.files = files; job.status = 'done'; job.progress = 1; job.directory = '';
  } finally {
    if (job.status !== 'done') files.forEach(file => URL.revokeObjectURL(file.url));
    for (const file of [output, audioOutput, overlayPath].filter(Boolean)) { try { await workerCall(ff, () => ff.deleteFile(file), undefined, 3000); } catch { } }
  }
}
export async function backendFetch(input, options = {}) {
  if (!isBrowser) return realFetch(input, options);
  const url = new URL(input, location.href), parts = url.pathname.split('/').filter(Boolean);
  const apiIndex = parts.indexOf('api');
  if (apiIndex === -1 || url.protocol === 'blob:') return realFetch(input, options);
  const action = parts[apiIndex + 1], id = parts[apiIndex + 2];
  try {
    if (action === 'upload') return json(await upload(options.body));
    if (action === 'export') {
      const config = JSON.parse(options.body), job = { id: uid(), status: 'working', progress: null, startedAt: Date.now(), message: 'Preparando el sticker…' };
      Object.defineProperty(job, 'controller', { value: new AbortController() });
      jobs.set(job.id, job);
      queue(() => withDeadline(() => convert(config, job), { signal: job.controller.signal, timeoutMs: 360000, onStop: () => { if (!job.controller.signal.aborted) job.controller.abort(); }, timeoutMessage: 'La conversión tardó demasiado. Puedes reintentar con un tramo más corto.' })).catch(error => { if (job.status === 'cancelled') return; job.status = 'error'; job.error = error.message; });
      return json(job, 202);
    }
    if (action === 'cancel') {
      const job = jobs.get(id); if (!job) return json({ error: 'No se encontró la conversión.' }, 404);
      if (job.status === 'working') { job.status = 'cancelled'; job.controller.abort(); }
      return json({ id: job.id, status: job.status });
    }
    if (action === 'job') return json(jobs.get(id) || { error: 'No se encontró el sticker.' }, jobs.has(id) ? 200 : 404);
    if (action === 'preset') return json([]);
    const asset = assets.get(id); if (!asset) throw Error('Vuelve a seleccionar el archivo.');
    if (action === 'thumbs') {
      const bytes = await memo(asset, 'thumbs', async () => {
        const ff = await engine(), output = asset.id + '-thumbs.webp';
        // En @ffmpeg/core 0.12.10, el codificador mjpeg corrompe el estado global de libwebp_anim y vuelve grises los stickers posteriores.
        try { await exec(ff, ['-i', asset.filePath, '-vf', `fps=${12 / asset.duration},scale=144:82:force_original_aspect_ratio=decrease,pad=144:82:(ow-iw)/2:(oh-ih)/2,tile=12x1,format=yuva420p`, '-frames:v', '1', '-c:v', 'libwebp', '-lossless', '0', '-q:v', '75', '-an', output]); return await workerCall(ff, () => ff.readFile(output)); }
        finally { try { await workerCall(ff, () => ff.deleteFile(output), undefined, 3000); } catch { } }
      }); return new Response(bytes, { headers: { 'Content-Type': 'image/webp' } });
    }
    if (action === 'wave') {
      if (!asset.hasAudio) return json([]);
      const values = await memo(asset, 'wave', async () => {
        const ff = await engine(), output = asset.id + '-wave.raw';
        try {
          await exec(ff, ['-i', asset.filePath, '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', output]);
          const bytes = await workerCall(ff, () => ff.readFile(output)), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), samples = bytes.length / 4;
          const values = Array.from({ length: 500 }, (_, i) => { let max = 0; for (let n = Math.floor(i * samples / 500); n < Math.floor((i + 1) * samples / 500); n++) max = Math.max(max, Math.abs(view.getFloat32(n * 4, true))); return max; });
          const max = Math.max(...values, 0.001); return values.map(x => x / max);
        } finally { try { await ff.deleteFile(output); } catch { } }
      }); return json(values);
    }
    if (action === 'preview') {
      const bytes = await memo(asset, 'preview', async () => {
        const ff = await engine(), output = asset.id + '-preview.mp4';
        try { await exec(ff, ['-i', asset.filePath, '-vf', 'scale=640:640:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', output]); return await ff.readFile(output); }
        finally { try { await ff.deleteFile(output); } catch { } }
      }); return new Response(bytes, { headers: { 'Content-Type': 'video/mp4' } });
    }
    throw Error('Esta opción no está disponible.');
  } catch (error) { return json({ error: error.message }, 400); }
}
