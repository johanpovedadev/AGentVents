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
| `lib.py` | guion con tiempos, subtítulos por palabra, cámara, tarjetas de números |
| `personajes.py` | Lion, la oveja, la máquina, el celular, el tren |
| `escenas.py` | las 10 escenas y las transiciones |
| `audio.py` | música y efectos con numpy |
| `render.py` | reparte los cuadros, une y suena |

**Para otra historia:** cambia `FRASES` en `lib.py` (4 a 4,6 sílabas por segundo, que es lo que habla la voz) y las funciones
de `escenas.py`. Los golpes se amarran a la palabra con `cuando('palabra')`, así dibujo y sonido se mueven solos con el guion.
