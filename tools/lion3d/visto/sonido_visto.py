"""Música y golpes de "¿Cuántos dejaste en visto?". Reusa los instrumentos de ../historia/sonido.py.

En fácil: llueven chats (pop, pop, golpe), se pone triste y arranca alegre con el truco.
Truco para recordarlo: "cada cosa que cae, suena".
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'historia'))
import numpy as np
from sonido import SR, Pista, campana, ding, golpe, musica, pop, ruido, soplo, tictac, tono


def banda(plan, ruta):
    p = Pista(plan['duracion']); d = {t['id']: t['desde'] for t in plan['tomas']}.__getitem__
    for k in range(21):  # chats que caen: cada uno un poco más agudo
        p.pon(-0.14 + 1.95 * k / 21, pop(360 + 22 * k), 0.75, pan=0.6 * np.sin(k * 1.7)); p.pon(-0.14 + 1.95 * k / 21, tono(150, 0.1, 0.3, 26, f1=80))
    p.pon(1.38, tono(1500, 0.34, 0.16, 0.5, f1=420, armonicos=(1,))); p.pon(1.72, golpe(), 0.9)
    musica(p, d('perdidos'), d('mantener') - 0.1, False); musica(p, d('mantener'), d('agente'), True); musica(p, d('agente'), d('cierre'), False); musica(p, d('cierre'), plan['duracion'], True)
    for t in plan['tomas'][1:]: p.pon(t['desde'] - 0.13, soplo(), 0.8)
    a = d('perdidos'); p.pon(a + 0.2, soplo(0.4, 0.6)); p.pon(a + 0.22, tono(240, 0.35, 0.4, 6, f1=640))
    for x in (1.41, 1.76, 2.16): p.pon(a + x, pop(420)); p.pon(a + x, tono(140, 0.12, 0.35, 22, f1=70))
    for k, f in enumerate((233, 220, 207, 185)): p.pon(a + 0.95 + 0.27 * k, tono(f, 0.3 if k < 3 else 0.6, 0.17, 4 if k < 3 else 3, armonicos=(1, 0.6, 0.45, 0.3, 0.2)))
    a = d('mantener'); p.pon(a + 0.82, tictac(True)); p.pon(a + 0.85, tono(300, 0.42, 0.14, 0.6, f1=760, armonicos=(1,))); p.pon(a + 1.25, ding(), 0.7); p.pon(a + 1.5, pop(700))
    a = d('lista'); p.pon(a + 0.05, soplo(0.3, 0.4)); p.pon(a + 0.6, pop(560)); p.pon(a + 1.42, tictac(True)); p.pon(a + 1.45, ding(), 0.8); p.pon(a + 2.05, pop(820))
    a = d('filtro'); p.pon(a + 1.15, tictac(True)); p.pon(a + 1.2, soplo(0.35, 0.7)); [p.pon(a + 1.5 + 0.09 * k, pop(520 + 110 * k)) for k in range(3)]
    a = d('contestas')
    for k, x in enumerate((0.5, 0.9, 1.3)): p.pon(a + x, pop(520 * 1.25 ** k)); p.pon(a + x + 0.05, soplo(0.25, 0.3), pan=0.5)
    p.pon(a + 1.6, ding()); a = d('citas')
    for x in (0.48, 0.88, 1.28): p.pon(a + x, golpe(), 0.35); p.pon(a + x, pop(480))
    p.pon(a + 1.32, campana(), 1.2); p.pon(a + 1.32, ruido(0.3, 0.6, 14, 4)); a = d('agente')
    for k in range(6): p.pon(a + 0.05 + 0.07 * (k % 3) + 0.42 * (k // 3), tono(4300, 0.05, 0.05, 30), pan=0.5)
    for x, f in ((0.02, 520), (0.85, 700), (1.65, 520), (2.15, 780)): p.pon(a + x, pop(f))
    p.pon(a + 2.2, ding(), 0.6); a = d('cierre')
    for k in range(4): p.pon(a + 0.4 + 0.09 * k, tono((523, 659, 784, 1047)[k], 0.4, 0.3, 7)); p.pon(a + 0.4 + 0.09 * k, tono(140, 0.15, 0.4, 18, f1=80))
    for k in range(4): p.pon(a + 1.76 + 0.125 * k, tictac(k % 2), 0.7)
    for k in range(3): p.pon(a + 1.8 + 0.18 * k, pop(500 + 120 * k), 0.7)
    p.pon(a + 2.45, soplo(0.3, 0.5)); [p.pon(a + 2.75, tono(f, 0.8, 0.17, 4)) for f in (523, 784, 1047)]
    p.guarda(ruta)
