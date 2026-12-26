"""Lion en 3D hablando en su estudio, actuando un plan (la "partitura" que arma services/video/lion3d.js).

    blender -b -P tools/lion3d/lionEstudio.py -- <plan.json> <carpeta_cuadros> [cuadro_ini] [cuadro_fin] [muestras]

En fácil: es un muñeco de plastilina dentro del computador. Cada pieza de Lion (cabeza, melena de mechones, ojos
grandes con brillo, cejas, boca, brazos con codo, traje) es una figura 3D con su color, y el estudio (espuma,
micrófono, letrero, pantalla con la onda de sonido) también. Blender no decide nada: lee el plan y en cada cuadro
pone la boca, los párpados, las cejas, los brazos, la cabeza y la cámara donde dice el plan.

En técnico: escena procedural con bpy (primitivas + Subdivision Surface, materiales Principled BSDF con subsurface
en la piel), jerarquía de empties como "huesos" (tronco → cuello, hombro → codo), keyframes leídos del plan JSON,
cámara con profundidad de campo y render Cycles en CPU. Todo original: sin modelos ni texturas de terceros.
Truco para recordarlo: "plan → huesos → cuadros".
"""
import bpy, json, math, os, sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lionModelo import caja, cilindro, construir_lion, esfera, materiales, poner, vacio

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PLAN = json.load(open(argv[0], encoding='utf-8'))
SALIDA = argv[1] if len(argv) > 1 else '/tmp/lion3d'
FPS = PLAN['fps']
# "20,60,130" en lugar de cuadro inicial = solo esos cuadros (para revisar poses rápido).
SUELTOS = [int(x) for x in argv[2].split(',')] if len(argv) > 2 and ',' in argv[2] else None
INI = int(argv[2]) if len(argv) > 2 and not SUELTOS else 1
FIN = int(argv[3]) if len(argv) > 3 and not SUELTOS else PLAN['cuadros']
MUESTRAS = int(argv[4]) if len(argv) > 4 else 18
if len(argv) > 3 and ',' in argv[2]: MUESTRAS = int(argv[3])

bpy.ops.wm.read_factory_settings(use_empty=True)
esc = bpy.context.scene
esc.render.engine = 'CYCLES'
esc.cycles.device = 'CPU'
esc.cycles.samples = MUESTRAS
# El Blender de Ubuntu viene sin OpenImageDenoise: el grano se limpia después con FFmpeg (hqdn3d).
esc.cycles.use_denoising = False
esc.cycles.use_adaptive_sampling = True
esc.cycles.adaptive_threshold = 0.02
esc.cycles.max_bounces = 6
esc.render.resolution_x, esc.render.resolution_y = 540, 960
esc.render.fps = FPS
esc.frame_start, esc.frame_end = INI, FIN
esc.render.image_settings.file_format = 'PNG'
esc.render.filepath = SALIDA + '/f'
opciones = [v.identifier for v in bpy.types.ColorManagedViewSettings.bl_rna.properties['view_transform'].enum_items]
esc.view_settings.view_transform = 'AgX' if 'AgX' in opciones else 'Filmic'

mundo = bpy.data.worlds.new('mundo'); esc.world = mundo; mundo.use_nodes = True
mundo.node_tree.nodes['Background'].inputs[0].default_value = (0.02, 0.02, 0.025, 1)
mundo.node_tree.nodes['Background'].inputs[1].default_value = 0.4


M = materiales()
L = construir_lion(M)
tronco, cuello, boca, parpados, cejas, brazos = L.tronco, L.cuello, L.boca, L.parpados, L.cejas, L.brazos

# ---------------- estudio ----------------
caja('piso', (0, 2, -0.05), (6, 6, 0.05), M['piso'], bisel=0, suave=0)
caja('pared', (0, 2.6, 2.5), (6, 0.05, 3), M['pared'], bisel=0, suave=0)
for i in range(-7, 8):
    for j in range(0, 9):
        if -2 <= i <= 2 and j >= 6: continue  # hueco del letrero
        b = caja(f'esp{i}_{j}', (i * 0.36, 2.5, 0.4 + j * 0.36), (0.16, 0.06, 0.16), M['espuma'], bisel=0.05, suave=0)
        b.rotation_euler = (0, 0, 0) if (i + j) % 2 else (0, math.radians(90), 0)
caja('letrero', (0, 2.42, 2.95), (0.95, 0.03, 0.32), M['letrero'], bisel=0.02, suave=0)
caja('marco', (0, 2.45, 2.95), (1.0, 0.02, 0.37), M['marco'], bisel=0.02, suave=0)
bpy.ops.object.text_add(location=(0, 2.38, 2.86), rotation=(math.radians(90), 0, 0))
t = bpy.context.object; t.data.body = 'Lion Bots'; t.data.align_x = 'CENTER'; t.data.size = 0.36; t.data.extrude = 0.01
t.data.materials.append(M['letra'])
caja('mesa', (0.2, 1.2, 0.85), (1.6, 0.45, 0.04), M['madera'], bisel=0.02, suave=0)
caja('monitor', (0.95, 1.45, 1.35), (0.55, 0.03, 0.33), M['negro'], bisel=0.03, suave=0)
caja('pantalla', (0.95, 1.41, 1.35), (0.5, 0.01, 0.29), M['pantalla'], bisel=0, suave=0)
barras = []
for k in range(28):
    barras.append(caja(f'onda{k}', (0.62 + k * 0.024, 1.395, 1.35), (0.006, 0.004, 0.1), M['onda'], bisel=0, suave=0))
cilindro('base_mic', (-1.05, -0.65, 0.02), 0.22, 0.04, M['negro'])
cilindro('pie_mic', (-1.05, -0.65, 0.85), 0.018, 1.66, M['metal'])
cilindro('brazo_mic', (-0.9, -0.72, 1.7), 0.016, 0.36, M['metal'], rot=(0, math.radians(90), math.radians(-25)))
cilindro('mic', (-0.74, -0.8, 1.82), 0.075, 0.32, M['metal'])
esfera('rejilla', (-0.74, -0.8, 1.98), (0.075, 0.075, 0.075), M['metal'])
bpy.ops.mesh.primitive_torus_add(location=(-0.58, -0.86, 1.86), rotation=(math.radians(90), 0, math.radians(65)), major_radius=0.17, minor_radius=0.01)
poner(bpy.context.object, M['negro'], 0)
cilindro('filtro', (-0.58, -0.86, 1.86), 0.165, 0.004, M['filtro'], rot=(math.radians(90), 0, math.radians(65)))
for k in range(1, 4):
    bpy.ops.mesh.primitive_torus_add(location=(0, 0, 0.005), major_radius=0.35 + k * 0.18, minor_radius=0.006)
    poner(bpy.context.object, M['negro'], 0)


# ---------------- luces y cámara ----------------
def luz(nombre, loc, energia, color, tam, mira=(0, 0, 1.6)):
    bpy.ops.object.light_add(type='AREA', location=loc)
    l = bpy.context.object; l.name = nombre; l.data.energy = energia; l.data.color = color; l.data.size = tam
    l.rotation_euler = (Vector(mira) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return l


luz('clave', (-2.2, -2.6, 3.2), 950, (1.0, 0.88, 0.75), 2.0)
luz('relleno', (2.4, -2.2, 2.0), 320, (0.75, 0.82, 1.0), 2.5)
luz('contra', (0.5, 1.8, 3.4), 650, (1.0, 0.75, 0.45), 1.2, mira=(0, 0, 1.9))
luz('ojos', (0, -2.4, 2.0), 60, (1.0, 0.95, 0.9), 0.6, mira=(0, 0, 1.95))  # brillo en los ojos
luz('letrero_luz', (0, 2.1, 3.7), 120, (1.0, 0.8, 0.5), 2.0, mira=(0, 2.5, 2.9))

bpy.ops.object.camera_add(location=(0, -3.7, 1.65))
cam = bpy.context.object; esc.camera = cam
cam.data.lens = 42
cam.data.dof.use_dof = True; cam.data.dof.aperture_fstop = 2.4
foco = vacio('foco', (0, -0.4, 1.85)); cam.data.dof.focus_object = foco
mira = vacio('mira', (0, 0, 1.5))
rastreo = cam.constraints.new('TRACK_TO'); rastreo.target = mira; rastreo.track_axis = 'TRACK_NEGATIVE_Z'; rastreo.up_axis = 'UP_Y'

# Planos: dónde va la cámara y hacia dónde mira. "lado" corre a Lion a la izquierda para que quepa la tarjeta.
PLANOS = {
    'medio': ((0.0, -3.75, 1.62), (0.0, 0, 1.45)),
    'cerca': ((0.0, -2.85, 1.82), (0.0, 0, 1.72)),
    'lado': ((0.62, -3.75, 1.62), (0.62, 0, 1.5)),
}


# ---------------- animación desde el plan ----------------
def clave(obj, prop, cuadro, valor):
    setattr(obj, prop, valor); obj.keyframe_insert(data_path=prop, frame=cuadro)


rad = math.radians

# Cámara: se mueve al plano de cada frase en 0,4 s y se acerca despacito mientras dura.
cortes = PLAN['camara']
for i, c in enumerate(cortes):
    loc, obj = PLANOS[c['plano']]
    fin = cortes[i + 1]['cuadro'] - 10 if i + 1 < len(cortes) else PLAN['cuadros']
    llega = c['cuadro'] if i == 0 else c['cuadro'] + 9
    clave(cam, 'location', llega, loc); clave(mira, 'location', llega, obj)
    if fin > llega:
        cerca = (loc[0] * 0.98, loc[1] + 0.22, loc[2] - 0.01)
        clave(cam, 'location', fin, cerca); clave(mira, 'location', fin, obj)

# Boca por sílabas (del plan): se abre en Z, se angosta cuando la vocal es redonda (o, u).
for b in PLAN['boca']:
    a, red = b['abre'], b['redondo']
    clave(boca, 'scale', b['cuadro'], (0.1 * (1 - 0.25 * red * a) + 0.012 * a, 0.035, 0.012 + 0.07 * a))
    if b['cuadro'] % 2 == 1:  # la onda de la pantalla "suena" con la voz
        for k, barra in enumerate(barras):
            alto = 0.15 + 0.85 * a * abs(math.sin(k * 0.7 + b['cuadro'] * 0.45))
            clave(barra, 'scale', b['cuadro'], (1, 1, max(0.15, alto)))

# Parpadeos
for p in parpados:
    base = (p.scale.x, p.scale.y, p.scale.z); z0 = p.location.z
    clave(p, 'scale', 1, base); clave(p, 'location', 1, (p.location.x, p.location.y, z0))
    for c in PLAN['parpadeos']:
        for d, k in ((0, 0), (2, 1), (4, 0)):
            clave(p, 'scale', c + d, (base[0], base[1], base[2] + 0.1 * k))
            clave(p, 'location', c + d, (p.location.x, p.location.y, z0 - 0.09 * k))

# Cabeza y cejas
for k in PLAN['cabeza']:
    clave(cuello, 'rotation_euler', k['cuadro'], (rad(k['rx']), rad(k['ry']), rad(k['rz'])))
    for c in cejas:
        clave(c, 'location', k['cuadro'], (0, 0, 0.035 * k['cejas']))

# Brazos: el plan da hombro y codo en grados para el lado "a"; el lado "b" es espejo (Y y Z al revés).
for k in PLAN['brazos']:
    for lado in ('a', 'b'):
        h, co, s = brazos[lado]
        espejo = 1 if lado == 'a' else -1
        hx, hy, hz = k[lado]['hombro']; cx, cy, cz = k[lado]['codo']
        clave(h, 'rotation_euler', k['cuadro'], (rad(hx), rad(hy * espejo), rad(hz * espejo)))
        clave(co, 'rotation_euler', k['cuadro'], (rad(cx), rad(cy * espejo), rad(cz * espejo)))

# Tronco: respira y salta al celebrar
for k in PLAN['tronco']:
    clave(tronco, 'location', k['cuadro'], (0, 0, 0.7 + k['z']))

if SUELTOS:
    for c in SUELTOS:
        esc.frame_set(c); esc.render.filepath = f'{SALIDA}/f{c:04d}.png'
        bpy.ops.render.render(write_still=True)
else:
    bpy.ops.render.render(animation=True)
print('listo', SALIDA)
