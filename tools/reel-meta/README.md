# ¿Qué le dijo a tu cliente? (reel de Meta, versión 2, 30 s, 28 dic 2026)

El reel "lo que aprendí con el agente de WhatsApp de Meta" rehecho con el kit de videos (`docs/marca/kit-de-videos.md`):
el primer cuadro ya se mueve (el celular entra girando y el agente contesta sin que veas qué), Lion grande y 3 palabras
("¿QUÉ LE DIJO?"); escena nueva cada 3 s; enseña 3 cosas que le debes pedir a cualquier agente; cierra con GUÍA y los
3 mensajes. Sin precio ni oferta, y sin cifras de clientes.

```bash
python3 tools/reel-meta/render.py contenido/voz/reel-meta-lion.mp4   # Pillow, numpy y FFmpeg; unos 50 s en 4 núcleos
```

| Archivo | Qué hace |
|---|---|
| `guion.py` | las 9 frases con sus segundos y las 9 escenas |
| `render.py` | dibuja cada escena (ayudas de dibujo copiadas de `tools/nueve-47`), música, golpes y el `.voz.json` |

Sale mudo, con subtítulos. `contenido/voz/reel-meta-lion.version` vale 2: la fila de Oracle le pone la voz de Lion otra
vez y Jarvis lo manda. Laura, Andrés y Camila son nombres inventados del dibujo.
