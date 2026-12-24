"""Los escenarios y objetos de "La silla vacía": salón, silla, reloj, lonchera, celular, noche, clienta y letras.

En fácil: es la utilería del teatro. Cada función arma una cosa y devuelve las piezas que se mueven.
En técnico: primitivas de bpy con materiales Principled BSDF; cada objeto móvil cuelga de un empty (pivote).
Truco para recordarlo: "un empty por cada cosa que se mueve".
"""
import bpy, math, os, random, sys
from mathutils import Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..'))
from lionModelo import caja, cilindro, emparentar, esfera, mat, poner, tubo, vacio

FUENTES = os.path.join(AQUI, '..', '..', '..', 'remotion', 'public', 'fuentes')
rad = math.radians


def colores(M):
    M.update({
        'muro': mat('muro', '2f8f8a', 0.75), 'zocalo': mat('zocalo', 'f2dcc0', 0.55), 'moldura': mat('moldura', 'fff4e2', 0.45),
        'cuero': mat('cuero', 'd8342f', 0.28, capa=0.5), 'cuero2': mat('cuero2', 'b3211f', 0.35, capa=0.3),
        'cromo': mat('cromo', 'dfe3e8', 0.12, metal=1.0), 'oro': mat('oro', 'e2a944', 0.22, metal=1.0),
        'espejo': mat('espejo', 'cfe4e6', 0.06, metal=1.0), 'bombillo': mat('bombillo', 'fff2cf', 0.3, emis='ffdf9e', fuerza=5),
        'madera2': mat('madera2', 'a8683a', 0.4, capa=0.4), 'repisa': mat('repisa', '8a5230', 0.45),
        'capa': mat('capa', 'ff6f91', 0.6, sss=0.1), 'capa2': mat('capa2', 'fff0f3', 0.6),
        'delantal': mat('delantal', 'f6e7cf', 0.8), 'cinta': mat('cinta', 'd8342f', 0.6),
        'verde': mat('verde', '2fa66a', 0.4), 'hoja': mat('hoja', '3f9b4f', 0.5, sss=0.1), 'matera': mat('matera', 'e07a45', 0.6),
        'blanco': mat('blanco', 'fdfbf5', 0.35), 'tinta': mat('tinta', '0b0e18', 0.7), 'rojo': mat('rojo', 'e23b32', 0.35),
        'lonchera': mat('lonchera', '2f6fd6', 0.3, capa=0.6), 'lonchera2': mat('lonchera2', 'ffd257', 0.35, capa=0.4),
        'dentro': mat('dentro', 'e9eef2', 0.5), 'arroz': mat('arroz', 'fffaf0', 0.8), 'yema': mat('yema', 'ffb21c', 0.2, capa=0.8),
        'clara': mat('clara', 'ffffff', 0.35, sss=0.2), 'platano': mat('platano', 'd98a2b', 0.45, capa=0.2),
        'carne': mat('carne', '7a3b1e', 0.5, capa=0.3), 'aguacate': mat('aguacate', 'a9c95a', 0.5), 'arepa': mat('arepa', 'f3d58e', 0.7),
        'polilla': mat('polilla', '6b4a34', 0.8), 'telefono': mat('telefono', '14161d', 0.18, capa=1.0),
        'burbuja': mat('burbuja', 'ffffff', 0.35, capa=0.3), 'burbuja2': mat('burbuja2', '35d07f', 0.35, emis='35d07f', fuerza=0.6),
        'cielo': mat('cielo', '0d1b45', 0.9, emis='16306e', fuerza=0.9), 'dia': mat('dia', 'bfe6ff', 0.9, emis='d6efff', fuerza=1.6),
        'luna': mat('luna', 'fff7d6', 0.6, emis='fff3c4', fuerza=6), 'estrella': mat('estrella', 'ffffff', 0.5, emis='ffffff', fuerza=8),
        'gata': mat('gata', 'b7b1c9', 0.6, sss=0.12), 'gata2': mat('gata2', 'f3eef6', 0.6, sss=0.12), 'rosa': mat('rosa', 'ff8fab', 0.5, sss=0.1),
        'ojoverde': mat('ojoverde', '3fae6a', 0.1, capa=1.0), 'pestana': mat('pestana', '241a2e', 0.5),
        'letras': mat('letras', 'ffc42e', 0.25, emis='ffb400', fuerza=0.55, capa=0.6), 'zeta': mat('zeta', 'cfe0ff', 0.3, emis='9fc0ff', fuerza=1.5),
        'morado': mat('morado', '5b3f8c', 0.8), 'mostaza': mat('mostaza', 'e0a030', 0.7), 'pijama': mat('pijama', '7fb4f0', 0.7), 'coneja': mat('coneja', 'f7e3c8', 0.6, sss=0.12), 'capa3': mat('capa3', '4aa8ff', 0.6),
        'acero': mat('acero', 'c9ced6', 0.15, metal=1.0),
    })
    for i, c in enumerate(('ff5d5d', 'ffd257', '35d07f', '4aa8ff', 'ff8fd0')): M[f'conf{i}'] = mat(f'conf{i}', c, 0.5, emis=c, fuerza=0.25)
    # Piso de cuadros (ajedrez) con brillo de encerado.
    m = mat('ajedrez', 'ffffff', 0.18, capa=0.5); nt = m.node_tree
    aj = nt.nodes.new('ShaderNodeTexChecker'); co = nt.nodes.new('ShaderNodeTexCoord')
    aj.inputs['Color1'].default_value = (0.86, 0.70, 0.50, 1); aj.inputs['Color2'].default_value = (0.16, 0.035, 0.03, 1)
    aj.inputs['Scale'].default_value = 1.9
    nt.links.new(co.outputs['Object'], aj.inputs['Vector']); nt.links.new(aj.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    M['ajedrez'] = m
    return M


def letra3d(texto, tam, m, loc=(0, 0, 0), fuente='InterDisplay-ExtraBold.otf', fondo=0.05, padre=None, bisel=0.012, interlinea=1.0):
    bpy.ops.object.text_add(location=loc, rotation=(rad(90), 0, 0))
    t = bpy.context.object; t.data.body = texto; t.data.size = tam
    t.data.font = bpy.data.fonts.load(os.path.join(FUENTES, fuente), check_existing=True)
    t.data.align_x = 'CENTER'; t.data.align_y = 'CENTER'; t.data.extrude = fondo; t.data.bevel_depth = bisel; t.data.space_line = interlinea
    t.data.materials.append(m)
    if padre: emparentar(t, padre)
    return t


def salon(M):
    """Muro verde azulado, zócalo crema, espejo con bombillos, repisa, mata, ventana y piso de cuadros."""
    g = vacio('salon', (0, 0, 0))
    piso = caja('piso', (0, 0, -0.05), (5, 6, 0.05), M['ajedrez'], bisel=0, suave=0, padre=g)
    caja('muro', (0, 2.0, 2.6), (5, 0.05, 2.7), M['muro'], bisel=0, suave=0, padre=g)
    caja('zocalo', (0, 1.93, 0.45), (5, 0.04, 0.45), M['zocalo'], bisel=0.01, suave=0, padre=g)
    caja('moldura', (0, 1.9, 0.93), (5, 0.06, 0.035), M['moldura'], bisel=0.02, suave=0, padre=g)
    for x in range(-6, 7): caja(f'panel{x}', (x * 0.55, 1.885, 0.45), (0.21, 0.012, 0.3), M['moldura'], bisel=0.02, suave=0, padre=g)
    # Espejo ovalado con bombillos
    e = cilindro('marco_espejo', (-0.38, 1.9, 2.15), 0.74, 0.07, M['oro'], rot=(rad(90), 0, 0), padre=None, suave=0); e.scale = (0.82, 1.12, 1); emparentar(e, g)
    e = cilindro('espejo', (-0.38, 1.86, 2.15), 0.67, 0.03, M['espejo'], rot=(rad(90), 0, 0), padre=None, suave=0); e.scale = (0.82, 1.12, 1); emparentar(e, g)
    for k in range(12):
        a = 2 * math.pi * k / 12
        esfera(f'bombillo{k}', (-0.38 + 0.61 * math.cos(a), 1.83, 2.15 + 0.835 * math.sin(a)), (0.05, 0.05, 0.05), M['bombillo'], suave=0, padre=g)
    # Repisa con frascos a la derecha
    caja('repisa', (1.15, 1.8, 1.75), (0.5, 0.14, 0.03), M['repisa'], bisel=0.01, suave=0, padre=g)
    for k, (c, h) in enumerate((('rojo', 0.17), ('blanco', 0.12), ('lonchera2', 0.2), ('verde', 0.14), ('rosa', 0.18))):
        x = 0.8 + k * 0.18
        cilindro(f'frasco{k}', (x, 1.78, 1.78 + h), 0.06, h * 2, M[c], padre=g, suave=0)
        cilindro(f'tapa{k}', (x, 1.78, 1.81 + h * 2), 0.03, 0.06, M['tinta'], padre=g, suave=0)
    # Mata en la esquina
    cilindro('matera', (-1.45, 1.4, 0.25), 0.24, 0.5, M['matera'], padre=g, suave=0)
    r = random.Random(3)
    for k in range(11):
        a = 2 * math.pi * k / 11; l = 0.45 + 0.25 * r.random()
        esfera(f'hoja{k}', (-1.45 + 0.24 * math.cos(a), 1.4 + 0.2 * math.sin(a), 0.65 + l * 0.75), (0.1, 0.03, l * 0.55), M['hoja'], suave=0, padre=g,
               rot=(20 * math.sin(a), 32 * math.cos(a), 0))
    return g


def silla(M):
    """Silla de barbería. Devuelve (base, giro): `giro` es lo que da vueltas."""
    base = vacio('silla_base', (0, 0, 0)); giro = vacio('silla_giro', (0, 0, 0.6), base)
    cilindro('disco', (0, 0, 0.04), 0.42, 0.08, M['cromo'], padre=base, suave=0)
    cilindro('columna', (0, 0, 0.32), 0.075, 0.55, M['cromo'], padre=base, suave=0)
    caja('asiento', (0, 0, 0.72), (0.38, 0.36, 0.1), M['cuero'], bisel=0.07, suave=1, padre=giro)
    esp = caja('espaldar', (0, 0.36, 1.18), (0.36, 0.08, 0.42), M['cuero'], bisel=0.07, suave=1); esp.rotation_euler = (rad(-8), 0, 0); emparentar(esp, giro)
    for k in range(3):
        for j in range(3): esfera(f'boton{k}{j}', (-0.2 + 0.2 * k, 0.275 + 0.03 * j, 0.95 + 0.22 * j), (0.022, 0.012, 0.022), M['cuero2'], suave=0, padre=giro)
    caja('cabecero', (0, 0.43, 1.74), (0.19, 0.06, 0.1), M['cuero'], bisel=0.05, suave=1, padre=giro)
    caja('cuello_silla', (0, 0.42, 1.62), (0.04, 0.02, 0.08), M['cromo'], bisel=0.01, suave=0, padre=giro)
    for s in (-1, 1):
        caja(f'brazo_silla{s}', (0.44 * s, -0.02, 1.0), (0.06, 0.32, 0.045), M['cuero2'], bisel=0.03, suave=1, padre=giro)
        caja(f'poste{s}', (0.44 * s, 0.05, 0.85), (0.025, 0.04, 0.14), M['cromo'], bisel=0.01, suave=0, padre=giro)
    caja('apoyapies', (0, -0.52, 0.28), (0.26, 0.12, 0.025), M['cromo'], bisel=0.01, suave=0, padre=giro)
    caja('tubo_pies', (0, -0.4, 0.45), (0.03, 0.025, 0.2), M['cromo'], bisel=0.01, suave=0, padre=giro)
    return base, giro


def delantal(M, L):
    """Delantal crema con bolsillo, tijeras y peine: Lion trabaja aquí."""
    esfera('delantal', (0, -0.215, 0.93), (0.275, 0.15, 0.33), M['delantal'], suave=2, padre=L.tronco)
    caja('bolsillo', (0, -0.365, 0.83), (0.12, 0.012, 0.075), M['cinta'], bisel=0.01, suave=1, padre=L.tronco)
    caja('peine', (0.05, -0.37, 0.95), (0.022, 0.008, 0.08), M['tinta'], bisel=0.005, suave=0, padre=L.tronco)
    cilindro('mango_tij', (-0.05, -0.375, 0.945), 0.012, 0.12, M['acero'], padre=L.tronco, suave=0)
    for s in (-1, 1):
        tubo(f'tiro{s}', [(0.14 * s, -0.3, 1.15), (0.19 * s, -0.25, 1.3), (0.2 * s, -0.12, 1.42)], 0.02, M['cinta'], L.tronco)


def capa_mano(M, padre):
    """La capa rosada que Lion tiene lista, como un torero."""
    n, h = 26, 14; vs, fs = [], []
    for j in range(h + 1):
        for i in range(n + 1):
            u, v = i / n, j / h
            vs.append(((u - 0.5) * (0.92 + 0.22 * v), 0.07 * math.sin(u * 17 + v * 1.3) * (0.25 + v), -v * 0.82 + 0.07 * (2 * u - 1) ** 2 * (1 - v)))
    for j in range(h):
        for i in range(n): a = j * (n + 1) + i; fs.append((a, a + 1, a + n + 2, a + n + 1))
    me = bpy.data.meshes.new('capa'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('capa', me)
    bpy.context.collection.objects.link(o); poner(o, M['capa'], 1)
    s = o.modifiers.new('grueso', 'SOLIDIFY'); s.thickness = 0.015
    o.parent = padre
    return o


def reloj(M, loc, escala=1.0):
    g = vacio('reloj', loc)
    cilindro('aro', (loc[0], loc[1], loc[2]), 0.5, 0.1, M['oro'], rot=(rad(90), 0, 0), padre=g, suave=0)
    cilindro('cara', (loc[0], loc[1] - 0.045, loc[2]), 0.45, 0.03, M['blanco'], rot=(rad(90), 0, 0), padre=g, suave=0)
    for k in range(12):
        a = rad(90 - 30 * (k + 1)); n = k + 1
        letra3d(str(n), 0.105 if n != 1 else 0.15, M['rojo'] if n == 1 else M['tinta'],
                (loc[0] + 0.355 * math.cos(a), loc[1] - 0.065, loc[2] + 0.355 * math.sin(a)), fondo=0.004, bisel=0, padre=g)
    hora, minu = vacio('hora', (loc[0], loc[1] - 0.075, loc[2]), g), vacio('minu', (loc[0], loc[1] - 0.095, loc[2]), g)
    caja('ag_hora', (loc[0], loc[1] - 0.075, loc[2] + 0.09), (0.02, 0.006, 0.12), M['tinta'], bisel=0.005, suave=0, padre=hora)
    caja('ag_minu', (loc[0], loc[1] - 0.095, loc[2] + 0.14), (0.013, 0.006, 0.18), M['rojo'], bisel=0.005, suave=0, padre=minu)
    esfera('eje', (loc[0], loc[1] - 0.1, loc[2]), (0.03, 0.015, 0.03), M['tinta'], suave=0, padre=g)
    g.scale = (escala,) * 3
    return g, hora, minu


def lonchera(M, loc, llena):
    """Lonchera azul. Vacía: solo una polilla. Llena: arroz, huevo, plátano, carne, aguacate y arepa."""
    x, y, z = loc; g = vacio('lonchera', loc)
    caja('fondo', (x, y, z + 0.03), (0.46, 0.3, 0.03), M['lonchera'], bisel=0.02, suave=1, padre=g)
    for s in (-1, 1): caja(f'lado{s}', (x + 0.44 * s, y, z + 0.14), (0.025, 0.3, 0.14), M['lonchera'], bisel=0.015, suave=1, padre=g)
    for s in (-1, 1): caja(f'frente{s}', (x, y + 0.28 * s, z + 0.14), (0.46, 0.025, 0.14), M['lonchera'], bisel=0.015, suave=1, padre=g)
    caja('forro', (x, y, z + 0.07), (0.41, 0.25, 0.012), M['dentro'], bisel=0, suave=0, padre=g)
    tapa = vacio('tapa', (x, y + 0.3, z + 0.285), g)
    caja('tapa_c', (x, y, z + 0.31), (0.47, 0.31, 0.035), M['lonchera2'], bisel=0.03, suave=1, padre=tapa)
    caja('broche', (x, y - 0.315, z + 0.27), (0.06, 0.012, 0.05), M['cromo'], bisel=0.01, suave=0, padre=tapa)
    pol = None
    if llena:
        r = random.Random(2)
        esfera('arroz', (x - 0.2, y + 0.02, z + 0.13), (0.2, 0.2, 0.13), M['arroz'], padre=g)
        for k in range(110):
            a, b = r.uniform(0, 6.28), r.uniform(0.1, 1.45)
            esfera(f'g{k}', (x - 0.2 + 0.2 * math.cos(a) * math.cos(b), y + 0.02 + 0.2 * math.sin(a) * math.cos(b), z + 0.135 + 0.13 * math.sin(b)), (0.017, 0.009, 0.009),
                   M['arroz'], suave=0, padre=g, rot=(0, r.uniform(0, 90), r.uniform(0, 180)))
        esfera('clara', (x - 0.17, y - 0.03, z + 0.265), (0.17, 0.15, 0.022), M['clara'], suave=2, padre=g)
        esfera('yema', (x - 0.17, y - 0.04, z + 0.29), (0.06, 0.06, 0.04), M['yema'], suave=2, padre=g)
        for k in range(3): esfera(f'pl{k}', (x + 0.13 + 0.08 * k, y - 0.12, z + 0.19 + 0.012 * k), (0.045, 0.13, 0.035), M['platano'], padre=g, rot=(12, 20, 25))
        esfera('carne', (x + 0.23, y + 0.12, z + 0.17), (0.17, 0.1, 0.05), M['carne'], suave=2, padre=g, rot=(18, 0, 10))
        for k in range(3): esfera(f'ag{k}', (x + 0.05 + 0.05 * k, y + 0.05, z + 0.23), (0.025, 0.09, 0.05), M['aguacate'], padre=g, rot=(10, 15, 20))
        cilindro('arepa', (x + 0.29, y + 0.19, z + 0.3), 0.14, 0.05, M['arepa'], rot=(rad(65), 0, rad(-12)), padre=g)
    else:
        pol = vacio('polilla', (x, y, z + 0.15))
        esfera('pol_c', (x, y, z + 0.15), (0.018, 0.05, 0.018), M['polilla'], padre=pol)
        for s in (-1, 1):
            ala = vacio(f'ala{s}', (x, y, z + 0.155), pol)
            esfera(f'ala_o{s}', (x + 0.06 * s, y, z + 0.155), (0.065, 0.045, 0.005), M['polilla'], padre=ala)
            pol[f'ala{s}'] = ala.name
        esfera('miga', (x + 0.1, y - 0.05, z + 0.09), (0.014, 0.014, 0.01), M['arepa'], suave=0, padre=g)
    return g, tapa, pol


def telefono(M, loc, ancho=0.42, carpeta=None):
    """Celular con pantalla que cambia: devuelve (empty, imagen). La imagen se recarga en cada cuadro."""
    alto = ancho * 2.0; g = vacio('telefono', loc); x, y, z = loc
    caja('cuerpo_tel', loc, (ancho / 2 + 0.012, 0.018, alto / 2 + 0.012), M['telefono'], bisel=0.03, suave=1, padre=g)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y - 0.021, z), rotation=(rad(90), 0, 0))
    p = bpy.context.object; p.name = 'pantalla_tel'; p.scale = (ancho * 0.955, alto * 0.965, 1)
    m = bpy.data.materials.new('pantalla_tel'); m.use_nodes = True; nt = m.node_tree
    b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Roughness'].default_value = 0.25
    tex = nt.nodes.new('ShaderNodeTexImage'); img = bpy.data.images.load(os.path.join(carpeta, '0000.png')); tex.image = img
    nt.links.new(tex.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 3.0
    p.data.materials.append(m); emparentar(p, g)
    return g, img


def burbuja(M, texto, ancho, alto, tam, m='burbuja', cola=-1):
    """Burbuja de chat gigante en 3D (en el origen; se mueve con su empty)."""
    g = vacio('burbuja', (0, 0, 0))
    caja('b_cuerpo', (0, 0, 0), (ancho / 2, 0.11, alto / 2), M[m], bisel=0.1, suave=1, padre=g)
    bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=0.17, radius2=0, depth=0.3, location=(cola * ancho * 0.36, 0, -alto / 2 - 0.05), rotation=(rad(180), 0, 0))
    o = bpy.context.object; o.scale.y = 0.5; o.data.materials.append(M[m]); emparentar(o, g)
    if texto: letra3d(texto, tam, M['tinta'], (0, -0.125, 0), fondo=0.012, bisel=0, padre=g, interlinea=0.95)
    return g


def ventana(M, loc, noche):
    x, y, z = loc; g = vacio('ventana', loc)
    caja('vidrio', loc, (0.5, 0.01, 0.62), M['cielo' if noche else 'dia'], bisel=0, suave=0, padre=g)
    for dx, sx, sz in ((-0.52, 0.04, 0.68), (0.52, 0.04, 0.68), (0, 0.02, 0.64)): caja('mv', (x + dx, y - 0.03, z), (sx, 0.03, sz), M['moldura'], bisel=0.01, suave=0, padre=g)
    for dz, sz in ((-0.65, 0.045), (0.65, 0.045), (0, 0.018)): caja('mh', (x, y - 0.03, z + dz), (0.56, 0.035, sz), M['moldura'], bisel=0.01, suave=0, padre=g)
    if noche:
        esfera('luna', (x + 0.24, y - 0.02, z + 0.32), (0.13, 0.01, 0.13), M['luna'], padre=g)
        r = random.Random(8)
        for k in range(14): esfera(f'e{k}', (x + r.uniform(-0.45, 0.45), y - 0.015, z + r.uniform(-0.5, 0.58)), (0.009, 0.003, 0.009), M['estrella'], suave=0, padre=g)
    return g


def clienta(M, giro, pelo='gata', cuerpo='capa', rulos=True, coneja=False):
    """Una clienta sentada (gira con la silla): gata con rulos y capa, gata en pijama en su casa o coneja."""
    bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=0.52, radius2=0.14, depth=0.85, location=(0, -0.03, 1.12))
    c = bpy.context.object; c.name = 'capa_c'; c.scale.y = 0.86; poner(c, M[cuerpo], 2); emparentar(c, giro)
    bpy.ops.mesh.primitive_torus_add(location=(0, -0.03, 1.5), major_radius=0.17, minor_radius=0.045); poner(bpy.context.object, M['capa2'], 0); emparentar(bpy.context.object, giro)
    k = vacio('cuello_c', (0, 0, 1.5), giro); z = 1.84
    esfera('cab_c', (0, 0, z), (0.36, 0.32, 0.33), M[pelo], suave=2, padre=k)
    for s in (-1, 1):
        if coneja:
            esfera(f'or{s}', (0.15 * s, 0.02, z + 0.55), (0.085, 0.05, 0.3), M[pelo], suave=1, padre=k, rot=(0, 10 * s, 0))
            esfera(f'or2{s}', (0.15 * s, -0.025, z + 0.55), (0.048, 0.02, 0.22), M['rosa'], suave=1, padre=k, rot=(0, 10 * s, 0))
        for n, e, mm, dy in () if coneja else (('or', 0.13, pelo, 0.0), ('or2', 0.08, 'rosa', -0.05)):
            bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=e, radius2=0, depth=e * 2, location=(0.24 * s, dy, z + 0.3), rotation=(0, rad(18 * s), 0))
            o = bpy.context.object; o.scale.y = 0.5; poner(o, M[mm], 2); emparentar(o, k)
        esfera(f'cachete{s}', (0.07 * s, -0.29, z - 0.1), (0.09, 0.07, 0.065), M['gata2'], suave=2, padre=k)
        esfera(f'oj{s}', (0.135 * s, -0.27, z + 0.04), (0.085, 0.05, 0.1), M['ojo'], suave=2, padre=k)
        esfera(f'ir{s}', (0.13 * s, -0.315, z + 0.035), (0.055, 0.015, 0.068), M['ojoverde'], padre=k)
        esfera(f'pu{s}', (0.13 * s, -0.327, z + 0.035), (0.026, 0.008, 0.052), M['pupila'], padre=k)
        esfera(f'br{s}', (0.13 * s + 0.02, -0.334, z + 0.065), (0.014, 0.004, 0.016), M['brillo'], suave=0, padre=k)
        for j in range(3): tubo(f'pes{s}{j}', [((0.17 + 0.03 * j) * s, -0.295 + 0.012 * j, z + 0.125 - 0.022 * j), ((0.215 + 0.045 * j) * s, -0.31, z + 0.175 - 0.035 * j)], 0.009, M['pestana'], k)
        esfera(f'rubor{s}', (0.22 * s, -0.235, z - 0.07), (0.045, 0.015, 0.03), M['rosa'], padre=k)
        for j in range(2): tubo(f'big{s}{j}', [(0.13 * s, -0.33, z - 0.09 - 0.03 * j), (0.33 * s, -0.32, z - 0.07 - 0.06 * j)], 0.004, M['gata2'], k)
    esfera('nar_c', (0, -0.355, z - 0.055), (0.032, 0.02, 0.022), M['rosa'], padre=k)
    tubo('son_c', [(-0.075, -0.35, z - 0.12), (0, -0.362, z - 0.155), (0.075, -0.35, z - 0.12)], 0.009, M['pestana'], k)
    for j, (px, py, pz) in enumerate(((-0.13, -0.12, 0.31), (0.13, -0.12, 0.31), (0, -0.17, 0.3), (0, 0.03, 0.37), (-0.15, 0.1, 0.3), (0.15, 0.1, 0.3)) if rulos else ()):
        cilindro(f'rulo{j}', (px, py, z + pz), 0.062, 0.17, M['rosa'], rot=(0, rad(90), 0), padre=k)
        cilindro(f'ruloh{j}', (px, py, z + pz), 0.045, 0.19, M['cinta'], rot=(0, rad(90), 0), padre=k, suave=0)
    return k


def sala(M):
    """La casa de la clienta de noche: pared morada, sofá, lámpara y ventana con luna."""
    g = vacio('sala', (0, 0, 0))
    caja('s_piso', (0, 0, -0.05), (5, 6, 0.05), M['madera2'], bisel=0, suave=0, padre=g); caja('s_muro', (0, 1.6, 2.6), (5, 0.05, 2.7), M['morado'], bisel=0, suave=0, padre=g)
    caja('s_zoc', (0, 1.54, 0.12), (5, 0.03, 0.12), M['moldura'], bisel=0.01, suave=0, padre=g); cilindro('tapete', (0, -0.7, 0.012), 1.25, 0.02, M['rosa'], padre=g, suave=0)
    caja('sofa', (0, 0.25, 0.32), (1.05, 0.5, 0.22), M['mostaza'], bisel=0.1, suave=1, padre=g); caja('sofa_e', (0, 0.68, 0.85), (1.05, 0.16, 0.5), M['mostaza'], bisel=0.12, suave=1, padre=g)
    for s in (-1, 1): caja(f'sofa_b{s}', (1.05 * s, 0.2, 0.55), (0.14, 0.5, 0.36), M['mostaza'], bisel=0.12, suave=1, padre=g)
    caja('cojin_s', (-0.68, 0.2, 0.78), (0.2, 0.08, 0.2), M['verde'], bisel=0.07, suave=1, padre=g)
    cilindro('lam_p', (1.42, 0.9, 1.0), 0.025, 2.0, M['oro'], padre=g, suave=0)
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.33, radius2=0.2, depth=0.4, location=(1.42, 0.9, 2.1)); o = bpy.context.object; o.data.materials.append(M['bombillo']); emparentar(o, g)
    return g


def tijeras(M, padre, loc):
    g = vacio('tijeras', loc, padre); x, y, z = loc; hojas = []
    for s in (-1, 1):
        h = vacio(f'hoja_t{s}', loc, g)
        caja(f'filo{s}', (x, y, z + 0.13), (0.014, 0.006, 0.13), M['acero'], bisel=0.004, suave=0, padre=h)
        bpy.ops.mesh.primitive_torus_add(location=(x + 0.035 * s, y, z - 0.06), rotation=(rad(90), 0, 0), major_radius=0.04, minor_radius=0.012)
        poner(bpy.context.object, M['rojo'], 0); emparentar(bpy.context.object, h); hojas.append((h, s))
    return g, hojas


def confeti(M, n=70, semilla=4):
    r = random.Random(semilla); lista = []
    for k in range(n):
        o = caja(f'conf{k}', (0, 0, -5), (0.032, 0.004, 0.02), M[f'conf{k % 5}'], bisel=0, suave=0)
        lista.append((o, r.uniform(-1.3, 1.5), r.uniform(-1.6, 1.3), r.uniform(3.2, 5.2), r.uniform(1.3, 2.1), r.uniform(-9, 9), r.uniform(0, 6.28)))
    return lista
