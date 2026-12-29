"""Pega las citas y te quedas sin aire: 10 minutos libres entre cita y cita para contestar (29 dic 2026)."""
from historias._comun import *

def agenda(u, hueco=0.0, entra=False):
    s = [T(caja(170, 660, 910, 1620, 40), BLANCO, 13)]
    y = 720
    for k, h in enumerate(('9:00', '10:00', '11:00', '12:00')):
        dx = 700 * (1 - suave((u + .5 - k * .3) / .4)) if entra else 0
        s.append(T(caja(260 + dx, y, 860 + dx, y + 160, 24), [ROSA, AMAR, AZUL, NAR][k], 10)); y += 160 + 70 * hueco
        if hueco and k < 3: s.append(T([(300, y - 35 * hueco), (820, y - 35 * hueco)], (120, 200, 140), 6))
    return s
def e_pegadas(u):
    s = agenda(u, entra=True)
    x = 540 + 10 * math.sin(u * 40); s += [T(caja(x - 50, 1660, x + 50, 1840, 20), AZUL, 11)]
    for sg in (-1, 1): s.append(T(arco(x, 1750, 90 + 15 * math.sin(u * 9), 90 + 15 * math.sin(u * 9), -40 if sg > 0 else 140, 40 if sg > 0 else 220), AZUL, 9))
    return s
def e_corre(u):
    x = 200 + (u * 380) % 700; s = leon(x, 1120 - 40 * abs(math.sin(u * 10)), .85, 1, -1, 1)
    for k in range(3): s.append(T([(x - 260 - k * 40, 1100 + k * 80), (x - 200 - k * 40, 1100 + k * 80)], BLANCO, 9))
    return s
def e_hueco(u): return agenda(u, suave((u - .3) / .8))
def e_contesta(u):
    s = leon(380, 1150, .95, 1, 1, 0) + reloj(800, 780, 120, 10 * suave(u / 2.5), 10)
    s += [T(caja(640, 1150, 860, 1500, 30), AZUL, 11)] + checks(690, 1420, AZUL, .9)
    return s

ESCENAS = [
 (e_pegadas, [("Citas pegadas", 240, 150, BLANCO, -0.6, 0.5, 1), ("y el celular sonando", 400, 108, ROSA, -0.1, 0.6, 1)]),
 (e_corre, [("Entre una y otra", 240, 130, BLANCO, 0.3, 0.45, 1), ("no alcanzas a contestar", 390, 100, AMAR, 0.85, 0.6, 1)]),
 (e_hueco, [("Truco: deja", 240, 150, BLANCO, 0.25, 0.4, 1), ("10 minutos libres", 390, 140, AMAR, 0.7, 0.5, 1)]),
 (e_contesta, [("Ahí contestas", 240, 140, BLANCO, 0.25, 0.4, 1), ("todo de una", 390, 150, AMAR, 0.7, 0.4, 1), ("10 minutos que te traen", 1590, 82, BLANCO, 1.4, 0.6, 1), ("la próxima clienta", 1690, 82, AMAR, 2.1, 0.5, 1)]),
 (fin, TEXTO_FIN),
]
LARGOS = [3.2, 3.4, 3.8, 5.6, 3.8]
SONIDOS = [(0, .05 + k * .85, 'timbre') for k in range(3)] + [(2, .9, 'pop'), (3, 1.4, 'tic')]
