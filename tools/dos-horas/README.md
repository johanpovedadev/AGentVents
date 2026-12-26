# ¿A qué hora te queda bien? (reel 2D con capas)

Reel vertical de 46,6 s. La pregunta se vuelve hilo de lana: por cada mensaje, Lion queda más enredado y Copito con menos
lana. Con dos horas exactas se resuelve en tres mensajes, y con el hilo Lion le teje un saco a Copito.

```bash
pip install skia-python numpy pillow      # y libegl1 en Linux
python3 tools/oveja/cabezas.py            # una vez: cabezas de Lion en grande (tarda 2 a 3 minutos)
python3 tools/oveja/render.py salida.mp4 --historia tools/dos-horas
python3 tools/oveja/hoja.py hoja.png 6 0 1.9 14.9 25.6 --historia tools/dos-horas   # revisar segundos sueltos
```

| Archivo | Qué hace |
|---|---|
| `guion.py` | las 13 frases con sus segundos |
| `hilo.py` | el hilo, la madeja, las vueltas sobre Lion, Copito de cuerpo entero |
| `escenas.py` | las 11 escenas |
| `audio.py` | música y golpes |

El motor (cámara, subtítulos, transiciones, instrumentos) es el de `tools/oveja/`. Los "nueve" y "tres" mensajes son los
que se ven en los dos chats: es un ejemplo dibujado, no un estudio.
