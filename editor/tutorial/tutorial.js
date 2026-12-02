'use strict';
const content = document.getElementById('step-content');
let current = 0;
const mark = '<img src="../assets/stickflow-mark.svg" alt="Sticker de ejemplo">';
const lessons = [
  `<h3>Una imagen o un video. Tú eliges el sonido.</h3><p>En el editor, pulsa «Añadir imagen o video». Si tu video ya tiene audio, puedes conservarlo o apagar el interruptor «Sonido».</p><div class="demo"><div class="demo-controls" aria-label="Tipo de visual"><button data-mode="image" aria-pressed="true">Imagen fija</button><button data-mode="video" aria-pressed="false">Video</button></div><div class="sample" id="sample">${mark}</div><label class="sound-choice"><input type="checkbox" id="demo-sound"> Incluir sonido</label><p class="demo-note" id="mode-result" role="status">Resultado: <strong>sticker fijo sin sonido.</strong></p></div>`,
  `<h3>Qué momento empieza y cuánto dura.</h3><p>En el editor, mueve el centro de la selección para cambiar el tramo y sus extremos para recortarlo. Puedes elegir hasta 10 segundos.</p><div class="demo"><div class="timebar"><span>Video de ejemplo · 12 s</span><span id="demo-range">2.0 — 5.0 s</span></div><div class="timeline"><div class="time-selection" id="time-selection"></div></div><label class="range-label" for="demo-start">Inicio <span id="start-label">2.0 s</span></label><input id="demo-start" type="range" min="0" max="9" step="0.1" value="2"><label class="range-label" for="demo-duration">Duración <span id="duration-label">3.0 s</span></label><input id="demo-duration" type="range" min="0.2" max="10" step="0.1" value="3"><p class="demo-note">Con audio externo, elige su inicio por separado. El visual y el audio seleccionados comienzan juntos. Una imagen fija sin sonido no necesita recortar el tiempo.</p></div>`,
  `<h3>El encuadre y las palabras también cuentan.</h3><p>«Recortar encuadre → Libre» permite ajustar ancho y alto por separado. En el editor de encuadre puedes reproducir, pausar y recorrer el tramo mientras ajustas el cuadro. Después añade texto, elige color y fondo, ajusta el tamaño y arrástralo sobre la vista previa.</p><div class="demo"><div class="crop-demo" id="crop-demo">${mark}<div class="crop-window" id="crop-window" tabindex="0" aria-label="Demo del encuadre: arrastra para mover"><span class="crop-grip" data-resize="true"></span></div><span id="caption-demo" class="caption-demo">Hola</span></div><div class="text-demo-controls"><label>Texto <input id="demo-text" type="text" maxlength="24" value="Hola"></label><label>Color <input id="demo-color" type="color" value="#ffffff"></label></div><div class="demo-controls" style="margin-top:12px" aria-label="Fondo del texto"><button data-background="transparent" aria-pressed="true">Transparente</button><button data-background="#ffffff" aria-pressed="false">Blanco</button><button data-background="#000000" aria-pressed="false">Negro</button></div><p class="demo-note">Prueba a mover el cuadro y su esquina inferior derecha. El sticker final es cuadrado: un encuadre alargado deja márgenes transparentes. El texto usa una fuente local y permanece durante todo el sticker.</p></div>`,
  `<h3>Un botón. Un archivo para guardar.</h3><p>Cuando la vista previa esté lista, pulsa «Crear sticker» y espera a que termine. Después pulsa «Guardar mi sticker».</p><div class="demo"><div class="package-preview">${mark}<div><strong>mi-sticker.stickflow</strong><span>El visual y, si elegiste incluirlo, el sonido.</span></div></div><ol class="checklist"><li><strong>Guarda el paquete</strong> en una carpeta donde puedas encontrarlo, como Descargas.</li><li><strong>No cambies su extensión.</strong> No es un video para enviar como adjunto normal.</li><li><strong>El siguiente paso es importarlo en WhatsApp Web</strong> con el marcador de StickFlow.</li></ol><p class="demo-note">Este ejemplo no genera un archivo. Crea el tuyo desde el editor.</p></div>`,
  `<h3>Con barra o desde el menú de favoritos.</h3><p>En el editor, abre «Cómo enviarlo a WhatsApp». Arrastra el <strong>botón violeta «StickFlow»</strong> hasta la barra de favoritos. Está rotulado «ARRASTRA ESTE BOTÓN».</p><div class="demo"><div class="browser-demo"><div class="address-demo">Barra de direcciones de tu navegador</div><div class="bookmarkbar"><div class="dropzone" id="bookmark-drop">Suelta aquí el botón para practicar</div></div></div><button class="drag-bookmark" id="demo-bookmark" draggable="true">StickFlow</button><button class="button" id="simulate-bookmark">Simular instalación</button><p class="result-note" id="bookmark-result" role="status"></p><p class="demo-note">Esta es una demo: no instala el marcador real. Instálalo desde el editor. Si la barra de favoritos está oculta, actívala en el menú de favoritos del navegador. Si prefieres no mostrar la barra, usa «Sin barra de favoritos» en el editor: crea el favorito, copia el código y pega ese código como su dirección. Después ejecútalo desde el menú de favoritos.</p></div>`,
  `<h3>Abre el chat correcto. Importa. Envía.</h3><p>En WhatsApp Web, abre el chat al que quieres enviarlo y pulsa el favorito «StickFlow». En su panel, selecciona tu archivo .stickflow y pulsa «Enviar al chat activo».</p><div class="demo"><div class="mock-panel"><strong>StickFlow</strong><p>Panel de ejemplo en WhatsApp Web</p><div class="mock-file" id="demo-file">Ningún paquete seleccionado</div><button class="button" id="simulate-import">Simular importación</button><button class="button primary" id="simulate-send" disabled>Enviar al chat activo</button><p class="result-note" id="send-result" role="status"></p></div><p class="demo-note">Comprueba el chat antes de enviar. El marcador real no envía al importar: requiere pulsar el botón de envío. Esta demo no accede a WhatsApp ni envía mensajes.</p></div>`
];
function show(index) {
  current = Math.max(0, Math.min(lessons.length - 1, index));
  content.innerHTML = lessons[current];
  document.querySelectorAll('[data-step]').forEach(button => { if (Number(button.dataset.step) === current) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current'); });
  document.getElementById('previous').disabled = current === 0;
  document.getElementById('next').textContent = current === lessons.length - 1 ? 'Abrir editor' : 'Siguiente';
  document.getElementById('step-progress').textContent = `Paso ${current + 1} de ${lessons.length}`;
  wire();
}
function wire() {
  const $ = id => document.getElementById(id);
  if (current === 0) {
    let mode = 'image';
    const update = () => { $('sample').classList.toggle('motion', mode === 'video'); $('mode-result').replaceChildren(document.createTextNode(`Resultado: sticker ${mode === 'video' ? 'animado' : 'fijo'} ${$('demo-sound').checked ? 'con sonido' : 'sin sonido'}.`)); };
    document.querySelectorAll('[data-mode]').forEach(button => button.onclick = () => { mode = button.dataset.mode; document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); update(); });
    $('demo-sound').onchange = update;
  }
  if (current === 1) {
    const update = () => { const start = Number($('demo-start').value), duration = Math.min(Number($('demo-duration').value), 12 - start); $('demo-duration').value = duration; $('start-label').textContent = start.toFixed(1) + ' s'; $('duration-label').textContent = duration.toFixed(1) + ' s'; $('demo-range').textContent = `${start.toFixed(1)} — ${(start + duration).toFixed(1)} s`; Object.assign($('time-selection').style, { left: start / 12 * 100 + '%', width: duration / 12 * 100 + '%' }); };
    $('demo-start').oninput = $('demo-duration').oninput = update; update();
  }
  if (current === 2) {
    const caption = $('caption-demo');
    $('demo-text').oninput = e => { caption.textContent = e.target.value; caption.hidden = !e.target.value; };
    $('demo-color').oninput = e => caption.style.color = e.target.value;
    document.querySelectorAll('[data-background]').forEach(button => button.onclick = () => { const bg = button.dataset.background; caption.style.backgroundColor = bg; if (bg === '#ffffff' && $('demo-color').value === '#ffffff') $('demo-color').value = '#000000'; if (bg === '#000000' && $('demo-color').value === '#000000') $('demo-color').value = '#ffffff'; caption.style.color = $('demo-color').value; document.querySelectorAll('[data-background]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); });
    const box = $('crop-window'), surface = $('crop-demo');
    box.onpointerdown = e => {
      if (e.button !== 0) return; e.preventDefault(); box.setPointerCapture(e.pointerId);
      const rect = surface.getBoundingClientRect(), start = { x: e.clientX, y: e.clientY, left: box.offsetLeft, top: box.offsetTop, width: box.offsetWidth, height: box.offsetHeight }, resize = e.target.dataset.resize;
      box.onpointermove = next => { const dx = next.clientX - start.x, dy = next.clientY - start.y; if (resize) { box.style.width = Math.max(50, Math.min(rect.width - start.left, start.width + dx)) + 'px'; box.style.height = Math.max(40, Math.min(rect.height - start.top, start.height + dy)) + 'px'; } else { box.style.left = Math.max(0, Math.min(rect.width - box.offsetWidth, start.left + dx)) + 'px'; box.style.top = Math.max(0, Math.min(rect.height - box.offsetHeight, start.top + dy)) + 'px'; } };
      box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; };
    };
    box.onkeydown = e => { if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return; e.preventDefault(); box.style.left = Math.max(0, Math.min(surface.clientWidth - box.offsetWidth, box.offsetLeft + (e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0))) + 'px'; box.style.top = Math.max(0, Math.min(surface.clientHeight - box.offsetHeight, box.offsetTop + (e.key === 'ArrowDown' ? 5 : e.key === 'ArrowUp' ? -5 : 0))) + 'px'; };
  }
  if (current === 4) {
    const done = () => { $('bookmark-drop').textContent = 'StickFlow · añadido a esta barra de demostración'; $('bookmark-drop').classList.add('ready'); $('bookmark-result').textContent = 'Así se coloca. Instala el marcador real desde el editor.'; };
    $('demo-bookmark').ondragstart = e => e.dataTransfer.setData('text/plain', 'stickflow-demo');
    $('bookmark-drop').ondragover = e => e.preventDefault();
    $('bookmark-drop').ondrop = e => { e.preventDefault(); if (e.dataTransfer.getData('text/plain') === 'stickflow-demo') done(); };
    $('simulate-bookmark').onclick = done;
  }
  if (current === 5) {
    $('simulate-import').onclick = () => { $('demo-file').textContent = 'mi-sticker.stickflow · listo para enviar'; $('simulate-send').disabled = false; $('send-result').textContent = 'Importado. Comprueba el chat antes de enviar.'; };
    $('simulate-send').onclick = () => { $('send-result').textContent = 'Demo completada. No se ha enviado ningún mensaje.'; };
  }
}
document.querySelectorAll('[data-step]').forEach(button => button.onclick = () => show(Number(button.dataset.step)));
document.getElementById('previous').onclick = () => show(current - 1);
document.getElementById('next').onclick = () => { if (current === lessons.length - 1) location.href = '../'; else show(current + 1); };
show(0);
