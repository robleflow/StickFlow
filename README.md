<p align="center"><img src="editor/assets/stickflow-logo.svg" width="300" alt="StickFlow"></p>

<h1 align="center">Crea stickers, a tu manera.</h1>
<p align="center">Imagen o video. Encuadre libre. Texto y sonido opcionales.<br>Procesamiento local, sin programar ni instalar Python.</p>
<p align="center"><a href="https://robleflow.github.io/StickFlow/"><strong>Abrir StickFlow web</strong></a> · <a href="https://robleflow.github.io/StickFlow/tutorial/"><strong>Tutorial interactivo</strong></a> · <a href="https://github.com/robleflow/StickFlow/releases/latest"><strong>Descargar para Windows</strong></a></p>

## Para computadora

**Este flujo es para PC.** Usa un navegador de escritorio en Windows, macOS o Linux para la versión web. La aplicación descargable es para **Windows 10/11 de 64 bits**.

El envío se hace con un marcador en **WhatsApp Web desde una computadora**. No está soportado enviar por este método desde iPhone o Android. La conversión en navegadores móviles tampoco está validada: que la página se adapte a una pantalla pequeña no garantiza que el motor funcione en ese dispositivo.

## Empieza aquí

**En el navegador:** [abre StickFlow](https://robleflow.github.io/StickFlow/). No necesitas instalar herramientas. El motor de conversión se descarga automáticamente la primera vez y procesa los archivos dentro de tu navegador.

**En Windows:** [descarga el ZIP de la última versión](https://github.com/robleflow/StickFlow/releases/latest), extrae **la carpeta completa** y abre **StickFlow.exe**. No muevas el ejecutable fuera de la carpeta: utiliza las herramientas incluidas. El portable abre el editor en tu navegador y convierte los archivos en tu equipo. El ejecutable no está firmado digitalmente.

1. **Arrastra una imagen o un video sobre el editor, o elígelo con el botón.** Decide si quieres incluir sonido: usa el del video, sustitúyelo por otro archivo o desactívalo.
2. **Edita.** Selecciona hasta 10 segundos, recorta el encuadre y, si quieres, añade texto.
3. **Crea y guarda.** Pulsa **Crear sticker** y después **Guardar mi sticker**. Obtendrás un archivo .stickflow con el visual y el audio, cuando lo hayas incluido.
4. **Importa y envía.** Sigue **Cómo enviarlo a WhatsApp** dentro del editor.

El [tutorial interactivo](https://robleflow.github.io/StickFlow/tutorial/) permite practicar los controles y simular la instalación e importación sin enviar mensajes ni usar archivos personales.

## Cuatro formas de crear

| Visual | Sonido | Resultado |
| --- | --- | --- |
| Imagen | Desactivado | Sticker fijo |
| Video | Desactivado | Sticker animado sin sonido |
| Video | Original o externo | Sticker animado con sonido |
| Imagen | Audio externo | Sticker fijo con sonido |

- **Cursor de reproducción:** arrastra el triángulo blanco para recorrer la selección sin modificar su inicio o duración. También admite flechas, Inicio y Fin con el cursor enfocado.
- **Tiempo:** de 0.2 a 10 segundos. Mueve la selección y sus extremos en la línea de tiempo. Una imagen fija sin sonido no necesita duración.
- **Audio externo:** selecciona su inicio de forma independiente. El tramo visual y el sonoro comienzan juntos en el resultado.
- **Vista previa y pistas:** permanecen juntas en la zona de edición; la columna se mantiene visible mientras recorres los ajustes en escritorio.
- **Encuadre en movimiento:** dentro de Recortar encuadre, usa Play/Pausa y la barra de posición para revisar el tramo seleccionado mientras ajustas el cuadro. El tramo se repite sin sonido.
- **Encuadre:** Libre, 1:1, 16:9, 9:16, 4:3 u original. En **Libre**, ajusta lados y esquinas sin bloquear la proporción. El resultado es de 512 × 512 px; los encuadres alargados conservan márgenes transparentes.
- **Texto:** fuente local Arial o una alternativa del sistema, color seleccionable y fondo blanco, negro o transparente. Ajusta su tamaño y arrástralo en la vista previa. Permanece durante todo el sticker.

## Envío a WhatsApp Web

Crear el archivo y enviarlo son pasos distintos. Abre **Cómo enviarlo a WhatsApp** en StickFlow:

1. **Instala el marcador una sola vez.** Arrastra el **botón violeta «StickFlow»**, rotulado **ARRASTRA ESTE BOTÓN**, hasta la barra de favoritos del navegador. Activa esa barra desde el menú de favoritos si está oculta.
**Sin barra de favoritos:** guarda la página como favorito StickFlow desde el menú, pulsa «Copiar código del marcador» en el editor, edita el favorito y sustituye su dirección por el código. Ejecuta el favorito desde el menú estando en WhatsApp Web. No necesitas mostrar la barra.

2. **Abre WhatsApp Web y el chat correcto.** Pulsa el favorito **StickFlow**. Si no detecta el chat, abre un momento el selector de stickers del chat y reintenta.
3. **Importa tu paquete .stickflow.** No necesitas seleccionar el WebP y el audio por separado.
4. **Comprueba el chat y pulsa «Enviar al chat activo».** Importar el paquete no lo envía automáticamente.

**Para actualizar el marcador:** el favorito guarda una copia del código y no se actualiza solo. En el editor, abre **Cómo enviarlo → Sin barra de favoritos**. Copia el código y sustituye la dirección del favorito guardado. Después recarga WhatsApp Web y ábrelo de nuevo.

El marcador usa módulos internos de WhatsApp Web. **Es un método experimental, no oficial**, y puede necesitar actualizaciones cuando WhatsApp cambia. El soporte y la reproducción de stickers con sonido pueden variar según el cliente de WhatsApp. StickFlow no pertenece a Meta ni está afiliado a WhatsApp.

## Nombre del paquete y autor

Los nuevos WebP incluyen «Hecho con StickFlow» como nombre del paquete y «robleflow · github.com/robleflow/StickFlow» como autor y referencia al repositorio. Se guardan en metadatos EXIF, sin tapar el visual. La presentación depende del cliente de WhatsApp y el enlace no se garantiza pulsable. Los paquetes antiguos deben volver a generarse para incluirlos.

## Fluidez y tamaño

La exportación prioriza 15 fps, optimiza la animación entre fotogramas (`libwebp_anim`) y reduce calidad y detalle sin posterizar los colores para ajustarse al tamaño permitido. El lienzo final sigue siendo de 512 × 512 px y el texto se aplica después de ajustar el detalle del visual. Si los intentos normales no bastan, prueba compresión intensa para conservar los segundos elegidos y el objetivo de 15 fps. El resultado avisa cuando se reduce mucho el detalle. Si incluso la compresión máxima supera 500 KiB, muestra el límite sin recortar automáticamente la selección. El resultado muestra los fps medidos del archivo; la fluidez también depende del video original.

Puedes arrastrar una imagen, video o audio sobre el editor, incluida la vista previa. Un aviso indica dónde soltarlo. Se admite un visual y un audio juntos; también puedes sustituir los archivos cargados.

## Avance, cancelación y reintento

La web muestra la etapa, el intento de compresión, su progreso cuando el motor lo informa y el tiempo transcurrido. Un video puede requerir varios intentos para caber en el tamaño permitido; el porcentaje corresponde a la etapa actual.

Mientras convierte, puedes pulsar **Cancelar**. Se conservan los archivos originales y los ajustes para volver a intentarlo sin recargar. Si el motor deja de responder, la ejecución tiene un plazo máximo y se reinicia para el siguiente intento. La cancelación desde el editor se ofrece en la versión web.

## Privacidad y límites

Los archivos multimedia se procesan en tu equipo: dentro del navegador en la versión web, o en el servidor local del portable. No se envían a un servicio de conversión. Al pulsar enviar en el marcador, el sticker se sube a WhatsApp para enviarlo al chat elegido.

La web necesita conexión para cargar la aplicación y su motor; no se presenta como una aplicación web con modo offline garantizado. No necesita un servidor de procesamiento.

- Web: hasta **100 MB por archivo** y **200 MB por sesión**. Para materiales grandes, usa Windows o recorta antes el original.
- MP4/H.264, PNG, JPG, MP3 y WAV son formatos de entrada prácticos. Algunos formatos requieren generar una vista previa compatible.
- WebP final: 512 × 512 px. El editor reduce calidad o fotogramas para ajustar el tamaño; un tramo más corto puede ser necesario.
- Audio: Ogg/Opus mono a 48 kHz. Los modos sin sonido no generan ni envían un archivo de audio.

## Reportar un problema

[Abre un issue](https://github.com/robleflow/StickFlow/issues/new) e indica: versión de StickFlow, navegador y sistema, modo elegido (imagen/video, con/sin sonido), momento en que falló y texto del error. Si adjuntas una muestra, utiliza material que puedas compartir públicamente; no incluyas chats privados ni datos de acceso.

## Desarrollo

Estos requisitos son solo para desarrollar el proyecto. Los usuarios finales no necesitan instalarlos.

Instala dependencias con **npm ci**, ejecuta **npm test** y construye con **npm run build:web**. La web construida está en **dist/web**. Sírvela mediante HTTP/HTTPS: el worker no funciona abriendo index.html con file://.

Para desarrollar con el motor nativo en Windows, instala Node.js y añade FFmpeg/FFprobe al PATH. Ejecuta **npm start** y abre http://127.0.0.1:43921. El servidor solo escucha en la interfaz local. **crear_sticket.bat** también abre el editor. El tutorial local está en **/tutorial/**.

**npm run test:native** prueba los cuatro modos, presencia o ausencia real del audio, animación, capas de texto y Opus mono de 48 kHz con archivos sintéticos. Las pruebas del core WebAssembly se ejecutan también en Node; eso no sustituye una prueba real de compatibilidad en cada navegador.

**npm run build:windows** crea el ZIP del portable en **artifacts/**, con sus herramientas y avisos de terceros.

### Publicación

- **Web y tutorial:** el workflow **Publicar web StickFlow** construye y despliega GitHub Pages al actualizar main. También admite ejecución manual.
- **Windows:** **Construir Windows StickFlow** genera un artefacto ZIP. Las versiones descargables para usuarios se adjuntan a [Releases](https://github.com/robleflow/StickFlow/releases).
- Los archivos del usuario, exportaciones, cachés, credenciales y herramientas locales quedan fuera del repositorio mediante .gitignore.

### Marca y licencias

Los maestros de marca están en **editor/assets/**; la guía y la paleta para colaboradores están en **brand/**. Son documentación del proyecto, no un paso necesario para crear stickers.

El código propio se publica con licencia pendiente de elección (**UNLICENSED**). **Repositorio público no equivale a licencia de código abierto.** Esto no cambia las licencias de las dependencias.

Consulta [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt). Los paquetes de Windows conservan los avisos de Node.js y FFmpeg, junto con versiones, hashes y procedencia. Una compilación de FFmpeg con componentes GPL no debe presentarse como si fuera íntegramente MIT.
