# Lion en tiza

**En fácil:** es un cuaderno de dibujos hechos con puntos. Como todos los dibujos tienen el mismo número de puntos, el
reloj se puede convertir en la clienta y la clienta en la puerta. **Técnico:** interpolación de trazos (*morphing*) con
Pillow y numpy, y FFmpeg para armar el video. Truco para acordarte: *mismos puntos, otro dibujo*.

```bash
python3 tools/tiza/tiza.py nosotros salida.mp4       # video completo, 1080x1920 (un minuto en 4 núcleos, sin tarjeta gráfica)
python3 tools/tiza/tiza.py nosotros cuadro.png 7.6   # un solo cuadro, en el segundo 7.6
```

- `motor.py`: el lápiz (trazos, letras, borrador, sonido). No se toca para un video nuevo.
- `historias/`: un archivo por video, con `ESCENAS`, `LARGOS` y `SONIDOS`. Hay tres: `llego_tarde`, `nosotros` y `plantada`.

Para un reel nuevo se copia una historia y se cambian dibujos y textos. Necesita Pillow, numpy y FFmpeg.
Las letras (Cabin Sketch y Patrick Hand) son libres, licencia OFL incluida. Los dibujos y el sonido son propios.
