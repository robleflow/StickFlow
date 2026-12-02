'use strict';
import { backendFetch as fetch } from './bridge.js';
import { createPackage, classifyDroppedFiles, webpAnimationStats } from './media-utils.js';
import { TextEditor } from './text-editor.js';
import { CropEditor } from './crop-editor.js';
const $ = id => document.getElementById(id);
const state = { visual: null, audio: null, soundEnabled: false, crop: null, start: 0, audioStart: 0, duration: 10, cursor: 0, playing: false, exporting: false, exportJob: null, cancelRequested: false, uploading: 0, zoom: 1, waves: new Map(), thumbs: new Map(), fallback: new Set() };
const video = $('preview-video'), sound = $('preview-audio');
const textEditor = new TextEditor(() => { $('result').hidden = true; });
new ResizeObserver(() => { const stage = $('preview-stage'), side = Math.min(stage.clientWidth, stage.clientHeight); Object.assign($('text-overlay').style, { width: side + 'px', height: side + 'px' }); }).observe($('preview-stage'));
const cropEditor = new CropEditor(crop => { state.crop = crop; $('result').hidden = true; renderCrop(); });
function frameDimensions() { return state.visual?.kind === 'video' ? { width: video.videoWidth, height: video.videoHeight } : { width: $('preview-image').naturalWidth, height: $('preview-image').naturalHeight }; }
function renderCrop() {
  const dimensions = frameDimensions(), source = state.visual?.kind === 'video' ? video : $('preview-image');
  const canvas = $('preview-canvas');
  canvas.hidden = !state.visual;
  video.style.opacity = '0'; $('preview-image').style.opacity = '0';
  $('crop-full').disabled = !state.visual || state.exporting;
  $('crop-open').disabled = !state.visual || !dimensions.width || !dimensions.height || state.exporting;
  $('crop-full').setAttribute('aria-pressed', String(!state.crop)); $('crop-open').setAttribute('aria-pressed', String(Boolean(state.crop)));
  $('crop-open').textContent = state.crop ? 'Editar encuadre' : 'Recortar encuadre';
  $('crop-status').textContent = state.crop ? 'Encuadre personalizado' : 'Imagen completa';
  if (!state.visual || !dimensions.width || !dimensions.height || (source === video && video.readyState < 2)) return;
  const c = state.crop || { x: 0, y: 0, width: 1, height: 1 }, width = c.width * dimensions.width, height = c.height * dimensions.height;
  const scale = Math.min(512 / width, 512 / height), ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.drawImage(source, c.x * dimensions.width, c.y * dimensions.height, width, height, (512 - width * scale) / 2, (512 - height * scale) / 2, width * scale, height * scale);
}
const fmt = seconds => { const s = Math.max(0, seconds || 0); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
const short = (seconds, interval = 1) => interval < 1 ? `${seconds.toFixed(interval < 0.1 ? 2 : 1)}s` : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const effectiveAudio = () => state.soundEnabled ? state.audio || (state.visual?.hasAudio ? state.visual : null) : null;
const audioOffset = () => state.audio ? state.audioStart : state.start;
const canExport = () => Boolean(state.visual && (!state.soundEnabled || effectiveAudio()) && state.duration >= 0.2);
const canPreview = () => Boolean(state.visual && (state.visual.kind === 'video' || effectiveAudio()));
function message(title, detail, error = false) { $('status-title').textContent = title; $('status').textContent = detail; document.querySelector('.export-copy').classList.toggle('error', error); }
async function api(url, options = {}) { const res = await fetch(url, options); const data = await res.json(); if (!res.ok) throw Error(data.error || 'No se pudo completar la operacion.'); return data; }
const post = (url, data) => api(url, { method: 'POST', headers: { 'X-Sticker-Local': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
function maxDuration() { return Math.min(10, state.visual?.kind === 'video' ? state.visual.duration - state.start : 10, effectiveAudio() ? effectiveAudio().duration - audioOffset() : 10); }
function normalize() {
  const visualLength = state.visual?.kind === 'video' ? state.visual.duration : Infinity;
  state.start = clamp(state.start, 0, Math.max(0, visualLength - 0.2));
  if (state.audio) state.audioStart = clamp(state.audioStart, 0, Math.max(0, state.audio.duration - 0.2));
  state.duration = Math.floor(clamp(state.duration, 0.2, maxDuration()) * 1000 + 0.00001) / 1000;
  state.cursor = clamp(state.cursor, 0, state.duration);
}
function stop(reset = false) { state.playing = false; video.pause(); sound.pause(); if (reset) state.cursor = 0; $('play').innerHTML = '<svg><use href="#i-play"/></svg>'; $('play').setAttribute('aria-label', 'Reproducir recorte'); }
function seek() {
  const visualTime = state.start + state.cursor, audioTime = audioOffset() + state.cursor;
  if (state.visual?.kind === 'video' && video.readyState) video.currentTime = visualTime;
  if (state.audio && sound.readyState) sound.currentTime = audioTime;
  if (state.visual?.kind !== 'video' && effectiveAudio() && sound.readyState) sound.currentTime = audioTime;
  updatePlayhead();
  requestAnimationFrame(renderCrop);
}
function setSoundSource() {
  const a = effectiveAudio();
  if (a && (state.audio || state.visual?.kind !== 'video')) sound.src = a.url;
  else { sound.removeAttribute('src'); sound.load(); }
  video.muted = Boolean(state.audio || !a);
}
function updatePlayhead() {
  $('elapsed').textContent = fmt(state.cursor);
  for (const type of ['visual', 'audio']) {
    const head = $(type + '-track').querySelector('.playhead'); if (!head) continue;
    const a = type === 'visual' ? state.visual : effectiveAudio();
    if (!a) continue;
    const length = a.kind === 'image' ? 10 : a.duration;
    const offset = type === 'visual' ? state.start : audioOffset();
    head.style.left = `${100 * (offset + state.cursor) / length}%`;
    head.setAttribute('aria-valuemax', String(state.duration));
    head.setAttribute('aria-valuenow', state.cursor.toFixed(2));
    head.setAttribute('aria-valuetext', `${fmt(state.cursor)} de ${fmt(state.duration)}`);
  }
}
function renderSummary() {
  const staticSilent = state.visual?.kind === 'image' && !state.soundEnabled;
  const mode = state.visual ? `${state.visual.kind === 'image' ? 'still' : 'motion'}-${state.soundEnabled ? 'sound' : 'silent'}` : null;
  const modeLabels = { 'still-silent': 'Imagen fija · Sin sonido', 'motion-silent': 'Animado · Sin sonido', 'motion-sound': 'Animado · Con sonido', 'still-sound': 'Imagen fija · Con sonido' };
  $('output-mode').textContent = mode ? modeLabels[mode] : 'Cuatro formatos. Un mismo editor.';
  document.querySelectorAll('[data-output-mode]').forEach(el => el.classList.toggle('selected', el.dataset.outputMode === mode));
  $('sound-enabled').checked = state.soundEnabled; $('sound-enabled').disabled = state.exporting;
  $('audio-options').hidden = !state.soundEnabled;
  $('duration-control').hidden = staticSilent;
  $('preview-transport').hidden = Boolean(staticSilent);
  $('timeline-panel').hidden = !state.visual || Boolean(staticSilent);
  $('visual-track-row').hidden = state.visual?.kind === 'image';
  $('audio-track-row').hidden = !state.soundEnabled;
  $('audio-legend').hidden = !state.soundEnabled;
  $('step-load').classList.toggle('done', Boolean(state.visual));
  $('step-trim').classList.toggle('active', Boolean(state.visual));
  $('step-create').classList.toggle('active', canExport());
  $('duration-value').textContent = state.visual ? state.duration.toFixed(2) : '0.00';
  $('duration').value = state.duration; $('duration').disabled = !state.visual || state.exporting;
  $('preview-duration').textContent = fmt(state.visual ? state.duration : 0);
  $('visual-range').textContent = !state.visual ? '—' : state.visual.kind === 'image' ? 'Imagen fija' : `${fmt(state.start)} — ${fmt(state.start + state.duration)}`;
  $('audio-range').textContent = effectiveAudio() ? `${fmt(audioOffset())} — ${fmt(audioOffset() + state.duration)}` : 'Sin audio';
  $('play').disabled = !canPreview() || state.exporting; $('restart').disabled = !state.visual;
  $('export').disabled = !canExport() || state.exporting || state.uploading > 0;
  $('export-progress').hidden = !state.exporting;
  $('cancel-export').hidden = !state.exporting || globalThis.STICKFLOW_MODE === 'server';
  $('cancel-export').disabled = state.cancelRequested;
  $('cancel-export').textContent = state.cancelRequested ? 'Cancelando…' : 'Cancelar';
  $('pick-visual').disabled = state.exporting;
  $('pick-audio').disabled = state.exporting;
  $('original-audio').disabled = state.exporting;
  renderCrop();
  textEditor.setEnabled(Boolean(state.visual) && !state.exporting);
  $('original-audio').hidden = !(state.audio && state.visual?.hasAudio);
  $('sound-indicator').textContent = effectiveAudio() ? state.audio ? 'Audio externo' : 'Sonido original' : 'Sin sonido';
  $('link-label').textContent = !state.soundEnabled ? 'Sticker sin sonido' : state.audio ? 'Pistas independientes · inicio conjunto' : state.visual?.hasAudio ? 'Sonido original vinculado al video' : 'Elige una pista de audio';
  for (const type of ['visual', 'audio']) {
    const selection = $(type + '-track').querySelector('.track-selection'); if (!selection) continue;
    const a = type === 'visual' ? state.visual : effectiveAudio();
    // Al cambiar de modo, la pista anterior puede seguir en el DOM hasta el siguiente render.
    if (!a) continue;
    const length = a.kind === 'image' ? 10 : a.duration;
    const offset = type === 'visual' ? state.start : audioOffset();
    selection.style.left = `${100 * offset / length}%`; selection.style.width = `${100 * state.duration / length}%`;
    selection.querySelector('.left').setAttribute('aria-valuenow', offset.toFixed(2));
    selection.querySelector('.right').setAttribute('aria-valuenow', (offset + state.duration).toFixed(2));
  }
  updatePlayhead();
}
function changeSelection(type, mode, delta, initial) {
  stop(true);
  const linked = type === 'audio' && !state.audio;
  const field = type === 'visual' || linked ? 'start' : 'audioStart';
  const a = type === 'visual' ? state.visual : effectiveAudio();
  if (!a) return;
  if (a.kind === 'image') { if (mode !== 'right') return; state.duration = clamp(initial.duration + delta, 0.2, 10); normalize(); renderSummary(); seek(); return; }
  const sourceLength = a.duration;
  if (mode === 'move') { state[field] = clamp(initial.offset + delta, 0, sourceLength - initial.duration); state.duration = initial.duration; }
  if (mode === 'left') {
    const end = initial.offset + initial.duration;
    state[field] = clamp(initial.offset + delta, Math.max(0, end - 10), end - 0.2);
    state.duration = end - state[field];
  }
  if (mode === 'right') { state[field] = initial.offset; state.duration = clamp(initial.duration + delta, 0.2, Math.min(10, sourceLength - initial.offset)); }
  normalize(); renderSummary(); seek();
}
function wireSelection(type, content, selection, length) {
  const head = content.querySelector('.playhead');
  const scrub = clientX => {
    if (state.exporting) return;
    stop();
    const rect = content.getBoundingClientRect(), offset = type === 'visual' ? state.start : audioOffset();
    state.cursor = clamp((clientX - rect.left) / rect.width * length - offset, 0, state.duration);
    seek(); renderSummary();
  };
  head.addEventListener('pointerdown', event => {
    if (state.exporting) return;
    event.preventDefault(); event.stopPropagation(); head.setPointerCapture(event.pointerId);
    scrub(event.clientX);
    const move = next => scrub(next.clientX);
    const done = () => { head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', done); head.removeEventListener('pointercancel', done); };
    head.addEventListener('pointermove', move); head.addEventListener('pointerup', done); head.addEventListener('pointercancel', done);
  });
  head.addEventListener('keydown', event => {
    if (state.exporting || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); stop();
    state.cursor = event.key === 'Home' ? 0 : event.key === 'End' ? state.duration : clamp(state.cursor + (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 1 : 0.05), 0, state.duration);
    seek(); renderSummary();
  });
  selection.addEventListener('pointerdown', event => {
    if (state.exporting) return;
    event.preventDefault();
    const mode = event.target.classList.contains('left') ? 'left' : event.target.classList.contains('right') ? 'right' : 'move';
    const initial = { offset: type === 'visual' ? state.start : audioOffset(), duration: state.duration };
    const x = event.clientX, width = content.getBoundingClientRect().width;
    selection.setPointerCapture(event.pointerId);
    const move = e => changeSelection(type, mode, (e.clientX - x) / width * length, initial);
    const up = () => { selection.removeEventListener('pointermove', move); selection.removeEventListener('pointerup', up); selection.removeEventListener('pointercancel', up); };
    selection.addEventListener('pointermove', move); selection.addEventListener('pointerup', up); selection.addEventListener('pointercancel', up);
  });
  for (const handle of selection.querySelectorAll('.handle')) handle.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || state.exporting) return;
    event.preventDefault();
    changeSelection(type, handle.classList.contains('left') ? 'left' : 'right', (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 1 : 0.05), { offset: type === 'visual' ? state.start : audioOffset(), duration: state.duration });
  });
  content.addEventListener('pointerdown', event => {
    if (selection.contains(event.target) || head.contains(event.target) || state.exporting) return;
    scrub(event.clientX);
  });
}
function renderTrack(type) {
  const wrapper = $(type + '-track'), scroll = wrapper.scrollLeft;
  const a = type === 'visual' ? state.visual : effectiveAudio();
  wrapper.replaceChildren();
  if (!a) { const empty = document.createElement('div'); empty.className = 'track-placeholder'; empty.textContent = type === 'visual' ? 'Los fotogramas aparecerán aquí' : 'Añade audio o usa el sonido del video'; wrapper.append(empty); return; }
  const length = a.kind === 'image' ? 10 : a.duration;
  const content = document.createElement('div'); content.className = 'track-content'; content.style.width = `${state.zoom * 100}%`;
  const ruler = document.createElement('div'); ruler.className = 'ruler';
  for (let i = 0; i <= 8 * state.zoom; i++) { const tick = document.createElement('span'); tick.style.left = `${100 * i / (8 * state.zoom)}%`; tick.textContent = short(length * i / (8 * state.zoom), length / (8 * state.zoom)); ruler.append(tick); }
  const media = document.createElement('div'); media.className = 'track-media';
  if (type === 'visual') {
    if (a.kind === 'image') { media.style.backgroundImage = `url("${a.url}")`; media.style.backgroundSize = 'auto 100%'; media.style.backgroundRepeat = 'repeat-x'; }
    else if (state.thumbs.has(a.id)) media.style.backgroundImage = `url("${state.thumbs.get(a.id)}")`;
    else apiThumbs(a, type);
  } else {
    const canvas = document.createElement('canvas'); canvas.width = 1500; canvas.height = 100; media.append(canvas);
    if (state.waves.has(a.id)) drawWave(canvas, state.waves.get(a.id));
    else loadWave(a);
  }
  const selection = document.createElement('div'); selection.className = 'track-selection'; selection.setAttribute('aria-label', 'Mover tramo de ' + (type === 'visual' ? 'video' : 'audio'));
  for (const side of ['left', 'right']) { const handle = document.createElement('button'); handle.className = 'handle ' + side; handle.setAttribute('role', 'slider'); handle.setAttribute('aria-label', `${side === 'left' ? 'Inicio' : 'Final'} del ${type === 'visual' ? 'visual' : 'audio'}`); handle.setAttribute('aria-valuemin', '0'); handle.setAttribute('aria-valuemax', String(length)); selection.append(handle); }
  const head = document.createElement('button'); head.type = 'button'; head.className = 'playhead';
  head.title = 'Arrastra el triángulo blanco para recorrer la selección';
  head.setAttribute('role', 'slider'); head.setAttribute('aria-label', 'Recorrer la selección de ' + (type === 'visual' ? 'video' : 'audio')); head.setAttribute('aria-valuemin', '0');
  content.append(ruler, media, selection, head); wrapper.append(content); wrapper.scrollLeft = scroll;
  wireSelection(type, content, selection, length); renderSummary();
}
const pending = new Set();
async function apiThumbs(a, type) {
  const key = 'thumbs-' + a.id; if (pending.has(key)) return; pending.add(key);
  try { const res = await fetch('/api/thumbs/' + a.id); if (!res.ok) throw Error(); state.thumbs.set(a.id, URL.createObjectURL(await res.blob())); if (state.visual?.id === a.id) renderTrack(type); }
  catch { /* El recorte y la reproduccion siguen disponibles sin miniaturas. */ }
  finally { pending.delete(key); }
}
function drawWave(canvas, values) {
  const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#2DD4BF';
  const step = canvas.width / values.length;
  values.forEach((value, i) => { const height = Math.max(2, value * 88); ctx.fillRect(i * step, (100 - height) / 2, Math.max(1, step - 1), height); });
}
async function loadWave(a) {
  const key = 'wave-' + a.id; if (pending.has(key)) return; pending.add(key);
  try { const peaks = await api('/api/wave/' + a.id); state.waves.set(a.id, peaks); if (effectiveAudio()?.id === a.id) renderTrack('audio'); }
  catch { /* El sonido puede previsualizarse aunque no haya forma de onda. */ }
  finally { pending.delete(key); }
}
function afterAssetChange() {
  normalize(); setSoundSource(); renderTrack('visual'); renderTrack('audio'); renderSummary(); seek();
  $('result').hidden = true;
  if (!state.exporting) message(!state.visual ? 'Añade una imagen o video' : canExport() ? 'Tu sticker, a tu manera' : 'Elige el sonido', !state.visual ? state.audio ? 'El audio ya está cargado. Ahora elige la imagen o el video.' : 'Elige una imagen o un video para empezar.' : canExport() ? state.soundEnabled ? 'Ajusta el encuadre, escucha el resultado y crea tu sticker.' : 'Puedes crear el sticker sin sonido. Ajusta el encuadre cuando quieras.' : 'Añade una pista o desactiva el interruptor de sonido.');
}
function useAsset(a, target) {
  stop(true);
  if (target === 'visual') {
    if (a.kind === 'audio') throw Error('Elige una imagen o un video para la pista visual.');
    state.visual = a; state.crop = null; state.start = 0; state.duration = 10;
    state.soundEnabled = Boolean(state.audio || a.hasAudio);
    $('visual-name').textContent = a.name; $('visual-detail').textContent = a.kind === 'image' ? 'Imagen fija · arrastra otro archivo o haz clic' : `${fmt(a.duration)} · arrastra otro archivo o haz clic`;
    $('preview-kind').textContent = a.kind === 'image' ? 'Imagen fija' : 'Video';
    $('visual-track-type').textContent = a.kind === 'image' ? 'Imagen fija' : 'Video';
    $('empty-preview').hidden = true; $('preview-image').hidden = a.kind !== 'image'; video.hidden = a.kind !== 'video'; $('preview-caption').hidden = false;
    if (a.kind === 'image') { video.removeAttribute('src'); video.load(); $('preview-image').src = a.url; }
    else { $('preview-image').removeAttribute('src'); if (['.gif', '.mkv', '.avi', '.mov'].some(ext => a.name.toLowerCase().endsWith(ext))) loadPreview(a); else video.src = a.url; }
  } else {
    if (a.kind !== 'audio') throw Error('Para reemplazar el sonido, elige un archivo de audio como MP3, WAV u OGG.');
    if (!a.hasAudio) throw Error('Este archivo no contiene una pista de audio.');
    state.audio = a; state.audioStart = 0; state.soundEnabled = true;
  }
  updateAudioLabels(); afterAssetChange();
}
function updateAudioLabels() {
  const a = effectiveAudio();
  $('audio-name').textContent = a ? state.audio ? a.name : 'Sonido original del video' : 'Añadir una pista de audio';
  $('audio-detail').textContent = a ? `${fmt(a.duration)} · ${state.audio ? 'sustituye el sonido original' : 'vinculado al recorte visual'}` : 'O usa el sonido original del video';
  $('audio-track-type').textContent = a ? state.audio ? 'Externo' : 'Vinculado' : 'Sin archivo';
}
async function upload(file, target) {
  if (!file || state.exporting) return;
  stop(); state.uploading++; renderSummary(); message('Cargando ' + file.name, 'Preparando vista previa, fotogramas y audio…');
  try { const a = await api('/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', headers: { 'X-Sticker-Local': '1', 'Content-Type': 'application/octet-stream' }, body: file }); useAsset(a, target); }
  catch (error) { message('No se pudo cargar el archivo', error.message, true); }
  finally { state.uploading--; renderSummary(); }
}
for (const type of ['visual', 'audio']) {
  $('pick-' + type).onclick = () => $(type + '-file').click();
  $(type + '-file').onchange = event => { upload(event.target.files[0], type); event.target.value = ''; };
  const card = $('pick-' + type);
}
let dragDepth = 0;
const draggingFiles = event => Array.from(event.dataTransfer?.types || []).includes('Files') || Boolean(event.dataTransfer?.files?.length) || Array.from(event.dataTransfer?.items || []).some(item => item.kind === 'file');
const endFileDrag = () => { dragDepth = 0; $('file-drop-overlay').hidden = true; };
document.addEventListener('dragenter', event => {
  if (!draggingFiles(event)) return;
  event.preventDefault(); dragDepth++;
  if (!state.exporting) $('file-drop-overlay').hidden = false;
});
document.addEventListener('dragover', event => { if (draggingFiles(event)) { event.preventDefault(); event.dataTransfer.dropEffect = state.exporting ? 'none' : 'copy'; } });
document.addEventListener('dragleave', event => { if (!draggingFiles(event)) return; dragDepth--; if (dragDepth <= 0) endFileDrag(); });
document.addEventListener('drop', async event => {
  if (!draggingFiles(event)) return;
  event.preventDefault(); endFileDrag();
  if (state.exporting) return;
  if (document.querySelector('dialog[open]')) return message('Cierra la ventana de edición', 'Cierra el diálogo y arrastra de nuevo tus archivos.');
  try {
    const files = event.dataTransfer.files?.length ? event.dataTransfer.files : Array.from(event.dataTransfer.items || []).filter(item => item.kind === 'file').map(item => item.getAsFile()).filter(Boolean);
    const { visual, audio } = classifyDroppedFiles(files);
    if (visual) await upload(visual, 'visual');
    if (audio) await upload(audio, 'audio');
  } catch (error) { message('No se pudieron cargar los archivos', error.message, true); }
}, true);
addEventListener('blur', endFileDrag);
document.addEventListener('dragend', endFileDrag);
document.addEventListener('keydown', event => { if (event.key === 'Escape') endFileDrag(); });
$('first-file').onclick = () => $('visual-file').click();
$('sound-enabled').onchange = event => { if (state.exporting) return; stop(true); state.soundEnabled = event.target.checked; updateAudioLabels(); afterAssetChange(); };
$('crop-open').onclick = () => { if (!state.visual || state.exporting) return; stop(); cropEditor.open({ asset: state.visual, time: state.start + state.cursor, start: state.start, duration: state.duration, crop: state.crop, ...frameDimensions() }); };
$('crop-full').onclick = () => { if (state.exporting) return; state.crop = null; $('result').hidden = true; renderCrop(); };
$('original-audio').onclick = () => { stop(true); state.audio = null; state.audioStart = 0; updateAudioLabels(); afterAssetChange(); };
$('duration').oninput = event => { if (state.exporting) return; stop(true); state.duration = Number(event.target.value); normalize(); renderSummary(); seek(); };
$('zoom').oninput = event => { state.zoom = Number(event.target.value); renderTrack('visual'); renderTrack('audio'); };
$('focus-selection').onclick = () => {
  const a = state.visual?.kind === 'video' ? state.visual : effectiveAudio(); if (!a) return;
  state.zoom = clamp(a.duration / Math.max(10, state.duration * 3), 1, 32); $('zoom').value = state.zoom;
  renderTrack('visual'); renderTrack('audio');
  for (const type of ['visual', 'audio']) { const wrapper = $(type + '-track'), asset = type === 'visual' ? state.visual : effectiveAudio(); if (!asset || asset.kind === 'image') continue; const offset = type === 'visual' ? state.start : audioOffset(); wrapper.scrollLeft = Math.max(0, offset / asset.duration * wrapper.scrollWidth - wrapper.clientWidth / 4); }
};
$('restart').onclick = () => { stop(true); seek(); };
$('play').onclick = async () => {
  if (state.playing) { stop(); return; }
  if (state.cursor >= state.duration - 0.02) state.cursor = 0;
  seek();
  try {
    const promises = [];
    if (state.visual.kind === 'video') promises.push(video.play());
    if (effectiveAudio() && (state.audio || state.visual.kind === 'image')) promises.push(sound.play());
    await Promise.all(promises); state.playing = true;
    $('play').innerHTML = '<span style="font-size:17px;font-weight:bold">Ⅱ</span>'; $('play').setAttribute('aria-label', 'Pausar recorte'); requestAnimationFrame(tick);
  } catch (error) { stop(); message('No se pudo reproducir la vista previa', 'Prueba un MP4 con H.264 y AAC, o un audio MP3/WAV/OGG. ' + error.message, true); }
};
function tick() {
  if (!state.playing) return;
  const elapsed = state.visual.kind === 'video' ? video.currentTime - state.start : sound.currentTime - audioOffset();
  state.cursor = clamp(elapsed, 0, state.duration); updatePlayhead(); renderCrop();
  if (state.soundEnabled && state.audio && state.visual.kind === 'video' && Math.abs(sound.currentTime - state.audioStart - elapsed) > 0.15) sound.currentTime = state.audioStart + elapsed;
  if (elapsed >= state.duration - 0.015 || (state.visual.kind === 'video' ? video.ended : sound.ended)) { state.cursor = state.duration; stop(); updatePlayhead(); return; }
  requestAnimationFrame(tick);
}
video.addEventListener('loadedmetadata', seek); sound.addEventListener('loadedmetadata', seek);
video.addEventListener('loadeddata', renderCrop); video.addEventListener('seeked', renderCrop); $('preview-image').addEventListener('load', renderCrop);
async function loadPreview(a) {
  try {
    if (!a.previewUrl) { const response = await fetch('/api/preview/' + a.id); if (!response.ok) throw Error('No se pudo preparar la vista previa.'); a.previewUrl = URL.createObjectURL(await response.blob()); }
    if (state.visual?.id === a.id) video.src = a.previewUrl;
  } catch (error) { message('Vista previa no disponible', error.message, true); }
}
video.addEventListener('error', () => {
  const a = state.visual; if (!a || a.kind !== 'video' || state.fallback.has(a.id) || a.previewUrl) return;
  state.fallback.add(a.id); message('Preparando video compatible', 'Convirtiendo la vista previa para tu navegador…'); loadPreview(a);
});
$('export').onclick = async () => {
  if (!canExport() || state.exporting || state.uploading > 0) return;
  let timer, currentJob = null;
  const began = Date.now();
  const progress = () => {
    const elapsed = Math.floor((Date.now() - began) / 1000), value = currentJob?.progress;
    if (Number.isFinite(value)) $('conversion-progress').value = value;
    else $('conversion-progress').removeAttribute('value');
    $('conversion-detail').textContent = `${Number.isFinite(value) ? Math.round(value * 100) + '% de esta etapa · ' : ''}${elapsed} s transcurridos${elapsed >= 30 && globalThis.STICKFLOW_MODE !== 'server' ? ' · Puedes cancelar y reintentar.' : ''}`;
  };
  try {
    stop(); state.exporting = true; state.cancelRequested = false; state.exportJob = null;
    $('export').textContent = 'Creando sticker…'; message('Creando tu sticker', 'Preparando el sticker.');
    renderSummary(); $('result').hidden = true;
    progress(); timer = setInterval(progress, 1000);
    let job = await post('/api/export', { visual: state.visual.id, audio: state.soundEnabled ? state.audio?.id : undefined, includeAudio: state.soundEnabled, visualStart: state.start, audioStart: audioOffset(), duration: state.visual.kind === 'image' && !state.soundEnabled ? 1 : state.duration, crop: state.crop, textOverlay: textEditor.export() });
    state.exportJob = job.id; currentJob = job;
    if (state.cancelRequested && job.status === 'working') await post('/api/cancel/' + job.id, {});
    while (job.status === 'working') {
      await new Promise(resolve => setTimeout(resolve, 500)); job = await api('/api/job/' + job.id); currentJob = job;
      if (job.message) message('Creando tu sticker', job.message); progress();
    }
    if (job.status === 'cancelled' || state.cancelRequested) { message('Conversión cancelada', 'Tus archivos y ajustes se conservan. Puedes volver a crear el sticker.'); return; }
    if (job.status !== 'done') throw Error(job.error);
    $('download-visual').href = job.files[0].url; $('download-audio').hidden = !job.files[1];
    if (job.files[1]) $('download-audio').href = job.files[1].url; else $('download-audio').removeAttribute('href');
    const [visualBlob, audioBlob = null] = await Promise.all(job.files.map(async file => { const response = await fetch(file.url); if (!response.ok) throw Error('No se pudo preparar la descarga.'); return response.blob(); }));
    const stats = webpAnimationStats(await visualBlob.arrayBuffer());
    $('result-description').textContent = `${stats.frames ? `Animado · ${stats.fps} fps · ${(stats.durationMs / 1000).toFixed(2)} s` : 'Imagen fija'} · ${Math.round(visualBlob.size / 1024)} KiB.${job.detail && job.detail < 256 ? ' Se redujo mucho el detalle para conservar la duración y el movimiento.' : ''} Guárdalo e impórtalo en WhatsApp Web.`;
    const previous = $('download-package').getAttribute('href'); if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous);
    $('download-package').href = URL.createObjectURL(await createPackage(visualBlob, audioBlob));
    $('output-directory').textContent = job.directory || ''; $('output-directory').hidden = !job.directory; $('result').hidden = false;
    message('Tu sticker está listo', 'Guarda el paquete y ábrelo desde el marcador de StickFlow en WhatsApp Web.');
    $('result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) { message('No se pudo crear el sticker', error.message, true); }
  finally { clearInterval(timer); state.exporting = false; state.exportJob = null; state.cancelRequested = false; $('export').textContent = 'Crear sticker'; renderSummary(); }
};
$('cancel-export').onclick = async () => {
  if (!state.exporting || state.cancelRequested) return;
  state.cancelRequested = true; renderSummary();
  try { if (state.exportJob) await post('/api/cancel/' + state.exportJob, {}); }
  catch (error) { state.cancelRequested = false; renderSummary(); message('No se pudo cancelar', error.message, true); }
};
document.addEventListener('keydown', event => { if (event.code === 'Space' && !['INPUT', 'BUTTON', 'A', 'TEXTAREA'].includes(document.activeElement.tagName) && !event.repeat && canPreview()) { event.preventDefault(); $('play').click(); } });
addEventListener('stickflow-progress', event => message('Preparando StickFlow', event.detail));
$('open-guide').onclick = () => $('send-guide').showModal();
$('result-guide').onclick = () => $('send-guide').showModal();
$('close-guide').onclick = () => $('send-guide').close();
$('copy-bookmark').onclick = async () => {
  try { const text = await (await fetch('./marcador.txt')).text(); await navigator.clipboard.writeText(text); $('copy-bookmark').textContent = 'Copiado'; }
  catch { $('bookmark-help').textContent = 'Si no puedes copiarlo, arrastra el botón StickFlow a la barra de favoritos.'; }
};
fetch('./marcador.txt').then(response => { if (!response.ok) throw Error(); return response.text(); }).then(text => { if (text.startsWith('javascript:')) $('bookmark-install').href = text; }).catch(() => { $('bookmark-help').textContent = 'No se pudo cargar el marcador. Recarga la página.'; });
$('bookmark-install').onclick = event => event.preventDefault();
$('mode-label').textContent = globalThis.STICKFLOW_MODE === 'server' ? 'Windows / local' : 'Sin instalaciones';
(async () => {
  const preset = new URLSearchParams(location.search).get('preset');
  if (preset) { try { const assets = await api('/api/preset/' + encodeURIComponent(preset)); for (const a of assets.filter(a => a.kind !== 'audio')) useAsset(a, 'visual'); for (const a of assets.filter(a => a.kind === 'audio')) useAsset(a, 'audio'); } catch (error) { message('No se pudo abrir el archivo', error.message, true); } }
})();
