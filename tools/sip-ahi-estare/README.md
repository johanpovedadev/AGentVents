# Sip, ahí estaré (serie "IA para tu negocio de citas", episodio 1)

Reel vertical de 43,4 s. Una clienta confirma su clase como habla la gente ("sip, ahí estaré"), el bot de botones no lo
entiende y la cita queda sin confirmar. Lion no le pone otro botón: le enseña a la IA a entender, y la cita queda anotada.
Cierra con una prueba para hoy (escríbele a tu bot como escribe tu clienta) y "Comenta GUÍA".

```bash
pip install skia-python numpy pillow      # y libegl1 en Linux
python3 tools/oveja/cabezas.py            # una vez: cabezas de Lion en grande (tarda unos minutos)
python3 tools/oveja/render.py salida.mp4 --historia tools/sip-ahi-estare
python3 tools/oveja/hoja.py hoja.png 5 0 4 12.6 18.5 25.5 31 41 --historia tools/sip-ahi-estare   # revisar segundos sueltos
```

| Archivo | Qué hace |
|---|---|
| `guion.py` | las 10 frases con sus segundos |
| `escenas.py` | las 9 escenas; usa a Copito, las burbujas y los sellos de `tools/dos-horas/hilo.py` |
| `audio.py` | música y golpes |

El motor (cámara, subtítulos, transiciones, instrumentos) es el de `tools/oveja/`. El chat del "caso real" está dibujado
con las mismas palabras que pasaron en el agente de citas del estudio de pilates, sin nombres de la clienta ni del estudio.
