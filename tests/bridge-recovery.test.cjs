const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
async function bridge({ video = false } = {}) {
  const utils = await import('../editor/media-utils.js'), metadata = await import('../editor/sticker-metadata.js'), control = await import('../editor/conversion-control.js');
  const engines = [], state = { stall: false, largeAttempts: 0, calls: [] };
  const webp = Buffer.alloc(26); webp.write('RIFF'); webp.writeUInt32LE(18, 4); webp.write('WEBP', 8); webp.write('VP8L', 12); webp.writeUInt32LE(5, 16); webp[20] = 0x2f; webp.writeUInt32LE(511 | (511 << 14), 21);
  class FFmpeg {
    constructor() { this.files = new Map(); this.listeners = new Map(); this.dead = false; engines.push(this); }
    async load() {}
    on(type, callback) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(callback); }
    off(type, callback) { this.listeners.get(type)?.delete(callback); }
    async writeFile(name, data) { if (this.dead) throw Error('terminated'); this.files.set(name, data); }
    async readFile(name) { if (this.dead || !this.files.has(name)) throw Error('not loaded'); return this.files.get(name); }
    async deleteFile(name) { if (this.dead) throw Error('terminated'); this.files.delete(name); }
    async ffprobe(args) { this.files.set(args.at(-1), JSON.stringify({ streams: [{ codec_type: 'video' }], format: { duration: 10 } })); return 0; }
    async exec(args) {
      if (this.dead) throw Error('terminated');
      assert(this.files.has(args[args.indexOf('-i') + 1]), 'Debe restaurar el archivo original tras reiniciar el motor');
      if (state.stall) return new Promise((resolve, reject) => { this.pending = reject; });
      state.calls.push(args);
      let result = webp;
      if (state.largeAttempts > 0) {
        state.largeAttempts--;
        const padding = Buffer.alloc(530008); padding.write('JUNK'); padding.writeUInt32LE(530000, 4);
        result = Buffer.concat([webp, padding]); result.writeUInt32LE(result.length - 8, 4);
      }
      this.files.set(args.at(-1), result); return 0;
    }
    terminate() { this.dead = true; this.pending?.(Error('terminated')); }
  }
  const context = vm.createContext({ ...utils, ...metadata, phaseProgress: control.phaseProgress,
    withDeadline: (fn, opts) => control.withDeadline(fn, { ...opts, timeoutMs: opts?.timeoutMs === 120000 ? 35 : opts?.timeoutMs === 360000 ? 2000 : 500 }),
    TestFFmpeg: FFmpeg, Blob, File, Response, URL, AbortController, crypto, Uint8Array, DataView, Date, setTimeout, clearTimeout,
    location: { href: 'https://stickflow.test/' }, fetch: async () => { throw Error('No debe acceder a la red en esta prueba'); }, dispatchEvent() {}, CustomEvent: class {}
  });
  let code = fs.readFileSync(path.join(__dirname, '../editor/bridge.js'), 'utf8').replace(/^import .*;\r?\n/gm, '').replace("import('./vendor/ffmpeg/index.js')", 'Promise.resolve({ FFmpeg: TestFFmpeg })').replaceAll('import.meta.url', "'https://stickflow.test/bridge.js'").replace('export async function backendFetch', 'async function backendFetch');
  vm.runInContext(code + '\nglobalThis.backend = backendFetch;', context);
  const api = async (url, data) => { const res = await context.backend(url, data === undefined ? {} : { method: 'POST', body: JSON.stringify(data) }); const value = await res.json(); assert(res.ok, value.error); return value; };
  const res = await context.backend('/api/upload', { method: 'POST', body: new File(['fixture'], video ? 'video.mp4' : 'image.png', { type: video ? 'video/mp4' : 'image/png' }) });
  const visual = await res.json(); assert(res.ok, visual.error);
  const create = (config = {}) => api('/api/export', { visual: visual.id, includeAudio: false, duration: 1, ...config });
  const finish = async id => { for (let i = 0; i < 150; i++) { const job = await api('/api/job/' + id); if (job.status !== 'working') return job; await new Promise(r => setTimeout(r, 5)); } throw Error('La exportación quedó bloqueada'); };
  return { state, engines, api, create, finish };
}
test('un motor que no responde termina con error y permite reintentar sin volver a cargar el archivo', async () => {
  const app = await bridge(); app.state.stall = true;
  const job = await app.create(); const failed = await app.finish(job.id);
  assert.equal(failed.status, 'error'); assert.match(failed.error, /dejó de responder/);
  assert.equal(app.engines[0].dead, true);
  app.state.stall = false; const retry = await app.create(); const done = await app.finish(retry.id);
  assert.equal(done.status, 'done'); assert.equal(done.files.length, 1); assert.equal(app.engines.length, 2);
});
test('cancelar detiene el worker y el siguiente intento recupera el archivo', async () => {
  const app = await bridge(); app.state.stall = true;
  const job = await app.create();
  await new Promise(r => setTimeout(r, 5));
  const cancelled = await app.api('/api/cancel/' + job.id, {}); assert.equal(cancelled.status, 'cancelled');
  assert.equal((await app.finish(job.id)).status, 'cancelled');
  app.state.stall = false; const retry = await app.create(); assert.equal((await app.finish(retry.id)).status, 'done');
  assert.equal(app.engines.length, 2);
});

test('la compresión intensa conserva los segundos elegidos y los 15 fps en todos los intentos', async () => {
  const app = await bridge({ video: true }); app.state.largeAttempts = 7;
  const job = await app.create({ visualStart: 1.8, duration: 6.86 });
  const done = await app.finish(job.id); assert.equal(done.status, 'done', done.error);
  assert.equal(done.detail, 64); assert.equal(app.state.calls.length, 8);
  assert.equal(app.state.calls[0][app.state.calls[0].indexOf('-c:v') + 1], 'libwebp_anim');
  assert.equal(app.state.calls.at(-1)[app.state.calls.at(-1).indexOf('-c:v') + 1], 'libwebp');
  for (const args of app.state.calls) {
    assert.equal(args[args.indexOf('-ss') + 1], '1.8');
    assert.equal(args[args.indexOf('-t') + 1], '6.86');
    assert.match(args[args.indexOf('-vf') + 1], /fps=15/);
    assert.doesNotMatch(args[args.indexOf('-vf') + 1], /lutrgb/);
  }
});
