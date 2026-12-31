# Te escribió a las 9:47 p. m. (reel de 23 s, 28 dic 2026)

Primer video con los ganchos nuevos (agente-redes/ganchos-nuevos-28dic.md): el primer cuadro ya es el celular que entra
con la notificación y la hora grande, máximo 4 palabras grandes en pantalla y escena nueva cada 2,5 a 3,5 s.
Truco que enseña: una respuesta rápida de WhatsApp Business para la noche. Sin precio ni oferta.

```bash
python3 tools/nueve-47/render.py salida.mp4    # solo Pillow, numpy y FFmpeg; unos 40 s en 4 núcleos
```

| Archivo | Qué hace |
|---|---|
| `guion.py` | las 7 frases con sus segundos y las escenas |
| `render.py` | dibuja cada cuadro con Pillow (Lion por capas de `remotion/public/lion`), música y golpes, y el `.voz.json` |

Sale mudo, con subtítulos. En `contenido/voz/lion-9-47.*` la fila de Oracle le pone la voz de Lion y Jarvis lo manda.
La hora 9:47, las 7 y las 8 son del ejemplo dibujado, no de un estudio.
