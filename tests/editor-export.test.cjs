const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');

async function editor({ pending = false } = {}) {
  const { classifyDroppedFiles, webpAnimationStats } = await import('../editor/media-utils.js');
  const listeners = new Map(), uploaded = [];
  let cancelled = false;
  const elements = new Map(), requests = [];
  let drawFailure = false;
  function node(tag = 'div') {
    const el = { tagName: tag.toUpperCase(), style: {}, children: [], dataset: {}, attributes: {}, className: '', textContent: '', hidden: false,
      listeners: new Map(), addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }, removeEventListener(type, fn) { this.listeners.set(type, (this.listeners.get(type) || []).filter(x => x !== fn)); }, emit(type, event) { for (const fn of [...(this.listeners.get(type) || [])]) fn(event); }, setPointerCapture() {}, contains(target) { return target === this || this.children.some(child => child.contains(target)); }, getBoundingClientRect() { return { left: 0, width: 400 }; }, setAttribute(k, v) { this.attributes[k] = v; }, getAttribute(k) { return this.attributes[k]; }, removeAttribute(k) { delete this.attributes[k]; },
      append(...children) { this.children.push(...children); }, replaceChildren(...children) { this.children = children; }, pause() {}, load() {}, scrollIntoView() {},
      querySelectorAll(selector) { return this.children.flatMap(child => [...(selector.startsWith('.') && child.className.split(' ').includes(selector.slice(1)) ? [child] : []), ...child.querySelectorAll(selector)]); },
      querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
      getContext() { return { clearRect() {}, fillRect() {}, drawImage() { if (drawFailure) { drawFailure = false; throw Error('Fallo de vista previa'); } } }; }
    };
    el.classList = { toggle() {}, add() {}, remove() {}, contains: name => el.className.split(' ').includes(name) };
    return el;
  }
  const get = id => { if (!elements.has(id)) elements.set(id, node()); return elements.get(id); };
  Object.assign(get('preview-video'), { videoWidth: 128, videoHeight: 96, readyState: 2 });
  const fetch = async (url, options) => {
    if (url.startsWith('/api/upload')) { const name = options.body.name; uploaded.push(name); const kind = /\.(wav|mp3|ogg)$/i.test(name) ? 'audio' : 'image'; return { ok: true, json: async () => ({ id: 'asset-' + uploaded.length, name, kind, duration: 2, hasAudio: kind === 'audio', url: 'blob:fixture' }) }; }
    if (url === '/api/export') { requests.push(JSON.parse(options.body)); return { ok: true, json: async () => pending && requests.length === 1 ? { id: 'job-1', status: 'working' } : { status: 'done', files: [{ url: '/visual.webp' }] } }; }
    if (url === '/api/cancel/job-1') { cancelled = true; return { ok: true, json: async () => ({ status: 'cancelled' }) }; }
    if (url === '/api/job/job-1') return { ok: true, json: async () => ({ status: cancelled ? 'cancelled' : 'working' }) };
    return { ok: true, text: async () => 'javascript:void(0)', blob: async () => new Blob(['visual']) };
  };
  const context = vm.createContext({
    document: { getElementById: get, createElement: node, querySelectorAll: () => [], querySelector: selector => selector === 'dialog[open]' ? null : get('export-copy'), addEventListener(type, listener) { listeners.set(type, listener); } },
    TextEditor: class { setEnabled() {} export() { return null; } }, CropEditor: class {}, ResizeObserver: class { observe() {} },
    fetch, classifyDroppedFiles, webpAnimationStats, createPackage: async () => new Blob(['package']), URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} }, Blob, URLSearchParams,
    location: { search: '' }, addEventListener() {}, requestAnimationFrame() {}, setTimeout, setInterval, clearInterval, Date, navigator: {}
  });
  const source = fs.readFileSync(path.join(__dirname, '../editor/editor.js'), 'utf8').replace(/^import .*;\r?\n/gm, '');
  vm.runInContext(source, context);
  vm.runInContext(`state.visual = { id: 'video', kind: 'video', hasAudio: true, duration: 4 }; state.duration = 3; state.soundEnabled = true; state.thumbs.set('video', 'blob:thumbs'); state.waves.set('video', [0.5]); renderTrack('visual'); renderTrack('audio');`, context);
  return { get, requests, context, listeners, uploaded, failNextDraw() { drawFailure = true; } };
}

test('desactivar el sonido después de cargar un video permite crear y descargar el sticker', async () => {
  const app = await editor();
  assert.doesNotThrow(() => app.get('sound-enabled').onchange({ target: { checked: false } }));
  assert.equal(app.get('audio-track').querySelector('.track-selection'), null);
  await app.get('export').onclick();
  assert.equal(app.requests.length, 1);
  assert.equal(app.requests[0].includeAudio, false);
  assert.equal(app.get('result').hidden, false);
  assert.equal(app.get('export').disabled, false);
  assert.equal(app.get('status-title').textContent, 'Tu sticker está listo');
});

test('un fallo al preparar la vista previa muestra el error y recupera los controles de exportación', async () => {
  const app = await editor(); app.failNextDraw();
  await assert.doesNotReject(() => app.get('export').onclick());
  assert.equal(app.requests.length, 0);
  assert.equal(app.get('export').disabled, false);
  assert.equal(app.get('status-title').textContent, 'No se pudo crear el sticker');
  assert.equal(app.get('status').textContent, 'Fallo de vista previa');
});

test('cancelar desde el editor recupera los controles y permite exportar de nuevo', async () => {
  const app = await editor({ pending: true });
  const pending = app.get('export').onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.get('cancel-export').hidden, false);
  assert.equal(app.get('export-progress').hidden, false);
  await app.get('cancel-export').onclick(); await pending;
  assert.equal(app.get('export').disabled, false);
  assert.equal(app.get('cancel-export').hidden, true);
  assert.equal(app.get('status-title').textContent, 'Conversión cancelada');
  await app.get('export').onclick();
  assert.equal(app.get('status-title').textContent, 'Tu sticker está listo');
  assert.equal(app.get('result').hidden, false);
});

test('soltar archivos sobre el documento carga el visual y el audio sin abrir el explorador', async () => {
  const app = await editor(); let prevented = false;
  await app.listeners.get('drop')({ preventDefault() { prevented = true; }, dataTransfer: { types: ['Files'], files: [new File(['image'], 'nuevo.png'), new File(['audio'], 'sonido.wav')] } });
  assert(prevented); assert.deepEqual(app.uploaded, ['nuevo.png', 'sonido.wav']);
  assert.equal(app.get('visual-name').textContent, 'nuevo.png');
  assert.equal(app.get('audio-name').textContent, 'sonido.wav');
  assert.equal(app.get('file-drop-overlay').hidden, true);
});

test('el arrastre también acepta archivos entregados como items del navegador', async () => {
  const app = await editor(), file = new File(['image'], 'reemplazo.webp');
  const event = { preventDefault() {}, dataTransfer: { types: [], items: [{ kind: 'file', getAsFile: () => file }] } };
  app.listeners.get('dragenter')(event); assert.equal(app.get('file-drop-overlay').hidden, false);
  await app.listeners.get('drop')(event);
  assert.deepEqual(app.uploaded, ['reemplazo.webp']);
  assert.equal(app.get('visual-name').textContent, 'reemplazo.webp');
  assert.equal(app.get('file-drop-overlay').hidden, true);
});

test('arrastrar el cursor blanco recorre el tramo sin mover ni recortar la selección', async () => {
  const app = await editor();
  vm.runInContext("state.visual.duration = 32.63; state.start = 1.8; state.duration = 6.86; renderTrack('visual'); renderTrack('audio');", app.context);
  const head = app.get('visual-track').querySelector('.playhead');
  head.emit('pointerdown', { clientX: 60, pointerId: 1, preventDefault() {}, stopPropagation() {} });
  head.emit('pointermove', { clientX: 75 });
  head.emit('pointerup', {});
  assert(Math.abs(vm.runInContext('state.cursor', app.context) - 4.318125) < 1e-8);
  assert.equal(vm.runInContext('state.start', app.context), 1.8);
  assert.equal(vm.runInContext('state.duration', app.context), 6.86);
  assert(Math.abs(app.get('preview-video').currentTime - 6.118125) < 1e-8);
  head.emit('keydown', { key: 'End', preventDefault() {} });
  assert.equal(vm.runInContext('state.cursor', app.context), 6.86);
});
