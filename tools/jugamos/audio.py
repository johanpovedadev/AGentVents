"""Música y efectos propios de "Mami, ¿jugamos?" (sin samples ni canciones de nadie): python3 audio.py tiempos.json salida.wav
Tres partes: tibia (juegan), fría y sola (la espera) y cálida y llena (con el ayudante y el abrazo)."""
import json, sys, wave
import numpy as np
Q = json.load(open(sys.argv[1])); DUR = Q['dur']; en = Q['en']
SR = 44100; N = int(DUR * SR); rng = np.random.default_rng(12)
mus = np.zeros((N, 2)); fx = np.zeros((N, 2))
def put(b, s, t, g=1, pan=0):
    i = int(t * SR)
    if 0 <= i < N: s = s[:N - i]; b[i:i + len(s), 0] += s * g * np.sqrt((1 - pan) / 2) * 1.4; b[i:i + len(s), 1] += s * g * np.sqrt((1 + pan) / 2) * 1.4
T = lambda d: np.arange(int(d * SR)) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def lp(x, f): X = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / (1 + (q / f) ** 4) ** .5, len(x))
def hp(x, f): X = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X * ((q / f) ** 2 / (1 + (q / f) ** 2)), len(x))
def caja(m, d=.6): t = T(d); f = hz(m); return (np.sin(2*np.pi*f*t)*np.exp(-t*4) + .3*np.sin(2*np.pi*f*2*t)*np.exp(-t*9) + .12*np.sin(2*np.pi*f*5.4*t)*np.exp(-t*30)) * np.minimum(1, t/.002)
def rhodes(m, d=1.2): t = T(d); f = hz(m); return np.sin(2*np.pi*f*t + 1.1*np.sin(2*np.pi*f*t)*np.exp(-t*5)) * np.exp(-t*2.4) * np.minimum(1, t/.006)
def pad(m, d): t = T(d); f = hz(m); return (np.sin(2*np.pi*f*t) + .5*np.sin(2*np.pi*f*1.003*t) + .3*np.sin(2*np.pi*f*2*t)) * np.minimum(1, t/.4) * np.minimum(1, (d-t)/.4) / 1.8
def bajo(m, d=.5): t = T(d); f = hz(m); return np.tanh(1.4*np.sin(2*np.pi*f*t)) * np.exp(-t*3) * np.minimum(1, t/.004) * np.minimum(1, (d-t)/.03)
def kick(): t = T(.26); return np.sin(2*np.pi*(48*t + 102/38*(1-np.exp(-38*t)))) * np.exp(-t*13)
def shk(): t = T(.06); return hp(rng.standard_normal(len(t)), 6000)*np.exp(-t*60)
BPM = 92; B = 60 / BPM
TIBIO = [(48, [60, 64, 67, 71]), (45, [57, 60, 64, 67]), (41, [57, 60, 65, 69]), (43, [59, 62, 67, 71])]
FRIO = [(45, [57, 60, 64]), (41, [53, 57, 60]), (40, [52, 55, 59]), (45, [57, 60, 64])]
def tramo(t0, t1, ac, fuerza):
    k = int(np.ceil(t0 / B - .01))
    while k * B < t1:
        t = k * B; root, ch = ac[(k // 4) % 4]; bt = k % 4
        if fuerza == 0:   # la espera: piano solo, lento y sin ritmo
            if bt == 0: [put(mus, rhodes(n, 2.6), t + i * .09, .05, -.2) for i, n in enumerate(ch)]; put(mus, bajo(root - 12, 2.4), t, .18)
        else:
            if bt in (0, 2): [put(mus, rhodes(n, 1.6), t, .05, -.2) for n in ch]
            put(mus, bajo(root - 12, .5), t, .26); put(mus, caja(ch[(k * 3) % len(ch)] + 12), t + .5 * B, .12, .35)
            if fuerza == 2: put(mus, kick(), t, .3 if bt in (0, 2) else 0); put(mus, shk(), t + .5 * B, .12, .2); put(mus, caja(ch[(k * 2 + 1) % len(ch)] + 19, .5), t + .75 * B, .08, -.35)
        k += 1
tramo(0, 2.85, TIBIO, 1)
tramo(9.05, 18.8, FRIO, 0); put(mus, pad(45, 9.6), 9.1, .05); put(mus, pad(52, 9.6), 9.1, .04)
tramo(20.6, en['abrazo'] - .1, TIBIO, 2)
tramo(en['abrazo'], DUR - 1.2, TIBIO, 1); [put(mus, pad(n, DUR - en['abrazo']), en['abrazo'], .045) for n in (48, 55, 64)]
[put(mus, rhodes(n, 2.0), DUR - 1.4, .08) for n in (60, 64, 67, 72, 76)]; put(mus, bajo(36, 1.4), DUR - 1.4, .3)
# caja de música para "Mami, ¿jugamos?"
for i, n in enumerate((76, 79, 84, 83, 79)): put(fx, caja(n, .7), .05 + i * .32, .35, .2)
def vib(): t = T(.3); return lp(np.sign(np.sin(2*np.pi*165*t)), 500)*np.minimum(1, t/.02)*np.minimum(1, (.3-t)/.03)*.22
def ding(a=1): t = T(.7); return a*(np.sin(2*np.pi*1318*t)*np.exp(-t*8) + .8*np.sin(2*np.pi*1760*t)*np.exp(-np.maximum(0, t-.09)*7)*(t > .09))*.28
def whoosh(d=.36): t = T(d); n = rng.standard_normal(len(t)); k = t/d; return (lp(hp(n, 300), 1300)*(1-k) + lp(hp(n, 1500), 6500)*k)*np.sin(np.pi*k)**2*.45
def pop(f=420): t = T(.11); return np.sin(2*np.pi*(f*t + f*5*t*t))*np.exp(-t*32)*.45
def tic(): t = T(.05); return np.sin(2*np.pi*1900*t)*np.exp(-t*110)*.3
def clic(): t = T(.08); return lp(rng.standard_normal(len(t)), 3000)*np.exp(-t*80)*.6
def rebobina(d=1.0): t = T(d); return np.sin(2*np.pi*(900*t - 500*t*t))*np.exp(-t*1.2)*.08 + lp(hp(rng.standard_normal(len(t)), 2000), 7000)*.05
def logro(t, g=.3): [put(fx, caja(n, .8), t + i*.07, g) for i, n in enumerate((84, 88, 91, 96))]
for t in (2.95, 3.35, 3.75, 4.15): put(fx, vib(), t, .9, .3)
put(fx, ding(), 3.0, .8, .3); put(fx, pop(520), 4.95, .6); put(fx, pop(480), 7.2, .6)
for t in en['cortes']: put(fx, whoosh(), t - .17, .55)
put(fx, clic(), en['suelta'] + .5, .8)
for i in range(14): put(fx, tic(), 12.9 + i * .2, .35)
put(fx, pop(300), en['cupo'], .7); put(fx, pop(260), en['clases'], .7)
put(fx, rebobina(), 18.85, 1.0)
put(fx, pop(500), en['ayudante'], .9, .3); put(fx, ding(.7), en['ayudante'] + .1, .6)
put(fx, vib(), 22.75, .7, .3)
for t in (en['clases2'], en['cupo2']): put(fx, pop(600), t, .8); put(fx, ding(.6), t + .3, .6)
put(fx, whoosh(.5), en['mueve'], .6); logro(en['confirma'] + .1)
put(fx, clic(), en['paro'], 1.0); logro(en['paro'] + .05, .35)
put(fx, pop(520), en['guia'], .8)
for i in range(3): put(fx, pop(560 + i * 80), en['guia'] + .1 + i * .4, .6)
put(fx, ding(.8), en['manana'], .7)
mix = mus*.85 + fx*.75; pk = np.abs(mix).max(); mix = np.tanh(mix/pk*2)/np.tanh(2)*.86
mix *= np.minimum(1, (N - np.arange(N))/(.35*SR))[:, None]
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes()); w.close()
