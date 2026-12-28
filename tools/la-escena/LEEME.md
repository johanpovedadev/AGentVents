# "La escena" (28 dic 2026)

Molde copiado de los mejores videos de Johan, vistos completos el 28 dic:
- **Texto fijo arriba todo el video** ("TU NEGOCIO CAMBIA CUANDO ENTIENDES ESTO"), para quien lo ve sin sonido.
- **La palabra para comentar desde el segundo 4** ("Comenta GUÍA"), como "gracias por anticipado" en el segundo 6.
- **Una escena con su lección** en frases cortas, y Lion solo como firma pequeña al final.

**En fácil:** el video cuenta una historia de 20 segundos y pide una palabra. **Técnico:** *call to action* (CTA)
temprano. Truco: CTA = "¿Comentas Tú Ahora?".

Uso: `python3 armar_la_escena.py --foto FOTO.jpg --video VIDEO.mp4 --salida la-escena.mp4`.
Sin `--foto`/`--video` usa fondos dibujados (mar al atardecer y una silueta), que es la versión de prueba de
comentarios que está en `contenido/voz/la-escena.*`. Con la foto del Cabo de la Vela (IMG_20230327_175140.jpg) y el
video VID_20230327_155445.mp4 del PC de Johan sale la versión con fondos reales. Necesita ffmpeg y Pillow; el León
se toma de `LION_PNG`.
