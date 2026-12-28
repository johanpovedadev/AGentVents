# Mami, ¿jugamos? (serie de la profe de pilates, capítulo 1)

Reel vertical de 43,6 s, 1080x1920 a 30 cuadros, dibujado con código. Caro, una profe de pilates (coneja), por fin se
sienta a jugar con su hija y a las 8:30 p. m. una alumna le pide mover la clase. A mano: cuaderno, cupo, cuántas clases le
quedan, y la niña se cansa de esperar. Con el ayudante: revisa clases y cupo, mueve la clase, la confirma y Caro termina
el rompecabezas. Cierra con la marca ("Él cuida tu agenda. Tú, a los tuyos.") y "Comenta GUÍA"; anuncia la parte 2.

Los personajes son inventados y no se parecen a nadie real: ni a la clienta del estudio de pilates ni a su hija. La alumna
del chat ("Laura") también es inventada.

```bash
npm install --no-save @napi-rs/canvas     # si ya está en otra carpeta: NODE_PATH=/ruta/node_modules
python3 tools/oveja/cabezas.py            # una vez: cabezas de Lion en grande (pide pillow; tarda unos minutos)
node tools/jugamos/render.js salida.mp4   # video + salida.voz.json (la música pide numpy). Un minuto en 4 núcleos
node tools/jugamos/hoja.js hoja.jpg 4 0 6 13.5 17 20.5 25.6 31.5 34 41   # revisar segundos sueltos
```

| Archivo | Qué hace |
|---|---|
| `guion.js` | las 13 frases con sus segundos y el segundo de cada palabra (`cuando('palabra')`) |
| `lib.js` | el de `tools/dia1` con los subtítulos de este guion y `gris()` para quitarle color a la espera |
| `personajes.js` | Caro, la niña, el rompecabezas (la foto aparece ficha por ficha), el cuaderno y la agenda |
| `escenas.js` | las 12 escenas; Lion, el ayudante y el celular salen de `tools/dia1/personajes.js` |
| `audio.py` | música propia en tres partes: tibia (juegan), fría (la espera) y cálida (el ayudante y el abrazo) |
| `render.js` | reparte los cuadros en 4 procesos, une y suena |

**Gancho y marca emocional.** El primer cuadro ya se mueve y dice dos palabras: la niña con "Mami, ¿jugamos?" y Lion
grande abajo (regla 1 del kit). La espera se va quedando gris y fría; con el ayudante vuelven el color y la música. La
marca cierra con un abrazo: "Él cuida tu agenda. Tú, a los tuyos", y la frase guía del avatar: "Agenda llena sin vivir
pegada al celular".

**Para la parte 2:** cambia `FRASES`, el chat de `LAURA` y la escena 8 (qué revisa el ayudante). La sala, Caro y la niña
se reusan.
