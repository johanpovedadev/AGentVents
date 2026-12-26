# Lion peluquero y la oveja (reel 2D con capas)

Reel vertical de 50 s, 1080x1920 a 30 cuadros, dibujado con código. Usa a Lion (`tools/dibujarLionExpresiones.py`) y todo
lo demás (oveja, salón, tren, celular, música y efectos) es propio.

```bash
pip install skia-python numpy pillow      # y libegl1 en Linux
python3 tools/oveja/cabezas.py            # una vez: cabezas de Lion en grande (tarda 2 a 3 minutos)
python3 tools/oveja/render.py salida.mp4  # video + salida.voz.json
python3 tools/oveja/hoja.py hoja.png 6 0 1.5 3.9 17.1   # revisar segundos sueltos
```

| Archivo | Qué hace |
|---|---|
| `guion.py` | las frases con sus segundos (cada historia trae el suyo) |
| `escenas.py` | las escenas de la oveja |
| `audio.py` | la música y los golpes de esta historia |
| `lib.py` | subtítulos por palabra en una línea, cámara, tarjetas de números, `fuente()` para la fuente de una prueba real (ADR-053) |
| `personajes.py` | Lion, la oveja, la máquina, el celular, el tren |
| `fondos.py`, `montaje.py`, `sonidos.py` | salón y chat, transiciones con zoom lento por escena (ADR-053), instrumentos: lo que comparten las historias |
| `render.py`, `hoja.py` | arma el video, y la hoja para revisar segundos sueltos |

**Para otra historia:** crea una carpeta con su `guion.py`, `escenas.py` y `audio.py` (mira `tools/dos-horas/`) y agrega
`--historia carpeta` a `render.py` y `hoja.py`. El guion va a 4 a 4,6 sílabas por segundo, que es lo que habla la voz. Los
golpes se amarran a la palabra con `cuando('palabra')`, así dibujo y sonido se mueven solos con el guion.
