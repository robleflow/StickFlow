const { test } = require('node:test');
const assert = require('node:assert/strict');
const control = import('../editor/conversion-control.js');
test('una operación bloqueada vence el plazo y detiene el motor una sola vez', async () => {
  const { withDeadline } = await control; let stops = 0;
  await assert.rejects(withDeadline(() => new Promise(() => {}), { timeoutMs: 15, onStop: () => stops++ }), /dejó de responder/);
  assert.equal(stops, 1);
});
test('cancelar rechaza la operación y una cancelación previa impide iniciarla', async () => {
  const { withDeadline } = await control; const controller = new AbortController(); let stops = 0, starts = 0;
  const pending = withDeadline(() => new Promise(() => {}), { signal: controller.signal, onStop: () => stops++ });
  controller.abort(); await assert.rejects(pending, { name: 'AbortError' }); assert.equal(stops, 1);
  await assert.rejects(withDeadline(() => starts++, { signal: controller.signal }), { name: 'AbortError' }); assert.equal(starts, 0);
});
test('una operación terminada no se cancela después y el progreso queda dentro de su etapa', async () => {
  const { withDeadline, phaseProgress } = await control; const controller = new AbortController(); let stops = 0;
  assert.equal(await withDeadline(() => 42, { timeoutMs: 100, signal: controller.signal, onStop: () => stops++ }), 42);
  controller.abort(); assert.equal(stops, 0);
  assert.equal(phaseProgress(500000, 2), 0.25); assert.equal(phaseProgress(10000000, 2), 0.99); assert.equal(phaseProgress(-1, 2), 0); assert.equal(phaseProgress(NaN, 2), null);
});
