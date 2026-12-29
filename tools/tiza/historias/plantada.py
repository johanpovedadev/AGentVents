"""«¿Otra vez plantada?»: el mensaje del día antes, y los otros dos van con CITAS (28 dic 2026)."""
from motor import *

def maceta(x, y): return [T([(x - 170, y), (x + 170, y), (x + 158, y + 60), (x - 158, y + 60), (x - 170, y)], NAR, 13), T([(x - 140, y + 60), (x - 105, y + 290), (x + 105, y + 290), (x + 140, y + 60)], NAR, 13)]
def lion_flor(u, crece, boca, susto):
    """Lion plantado como una flor: la melena son los pétalos."""
    b = 26 * math.sin(u * 4); cy = 1400 - 400 * crece; e = .55 + .4 * crece; cabeza = leon(540 + b, cy, e, 0, boca, susto)[:-4]
    tallo = curva([(540, 1450), (540 - b, 1450 - (1450 - cy) * .4), (540 + b, cy + 215 * e)])
    s = cabeza + maceta(540, 1450) + [T(tallo, AZUL, 14)]
    for sg in (-1, 1):
        k = crece; y = 1420 - 60 * crece; s.append(T(curva([(540, y), (540 + sg * 90 * k, y - 80 * k), (540 + sg * 190 * k, y - 50 * k), (540 + sg * 95 * k, y - 8), (540, y)]), AZUL, 11))
    return s
def e_plantada(u): return lion_flor(u, .55 + .45 * suave(u / .7), -1, 1)
def e_visto(u):
    p = 1 + .09 * math.sin(u * 9); cx, cy = 540, 1130
    q = curva([(cx - 95 * p, cy - 130 * p), (cx - 40 * p, cy - 215 * p), (cx + 70 * p, cy - 205 * p), (cx + 105 * p, cy - 110 * p), (cx + 20 * p, cy - 10 * p), (cx, cy + 80 * p)])
    return [T(caja(200, 690, 880, 1730, 70), BLANCO, 14), T([(460, 745), (620, 745)], BLANCO, 11), T(q, ROSA, 26), T(arco(cx, cy + 165 * p, 16 * p), ROSA, 24),
            T([(640, 1560), (668, 1590), (730, 1520)], AZUL, 14), T([(690, 1560), (718, 1590), (780, 1520)], AZUL, 14)]
def e_mensaje(u): return telefono()
def e_escoge(u):
    a = 1 + .1 * max(0, math.sin(u * 5)); b = 1 + .1 * max(0, -math.sin(u * 5)); y = 1150
    s = [T(arco(300, y, 185 * a), AMAR, 14), T([(215, y + 5), (280, y + 75), (395, y - 80)], AMAR, 22), T(arco(780, y, 185 * b), AZUL, 14),
         T(arco(780, y, 90, a=-60 + u * 90, b=210 + u * 90), AZUL, 18)]
    g = math.radians(210 + u * 90); x0, y0 = 780 + 90 * math.cos(g), y + 90 * math.sin(g)
    f = lambda d, l: (x0 + l * math.cos(g + d), y0 + l * math.sin(g + d)); s.append(T([f(math.radians(-60), 48), (x0, y0), f(math.radians(-150), 48)], AZUL, 18))
    return s
def e_tres(u):
    s = []
    for k, c in enumerate((ROSA, AMAR, NAR)):
        y = 720 + k * 330; d = 14 * math.sin(u * 5 + k * 1.6); s += [T(caja(210 + d, y, 870 + d, y + 230, 46), c, 13), T([(230 + d, y + 200), (190 + d, y + 262), (290 + d, y + 230)], c, 12)]
    return s + [T([(905, 1165), (940, 1205), (1020, 1095)], BLANCO, 18)]
def e_fin(u): return lion_flor(u * 1.4, 1, 1, 0)

ESCENAS = [
 (e_plantada, [("¿Otra vez", 220, 150, BLANCO, -0.6, 0.5, 1), ("plantada?", 370, 190, ROSA, -0.1, 0.4, 1)]),
 (e_visto, [("Preguntaste", 240, 130, BLANCO, 0.25, 0.4, 1), ("“¿sí vienes?”", 380, 160, ROSA, 0.65, 0.5, 1)]),
 (e_mensaje, [("El día antes,", 240, 130, BLANCO, 0.25, 0.4, 1), ("manda este:", 380, 140, AMAR, 0.65, 0.4, 1), ("Mañana te espero", 858, 74, BLANCO, 1.5, 0.5, 0), ("a las 3:00 p. m.", 945, 74, BLANCO, 2.05, 0.5, 0), ("¿Te la dejo lista", 1055, 78, AMAR, 2.9, 0.45, 0), ("o prefieres", 1142, 78, AMAR, 3.4, 0.35, 0), ("cambiarla?", 1229, 78, AMAR, 3.8, 0.35, 0)]),
 (e_escoge, [("Ya no es “sí o no”:", 240, 118, BLANCO, 0.25, 0.5, 1), ("es cuál prefiere", 390, 132, AMAR, 0.85, 0.5, 1), ("Lista", 1400, 110, AMAR, 0.5, 0.25, 'i'), ("Cambiarla", 1400, 100, AZUL, 0.75, 0.3, 'd')]),
 (e_tres, [("Son 3 mensajes", 240, 136, BLANCO, 0.25, 0.45, 1), ("y ya tienes uno", 385, 120, AMAR, 0.75, 0.45, 1), ("Al agendar", 775, 104, ROSA, 0.6, 0.3, 1), ("El día antes", 1105, 104, AMAR, 0.9, 0.3, 1), ("Si no llegó", 1435, 104, NAR, 1.2, 0.3, 1)]),
 (e_fin, [("Te mando los otros dos", 240, 104, BLANCO, 0.25, 0.6, 1), ("Comenta CITAS", 380, 140, NAR, 1.0, 0.45, 1), ("Síguenos para aprender más", 1775, 84, AMAR, 2.0, 0.6, 1)]),
]
LARGOS = [2.6, 2.6, 5.8, 3.0, 3.2, 5.0]
SONIDOS = [(0, 0.02, 'pop'), (1, .65, 'pop'), (2, 1.45, 'pop'), (3, .5, 'tic'), (3, .75, 'tic'), (4, .6, 'pop'), (4, .9, 'pop'), (4, 1.2, 'pop'), (5, 1.0, 'pop')]
