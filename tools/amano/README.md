# A mano vs con ayudante (reel 2D, en Node)

Reel vertical de 51,2 s, 1080x1920 a 30 cuadros. Abre con el gancho "Mientras pintabas, alguien quería cita" (versión 2). Primero el día agendando a mano, Lion pregunta "¿Me equivoco?", y
luego el mismo día con el ayudante. Usa los dibujos de `tools/dia1` (Mila, Lion, la oveja, el ayudante, el celular).

```bash
npm install --no-save @napi-rs/canvas     # si ya está en otra carpeta: NODE_PATH=/ruta/node_modules
python3 tools/oveja/cabezas.py            # una vez: cabezas de Lion en grande (pide pillow; tarda unos minutos)
node tools/amano/render.js salida.mp4     # video + salida.voz.json (la música pide numpy)
node tools/amano/hoja.js hoja.jpg 5 0.3 12.3 36 49.5   # revisar segundos sueltos
```

| Archivo | Qué hace |
|---|---|
| `guion.js` | frases con tiempos y el segundo de cada palabra (`cuando('palabra')`) |
| `escenas.js` | las 14 escenas, los textos de neón, los subtítulos y las transiciones |
| `audio.py` | música y efectos propios |
| `render.js` | reparte los cuadros en 4 procesos, une y suena (minuto y medio en 4 núcleos) |

El único número del video (96 mensajes en 7 días) sale de `services/video/pruebaSocial.js`.
