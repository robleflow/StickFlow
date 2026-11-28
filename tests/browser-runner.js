import { backendFetch } from './bridge.js';
const output = document.getElementById('output');
const lines = [];
const log = text => { lines.push(text); output.textContent = lines.join('\n'); };
const check = (condition, message) => { if (!condition) throw Error(message); };
async function api(url, options) { const response = await backendFetch(url, options); const data = await response.json(); if (!response.ok) throw Error(data.error); return data; }
async function upload(name, type) { const blob = await (await fetch('./fixture/' + name)).blob(); return api('/api/upload', { body: new File([blob], name, { type }), method: 'POST' }); }
addEventListener('stickflow-progress', event => log(event.detail));
try {
  const image = await upload('still.png', 'image/png'); log('OK: lectura de imagen con FFmpeg WebAssembly.');
  const audio = await upload('other.wav', 'audio/wav'); log('OK: lectura de audio.');
  const video = await upload('sample.mp4', 'video/mp4'); log('OK: lectura de video.');
  const portrait = await upload('color-portrait.mp4', 'video/mp4');
  const wave = await api('/api/wave/' + audio.id); check(wave.length === 500 && Math.max(...wave) > 0.5, 'Waveform incompleto o filtrado');
  const thumbs = await backendFetch('/api/thumbs/' + video.id); check(thumbs.ok && (await thumbs.blob()).size > 0, 'Miniaturas no disponibles'); log('OK: forma de onda y miniaturas.');
  const textCanvas = document.createElement('canvas'); textCanvas.width = textCanvas.height = 512;
  const textContext = textCanvas.getContext('2d'); textContext.fillStyle = '#ffffff'; textContext.fillRect(320, 320, 100, 80); textContext.fillStyle = '#000000'; textContext.font = '24px Arial, Helvetica, sans-serif'; textContext.fillText('Hola', 330, 380);
  const textOverlay = textCanvas.toDataURL('image/png').split(',')[1];
  for (const config of [
    { visual: portrait.id, includeAudio: false, visualStart: 0, duration: 0.4, crop: { x: 0.08, y: 0.03, width: 0.883, height: 0.589 }, checkColor: true },
    { visual: image.id, includeAudio: false, visualStart: 0, duration: 1 },
    { visual: video.id, includeAudio: false, visualStart: 0.3, duration: 0.8 },
    { visual: image.id, audio: audio.id, visualStart: 0, audioStart: 0.2, duration: 0.8 },
    { visual: video.id, visualStart: 0.3, audioStart: 0.3, duration: 0.8 },
    { visual: video.id, audio: audio.id, visualStart: 0.5, audioStart: 0.1, duration: 0.8 },
    { visual: image.id, audio: audio.id, visualStart: 0, audioStart: 0.1, duration: 0.8, crop: { x: 0.5, y: 0, width: 0.5, height: 1 } },
    { visual: video.id, audio: audio.id, visualStart: 0.2, audioStart: 0.1, duration: 0.8, crop: { x: 0.5, y: 0, width: 0.5, height: 1 } }
  ]) {
    let job = await api('/api/export', { method: 'POST', body: JSON.stringify({ ...config, textOverlay }) });
    for (let n = 0; n < 600 && job.status === 'working'; n++) { await new Promise(resolve => setTimeout(resolve, 200)); job = await api('/api/job/' + job.id); }
    check(job.status === 'done', job.error || 'Tiempo de conversion excedido');
    const [visualBytes, audioBytes] = await Promise.all(job.files.map(async file => new Uint8Array(await (await fetch(file.url)).arrayBuffer())));
    check(job.files.length === (config.includeAudio === false ? 1 : 2), 'Cantidad de archivos incorrecta para el modo');
    check(String.fromCharCode(...visualBytes.slice(8, 12)) === 'WEBP', 'Visual no es WebP');
    if (audioBytes) {
      const view = new DataView(audioBytes.buffer), payload = 27 + audioBytes[26];
      check(String.fromCharCode(...audioBytes.slice(payload, payload + 8)) === 'OpusHead', 'Audio no es Opus');
      check(audioBytes[payload + 9] === 1 && view.getUint32(payload + 12, true) === 48000, 'Audio no es mono a 48 kHz');
    } else check(job.includeAudio === false, 'El resultado sin sonido debe declararlo');
    let total = 0;
    for (let offset = 12; offset + 8 <= visualBytes.length;) { const size = new DataView(visualBytes.buffer).getUint32(offset + 4, true); if (String.fromCharCode(...visualBytes.slice(offset, offset + 4)) === 'ANMF') total += visualBytes[offset + 20] + visualBytes[offset + 21] * 256 + visualBytes[offset + 22] * 65536; offset += 8 + size + size % 2; }
    if (config.visual === video.id || config.visual === portrait.id) check(total === Math.round(config.duration * 1000), 'Duracion WebP incorrecta: ' + total);
    check(visualBytes.length <= ([video.id, portrait.id].includes(config.visual) ? 512000 : 102400), 'Sticker demasiado grande');
    if (config.crop && !config.checkColor) {
      let frame = visualBytes;
      for (let offset = 12; offset + 8 <= frame.length;) {
        const size = new DataView(frame.buffer, frame.byteOffset, frame.byteLength).getUint32(offset + 4, true);
        if (String.fromCharCode(...frame.slice(offset, offset + 4)) === 'ANMF') {
          const chunks = frame.slice(offset + 24, offset + 8 + size), header = new Uint8Array(12);
          header.set(new TextEncoder().encode('RIFF')); new DataView(header.buffer).setUint32(4, chunks.length + 4, true); header.set(new TextEncoder().encode('WEBP'), 8);
          frame = new Uint8Array(12 + chunks.length); frame.set(header); frame.set(chunks, 12); break;
        }
        offset += 8 + size + size % 2;
      }
      const bitmap = await createImageBitmap(new Blob([frame], { type: 'image/webp' }));
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d'); ctx.drawImage(bitmap, 100, 100, 1, 1, 0, 0, 1, 1); bitmap.close();
      const [red, green, blue] = ctx.getImageData(0, 0, 1, 1).data;
      check(blue > 180 && red < 65, 'El encuadre no corresponde a la mitad azul: ' + [red, green, blue]);
    }
    check(new TextDecoder().decode(visualBytes).includes('Hecho con StickFlow'), 'Faltan metadatos de paquete');
    if (config.checkColor) { const bitmap = await createImageBitmap(new Blob([visualBytes], {type:'image/webp'})); const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512; const ctx = canvas.getContext('2d'); ctx.drawImage(bitmap, 0, 0); bitmap.close(); const rgba = ctx.getImageData(0, 0, 512, 512).data; let colored = 0; for (let i=0;i<rgba.length;i+=4) if (Math.max(rgba[i],rgba[i+1],rgba[i+2])-Math.min(rgba[i],rgba[i+1],rgba[i+2])>20) colored++; check(colored > 10000, 'El video recortado perdió el color'); log('OK: color del video recortado verificado por el navegador.'); }
    const textBitmap = await createImageBitmap(new Blob([visualBytes], { type: 'image/webp' }));
    const pixelCanvas = document.createElement('canvas'); pixelCanvas.width = pixelCanvas.height = 1;
    const pixelContext = pixelCanvas.getContext('2d'); pixelContext.drawImage(textBitmap, 350, 340, 1, 1, 0, 0, 1, 1); textBitmap.close();
    check([...pixelContext.getImageData(0, 0, 1, 1).data].every(n => n > 230), 'El fondo de texto no se incorporó al WebP');
    log('OK: texto local incorporado.');
    log('OK: ' + job.mode + (config.crop ? ' · encuadre azul verificado' : '') + (audioBytes ? ' · Opus mono 48 kHz' : ' · sin archivo de audio') + '.');
  }
  log('TODAS LAS PRUEBAS WEB PASARON.');
  await fetch('/result', { method: 'POST', body: JSON.stringify({ status: 'passed', lines }) });
} catch (error) { log('ERROR: ' + error.message); await fetch('/result', { method: 'POST', body: JSON.stringify({ status: 'failed', error: error.message, lines }) }); }
