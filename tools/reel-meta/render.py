"""Reel "¿Qué le dijo a tu cliente?" (versión 2 del reel de Meta, 28 dic 2026). Uso: python3 tools/reel-meta/render.py salida.mp4

En fácil: dibuja cada cuadro con Pillow, los une con FFmpeg y le pone música y golpes. Deja al lado salida.voz.json con
las frases para que la fila de Oracle le ponga la voz de Lion.
Técnico: cada cuadro es una función pura del tiempo, así se reparte entre núcleos. Las ayudas de dibujo son las de
tools/nueve-47 (una historia, una carpeta: ADR-052).
Kit de videos (docs/marca/kit-de-videos.md): el primer cuadro ya se mueve, con Lion grande y máximo 4 palabras; escena
nueva cada 3 s; enseña algo que sirve aunque nadie compre; cierra con GUÍA y los 3 mensajes; sin precio ni oferta.
"""
import json, math, os, subprocess, sys, tempfile, wave
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(AQUI))
sys.path.insert(0, AQUI)
from guion import FRASES, DUR, FPS, W, H, ESCENAS  # noqa: E402

LION = os.path.join(RAIZ, 'remotion', 'public', 'lion')
F_XB = os.path.join(RAIZ, 'tools', 'oveja', 'Poppins-ExtraBold.ttf')
F_SB = os.path.join(RAIZ, 'tools', 'oveja', 'Poppins-SemiBold.ttf')
_fuentes, _img = {}, {}


def fuente(tam, gruesa=True):
    k = (tam, gruesa)
    if k not in _fuentes:
        _fuentes[k] = ImageFont.truetype(F_XB if gruesa else F_SB, tam)
    return _fuentes[k]


def png(nombre):
    if nombre not in _img:
        _img[nombre] = Image.open(os.path.join(LION, nombre + '.png')).convert('RGBA')
    return _img[nombre]


def cl(x, a=0.0, b=1.0): return max(a, min(b, x))
def pr(t, a, b): return cl((t - a) / (b - a)) if b > a else float(t >= a)
def eo(x): return 1 - (1 - x) ** 3
def back(x): c = 1.7; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2
def lerp(a, b, q): return a + (b - a) * q


def fondo(c1, c2):
    g = np.linspace(0, 1, H)[:, None]
    a, b = np.array(c1, float), np.array(c2, float)
    col = (a + (b - a) * g[..., None]).repeat(W, axis=1)
    return Image.fromarray(col.astype(np.uint8), 'RGB').convert('RGBA')


def texto(d, s, x, y, tam, col=(255, 255, 255), gruesa=True, borde=8, al='c'):
    f = fuente(tam, gruesa)
    w = d.textlength(s, font=f)
    xx = x - w / 2 if al == 'c' else x
    d.text((xx, y), s, font=f, fill=col, stroke_width=borde, stroke_fill=(20, 12, 30))


def lion(lienzo, x, pies, esc, cara='neutral', pose='abajo', t=0.0, salto=0.0, rot=0.0, habla=False):
    """Lion por capas: cuerpo y cabeza del mismo tamaño (600x860), pies en y=830."""
    if habla and int(t / 0.15) % 2 == 0:
        cara = 'hablando'
    if (t % 3.1) < 0.09 and cara in ('neutral', 'feliz', 'preocupado', 'cansado'):
        cara = 'parpadeo'
    capa = Image.new('RGBA', (600, 860), (0, 0, 0, 0))
    capa.alpha_composite(png('cuerpo-' + pose))
    cab = png('cabeza-' + cara).rotate(3 * math.sin(t * 2.3), center=(300, 440), resample=Image.BICUBIC)
    capa.alpha_composite(cab)
    sq = 1 + 0.04 * math.sin(t * 7)
    capa = capa.resize((int(600 * esc / sq ** 0.5), int(860 * esc * sq)), Image.BICUBIC)
    if rot:
        capa = capa.rotate(rot, expand=True, resample=Image.BICUBIC)
    lienzo.alpha_composite(capa, (int(x - capa.width / 2), int(pies - salto - 830 * esc * sq)))


def celular(lienzo, cx, cy, esc, contenido, sacudida=0.0):
    """Celular: marco oscuro y pantalla; `contenido(d, x0, y0, w, h)` dibuja dentro."""
    w, h = int(700 * esc), int(1380 * esc)
    capa = Image.new('RGBA', (w + 80, h + 80), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    d.rounded_rectangle((40, 40, 40 + w, 40 + h), radius=int(90 * esc), fill=(18, 18, 26), outline=(70, 70, 90), width=int(10 * esc))
    d.rounded_rectangle((40 + 22 * esc, 40 + 22 * esc, 40 + w - 22 * esc, 40 + h - 22 * esc), radius=int(70 * esc), fill=(12, 16, 32))
    contenido(d, 40 + 22 * esc, 40 + 22 * esc, w - 44 * esc, h - 44 * esc, capa)
    sombra = Image.new('RGBA', capa.size, (0, 0, 0, 0))
    ImageDraw.Draw(sombra).rounded_rectangle((60, 70, 60 + w, 70 + h), radius=int(90 * esc), fill=(0, 0, 0, 120))
    sombra = sombra.filter(ImageFilter.GaussianBlur(24))
    ang = 4 * math.sin(sacudida * 60) * sacudida
    capa = Image.alpha_composite(sombra, capa).rotate(ang, resample=Image.BICUBIC)
    lienzo.alpha_composite(capa, (int(cx - capa.width / 2), int(cy - capa.height / 2)))


def burbuja(d, s, x, y, ancho, tam, mio=False, checks=None, a=1.0):
    f = fuente(tam, False)
    lineas, linea = [], ''
    for p in s.split():
        prueba = (linea + ' ' + p).strip()
        if d.textlength(prueba, font=f) > ancho - 60:
            lineas.append(linea); linea = p
        else:
            linea = prueba
    lineas.append(linea)
    alto = len(lineas) * tam * 1.3 + 70
    bw = max(d.textlength(l, font=f) for l in lineas) + 60
    x0 = x if not mio else x + ancho - bw
    col = (220, 248, 198) if mio else (255, 255, 255)
    d.rounded_rectangle((x0, y, x0 + bw, y + alto), radius=34, fill=col)
    for i, l in enumerate(lineas):
        d.text((x0 + 30, y + 24 + i * tam * 1.3), l, font=f, fill=(30, 30, 40))
    if checks:
        cc = (52, 183, 241) if checks == 'azul' else (150, 150, 160)
        xx, yy = x0 + bw - 70, y + alto - 34
        for k in (0, 18):
            d.line((xx + k, yy, xx + 10 + k, yy + 12, xx + 30 + k, yy - 12), fill=cc, width=6)
    return alto


def subtitulo(lienzo, t):
    """La frase que se dice, una línea arriba de la zona de botones: palabra actual blanca, las demás grises."""
    for a, b, s in FRASES:
        if a <= t <= b + 0.15:
            pal = s.split(); n = len(pal)
            k = min(n - 1, int(pr(t, a, b - 0.1) * n))
            d = ImageDraw.Draw(lienzo)
            f = fuente(50)
            tot = d.textlength(s, font=f)
            if tot > W - 120:  # en dos renglones, la mitad cada uno
                mitad = (n + 1) // 2
                filas = [pal[:mitad], pal[mitad:]]
            else:
                filas = [pal]
            y = 1600
            i = 0
            for fila in filas:
                txt = ' '.join(fila); x = (W - d.textlength(txt, font=f)) / 2
                for p in fila:
                    col = (255, 255, 255) if i == k else (190, 190, 205)
                    d.text((x, y), p, font=f, fill=col, stroke_width=7, stroke_fill=(15, 10, 25))
                    x += d.textlength(p + ' ', font=f); i += 1
                y += 70
            return


def camara(img, t, a, zoom0=1.08, zoom1=1.0, dur=0.5, deriva=0.03):
    """Acercamiento al entrar en la escena y una deriva lenta: algo se mueve siempre."""
    q = eo(pr(t, a, a + dur))
    z = lerp(zoom0, zoom1, q) + deriva * pr(t, a, a + 3.5)
    if abs(z - 1) < 1e-3:
        return img
    w, h = int(W * z), int(H * z)
    g = img.resize((w, h), Image.BICUBIC)
    x, y = (w - W) // 2, (h - H) // 2
    return g.crop((x, y, x + W, y + H))


# ---------- escenas
def bot(d, x, y, w, a=1.0, lineas=3):
    """Respuesta del agente que no sabes qué dijo: burbuja con renglones borrosos y la etiqueta del agente."""
    alto = 70 + lineas * 46
    d.rounded_rectangle((x, y, x + w, y + alto), radius=34, fill=(220, 248, 198))
    d.text((x + 30, y + 16), 'Agente de Meta', font=fuente(30), fill=(18, 140, 126))
    for i in range(lineas):
        largo = w - 90 - (i % 2) * 120
        d.rounded_rectangle((x + 30, y + 62 + i * 46, x + 30 + largo * a, y + 88 + i * 46), radius=13, fill=(170, 200, 160))
    return alto


def chat(d, x0, y0, w, h, titulo):
    d.rectangle((x0, y0, x0 + w, y0 + 130), fill=(7, 94, 84))
    d.text((x0 + 40, y0 + 40), titulo, font=fuente(44), fill=(255, 255, 255))
    d.rectangle((x0, y0 + 130, x0 + w, y0 + h), fill=(236, 229, 221))


def s1(t):
    """Gancho: el celular entra ya girando, llega la pregunta de la clienta y el agente contesta sin que veas qué."""
    img = fondo((30, 20, 70), (110, 30, 90))
    q = back(pr(t, -0.15, 0.4))
    sac = math.exp(-t * 4) * 0.6

    def pantalla(d, x0, y0, w, h, capa):
        chat(d, x0, y0, w, h, 'Clienta nueva')
        burbuja(d, '¿Tienen cupo mañana?', x0 + 24, y0 + 170, w - 48, 38)
        if t > 0.7:
            bot(d, x0 + 70, y0 + 330, w - 100, a=pr(t, 0.7, 1.2))
        if t > 1.5:
            bot(d, x0 + 70, y0 + 560, w - 100, a=pr(t, 1.5, 2.0), lineas=2)
    celular(img, lerp(1150, 750, q), 960 + 20 * math.sin(t * 3), 0.76, pantalla, sacudida=sac)
    d = ImageDraw.Draw(img)
    k = back(pr(t, -0.2, 0.35))
    texto(d, '¿QUÉ LE DIJO?', W / 2, int(lerp(-220, 150, k)), 128, col=(255, 230, 90), borde=12)
    lion(img, 230, 1560, 1.05, cara='sorprendido', pose='abajo', t=t, salto=50 * abs(math.sin(t * 7)) * (1 - pr(t, 0.6, 0.9)))
    return camara(img, t, 0, 1.0, 1.0, deriva=0.05)


def s2(t):
    a = ESCENAS[1][0]
    img = fondo((35, 30, 70), (15, 15, 35))

    def pantalla(d, x0, y0, w, h, capa):
        chat(d, x0, y0, w, h, 'Chats')
        for i in range(4):
            y = y0 + 170 + i * 250
            if t > a + 0.3 + i * 0.5:
                bot(d, x0 + 40, y, w - 80, a=pr(t, a + 0.3 + i * 0.5, a + 0.7 + i * 0.5), lineas=2)
    celular(img, 720, 900, 0.72, pantalla)
    d = ImageDraw.Draw(img)
    # signos de pregunta que flotan encima de Lion
    for i in range(3):
        y = 560 - ((t - a) * 160 + i * 140) % 420
        texto(d, '?', 210 + i * 110, int(y), 110, col=(255, 220, 90), borde=8)
    lion(img, 300, 1520, 1.05, cara='preocupado', pose='abajo', t=t)
    return camara(img, t, a)


def s3(t):
    a = ESCENAS[2][0]
    img = fondo((20, 60, 70), (10, 25, 35))
    d = ImageDraw.Draw(img)
    # pantalla de computador con WhatsApp Web y la lista de chats bajando rápido
    x0, y0, x1, y1 = 90, 220, 990, 900
    d.rounded_rectangle((x0 - 20, y0 - 20, x1 + 20, y1 + 20), radius=30, fill=(40, 40, 50))
    d.rectangle((x0, y0, x1, y1), fill=(240, 242, 245))
    d.rectangle((x0, y0, x1, y0 + 80), fill=(0, 168, 132))
    d.text((x0 + 30, y0 + 16), 'WhatsApp Web', font=fuente(40), fill=(255, 255, 255))
    desp = ((t - a) * 420) % 120
    for i in range(8):
        y = y0 + 100 + i * 120 - desp
        if y0 + 90 < y < y1 - 90:
            d.ellipse((x0 + 30, y, x0 + 110, y + 80), fill=(190, 200, 210))
            d.rounded_rectangle((x0 + 140, y + 10, x0 + 600, y + 34), radius=12, fill=(120, 130, 140))
            d.rounded_rectangle((x0 + 140, y + 50, x0 + 780, y + 70), radius=10, fill=(200, 205, 210))
    d.rectangle((x0 + 460, y1 + 20, x0 + 440 + 80, y1 + 110), fill=(40, 40, 50))
    lion(img, 540, 1560, 1.0, cara='cansado', pose='telefono', t=t)
    return camara(img, t, a, 1.12, 1.0)


def s4(t):
    a = ESCENAS[3][0]
    img = fondo((255, 200, 80), (255, 120, 60))
    d = ImageDraw.Draw(img)
    k = back(pr(t, a, a + 0.4))
    texto(d, '3 COSAS', W / 2, int(lerp(-220, 240, k)), 190, col=(255, 255, 255), borde=12)
    for i in range(3):
        kk = back(pr(t, a + 0.5 + i * 0.35, a + 0.8 + i * 0.35))
        if kk > 0:
            cx = 270 + i * 270
            r = 95 * kk
            d.ellipse((cx - r, 620 - r, cx + r, 620 + r), fill=(40, 20, 80))
            if kk > 0.6:
                texto(d, str(i + 1), cx, 560, 110, col=(255, 210, 90), borde=0)
    lion(img, W / 2, 1560, 1.2, cara='feliz' if t > a + 0.6 else 'pensando', pose='arriba' if t > a + 0.6 else 'abajo', t=t, habla=True)
    return camara(img, t, a)


def paso(img, d, t, a, n, titulo):
    """Encabezado de cada paso: el número cae con resorte y el título entra."""
    k = back(pr(t, a, a + 0.35))
    d.ellipse((90, int(lerp(-200, 150, k)), 250, int(lerp(-40, 310, k))), fill=(255, 210, 90))
    texto(d, str(n), 170, int(lerp(-185, 160, k)), 110, col=(40, 20, 80), borde=0)
    kt = eo(pr(t, a + 0.15, a + 0.5))
    texto(d, titulo, int(lerp(1300, 290, kt)), 185, 74, al='l', borde=8)


def s5(t):
    a = ESCENAS[4][0]
    img = fondo((18, 140, 126), (10, 70, 70))
    d = ImageDraw.Draw(img)
    paso(img, d, t, a, 1, 'Qué respondió')
    filas = [('Laura', 'Cita martes 10 a. m.'), ('Andrés', 'Le pasé los horarios'), ('Camila', 'Pidió hablar contigo')]

    def pantalla(dd, x0, y0, w, h, capa):
        chat(dd, x0, y0, w, h, 'Resumen del día')
        for i, (quien, que) in enumerate(filas):
            if t > a + 0.6 + i * 0.5:
                y = y0 + 180 + i * 220
                dd.rounded_rectangle((x0 + 24, y, x0 + w - 24, y + 180), radius=30, fill=(255, 255, 255))
                dd.text((x0 + 54, y + 26), quien, font=fuente(40), fill=(7, 94, 84))
                dd.text((x0 + 54, y + 90), que, font=fuente(36, False), fill=(50, 50, 60))
    celular(img, 620, 990, 0.7, pantalla)
    lion(img, 200, 1560, 0.8, cara='feliz', pose='abajo', t=t, habla=True)
    return camara(img, t, a, 1.1, 1.0)


def s6(t):
    a = ESCENAS[5][0]
    img = fondo((80, 60, 200), (40, 30, 110))
    d = ImageDraw.Draw(img)
    paso(img, d, t, a, 2, 'Qué citas dejó')
    x0, y0, cw, ch = 120, 420, 168, 150
    dias = ['L', 'M', 'M', 'J', 'V']
    d.rounded_rectangle((x0 - 30, y0 - 100, x0 + cw * 5 + 30, y0 + ch * 4 + 30), radius=40, fill=(255, 255, 255))
    for i, dia in enumerate(dias):
        texto(d, dia, x0 + cw * i + cw / 2, y0 - 85, 56, col=(80, 60, 200), borde=0)
    citas = [(1, 0), (3, 1), (0, 2), (4, 2), (2, 3)]
    for j, (c, f) in enumerate(citas):
        kk = back(pr(t, a + 0.5 + j * 0.35, a + 0.8 + j * 0.35))
        if kk > 0.05:
            cx, cy = x0 + cw * c + cw / 2, y0 + ch * f + ch / 2
            w2, h2 = (cw - 24) / 2 * kk, (ch - 24) / 2 * kk
            d.rounded_rectangle((cx - w2, cy - h2, cx + w2, cy + h2), radius=20, fill=(255, 150, 60))
    lion(img, 820, 1560, 0.85, cara='celebrando', pose='arriba', t=t, salto=40 * abs(math.sin((t - a) * 6)) * pr(t, a + 1.8, a + 2.4))
    return camara(img, t, a)


def s7(t):
    a = ESCENAS[6][0]
    img = fondo((255, 90, 110), (150, 30, 70))
    d = ImageDraw.Draw(img)
    paso(img, d, t, a, 3, 'Te pasa el chat')

    def pantalla(dd, x0, y0, w, h, capa):
        chat(dd, x0, y0, w, h, 'Clienta nueva')
        burbuja(dd, 'Quiero hablar con el dueño, por favor.', x0 + 24, y0 + 170, w - 48, 38)
        if t > a + 1.0:
            burbuja(dd, 'Claro, ya le paso tu mensaje.', x0 + 24, y0 + 420, w - 48, 38, mio=True, checks='azul')
    celular(img, 360, 980, 0.62, pantalla)
    # la notificación vuela del celular a Lion
    q = eo(pr(t, a + 1.5, a + 2.3))
    nx, ny = lerp(400, 680, q), lerp(560, 430, q)
    if t > a + 1.5:
        d.rounded_rectangle((nx - 210, ny - 70, nx + 210, ny + 70), radius=34, fill=(255, 255, 255))
        d.text((nx - 180, ny - 30), 'Te paso este chat', font=fuente(38), fill=(150, 30, 70))
    lion(img, 820, 1560, 0.85, cara='decidido', pose='telefono', t=t)
    return camara(img, t, a)


def s8(t):
    a = ESCENAS[7][0]
    img = fondo((25, 25, 40), (60, 20, 40))
    d = ImageDraw.Draw(img)
    # chat borroso tachado con una X roja que se dibuja
    d.rounded_rectangle((180, 360, 900, 760), radius=40, fill=(220, 248, 198))
    for i in range(4):
        d.rounded_rectangle((230, 420 + i * 80, 230 + 560 - (i % 2) * 140, 460 + i * 80), radius=18, fill=(170, 200, 160))
    q = eo(pr(t, a + 0.3, a + 0.9))
    q2 = eo(pr(t, a + 0.7, a + 1.3))
    d.line((180, 360, lerp(180, 900, q), lerp(360, 760, q)), fill=(235, 50, 60), width=34)
    if q2 > 0:
        d.line((900, 360, lerp(900, 180, q2), lerp(360, 760, q2)), fill=(235, 50, 60), width=34)
    lion(img, W / 2, 1560, 1.15, cara='decidido', pose='abajo', t=t, habla=True)
    return camara(img, t, a, 1.1, 1.0)


def s9(t):
    a = ESCENAS[8][0]
    img = fondo((255, 70, 110), (255, 160, 60))
    d = ImageDraw.Draw(img)
    k = back(pr(t, a + 0.1, a + 0.5))
    pul = 1 + 0.05 * math.sin(t * 8)
    w, h = 900 * k * pul, 230 * k * pul
    if w > 130 and h > 130:
        d.rounded_rectangle((W / 2 - w / 2, 420 - h / 2, W / 2 + w / 2, 420 + h / 2), radius=60, fill=(255, 255, 255))
    if k > 0.5:
        texto(d, 'Comenta GUÍA', W / 2, 420 - 64, 100, col=(230, 40, 80), borde=0)
    lion(img, W / 2, 1540, 1.3, cara='feliz', pose='saludo', t=t, habla=True)
    return camara(img, t, a)


ESC = [s1, s2, s3, s4, s5, s6, s7, s8, s9]


def cuadro(t):
    for i, (a, b) in enumerate(ESCENAS):
        if a <= t < b or i == len(ESCENAS) - 1:
            img = ESC[i](t)
            # destello corto en cada cambio de escena
            if i and t - a < 0.12:
                blanco = Image.new('RGBA', (W, H), (255, 255, 255, int(255 * (1 - (t - a) / 0.12) * 0.7)))
                img.alpha_composite(blanco)
            break
    subtitulo(img, t)
    return img.convert('RGB')


def pedazo(arg):
    i, partes, ruta = arg
    total = int(round(DUR * FPS))
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                          '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-threads', '1', ruta],
                         stdin=subprocess.PIPE)
    for k in range(i * total // partes, (i + 1) * total // partes):
        p.stdin.write(cuadro(k / FPS).tobytes())
    p.stdin.close()
    if p.wait():
        raise RuntimeError(f'FFmpeg falló en el pedazo {i}')
    return ruta


def audio(ruta, sr=44100):
    """Música suave (acordes) más la notificación al llegar el mensaje y un golpe en cada cambio de escena."""
    n = int(DUR * sr); tt = np.arange(n) / sr; s = np.zeros(n)
    acordes = [(261.6, 329.6, 392.0), (220.0, 261.6, 329.6), (174.6, 220.0, 261.6), (196.0, 246.9, 293.7)]
    for i, ac in enumerate(acordes * 6):
        a = i * 2.0
        if a >= DUR: break
        m = (tt >= a) & (tt < a + 2.0); u = tt[m] - a
        env = np.minimum(1, u * 4) * np.exp(-u * 0.6)
        for f in ac:
            s[m] += 0.05 * env * np.sin(2 * np.pi * f * u)
    def golpe(a, f=880, dur=0.25, vol=0.35):
        m = (tt >= a) & (tt < a + dur); u = tt[m] - a
        s[m] += vol * np.exp(-u * 18) * np.sin(2 * np.pi * f * u)
    golpe(0.05, 1320, 0.3, 0.4); golpe(0.2, 1760, 0.3, 0.35)
    for a, _ in ESCENAS[1:]:
        golpe(a, 220, 0.3, 0.3)
    s = np.clip(s, -1, 1)
    with wave.open(ruta, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((s * 32000).astype(np.int16).tobytes())


if __name__ == '__main__':
    salida = os.path.abspath(sys.argv[1])
    partes = os.cpu_count() or 2
    with tempfile.TemporaryDirectory() as tmp:
        audio(os.path.join(tmp, 'a.wav'))
        with ProcessPoolExecutor(partes) as ex:
            rutas = list(ex.map(pedazo, [(i, partes, os.path.join(tmp, f'{i}.mp4')) for i in range(partes)]))
        lista = os.path.join(tmp, 'l.txt'); open(lista, 'w').write(''.join(f"file '{r}'\n" for r in rutas))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-i', os.path.join(tmp, 'a.wav'),
                        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', salida], check=True)
    with open(os.path.splitext(salida)[0] + '.voz.json', 'w') as f:
        f.write('[\n' + ',\n'.join('  ' + json.dumps({'inicio': a, 'fin': b, 'voz': s}, ensure_ascii=False) for a, b, s in FRASES) + '\n]\n')
    print('Listo:', salida)
