const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const utils = import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '../editor/media-utils.js'), 'utf8')).toString('base64'));
test('las cuatro combinaciones de imagen, movimiento y sonido tienen un plan valido', async () => {
  const { exportPlan } = await utils;
  const image = { kind: 'image', hasAudio: false, duration: 0 }, video = { kind: 'video', hasAudio: true, duration: 8 }, audio = { kind: 'audio', hasAudio: true, duration: 5 };
  const still = exportPlan({ includeAudio: false }, image); assert.equal(still.mode, 'still-silent'); assert.equal(still.audio, null);
  const motion = exportPlan({ includeAudio: false, duration: 4 }, video); assert.equal(motion.mode, 'motion-silent'); assert.equal(motion.audio, null);
  const movingSound = exportPlan({ includeAudio: true, duration: 4 }, video); assert.equal(movingSound.mode, 'motion-sound'); assert.equal(movingSound.audio, video);
  const stillSound = exportPlan({ includeAudio: true, duration: 3 }, image, audio); assert.equal(stillSound.mode, 'still-sound'); assert.equal(stillSound.audio, audio);
  assert.equal(exportPlan({ includeAudio: false, duration: 4 }, { ...video, hasAudio: false }).mode, 'motion-silent');
});
test('activar sonido requiere una pista; desactivarlo no depende de su duracion', async () => {
  const { exportPlan } = await utils;
  const image = { kind: 'image', hasAudio: false }, video = { kind: 'video', hasAudio: true, duration: 9 }, shortAudio = { hasAudio: true, duration: 1 };
  assert.throws(() => exportPlan({ includeAudio: true }, image), /Añade una pista/);
  assert.equal(exportPlan({ includeAudio: false, duration: 8 }, video, shortAudio).duration, 8);
  assert.throws(() => exportPlan({ includeAudio: true, duration: 8 }, video, shortAudio), /límites/);
  assert.throws(() => exportPlan({ includeAudio: 'false' }, image), /opción/);
});
test('un paquete sin sonido conserva audio null y no exige un segundo archivo', async () => {
  const { createPackage } = await utils;
  const data = Uint8Array.from([0, 255, 42]);
  const pack = JSON.parse(await (await createPackage(new Blob([data]))).text());
  assert.equal(pack.audio, null); assert.deepEqual(Buffer.from(pack.visual, 'base64'), Buffer.from(data));
});
