"""Tu WhatsApp a las 11 de la noche: el horario en el perfil de WhatsApp Business (29 dic 2026)."""
from historias._comun import *

def cama(y=1450): return [T([(120, y), (960, y)], BLANCO, 12), T([(120, y - 140), (120, y + 120)], BLANCO, 12), T([(960, y - 60), (960, y + 120)], BLANCO, 12), T(caja(150, y - 120, 360, y - 20, 40), AZUL, 10)]
def e_cuarto(u):
    s = luna(820, 620) + leon(430, 1090, .9, 1, -1, 1) + cama()
    x = 690 + 8 * math.sin(u * 40)                            # el celular vibra e ilumina
    s += [T(caja(x - 70, 1000, x + 70, 1240, 26), AMAR, 12)]
    for k in range(3): s.append(T(arco(x, 1120, 110 + k * 55 + 20 * math.sin(u * 9 + k), 110 + k * 55 + 20 * math.sin(u * 9 + k), -50, 50), AMAR, 9))
    return s
def e_miedo(u):
    s = leon(540, 1100, 1.05, 0, -1, 1)
    for k in range(4): s.append(T([(540 + (k - 1.5) * 160, 760 - 90 * ((u * 1.2 + k * .25) % 1)), (540 + (k - 1.5) * 160 + 10, 790 - 90 * ((u * 1.2 + k * .25) % 1))], AZUL, 12))
    return s
def e_perfil(u):
    s = [T(caja(170, 700, 910, 1620, 60), BLANCO, 13), T(arco(540, 880, 110), AMAR, 11)]
    k = suave((u - .4) / .6)
    s += [T(caja(240, 1110, 240 + 600 * k + 1, 1230, 30), AMAR, 10)]
    return s
def e_horario(u): return [T(caja(170, 700, 910, 1620, 60), BLANCO, 13)] + reloj(540, 1350, 150, 60 * suave(u / 2), 8)
def e_duerme(u):
    s = luna(820, 620) + cama() + leon(430, 1170 + 10 * math.sin(u * 2), .9, 0, 1, 0)
    for k in range(3): s.append(T([(640 + k * 60, 900 - k * 70), (690 + k * 60, 900 - k * 70), (640 + k * 60, 950 - k * 70), (690 + k * 60, 950 - k * 70)], AZUL, 8))
    return s

ESCENAS = [
 (e_cuarto, [("Tu WhatsApp", 240, 150, BLANCO, -0.6, 0.5, 1), ("a las 11 de la noche", 400, 110, AMAR, -0.1, 0.6, 1)]),
 (e_miedo, [("Contestas en pijama", 240, 116, BLANCO, 0.3, 0.55, 1), ("por miedo a perderla", 390, 112, ROSA, 0.9, 0.55, 1)]),
 (e_perfil, [("Truco: pon tu horario", 240, 106, BLANCO, 0.25, 0.6, 1), ("en el perfil", 390, 140, AMAR, 0.9, 0.4, 1), ("Abre a las 8 a. m.", 1150, 66, AMAR, 1.2, 0.6, 0)]),
 (e_horario, [("Perfil de la empresa:", 330, 106, BLANCO, 0.25, 0.6, 1), ("toca Horario", 800, 84, AMAR, 1.1, 0.45, 0), ("y escribe a qué", 900, 74, BLANCO, 1.8, 0.45, 0), ("hora abres.", 985, 74, BLANCO, 2.4, 0.4, 0)]),
 (e_duerme, [("Ella sabe cuándo", 240, 124, BLANCO, 0.25, 0.5, 1), ("le respondes", 390, 140, AMAR, 0.8, 0.4, 1), ("y tú duermes", 1640, 96, BLANCO, 1.4, 0.4, 1)]),
 (fin, TEXTO_FIN),
]
LARGOS = [2.8, 3.0, 3.6, 4.8, 3.4, 3.6]
SONIDOS = [(0, .05 + k * .85, 'timbre') for k in range(3)] + [(2, 1.0, 'pop'), (3, 1.1, 'tic'), (4, 1.4, 'pop')]
