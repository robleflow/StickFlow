// Fuente del sistema y Canvas: no descarga tipografías ni envía texto a servicios.
export class TextEditor {
  constructor(onChange) {
    this.onChange = onChange;
    this.canvas = document.getElementById('text-overlay');
    this.settings = { text: '', color: '#ffffff', background: 'transparent', size: 48, x: 256, y: 256 };
    this.enabled = false;
    const $ = id => document.getElementById(id);
    this.controls = $('text-controls');
    $('text-content').addEventListener('input', e => this.update({ text: e.target.value }));
    $('text-color').addEventListener('input', e => this.update({ color: e.target.value }));
    $('text-size').addEventListener('input', e => this.update({ size: Number(e.target.value) }));
    for (const button of document.querySelectorAll('[data-text-background]')) button.onclick = () => {
      const background = button.dataset.textBackground;
      let color = this.settings.color;
      if (background === '#ffffff' && color.toLowerCase() === '#ffffff') color = '#000000';
      if (background === '#000000' && color.toLowerCase() === '#000000') color = '#ffffff';
      $('text-color').value = color;
      this.update({ background, color });
    };
    $('text-remove').onclick = () => { $('text-content').value = ''; this.update({ text: '' }); };
    $('text-center').onclick = () => this.update({ x: 256, y: 256 });
    this.canvas.addEventListener('pointerdown', e => {
      if (!this.enabled || !this.settings.text.trim()) return;
      const rect = this.canvas.getBoundingClientRect(), scale = 512 / rect.width;
      const x = (e.clientX - rect.left) * scale, y = (e.clientY - rect.top) * scale;
      const b = this.bounds;
      if (!b || x < b.x || x > b.x + b.width || y < b.y || y > b.y + b.height) return;
      e.preventDefault(); this.canvas.setPointerCapture(e.pointerId);
      const initial = { x: this.settings.x, y: this.settings.y, px: e.clientX, py: e.clientY };
      const move = event => this.update({ x: initial.x + (event.clientX - initial.px) * scale, y: initial.y + (event.clientY - initial.py) * scale });
      const up = () => { this.canvas.removeEventListener('pointermove', move); this.canvas.removeEventListener('pointerup', up); this.canvas.removeEventListener('pointercancel', up); };
      this.canvas.addEventListener('pointermove', move); this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', up);
    });
    this.canvas.addEventListener('keydown', e => {
      if (!this.enabled || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault(); const d = e.shiftKey ? 10 : 2;
      this.update({ x: this.settings.x + (e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0), y: this.settings.y + (e.key === 'ArrowDown' ? d : e.key === 'ArrowUp' ? -d : 0) });
    });
    this.draw();
  }
  setEnabled(enabled) {
    this.enabled = enabled;
    for (const control of this.controls.querySelectorAll('input, textarea, button')) control.disabled = !enabled;
    this.canvas.style.pointerEvents = enabled && this.settings.text.trim() ? 'auto' : 'none';
  }
  update(values) { Object.assign(this.settings, values); this.draw(); this.setEnabled(this.enabled); this.onChange(); }
  draw() {
    const ctx = this.canvas.getContext('2d'), s = this.settings;
    ctx.clearRect(0, 0, 512, 512);
    for (const button of document.querySelectorAll('[data-text-background]')) button.setAttribute('aria-pressed', String(button.dataset.textBackground === s.background));
    document.getElementById('text-size-value').textContent = s.size;
    this.bounds = null;
    if (!s.text.trim()) return;
    ctx.font = `${s.size}px Arial, Helvetica, sans-serif`;
    // Ajustar líneas al lienzo manteniendo saltos explícitos, incluso en palabras largas.
    const lines = [];
    for (const paragraph of s.text.replace(/\r/g, '').split('\n')) {
      let line = '';
      for (const char of paragraph) {
        if (ctx.measureText(line + char).width > 456 && line) { lines.push(line); line = ''; }
        line += char;
      }
      lines.push(line);
    }
    // Reducir el tamaño si muchas líneas no caben en la altura del sticker.
    const fontSize = Math.min(s.size, 456 / (lines.length * 1.2));
    ctx.font = `${fontSize}px Arial, Helvetica, sans-serif`;
    const lineHeight = fontSize * 1.2, padding = 12;
    const width = Math.max(...lines.map(line => ctx.measureText(line).width)) + padding * 2;
    const height = lines.length * lineHeight + padding * 2;
    s.x = Math.max(width / 2, Math.min(512 - width / 2, s.x));
    s.y = Math.max(height / 2, Math.min(512 - height / 2, s.y));
    this.bounds = { x: s.x - width / 2, y: s.y - height / 2, width, height };
    if (s.background !== 'transparent') { ctx.fillStyle = s.background; ctx.fillRect(this.bounds.x, this.bounds.y, width, height); }
    ctx.fillStyle = s.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((line, i) => ctx.fillText(line, s.x, s.y + (i - (lines.length - 1) / 2) * lineHeight));
  }
  export() { return this.settings.text.trim() ? this.canvas.toDataURL('image/png').split(',')[1] : null; }
}
