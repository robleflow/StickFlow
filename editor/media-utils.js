export const ANIMATION_PROFILES = Object.freeze([
  { fps: 15, quality: 55, detail: 512 },
  { fps: 15, quality: 30, detail: 512 },
  { fps: 15, quality: 20, detail: 384, colorLevels: 64 },
  { fps: 15, quality: 12, detail: 256, colorLevels: 32 },
  { fps: 15, quality: 8, detail: 192, colorLevels: 16 },
  { fps: 15, quality: 4, detail: 128, colorLevels: 8 },
  { fps: 15, quality: 1, detail: 96, colorLevels: 8 },
  { fps: 15, quality: 0, detail: 64, colorLevels: 4 }
].map(Object.freeze));
export function animationFilter(base, profile) {
  const levels = profile.colorLevels;
  const expression = levels ? `round(val*${levels - 1}/255)*255/${levels - 1}` : '';
  const colors = levels ? `,format=rgba,lutrgb=r=${expression}:g=${expression}:b=${expression}` : '';
  const down = profile.detail < 512 ? `,scale=${profile.detail}:${profile.detail}` : '';
  const up = profile.detail < 512 ? ',scale=512:512:flags=bilinear' : '';
  return `fps=${profile.fps}:start_time=0,${base}${down}${colors}${up}`;
}
export function webpAnimationStats(data) {
  const bytes = new Uint8Array(data), view = new DataView(bytes.buffer);
  let frames = 0, durationMs = 0;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = view.getUint32(offset + 4, true);
    if (offset + 8 + size > bytes.length) throw Error('WebP incompleto.');
    if (String.fromCharCode(...bytes.subarray(offset, offset + 4)) === 'ANMF' && size >= 16) {
      frames++; durationMs += bytes[offset + 20] + bytes[offset + 21] * 256 + bytes[offset + 22] * 65536;
    }
    offset += 8 + size + size % 2;
  }
  return { frames, durationMs, fps: durationMs ? Number((frames * 1000 / durationMs).toFixed(1)) : 0 };
}
export function classifyDroppedFiles(files) {
  const list = Array.from(files);
  const audio = list.filter(file => /\.(mp3|wav|m4a|aac|ogg|opus|flac)$/i.test(file.name));
  const visual = list.filter(file => /\.(mp4|webm|mov|mkv|avi|gif|png|jpe?g|webp)$/i.test(file.name));
  if (list.length > 2 || audio.length > 1 || visual.length > 1) throw Error('Arrastra una imagen o video y, si quieres, una pista de audio.');
  if (audio.length + visual.length !== list.length) throw Error('Ese formato no es compatible. Usa una imagen, un video o audio.');
  return { visual: visual[0] || null, audio: audio[0] || null };
}
export function decodeTextOverlay(value) {
  if (value == null) return null;
  if (typeof value !== 'string' || value.length > 400000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw Error('La capa de texto no es válida.');
  const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  if (bytes.length < 33 || view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a || view.getUint32(12) !== 0x49484452 || view.getUint32(16) !== 512 || view.getUint32(20) !== 512) throw Error('La capa de texto debe ser una imagen PNG de 512 × 512.');
  return bytes;
}
export function visualFilterArgs(filter, overlayPath = null) {
  const colorFilter = filter + ',format=yuva420p';
  return overlayPath ? ['-i', overlayPath, '-filter_complex', `[0:v:0]${filter}[base];[base][1:v:0]overlay=0:0:format=auto:repeatlast=1,format=yuva420p[out]`, '-map', '[out]'] : ['-map', '0:v:0', '-vf', colorFilter];
}
export function exportPlan(config, visual, externalAudio = null) {
  if (!visual || !['image', 'video'].includes(visual.kind)) throw Error('Selecciona una imagen o un video.');
  const includeAudio = config.includeAudio ?? Boolean(externalAudio || visual.hasAudio);
  if (typeof includeAudio !== 'boolean') throw Error('La opción de sonido no es válida.');
  const audio = includeAudio ? externalAudio || visual : null;
  if (audio && !audio.hasAudio) throw Error('Añade una pista de audio o desactiva Incluir sonido.');
  const start = Number(config.visualStart ?? 0);
  const audioStart = includeAudio ? Number(config.audioStart ?? (externalAudio ? 0 : start)) : 0;
  const duration = Number(config.duration ?? (visual.kind === 'image' && !includeAudio ? 1 : 10));
  if (![start, audioStart, duration].every(Number.isFinite) || start < 0 || audioStart < 0 || duration < 0.2 || duration > 10 || (visual.kind === 'video' && start + duration > visual.duration + 0.002) || (audio && audioStart + duration > audio.duration + 0.002)) throw Error('El recorte está fuera de los límites del archivo.');
  if (includeAudio && !externalAudio && Math.abs(start - audioStart) > 0.001) throw Error('El sonido original debe comenzar junto al video.');
  return { includeAudio, audio, start, audioStart, duration, crop: normalizeCrop(config.crop), mode: `${visual.kind === 'image' ? 'still' : 'motion'}-${includeAudio ? 'sound' : 'silent'}` };
}
export function normalizeCrop(crop) {
  if (crop == null) return null;
  if (typeof crop !== 'object' || Array.isArray(crop)) throw Error('El encuadre no es válido.');
  const rect = Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, crop[key]]));
  if (!Object.values(rect).every(n => typeof n === 'number' && Number.isFinite(n)) || rect.x < 0 || rect.y < 0 || rect.width < 0.001 || rect.height < 0.001 || rect.x + rect.width > 1.00000001 || rect.y + rect.height > 1.00000001) throw Error('El encuadre debe quedar dentro de la imagen.');
  rect.width = Math.min(rect.width, 1 - rect.x); rect.height = Math.min(rect.height, 1 - rect.y);
  return rect;
}
export function cropFilter(crop) {
  const rect = normalizeCrop(crop); if (!rect) return '';
  const n = number => String(Number(number.toFixed(8)));
  return `crop=iw*${n(rect.width)}:ih*${n(rect.height)}:iw*${n(rect.x)}:ih*${n(rect.y)}:exact=1,`;
}
export function fitCrop(width, height, ratio = 1, scale = 1, center = { x: 0.5, y: 0.5 }) {
  if (![width, height, ratio].every(n => Number.isFinite(n) && n > 0)) throw Error('No se pudieron leer las dimensiones de la imagen.');
  const w = Math.min(width, height * ratio) * Math.max(Math.min(1, 1 / Math.min(width, height)), Math.min(1, Math.max(0.05, scale)));
  const h = w / ratio;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  return normalizeCrop({ x: clamp(center.x - w / width / 2, 0, Math.max(0, 1 - w / width)), y: clamp(center.y - h / height / 2, 0, Math.max(0, 1 - h / height)), width: w / width, height: h / height });
}
export function moveCrop(crop, dx, dy) {
  const rect = normalizeCrop(crop);
  return { ...rect, x: Math.max(0, Math.min(1 - rect.width, rect.x + dx)), y: Math.max(0, Math.min(1 - rect.height, rect.y + dy)) };
}
export function resizeCrop(crop, corner, dx, dy, width, height, free = false) {
  if (free) {
    const rect = normalizeCrop(crop), clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
    const minW = Math.min(rect.width, Math.max(0.001, 1 / width)), minH = Math.min(rect.height, Math.max(0.001, 1 / height));
    let left = rect.x, top = rect.y, right = rect.x + rect.width, bottom = rect.y + rect.height;
    if (corner.includes('w')) left = clamp(left + dx, 0, right - minW);
    if (corner.includes('e')) right = clamp(right + dx, left + minW, 1);
    if (corner.includes('n')) top = clamp(top + dy, 0, bottom - minH);
    if (corner.includes('s')) bottom = clamp(bottom + dy, top + minH, 1);
    return normalizeCrop({ x: left, y: top, width: right - left, height: bottom - top });
  }
  const rect = normalizeCrop(crop), ratio = rect.width * width / (rect.height * height);
  const sx = corner.includes('e') ? 1 : -1, sy = corner.includes('s') ? 1 : -1;
  const anchorX = (rect.x + (sx < 0 ? rect.width : 0)) * width;
  const anchorY = (rect.y + (sy < 0 ? rect.height : 0)) * height;
  const maxWidth = Math.min(sx > 0 ? width - anchorX : anchorX, (sy > 0 ? height - anchorY : anchorY) * ratio);
  const minWidth = Math.min(maxWidth, Math.max(1, ratio, Math.min(width, height * ratio) * 0.05));
  const deltaX = dx * width * sx, deltaY = dy * height * sy * ratio;
  const w = Math.max(minWidth, Math.min(maxWidth, rect.width * width + (Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY))), h = w / ratio;
  return normalizeCrop({ x: (sx > 0 ? anchorX : anchorX - w) / width, y: (sy > 0 ? anchorY : anchorY - h) / height, width: w / width, height: h / height });
}
export function alignWebpDuration(data, milliseconds) {
  const bytes = new Uint8Array(data), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const positions = [], durations = [];
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = view.getUint32(offset + 4, true);
    if (offset + 8 + size > bytes.length) throw Error('El WebP está incompleto.');
    if (String.fromCharCode(...bytes.subarray(offset, offset + 4)) === 'ANMF' && size >= 16) {
      const p = offset + 20; positions.push(p); durations.push(bytes[p] + bytes[p + 1] * 256 + bytes[p + 2] * 65536);
    }
    offset += 8 + size + size % 2;
  }
  if (!positions.length) return bytes;
  const last = durations.length - 1;
  durations[last] += milliseconds - durations.reduce((a, b) => a + b, 0);
  if (durations[last] < 8 && last > 0) { durations[last - 1] -= 8 - durations[last]; durations[last] = 8; }
  durations.forEach((n, i) => {
    if (n < 8 || n > 0xffffff) throw Error('No se pudo ajustar la duración del video.');
    const p = positions[i]; bytes[p] = n & 255; bytes[p + 1] = n >> 8 & 255; bytes[p + 2] = n >> 16 & 255;
  });
  return bytes;
}
export async function createPackage(visual, audio = null) {
  const encode = bytes => { let value = ''; for (let offset = 0; offset < bytes.length; offset += 8192) value += String.fromCharCode(...bytes.subarray(offset, offset + 8192)); return btoa(value); };
  return new Blob([JSON.stringify({ format: 'stickflow', version: 1, visual: encode(new Uint8Array(await visual.arrayBuffer())), audio: audio ? encode(new Uint8Array(await audio.arrayBuffer())) : null })], { type: 'application/json' });
}
