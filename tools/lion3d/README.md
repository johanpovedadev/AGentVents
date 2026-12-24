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
