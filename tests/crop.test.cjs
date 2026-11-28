const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const utils = import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '../editor/media-utils.js'), 'utf8')).toString('base64'));
test('el encuadre inicial es cuadrado en fuentes horizontales y verticales', async () => {
  const { fitCrop } = await utils;
  assert.deepEqual(fitCrop(1920, 1080), { x: 0.21875, y: 0, width: 0.5625, height: 1 });
  const vertical = fitCrop(1080, 1920); assert.equal(vertical.width * 1080, vertical.height * 1920); assert.equal(vertical.x, 0);
});
test('mover y redimensionar desde cualquier esquina conserva proporcion y limites', async () => {
  const { fitCrop, moveCrop, resizeCrop, normalizeCrop } = await utils;
  for (const ratio of [1, 16 / 9, 9 / 16, 4 / 3]) {
    const original = fitCrop(1920, 1080, ratio, 0.5);
    assert(normalizeCrop(moveCrop(original, -100, 100)));
    for (const corner of ['nw', 'ne', 'sw', 'se']) for (const delta of [-10, -0.1, 0.1, 10]) {
      const resized = resizeCrop(original, corner, delta, delta / 2, 1920, 1080);
      assert(normalizeCrop(resized)); assert(Math.abs(resized.width * 1920 / (resized.height * 1080) - ratio) < 1e-8);
    }
  }
});
test('el filtro solo acepta coordenadas numericas dentro de la imagen', async () => {
  const { normalizeCrop, cropFilter } = await utils;
  assert.equal(cropFilter(null), '');
  assert.equal(cropFilter({ x: 0.5, y: 0, width: 0.5, height: 1 }), 'crop=iw*0.5:ih*1:iw*0.5:ih*0:exact=1,');
  for (const crop of [{ x: -1, y: 0, width: 1, height: 1 }, { x: 0.8, y: 0, width: 0.3, height: 1 }, { x: '0;bad', y: 0, width: 1, height: 1 }, { x: 0, y: NaN, width: 1, height: 1 }, { x: 0, y: 0, width: 0, height: 1 }]) assert.throws(() => normalizeCrop(crop));
});

test('el encuadre libre cambia ancho y alto por separado desde lados y esquinas', async () => {
  const { resizeCrop, normalizeCrop } = await utils;
  const original = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 };
  const wider = resizeCrop(original, 'e', 0.1, 0.3, 1920, 1080, true);
  assert(Math.abs(wider.width - 0.6) < 1e-8); assert(Math.abs(wider.height - 0.5) < 1e-8);
  const taller = resizeCrop(original, 's', 0.3, 0.2, 1920, 1080, true);
  assert(Math.abs(taller.width - 0.5) < 1e-8); assert(Math.abs(taller.height - 0.7) < 1e-8);
  for (const handle of ['nw', 'ne', 'sw', 'se', 'n', 'e', 's', 'w']) {
    for (const dx of [-10, -0.1, 0, 0.1, 10]) for (const dy of [-10, -0.1, 0, 0.1, 10]) {
      const resized = resizeCrop(original, handle, dx, dy, 1920, 1080, true);
      assert(normalizeCrop(resized));
      if (!handle.includes('w')) assert.equal(resized.x, original.x);
      if (!handle.includes('n')) assert.equal(resized.y, original.y);
    }
  }
});
