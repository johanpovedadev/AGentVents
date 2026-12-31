# Toma de prueba de Lion con la receta nano-code2video (NVlabs/nanolize): una tabla SHOTS manda cámara y gesto.
import bpy, math, os, sys, random
from mathutils import Vector
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(D))
from lionModelo import materiales, construir_lion, caja, cilindro, esfera, mat, srgb
W, H, FPS, DUR, MUESTRAS, TRAJE = 540, 960, 24, 7, 10, '22356e'  # TRAJE: el color del traje, se cambia en una frase
N = int(round(DUR * FPS)); rad, TAU = math.radians, 2 * math.pi
SHOTS = [  # (t0, t1, cámara de, cámara a, mira de, mira a, lente, gesto)
    (0.0, 2.4, (0, -6.2, 1.2), (0, -4.3, 1.55), (0, 0, 1.3), (0, 0, 1.45), 40, 'saludo'),
    (2.4, 4.6, (-1.0, -3.3, 2.0), (-0.5, -3.05, 1.95), (0, 0, 1.82), (0, 0, 1.8), 50, 'hablar'),
    (4.6, 7.0, (1.5, -3.1, 0.55), (0.9, -3.5, 0.8), (0, 0, 1.55), (0, 0, 1.5), 32, 'celebrar'),
]
POSES = {  # (hombro xyz, codo xyz, vaivén en grados, eje del vaivén): los mismos ángulos de services/video/lion3d.js
    'saludo': ((0, 100, 0), (0, 70, 0), 24, 'codo'), 'cintura': ((0, 42, 0), (0, -85, 0), 0, 'codo'),
    'explicar': ((-38, 28, 0), (-58, 0, 0), 6, 'hombro'), 'celebrar': ((0, 150, 0), (0, 22, 0), 10, 'hombro')}
BRAZOS = {'saludo': ('saludo', 'cintura'), 'hablar': ('explicar', 'explicar'), 'celebrar': ('celebrar', 'celebrar')}
ease = lambda x: x * x * (3 - 2 * x)
lerp = lambda a, b, k: Vector(a).lerp(Vector(b), k)
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc.render.engine, sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'CYCLES', 'CPU', MUESTRAS, True
sc.render.resolution_x, sc.render.resolution_y, sc.render.fps, sc.frame_start, sc.frame_end = W, H, FPS, 1, N
sc.render.filepath = D + '/build/f'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy'
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.025, 0.06, 1)
M = materiales(); M['traje'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb(TRAJE), 1)
L = construir_lion(M)
cilindro('tarima', (0, 0, -0.1), 1.3, 0.2, M['madera'], suave=0)
cilindro('aro', (0, 0, -0.005), 1.33, 0.02, mat('aro', 'ffb040', 0.3, emis='ff9a30', fuerza=6), suave=0)
caja('fondo', (0, 4, 2), (8, 0.05, 6), mat('fondo', '3a1f4a', 0.9), bisel=0, suave=0)
for i in range(9): esfera(f'globo{i}', (-3.2 + 0.8 * i, 3.8, 0.9 + 1.6 * abs(math.sin(i * 1.7))), (0.28,) * 3,
                          mat(f'g{i}', ('ff7a3c', 'ffd24a', '4ad1ff')[i % 3], 0.4, emis=('ff7a3c', 'ffd24a', '4ad1ff')[i % 3], fuerza=1.5))
def luz(loc, e, c, t, mira=(0, 0, 1.6)):
    bpy.ops.object.light_add(type='AREA', location=loc); l = bpy.context.object
    l.data.energy, l.data.color, l.data.size = e, c, t; l.rotation_euler = (Vector(mira) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
for a in (((-2.4, -2.8, 3.3), 1000, (1, .88, .75), 2), ((2.5, -2.2, 1.8), 380, (.7, .8, 1), 2.5), ((0.3, 2, 3.5), 900, (1, .6, .35), 1.2)): luz(*a)
r = random.Random(7); CONF = []
for i in range(48):
    m = mat(f'c{i}', ('ff5a5a', 'ffd24a', '4ad1ff', '7cff6b', 'ffffff')[i % 5], 0.4, emis=('ff5a5a', 'ffd24a', '4ad1ff', '7cff6b', 'ffffff')[i % 5], fuerza=2)
    o = caja(f'conf{i}', (0, 0, -9), (0.035, 0.005, 0.02), m, bisel=0, suave=0)
    CONF.append((o, r.uniform(-1.4, 1.4), r.uniform(-1.6, 0.4), r.uniform(3.2, 4.6), r.uniform(0.8, 1.6), r.uniform(0, TAU)))
bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam; cam.data.dof.use_dof = True; cam.data.dof.aperture_fstop = 2.8
def tomar(t):
    s = next(x for x in SHOTS if x[0] <= t < x[1] or x is SHOTS[-1]); k = ease(min(1, (t - s[0]) / (s[1] - s[0]))); g = s[7]
    p, m = lerp(s[2], s[3], k), lerp(s[4], s[5], k)
    return s, g, p, m, t - s[0]
def clave(o, prop, f, v): setattr(o, prop, v); o.keyframe_insert(prop, frame=f)
TR0 = L.tronco.location.z; PB = [(p, p.scale.copy(), p.location.z) for p in L.parpados]
for f in range(1, N + 1):
    t = (f - 1) / FPS; s, g, p, m, u = tomar(t)
    clave(cam, 'location', f, p); clave(cam, 'rotation_euler', f, (m - p).to_track_quat('-Z', 'Y').to_euler())
    cam.data.lens = s[6]; cam.data.keyframe_insert('lens', frame=f)
    cam.data.dof.focus_distance = (m - p).length; cam.data.dof.keyframe_insert('focus_distance', frame=f)
    for lado, esp in (('a', 1), ('b', -1)):
        hm, cm, v, eje = POSES[BRAZOS[g][lado == 'b']]; w = v * math.sin(TAU * 2.6 * t); h, c, _ = L.brazos[lado]
        for o, ang in ((h, hm), (c, cm)):
            ang = (ang[0], ang[1] + w * (eje == ('hombro' if o is h else 'codo')), ang[2])
            clave(o, 'rotation_euler', f, (rad(ang[0]), rad(ang[1] * esp), rad(ang[2] * esp)))
    a = max(0, math.sin(TAU * 3 * t)) if g in ('hablar', 'saludo') else (0.8 if g == 'celebrar' else 0)
    clave(L.boca, 'scale', f, (0.1 + 0.012 * a, 0.035, 0.012 + 0.07 * a))
    pk = 1 if f % 60 in (1, 2, 3) else 0
    for o, sb, z0 in PB: clave(o, 'scale', f, (sb.x, sb.y, sb.z + 0.1 * pk)); clave(o, 'location', f, (o.location.x, o.location.y, z0 - 0.09 * pk))
    clave(L.cuello, 'rotation_euler', f, (rad(4 * math.sin(TAU * 0.8 * t)), 0, rad(8 * math.sin(TAU * 0.5 * t) if g == 'hablar' else 0)))
    for c in L.cejas: clave(c, 'location', f, (0, 0, 0.035 * (g != 'reposo') * abs(math.sin(TAU * 0.7 * t))))
    clave(L.raiz, 'location', f, (0, 0, 0.22 * abs(math.sin(TAU * 1.1 * u)) if g == 'celebrar' else 0))
    clave(L.tronco, 'location', f, (0, 0, TR0 + 0.012 * math.sin(3.2 * t)))
    for o, x, y, z0, vel, fase in CONF:
        q = t - 4.6; clave(o, 'location', f, (x + 0.15 * math.sin(3 * q + fase), y, z0 - vel * q) if q > 0 else (0, 0, -9))
        clave(o, 'rotation_euler', f, (fase + 4 * t, fase * 2 + 3 * t, 0))
bpy.ops.render.render(animation=True)
