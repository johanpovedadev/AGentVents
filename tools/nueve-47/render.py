"""Reel "Te escribió a las 9:47 p. m." (28 dic 2026). Uso: python3 tools/nueve-47/render.py salida.mp4

En fácil: dibuja cada cuadro con Pillow (gratis, sin navegador), los une con FFmpeg y le pone música y golpes. Deja al
lado salida.voz.json con las frases para que la fila de Oracle le ponga la voz de Lion.
Técnico: cada cuadro es una función pura del tiempo (mismo segundo = mismo cuadro), así se reparte entre núcleos.
Lecciones aplicadas (ADR-030 y ganchos-nuevos-28dic): el primer cuadro ya se mueve (celular que entra con la
notificación), máximo 4 palabras grandes en pantalla, escena nueva cada 2,5 a 3,5 s y algo que se mueve en cada una.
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
def s1(t):
    """Gancho: el celular entra ya en movimiento y llega la notificación con la hora grande."""
    img = fondo((20, 24, 60), (60, 20, 70))
    llega = 0.05
    q = back(pr(t, llega, llega + 0.35)) if t > llega else 0
    sac = math.exp(-(t - llega) * 5) * pr(t, llega, llega + 0.01)

    def pantalla(d, x0, y0, w, h, capa):
        texto(d, '9:47', x0 + w / 2, y0 + 150, 230, borde=0)
        texto(d, 'p. m.', x0 + w / 2, y0 + 400, 90, col=(255, 210, 120), borde=0)
        ny = lerp(y0 - 260, y0 + 560, q)
        d.rounded_rectangle((x0 + 30, ny, x0 + w - 30, ny + 250), radius=40, fill=(245, 245, 250))
        d.ellipse((x0 + 60, ny + 40, x0 + 140, ny + 120), fill=(37, 211, 102))
        d.text((x0 + 165, ny + 40), 'Clienta nueva', font=fuente(42), fill=(25, 25, 35))
        d.text((x0 + 165, ny + 100), '¿Tienes cita para', font=fuente(40, False), fill=(60, 60, 70))
        d.text((x0 + 165, ny + 152), 'mañana?', font=fuente(40, False), fill=(60, 60, 70))
    z = lerp(1.25, 1.0, eo(pr(t, 0, 0.6)))
    celular(img, W / 2, 900 + 30 * math.sin(t * 2), z, pantalla, sacudida=sac)
    # anillos de vibración
    d = ImageDraw.Draw(img)
    for k in range(3):
        r = ((t - llega) * 600 + k * 120) % 360
        if t > llega and t < 2.4:
            a = int(160 * (1 - r / 360))
            d.ellipse((W / 2 - 400 - r, 900 - 720 - r, W / 2 + 400 + r, 900 + 720 + r), outline=(255, 255, 255, a), width=6)
    return camara(img, t, 0, 1.0, 1.0, deriva=0.05)


def s2(t):
    a = ESCENAS[1][0]
    img = fondo((35, 30, 70), (15, 15, 35))
    d = ImageDraw.Draw(img)
    # local cerrando: persiana que baja
    bajada = eo(pr(t, a, a + 2.6))
    d.rectangle((0, 0, W, int(lerp(120, 700, bajada))), fill=(90, 95, 115))
    for y in range(0, int(lerp(120, 700, bajada)), 50):
        d.line((0, y, W, y), fill=(70, 74, 92), width=6)
    texto(d, 'CERRADO', W / 2, int(lerp(120, 700, bajada)) - 120, 90, col=(255, 90, 90))
    lion(img, 380, 1500, 1.15, cara='cansado', pose='abajo', t=t, habla=False)
    # el chat queda en visto
    burbuja(d, '¿Tienes cita para mañana?', 560, 860, 480, 40, checks='gris')
    texto(d, 'visto', 870, 1050, 40, col=(170, 170, 185), borde=4)
    return camara(img, t, a)


def s3(t):
    a = ESCENAS[2][0]
    img = fondo((250, 120, 90), (140, 30, 60))
    d = ImageDraw.Draw(img)
    # reloj que corre de 9:47 p. m. a 7:00 a. m.
    q = eo(pr(t, a + 0.1, a + 1.4))
    cx, cy, r = W / 2, 560, 250
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(255, 250, 240), outline=(40, 20, 30), width=14)
    for k in range(12):
        an = k * math.pi / 6
        d.line((cx + math.sin(an) * r * 0.82, cy - math.cos(an) * r * 0.82, cx + math.sin(an) * r * 0.92, cy - math.cos(an) * r * 0.92), fill=(40, 20, 30), width=10)
    horas = lerp(21 + 47 / 60, 31, q)  # 9:47 p. m. -> 7:00 a. m.
    am = horas % 12 / 12 * 2 * math.pi; mm = (horas % 1) * 2 * math.pi
    d.line((cx, cy, cx + math.sin(am) * r * 0.5, cy - math.cos(am) * r * 0.5), fill=(40, 20, 30), width=18)
    d.line((cx, cy, cx + math.sin(mm) * r * 0.75, cy - math.cos(mm) * r * 0.75), fill=(220, 60, 70), width=12)
    hh = int(horas) % 12 or 12
    texto(d, f'{hh}:{int((horas % 1) * 60):02d} {"p. m." if 12 <= horas % 24 < 24 and horas < 24 else "a. m."}', cx, cy + r + 30, 70)
    if t > a + 1.5:
        k = back(pr(t, a + 1.5, a + 1.85))
        burbuja(d, 'Gracias, ya conseguí cita en otro lado.', 120, int(lerp(1300, 980, k)), 840, 44)
    lion(img, 860, 1560, 0.75, cara='preocupado', pose='telefono', t=t, salto=40 * abs(math.sin(t * 6)) * pr(t, a + 1.5, a + 2.2))
    return camara(img, t, a, 1.15, 1.0)


def s4(t):
    a = ESCENAS[3][0]
    img = fondo((255, 200, 80), (255, 120, 60))
    d = ImageDraw.Draw(img)
    k = back(pr(t, a, a + 0.4))
    texto(d, 'TRUCO', W / 2, int(lerp(-200, 260, k)), 170, col=(255, 255, 255), borde=12)
    # bombillo que se prende
    on = pr(t, a + 0.5, a + 0.8)
    bx, by = 760, 760
    d.ellipse((bx - 110, by - 130, bx + 110, by + 90), fill=(int(lerp(200, 255, on)), int(lerp(200, 240, on)), int(lerp(200, 120, on))), outline=(60, 40, 20), width=10)
    d.rectangle((bx - 50, by + 90, bx + 50, by + 150), fill=(120, 120, 130), outline=(60, 40, 20), width=8)
    if on > 0:
        for i in range(10):
            an = i * math.pi / 5 + t
            r1, r2 = 160, 160 + 60 * on
            d.line((bx + math.cos(an) * r1, by - 20 + math.sin(an) * r1, bx + math.cos(an) * r2, by - 20 + math.sin(an) * r2), fill=(255, 255, 255), width=10)
    lion(img, 380, 1560, 1.15, cara='feliz' if t > a + 0.6 else 'pensando', pose='arriba' if t > a + 0.6 else 'abajo', t=t,
         salto=60 * abs(math.sin((t - a) * 8)) * pr(t, a + 0.6, a + 1.4) * (1 - pr(t, a + 1.4, a + 1.6)), habla=True)
    texto(d, 'una respuesta', W / 2, 470, 70, borde=6)
    texto(d, 'para la noche', W / 2, 555, 70, col=(40, 20, 80), borde=0)
    return camara(img, t, a)


def s5(t):
    a = ESCENAS[4][0]
    img = fondo((18, 140, 126), (10, 70, 70))
    msg = 'Ya te leí. Mañana a las 8 a. m. te paso los horarios.'
    n = int(len(msg) * pr(t, a + 0.3, a + 2.6))

    def pantalla(d, x0, y0, w, h, capa):
        d.rectangle((x0, y0, x0 + w, y0 + 130), fill=(7, 94, 84))
        d.text((x0 + 40, y0 + 40), 'Clienta nueva', font=fuente(44), fill=(255, 255, 255))
        d.rectangle((x0, y0 + 130, x0 + w, y0 + h), fill=(236, 229, 221))
        burbuja(d, '¿Tienes cita para mañana?', x0 + 30, y0 + 180, w - 60, 40, mio=False)
        if n > 0:
            burbuja(d, msg[:n], x0 + 30, y0 + 420, w - 60, 42, mio=True, checks='azul' if t > a + 2.8 else ('gris' if n == len(msg) else None))
        if t > a + 3.0:
            burbuja(d, '¡Gracias! Quedo atenta.', x0 + 30, y0 + 760, w - 60, 40)
    celular(img, W / 2, 800, 0.9, pantalla)
    d = ImageDraw.Draw(img)
    texto(d, 'Respuesta rápida: escribe / y elígela', W / 2, 1490, 42, borde=6)
    return camara(img, t, a, 1.12, 1.0)


def s6(t):
    a = ESCENAS[5][0]
    img = fondo((20, 22, 70), (70, 40, 120))
    d = ImageDraw.Draw(img)
    for i in range(30):  # estrellas que titilan
        x, y = (i * 263) % W, (i * 137) % 900
        b = int(150 + 100 * math.sin(t * 4 + i))
        d.ellipse((x - 5, y - 5, x + 5, y + 5), fill=(b, b, 255))
    d.ellipse((760, 160, 940, 340), fill=(255, 240, 190))
    d.ellipse((720, 140, 880, 300), fill=(20, 22, 70))
    lion(img, W / 2, 1520, 1.25, cara='celebrando', pose='arriba', t=t, salto=50 * abs(math.sin((t - a) * 6)) * (1 - pr(t, a + 1.2, a + 1.5)), habla=True)
    texto(d, 'mientras duermes', W / 2, 420, 80)
    return camara(img, t, a)


def s7(t):
    a = ESCENAS[6][0]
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


ESC = [s1, s2, s3, s4, s5, s6, s7]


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
