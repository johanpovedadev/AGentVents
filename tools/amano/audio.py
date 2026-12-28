"""A mano vs con ayudante. Música y efectos propios (sin samples ni canciones de nadie): python3 audio.py tiempos.json salida.wav"""
import json, sys, wave
import numpy as np
Q = json.load(open(sys.argv[1])); DUR = Q['dur']; en = Q['en']
SR = 44100; N = int(DUR * SR); rng = np.random.default_rng(8)
mus = np.zeros((N, 2)); fx = np.zeros((N, 2))
def put(b, s, t, g=1, pan=0):
    i = int(t * SR)
    if 0 <= i < N: s = s[:N - i]; b[i:i + len(s), 0] += s * g * np.sqrt((1 - pan) / 2) * 1.4; b[i:i + len(s), 1] += s * g * np.sqrt((1 + pan) / 2) * 1.4
T = lambda d: np.arange(int(d * SR)) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def lp(x, f): X = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / (1 + (q / f) ** 4) ** .5, len(x))
def hp(x, f): X = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X * ((q / f) ** 2 / (1 + (q / f) ** 2)), len(x))
def marimba(m, d=.5): t = T(d); f = hz(m); return (np.sin(2*np.pi*f*t)*np.exp(-t*7) + .35*np.sin(2*np.pi*f*3.93*t)*np.exp(-t*22)) * np.minimum(1, t/.002)
def rhodes(m, d=.9): t = T(d); f = hz(m); return np.sin(2*np.pi*f*t + 1.1*np.sin(2*np.pi*f*t)*np.exp(-t*5)) * np.exp(-t*3.2) * np.minimum(1, t/.006)
def bajo(m, d=.32): t = T(d); f = hz(m); return np.tanh(1.6*(np.sin(2*np.pi*f*t) + .4*np.sin(4*np.pi*f*t)*np.exp(-t*9))) * np.exp(-t*4) * np.minimum(1, t/.004) * np.minimum(1, (d-t)/.03)
def kick(): t = T(.26); return np.sin(2*np.pi*(48*t + 102/38*(1-np.exp(-38*t)))) * np.exp(-t*13)
def clap(): t = T(.2); n = hp(rng.standard_normal(len(t)), 1100); return lp(n*(np.exp(-t*60)+.5*np.exp(-t*18)), 7000)*.35
def shk(): t = T(.06); return hp(rng.standard_normal(len(t)), 6000)*np.exp(-t*60)
BPM = 104; B = 60 / BPM; AC = [(41, [65, 69, 72, 76]), (43, [67, 71, 74, 77]), (40, [64, 67, 71, 74]), (45, [64, 67, 72, 76])]
def tramo(t0, t1, fuerza):   # fuerza: 0 tensión, 1 suave, 2 completo
    k = int(np.ceil(t0 / B - .01))
    while k * B < t1:
        t = k * B; root, ch = AC[(k // 4) % 4]; bt = k % 4
        if fuerza == 0:
            put(mus, bajo(33 + (k % 2), .2), t, .3); put(mus, bajo(33 + (k % 2), .2), t + B/2, .22)
            for j in range(4): put(mus, shk(), t + j*B/4, .12)
        else:
            if bt in (0, 2): [put(mus, rhodes(n, 1.0), t + (.5*B if bt == 2 else 0), .055, -.2) for n in ch]
            put(mus, bajo(root - 12 if bt != 3 else root - 5, .4), t, .32); put(mus, marimba(ch[(k*3) % 4] + 12), t + .5*B, .13, .35)
            put(mus, shk(), t + .5*B, .14, .2)
            if fuerza == 2: put(mus, kick(), t, .4 if bt in (0, 2) else .0); put(mus, clap(), t, .3 if bt in (1, 3) else .0); put(mus, marimba(ch[(k*2+1) % 4] + 12), t + .75*B, .1, -.35)
        k += 1
def ding(a=1): t = T(.7); return a*(np.sin(2*np.pi*1318*t)*np.exp(-t*8) + .8*np.sin(2*np.pi*1760*t)*np.exp(-np.maximum(0, t-.09)*7)*(t > .09))*.28
def vib(): t = T(.3); return lp(np.sign(np.sin(2*np.pi*165*t)), 500)*np.minimum(1, t/.02)*np.minimum(1, (.3-t)/.03)*.2
def whoosh(d=.36): t = T(d); n = rng.standard_normal(len(t)); k = t/d; return (lp(hp(n, 300), 1300)*(1-k) + lp(hp(n, 1500), 6500)*k)*np.sin(np.pi*k)**2*.5
def pop(f=420): t = T(.11); return np.sin(2*np.pi*(f*t + f*5*t*t))*np.exp(-t*32)*.45
def golpe(): t = T(.6); return (np.sin(2*np.pi*(45*t + 4*(1-np.exp(-30*t))))*np.exp(-t*7) + .5*lp(rng.standard_normal(len(t)), 900)*np.exp(-t*16))*.7
def tic(): t = T(.05); return np.sin(2*np.pi*1900*t)*np.exp(-t*110)*.3
def chirrido(): t = T(.45); return np.sin(2*np.pi*(700*t + 900*t*t + 5*np.sin(2*np.pi*13*t)/13))*np.minimum(1, t/.02)*np.minimum(1, (.45-t)/.1)*.14
def cortina(d): t = T(d); n = hp(rng.standard_normal(len(t)), 700); return lp(n, 4200)*(.35+.65*(np.sin(2*np.pi*17*t) > .2))*np.minimum(1, t/.05)*np.minimum(1, (d-t)/.1)*.13
def logro(t, g=.32): [put(fx, marimba(n, .8), t + i*.06, g) for i, n in enumerate((84, 88, 91, 96))]
# tensión mientras se agenda a mano; música completa desde que entra el ayudante
tramo(0, en['ayudante'] - 2.2, 0); tramo(en['ayudante'] - 2.0, DUR - 1.1, 2)
[put(mus, rhodes(n, 1.4), DUR - 1.1, .09) for n in (65, 69, 72, 76, 81)]; put(mus, bajo(29, .7), DUR - 1.1, .35)
for t in en['cortes']: put(fx, whoosh(), t - .17, .7)
put(fx, golpe(), en['mano'] + .05, .9); put(fx, chirrido(), en['mano'] + .1, .6)
for t in en['msgs']: put(fx, ding(), t, .9, .4); put(fx, vib(), t, .9, .4)
for i in range(12): put(fx, tic(), en['tres'] - .2 + i*.1, .5)
put(fx, golpe(), en['tres'] + .25, .6)
put(fx, pop(500), 5.55, .5); put(fx, pop(560), 5.95, .5); put(fx, ding(.6), en['otro'] - .25, .6, -.3); put(fx, golpe(), en['otro'], .7)
put(fx, golpe(), en['equivoco'], .8)
t = en['ayudante']; put(fx, whoosh(.42), t - .4, .9); put(fx, pop(480), t, .9, .3); logro(t + .1)
put(fx, ding(1.1), en['nueve'] + .4, 1, .3); put(fx, vib(), en['nueve'] + .4, .7, .3); put(fx, pop(600), en['responde'] + .1, .8, .3); put(fx, golpe(), en['responde'] + .3, .4)
for t in (en['dos'] + .1, en['dos'] + .26, en['dos'] + 1.2): put(fx, pop(560), t, .6)
put(fx, whoosh(.4), en['queda'], .6); put(fx, golpe(), en['queda'] + .42, .5); logro(en['queda'] + .45)
for i in range(6): put(fx, ding(.5), en['recuerda'] + i*.11, .25, .2)
put(fx, pop(520), en['recuerda'] + 1.1, .6)
put(fx, pop(300), en['raro'], .9)
for i in range(3): put(fx, marimba(70 - i*3, .3), en['raro'] + .3 + i*.12, .4)
put(fx, whoosh(.5), en['pasa'], .8); put(fx, pop(520), en['pasa'] + .58, .8)
for i in range(30): put(fx, tic(), en['noventa'] + i*.043, .45)
put(fx, golpe(), en['noventa'] + 1.3, .8); logro(en['noventa'] + 1.35); put(fx, pop(500), en['semana'], .7)
put(fx, whoosh(.5), en['escape'] - .2, .6); logro(en['escape'] + .2, .25)
for i in range(3): put(fx, pop(460 + i*80), en['pocos'] + i*.2, .7)
put(fx, golpe(), en['guia'], .5)
for i in range(4): put(fx, tic(), en['guia'] - .05 + i*.083, .8)
for i in range(26): put(fx, tic(), en['negocio'] - .45 + i*.09 + rng.uniform(0, .03), .32)
mix = mus*.85 + fx*.75; pk = np.abs(mix).max(); mix = np.tanh(mix/pk*2)/np.tanh(2)*.86
mix *= np.minimum(1, (N - np.arange(N))/(.35*SR))[:, None]
w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes()); w.close()
