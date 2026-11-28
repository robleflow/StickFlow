`color-portrait.mp4` es un patrón sintético de color y una onda de audio, no material de un usuario. Sirve para comprobar que la conversión web conserva el color después de leer metadatos, generar miniaturas y extraer la forma de onda.

Generación con FFmpeg:

```sh
ffmpeg -f lavfi -i testsrc2=s=720x1280:r=15 -f lavfi -i sine=frequency=880:sample_rate=48000 -t 0.6 -c:v libx264 -pix_fmt yuv420p -c:a aac color-portrait.mp4
```
