import { fitCrop, moveCrop, resizeCrop, normalizeCrop } from './media-utils.js';

export class CropEditor {
  constructor(onApply) {
    this.onApply = onApply;
    this.dialog = document.getElementById('crop-dialog');
    this.surface = document.getElementById('crop-surface');
    this.content = document.getElementById('crop-content');
    this.box = document.getElementById('crop-selection');
    this.image = document.getElementById('crop-image');
    this.video = document.getElementById('crop-video');
    this.size = document.getElementById('crop-size');
    this.playback = document.getElementById('crop-playback');
    this.playButton = document.getElementById('crop-play');
    this.seek = document.getElementById('crop-seek');
    this.position = document.getElementById('crop-position');
    this.playbackNote = document.getElementById('crop-playback-note');
    this.start = 0; this.end = 0;
    this.frame = null;
    this.mode = '1';
    this.playButton.onclick = async () => {
      if (this.video.paused) {
        if (this.video.currentTime < this.start || this.video.currentTime >= this.end - 0.02) this.video.currentTime = this.start;
        try { await this.video.play(); this.playbackNote.textContent = 'El tramo se repite sin sonido. Puedes mover y redimensionar el encuadre mientras se reproduce.'; }
        catch { this.playbackNote.textContent = 'No se pudo reproducir este video. Puedes seguir ajustando el encuadre en pausa.'; }
      } else this.video.pause();
      this.syncPlayback();
    };
    this.seek.oninput = () => { this.video.currentTime = Number(this.seek.value); this.syncPlayback(); };
    this.video.addEventListener('timeupdate', () => {
      if (!this.video.paused && this.end > this.start && (this.video.currentTime >= this.end - 0.015 || this.video.currentTime < this.start)) this.video.currentTime = this.start;
      this.syncPlayback();
    });
    for (const event of ['play', 'pause', 'loadeddata', 'seeked']) this.video.addEventListener(event, () => this.syncPlayback());
    document.getElementById('crop-cancel').onclick = () => this.dialog.close();
    document.getElementById('crop-apply').onclick = () => { if (this.frame) { this.onApply(normalizeCrop(this.frame)); this.dialog.close(); } };
    document.getElementById('crop-center').onclick = () => { if (!this.frame) return; this.frame.x = (1 - this.frame.width) / 2; this.frame.y = (1 - this.frame.height) / 2; this.render(); };
    document.getElementById('crop-reset').onclick = () => { if (!this.frame) return; this.frame = fitCrop(this.width, this.height, this.mode === 'free' ? this.width / this.height : this.ratio); this.render(); };
    for (const button of this.dialog.querySelectorAll('[data-crop-ratio]')) button.onclick = () => {
      if (!this.frame) return;
      const center = { x: this.frame.x + this.frame.width / 2, y: this.frame.y + this.frame.height / 2 };
      this.mode = button.dataset.cropRatio;
      if (this.mode !== 'free') {
        this.ratio = this.mode === 'original' ? this.width / this.height : Number(this.mode);
        this.frame = fitCrop(this.width, this.height, this.ratio, 1, center);
      }
      this.render();
    };
    this.size.oninput = () => {
      if (!this.frame) return;
      const center = { x: this.frame.x + this.frame.width / 2, y: this.frame.y + this.frame.height / 2 };
      this.frame = fitCrop(this.width, this.height, this.ratio, Number(this.size.value) / 100, center); this.render();
    };
    this.box.addEventListener('pointerdown', event => this.drag(event));
    this.box.addEventListener('keydown', event => {
      if (!this.frame || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      this.frame = moveCrop(this.frame, event.key === 'ArrowLeft' ? -step / this.width : event.key === 'ArrowRight' ? step / this.width : 0, event.key === 'ArrowUp' ? -step / this.height : event.key === 'ArrowDown' ? step / this.height : 0); this.render();
    });
    this.dialog.addEventListener('close', () => { this.video.pause(); this.video.onloadedmetadata = null; this.video.removeAttribute('src'); this.video.load(); this.image.removeAttribute('src'); this.frame = null; });
    new ResizeObserver(() => this.layout()).observe(this.surface);
  }
  open({ asset, time = 0, start = 0, duration = 10, crop = null, width, height }) {
    this.width = width; this.height = height;
    this.video.pause(); this.playback.hidden = asset.kind !== 'video';
    this.playButton.disabled = true; this.seek.disabled = true;
    this.start = start; this.end = start + duration;
    this.playbackNote.textContent = 'Reproduce el tramo mientras ajustas el encuadre. La guía se muestra sin sonido.';
    if (!crop) this.mode = '1';
    this.ratio = crop ? crop.width * width / (crop.height * height) : 1;
    this.frame = crop ? normalizeCrop(crop) : fitCrop(width, height, 1);
    this.image.hidden = asset.kind !== 'image'; this.video.hidden = asset.kind !== 'video';
    this.video.muted = true; this.video.loop = true;
    if (asset.kind === 'image') this.image.src = asset.url;
    else { this.video.onloadedmetadata = () => {
      this.end = Math.min(this.end, this.video.duration);
      this.start = Math.min(this.start, Math.max(0, this.end - 0.001));
      this.seek.min = this.start; this.seek.max = this.end;
      this.video.currentTime = Math.max(this.start, Math.min(time, this.end - 0.001));
      this.syncPlayback();
    }; this.video.src = asset.previewUrl || asset.url; }
    this.dialog.showModal(); this.layout(); this.render();
  }
  syncPlayback() {
    const ready = this.video.readyState >= 2 && !this.video.hidden && this.dialog.open;
    this.playButton.disabled = this.seek.disabled = !ready;
    this.playButton.textContent = this.video.paused ? '▶' : 'Ⅱ';
    this.playButton.setAttribute('aria-label', this.video.paused ? 'Reproducir mientras encuadras' : 'Pausar video');
    this.seek.value = this.video.currentTime || this.start;
    const fmt = n => `${String(Math.floor(Math.max(0, n) / 60)).padStart(2, '0')}:${(Math.max(0, n) % 60).toFixed(1).padStart(4, '0')}`;
    this.position.textContent = `${fmt((this.video.currentTime || 0) - this.start)} / ${fmt(this.end - this.start)}`;
  }
  layout() {
    if (!this.frame || !this.width || !this.dialog.open) return;
    const rect = this.surface.getBoundingClientRect();
    const scale = Math.min((rect.width - 36) / this.width, (rect.height - 36) / this.height);
    this.content.style.width = `${Math.max(1, this.width * scale)}px`; this.content.style.height = `${Math.max(1, this.height * scale)}px`;
  }
  render() {
    if (!this.frame) return;
    const frame = this.frame;
    if (this.mode === 'free') this.ratio = frame.width * this.width / (frame.height * this.height);
    this.box.classList.toggle('free-crop', this.mode === 'free');
    document.getElementById('crop-instructions').textContent = this.mode === 'free' ? 'Arrastra los lados o las esquinas para ajustar ancho y alto por separado. Mueve el centro para colocarlo.' : 'Arrastra el cuadro para moverlo y sus esquinas para cambiar el tamaño.';
    Object.assign(this.box.style, { left: `${frame.x * 100}%`, top: `${frame.y * 100}%`, width: `${frame.width * 100}%`, height: `${frame.height * 100}%` });
    document.getElementById('crop-dimensions').textContent = `${Math.round(frame.width * this.width)} × ${Math.round(frame.height * this.height)} px`;
    this.size.value = Math.round(frame.width * this.width / Math.min(this.width, this.height * this.ratio) * 100);
    for (const button of this.dialog.querySelectorAll('[data-crop-ratio]')) {
      button.setAttribute('aria-pressed', String(button.dataset.cropRatio === this.mode));
    }
  }
  drag(event) {
    if (!this.frame || event.button !== 0) return;
    event.preventDefault();
    const initial = { ...this.frame }, x = event.clientX, y = event.clientY;
    const rect = this.content.getBoundingClientRect(), corner = event.target.dataset.corner;
    this.box.setPointerCapture(event.pointerId);
    const move = next => {
      const dx = (next.clientX - x) / rect.width, dy = (next.clientY - y) / rect.height;
      this.frame = corner ? resizeCrop(initial, corner, dx, dy, this.width, this.height, this.mode === 'free') : moveCrop(initial, dx, dy); this.render();
    };
    const done = () => { this.box.removeEventListener('pointermove', move); this.box.removeEventListener('pointerup', done); this.box.removeEventListener('pointercancel', done); };
    this.box.addEventListener('pointermove', move); this.box.addEventListener('pointerup', done); this.box.addEventListener('pointercancel', done);
  }
}
