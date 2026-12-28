"""Las tomas en 3D de una historia de Lion. Cada toma es una función del tiempo: dado t, pone cada cosa en su lugar.

    python tomas.py <plan.json> <pantallas> <salida> <toma> [cuadros|todos|pares] [muestras] [ancho]

"pares" saca un cuadro sí y uno no (12 por segundo): basta para el Lion recortado y cuesta la mitad.

Corre con el Blender de `pip install bpy` (5.x) porque trae OpenImageDenoise: con 10 muestras ya sale limpio.
En fácil: es un teatrino. Se prende la luz de la escena, se paran los muñecos y se toma foto por foto.
En técnico: un proceso por toma (escena limpia); la pose se calcula por cuadro y se hornea en keyframes para que Cycles
haga desenfoque de movimiento. Truco para recordarlo: "t entra, pose sale".
"""
import bpy, json, math, os, sys
from mathutils import Vector

AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI); sys.path.insert(0, os.path.join(AQUI, '..'))
import escenario as E
from lionModelo import caja, construir_lion, emparentar, esfera, materiales, tubo, vacio

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
PLAN = json.load(open(args[0], encoding='utf-8')); PANT, SALIDA, ID = args[1], args[2], args[3]
CUALES = args[4] if len(args) > 4 else 'todos'; MUESTRAS = int(args[5]) if len(args) > 5 else 10; ANCHO = int(args[6]) if len(args) > 6 else 720
FPS = PLAN['fps']; TOMA = next(t for t in PLAN['tomas'] if t['id'] == ID); DUR = TOMA['cuadros'] / FPS
rad = math.radians

bpy.ops.wm.read_factory_settings(use_empty=True)
esc = bpy.context.scene; r = esc.render; r.engine = 'CYCLES'; c = esc.cycles
c.device = 'CPU'; c.samples = MUESTRAS; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.06; c.max_bounces = 4
c.diffuse_bounces = 2; c.glossy_bounces = 3; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 4
try: c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
except TypeError: c.use_denoising = False
r.resolution_x, r.resolution_y = ANCHO, ANCHO * 16 // 9; r.fps = FPS; r.image_settings.file_format = 'PNG'; r.use_persistent_data = True
r.use_motion_blur = True; r.motion_blur_shutter = 0.4
esc.view_settings.view_transform = 'AgX'
try: esc.view_settings.look = 'AgX - Punchy'; esc.view_settings.exposure = -0.12
except TypeError: pass
mundo = bpy.data.worlds.new('mundo'); esc.world = mundo; mundo.use_nodes = True; AMB = mundo.node_tree.nodes['Background']

M = E.colores(materiales()); L = construir_lion(M); E.delantal(M, L)

# ---------------- matemática del movimiento ----------------
clamp = lambda x, a=0.0, b=1.0: max(a, min(b, x))
suave = lambda x: (lambda k: k * k * (3 - 2 * k))(clamp(x))
def rebote(x): return 0.0 if x <= 0 else 1.0 if x >= 1.6 else 1 - math.exp(-5.5 * x) * math.cos(10 * x)
def mezcla(a, b, k): return a + (b - a) * k if not isinstance(a, (tuple, list)) else tuple(mezcla(x, y, k) for x, y in zip(a, b))
def pistas(t, claves):
    """Interpola [(tiempo, valor), …] con entrada y salida suaves."""
    if t <= claves[0][0]: return claves[0][1]
    for (t0, v0), (t1, v1) in zip(claves, claves[1:]):
        if t <= t1: return mezcla(v0, v1, suave((t - t0) / (t1 - t0)))
    return claves[-1][1]

# ---------------- horneado ----------------
tocados = {}
def S(o, prop, valor): setattr(o, prop, valor); tocados[(o.name, prop)] = o
def G(o, x=0, y=0, z=0): S(o, 'rotation_euler', (rad(x), rad(y), rad(z)))

# ---------------- cara y cuerpo ----------------
par0 = [(p, tuple(p.scale), tuple(p.location)) for p in L.parpados]
def pivote(o, padre, loc): v = vacio('pv_' + o.name, loc, padre); emparentar(o, v); return v
cejas = [pivote(o, L.cuello, (0.165 * s, -0.39, 2.15)) for o, s in zip(L.cejas, (-1, 1))]; ceja0 = [tuple(v.location) for v in cejas]
miradas = []
for s in (-1, 1):
    v = vacio(f'mirada{s}', (0.165 * s, -0.4, 1.955), L.cuello)
    for n in ('iris', 'pupila', 'brillo', 'brillo2'): emparentar(bpy.data.objects[f'{n}{s}'], v)
    miradas.append((v, tuple(v.location)))
# Ojos cerrados de verdad: una tapita de piel sobre cada ojo con su línea de pestañas (aparece al parpadear o dormir).
tapitas = []
for s in (-1, 1):
    v = vacio(f'tapita{s}', (0.165 * s, -0.34, 1.97), L.cuello)
    esfera(f'tapa_ojo{s}', (0.165 * s, -0.345, 1.97), (0.121, 0.088, 0.141), M['piel'], suave=2, padre=v)
    tubo(f'raya{s}', [(0.165 * s + dx, -0.345 - 0.088 * math.sqrt(max(0, 1 - (dx / 0.121) ** 2 - (dz / 0.141) ** 2)) - 0.004, 1.97 + dz) for dx, dz in ((-0.09, -0.02), (-0.045, -0.05), (0, -0.06), (0.045, -0.05), (0.09, -0.02))], 0.011, M['ceja'], v)
    tapitas.append(v)
sonrisa = bpy.data.objects['sonrisa']
puchero = tubo('puchero', [(-0.1, -0.402, 1.665), (-0.05, -0.418, 1.692), (0, -0.422, 1.7), (0.05, -0.418, 1.692), (0.1, -0.402, 1.665)], 0.011, M['linea'], L.cuello)
z_boca = L.boca.location.z

def cara(t, triste=0.0, cejas_z=0.0, ojos=(0, 0), cierre=0.0, abre=None, asombro=0.0):
    """triste 0..1 inclina las cejas y cambia la sonrisa por puchero; cierre 0..1 baja los párpados."""
    cu = TOMA['cuadroIni'] - 1 + int(round(t * FPS)); b = PLAN['boca'][clamp(cu, 0, PLAN['cuadros'] - 1)]
    a, red = (b['abre'], b['redondo']) if abre is None else (abre, 1 if asombro else 0)
    S(L.boca, 'scale', (0.1 * (1 - 0.25 * red * a) + 0.012 * a, 0.035, 0.004 + (0.085 + 0.03 * asombro) * a))
    S(sonrisa, 'scale', (1, 1, 1) if triste < 0.5 else (0.001,) * 3); S(puchero, 'scale', (1, 1, 1) if triste >= 0.5 and a < 0.12 else (0.001,) * 3)
    guino = 0.0
    for p in PLAN['parpadeos']:
        d = cu + 1 - p
        if 0 <= d <= 5: guino = max(guino, 1 - abs(d - 2) / 3)
    k = max(guino, cierre)
    for v in tapitas: S(v, 'scale', (1, 1, 1) if k > 0.6 else (0.001,) * 3)
    for o, e0, l0 in par0:
        S(o, 'scale', (e0[0], e0[1], e0[2] + 0.115 * k)); S(o, 'location', (l0[0], l0[1], l0[2] - 0.1 * k + 0.015 * asombro + (0.03 if triste < 0.3 and k < 0.1 else 0)))
    for v, l0, s in zip(cejas, ceja0, (-1, 1)):
        S(v, 'location', (l0[0], l0[1], l0[2] + 0.05 * cejas_z)); G(v, 0, (24 * triste) * s, 0)
    for v, l0 in miradas: S(v, 'location', (l0[0] + 0.035 * ojos[0], l0[1], l0[2] + 0.04 * ojos[1])); S(v, 'scale', (1 - 0.22 * asombro if k <= 0.6 else 0.001,) * 3)

def brazo(lado, hombro, codo):
    h, co, _ = L.brazos[lado]; e = 1 if lado == 'a' else -1
    G(h, hombro[0], hombro[1] * e, hombro[2] * e); G(co, codo[0], codo[1] * e, codo[2] * e)

def cuerpo(t, loc=(0, 0, 0), giro=0, cabeza=(0, 0, 0), aplasta=0.0, tronco_rx=0, z=0.0):
    S(L.raiz, 'location', loc); G(L.raiz, 0, 0, giro); G(L.cuello, *cabeza); G(L.tronco, tronco_rx, 0, 0)
    S(L.tronco, 'location', (0, 0, 0.7 + 0.012 * math.sin(t * 5) + z)); S(L.raiz, 'scale', (1 + 0.45 * aplasta, 1 + 0.45 * aplasta, 1 - 0.68 * aplasta))

# ---------------- luces y cámara ----------------
def luz(loc, energia, color, tam, mira=(0, 0, 1.4), tipo='AREA', cono=40):
    bpy.ops.object.light_add(type=tipo, location=loc); l = bpy.context.object; l.data.energy = energia; l.data.color = color
    if tipo == 'AREA': l.data.size = tam
    if tipo == 'SPOT': l.data.spot_size = rad(cono); l.data.spot_blend = 0.35; l.data.shadow_soft_size = tam
    l.rotation_euler = (Vector(mira) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return l

def ambiente(color, fuerza): AMB.inputs[0].default_value = (*color, 1); AMB.inputs[1].default_value = fuerza

def luces(modo, cx=0.0):
    if modo == 'triste':  # penumbra fría y un reflector sobre la silla
        ambiente((0.35, 0.5, 0.75), 0.18)
        luz((cx, -0.6, 5.0), 900, (1.0, 0.93, 0.8), 0.12, (cx, 0, 0.6), 'SPOT', 34)
        luz((cx - 2.6, -3.2, 3.2), 130, (0.65, 0.8, 1.0), 2.2, (cx + 0.6, 0, 1.6)); luz((cx + 2.4, 0.9, 3.2), 190, (1.0, 0.6, 0.35), 1.0, (cx + 0.8, 0, 1.8))
        luz((cx + 1.3, -3.0, 2.4), 85, (1.0, 0.9, 0.8), 0.9, (cx + 0.8, 0, 1.9))
    elif modo == 'noche':
        ambiente((0.12, 0.2, 0.5), 0.35)
        luz((cx - 1.9, 1.2, 3.2), 230, (0.45, 0.62, 1.0), 1.0, (cx + 0.2, 0, 1.0)); luz((cx + 2.4, -2.6, 3.0), 60, (0.5, 0.6, 1.0), 2.0, (cx, 0, 1.2))
    else:  # alegre
        ambiente((1.0, 0.93, 0.85), 0.55)
        luz((cx - 2.4, -3.0, 3.6), 420, (1.0, 0.9, 0.78), 1.8, (cx + 0.2, 0, 1.3)); luz((cx + 2.6, -2.6, 2.6), 170, (0.8, 0.9, 1.0), 2.2, (cx + 0.2, 0, 1.4))
        luz((cx + 0.6, 1.5, 3.8), 260, (1.0, 0.78, 0.5), 1.2, (cx, 0, 1.6))

bpy.ops.object.camera_add(); cam = bpy.context.object; esc.camera = cam; cam.data.lens = 42; cam.data.dof.use_dof = True
mira = vacio('mira', (0, 0, 1.4)); foco = vacio('foco', (0, 0, 1.4)); cam.data.dof.focus_object = foco
def camara(loc, obj, enfoque=None, f=3.2, rueda=0, lente=42):
    S(cam, 'location', loc); d = (Vector(obj) - Vector(loc)).to_track_quat('-Z', 'Y'); e = d.to_euler()
    m = d.to_matrix(); 
    if rueda:
        from mathutils import Matrix
        e = (m @ Matrix.Rotation(rad(rueda), 3, 'Z')).to_euler()
    S(cam, 'rotation_euler', e); S(foco, 'location', enfoque or obj); cam.data.dof.aperture_fstop = f; cam.data.lens = lente
def tiembla(t, t0, fuerza=0.05): d = t - t0; return 0 if d < 0 else fuerza * math.exp(-7 * d) * math.sin(55 * d)

IMG = None

# ---------------- las tomas ----------------
def silla_sola():
    E.salon(M); _, giro = E.silla(M); g, ho, mi = E.reloj(M, (0.95, 1.86, 2.75), 0.62); luces('triste')
    G(ho, 0, 30, 0); G(mi, 0, 0, 0)
    porta = vacio('porta', (0, 0, 0)); cp = E.capa_mano(M, porta)
    def f(t):
        # La silla ya viene girando y se va frenando; Lion espera con la capa abierta y se le caen los brazos.
        S(giro, 'rotation_euler', (0, 0, 7.5 * (1 - math.exp(-1.9 * t)) - 7.5 * (1 - math.exp(-1.9 * 2.3)) + 0.25))
        k = suave((t - 0.95) / 0.45)
        cuerpo(t, (0.86, 0.15, 0), -14 - 10 * k, (4 + 9 * k, 0, mezcla(-22, -30, k)), tronco_rx=5 * k)
        for l in 'ab': brazo(l, mezcla((-62, 34, 0), (-26, 14, 0), k), mezcla((-18, 0, 0), (-10, 0, 0), k))
        S(porta, 'location', mezcla((0.80, -0.42, 1.18), (0.86, -0.26, 0.86), k)); G(porta, 6 * k, 3 * math.sin(t * 7), -14 - 10 * k)
        S(porta, 'scale', mezcla((1.0, 1, 1), (0.78, 1, 0.98), k))
        cara(t, triste=suave((t - 0.8) / 0.3), cejas_z=0.4, ojos=(-0.9, -0.35 * k))
        z = suave(t / DUR); camara(mezcla((-0.15, -5.7, 1.15), (0.3, -4.75, 1.5), z), mezcla((0.36, 0, 1.4), (0.5, 0, 1.38), z), (0.4, 0, 1.4), 4)
    return f

def set_lonchera(llena):
    E.salon(M); luces('alegre' if llena else 'triste', 0.0)
    caja('meson', (0, -0.55, 0.92), (1.3, 0.42, 0.06), M['madera2'], bisel=0.03, suave=1); caja('meson_f', (0, -0.5, 0.42), (1.2, 0.3, 0.46), M['zocalo'], bisel=0.01, suave=0)
    return E.lonchera(M, (0, -0.62, 0.98), llena)

def lonchera_vacia():
    g, tapa, pol = set_lonchera(False); luz((0, -1.9, 3.6), 42, (1, 0.92, 0.8), 0.5, (0, -0.4, 1.3))
    def f(t):
        ab = rebote((t - 0.25) / 0.55); G(tapa, -165 * ab, 0, 0)
        cuerpo(t, (0, 0.62, 0.2), 0, pistas(t, [(0, (12, 0, 0)), (0.5, (20, 0, 0)), (0.95, (20, 0, 5)), (1.5, (-4, 0, -6)), (2.1, (3, 0, 0))]), tronco_rx=7)
        for l in 'ab': brazo(l, (-48, 16, 0), (-38, 0, 0))
        v = max(0, t - 0.55); S(pol, 'scale', (1.35,) * 3); S(pol, 'location', (0.16 * math.sin(v * 5.5) * min(1, v * 2), -0.62 - 0.12 * v, 1.13 + 0.62 * v + 0.05 * math.sin(v * 13)))
        G(pol, 25, 12 * math.sin(v * 9), 40 * math.sin(v * 4))
        for s in (-1, 1): G(bpy.data.objects[pol[f'ala{s}']], 0, -s * (35 + 45 * math.sin(t * 60)), 0)
        cara(t, triste=1, cejas_z=0.5, ojos=pistas(t, [(0, (0, -1)), (0.9, (0, -1)), (1.5, (0.4 * math.sin(v * 5.5), 0.5)), (2.1, (0, 0.1))]))
        camara(mezcla((0.0, -2.75, 2.3), (0, -3.15, 1.95), suave((t - 0.5) / 1.3)), mezcla((0, -0.45, 1.3), (0, -0.1, 1.55), suave((t - 0.5) / 1.3)), (0, -0.3, 1.5), 6)
    return f

def set_celular(modo):
    global IMG
    E.salon(M); E.silla(M); luces(modo); L.raiz.location = (0, 60, 0)
    g, IMG = E.telefono(M, (0, -3.2, 1.5), 0.62, os.path.join(PANT, ID)); luz((-0.8, -4.6, 2.4), 9, (1, 0.95, 0.9), 0.5, (0, -3.2, 1.5))
    for n, loc, es, ro in (('garra', (0.34, -3.17, 1.02), (0.13, 0.15, 0.17), 0), ('dedo1', (0.35, -3.21, 1.28), (0.05, 0.06, 0.1), 10), ('dedo2', (0.36, -3.19, 1.42), (0.05, 0.05, 0.09), 14)): esfera(n, loc, es, M['piel'], suave=1, padre=g, rot=(0, -ro, 0))
    E.cilindro('manga', (0.45, -3.13, 0.8), 0.13, 0.42, M['traje'], rot=(0, rad(-22), 0), padre=g)
    return g

def numero(n):
    o = E.letra3d(str(n), 0.55, M['letras'], (0, 0, 0), fondo=0.08, bisel=0.022)
    def pon(t, x, y, z): S(o, 'location', (x, y, mezcla(z + 1.6, z, rebote((t - 0.15) / 0.4)))); G(o, 90, 0, -8 + 8 * math.sin(t * 5))
    return pon

def paso_1():
    """Al agendar: el celular entra girando y muestra el mensaje para copiar."""
    g = set_celular('alegre'); num = E.letra3d('1', 0.4, M['letras'], (0, 0, 0), fondo=0.06, bisel=0.02)
    def f(t):
        e = rebote((t + 0.1) / 0.55); S(g, 'location', (mezcla(0.5, 0.03, e), -3.2, 1.45 + 0.012 * math.sin(t * 3))); G(g, -5, 0, mezcla(200, -4, e) + 3 * math.sin(t * 1.8))
        S(num, 'location', (-0.27, -3.33, mezcla(3.0, 2.1, rebote((t - 0.22) / 0.4)))); G(num, 90, 0, 10 + 7 * math.sin(t * 5)); S(num, 'scale', (0.72,) * 3)
        z = suave(t / DUR); camara(mezcla((0.14, -5.35, 1.66), (-0.05, -5.15, 1.6), z), mezcla((0, -3.2, 1.6), (0, -3.2, 1.58), z), (0, -3.24, 1.5), 2.8, rueda=mezcla(-3, 1.5, z))
    return f

def paso_2():
    """El día antes: en la casa de la clienta suena el celular y ella contesta que sí."""
    E.sala(M); E.ventana(M, (-0.75, 1.5, 2.75), True); luces('noche'); luz((1.3, -0.4, 2.3), 75, (1, 0.72, 0.4), 0.5, (0, 0, 1.2)); luz((0.4, -3.4, 2.6), 60, (1, 0.85, 0.9), 1.4, (0, 0, 1.6)); L.raiz.location = (0, 60, 0)
    giro = vacio('giro_s', (0, 0, 0)); k_c = E.clienta(M, giro, cuerpo='pijama', rulos=False); giro.location = (0, 0.0, -0.2); num = numero(2)
    tel = vacio('tel_c', (0, -0.62, 1.05)); caja('tc', (0, -0.62, 1.05), (0.1, 0.015, 0.18), M['telefono'], bisel=0.02, suave=1, padre=tel)
    for s in (-1, 1): esfera(f'pata{s}', (0.12 * s, -0.6, 0.98), (0.07, 0.07, 0.07), M['gata'], suave=1, padre=tel)
    bri = luz((0, -0.85, 1.2), 9, (0.7, 0.9, 1.0), 0.2, (0, -0.2, 1.7))
    b1 = E.burbuja(M, 'Mañana te espero a la 1:00.\n¿Te la dejo lista\no la cambiamos?', 2.02, 0.86, 0.182, m='burbuja2', cola=-1); b2 = E.burbuja(M, '¡Déjamela lista!', 1.5, 0.4, 0.2, cola=1); cor = [corazon(k) for k in range(8)]
    def f(t):
        r2 = rebote((t - 1.75) / 0.35); alegre = suave((t - 1.65) / 0.15)
        G(k_c, mezcla(14, -4, suave((t - 1.6) / 0.25)) + 3 * alegre * math.sin(t * 14), 5 * math.sin(t * 2.2), 0); S(giro, 'location', (0, 0, -0.2 + 0.05 * alegre * abs(math.sin(t * 11))))
        S(tel, 'location', (0, -0.62, 1.05 + 0.012 * math.sin(t * 90) * math.exp(-((t - 0.32) / 0.12) ** 2)))
        S(b1, 'scale', (0.92 * rebote((t - 0.35) / 0.4) + 0.001,) * 3); S(b1, 'location', (-0.02, -0.75, 2.94 + 0.02 * math.sin(t * 3))); G(b1, 0, 1.5 * math.sin(t * 2.5), 0)
        S(b2, 'scale', (0.92 * r2 + 0.001,) * 3); S(b2, 'location', (0.28, -0.8, 2.3 + 0.02 * math.sin(t * 3 + 1))); G(b2, 0, -2, 0)
        for k, c0 in enumerate(cor): w = t - 1.95 - 0.06 * k; S(c0, 'scale', (2.2,) * 3); S(c0, 'location', ((0.75 + 0.1 * (k % 3)) * (-1) ** k, -0.5, 1.0 + 1.3 * w) if w > 0 else (0, 0, -9))
        num(t, 0.82, -0.6, 3.62); z = suave(t / DUR); camara(mezcla((-0.5, -5.1, 1.75), (0.15, -4.95, 1.9), z), mezcla((0, 0, 2.0), (0, 0, 2.05), z), (0, -0.4, 1.8), 4.5, rueda=mezcla(-3, 1.5, z))
    return f

def paso_3():
    """Si no puede: Lion ofrece el cupo y otra clienta cae feliz en la silla."""
    E.salon(M); _, giro = E.silla(M); luces('alegre'); telefono_de_espaldas(); porta = vacio('porta_l', (0, 0, 0)); k_c = E.clienta(M, porta, pelo='coneja', cuerpo='capa3', rulos=False, coneja=True); num = numero(3)
    b1 = E.burbuja(M, 'Se liberó la 1:00.\n¿La quieres?', 1.82, 0.66, 0.198, m='burbuja2', cola=1); b2 = E.burbuja(M, '¡Sí!', 0.62, 0.42, 0.26, cola=1); toca = 1.42; conf = E.confeti(M, 26, 5)
    def f(t):
        d = t - toca; cae = clamp((t - 0.98) / (toca - 0.98))
        S(porta, 'location', (0, 0, mezcla(4.2, 0, cae ** 2) if d < 0 else 0.16 * math.exp(-4 * d) * abs(math.sin(9 * d)))); ap = 0 if d < 0 else 0.3 * math.exp(-7 * d) * math.cos(18 * d); S(porta, 'scale', (1 + 0.5 * ap, 1 + 0.5 * ap, 1 - ap))
        G(k_c, 0, 8 * math.sin(t * 9) * (d > 0), 0); S(giro, 'rotation_euler', (0, 0, 0.12 * math.sin(max(0, d) * 9) * math.exp(-2 * max(0, d))))
        sus = suave((t - 1.05) / 0.2)
        cuerpo(t, (0.88, 0.15, 0.08 * abs(math.sin(9 * d)) * (d > 0)), -12, (4 - 10 * sus * (d < 0), 0, -16), z=0)
        brazo('b', (-50, 6, 0), (-60, 0, 0)); brazo('a', mezcla((0, 18, 0), (0, 140, 0), suave(d / 0.15)), (-16, 12 * (d > 0), 0))
        cara(t, cejas_z=0.4 + 0.9 * sus, ojos=pistas(t, [(0, (0.5, -1)), (0.9, (0.3, -0.6)), (1.1, (-0.8, 1)), (1.45, (-0.9, 0))]), abre=0.75 * suave((t - 1.05) / 0.12), asombro=0.6 if -0.4 < d < 0.05 else 0)
        S(b1, 'scale', (rebote((t - 0.3) / 0.4) + 0.001,) * 3); S(b1, 'location', (0.52, -0.45, 3.02 + 0.02 * math.sin(t * 3))); G(b1, 0, 1.5 * math.sin(t * 2.5), 0)
        S(b2, 'scale', (rebote((t - 1.62) / 0.3) + 0.001,) * 3); S(b2, 'location', (-0.52, -0.5, 2.5)); G(b2, 0, 6 * math.sin(t * 5), 0)
        for o, x, y, z0, v, w, a in conf: S(o, 'location', (0.6 * x * (1 + 1.5 * d), y * 0.5, 1.2 + (2.6 + z0 * 0.4) * d - 3.6 * d * d) if d > 0 else (0, 0, -9)); G(o, 60 * w * t, 40 * w * t, 57 * a)
        num(t, -0.62, -0.5, 3.35); tb = tiembla(t, toca, 0.035); z = suave(t / DUR)
        camara((mezcla(0.65, 0.2, z), mezcla(-5.8, -5.5, z), 1.6 + tb), mezcla((0.36, 0, 1.85), (0.32, 0, 1.8), z), (0.4, 0, 1.6), 5, rueda=mezcla(3, -1.5, z))
    return f

def corazon(k):
    c0 = vacio(f'cor{k}', (0, 0, -9)); s = 0.032 + 0.01 * (k % 3)
    for q in (-1, 1): esfera(f'co{k}{q}', (0.42 * s * q, 0, -9), (0.62 * s, 0.45 * s, 1.05 * s), M['rojo'], suave=1, padre=c0, rot=(0, 40 * q, 0))
    return c0

def tres_mensajes():
    E.salon(M); luces('alegre'); telefono_de_espaldas(); bs = []
    for k in range(3):
        b = E.burbuja(M, None, 0.46, 0.4, 0.1, m='burbuja2' if k % 2 else 'burbuja', cola=1); E.letra3d(str(k + 1), 0.3, M['tinta'], (0, -0.125, 0), fondo=0.015, bisel=0, padre=b); bs.append(b)
    def f(t):
        a = rebote((t - 0.1) / 0.5)
        cuerpo(t, (0.0, 0, -0.1 + 0.03 * abs(math.sin(t * 6))), 0, pistas(t, [(0, (12, 0, 0)), (0.35, (-3, 0, -5)), (DUR, (-1, 0, 6))]))
        brazo('a', mezcla((0, 16, 0), (0, 138, 0), a), mezcla((-20, 0, 0), (0, 16, 0), a)); brazo('b', (-52, 2, 0), (-62, 0, 0))
        cara(t, cejas_z=0.4 + 0.9 * a, ojos=pistas(t, [(0, (0.5, -1)), (0.25, (0, 0.6)), (0.9, (0, 0.6)), (1.2, (0, 0))]))
        for k, b in enumerate(bs):
            v = rebote((t - 0.3 - 0.3 * k) / 0.4); S(b, 'scale', (v + 0.001,) * 3); S(b, 'location', (-0.6 + 0.6 * k, -0.4, 2.78 + 0.1 * (k == 1) + 0.03 * math.sin(t * 5 + k))); G(b, 0, 5 * math.sin(t * 4 + k * 2), 0)
        z = suave(t / DUR); camara(mezcla((-0.4, -4.6, 1.75), (0.1, -3.9, 1.95), z), mezcla((0, 0, 1.95), (0, 0, 2.02), z), (0, -0.4, 1.95), 4.5, rueda=mezcla(-5, 2, z))
    return f

def telefono_de_espaldas():
    """El celular en la mano de Lion, visto por detrás."""
    _, co, _ = L.brazos['b']; g = vacio('tel_mano', (0.4, -0.06, 0.72), co)
    caja('tel_m', (0.4, -0.06, 0.72), (0.1, 0.02, 0.19), M['telefono'], bisel=0.025, suave=1, padre=g); esfera('lente', (0.45, -0.035, 0.6), (0.02, 0.01, 0.02), M['cromo'], suave=0, padre=g)
    G(g, 0, 0, 0); return g, None

def mensaje_gigante():
    E.salon(M); E.silla(M)[0].location = (-0.95, 0.9, 0); luces('triste', 0.0); luz((0, -2.8, 3.6), 260, (1, 0.94, 0.85), 1.0, (0, 0, 1.6))
    b = E.burbuja(M, 'Ay, se me\nolvidó', 1.72, 0.98, 0.37); golpe = 0.42
    polvo = [esfera(f'pv{k}', (0, 0, -9), (0.09, 0.09, 0.09), M['moldura'], suave=0) for k in range(12)]
    def f(t):
        cae = clamp((t - 0.12) / (golpe - 0.12)); d = t - golpe
        ap = 0 if d < 0 else (1 - 0.0 * d) * (1 - math.exp(-30 * d)) * (1 + 0.12 * math.exp(-6 * d) * math.cos(30 * d)) * mezcla(1, 0.62, suave((d - 0.55) / 0.5))
        cuerpo(t, (0, 0, 0), 0, pistas(t, [(0, (-4, 0, 0)), (0.25, (-20, 0, 0)), (golpe, (-8, 0, 0)), (golpe + 0.3, (0, 6, 4))]), aplasta=clamp(ap, 0, 1.1))
        for l in 'ab': brazo(l, mezcla((0, 16, 0), (0, 82, 0), suave(d / 0.12)), (-14, 0, 0))
        cara(t, triste=1, cejas_z=1.2, ojos=(0, 0.9 if d < 0 else 0.0), abre=0.9 if -0.25 < d < 0.05 else 0.0, asombro=1 if d < 0.05 else 0.0, cierre=0 if d < 0 else 0.45)
        tope = 2.52 * (1 - 0.68 * clamp(ap, 0, 1.1)) + 0.5
        S(b, 'location', (0.03, -0.12, mezcla(5.6, tope, cae ** 2) if d < 0 else tope)); G(b, 0, 0 if d < 0 else 5 * math.exp(-4 * d) * math.sin(22 * d) - 2, 0)
        for k, o in enumerate(polvo):
            a = 2 * math.pi * k / 12; R = 0.5 + 1.1 * (1 - math.exp(-5 * max(0, d)))
            S(o, 'location', (R * math.cos(a), 0.6 * R * math.sin(a), 0.1 + 0.25 * max(0, d)) if d > 0 else (0, 0, -9)); S(o, 'scale', (0.13 * math.exp(-2.6 * max(0, d)) + 0.001,) * 3)
        tb = tiembla(t, golpe, 0.09); z = suave((t - 0.5) / 1.1)
        camara((0.0 + tb * 0.6, mezcla(-5.3, -4.1, z), mezcla(1.55, 1.35, z) + tb), (0, 0, mezcla(1.62, 1.28, z)), (0, -0.3, 1.4), 5)
    return f

def noche():
    global IMG
    E.salon(M).location = (0, 0, 0); E.ventana(M, (0.98, 1.9, 3.0), True); base, giro = E.silla(M); base.location = (0.05, 0.35, 0); giro.rotation_euler = (0, 0, rad(-14)); luces('noche')
    for n in ('repisa',) + tuple(f'{a}{k}' for a in ('frasco', 'tapa') for k in range(5)): bpy.data.objects[n].hide_render = True
    piernas = []
    for s in (-1, 1):
        cad = vacio(f'cadera{s}', (0.15 * s, 0, 0.62), L.raiz)
        for n in ('pierna', 'zapato'): emparentar(bpy.data.objects[f'{n}{s}'], cad)
        piernas.append(cad)
    caja('mesita', (-0.42, -1.75, 0.93), (0.36, 0.26, 0.03), M['madera2'], bisel=0.02, suave=1); E.cilindro('pata', (-0.42, -1.75, 0.45), 0.04, 0.9, M['madera2'], suave=0)
    tel, IMG = E.telefono(M, (-0.42, -1.75, 1.33), 0.36, os.path.join(PANT, ID)); G(tel, -8, 0, 10)
    brillo = luz((-0.42, -2.1, 1.4), 0, (0.75, 1.0, 0.85), 0.35, (0.2, 0, 1.4)); brillo.location = (-0.3, -1.5, 1.45); brillo.rotation_euler = (Vector((0.1, 0.1, 1.6)) - brillo.location).to_track_quat('-Z', 'Y').to_euler()
    b = E.burbuja(M, None, 0.5, 0.3, 0.1, m='burbuja2', cola=1)
    for k in range(3): esfera(f'punto{k}', (-0.12 + 0.12 * k, -0.12, 0), (0.035, 0.02, 0.035), M['blanco'], suave=0, padre=b)
    zetas = [E.letra3d('Z', 0.2 + 0.05 * k, M['zeta'], (0, 0, -9), fondo=0.02) for k in range(3)]
    luz((-0.3, -1.2, 2.2), 20, (0.6, 0.72, 1.0), 0.8, (0.05, 0.1, 1.6))
    def f(t):
        cuerpo(t, (0.05, 0.12, 0.22), -14, (16 + 3 * math.sin(t * 2.4), 0, 14), tronco_rx=-6, z=0.02 * math.sin(t * 2.4))
        for p in piernas: G(p, -78, 0, 0)
        for l in 'ab': brazo(l, (-14, 20, 0), (-52, -30, 0))
        cara(t, cierre=1, abre=0.25 + 0.25 * math.sin(t * 2.4), ojos=(0, 0))
        for k, z in enumerate(zetas):
            v = ((t * 0.55 + k / 3) % 1); S(z, 'location', (-0.3 - 0.35 * v + 0.05 * math.sin(v * 9), -0.35, 2.35 + 0.75 * v)); S(z, 'scale', (0.2 + 0.95 * math.sin(math.pi * v),) * 3)
        v = suave((t - 1.05) / 1.45); pt = Vector((-0.42, -1.85, 1.7)); pm = Vector((0.35, -1.7, 3.0)); pf = Vector((0.92, 1.5, 3.0))
        S(b, 'location', tuple((1 - v) ** 2 * pt + 2 * v * (1 - v) * pm + v * v * pf) if t > 1.05 else (0, 0, -9)); S(b, 'scale', (mezcla(0.75, 1.0, v) * rebote((t - 1.05) / 0.3) + 0.001,) * 3); G(b, 0, 10 * math.sin(t * 8), 0)
        vib = 1.6 * math.sin(t * 70) * math.exp(-((t - 1.02) / 0.14) ** 2); G(tel, -8, vib, 10); brillo.data.energy = 14 + 26 * math.exp(-((t - 1.1) / 0.3) ** 2)
        z = suave((t - 0.75) / 1.4)
        camara(mezcla((-0.52, -3.75, 1.52), (0.1, -5.3, 1.85), z), mezcla((-0.22, -1.2, 1.5), (0.28, 0, 1.95), z), mezcla((-0.42, -1.75, 1.4), (0.1, 0, 1.8), z), 3.2)
    return f

def silla_llena():
    E.salon(M); _, giro = E.silla(M); E.reloj(M, (0.95, 1.86, 2.75), 0.62); G(bpy.data.objects['hora'], 0, 30, 0); luces('alegre'); k_c = E.clienta(M, giro); conf = E.confeti(M)
    _, co, _ = L.brazos['b']; tj, hojas = E.tijeras(M, co, (0.4, -0.08, 0.72)); tj.rotation_euler = (rad(180), 0, 0)
    def f(t):
        g = rebote(t / 0.75); S(giro, 'rotation_euler', (0, 0, mezcla(-4.6, 0.16, g) + 0.05 * math.sin(t * 4)))
        G(k_c, 3 * math.sin(t * 7), 5 * math.sin(t * 5), 0)
        salto = abs(math.sin(t * 7.5)) * 0.1 * suave((t - 0.35) / 0.2)
        cuerpo(t, (0.86, 0.15, salto), -10, (-4, 4 * math.sin(t * 7), pistas(t, [(0, -20), (0.6, 6)])))
        brazo('b', (0, 140 + 14 * math.sin(t * 15), 0), (0, 20, 0)); brazo('a', (-40, 62, 0), (-20, 55, 0))
        for h, s in hojas: G(h, 0, s * (6 + 16 * abs(math.sin(t * 16))), 0)
        cara(t, cejas_z=1.0, ojos=(-0.3, 0), abre=max(0.35, PLAN['boca'][TOMA['cuadroIni'] - 1 + int(t * FPS)]['abre']))
        for o, x, y, z0, v, w, a in conf:
            S(o, 'location', (x + 0.12 * math.sin(3 * t + a), y, z0 - v * t)); G(o, 60 * w * t / 2 + 57 * a, 40 * w * t, 57 * a)
        z = suave(t / DUR); camara(mezcla((-0.1, -5.7, 1.3), (0.3, -4.75, 1.5), z), mezcla((0.36, 0, 1.45), (0.48, 0, 1.45), z), (0.4, 0, 1.5), 5)
    return f

def lonchera_llena():
    g, tapa, _ = set_lonchera(True); G(tapa, -165, 0, 0)
    ten = vacio('tenedor', (-0.4, -0.05, 0.78), L.brazos['a'][1]); caja('t_m', (-0.4, -0.05, 0.62), (0.013, 0.008, 0.17), M['acero'], bisel=0.004, suave=0, padre=ten)
    for k in range(3): caja(f't_p{k}', (-0.424 + 0.024 * k, -0.05, 0.41), (0.006, 0.006, 0.05), M['acero'], bisel=0.002, suave=0, padre=ten)
    caja('t_b', (-0.4, -0.05, 0.455), (0.034, 0.007, 0.012), M['acero'], bisel=0.003, suave=0, padre=ten); caja('serv', (0, -0.27, 1.36), (0.17, 0.02, 0.11), M['blanco'], bisel=0.02, suave=1, padre=L.tronco)
    def f(t):
        com = suave((t - 0.75) / 0.2); masca = math.sin(t * 22) * com
        cuerpo(t, (0, 0.62, 0.2), 0, (mezcla(8, -5, com), 0, 5 * math.sin(t * 6)), tronco_rx=4, z=0.02 * abs(math.sin(t * 9)))
        brazo('a', mezcla((-52, 30, 0), (-60, 46, 0), com), mezcla((-30, 0, 0), (-95, 22, 0), com)); brazo('b', (-34, 4, 0), (-62, -46 + 6 * math.sin(t * 14), 0))
        cara(t, cejas_z=0.9, cierre=0.92 * com, ojos=(0, -0.5), abre=None if com < 0.3 else 0.18 + 0.16 * masca)
        z = suave(t / DUR); camara(mezcla((0, -2.2, 2.45), (0, -3.15, 1.95), suave(t / 0.7)), mezcla((0, -0.5, 1.1), (0, -0.1, 1.55), suave(t / 0.7)), (0, -0.35, 1.4), 6)
    return f

def cierre():
    E.salon(M); s0, _ = E.silla(M); s0.location = (-0.9, 1.0, 0); s0.rotation_euler = (0, 0, rad(28)); luces('alegre'); conf = E.confeti(M, 46, 9)
    letras = [E.letra3d(ch, 0.62, M['letras'], (0, 0, 0), fondo=0.09, bisel=0.025) for ch in 'GUÍA']; xs = (-0.66, -0.17, 0.2, 0.58); entra = 0.5
    def f(t):
        for k, o in enumerate(letras):
            v = t - entra - 0.11 * k; S(o, 'location', (xs[k], -0.35, mezcla(4.7, 2.93 + 0.035 * math.sin(t * 5 + k), rebote(v / 0.42)))); G(o, 90, 0, 6 * math.sin(t * 4 + k * 0.8))
        k = suave(t / 0.25); g2 = suave((t - 1.35) / 0.25)
        cuerpo(t, (0, 0, 0), 0, (pistas(t, [(0, 0), (0.5, -12), (1.2, -3)]), 0, pistas(t, [(0, -8), (1.2, 6), (2.0, -5), (DUR, 4)])), z=0.03 * abs(math.sin(t * 6)))
        brazo('a', mezcla((0, 138, 0), (-80, 24, 0), g2), mezcla((0, 18, 0), (-10, 0, 0), g2)); brazo('b', mezcla((0, 138, 0), (0, 42, 0), g2), mezcla((0, 18, 0), (0, -85, 0), g2))
        cara(t, cejas_z=pistas(t, [(0, 0.3), (0.5, 1.2), (1.4, 0.5), (2.2, 1.0)]), ojos=pistas(t, [(0, (0, 0)), (0.5, (0, 0.9)), (1.2, (0, 0))]))
        for o, x, y, z0, v, w, a in conf: S(o, 'location', (x + 0.12 * math.sin(3 * t + a), y, z0 + 0.5 - 0.75 * v * t)); G(o, 30 * w * t + 57 * a, 40 * w * t, 57 * a)
        z = suave(t / DUR); camara(mezcla((0.0, -5.5, 1.7), (0.0, -4.75, 1.75), z), mezcla((0, 0, 1.75), (0, 0, 1.78), z), (0, -0.3, 1.9), 5)
    return f

TOMAS = {'silla-sola': silla_sola, 'lonchera-vacia': lonchera_vacia, 'mensaje-gigante': mensaje_gigante, 'tres-mensajes': tres_mensajes,
         'paso-1': paso_1, 'paso-2': paso_2, 'paso-3': paso_3, 'noche': noche, 'silla-llena': silla_llena, 'lonchera-llena': lonchera_llena, 'cierre': cierre}

def correr(tomas):
    """Actúa y fotografía la toma pedida; la usan esta historia y las demás carpetas (../visto)."""
    pose = tomas[ID](); n = TOMA['cuadros']; energias = {}
    cuales = range(0, n, 2 if CUALES == 'pares' else 1) if CUALES in ('todos', 'pares') else [int(x) for x in CUALES.split(',')]
    hornear = sorted({j for i in cuales for j in (i - 1, i, i + 1)})
    for i in hornear:
        pose(clamp(i / FPS, 0, DUR))
        for (nombre, prop), o in tocados.items(): o.keyframe_insert(data_path=prop, frame=i + 1)
        for o in bpy.data.lights: energias[(i, o.name)] = o.energy
    os.makedirs(SALIDA, exist_ok=True)
    for i in cuales:
        ruta = os.path.join(SALIDA, f'{i:04d}.png')
        if CUALES in ('todos', 'pares') and os.path.exists(ruta): continue
        esc.frame_set(i + 1)
        for o in bpy.data.lights: o.energy = energias[(i, o.name)]
        if IMG: IMG.filepath = os.path.join(PANT, ID, f'{i:04d}.png'); IMG.reload()
        r.filepath = ruta; bpy.ops.render.render(write_still=True)
    print('listo', ID)


if __name__ == '__main__': correr(TOMAS)
