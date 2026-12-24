# Lion en 3D (Blender)

En fácil: escribes lo que dice Lion y qué gesto hace en cada frase; Node calcula la "partitura" (boca, ojos, brazos,
cabeza y cámara cuadro por cuadro), Blender la actúa con el muñeco 3D y Python arma el reel con subtítulos, tarjetas y
música. Truco para recordarlo: **guion → partitura → actor → reel**.

## Pasos

```bash
# 1. Guion → plan (y las líneas para ponerle la voz en el PC)
pnpm lion3d-plan tools/lion3d/guion-mensaje-ausencia.json /tmp/reel3d

# 2. Blender actúa el plan (cuadros PNG 540x960). Muestras: 16 va bien; 8 para revisar rápido.
blender -b -P tools/lion3d/lionEstudio.py -- /tmp/reel3d/plan.json /tmp/reel3d/cuadros 1 9999 16
#    Para revisar poses sin renderizar todo: cuadros sueltos y pocas muestras
blender -b -P tools/lion3d/lionEstudio.py -- /tmp/reel3d/plan.json /tmp/poses 20,130,360 8

# 3. Reel final 1080x1920 (subtítulos, tarjetas de pasos, música)
python3 tools/lion3d/armarReelLion3d.py /tmp/reel3d/plan.json /tmp/reel3d/cuadros /tmp/reel3d/reel.mp4
```

Necesita Blender 4.x (`apt install blender`), FFmpeg, Python con Pillow y numpy. No usa GPU ni tokens de IA.

## El guion

```json
{ "titulo": "...", "semilla": 24, "frases": [
  { "texto": "¿Te escriben de noche?", "gesto": "pensar", "plano": "cerca" },
  { "texto": "Toca Mensaje de ausencia y actívalo.", "subtitulo": "Mensaje de ausencia: actívalo",
    "gesto": "senalar", "plano": "lado", "tarjeta": { "paso": 2, "titulo": "Mensaje de ausencia", "detalle": "Activa el interruptor" } }
] }
```

- **gesto**: `reposo`, `saludo`, `senalar` (la mano derecha de la pantalla apunta a la tarjeta), `explicar`, `pensar`,
  `celebrar` (con saltico), `camara` (apunta a quien mira).
- **plano**: `medio` (cuerpo entero), `cerca` (cara y pecho, para el gancho), `lado` (Lion a la izquierda para que
  quepa la tarjeta a la derecha).
- **inicio/fin** (segundos) son opcionales: si no vienen, se calculan por sílabas (5,8 por segundo).
- Sin precio ni oferta en los textos (regla de Johan).

## En técnico

- `services/video/lion3d.js`: función pura guion → plan JSON (24 fps). Pruebas en `test/video/lion3d.test.js`.
- `lionEstudio.py`: escena procedural con bpy; empties como huesos (tronco → cuello; hombro → codo); el lado "b" de los
  brazos es espejo del "a" (Y y Z al revés). Cycles CPU, sin denoise (el Blender de Ubuntu no trae OIDN).
- `armarReelLion3d.py`: Pillow por cuadro + numpy para el audio + FFmpeg (`hqdn3d`, H.264, 30 fps).
- Decisión completa: ADR-041 en `docs/architecture-decisions.md`.

## Historias: muchas tomas en vez de un solo plano

En fácil: en vez de Lion parado hablando, el reel cambia de escena cada 3 segundos, como una caricatura. El guion es una
lista de **tomas** y el plan no deja pasar ninguna de más de 3,2 s. Truco para recordarlo: **si no cambia, se van**.

Primer ejemplo: `historia/guion-silla-vacia.json` (La silla vacía, 13 tomas, 30 s).

```bash
# Una sola vez: el Blender de Python trae el limpiador de grano (OIDN), que el de Ubuntu no trae
python3 -m venv ~/bpy && ~/bpy/bin/pip install bpy numpy pillow     # Python 3.13

H=tools/lion3d/historia
pnpm lion3d-plan $H/guion-silla-vacia.json /tmp/silla            # 1. guion → plan y líneas de voz
python3 $H/pantallas.py /tmp/silla/plan.json /tmp/silla/pant      # 2. pantallas del celular
~/bpy/bin/python $H/tomas.py /tmp/silla/plan.json /tmp/silla/pant /tmp/silla/tomas/noche noche todos 6 648   # 3. una vez por toma 3D
python3 $H/tiza.py /tmp/silla/plan.json /tmp/silla/tomas          # 4. tomas de tiza (sin Blender)
python3 $H/armarHistoria.py /tmp/silla/plan.json /tmp/silla/tomas /tmp/silla/reel.mp4                        # 5. reel final
```

Para revisar poses rápido: `tomas.py … noche 6,36,58 5 360` saca solo esos cuadros, pequeños.

| Archivo | Qué hace |
|---|---|
| `lionModelo.py` | El muñeco de Lion, compartido con el estudio |
| `historia/escenario.py` | Utilería: salón, silla, lonchera, celular, burbujas, clientas, ventana, confeti |
| `historia/tomas.py` | Qué pasa en cada toma 3D y dónde va la cámara |
| `historia/tiza.py` | El tablero: la mano de Lion dibuja con tiza |
| `historia/sonido.py` | Música y efectos sintetizados, uno por golpe visual |
| `historia/armarHistoria.py` | Subtítulo palabra por palabra, letrero de la hora y armado final |

Una toma nueva es: una entrada en el guion, una función en `tomas.py` (o `tiza.py`) con el mismo `id`, y su sonido.
La letra de tiza es Comic Neue (licencia OFL, en `historia/ComicNeue-LICENCIA.txt`).
