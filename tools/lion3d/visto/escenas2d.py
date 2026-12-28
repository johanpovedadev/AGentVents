"""Las escenas en 2D de "¿Cuántos dejaste en visto?": el celular dibujado y, encima, el Lion 3D recortado.

    python3 escenas2d.py <plan.json> <carpeta_recortes> <carpeta_tomas> [toma] [cuadros separados por coma]

En fácil: el fondo y el celular son dibujos planos; Lion llega ya fotografiado (tomas_visto.py) y se pega encima.
En técnico: Pillow, una función del tiempo por toma, celular dibujado al doble y reducido para que quede liso, y los
cuadros repartidos entre procesos. La app del dibujo es genérica: sin logos de nadie.
Truco para recordarlo: "fondo, celular, dedo, león": siempre en ese orden.
"""
import json, math, os, sys
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__)); FUENTES = os.path.join(AQUI, '..', '..', '..', 'remotion', 'public', 'fuentes')
W, H, PW, PH, CY = 1080, 1920, 640, 1240, 900  # lienzo y pantalla del celular
NEGRA, BOLD, SEMI = 'InterDisplay-ExtraBold.otf', 'Inter-Bold.otf', 'Inter-SemiBold.otf'
VERDE, TINTA, GRIS, NARANJA, AZUL, LISTO = (18, 116, 98), (24, 28, 36), (120, 126, 134), (255, 140, 40), (47, 155, 255), (34, 170, 96)
clamp = lambda x, a=0.0, b=1.0: max(a, min(b, x)); suave = lambda x: (lambda k: k * k * (3 - 2 * k))(clamp(x))
mezcla = lambda a, b, k: a + (b - a) * k if not isinstance(a, tuple) else tuple(mezcla(x, y, k) for x, y in zip(a, b))
def rebote(x): return 0.0 if x <= 0 else 1.0 if x >= 1.5 else 1 - math.exp(-6 * x) * math.cos(9 * x)
@lru_cache(None)
def fu(n, t): return ImageFont.truetype(os.path.join(FUENTES, n), t)
col = lambda c: tuple(int(v) for v in c)


class Pluma:
    """Dibuja en coordenadas de la pantalla, pero al doble de tamaño (así los bordes quedan lisos)."""
    E = 2
    def __init__(self, fondo): self.im = Image.new('RGBA', (PW * 2, PH * 2), fondo + (255,)); self.d = ImageDraw.Draw(self.im)
    def caja(self, x, y, w, h, r, c, borde=None, g=0): self.d.rounded_rectangle((x * 2, y * 2, (x + w) * 2, (y + h) * 2), r * 2, fill=col(c) if c else None, outline=borde, width=g * 2)
    def bola(self, x, y, r, c): self.d.ellipse(((x - r) * 2, (y - r) * 2, (x + r) * 2, (y + r) * 2), fill=col(c))
    def linea(self, p, c, g): self.d.line([(x * 2, y * 2) for x, y in p], fill=col(c), width=int(g * 2), joint='curve')
    def ancho(self, s, t, n=SEMI): return self.d.textlength(s, font=fu(n, t * 2)) / 2
    def texto(self, x, y, s, t, c=TINTA, n=SEMI, al='i'):
        x -= {'i': 0, 'c': self.ancho(s, t, n) / 2, 'd': self.ancho(s, t, n)}[al]; self.d.text((x * 2, y * 2), s, font=fu(n, t * 2), fill=col(c))
    def chulo(self, x, y, c, k=1.0, g=5, e=1.0):
        a, b, f = (x, y + 9 * e), (x + 8 * e, y + 17 * e), (x + 25 * e, y - 3 * e); q = clamp(k * 3); self.linea([a, mezcla(a, b, q)], c, g)
        if k > 1 / 3: self.linea([a, b, mezcla(b, f, clamp((k - 1 / 3) * 1.5))], c, g)
    def etiqueta(self, x, y, c, e=1.0): self.d.polygon([(p * 2, q * 2) for p, q in ((x, y), (x + 26 * e, y), (x + 38 * e, y + 12 * e), (x + 26 * e, y + 24 * e), (x, y + 24 * e))], fill=col(c)); self.bola(x + 24 * e, y + 12 * e, 3.4 * e, (255, 255, 255))


GENTE = [('Caro', '¿Tienes cupo mañana?', '8:41', (226, 110, 130)), ('Luisa', 'jajaja listo', '8:20', (120, 150, 220)), ('Don Pepe', '¿Abres el domingo?', '7:58', (90, 160, 120)), ('Grupo del barrio', 'Foto', '7:41', (170, 130, 200)),
         ('Mafe', '¿Me agendas el sábado?', '7:12', (240, 170, 70)), ('Proveedor', 'Le llegó el pedido', '6:30', (110, 120, 135)), ('Tati', 'Gracias, quedó divino', '5:02', (90, 180, 190))]
QUEDAN = (0, 2, 4)


def fila(p, y, quien, marcado=0.0, lista=0.0, hecho=0.0, dx=0):
    n, msg, hora, c = GENTE[quien]
    if marcado: p.caja(0, y, PW, 140, 0, mezcla((255, 255, 255), (255, 232, 205), marcado))
    p.bola(70 + dx, y + 70, 43, c); p.texto(70 + dx, y + 43, n[0], 42, (255, 255, 255), NEGRA, 'c')
    if marcado > 0.5: p.bola(102 + dx, y + 100, 19, LISTO); p.chulo(91 + dx, y + 92, (255, 255, 255), 1, 4, 0.85)
    p.texto(134 + dx, y + 26, n, 34, TINTA, BOLD); lista or p.texto(PW - 28 + dx, y + 32, hora, 23, GRIS, SEMI, 'd')
    if hecho: p.chulo(136 + dx, y + 86, AZUL, hecho, 4); p.chulo(146 + dx, y + 86, AZUL, hecho, 4); p.texto(182 + dx, y + 78, 'Te guardé el cupo', 28, LISTO, BOLD)
    else: p.texto(134 + dx, y + 78, msg, 28, GRIS)
    if lista:
        e = rebote(lista * 1.5); w = 178 * e
        if e > 0.2: p.caja(PW - 28 - w + dx, y + 24, w, 42, 21, NARANJA); p.texto(PW - 28 - w / 2 + dx, y + 31, 'Por responder', max(6, int(22 * min(1, e))), (255, 255, 255), BOLD, 'c')
    p.linea([(134, y + 139), (PW, y + 139)], (234, 236, 238), 1)


def cabecera(p, titulo='Chats'): p.caja(0, 0, PW, 128, 0, VERDE); p.texto(32, 58, titulo, 44, (255, 255, 255), NEGRA); [p.bola(PW - 40, 72 + 13 * k, 4, (255, 255, 255)) for k in range(3)]


def fichas(p, activa=0.0, n=3):
    x = 24
    for k, s in enumerate(('Todos', 'No leídos', f'Por responder {n}' if n else 'Grupos' if n is None else 'Por responder')):
        w = p.ancho(s, 27, BOLD) + 40; a = (1 - activa) if k == 0 else activa if k == 2 else 0
        p.caja(x, 146, w, 58, 29, mezcla((236, 239, 241), NARANJA if k == 2 else (200, 236, 222), a)); p.texto(x + 20, 159, s, 27, mezcla((70, 78, 88), (255, 255, 255) if k == 2 else VERDE, a), BOLD); x += w + 14


# ---------------- pantallas (t = segundos dentro de la toma) ----------------
def s_mantener(t):
    p = Pluma((255, 255, 255)); k = suave((t - 1.25) / 0.15); cabecera(p); fichas(p, 0, None)
    for i in range(7): fila(p, 220 + 142 * i, i, marcado=k if i == 0 else 0)
    if 0.85 < t < 1.7:  # el dedo quieto: onda que se llena
        v = clamp((t - 0.85) / 0.45); o = Image.new('RGBA', p.im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(o); R = 190 * v; d.ellipse((860 - R, 580 - R, 860 + R, 580 + R), fill=(255, 140, 40, int(105 * (1 - suave((t - 1.3) / 0.35))))); p.im.alpha_composite(o); p.d = ImageDraw.Draw(p.im)
    if k:  # barra de arriba con las acciones
        y = -128 * (1 - rebote((t - 1.25) / 0.3)); p.caja(0, y, PW, 128, 0, (30, 42, 52)); p.texto(34, y + 56, '1', 44, (255, 255, 255), NEGRA)
        e = 1.25 + 0.22 * math.sin(max(0, t - 1.6) * 11) * math.exp(-1.2 * max(0, t - 1.6)); p.bola(418, y + 80, 44 * suave((t - 1.45) / 0.2), NARANJA); p.etiqueta(418 - 19 * e, y + 80 - 12 * e, (255, 255, 255), e)
        p.linea([(512, y + 66), (512, y + 96)], (200, 206, 212), 5); p.bola(512, y + 60, 9, (200, 206, 212)); [p.bola(PW - 44, y + 66 + 14 * j, 4, (200, 206, 212)) for j in range(3)]
    return p.im


def s_lista(t):
    p = Pluma((255, 255, 255)); cabecera(p); fichas(p, 0, 0); listo = suave((t - 1.95) / 0.1)
    for i in range(7): fila(p, 220 + 142 * i, i, marcado=1 - listo if i == 0 else 0, lista=clamp((t - 2.05) / 0.3) if i == 0 else 0)
    sube = rebote((t - 0.05) / 0.35) * (1 - suave((t - 1.95) / 0.18))
    if sube > 0.01:
        o = Image.new('RGBA', p.im.size, (10, 16, 24, int(120 * clamp(sube)))); p.im.alpha_composite(o); p.d = ImageDraw.Draw(p.im); y = PH - 860 * sube
        p.caja(0, y, PW, 1100, 40, (255, 255, 255)); p.caja(PW / 2 - 40, y + 16, 80, 8, 4, (210, 214, 218)); p.texto(PW / 2, y + 44, 'Agregar a una lista', 38, TINTA, NEGRA, 'c')
        for i, (s, c) in enumerate((('Favoritos', (226, 110, 130)), ('Clientes nuevos', (110, 150, 230)), ('Por responder', NARANJA))):
            yy = y + 120 + 112 * i; m = suave((t - 1.45) / 0.12) if i == 2 else 0
            if i == 2: b = rebote((t - 0.6) / 0.35); p.caja(20, yy - 8, PW - 40, 104, 26, mezcla((255, 255, 255), (255, 236, 214), b), NARANJA if b > 0.3 else None, 4)
            p.bola(74, yy + 44, 30, c); p.etiqueta(58, yy + 33, (255, 255, 255), 0.9); p.texto(124, yy + 24, s, 36, TINTA, BOLD); p.caja(PW - 92, yy + 22, 46, 46, 12, mezcla((255, 255, 255), LISTO, m), None if m > 0.5 else (170, 176, 184), 3)
            if m: p.chulo(PW - 83, yy + 39, (255, 255, 255), m, 5, 1.1)
    return p.im


def s_filtro(t):
    p = Pluma((255, 255, 255)); k = suave((t - 1.2) / 0.2); cabecera(p)
    for i in range(7):
        q = QUEDAN.index(i) if i in QUEDAN else None
        if q is None: fila(p, 220 + 142 * i, i, dx=-(PW + 60) * suave((t - 1.2 - 0.02 * i) / 0.28))
    for i in reversed(QUEDAN): q = QUEDAN.index(i); fila(p, mezcla(220 + 142 * i, 220 + 142 * q, rebote((t - 1.4) / 0.4)), i, lista=1)
    p.caja(0, 128, PW, 90, 0, (255, 255, 255)); fichas(p, k)
    return p.im


def s_contestas(t):
    p = Pluma((255, 255, 255)); cabecera(p); hechos = [clamp((t - a) / 0.22) for a in (0.5, 0.9, 1.3)]
    for q, i in enumerate(QUEDAN): fila(p, 220 + 142 * q, i, hecho=hechos[q], lista=0 if hechos[q] else 1)
    p.caja(0, 128, PW, 90, 0, (255, 255, 255)); fichas(p, 1, 3 - sum(h > 0 for h in hechos)); b = rebote((t - 1.6) / 0.35)
    if b: p.caja(PW / 2 - 200 * b, 700 - 10 * b, 400 * b, 120 * b, 60 * b, LISTO); p.texto(PW / 2, 728, '¡Al día!', max(4, int(52 * b)), (255, 255, 255), NEGRA, 'c')
    return p.im


def globo(p, y, ls, mia, k, hora):
    if k <= 0: return
    e = max(0.05, k); w = max(p.ancho(s, 33) for s in ls) + 46; h = 44 * len(ls) + 56; x = PW - 24 - w * e if mia else 24
    p.caja(x, y + h * (1 - e) / 2, w * e, h * e, 26 * e, (214, 250, 206) if mia else (255, 255, 255))
    if e > 0.8:
        for i, s in enumerate(ls): p.texto(x + 22, y + 14 + 44 * i, s, 33)
        p.texto(x + w - 20 - (40 if mia else 0), y + h - 33, hora, 20, GRIS, SEMI, 'd')
        if mia: p.chulo(x + w - 52, y + h - 27, AZUL, 1, 3, 0.7); p.chulo(x + w - 44, y + h - 27, AZUL, 1, 3, 0.7)


def s_agente(t):
    p = Pluma((236, 229, 219)); p.caja(0, 0, PW, 142, 0, VERDE); p.bola(70, 86, 40, GENTE[4][3]); p.texto(70, 60, 'M', 40, (255, 255, 255), NEGRA, 'c'); p.texto(128, 48, 'Mafe', 36, (255, 255, 255), BOLD); p.texto(128, 94, 'en línea', 24, (205, 235, 226))
    globo(p, 176, ['Hola, ¿tienes cupo', 'mañana?'], False, rebote((t + 0.2) / 0.3), '11:42 p. m.')
    if 0.35 < t < 0.85: p.caja(PW - 164, 350, 140, 70, 34, (214, 250, 206)); [p.bola(PW - 124 + 30 * i, 385 - 8 * max(0, math.sin(t * 13 - i)), 8, (110, 150, 120)) for i in range(3)]
    globo(p, 346, ['¡Hola, Mafe! Sí. Tengo', '10:00 a. m. o 3:00 p. m.', '¿Cuál te guardo?'], True, rebote((t - 0.85) / 0.3), '11:42 p. m.')
    globo(p, 560, ['¡A las 3!'], False, rebote((t - 1.65) / 0.3), '11:43 p. m.'); globo(p, 686, ['Lista tu cita: 3:00 p. m.'], True, rebote((t - 2.15) / 0.3), '11:43 p. m.')
    return p.im


# ---------------- lienzo ----------------
@lru_cache(None)
def fondo(c1, c2, forma, c3):
    im = Image.new('RGB', (1, H)); im.putdata([col(mezcla(c1, c2, y / H)) for y in range(H)]); im = im.resize((W, H)).convert('RGBA')
    g = Image.new('RGBA', (W, H + 240), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    for j in range(-1, 12):
        for i in range(-1, 7):
            x, y = i * 200 + (j % 2) * 100, j * 180
            if forma == 'globos': d.rounded_rectangle((x, y, x + 92, y + 58), 20, fill=c3); d.polygon([(x + 16, y + 50), (x + 16, y + 80), (x + 44, y + 54)], fill=c3)
            else: r = 3 + (i * 7 + j * 3) % 4; d.ellipse((x + 60 - r, y + 30 - r, x + 60 + r, y + 30 + r), fill=c3)
    return im, g


def pon_fondo(t, c1, c2, forma='globos', c3=(255, 255, 255, 26)):
    im, g = fondo(c1, c2, forma, c3); im = im.copy(); dy = int((t * 46) % 360) - 360 if forma == 'globos' else 0
    capa = g if not dy else None
    if forma == 'globos': im.alpha_composite(g.crop((0, 0, W, H)), (0, 0)) if dy == 0 else [im.alpha_composite(g.crop((0, max(0, -y), W, min(g.height, H - y))), (0, max(0, y))) for y in (dy, dy + 1800) if y < H]
    else: im.alpha_composite(capa.crop((0, 0, W, H)))
    return im


def celular(im, pantalla, cx, cy, esc=1.0, rot=0.0):
    w, h = PW, PH; m = 18; c = Image.new('RGBA', ((w + 2 * m) * 2, (h + 2 * m) * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(c); d.rounded_rectangle((0, 0, c.width - 1, c.height - 1), 140, fill=(20, 22, 30, 255))
    masc = Image.new('L', pantalla.size, 0); ImageDraw.Draw(masc).rounded_rectangle((0, 0, pantalla.width - 1, pantalla.height - 1), 108, fill=255); c.paste(pantalla, (m * 2, m * 2), masc); d.rounded_rectangle((c.width / 2 - 90, 58, c.width / 2 + 90, 96), 19, fill=(20, 22, 30, 255))
    c = c.resize((int(c.width / 2 * esc), int(c.height / 2 * esc)), Image.LANCZOS)
    if abs(rot) > 0.05: c = c.rotate(rot, Image.BICUBIC, expand=True)
    x, y = int(cx - c.width / 2), int(cy - c.height / 2); s = Image.new('L', (c.width // 8 + 20, c.height // 8 + 20), 0); s.paste(c.getchannel('A').resize((c.width // 8, c.height // 8)), (10, 10)); s = s.filter(ImageFilter.GaussianBlur(5)).resize((s.width * 8, s.height * 8), Image.BICUBIC).point(lambda v: int(v * 0.42))
    neg = Image.new('RGBA', s.size, (10, 8, 30, 0)); neg.putalpha(s); pega(im, neg, x - 80 + 14, y - 80 + 34); pega(im, c, x, y)


def pega(im, c, x, y):
    x, y = int(x), int(y); a, b = max(0, -x), max(0, -y); r = c.crop((a, b, min(c.width, W - x), min(c.height, H - y)))
    if r.width > 0 and r.height > 0: im.alpha_composite(r, (x + a, y + b))


def dedo(im, x, y, aprieta=0.0):
    """La pata de Lion que toca la pantalla: la punta queda en (x, y)."""
    e = 2; c = Image.new('RGBA', (900 * e, 1300 * e), (0, 0, 0, 0)); d = ImageDraw.Draw(c); P, O = (250, 190, 104, 255), (205, 120, 40, 255); b = lambda *a, **k: d.rounded_rectangle([v * e for v in a], **k)
    d.polygon([(v * e, w * e) for v, w in ((120, 300), (330, 260), (900, 1300), (560, 1300))], fill=(34, 53, 110, 255)); b(96, 170, 316, 380, radius=100 * e, fill=P, outline=O, width=7 * e)
    for k, (dx, dy) in enumerate(((150, 150), (212, 140), (268, 160))): b(dx, dy, dx + 66, dy + 110, radius=33 * e, fill=P, outline=O, width=7 * e)
    b(62, 26 + 16 * aprieta, 136, 280, radius=37 * e, fill=P, outline=O, width=7 * e); b(84, 200, 250, 340, radius=60 * e, fill=P); c = c.resize((900, 1300), Image.LANCZOS); pega(im, c, x - 99, y - 30)


def lion(im, ruta, i, x, pies, ancho):
    f = os.path.join(ruta, f'{i:04d}.png')
    if not os.path.exists(f):
        l = sorted(q for q in os.listdir(ruta) if q.endswith('.png')) if os.path.isdir(ruta) else []
        if not l: return
        f = os.path.join(ruta, max((q for q in l if q <= f'{i:04d}.png'), default=l[0]))
    c = Image.open(f).convert('RGBA'); a = c.getchannel('A'); from PIL import ImageEnhance
    c = ImageEnhance.Contrast(ImageEnhance.Color(c.convert('RGB')).enhance(1.2)).enhance(1.06).convert('RGBA'); c.putalpha(a); c = c.resize((ancho, ancho * 16 // 9), Image.LANCZOS)
    g = c.getchannel('A').resize((ancho // 4, ancho * 4 // 9)).filter(ImageFilter.MaxFilter(5)).resize(c.size, Image.BICUBIC); b = Image.new('RGBA', c.size, (255, 255, 255, 0)); b.putalpha(g.filter(ImageFilter.GaussianBlur(1.5)))  # borde blanco de calcomanía
    pega(im, b, x - ancho / 2, pies - c.height); pega(im, c, x - ancho / 2, pies - c.height)


def entrada(t, desde=1): return 700 * desde * (1 - rebote((t + 0.12) / 0.45))


def esc_mantener(t, i, R):
    im = pon_fondo(t, (126, 87, 226), (75, 45, 160)); k = suave((t - 1.6) / 0.35); celular(im, s_mantener(t), 690 + entrada(t) * 0.6, CY + 6 * math.sin(t * 3), 0.98 + 0.05 * suave(t / 2.6), 9 * (1 - rebote((t + 0.12) / 0.5)) + 1.5 * math.sin(t * 2))
    q = suave((t - 0.45) / 0.35); s = suave((t - 1.75) / 0.3); dedo(im, mezcla(1000, mezcla(815, 1120, s), q), mezcla(1500, mezcla(595, 1300, s), q), 1 if 0.85 < t < 1.45 else 0); lion(im, R, i, 236, 2010, 730); return im


def esc_lista(t, i, R):
    im = pon_fondo(t, (255, 170, 60), (240, 105, 40)); celular(im, s_lista(t), 690, CY + 6 * math.sin(t * 3), 1.03, 1.5 * math.sin(t * 2 + 1)); q = suave((t - 0.8) / 0.4); s = suave((t - 1.8) / 0.3)
    dedo(im, mezcla(1050, mezcla(925, 1140, s), q), mezcla(1560, mezcla(1035, 1550, s), q), 1 if 1.38 < t < 1.6 else 0); lion(im, R, i, 236, 2010, 730); return im


def esc_filtro(t, i, R):
    im = pon_fondo(t, (24, 170, 160), (10, 105, 120)); z = suave((t - 0.2) / 0.8); celular(im, s_filtro(t), 690, CY + 6 * math.sin(t * 3), 1.0 + 0.06 * z, -1.5 * math.sin(t * 2)); q = suave((t - 0.45) / 0.45); s = suave((t - 1.45) / 0.3)
    dedo(im, mezcla(1050, mezcla(800, 1140, s), q), mezcla(1400, mezcla(445, 1350, s), q), 1 if 1.08 < t < 1.32 else 0); lion(im, R, i, 236, 2010, 730); return im


def esc_contestas(t, i, R):
    im = pon_fondo(t, (64, 140, 240), (32, 84, 190)); celular(im, s_contestas(t), 690, CY + 6 * math.sin(t * 3), 1.06, 1.2 * math.sin(t * 2)); d = ImageDraw.Draw(im)
    for k, a in enumerate((0.5, 0.9, 1.3)):  # avioncitos de papel que salen con cada respuesta
        w = (t - a) / 0.6
        if 0 < w < 1: x, y = 930 + 60 * w, 530 + 150 * k - 520 * w * w - 40 * w; d.polygon([(x, y), (x - 74, y + 22), (x - 44, y + 34), (x - 40, y + 66)], fill=NARANJA); d.line([(x, y), (x - 44, y + 34)], fill=(255, 255, 255), width=4)
    lion(im, R, i, 236, 2010, 730); return im


def esc_agente(t, i, R):
    im = pon_fondo(t, (24, 26, 74), (60, 44, 120), 'estrellas', (255, 255, 255, 150)); d = ImageDraw.Draw(im); d.ellipse((90, 300, 270, 480), fill=(255, 244, 205)); d.ellipse((140, 280, 310, 450), fill=(28, 28, 78))
    celular(im, s_agente(t), 690, CY + 6 * math.sin(t * 2), 1.0 + 0.03 * suave(t / 3), 1.2 * math.sin(t * 1.6))
    lion(im, R, i, 236, 2010, 730); d = ImageDraw.Draw(im)
    for k in range(3): v = (t * 0.5 + k / 3) % 1; d.text((90 - 40 * v + 14 * math.sin(v * 9), 940 - 300 * v), 'Z', font=fu(NEGRA, int(50 + 60 * v)), fill=(205, 220, 255), stroke_width=5, stroke_fill=(30, 30, 80))
    return im


def esc_cierre(t, i, R):
    im = pon_fondo(t, (255, 176, 58), (238, 92, 48)); d = ImageDraw.Draw(im)
    for k, (s, c) in enumerate((('Al agendar', (255, 255, 255)), ('El día antes', (214, 250, 206)), ('Si no llegó', (255, 236, 190)))):  # los 3 mensajes, en abanico detrás de Lion
        e = rebote((t - 1.75 - 0.18 * k) / 0.4)
        if e > 0.02:
            c0 = Image.new('RGBA', (340 * 2, 230 * 2), (0, 0, 0, 0)); q = ImageDraw.Draw(c0); q.rounded_rectangle((4, 4, 676, 400), 60, fill=c + (255,)); q.polygon([(90, 380), (90, 456), (180, 390)], fill=c + (255,)); q.ellipse((40, 40, 140, 140), fill=NARANJA + (255,)); q.text((90, 48), str(k + 1), font=fu(NEGRA, 72), fill='white', anchor='ma'); q.text((166, 60), s, font=fu(BOLD, 56), fill=TINTA)
            for j, l in enumerate((560, 430)): q.rounded_rectangle((50, 190 + 70 * j, 50 + l, 222 + 70 * j), 16, fill=(150, 160, 170, 120))
            c0 = c0.resize((max(2, int(340 * e)), max(2, int(230 * e))), Image.LANCZOS).rotate((14, 0, -14)[k] + 2 * math.sin(t * 4 + k), Image.BICUBIC, expand=True); pega(im, c0, (210, 540, 870)[k] - c0.width / 2, (715, 690, 715)[k] - c0.height / 2 + 8 * math.sin(t * 3 + k))
    lion(im, R, i, 540, 1950, 760); d = ImageDraw.Draw(im); g = 'GUÍA'; an = [d.textlength(c, font=fu(NEGRA, 270)) + 26 for c in g]; x0 = (W - sum(an) + 26) / 2; xs = [x0 + sum(an[:k]) for k in range(4)]
    for k, ch in enumerate(g):
        e = rebote((t - 0.3 - 0.09 * k) / 0.4)
        if e > 0: y = mezcla(-300, 215, e) + 8 * math.sin(t * 5 + k); [d.text((xs[k] + o, y + o), ch, font=fu(NEGRA, 270), fill=f, stroke_width=14, stroke_fill=b) for o, f, b in ((12, (120, 40, 20), (120, 40, 20)), (0, (255, 255, 255), (150, 50, 20)))]
    y = 1920 - 296 * rebote((t - 1.3) / 0.35); d.rounded_rectangle((90, y, 990, y + 120), 60, fill=(255, 255, 255)); d.ellipse((108, y + 18, 192, y + 102), fill=NARANJA); n = int(clamp((t - 1.7) / 0.5) * 4); s = g[:n] if n else 'Comenta aquí'
    d.text((220, y + 34), s + ('|' if n and int(t * 5) % 2 else ''), font=fu(BOLD, 46), fill=TINTA if n else GRIS); p = 1 + 0.12 * math.sin(max(0, t - 2.3) * 12) * (t > 2.3); d.ellipse((924 - 44 * p, y + 60 - 44 * p, 924 + 44 * p, y + 60 + 44 * p), fill=(47, 155, 255)); d.polygon([(908, y + 38), (950, y + 60), (908, y + 82)], fill=(255, 255, 255)); return im


ESCENAS = {'mantener': esc_mantener, 'lista': esc_lista, 'filtro': esc_filtro, 'contestas': esc_contestas, 'agente': esc_agente, 'cierre': esc_cierre}


def uno(a): i, ide, fps, rec, sal = a; ESCENAS[ide](i / fps, i, os.path.join(rec, ide)).convert('RGB').save(os.path.join(sal, ide, f'{i:04d}.png'), compress_level=1)


def main(plan_ruta, recortes, salida, solo=None, sueltos=None):
    plan = json.load(open(plan_ruta, encoding='utf-8')); cola = []
    for tm in plan['tomas']:
        if tm['id'] not in ESCENAS or (solo and solo != 'todas' and tm['id'] != solo): continue
        os.makedirs(os.path.join(salida, tm['id']), exist_ok=True); cola += [(i, tm['id'], plan['fps'], recortes, salida) for i in ([int(x) for x in sueltos.split(',')] if sueltos else range(tm['cuadros']))]
    with ProcessPoolExecutor(min(4, os.cpu_count() or 1)) as ex: list(ex.map(uno, cola, chunksize=4))
    print('listo', len(cola))


if __name__ == '__main__': main(*sys.argv[1:6])
