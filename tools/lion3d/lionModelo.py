"""El muñeco de Lion: colores, piezas y "huesos". Lo comparten el estudio (lionEstudio.py) y las historias (historia/).

En fácil: aquí se fabrica el muñeco una sola vez; cada video lo pone en su escenario y lo mueve.
En técnico: primitivas de bpy + Subdivision Surface, materiales Principled BSDF y jerarquía de empties. Sin estado
global: `construir_lion(M)` devuelve los huesos (raiz, tronco, cuello, boca, párpados, cejas, brazos).
Truco para recordarlo: "un molde, muchos videos".
"""
import bpy, math, random
from types import SimpleNamespace
from mathutils import Vector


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
    if alpha < 1 and hasattr(m, 'blend_method'): m.blend_method = 'BLEND'
    return m


def materiales():
    """Los colores de Lion y del estudio (hay que llamarla después de vaciar la escena)."""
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
    return M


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


def construir_lion(M):
    """Arma a Lion mirando hacia -Y con los pies en z=0 y devuelve sus huesos."""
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
    return SimpleNamespace(raiz=raiz, tronco=tronco, cuello=cuello, boca=boca, parpados=parpados, cejas=cejas, brazos=brazos)
