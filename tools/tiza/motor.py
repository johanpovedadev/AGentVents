"""Motor de tiza para reels de Lion: Python + Pillow + numpy + FFmpeg, sin tarjeta grafica ni codigo ajeno.
Idea: cada dibujo es una lista de trazos con el mismo numero de puntos, asi el dibujo de una escena se TRANSFORMA en
el de la siguiente. El temblor de la linea cambia 8 veces por segundo. Las historias viven en historias/."""
import os, math, subprocess, wave, tempfile
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
AQUI = os.path.dirname(os.path.abspath(__file__))
W, H, FPS, N = 1080, 1920, 24, 140
BLANCO, AMAR, NAR, ROSA, AZUL = (240, 240, 232), (255, 214, 92), (255, 150, 66), (255, 138, 150), (140, 205, 255)
MORF = 0.45
ESCENAS, LARGOS, SONIDOS, INICIOS, TOTAL = [], [], [], np.zeros(1), 0.0
_f = {}
def usar(historia):
    """Carga una historia: ESCENAS (dibujo y textos), LARGOS (segundos de cada una) y SONIDOS ((escena, segundo, tipo))."""
    global ESCENAS, LARGOS, SONIDOS, INICIOS, TOTAL
    ESCENAS, LARGOS, SONIDOS = historia.ESCENAS, historia.LARGOS, historia.SONIDOS
    INICIOS = np.r_[0, np.cumsum(LARGOS)]; TOTAL = float(INICIOS[-1])
def fuente(sz, tit=True):
    k = (sz, tit)
    if k not in _f: _f[k] = ImageFont.truetype(f"{AQUI}/{'CabinSketch-Bold' if tit else 'PatrickHand'}.ttf", sz)
    return _f[k]

# ---------- trazos ----------
def remuestrear(p, n=N):
    p = np.asarray(p, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    if d[-1] == 0: return np.repeat(p[:1], n, 0)
    s = np.linspace(0, d[-1], n); return np.c_[np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1])]
def T(p, c=BLANCO, w=9): return [remuestrear(p), np.array(c, float), w]
def arco(cx, cy, rx, ry=None, a=-90, b=270):
    t = np.radians(np.linspace(a, b, 90)); return np.c_[cx + rx * np.cos(t), cy + (ry or rx) * np.sin(t)]
def caja(x, y, x2, y2, r=30):
    q = [arco(x2 - r, y + r, r, a=-90, b=0), arco(x2 - r, y2 - r, r, a=0, b=90), arco(x + r, y2 - r, r, a=90, b=180), arco(x + r, y + r, r, a=180, b=270)]
    p = np.vstack(q); return np.vstack([p, p[:1]])
def curva(p, m=16):
    """Pasa una curva suave (Catmull-Rom) por los puntos."""
    p = np.asarray(p, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, m, endpoint=False):
            a, b, c, d = q[i - 1:i + 3]; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack([o, p[-1:]])
def suave(x): x = min(max(x, 0), 1); return x * x * (3 - 2 * x)

def persona(cx, cy, e=1.0, c=BLANCO, boca=1, pelo=ROSA):
    k = lambda p: [(cx + a * e, cy + b * e) for a, b in p]
    s = [T(arco(cx, cy, 120 * e, 130 * e), c),
         T(curva(k([(-112, -40), (-128, 60), (-190, 165), (-178, 20), (-150, -95), (-80, -160), (0, -176), (80, -160), (150, -95), (178, 20), (190, 165), (128, 60), (112, -40), (40, -85), (-50, -70), (-112, -40)])), pelo, 11),
         T(arco(cx - 42 * e, cy - 5 * e, 11 * e), c, 10), T(arco(cx + 42 * e, cy - 5 * e, 11 * e), c, 10),
         T(arco(cx, cy + 38 * e, 40 * e, 26 * e, 10, 170) if boca > 0 else arco(cx, cy + 80 * e, 38 * e, 26 * e, 190, 350), c),
         T(curva(k([(-40, 126), (-48, 170), (-150, 205), (-205, 290), (-225, 470), (0, 476), (225, 470), (205, 290), (150, 205), (48, 170), (40, 126)])), c)]
    return s
def leon(cx, cy, e=1.0, mira=0, boca=1, susto=0):
    m = []                                                  # melena: mechones curvos que caen hacia un lado
    for i in range(15):
        a = math.radians(i * 24 - 90); b = a + math.radians(12); f = a + math.radians(20)
        m += [(cx + 196 * e * math.cos(a), cy + 196 * e * math.sin(a)), (cx + 236 * e * math.cos(b), cy + 236 * e * math.sin(b)), (cx + 272 * e * math.cos(f), cy + 272 * e * math.sin(f))]
    m = np.array(m + m[:1])
    ojo = 34 + 8 * susto
    s = [T(arco(cx, cy, 165 * e), AMAR, 10), T(m, NAR, 13),
         T(arco(cx - 62 * e + mira * 14 * e, cy - 22 * e, 14 * e), BLANCO, 12), T(arco(cx + 62 * e + mira * 14 * e, cy - 22 * e, 14 * e), BLANCO, 12),
         T(arco(cx, cy + 52 * e, 58 * e, 42 * e, 5, 175) if boca > 0 else arco(cx, cy + 96 * e, 34 * e, 26 * e), AMAR, 10),
         T([(cx - 24 * e, cy + 26 * e), (cx + 24 * e, cy + 26 * e), (cx, cy + 52 * e), (cx - 24 * e, cy + 26 * e)], NAR, 10),
         T(arco(cx - 62 * e, cy - 22 * e, ojo * e, (ojo + 8) * e), BLANCO, 8), T(arco(cx + 62 * e, cy - 22 * e, ojo * e, (ojo + 8) * e), BLANCO, 8),
         T(arco(cx - 62 * e, cy - (62 + 14 * susto) * e, 40 * e, 18 * e, 200, 340), NAR, 9), T(arco(cx + 62 * e, cy - (62 + 14 * susto) * e, 40 * e, 18 * e, 200, 340), NAR, 9)]
    for sg in (-1, 1):                                       # orejas, gafas arriba, bigotes
        s += [T(arco(cx + sg * 128 * e, cy - 138 * e, 44 * e, a=-210 if sg < 0 else -150, b=30 if sg < 0 else 90), AMAR, 10),
              T(caja(cx + sg * 52 * e - 44 * e, cy - 196 * e, cx + sg * 52 * e + 44 * e, cy - 138 * e, 22 * e), BLANCO, 11),
              T([(cx + sg * 80 * e, cy + 46 * e), (cx + sg * 140 * e, cy + 34 * e)], BLANCO, 6), T([(cx + sg * 80 * e, cy + 64 * e), (cx + sg * 138 * e, cy + 74 * e)], BLANCO, 6)]
    s += [T(curva([(cx - 78 * e, cy + 268 * e), (cx - 165 * e, cy + 300 * e), (cx - 196 * e, cy + 440 * e), (cx + 196 * e, cy + 440 * e), (cx + 165 * e, cy + 300 * e), (cx + 78 * e, cy + 268 * e)]), AZUL, 11),
          T([(cx - 60 * e, cy + 276 * e), (cx, cy + 350 * e), (cx + 60 * e, cy + 276 * e)], BLANCO, 10),
          T(arco(cx - 105 * e, cy + 366 * e, 30 * e), NAR, 9), T([(cx - 113 * e, cy + 350 * e), (cx - 113 * e, cy + 382 * e), (cx - 95 * e, cy + 382 * e)], NAR, 9)]
    return s

# ---------- tablero y textura ----------
def _ruido(seed, esc):
    r = np.random.default_rng(seed); a = Image.fromarray(r.integers(0, 256, (H // esc + 2, W // esc + 2), dtype=np.uint8)); return np.asarray(a.resize((W, H), Image.BICUBIC), np.float32) / 255
_g = {}
def preparar():
    if _g: return
    base = np.zeros((H, W, 3), np.float32) + np.array([33, 48, 43], np.float32)
    base += ((_ruido(1, 90) - .5) * 5 + (_ruido(2, 420) - .5) * 16 + (_ruido(3, 2) - .5) * 7)[..., None]
    y, x = np.mgrid[0:H, 0:W]; v = 1 - .38 * (((x - W / 2) / W) ** 2 + ((y - H / 2) / H) ** 2) * 2
    _g['tabla'] = base * v[..., None]
    _g['grano'] = [np.clip(.35 + 1.15 * (.6 * _ruido(10 + i, 2) + .4 * _ruido(20 + i, 5)), 0, 1) for i in range(3)]
    _g['tiembla'] = np.random.default_rng(5).normal(0, 1, (8, 64, 12, 2))

def temblar(p, i, b, amp):
    k = _g['tiembla'][b % 8, i % 64]; q = np.linspace(0, 11, len(p))
    amp = min(amp, .35 + float(np.hypot(*np.ptp(p, axis=0))) * .011)     # los trazos chicos tiemblan menos
    return p + amp * np.c_[np.interp(q, range(12), k[:, 0]), np.interp(q, range(12), k[:, 1])]
def trazo(d, p, col, w, prog=1.0):
    n = max(2, int(len(p) * prog)); q = [tuple(v) for v in p[:n]]; d.line(q, fill=col, width=int(w), joint='curve')
    r = w / 2
    for v in (q[0], q[-1]): d.ellipse([v[0] - r, v[1] - r, v[0] + r, v[1] + r], fill=col)

def cuadro(n):
    preparar(); t = n / FPS; i = min(int(np.searchsorted(INICIOS, t, 'right') - 1), len(ESCENAS) - 1); u = t - INICIOS[i]; b = int(t * 8)
    capa = Image.new('RGB', (W, H)); d = ImageDraw.Draw(capa)
    A = ESCENAS[i][0](u)
    if i and u < MORF:                                       # transformar el dibujo anterior en este
        B = ESCENAS[i - 1][0](LARGOS[i - 1] + u); k = suave(u / MORF); m = max(len(A), len(B)); S = []
        for j in range(m):
            a = A[j] if j < len(A) else [np.repeat(B[j][0].mean(0)[None] * 0 + A[j % len(A)][0].mean(0)[None], N, 0), B[j][1], 1]
            o = B[j] if j < len(B) else [np.repeat(B[j % len(B)][0].mean(0)[None], N, 0), A[j][1], 1]
            S.append([o[0] * (1 - k) + a[0] * k, o[1] * (1 - k) + a[1] * k, o[2] * (1 - k) + a[2] * k])
        prog = [1] * m
    else:
        S = A; prog = [1 if i else suave((u + .75 - .02 * j) / .45) for j in range(len(S))]
    for j, (p, c, w) in enumerate(S):
        if prog[j] > 0: trazo(d, temblar(p, j, b, 3.2), tuple(int(v) for v in c), max(2, w), prog[j])
    for x, y, sz, c, ini, dur, tit in ESCENAS[i][1]:         # texto que se escribe de izquierda a derecha
        a = (u - ini) / dur
        if a <= 0: continue
        fo = fuente(sz, tit != 0); an = fo.getlength(x)
        while an > 980: sz -= 4; fo = fuente(sz, tit != 0); an = fo.getlength(x)
        x0 = {0: 290, 'i': 300 - an / 2, 'd': 780 - an / 2}.get(tit, (W - an) / 2); tmp = Image.new('L', (W, sz * 2)); jt = _g['tiembla'][b % 8, 50, 0] * 1.5
        ImageDraw.Draw(tmp).text((x0 + jt[0], sz * .3 + jt[1]), x, font=fo, fill=255)
        corte = int(x0 + an * min(a, 1)) + 6
        if a < 1: tmp.paste(0, (corte, 0, W, sz * 2))
        capa.paste(tuple(c), (0, int(y - sz * .3)), tmp)
        if a < 1:                                            # barra de tiza que va escribiendo
            yy = y + sz * .75 + 14 * math.sin(t * 60); d.line([(corte, yy), (corte + 46, yy + 78)], fill=BLANCO, width=30)
    luz = np.asarray(capa, np.float32); polvo = np.asarray(capa.resize((W // 6, H // 6)).filter(ImageFilter.GaussianBlur(4)).resize((W, H), Image.BILINEAR), np.float32)
    g = _g['grano'][b % 3][..., None]; al = (luz.max(2, keepdims=True) > 0) * g
    im = _g['tabla'] * (1 - al) + luz * al + polvo * .10
    if i:                                                    # rastro de lo borrado
        o = Image.new('RGB', (W, H)); od = ImageDraw.Draw(o)
        for p, c, w in ESCENAS[i - 1][0](LARGOS[i - 1]): trazo(od, p, (90, 90, 88), w + 10)
        im += np.asarray(o.resize((W // 8, H // 8)).filter(ImageFilter.GaussianBlur(1.6)).resize((W, H), Image.BILINEAR), np.float32) * .16 * max(0, 1 - u / 2.6)
    return np.clip(im, 0, 255).astype(np.uint8).tobytes()

# ---------- sonido hecho aqui mismo, libre de derechos ----------
def sonido(ruta):
    sr = 44100; s = np.zeros(int(sr * TOTAL) + sr); r = np.random.default_rng(3)
    def pon(t, x):
        k = int(max(t, 0) * sr); m = min(len(x), len(s) - k); s[k:k + m] += x[:m]
    def raspa(t, dur, v=.10):
        n = int(sr * dur); x = r.normal(0, 1, n); x = np.diff(x, prepend=0); x = np.convolve(x, np.ones(5) / 5, 'same')
        pon(t, v * x * (.35 + .65 * np.abs(np.sin(np.arange(n) / sr * 2 * np.pi * 5.5))) * np.minimum(1, np.minimum(np.arange(n), n - np.arange(n)) / 400))
    def golpe(t, f, dur=.12, v=.6):
        x = np.arange(int(sr * dur)) / sr; pon(t, v * np.sin(2 * np.pi * f * x * (1 - x)) * np.exp(-x * 38))
    for i, (_, tx) in enumerate(ESCENAS):
        for l in tx: raspa(INICIOS[i] + l[4], l[5])
        if i: n = int(sr * .4); x = np.arange(n) / sr; pon(INICIOS[i] - .05, .16 * np.convolve(r.normal(0, 1, n), np.ones(24) / 24, 'same') * np.sin(np.pi * x / .4) * 3)
    for e, t, tipo in SONIDOS:
        t += INICIOS[e]
        if tipo == 'tic': golpe(t, 1700, .04, .22)
        elif tipo == 'puerta': golpe(t, 130, .16, .95)
        elif tipo == 'pop': golpe(t, 620, .09, .5)
        elif tipo == 'timbre':
            for k in range(4): golpe(t + k * .07, 1240 if k % 2 else 1560, .07, .4)
    notas = [220, 261.6, 329.6, 261.6, 196, 246.9, 293.7, 246.9]                        # base suave
    for k in range(int(TOTAL / .35)):
        x = np.arange(int(sr * .5)) / sr; pon(k * .35, .055 * np.sin(2 * np.pi * notas[k % 8] * x) * np.exp(-x * 7))
    for k, f in enumerate((523, 659, 784)): x = np.arange(int(sr * .6)) / sr; pon(INICIOS[-2] + .4 + k * .1, .12 * np.sin(2 * np.pi * f * x) * np.exp(-x * 5))
    s = s[:int(sr * TOTAL)]; s = np.tanh(s * 1.3); s *= .8 / np.abs(s).max()
    with wave.open(ruta, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((s * 32767).astype('<i2').tobytes())


def telefono():
    """Celular con un globo de chat vacio: los textos se escriben encima desde y=870."""
    return [T(caja(200, 690, 880, 1730, 70), BLANCO, 14), T([(460, 745), (620, 745)], BLANCO, 11), T(caja(250, 830, 830, 1370, 44), AMAR, 10), T([(250, 1330), (222, 1400), (300, 1368)], AMAR, 10),
            T([(640, 1470), (668, 1500), (730, 1430)], AZUL, 12), T([(690, 1470), (718, 1500), (780, 1430)], AZUL, 12)]

def video(sal):
    wav = tempfile.mktemp('.wav'); sonido(wav)
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', wav, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', sal], stdin=subprocess.PIPE)
    with Pool(max(1, (os.cpu_count() or 2) - 1), preparar) as p:
        for c in p.imap(cuadro, range(int(TOTAL * FPS)), 4): ff.stdin.write(c)
    ff.stdin.close(); ff.wait(); os.remove(wav)
    if ff.returncode: raise SystemExit('FFmpeg no pudo armar el video.')
