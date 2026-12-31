"""Tomas de "¿Cuántos dejaste en visto?": tres escenas completas en 3D y a Lion recortado para las escenas en 2D.

    python tomas_visto.py <plan.json> <pantallas> <salida> <toma> [cuadros|todos] [muestras] [ancho]

En fácil: el gancho, el problema y el final feliz son teatrino 3D; en las demás solo se le toma foto a Lion sin fondo,
y escenas2d.py lo pega sobre dibujos planos. Así es el mismo Lion en todo el video y cuesta mucho menos.
En técnico: reusa el motor de ../historia/tomas.py (luces, cara, cámara, horneado); los recortes salen con alfa
(film_transparent). Truco para recordarlo: "3D para sentir, 2D para enseñar".
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'historia'))
import random
from tomas import *  # noqa: F401,F403  (deja la escena vacía con Lion parado y listo)

AZUL = E.mat('chulos', '2f9bff', 0.3, emis='2f9bff', fuerza=0.9); CHECK = E.mat('check', 'ffffff', 0.3, emis='ffffff', fuerza=0.6)
TEXTOS = ('¿Hola?', '¿Tienes cupo?', '¿Mañana?', '¿Sigues ahí?', '¿Abres hoy?', '¿Me agendas?', '¿El sábado?', '¿A qué hora?', 'Holaaa', '¿Estás?', '¿Puedo ir hoy?', '¿Hay cita?')


def chulo(puntos, padre):
    o = tubo('chulo', puntos, 0.013, AZUL, padre)
    for q in o.data.splines[0].bezier_points: q.handle_left_type = q.handle_right_type = 'VECTOR'


def chat(texto, m='burbuja', tam=0.135, visto=True):
    """Un chat sin contestar: burbuja con su pregunta y los dos chulos azules."""
    an = max(0.62, 0.32 + 0.078 * len(texto)); g = E.burbuja(M, None, an, 0.36, 0.1, m=m, cola=-1)
    E.letra3d(texto, tam, M['tinta'], (0, -0.122, 0.035), fondo=0.006, bisel=0, padre=g)
    if visto:
        for k in (0, 1): chulo([(an / 2 - 0.2 + 0.05 * k, -0.125, -0.1), (an / 2 - 0.175 + 0.05 * k, -0.125, -0.13), (an / 2 - 0.12 + 0.05 * k, -0.125, -0.065)], g)
    return g


def monton(filas, semilla=3):
    """Posiciones de un arrume de chats delante de Lion: de abajo hacia arriba, cada fila más angosta."""
    r = random.Random(semilla); p = []
    for j, n in enumerate(filas):
        for i in range(n): p.append(((i - (n - 1) / 2) * 0.74 + (0.14 if j % 2 else -0.1) + r.uniform(-0.05, 0.05), -0.78 + 0.055 * j + r.uniform(-0.05, 0.05), 0.19 + 0.29 * j, r.uniform(-13, 13), r.uniform(-14, 14)))
    return p


def cae(g, t, t0, x, y, z, ry, rz, alto=3.6, dura=0.36):
    v = (t - t0) / dura
    if v < 0: S(g, 'location', (x, y, 9)); return
    d = t - t0 - dura; q = clamp(v)
    S(g, 'location', (x, y, z + alto * (1 - q * q) + (0.07 * math.exp(-7 * d) * abs(math.sin(16 * d)) if d > 0 else 0))); G(g, 0, ry + (1 - q) * 50 * (1 if rz > 0 else -1) + (5 * math.exp(-5 * d) * math.sin(20 * d) if d > 0 else 0), rz)


def enterrado():
    """Gancho: llueven chats en visto y tapan a Lion hasta el cuello."""
    E.salon(M); luces('alegre'); pos = monton((4, 4, 4, 3)); r = random.Random(1)
    lados = [(-0.95, -0.1, 0.2, 8, 20), (0.95, -0.1, 0.2, -8, -20), (-0.9, -0.15, 0.5, -6, 14), (0.92, -0.15, 0.5, 9, -14), (-0.84, -0.2, 0.8, 7, 12), (0.84, -0.2, 0.8, -7, -10)]
    todos = pos + lados; orden = sorted(range(len(todos)), key=lambda k: todos[k][2] + r.uniform(-0.12, 0.12)); gs = []
    for n, k in enumerate(orden): gs.append((chat(TEXTOS[n % len(TEXTOS)], m='burbuja' if n % 4 else 'burbuja2'), -0.5 + 1.95 * n / len(orden), todos[k]))
    sombrero = chat('¿Hola?')
    def f(t):
        golpe = 1.72; d = t - golpe
        cuerpo(t, (0, 0, 0), 0, pistas(t, [(0, (-12, 0, 0)), (0.4, (-6, 0, -14)), (0.9, (-8, 0, 14)), (1.4, (-14, 0, 0)), (golpe, (-14, 0, 0)), (golpe + 0.12, (12, 5, 0)), (DUR, (4, 6, 0))]))
        for l in 'ab': brazo(l, (0, 128 + 14 * math.sin(t * 14 + (l == 'a')), 0), (0, 26, 0))
        cara(t, cejas_z=1.2, triste=1 if d > 0 else 0.3, ojos=pistas(t, [(0, (0, 0.9)), (0.4, (-0.8, 0.5)), (0.9, (0.8, 0.5)), (1.4, (0, 1)), (golpe + 0.2, (0, 0))]), abre=None, asombro=0.9 if d < 0 else 0.3)
        for g, t0, p in gs: cae(g, t, t0, *p)
        cae(sombrero, t, golpe - 0.36, 0.06, -0.05, 2.62, 7, 6)
        tb = tiembla(t, golpe, 0.05); z = suave(t / DUR)
        camara((mezcla(-0.25, 0.1, z), mezcla(-4.35, -4.0, z), mezcla(1.5, 1.85, z) + tb), mezcla((0, 0, 1.86), (0, 0, 2.08), z), (0, -0.4, 1.7), 5, rueda=mezcla(-4, 2, z))
    return f


def perdidos():
    """El problema: Lion sale de debajo del arrume, mira a lado y lado y siguen cayendo."""
    E.salon(M); luces('triste'); luz((0, -3.4, 3.0), 150, (1, 0.93, 0.85), 1.2, (0, 0, 1.6)); pos = monton((4, 4, 4, 4, 3)); gs = [(chat(TEXTOS[(n * 5) % len(TEXTOS)], m='burbuja' if n % 4 else 'burbuja2'), p) for n, p in enumerate(pos)]
    lados = [(-0.95, -0.1, 0.2, 8, 20), (0.95, -0.1, 0.2, -8, -20), (-0.9, -0.15, 0.55, -6, 14), (0.92, -0.15, 0.55, 9, -14), (-0.86, -0.2, 0.9, 7, 12), (0.86, -0.2, 0.9, -7, -10)]
    for n, p in enumerate(lados): gs.append((chat(TEXTOS[(n * 7 + 2) % len(TEXTOS)]), p))
    vuelan = [(chat(TEXTOS[(n * 3 + 1) % len(TEXTOS)]), a) for n, a in enumerate((-70, -38, -12, 14, 40, 72))]; tarde = [(chat(TEXTOS[(n * 4 + 3) % len(TEXTOS)]), t0, p) for n, (t0, p) in enumerate(((1.05, (-0.72, -0.5, 1.6, 12, 12)), (1.4, (0.74, -0.5, 1.62, -10, -12)), (1.8, (0.02, -0.68, 1.5, 5, 4))))]
    gorro = chat('¿Hola?')
    def f(t):
        sale = rebote((t - 0.18) / 0.5); alto = mezcla(-1.0, 0, sale)
        cab = pistas(t, [(0, (0, 0, 0)), (0.7, (0, 0, 0)), (1.0, (2, 0, -32)), (1.45, (2, 0, -32)), (1.8, (2, 0, 30)), (2.2, (2, 0, 30)), (2.5, (6, 0, 0))])
        cuerpo(t, (0, 0.08, alto), 0, cab)
        for l in 'ab': brazo(l, (0, 118 + 8 * math.sin(t * 7), 0), (0, 40, 0))
        cara(t, triste=1, cejas_z=0.8, ojos=pistas(t, [(0, (0, 0.6)), (0.8, (0, 0)), (1.0, (-0.9, -0.5)), (1.45, (-0.9, -0.5)), (1.8, (0.9, -0.5)), (2.3, (0, 0))]))
        S(gorro, 'location', (0.05, -0.02, 2.62 + alto + 0.05 * math.exp(-4 * max(0, t - 0.7)) * abs(math.sin(14 * t)))); G(gorro, 0, 6 + 3 * math.sin(t * 6) - cab[2] * 0.1, 5)
        for n, (g, p) in enumerate(gs): S(g, 'location', (p[0], p[1], p[2] + 0.05 * math.sin(26 * t + n) * math.exp(-((t - 0.25) / 0.2) ** 2))); G(g, 0, p[3], p[4])
        for g, a in vuelan:
            w = t - 0.2; q = rad(a); x0 = 0.85 * math.sin(q)
            S(g, 'location', (x0, -0.45, 1.72 + 0.3 * math.cos(q)) if w < 0 else (x0 + 2.6 * math.sin(q) * w, -0.45 - 0.7 * w, 1.72 + 0.3 * math.cos(q) + 3.6 * math.cos(q * 0.6) * w - 5.2 * w * w)); G(g, 0, a * 0.2 + 260 * max(0, w) * (1 if a > 0 else -1), 0)
        for g, t0, p in tarde: cae(g, t, t0, *p)
        z = suave(t / DUR); camara(mezcla((0.35, -4.4, 1.7), (-0.15, -3.55, 1.95), z), mezcla((0, 0, 1.75), (0, 0, 1.82), z), (0, -0.35, 1.9), 5, rueda=mezcla(4, -2, z))
    return f


def citas():
    """Final feliz: cada chat contestado cae en la caja de citas."""
    E.salon(M); luces('alegre'); caja('meson', (0, -0.55, 0.92), (1.3, 0.42, 0.06), M['madera2'], bisel=0.03, suave=1); caja('meson_f', (0, -0.5, 0.42), (1.2, 0.3, 0.46), M['zocalo'], bisel=0.01, suave=0)
    cj = vacio('caja_citas', (0, -0.62, 0.98))
    for s in (-1, 1):
        caja(f'c_l{s}', (0.6 * s, -0.62, 1.16), (0.03, 0.26, 0.18), M['lonchera'], bisel=0.02, suave=1, padre=cj); caja(f'c_f{s}', (0, -0.62 + 0.25 * s, 1.16), (0.62, 0.03, 0.18), M['lonchera'], bisel=0.02, suave=1, padre=cj)
    E.letra3d('CITAS', 0.24, M['letras'], (0, -0.92, 1.16), fondo=0.03, bisel=0.012, padre=cj)
    gs = [(chat(x, m='burbuja2', visto=False), 0.12 + 0.4 * k, ((-0.36, 0.36, 0.0)[k], (-0.6, -0.56, -0.66)[k], (1.42, 1.44, 1.7)[k], (-9, 8, -3)[k], (6, -6, 2)[k])) for k, x in enumerate(('Jue 1:00', 'Vie 3:00', 'Sáb 10:00'))]
    conf = E.confeti(M, 50, 6)
    def f(t):
        fin = t - 1.3; k = suave(fin / 0.18); golpes = sum(0.05 * math.exp(-9 * (t - t0 - 0.36)) * math.cos(30 * (t - t0 - 0.36)) for _, t0, _ in gs if t > t0 + 0.36)
        S(cj, 'scale', (1 + golpes, 1, 1 - golpes)); cuerpo(t, (0, 0.42, 0.34 + 0.1 * k * abs(math.sin(fin * 8))), 0, (pistas(t, [(0, -14), (0.45, 8), (0.55, -10), (0.85, 8), (0.95, -10), (1.25, 8), (1.45, -4)]), 0, 5 * math.sin(t * 5)))
        for l in 'ab': brazo(l, mezcla((-46, 20, 0), (0, 142 + 8 * math.sin(t * 13), 0), k), mezcla((-40, 0, 0), (0, 18, 0), k))
        cara(t, cejas_z=0.5 + 0.7 * k, ojos=pistas(t, [(0, (0, 0.8)), (0.45, (0, -0.8)), (0.6, (0, 0.8)), (0.85, (0, -0.8)), (1.0, (0, 0.8)), (1.25, (0, -0.8)), (1.45, (0, 0))]), abre=None if k < 0.3 else max(0.4, PLAN['boca'][min(TOMA['cuadroIni'] - 1 + int(t * FPS), PLAN['cuadros'] - 1)]['abre']))
        for g, t0, p in gs: cae(g, t, t0, *p, alto=2.4)
        for o, x, y, z0, v, w, a in conf: S(o, 'location', (0.75 * x * (1 + fin), 0.2 + y * 0.3, 1.4 + (2.4 + 0.45 * z0) * fin - 3.2 * fin * fin) if fin > 0 else (0, 0, -9)); G(o, 60 * w * t, 40 * w * t, 57 * a)
        z = suave(t / DUR); camara(mezcla((0.4, -3.7, 2.1), (-0.05, -4.2, 1.95), z), mezcla((0, -0.3, 1.65), (0, -0.1, 1.8), z), (0, -0.4, 1.6), 6, rueda=mezcla(3, -1, z))
    return f


# ---------------- Lion recortado (sin fondo) ----------------
def recorte(actua, noche=False):
    def arma():
        r.film_transparent = True; r.image_settings.color_mode = 'RGBA'
        if noche: ambiente((0.35, 0.45, 0.9), 0.5); luz((-2.2, -2.6, 3.2), 260, (0.6, 0.72, 1.0), 1.6, (0, 0, 1.6)); luz((2.2, 1.0, 3.0), 200, (0.5, 0.6, 1.0), 1.0, (0, 0, 1.8)); luz((1.8, -2.4, 1.6), 90, (1.0, 0.8, 0.6), 1.2, (0, 0, 1.7))
        else: luces('alegre')
        def f(t): camara((0, -7.2, 1.75), (0, 0, 1.52), (0, -0.35, 1.8), 11, lente=78); actua(t)
        return f
    return arma


def a_mantener(t):  # señala el celular, que está a su lado
    e = rebote((t - 0.05) / 0.4); p = suave((t - 0.7) / 0.15)
    cuerpo(t, (0, 0, mezcla(-1.2, 0, e)), 10, (pistas(t, [(0, 0), (0.7, -6), (0.95, 5), (DUR, -2)]), 0, pistas(t, [(0, 0), (0.7, 0), (1.0, 20), (1.7, 20), (2.1, 0)])))
    brazo('b', mezcla((0, 60, 0), (-22, 132 + 5 * math.sin(t * 9), 0), p), mezcla((0, 60, 0), (0, 10, 0), p)); brazo('a', (0, 42, 0), (0, -85, 0))
    cara(t, cejas_z=0.4 + 0.7 * p, ojos=pistas(t, [(0, (0, 0)), (0.7, (0, 0)), (0.95, (0.9, 0.6)), (1.7, (0.9, 0.6)), (2.1, (0, 0))]))


def a_lista(t):  # explica con las dos manos y remata con la ceja arriba
    k = suave((t - 1.45) / 0.15)
    cuerpo(t, (0, 0, 0.05 * k * abs(math.sin((t - 1.45) * 9))), 8, (pistas(t, [(0, -4), (0.6, 5), (1.4, 0), (1.6, -9)]), 5 * math.sin(t * 4), pistas(t, [(0, 14), (0.8, 2), (1.5, 18)])))
    for l, d in (('a', 0), ('b', 1.4)): brazo(l, mezcla((-38 + 8 * math.sin(t * 8 + d), 28, 0), (0, 138, 0) if l == 'b' else (0, 42, 0), k), mezcla((-58, 0, 0), (0, 14, 0) if l == 'b' else (0, -85, 0), k))
    cara(t, cejas_z=0.3 + 1.0 * k, ojos=pistas(t, [(0, (0.8, 0.5)), (0.8, (0, 0)), (1.5, (0.8, 0.6))]))


def a_filtro(t):  # se asombra: de un montón de chats quedan tres
    k = suave((t - 1.2) / 0.12)
    cuerpo(t, (0, 0, 0.12 * math.exp(-5 * max(0, t - 1.2)) * k), 14, (pistas(t, [(0, 4), (1.1, 4), (1.3, -12), (1.9, -3)]), 0, pistas(t, [(0, 22), (1.6, 22), (2.0, 4)])))
    brazo('a', mezcla((-50, -25, 0), (0, 128, 0), k), mezcla((-120, 0, 0), (0, 24, 0), k)); brazo('b', mezcla((0, 14, 0), (0, 128, 0), k), mezcla((-18, 0, 0), (0, 24, 0), k))
    cara(t, cejas_z=0.3 + 1.1 * k, ojos=pistas(t, [(0, (0.9, 0.7)), (1.6, (0.9, 0.7)), (2.0, (0, 0))]), asombro=0.55 * k * (t < 1.9))


def a_contestas(t):  # tres toques, uno por chat, y celebra
    k = suave((t - 1.65) / 0.15); toca = sum(math.exp(-((t - a) / 0.09) ** 2) for a in (0.5, 0.9, 1.3))
    cuerpo(t, (0, 0, 0.1 * k * abs(math.sin((t - 1.65) * 9))), 12, (6 * toca - 6 * k, 0, mezcla(24, 2, k)))
    brazo('b', mezcla((-62 - 16 * toca, 40, 0), (0, 142, 0), k), mezcla((-34 + 20 * toca, 0, 0), (0, 20, 0), k)); brazo('a', mezcla((0, 42, 0), (0, 142, 0), k), mezcla((0, -85, 0), (0, 20, 0), k))
    cara(t, cejas_z=0.5 + 0.7 * k, ojos=pistas(t, [(0, (0.9, 0.5)), (1.6, (0.9, 0.2)), (1.8, (0, 0))]))


def a_agente(t):  # duerme tranquilo
    cuerpo(t, (0, 0, 0), 6, (14 + 4 * math.sin(t * 2.6), 0, 12), z=0.025 * math.sin(t * 2.6))
    for l in 'ab': brazo(l, (-10, 14, 0), (-22, 0, 0))
    cara(t, cierre=1, abre=0.2 + 0.2 * math.sin(t * 2.6))


def a_cierre(t):  # saluda, señala las letras y luego los comentarios (abajo)
    g1, g2 = suave((t - 0.45) / 0.15), suave((t - 1.35) / 0.2)
    cuerpo(t, (0, 0, 0.03 * abs(math.sin(t * 6))), 0, (pistas(t, [(0, 0), (0.6, -10), (1.3, -8), (1.6, 3)]), 0, pistas(t, [(0, -8), (1.0, 6), (2.0, -5), (DUR, 5)])))
    brazo('a', mezcla((0, 100, 0), mezcla((0, 140, 0), (-70, 22, 0), g2), g1), mezcla((0, 70 + 24 * math.sin(t * 16), 0), mezcla((0, 16, 0), (-8, 0, 0), g2), g1)); brazo('b', mezcla((0, 42, 0), mezcla((0, 140, 0), (0, 42, 0), g2), g1), mezcla((0, -85, 0), mezcla((0, 16, 0), (0, -85, 0), g2), g1))
    cara(t, cejas_z=pistas(t, [(0, 0.4), (0.6, 1.2), (1.5, 0.5), (2.6, 1.1)]), ojos=pistas(t, [(0, (0, 0)), (0.6, (0, 0.9)), (1.2, (0, 0.9)), (1.5, (0, 0))]))


ESCENAS = {'enterrado': enterrado, 'perdidos': perdidos, 'citas': citas, 'mantener': recorte(a_mantener), 'lista': recorte(a_lista),
           'filtro': recorte(a_filtro), 'contestas': recorte(a_contestas), 'agente': recorte(a_agente, True), 'cierre': recorte(a_cierre)}

if __name__ == '__main__': correr(ESCENAS)
