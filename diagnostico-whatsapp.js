javascript:(() => {
  // Solo inspecciona funciones. No accede a chats ni envia mensajes.
  const report = {
    aviso: 'Recarga WhatsApp Web antes para medir los gates sin los parches del inyector.',
    versionDiagnostico: 2,
    gates: {}, funciones: {}, errores: []
  };
  try {
    const gates = window.require('WAWebSoundStickerGating');
    for (const name of ['isSoundStickerCreationEnabled', 'isSoundStickerConsumptionEnabled', 'isSoundStickerPlaybackEnabled']) {
      try {
        report.gates[name] = typeof gates[name] === 'function' ? gates[name]() : 'no disponible';
      } catch (error) { report.gates[name] = String(error.message); }
    }
  } catch (error) { report.errores.push(String(error.message)); }
  for (const [moduleName, onlyName] of [
    ['WAWebSoundStickerUtils', null],
    ['WAWebStickersGenerateStickerMessageProto', null],
    ['WAWebStickersParseStickerAudio', null],
    ['WAWebSendStickerAction', null],
    ['WAWebUploadExternalStickerAction', null],
    ['WAWebMediaStickers', 'prepSticker']
  ]) {
    try {
      const exports = window.require(moduleName);
      const sources = {};
      if (typeof exports === 'function') {
        sources['(export principal)'] = Function.prototype.toString.call(exports);
      }
      // No ejecuta las funciones de envio ni vuelca objetos con datos de usuario.
      // Los getters se omiten para evitar ejecutarlos durante la inspeccion.
      const descriptors = Object.getOwnPropertyDescriptors(exports);
      for (const [name, descriptor] of Object.entries(descriptors)) {
        if (onlyName && name !== onlyName) continue;
        if (typeof descriptor.value === 'function') {
          sources[name] = Function.prototype.toString.call(descriptor.value);
        } else if (descriptor.get) {
          sources[name] = '(getter omitido)';
        }
      }
      report.funciones[moduleName] = Object.keys(sources).length
        ? sources : '(sin funciones exportadas visibles)';
    } catch (error) { report.errores.push(moduleName + ': ' + error.message); }
  }
  document.getElementById('wa-sound-diagnostic')?.remove();
  const box = document.createElement('div');
  box.id = 'wa-sound-diagnostic';
  Object.assign(box.style, {
    position: 'fixed', top: '20px', right: '20px', zIndex: '2147483647',
    background: '#111b21', color: '#e9edef', padding: '16px',
    border: '1px solid #00a884', borderRadius: '12px',
    width: 'min(540px, 85vw)', fontFamily: 'system-ui'
  });
  const title = document.createElement('strong');
  title.textContent = 'Diagnostico de sound stickers (sin envio)';
  const output = document.createElement('textarea');
  output.readOnly = true;
  output.value = JSON.stringify(report, null, 2);
  Object.assign(output.style, { width: '100%', height: '300px', margin: '12px 0', boxSizing: 'border-box' });
  const close = document.createElement('button');
  close.textContent = 'Cerrar';
  close.onclick = () => box.remove();
  box.append(title, output, close);
  document.body.append(box);
  output.focus();
  output.select();
})();
