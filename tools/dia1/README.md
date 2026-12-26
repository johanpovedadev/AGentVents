# El día 1 con tu ayudante (reel 2D con capas, en Node)

Reel vertical de 39,4 s, 1080x1920 a 30 cuadros, dibujado con código: Mila (la gata que hace uñas), Lion, la clienta
oveja y el ayudante. Misma idea de `tools/oveja`, pero en JavaScript con `@napi-rs/canvas` (el mismo Skia, sin Python).

```bash
npm install --no-save @napi-rs/canvas     # si ya está en otra carpeta: NODE_PATH=/ruta/node_modules
python3 tools/oveja/cabezas.py            # una vez: cabezas de Lion en grande (pide pillow; tarda unos minutos)
node tools/dia1/render.js salida.mp4      # video + salida.voz.json (la música pide numpy)
node tools/dia1/hoja.js hoja.jpg 6 0 1.8 9.3 25.8   # revisar segundos sueltos
```

| Archivo | Qué hace |
|---|---|
| `guion.js` | frases con tiempos y el segundo de cada palabra (`cuando('palabra')`) |
| `lib.js` | colores, curvas, cámara, tarjetas y subtítulos |
| `personajes.js` | Mila, Lion, la oveja, el ayudante, el celular, la mano y los esmaltes |
| `escenas.js` | las 10 escenas y las transiciones |
| `audio.py` | música y efectos propios |
| `render.js` | reparte los cuadros en 4 procesos, une y suena (minuto y medio en 4 núcleos) |

**Para otro oficio:** cambia `FRASES`, las fichas de servicios de `s4` y el fondo `fSalon`. La historia sirve igual para
barbería o consultorio.
