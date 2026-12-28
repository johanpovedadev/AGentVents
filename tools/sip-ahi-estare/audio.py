"""Música y efectos de "Sip, ahí estaré", cuadrados con el guion (instrumentos propios de tools/oveja/sonidos.py)."""
from sonidos import *
BPM = 120; B = 60 / BPM
AL = [(48, [60, 64, 67, 72]), (45, [57, 60, 64, 69]), (41, [57, 60, 65, 69]), (43, [59, 62, 67, 71])]   # do, la menor, fa, sol
MEL = [72, None, 76, 79, None, 76, 74, None, 72, None, 74, 76, None, 74, 71, None]
def bloque(t0, t1, modo):
    k = int(round(t0 / B))
    while k * B < t1:
        t = k * B
        if t >= t0 - .01:
            bt = k % 4; root, ch = AL[(k // 4) % 4]
            if modo in ('salto', 'fiesta'):
                put(mus, bajo(root - 12 if bt in (0, 2) else root - 5, .28), t, .30)
                for i, n in enumerate(ch[1:]): put(mus, pizz(n + 12, .25), t + .5 * B, .085, [-.4, 0, .4][i])
                m = MEL[k % 16]
                if m: put(mus, marimba(m + 12, .5), t, .15, -.3)
                put(mus, shk(), t + .5 * B, .12, .3); put(mus, shk(.6), t + .75 * B, .10, .3)
                if modo == 'fiesta' or bt % 2 == 0: put(mus, kick(), t, .38)
                if bt % 2 == 1: put(mus, clap(), t, .33)
            elif modo == 'duda':      # el problema: bajo solo y tic de reloj
                r2 = [45, 45, 41, 40][(k // 4) % 4]; put(mus, bajo(r2 - 12, .45), t, .26)
                put(mus, tic(), t, .35, -.3); put(mus, tic() * .7, t + .5 * B, .35, .3)
                if bt == 0: put(mus, marimba(r2 + 24, .6), t, .10, .4)
        k += 1
bloque(0, 4.9, 'salto'); bloque(5.0, 17.2, 'duda'); bloque(17.3, 20.7, 'duda'); bloque(20.8, 25.9, 'salto'); bloque(26.0, DUR - .9, 'fiesta')
for i, n in enumerate((72, 76, 79, 84, 88)): put(mus, marimba(n, 1.2), DUR - .9 + i * .05, .16, -.4 + .2 * i)
put(mus, bajo(36, .6), DUR - .9, .35)
# ---- efectos
def boing(): t = T(.45); return np.sin(2 * np.pi * (260 * t + 22 * np.sin(2 * np.pi * 11 * t) * np.exp(-t * 6) / 3)) * np.exp(-t * 7) * .3
put(fx, whoosh(.4), 0, .7); put(fx, pop(500), .1, .8); put(fx, ding(.5), .15, .5)
tn = cuando('no entendió'); put(fx, bee(250, .8), tn, .6); put(fx, golpeS(1.1), tn + .2, .9)
for t in (4.9, 8.9, 12.9, 17.2, 20.7, 25.95, 31.45, 36.15): put(fx, whoosh(), t, .7)
for w, f in (('sí', 79), ('número 1', 84)): put(fx, marimba(f, .7), cuando(w), .4); put(fx, pop(520), cuando(w), .7)
for i, (w, n) in enumerate((('sip', 1), ('listo', 0), ('dale', 0), ('de una', 0))):
    a = cuando(w, n); put(fx, pop(380 + i * 60), a, .9, .4 * (-1) ** i); put(fx, bee(300 + i * 20, .35), a + .32, .45, .3 * (-1) ** i); put(fx, golpeS(.6), a + .33, .5)
put(fx, cae(1.0), cuando('repite'), .7); put(fx, golpeS(1.2), cuando('sin confirmar'), .95)
put(fx, sube(.8), cuando('pilates') - .6, 1.0); put(fx, golpeS(.9), cuando('pilates'), .8)
tb = cuando('otro botón'); put(fx, pop(420), tb - .1, .8); put(fx, metal() * .5, tb + .3, .5)
te = cuando('enseñamos')
for k in range(6): put(fx, pop(450 + k * 70), te + .35 + k * .42, .7, .3 * (-1) ** k); put(fx, ding(.35), te + .4 + k * .42, .4)
tn2 = cuando('entender'); put(fx, sube(.8), tn2 - .7, 1.1); put(fx, golpeS(1.1), tn2, .9)
for i, n in enumerate((79, 84, 88)): put(fx, marimba(n, .8), tn2 + .1 + i * .06, .32)
put(fx, pop(500), 26.3, .8); ts = cuando('sí,'); put(fx, ding(.7), ts + .1, .7, .3)
ta = cuando('anotada'); put(fx, golpeS(.8), ta, .7)
for i, n in enumerate((79, 84, 88, 91)): put(fx, marimba(n, .9), ta + i * .06, .32)
for w in ('Pruébalo', 'escríbele', 'como'): put(fx, pop(480), cuando(w), .8)
put(fx, boing(), cuando('como') + .9, .6)
g = cuando('GUÍA'); put(fx, golpeS(.6), g, .6)
for i in range(4): put(fx, tic(), g - .05 + i * .083, .8)
tm = cuando('tres mensajes') - .05
for i in range(3): put(fx, pop(420 + i * 110), tm + i * .26, .9, .3 * (i - 1))
p = cuando('plantado'); put(fx, golpeS(1), p - .02, .9); put(fx, boing(), p + .02, .9); put(fx, pop(300), DUR - 1.1, 1)
mezcla(.70)
