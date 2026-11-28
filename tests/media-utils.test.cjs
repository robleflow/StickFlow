const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../editor/media-utils.js'), 'utf8');
const utils = import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
function animation(durations) {
  const data = Buffer.alloc(12 + durations.length * 24); data.write('RIFF'); data.writeUInt32LE(data.length - 8, 4); data.write('WEBP', 8);
  durations.forEach((duration, index) => { const offset = 12 + index * 24; data.write('ANMF', offset); data.writeUInt32LE(16, offset + 4); data.writeUIntLE(duration, offset + 20, 3); });
  return data;
}
function frameTimes(data) { const b = Buffer.from(data); return Array.from({ length: (b.length - 12) / 24 }, (_, i) => b.readUIntLE(32 + i * 24, 3)); }
test('el WebP coincide con la duracion elegida sin cambiar el contenido de los fotogramas', async () => {
  const { alignWebpDuration } = await utils;
  const input = animation([67, 67, 67]); const output = alignWebpDuration(input, 200);
  assert.deepEqual(frameTimes(output), [67, 67, 66]);
  assert.deepEqual(Array.from(output.slice(0, 32)), Array.from(input.slice(0, 32)));
});
test('el ultimo fotograma conserva al menos 8 ms', async () => {
  const { alignWebpDuration } = await utils;
  assert.deepEqual(frameTimes(alignWebpDuration(animation([67, 67]), 68)), [60, 8]);
});
test('una imagen fija permanece intacta y un archivo truncado se rechaza', async () => {
  const { alignWebpDuration } = await utils;
  const staticData = animation([]); assert.deepEqual(Buffer.from(alignWebpDuration(staticData, 1000)), staticData);
  const truncated = animation([67]).subarray(0, 30); assert.throws(() => alignWebpDuration(truncated, 1000), /incompleto/);
});
test('el paquete unico conserva exactamente los dos archivos', async () => {
  const { createPackage } = await utils;
  const visual = Uint8Array.from({ length: 20000 }, (_, i) => i % 256), audio = Uint8Array.from([0, 255, 128, 44, 10]);
  const pack = JSON.parse(await (await createPackage(new Blob([visual]), new Blob([audio]))).text());
  assert.equal(pack.format, 'stickflow'); assert.equal(pack.version, 1);
  assert.deepEqual(Buffer.from(pack.visual, 'base64'), Buffer.from(visual)); assert.deepEqual(Buffer.from(pack.audio, 'base64'), Buffer.from(audio));
});
