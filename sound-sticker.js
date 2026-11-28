javascript:(async () => {
  const optional = name => { try { return window.require(name); } catch { return null; } };
  const ab = optional('WAWebABProps');
  const gating = optional('WAWebSoundStickerGating');
  if (ab && !ab._patched) {
    const original = ab.getABPropConfigValue;
    ab.getABPropConfigValue = function (name, ...args) {
      if (/sound_sticker|animated_sticker/i.test(name)) return true;
      return original.apply(this, [name, ...args]);
    };
    ab._patched = true;
  }
  if (gating) {
    gating.isSoundStickerCreationEnabled = () => true;
    gating.isSoundStickerConsumptionEnabled = () => true;
    gating.isSoundStickerPlaybackEnabled = () => true;
  }
  const MediaMms = window.require('WAWebMediaMmsV4Upload');
  const OpaqueData = window.require('WAWebMediaOpaqueData');
  const MediaStorage = window.require('WAWebMediaStorage');
  const StickerModel = window.require('WAWebStickerModel').StickerModel;
  const MediaStickers = window.require('WAWebMediaStickers');
  const SoundUtils = optional('WAWebSoundStickerUtils');
  const GetActiveChat = window.require('WAWebGetActiveStickerChat');
  const UploadOrigin = window.require('WAWebWamEnumUploadOriginType').UPLOAD_ORIGIN_TYPE;

  const ascii = (bytes, offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  function inspectWebp(buffer) {
    const bytes = new Uint8Array(buffer), view = new DataView(buffer);
    if (ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'WEBP') throw Error('El visual no es WebP.');
    let animated = false, durationMs = 0;
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const tag = ascii(bytes, offset, 4), size = view.getUint32(offset + 4, true);
      if (offset + 8 + size > bytes.length) throw Error('WebP incompleto.');
      if (tag === 'ANIM') animated = true;
      if (tag === 'ANMF' && size >= 16) {
        animated = true;
        durationMs += bytes[offset + 20] + bytes[offset + 21] * 256 + bytes[offset + 22] * 65536;
      }
      offset += 8 + size + (size % 2);
    }
    if (durationMs > 10000) throw Error('La animacion supera 10 segundos.');
    return { animated, durationMs };
  }
  function opusDuration(buffer) {
    // Ogg no siempre comunica una duracion finita al elemento <audio>.
    // Opus usa un reloj de 48000 Hz y descuenta pre-skip del granule final.
    const bytes = new Uint8Array(buffer), view = new DataView(buffer);
    let serial = null, preSkip = 0, lastGranule = null, ended = false;
    for (let offset = 0; offset < bytes.length;) {
      if (offset + 27 > bytes.length || ascii(bytes, offset, 4) !== 'OggS' || bytes[offset + 4] !== 0) throw Error('Ogg invalido.');
      const count = bytes[offset + 26], payload = offset + 27 + count;
      if (payload > bytes.length) throw Error('Ogg incompleto.');
      let size = 0;
      for (let index = 0; index < count; index++) size += bytes[offset + 27 + index];
      if (payload + size > bytes.length) throw Error('Ogg incompleto.');
      const stream = view.getUint32(offset + 14, true);
      if (serial === null) {
        if (size < 19 || ascii(bytes, payload, 8) !== 'OpusHead') throw Error('El Ogg debe contener Opus. Regeneralo con el BAT.');
        serial = stream;
        preSkip = view.getUint16(payload + 10, true);
      }
      if (stream !== serial || ended) throw Error('Usa un unico flujo Ogg/Opus generado por el BAT.');
      const granule = view.getBigUint64(offset + 6, true);
      if (granule !== 0xffffffffffffffffn) lastGranule = granule;
      ended = Boolean(bytes[offset + 5] & 4);
      offset = payload + size;
    }
    if (!ended || lastGranule === null) throw Error('Falta el final del audio Ogg.');
    const seconds = (Number(lastGranule) - preSkip) / 48000;
    if (!(seconds > 0) || seconds > 10.001) throw Error('El audio debe durar como maximo 10 segundos. Usa el BAT actualizado.');
    return Math.min(10, Math.ceil(seconds));
  }

  document.getElementById('wa-sound-sticker-ui')?.remove();
  const box = document.createElement('div');
  box.id = 'wa-sound-sticker-ui';
  Object.assign(box.style, { position: 'fixed', top: '20px', right: '20px', zIndex: '999999', background: '#131C31', color: '#F4F7FF', padding: '18px', borderRadius: '16px', border: '1px solid #2B3854', width: 'min(340px, calc(100vw - 32px))', boxSizing: 'border-box', colorScheme: 'dark', fontFamily: 'Segoe UI,system-ui,sans-serif', boxShadow: '0 16px 48px #0B102099' });
  // Estilos limitados al panel: no cambian la interfaz de WhatsApp.
  box.innerHTML = `
    <style>
      #wa-sound-sticker-ui *{box-sizing:border-box}
      #wa-sound-sticker-ui button,#wa-sound-sticker-ui input{font-family:inherit}
      #wa-sound-sticker-ui .sf-header{display:flex;align-items:center;gap:9px;margin-bottom:16px}
      #wa-sound-sticker-ui .sf-logo{width:32px;height:32px;flex-shrink:0}
      #wa-sound-sticker-ui .sf-wordmark{font-size:21px;font-weight:700;letter-spacing:-.6px;color:#F4F7FF}
      #wa-sound-sticker-ui .sf-wordmark span{color:#A78BFA}
      #wa-sound-sticker-ui #ws-close{margin-left:auto;width:30px;height:30px;border-radius:7px;background:#1A2540;border:1px solid #2B3854;color:#AAB6D1;font-size:20px;cursor:pointer}
      #wa-sound-sticker-ui p{font-size:14px;line-height:1.5;color:#AAB6D1;margin:0 0 16px}
      #wa-sound-sticker-ui label{display:block;font-size:14px;color:#F4F7FF}
      #wa-sound-sticker-ui input[type=file]{display:block;width:100%;margin:9px 0 16px;color:#AAB6D1;font-size:12px}
      #wa-sound-sticker-ui input[type=file]::file-selector-button{padding:8px 10px;margin-right:8px;border:1px solid #2B3854;border-radius:7px;background:#1A2540;color:#F4F7FF;cursor:pointer}
      #wa-sound-sticker-ui details{font-size:12px;color:#AAB6D1;margin:0 0 16px}
      #wa-sound-sticker-ui summary{cursor:pointer;margin-bottom:10px}
      #wa-sound-sticker-ui #ws-send{width:100%;padding:12px;background:#7C3AED;color:#FFFFFF;border:0;border-radius:9px;font-size:14px;font-weight:600;cursor:pointer}
      #wa-sound-sticker-ui #ws-send:hover{background:#6D28D9}
      #wa-sound-sticker-ui #ws-send:disabled{opacity:.5;cursor:wait}
      #wa-sound-sticker-ui button:focus-visible,#wa-sound-sticker-ui input:focus-visible{outline:2px solid #2DD4BF;outline-offset:3px}
      #wa-sound-sticker-ui #ws-status{margin-top:12px;font-size:13px;line-height:1.5;word-break:break-word;color:#A78BFA}
    </style>
    <div class="sf-header"><svg class="sf-logo" viewBox="0 0 96 96" aria-hidden="true"><path d="M25 8h34l29 29v34c0 10-8 18-18 18H25C15 89 7 81 7 71V26C7 16 15 8 25 8Z" fill="#A78BFA"/><path d="M59 8v18c0 6 5 11 11 11h18L59 8Z" fill="#2DD4BF"/><path d="M54 32c-6-6-23-5-25 5-3 12 28 9 25 23-2 11-19 14-28 6" fill="none" stroke="#0B1020" stroke-width="8" stroke-linecap="round"/></svg><strong class="sf-wordmark">Stick<span>Flow</span></strong><button id="ws-close" aria-label="Cerrar StickFlow">×</button></div>
    <p>Importa tu paquete StickFlow. Fijo o animado, con sonido o sin él.</p>
    <label>Tu sticker<input id="ws-package" type="file" accept=".stickflow"></label>
    <details><summary>Elegir imagen y audio por separado</summary><label>Imagen WebP<input id="ws-webp" type="file" accept="image/webp"></label><label>Audio Opus (opcional)<input id="ws-audio" type="file" accept=".ogg,.opus,audio/ogg"></label></details>
    <button id="ws-send">Enviar al chat activo</button>
    <div id="ws-status" role="status" aria-live="polite"></div>`;
  document.body.appendChild(box);
  const element = id => box.querySelector('#' + id);
  element('ws-close').onclick = () => box.remove();
  const status = (message, error = false) => {
    element('ws-status').style.color = error ? '#FB7185' : '#A78BFA';
    element('ws-status').textContent = message;
  };
  const hash = async buffer => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))));
  element('ws-package').onchange = async event => {
    try {
      const file = event.target.files[0]; if (!file) return;
      if (file.size > 2 * 1024 * 1024) throw Error('El paquete es demasiado grande.');
      const pack = JSON.parse(await file.text());
      if (pack.format !== 'stickflow' || pack.version !== 1 || typeof pack.visual !== 'string' || (pack.audio != null && typeof pack.audio !== 'string')) throw Error('Este archivo no es un paquete de StickFlow compatible.');
      const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
      const visual = decode(pack.visual), audio = pack.audio != null ? decode(pack.audio) : null;
      const info = inspectWebp(visual.buffer); if (audio) opusDuration(audio.buffer);
      if (visual.length > (info.animated ? 500 : 100) * 1024) throw Error('El visual supera el tamaño permitido.');
      for (const [input, bytes, name, type] of [['ws-webp', visual, 'sticker.webp', 'image/webp'], ['ws-audio', audio, 'audio.ogg', 'audio/ogg; codecs=opus']]) {
        const transfer = new DataTransfer(); if (bytes) transfer.items.add(new File([bytes], name, { type })); element(input).files = transfer.files;
      }
      status('Paquete listo ' + (audio ? 'con sonido' : 'sin sonido') + '. Comprueba el chat y pulsa Enviar.');
    } catch (error) {
      // No conservar un paquete anterior si falla la nueva importacion.
      for (const input of ['ws-webp', 'ws-audio']) element(input).files = new DataTransfer().files;
      status('Error: ' + (error.message || error), true);
    }
  };
  async function upload(file, filehash, mimetype, mediaType) {
    const opaque = await OpaqueData.createFromData(file, mimetype);
    const media = MediaStorage.getOrCreateMediaObject(filehash);
    media.mediaBlob = opaque;
    const result = await MediaMms.uploadMedia({ mimetype, mediaObject: media, mediaType, forwardedFromWeb: false, uploadOrigin: UploadOrigin.STICKER_WEB, fileOrigin: null, isViewOnce: false });
    if (result.kind !== 'success') throw Error('Fallo al subir ' + mediaType + ': ' + result.kind);
    return { entry: result.mediaEntry, media, opaque };
  }
  element('ws-send').onclick = async () => {
    const send = element('ws-send');
    send.disabled = true;
    try {
      const visual = element('ws-webp').files[0], audio = element('ws-audio').files[0];
      if (!visual) throw Error('Importa un paquete StickFlow o selecciona un WebP. El audio es opcional.');
      const chat = GetActiveChat();
      if (!chat) throw Error('Abre el panel de stickers del chat y reintenta.');
      const [visualBuffer, audioBuffer] = await Promise.all([visual.arrayBuffer(), audio ? audio.arrayBuffer() : null]);
      const info = inspectWebp(visualBuffer), duration = audio ? opusDuration(audioBuffer) : null;
      if (visual.size > (info.animated ? 500 : 100) * 1024) throw Error('WebP demasiado grande: maximo ' + (info.animated ? 500 : 100) + ' KiB.');
      const visualHash = await hash(visualBuffer);
      status('Subiendo visual' + (info.animated ? ' animado (' + (info.durationMs / 1000).toFixed(2) + ' s)' : ' fijo') + '...');
      const uploadedVisual = await upload(visual, visualHash, 'image/webp', 'sticker');
      let descriptor = null;
      if (audio) {
        if (!SoundUtils?.getSendableStickerAudio) throw Error('Esta versión de WhatsApp Web no admite el sonido del sticker. Prueba un sticker sin sonido.');
        status('Subiendo audio (' + duration + ' s)...');
        const mimetype = 'audio/ogg; codecs=opus', audioHash = await hash(audioBuffer);
        const uploadedAudio = await upload(audio, audioHash, mimetype, 'audio'), entry = uploadedAudio.entry;
        descriptor = { directPath: entry.directPath, deprecatedMms3Url: entry.deprecatedMms3Url, mediaKey: entry.mediaKey, mediaKeyTimestamp: entry.mediaKeyTimestamp, filehash: audioHash, encFilehash: entry.encFilehash, size: audio.size, mimetype, duration };
      }
      const visualEntry = uploadedVisual.entry;
      const model = new StickerModel({ id: visualHash, filehash: visualHash, encFilehash: visualEntry.encFilehash, mediaKey: visualEntry.mediaKey, mediaKeyTimestamp: visualEntry.mediaKeyTimestamp, directPath: visualEntry.directPath, deprecatedMms3Url: visualEntry.deprecatedMms3Url, mimetype: 'image/webp', width: 512, height: 512, size: visual.size, isAnimated: info.animated, ...(descriptor ? { stickerAudio: descriptor } : {}) });
      model.mediaObject = uploadedVisual.media;
      model.mediaData.mediaBlob = uploadedVisual.opaque;
      const stickerAudio = descriptor ? SoundUtils.getSendableStickerAudio(descriptor, chat.id) : null;
      if (descriptor && !stickerAudio) throw Error('WhatsApp rechazó el descriptor de audio.');
      status('Enviando...');
      // WhatsApp también lee opciones generales en stickers sin sonido.
      await MediaStickers.prepSticker(model).sendToChat({ chat, options: stickerAudio ? { stickerAudio } : {} });
      status('Sticker enviado.');
    } catch (error) { status('Error: ' + (error.message || error), true); }
    finally { send.disabled = false; }
  };
})().catch(error => alert('StickFlow: ' + (error.message || error)));
