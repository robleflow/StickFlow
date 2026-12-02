const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
async function setup() {
  const utils = await import('../editor/media-utils.js'), elements = new Map(); let applied;
  const get = id => {
    if (!elements.has(id)) {
      const listeners = new Map();
      const node = { style: {}, hidden: false, disabled: false, paused: true, open: false, readyState: 0, duration: 12, currentTime: 0,
        addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
        emit(type, event = {}) { for (const fn of listeners.get(type) || []) fn(event); },
        classList: { toggle() {} }, setAttribute() {}, removeAttribute(key) { delete this[key]; }, querySelectorAll() { return []; },
        getBoundingClientRect() { return { width: 800, height: 400 }; },
        showModal() { this.open = true; }, close() { this.open = false; this.emit('close'); },
        async play() { this.paused = false; this.emit('play'); }, pause() { this.paused = true; this.emit('pause'); }, load() { this.readyState = 0; }
      }; elements.set(id, node);
    }
    return elements.get(id);
  };
  const context = vm.createContext({ ...utils, document: { getElementById: get }, ResizeObserver: class { observe() {} } });
  const source = fs.readFileSync(path.join(__dirname, '../editor/crop-editor.js'), 'utf8').replace(/^import .*;\r?\n/gm, '').replace('export class CropEditor', 'class CropEditor');
  vm.runInContext(source + '\nglobalThis.Editor = CropEditor;', context);
  const editor = new context.Editor(crop => { applied = crop; });
  return { editor, get, applied: () => applied };
}
test('se puede reproducir, ajustar y recorrer el encuadre dentro del tramo seleccionado', async () => {
  const { editor, get, applied } = await setup(), video = get('crop-video');
  editor.open({ asset: { kind: 'video', url: 'blob:video' }, start: 2, duration: 3, time: 3, width: 1920, height: 1080 });
  video.readyState = 2; video.onloadedmetadata(); video.emit('loadeddata');
  assert.equal(get('crop-seek').min, 2); assert.equal(get('crop-seek').max, 5);
  assert.equal(get('crop-play').disabled, false);
  await get('crop-play').onclick(); assert.equal(video.paused, false);
  const before = editor.frame.x;
  get('crop-selection').emit('keydown', { key: 'ArrowRight', preventDefault() {} });
  assert(editor.frame.x > before); assert.equal(video.paused, false);
  video.currentTime = 5.1; video.emit('timeupdate'); assert.equal(video.currentTime, 2);
  await get('crop-play').onclick(); assert.equal(video.paused, true);
  get('crop-seek').value = 4.5; get('crop-seek').oninput(); assert.equal(video.currentTime, 4.5);
  get('crop-apply').onclick(); assert(applied()); assert.equal(video.paused, true); assert.equal(editor.frame, null);
});
test('las imágenes no muestran controles de video y un fallo de reproducción conserva el encuadre', async () => {
  const { editor, get } = await setup();
  editor.open({ asset: { kind: 'image', url: 'blob:image' }, width: 800, height: 800 });
  assert.equal(get('crop-playback').hidden, true);
  get('crop-cancel').onclick();
  editor.open({ asset: { kind: 'video', url: 'blob:video' }, width: 800, height: 800 });
  get('crop-video').play = async () => { throw Error('unsupported'); };
  await get('crop-play').onclick(); assert(editor.frame);
  assert.match(get('crop-playback-note').textContent, /No se pudo reproducir/);
});
