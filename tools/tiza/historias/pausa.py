"""Pausa. No contestes todavía: la regla de cancelación escrita antes de la cita (29 dic 2026)."""
from historias._comun import *

def e_pausa(u):
    k = suave(u / .35); e = .7 + .6 * k                       # Lion salta hacia la cámara con la mano en alto
    s = leon(540, 1150 - 120 * k, e, 0, -1, 1)
    x, y = 850, 760 - 30 * k                                   # la mano abierta: palma y cuatro dedos
    s += [T(caja(x - 70, y, x + 70, y + 150, 40), BLANCO, 12)] + [T([(x - 55 + d * 37, y + 10), (x - 55 + d * 37, y - 90 + abs(d - 1.5) * 25)], BLANCO, 12) for d in range(4)]
    s += [T([(x - 70, y + 70), (x - 130, y + 10)], BLANCO, 12)]
    return s
def e_cancela(u):
    s = globo(160, 860, 760, 190, BLANCO) + reloj(800, 1380, 140, 50, 2)
    s += leon(330, 1400, .72, 1, -1, 1)
    return s
def e_regla(u):
    s = [T(caja(200, 700, 880, 1500, 40), BLANCO, 13)]
    for k in range(3): s.append(T([(270, 820 + k * 90), (270 + 500 * suave((u - .5 - k * .3) / .5) + 1, 820 + k * 90)], (90, 90, 88), 6))
    return s
def e_perfil(u): return telefono()
def e_calma(u):
    s = leon(540, 1080, 1.1, 0, 1, 0)
    for sg in (-1, 1): s.append(T(arco(540 + sg * 380, 1080, 70, 70, -60 if sg > 0 else 120, 60 if sg > 0 else 240), AZUL, 10))
    return s

ESCENAS = [
 (e_pausa, [("Pausa.", 240, 190, ROSA, -0.6, 0.35, 1), ("No contestes todavía", 410, 104, BLANCO, -0.15, 0.6, 1)]),
 (e_cancela, [("Cancela 10 minutos", 240, 118, BLANCO, 0.3, 0.5, 1), ("antes de la cita", 390, 124, AMAR, 0.85, 0.5, 1), ("No puedo ir, sorry", 920, 70, BLANCO, 1.2, 0.5, 0)]),
 (e_regla, [("¿Y le dijiste", 240, 140, BLANCO, 0.25, 0.4, 1), ("la regla?", 390, 170, ROSA, 0.7, 0.4, 1)]),
 (e_perfil, [("Ponla en tu perfil:", 330, 116, BLANCO, 0.25, 0.5, 1), ("Si no puedes venir,", 870, 74, BLANCO, 1.1, 0.5, 0), ("avísame con", 960, 74, BLANCO, 1.8, 0.35, 0), ("un día de", 1060, 84, AMAR, 2.3, 0.35, 0), ("anticipación.", 1155, 84, AMAR, 2.75, 0.4, 0)]),
 (e_calma, [("La regla clara", 240, 140, BLANCO, 0.25, 0.4, 1), ("evita la pelea", 390, 140, AMAR, 0.7, 0.45, 1)]),
 (fin, TEXTO_FIN),
]
LARGOS = [2.6, 3.4, 2.6, 5.2, 3.0, 3.6]
SONIDOS = [(0, .02, 'pop'), (0, .3, 'timbre'), (1, 1.2, 'pop'), (3, 1.1, 'pop'), (4, .5, 'tic')]
