"""Música y efectos de la historia, hechos con matemáticas (sin librerías de sonido ni derechos de nadie).

En fácil: triste y poquito al principio, silencio cuando cae el mensaje, y alegre desde que empieza la solución.
En técnico: síntesis con numpy (senos, ruido filtrado y envolventes), mezclada en estéreo a 44,1 kHz.
Truco para recordarlo: "cada golpe que se ve, se oye".
"""
import wave
import numpy as np

SR = 44100
rng = np.random.default_rng(11)


def tono(f0, dur, amp=0.3, cae=6.0, f1=None, armonicos=(1, 0.3, 0.1), ataque=0.004):
    t = np.arange(int(SR * dur)) / SR; f = f0 if f1 is None else np.linspace(f0, f1, len(t)); fase = 2 * np.pi * np.cumsum(np.full(len(t), f) if np.isscalar(f) else f) / SR
    return amp * sum(a * np.sin((k + 1) * fase) for k, a in enumerate(armonicos)) * np.minimum(1, t / ataque) * np.exp(-cae * t)


def ruido(dur, amp=0.3, cae=8.0, bajo=1, alto=None):
    n = rng.normal(0, 1, int(SR * dur)); k = np.ones(bajo) / bajo; n = np.convolve(n, k, 'same') * bajo ** 0.5
    if alto: n = n - np.convolve(n, np.ones(alto) / alto, 'same')
    return amp * 0.35 * n * np.exp(-cae * np.arange(len(n)) / SR)


def soplo(dur=0.28, amp=0.35):
    n = ruido(dur, amp, 0, 6); return n * np.sin(np.pi * np.linspace(0, 1, len(n))) ** 2


def pop(f=520): return tono(f, 0.14, 0.4, 26, f1=f * 1.9)
def ding(): return np.concatenate([tono(1318, 0.11, 0.26, 7), tono(1760, 0.6, 0.3, 6)])
def golpe(): a = tono(95, 0.7, 1.0, 7, f1=38); b = ruido(0.7, 1.0, 20, 14); return a + b
def tictac(alto): return ruido(0.04, 0.8, 130, 1) + tono(1900 if alto else 1450, 0.04, 0.16, 90)
def campana(): return tono(2093, 1.0, 0.16, 5) + tono(3136, 1.0, 0.1, 6)


class Pista:
    def __init__(self, dur): self.x = np.zeros((int(SR * dur) + SR * 2, 2)); self.dur = dur
    def pon(self, t, s, vol=1.0, pan=0.0):
        i = max(0, int(t * SR)); n = min(len(s), len(self.x) - i)
        if n > 0: self.x[i:i + n, 0] += s[:n] * vol * (1 - max(0, pan)); self.x[i:i + n, 1] += s[:n] * vol * (1 + min(0, pan))
    def guarda(self, ruta):
        x = self.x[:int(SR * self.dur)]; x = np.tanh(x * 1.1); x = x / (np.abs(x).max() + 1e-9) * 0.82
        with wave.open(ruta, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())


def musica(p, t0, t1, alegre):
    """Pizzicato: menor y lento cuando va mal; mayor, con bajo y palmas, cuando se arregla."""
    paso = 60 / (112 if alegre else 84) / 2; mi = lambda n: 440 * 2 ** ((n - 69) / 12)
    acordes = ((60, 64, 67, 72), (67, 71, 74, 79), (69, 72, 76, 81), (65, 69, 72, 77)) if alegre else ((57, 60, 64, 69), (53, 57, 60, 65))
    k, t = 0, t0
    while t < t1 - 0.05:
        a = acordes[(k // 8) % len(acordes)]; n = a[(0, 2, 1, 3, 2, 1, 3, 2)[k % 8]]
        p.pon(t, tono(mi(n), 0.5, 0.15 if alegre else 0.13, 8, armonicos=(1, 0.45, 0.2, 0.08)), pan=0.25 * (-1) ** k)
        if k % 4 == 0: p.pon(t, tono(mi(a[0] - 24), 0.5, 0.34, 5, armonicos=(1, 0.35)))
        if alegre and k % 4 == 2: p.pon(t, ruido(0.09, 0.34, 42, 2, 40))
        if alegre and k % 2: p.pon(t, ruido(0.03, 0.12, 120), pan=0.3)
        k += 1; t += paso


def banda(plan, ruta):
    p = Pista(plan['duracion']); T = {t['id']: t for t in plan['tomas']}; d = lambda i: T[i]['desde']
    musica(p, 0, d('mensaje-gigante') + 0.1, False); musica(p, d('tres-mensajes'), d('tiza-sillas'), True); musica(p, d('noche') + 1.0, plan['duracion'], True)
    for t in plan['tomas'][1:]: p.pon(t['desde'] - 0.13, soplo(), 0.8)
    # 1 silla: rechina al girar y se oye el reloj
    for k in range(9): p.pon(0.03 + 0.09 * k * (1 + 0.13 * k), tono(780 + 60 * (k % 2), 0.09, 0.1 * 0.86 ** k, 14, f1=640))
    for k in range(4): p.pon(0.1 + 0.5 * k, tictac(k % 2), 0.8)
    a = d('lonchera-vacia'); p.pon(a + 0.2, tono(260, 0.22, 0.25, 8, f1=520)); p.pon(a + 0.32, ruido(0.05, 0.6, 60, 3))
    for k in range(34): p.pon(a + 0.55 + 0.045 * k, ruido(0.02, 0.22, 90, 8), pan=0.6 * np.sin(k / 4))
    for k, f in enumerate((233, 220, 207, 185)): p.pon(a + 0.85 + 0.27 * k, tono(f, 0.3 if k < 3 else 0.6, 0.2, 4 if k < 3 else 3, armonicos=(1, 0.6, 0.45, 0.3, 0.2)))
    a = d('mensaje-gigante'); p.pon(a + 0.05, tono(1500, 0.36, 0.2, 0.5, f1=420, armonicos=(1,))); p.pon(a + 0.42, golpe(), 1.25)
    for k in range(7): p.pon(a + 0.62 + 0.05 * k, tono(300 - 14 * k, 0.05, 0.12 * 0.85 ** k, 20))
    a = d('tres-mensajes')
    for k in range(3): p.pon(a + 0.3 + 0.3 * k, pop(440 * (1, 1.25, 1.5)[k]), 1.0, pan=(-0.5, 0, 0.5)[k])
    p.pon(d('paso-1') + 0.6, pop(620)); p.pon(d('paso-1') + 1.7, ding(), 0.7)
    p.pon(d('paso-2') + 0.35, pop(620)); p.pon(d('paso-2') + 1.75, ding())
    p.pon(d('paso-3') + 0.3, pop(620)); p.pon(d('paso-3') + 1.0, tono(1400, 0.4, 0.14, 0.5, f1=500, armonicos=(1,))); p.pon(d('paso-3') + 1.42, golpe(), 0.5); p.pon(d('paso-3') + 1.62, ding())
    for i in ('paso-1', 'paso-2', 'paso-3'): p.pon(d(i) + 0.32, tono(180, 0.2, 0.4, 16, f1=90))
    # tiza: rasguños cortos mientras dibuja, trapo y campanita con el dato
    a, b = d('tiza-sillas'), d('tiza-dato')
    for t0, t1 in ((a, b - 0.15), (b + 0.62, b + 1.9)):
        t = t0
        while t < t1: l = rng.uniform(0.05, 0.12); p.pon(t, ruido(l, rng.uniform(0.16, 0.3), 9, 2, 9), pan=rng.uniform(-0.3, 0.3)); t += l + rng.uniform(0.01, 0.04)
    for k in range(4): p.pon(b + 0.14 + 0.13 * k, soplo(0.13, 0.5))
    for k in range(3): p.pon(a + 0.05 + 0.55 * k, tono((262, 330, 392)[k], 0.7, 0.13, 4))
    p.pon(b + 1.4, campana(), 1.3)
    a = d('noche')
    for k in range(9): p.pon(a + 0.05 + 0.07 * (k % 3) + 0.42 * (k // 3), tono(4300, 0.05, 0.05, 30), pan=0.5)
    p.pon(a + 0.1, ruido(0.7, 0.35, 1.2, 60) * np.sin(np.pi * np.linspace(0, 1, int(SR * 0.7)))); p.pon(a + 1.0, ruido(0.16, 0.4, 6, 20)); p.pon(a + 1.05, pop(520)); p.pon(a + 1.1, tono(500, 0.9, 0.12, 1.5, f1=1500, armonicos=(1,)))
    a = d('silla-llena'); p.pon(a, soplo(0.5, 0.5)); p.pon(a + 0.12, ruido(0.3, 0.9, 16, 4)); p.pon(a + 0.12, campana())
    for k in range(5): p.pon(a + 0.5 + 0.2 * k, ruido(0.03, 0.4, 90)); p.pon(a + 0.57 + 0.2 * k, ruido(0.03, 0.3, 90))
    a = d('lonchera-llena'); p.pon(a + 0.05, ding(), 0.8)
    for k in range(3): p.pon(a + 0.95 + 0.17 * k, ruido(0.05, 0.4, 50, 10))
    a = d('cierre')
    for k in range(4): p.pon(a + 0.72 + 0.11 * k, tono((523, 659, 784, 1047)[k], 0.4, 0.3, 7)); p.pon(a + 0.72 + 0.11 * k, tono(140, 0.15, 0.4, 18, f1=80))
    p.pon(a + 2.55, tono(523, 0.7, 0.2, 4)); p.pon(a + 2.55, tono(784, 0.7, 0.16, 4)); p.pon(a + 2.55, tono(1047, 0.7, 0.13, 4))
    p.guarda(ruta)
