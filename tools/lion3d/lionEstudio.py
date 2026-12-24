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
import bpy, json, math, sys, random
from mathutils import Vector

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


# ---------------- materiales ----------------
def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def mat(nombre, color, rough=0.5, metal=0.0, sss=0.0, emis=None, fuerza=0.0, capa=0.0, alpha=1.0):
    m = bpy.data.materials.new(nombre); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    for k, v in (('Subsurface Weight', sss), ('Coat Weight', capa), ('Alpha', alpha)):
        if k in b.inputs: b.inputs[k].default_value = v
    if sss and 'Subsurface Radius' in b.inputs: b.inputs['Subsurface Radius'].default_value = (0.6, 0.3, 0.15)
    if emis:
        b.inputs['Emission Color'].default_value = (*srgb(emis), 1); b.inputs['Emission Strength'].default_value = fuerza
    if alpha < 1: m.blend_method = 'BLEND'
    return m


M = {
    'piel': mat('piel', 'f6b75e', 0.55, sss=0.15),
    'crema': mat('crema', 'fff0d6', 0.6, sss=0.12),
    'mejilla': mat('mejilla', 'f79a7a', 0.6, sss=0.15),
    'melena': mat('melena', 'c95816', 0.6, sss=0.08),
    'melena2': mat('melena2', 'ec8424', 0.55, sss=0.08),
    'ceja': mat('ceja', '8a3a10', 0.6),
    'nariz': mat('nariz', '4a2216', 0.25, capa=0.7),
    'ojo': mat('ojo', 'ffffff', 0.12, capa=1.0),
    'iris': mat('iris', '9a5a18', 0.1, capa=1.0),
    'pupila': mat('pupila', '060404', 0.05, capa=1.0),
    'brillo': mat('brillo', 'ffffff', 0.0, emis='ffffff', fuerza=8),
    'boca': mat('boca', '4e0f18', 0.5),
    'lengua': mat('lengua', 'e8697a', 0.4, sss=0.2),
    'diente': mat('diente', 'fbfaf4', 0.3, capa=0.4),
    'linea': mat('linea', '5a2414', 0.5),
    'traje': mat('traje', '22356e', 0.55),
    'camisa': mat('camisa', 'f5f5f5', 0.5),
    'insignia': mat('insignia', 'f08a24', 0.25, metal=0.6),
    'pantalon': mat('pantalon', '3e3e4a', 0.6),
    'zapato': mat('zapato', '5a3418', 0.25, capa=0.8),
    'gafas': mat('gafas', '111522', 0.08, capa=1.0),
    'espuma': mat('espuma', '1c1c20', 0.95),
    'pared': mat('pared', '2a2622', 0.8),
    'madera': mat('madera', '6b4a2e', 0.35, capa=0.3),
    'letrero': mat('letrero', '1b2236', 0.4),
    'letra': mat('letra', 'ffe7b0', 0.3, emis='ffd890', fuerza=2.5),
    'marco': mat('marco', 'b07a3c', 0.3, metal=0.5),
    'metal': mat('metal', 'b8b8bc', 0.2, metal=1.0),
    'negro': mat('negro', '0c0c0e', 0.35),
    'pantalla': mat('pantalla', '0b1830', 0.2, emis='1d3a6e', fuerza=1.2),
    'onda': mat('onda', 'ffffff', 0.2, emis='cfe6ff', fuerza=4),
    'filtro': mat('filtro', '101010', 0.6, alpha=0.55),
    'piso': mat('piso', '1a1714', 0.7),
}


# ---------------- ayudas ----------------
def poner(obj, m, suave=2):
    obj.data.materials.append(m)
    if suave:
        mod = obj.modifiers.new('sub', 'SUBSURF'); mod.levels = suave; mod.render_levels = suave
    for p in obj.data.polygons: p.use_smooth = True
    return obj


def emparentar(hijo, padre):
    bpy.context.view_layer.update()  # sin esto, la escala recién puesta no está en matrix_world
    m = hijo.matrix_world.copy(); hijo.parent = padre; hijo.matrix_parent_inverse = padre.matrix_world.inverted(); hijo.matrix_world = m


def esfera(nombre, loc, esc_, m, suave=1, padre=None, rot=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=loc)
    o = bpy.context.object; o.name = nombre; o.scale = esc_
    if rot: o.rotation_euler = [math.radians(a) for a in rot]
    poner(o, m, suave)
    if padre: emparentar(o, padre)
    return o


def caja(nombre, loc, esc_, m, bisel=0.1, suave=2, padre=None):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.object; o.name = nombre; o.scale = esc_
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bisel:
        b = o.modifiers.new('bisel', 'BEVEL'); b.width = bisel; b.segments = 4
    poner(o, m, suave)
    if padre: emparentar(o, padre)
    return o


def cilindro(nombre, loc, radio, alto, m, rot=(0, 0, 0), padre=None, suave=1):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=radio, depth=alto, location=loc, rotation=rot)
    o = bpy.context.object; o.name = nombre
    poner(o, m, suave)
    if padre: emparentar(o, padre)
    return o


def mechon(nombre, centro, angulo, radio, largo, grosor, m, y, padre):
    """Mechón de melena: cono suavizado (queda como gota) que apunta hacia afuera desde la cara."""
    d = Vector((math.cos(angulo), 0, math.sin(angulo)))
    loc = Vector(centro) + d * (radio + largo * 0.3); loc.y = y
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=grosor, radius2=0.0, depth=largo, location=loc,
                                    rotation=(0, math.pi / 2 - angulo, 0))
    o = bpy.context.object; o.name = nombre
    poner(o, m, 2)
    emparentar(o, padre)
    return o


def tubo(nombre, puntos, grosor, m, padre):
    """Curva con grosor (cejas, sonrisa)."""
    datos = bpy.data.curves.new(nombre, 'CURVE'); datos.dimensions = '3D'
    datos.bevel_depth = grosor; datos.bevel_resolution = 4; datos.use_fill_caps = True
    sp = datos.splines.new('BEZIER'); sp.bezier_points.add(len(puntos) - 1)
    for bp, p in zip(sp.bezier_points, puntos):
        bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(nombre, datos); bpy.context.collection.objects.link(o)
    datos.materials.append(m)
    emparentar(o, padre)
    return o


def vacio(nombre, loc, padre=None):
    bpy.ops.object.empty_add(location=loc); o = bpy.context.object; o.name = nombre
    if padre: emparentar(o, padre)
    return o


# ---------------- Lion ----------------
# Mira hacia -Y (hacia la cámara). Pies en z=0. Proporción de mascota: cabeza grande, cuerpo corto.
raiz = vacio('lion', (0, 0, 0))
tronco = vacio('tronco', (0, 0, 0.7), raiz)
esfera('cuerpo', (0, 0, 1.0), (0.37, 0.3, 0.42), M['traje'], suave=2, padre=tronco)
esfera('panza', (0, -0.18, 0.98), (0.26, 0.15, 0.3), M['traje'], suave=2, padre=tronco)
camisa = caja('camisa', (0, -0.29, 1.3), (0.09, 0.02, 0.09), M['camisa'], bisel=0.02, suave=1)
camisa.rotation_euler = (math.radians(-22), math.radians(45), 0); emparentar(camisa, tronco)
esfera('insignia', (-0.2, -0.3, 1.12), (0.065, 0.025, 0.065), M['insignia'], padre=tronco)
for s in (-1, 1):
    cilindro(f'pierna{s}', (0.15 * s, 0, 0.42), 0.12, 0.5, M['pantalon'], padre=raiz)
    esfera(f'zapato{s}', (0.16 * s, -0.08, 0.12), (0.15, 0.22, 0.1), M['zapato'], padre=raiz)

# Cabeza (pivote en el cuello)
CX, CZ = 0, 1.9
cuello = vacio('cuello', (0, 0, 1.42), tronco)
esfera('cabeza', (CX, 0, CZ), (0.46, 0.41, 0.43), M['piel'], suave=2, padre=cuello)
r = random.Random(5)
for i in range(18):  # mechones de atrás, oscuros y largos
    a = 2 * math.pi * i / 18 + 0.08
    mechon(f'melena_a{i}', (CX, 0, CZ), a, 0.46, 0.44 * (0.9 + 0.25 * r.random()), 0.19, M['melena'], 0.22, cuello)
for i in range(14):  # mechones de adelante, claros y más cortos
    a = 2 * math.pi * i / 14 + 0.22
    mechon(f'melena_b{i}', (CX, 0, CZ), a, 0.42, 0.32 * (0.9 + 0.25 * r.random()), 0.17, M['melena2'], 0.12, cuello)
for s in (-1, 1):
    esfera(f'oreja{s}', (0.32 * s, 0.02, 2.26), (0.1, 0.05, 0.1), M['piel'], padre=cuello)
    esfera(f'oreja_in{s}', (0.32 * s, -0.025, 2.26), (0.06, 0.02, 0.06), M['mejilla'], padre=cuello)
# Hocico de dos cojines (como los leones animados), barbilla y nariz grande y brillante.
for s in (-1, 1):
    esfera(f'cojin{s}', (0.085 * s, -0.34, 1.765), (0.115, 0.095, 0.085), M['crema'], suave=2, padre=cuello)
    esfera(f'mejilla{s}', (0.25 * s, -0.31, 1.8), (0.06, 0.02, 0.04), M['mejilla'], padre=cuello)
esfera('barbilla', (0, -0.3, 1.62), (0.12, 0.09, 0.075), M['crema'], suave=2, padre=cuello)
esfera('nariz', (0, -0.43, 1.84), (0.085, 0.055, 0.05), M['nariz'], suave=2, padre=cuello, rot=(15, 0, 0))
esfera('nariz_brillo', (0.025, -0.478, 1.865), (0.018, 0.006, 0.01), M['brillo'], suave=0, padre=cuello)
tubo('sonrisa', [(-0.13, -0.405, 1.72), (-0.06, -0.415, 1.69), (0, -0.418, 1.685), (0.06, -0.415, 1.69), (0.13, -0.405, 1.72)],
     0.008, M['linea'], cuello)
# Boca: hueco oscuro que se abre (escala en Z), con dientes arriba y lengua adentro.
boca = esfera('boca', (0, -0.385, 1.665), (0.1, 0.035, 0.012), M['boca'], padre=cuello)


def dentro_de_boca(nombre, loc, esc_, m):
    # Hijo directo de la boca en sus coordenadas (la boca es una esfera de radio 1): crece y se aplana con ella.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12)
    o = bpy.context.object; o.name = nombre; poner(o, m, 1)
    o.parent = boca; o.location = loc; o.scale = esc_
    return o


dentro_de_boca('dientes', (0, -0.55, 0.62), (0.68, 0.35, 0.3), M['diente'])
dentro_de_boca('lengua', (0, -0.45, -0.5), (0.62, 0.45, 0.45), M['lengua'])
parpados, cejas = [], []
for s in (-1, 1):
    x = 0.165 * s
    esfera(f'ojo{s}', (x, -0.34, 1.97), (0.115, 0.07, 0.135), M['ojo'], suave=2, padre=cuello)
    esfera(f'iris{s}', (x - 0.008 * s, -0.405, 1.955), (0.074, 0.02, 0.088), M['iris'], padre=cuello)
    esfera(f'pupila{s}', (x - 0.008 * s, -0.418, 1.955), (0.044, 0.012, 0.054), M['pupila'], padre=cuello)
    esfera(f'brillo{s}', (x + 0.025, -0.428, 1.995), (0.018, 0.006, 0.02), M['brillo'], suave=0, padre=cuello)
    esfera(f'brillo2{s}', (x - 0.02, -0.427, 1.92), (0.008, 0.004, 0.009), M['brillo'], suave=0, padre=cuello)
    # Párpado de arriba: casquete de piel que baja al parpadear (y tapa un poquito el ojo: mirada amable).
    p = esfera(f'parpado{s}', (x, -0.345, 2.1), (0.125, 0.08, 0.035), M['piel'], suave=2, padre=cuello)
    parpados.append(p)
    # Ceja en arco (el medio más alto) y un poco caída hacia afuera: cara amable, no preocupada.
    c = tubo(f'ceja{s}', [(x - 0.075 * s, -0.385, 2.135), (x + 0.0 * s, -0.395, 2.165), (x + 0.08 * s, -0.375, 2.13)],
             0.017, M['ceja'], cuello)
    cejas.append(c)
    caja(f'gafa{s}', (0.14 * s, -0.1, 2.34), (0.11, 0.05, 0.06), M['gafas'], bisel=0.04, suave=1, padre=cuello)
caja('puente', (0, -0.1, 2.36), (0.05, 0.02, 0.015), M['gafas'], bisel=0.01, suave=1, padre=cuello)

# Brazos con codo. Lado "a" = izquierda de la cámara (x negativo), lado "b" = derecha.
brazos = {}
for lado, s in (('a', -1), ('b', 1)):
    h = vacio(f'hombro_{lado}', (0.4 * s, 0, 1.32), tronco)
    esfera(f'hombrera_{lado}', (0.4 * s, 0, 1.32), (0.088, 0.088, 0.088), M['traje'], padre=h)
    cilindro(f'brazo_{lado}', (0.4 * s, 0, 1.2), 0.085, 0.24, M['traje'], padre=h, suave=0)
    c = vacio(f'codo_{lado}', (0.4 * s, 0, 1.08), h)
    esfera(f'codera_{lado}', (0.4 * s, 0, 1.08), (0.085, 0.085, 0.085), M['traje'], padre=c)
    cilindro(f'antebrazo_{lado}', (0.4 * s, 0, 0.97), 0.082, 0.22, M['traje'], padre=c, suave=0)
    esfera(f'mano_{lado}', (0.4 * s, -0.01, 0.83), (0.1, 0.09, 0.1), M['piel'], padre=c)
    esfera(f'pulgar_{lado}', (0.4 * s - 0.06 * s, -0.07, 0.86), (0.035, 0.035, 0.05), M['piel'], padre=c)
    brazos[lado] = (h, c, s)

# Cola
bpy.ops.curve.primitive_bezier_curve_add(location=(0.3, 0.2, 0.72))
cola = bpy.context.object; cola.name = 'cola'
cola.data.bevel_depth = 0.035; cola.data.bevel_resolution = 6
pts = cola.data.splines[0].bezier_points
pts[0].co = (0, 0, 0); pts[0].handle_left = (-0.1, 0, -0.1); pts[0].handle_right = (0.2, 0.05, -0.1)
pts[1].co = (0.35, 0.1, 0.35); pts[1].handle_left = (0.4, 0.1, 0.0); pts[1].handle_right = (0.3, 0.1, 0.55)
cola.data.materials.append(M['piel']); emparentar(cola, tronco)
esfera('borla', (0.65, 0.3, 1.09), (0.08, 0.08, 0.1), M['melena'], padre=tronco)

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

for o in bpy.data.objects:
    if o.animation_data and o.animation_data.action:
        for fc in o.animation_data.action.fcurves:
            for kp in fc.keyframe_points: kp.interpolation = 'BEZIER'

if SUELTOS:
    for c in SUELTOS:
        esc.frame_set(c); esc.render.filepath = f'{SALIDA}/f{c:04d}.png'
        bpy.ops.render.render(write_still=True)
else:
    bpy.ops.render.render(animation=True)
print('listo', SALIDA)
