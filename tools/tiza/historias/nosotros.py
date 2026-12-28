"""«Nosotros te confirmamos»: el dueño que hace todo solo y pierde a la clienta que escribió (28 dic 2026)."""
from motor import *

def corbata(cx, cy, e): return [T([(cx - 24 * e, cy + 300 * e), (cx + 24 * e, cy + 300 * e), (cx + 14 * e, cy + 326 * e), (cx + 34 * e, cy + 410 * e), (cx, cy + 436 * e), (cx - 34 * e, cy + 410 * e), (cx - 14 * e, cy + 326 * e), (cx - 24 * e, cy + 300 * e)], ROSA, 12)]
def tijeras(x, y, a):
    r = lambda p: [(x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a)) for px, py in p]
    return [T(r([(-20, 60), (22, -80)]), BLANCO, 12), T(r([(20, 60), (-22, -80)]), BLANCO, 12), T(r(arco(-30, 84, 24)), ROSA, 11), T(r(arco(30, 84, 24)), ROSA, 11)]
def escoba(x, y): return [T([(x, y - 100), (x, y + 30)], BLANCO, 12), T([(x - 16, y + 30), (x + 16, y + 30), (x + 46, y + 100), (x - 46, y + 100), (x - 16, y + 30)], AMAR, 12)]
def celular(x, y, e=1.0, c=AZUL): return [T(caja(x - 48 * e, y - 85 * e, x + 48 * e, y + 85 * e, 16 * e), c, 12), T(arco(x, y + 62 * e, 8 * e), c, 9)]

def e_nosotros(u):
    e = 1.42 - .2 * suave(u / .35); cy = 1080 - 14 * abs(math.sin(u * 6))      # entra grande y se acomoda
    return leon(540, cy, e, 0, 1) + corbata(540, cy, e)
def e_solo(u):
    s = leon(540, 1150, 1.0, 1 if int(u * 3) % 2 else -1, -1, 1); g = u * 2.6
    p = [(540 + 400 * math.cos(g + k * 2.094), 1130 + 330 * math.sin(g + k * 2.094)) for k in range(3)]   # malabares
    return s + tijeras(*p[0], g) + escoba(*p[1]) + celular(*p[2])
def e_suena(u):
    x = 540 + 16 * math.sin(u * 45); s = [T(caja(x - 190, 800, x + 190, 1500, 50), AZUL, 15), T([(x - 60, 850), (x + 60, 850)], AZUL, 11), T(arco(x, 1080, 70, 76), BLANCO, 12), T(arco(x, 1300, 125, 110, 180, 360), BLANCO, 12), T(arco(x, 1425, 26), BLANCO, 10)]
    for sg in (-1, 1):
        for k in range(3):
            r = 60 + k * 62 + 22 * math.sin(u * 14 + k); s.append(T(arco(540 + sg * 230, 1130, r * .55, r, -62 if sg > 0 else 118, 62 if sg > 0 else 242), ROSA, 12))
    return s
def e_seva(u):
    x = 300 + 270 * suave((u - .5) / 1.6); dy = 12 * abs(math.sin(u * 9)); s = persona(x, 1080 - dy, 1.0, boca=1)
    s += celular(x + 235, 1290 - dy, .9)
    s += [T([(950, 800), (950, 1600)], AMAR, 13), T([(820, 800), (1040, 800)], AMAR, 13), T([(830, 800), (860, 890), (900, 800), (940, 890), (980, 800), (1020, 890), (1040, 800)], NAR, 12)]
    for k in range(3): s.append(T([(x - 260 - k * 34, 1180 + k * 90), (x - 200 - k * 34, 1180 + k * 90)], BLANCO, 9))
    return s
def e_mensaje(u): return telefono()
def e_fin(u):
    cy = 1010 - 16 * abs(math.sin(u * 5)); s = leon(540, cy, 1.2, 0, 1, 0) + corbata(540, cy, 1.2)
    for i in range(6):
        a = math.radians(i * 60 + u * 25); s.append(T([(540 + 390 * math.cos(a), 1010 + 390 * math.sin(a)), (540 + 440 * math.cos(a), 1010 + 440 * math.sin(a))], AMAR, 10))
    return s

ESCENAS = [
 (e_nosotros, [("“Nosotros", 240, 170, AMAR, -0.6, 0.5, 1), ("te confirmamos”", 420, 118, BLANCO, -0.1, 0.4, 1)]),
 (e_solo, [("Nosotros:", 240, 140, BLANCO, 0.3, 0.3, 1), ("yo.", 380, 200, ROSA, 0.85, 0.2, 1)]),
 (e_suena, [("Suena el celular", 250, 124, BLANCO, 0.25, 0.45, 1), ("y tienes las manos llenas", 400, 90, AMAR, 0.75, 0.6, 1)]),
 (e_seva, [("Y ella le escribió", 250, 122, BLANCO, 0.25, 0.5, 1), ("a otro salón", 400, 112, NAR, 0.8, 0.5, 1)]),
 (e_mensaje, [("Deja este listo:", 330, 132, BLANCO, 0.25, 0.45, 1), ("¡Hola! Estoy", 880, 78, BLANCO, 1.2, 0.35, 0), ("atendiendo.", 975, 78, BLANCO, 1.6, 0.35, 0), ("Te confirmo", 1090, 84, AMAR, 2.4, 0.4, 0), ("a las 6 p. m.", 1190, 84, AMAR, 2.85, 0.4, 0)]),
 (e_fin, [("¿Tú también", 240, 130, BLANCO, 0.25, 0.4, 1), ("eres “nosotros”?", 385, 128, AMAR, 0.65, 0.5, 1), ("Comenta GUÍA", 1655, 104, NAR, 1.6, 0.4, 1)]),
]
LARGOS = [2.6, 2.6, 2.8, 2.8, 5.0, 4.2]
SONIDOS = [(0, 0.02, 'pop'), (1, .85, 'pop')] + [(2, .15 + k * .85, 'timbre') for k in range(3)] + [(4, 1.15, 'pop'), (5, .5, 'pop')]
