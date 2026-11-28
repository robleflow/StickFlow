# Identidad de StickFlow

**Concepto: Electric Fold.** Un sticker con esquina plegada contiene una S continua. La esquina turquesa sugiere una pieza que se transforma; la S conecta la imagen fija, el movimiento y el sonido opcional. El símbolo funciona sin depender de un altavoz, porque StickFlow también crea stickers sin audio.

## Archivos maestros

- `editor/assets/stickflow-mark.svg`: símbolo escalable.
- `editor/assets/stickflow-logo.svg`: marca para fondos oscuros.
- `editor/assets/stickflow-logo-light.svg`: marca para fondos claros.
- `editor/assets/stickflow-mark-512.png`: exportación PNG con transparencia.
- `editor/assets/stickflow.ico`: icono del ejecutable de Windows.
- `brand/PALETA.json`: valores de color reutilizables.

Los SVG son los maestros editables. Las exportaciones PNG e ICO se generan con `scripts/build-brand-assets.ps1` a partir de la misma geometría. No se utilizan imágenes generadas por IA ni tipografías descargadas; la marca está dibujada como vector y utiliza Segoe UI / una fuente de sistema.

## Paleta

| Color | Hex | Uso |
| --- | --- | --- |
| Tinta | `#0B1020` | Fondo principal y espacio negativo del símbolo |
| Azul superficie | `#131C31` | Paneles de edición |
| Azul elevado | `#1A2540` | Controles y tarjetas |
| Violeta eléctrico | `#7C3AED` | Acción principal y marca en fondo claro |
| Violeta profundo | `#6D28D9` | Estado hover de la acción |
| Lavanda | `#A78BFA` | Símbolo en fondo oscuro, encuadre y pista visual |
| Turquesa | `#2DD4BF` | Esquina plegada, pista de audio y confirmación |
| Blanco frío | `#F4F7FF` | Texto principal |
| Gris azulado | `#AAB6D1` | Texto secundario |
| Rosa alerta | `#FB7185` | Errores |

## Uso

Reserva alrededor del símbolo un espacio libre de al menos el ancho de su trazo interior. Evita girarlo, estirarlo, añadirle efectos 3D o recolorearlo según la plataforma. El tamaño mínimo recomendado del símbolo es 24 px; para favicon se usa la misma silueta sin texto.

Los botones principales usan violeta y texto blanco. La lavanda identifica lo visual y el turquesa identifica el audio; los estados también se explican con texto, para no depender únicamente del color.

## Voz del producto

**“Crea stickers, a tu manera.”** Instrucciones cortas y concretas: Cargar, Recortar encuadre, Incluir sonido, Crear sticker, Guardar. El programa detecta la imagen o el video y permite activar o desactivar el sonido. No se piden parámetros técnicos de conversión al usuario.
