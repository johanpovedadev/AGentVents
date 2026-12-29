"""Piezas que comparten los videos educativos en tiza (28 dic 2026): globo de chat, doble check, luna, reloj y el cierre."""
from motor import *

def globo(x, y, w, h, c=BLANCO, mio=False):
    """Globo de chat con su colita."""
    s = [T(caja(x, y, x + w, y + h, 34), c, 10)]
    s.append(T([(x + w - 40, y + h), (x + w + 18, y + h + 34), (x + w - 90, y + h)], c, 10) if mio else T([(x + 40, y + h), (x - 18, y + h + 34), (x + 90, y + h)], c, 10))
    return s
def checks(x, y, c=(150, 150, 150), e=1.0):
    return [T([(x, y), (x + 14 * e, y + 16 * e), (x + 42 * e, y - 18 * e)], c, 9), T([(x + 24 * e, y), (x + 38 * e, y + 16 * e), (x + 66 * e, y - 18 * e)], c, 9)]
def luna(x, y, r=90): return [T(arco(x, y, r, a=60, b=300), AMAR, 11), T(arco(x + r * .45, y - r * .1, r * .8, a=110, b=250), AMAR, 9)]
def reloj(cx, cy, r, minutos, horas):
    mano = lambda ang, l: [(cx, cy), (cx + l * math.sin(math.radians(ang)), cy - l * math.cos(math.radians(ang)))]
    return [T(arco(cx, cy, r), BLANCO, 13), T(mano(minutos * 6, r * .78), ROSA, 13), T(mano(horas * 30 + minutos / 2, r * .5), BLANCO, 15), T(arco(cx, cy, 12), BLANCO, 10)]
def fin(u):
    s = leon(540, 1010 - 16 * abs(math.sin(u * 5)), 1.2, 0, 1, 0)
    for i in range(6):
        a = math.radians(i * 60 + u * 25); s.append(T([(540 + 390 * math.cos(a), 1010 + 390 * math.sin(a)), (540 + 440 * math.cos(a), 1010 + 440 * math.sin(a))], AMAR, 10))
    return s
# Cierre de todos los videos desde el 29 dic 2026 (Johan): que nos sigan para aprender más y que comenten CITAS.
TEXTO_FIN = [("Síguenos", 250, 170, AMAR, 0.3, 0.4, 1), ("para aprender más", 410, 110, BLANCO, 0.7, 0.5, 1), ("Comenta CITAS", 1655, 110, NAR, 1.3, 0.4, 1)]
