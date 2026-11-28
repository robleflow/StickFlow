export function withDeadline(operation, { timeoutMs = 120000, signal, onStop = () => {}, timeoutMessage = 'La conversión dejó de responder. Puedes volver a intentarlo.' } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false, timer;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); callback(value);
    };
    const stop = error => {
      if (settled) return;
      // Rechazar primero: terminar el worker también rechaza sus llamadas pendientes.
      finish(reject, error);
      try { onStop(); } catch { /* La operación ya está detenida. */ }
    };
    const abort = () => stop(new DOMException('Conversión cancelada.', 'AbortError'));
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => stop(Error(timeoutMessage)), timeoutMs);
    Promise.resolve().then(() => settled ? undefined : operation()).then(value => finish(resolve, value), error => finish(reject, error instanceof Error ? error : Error(String(error))));
  });
}

export function phaseProgress(timeMicroseconds, duration) {
  if (!Number.isFinite(timeMicroseconds) || !(duration > 0)) return null;
  return Math.max(0, Math.min(0.99, timeMicroseconds / 1000000 / duration));
}
