"""Dibuja a Lion (el de traje azul) en capas para animarlo en Remotion: cabezas con expresiones y cuerpos con poses.

En fácil: en vez de un solo dibujo, Lion queda partido en dos calcomanías: la cabeza y el cuerpo. Así la cabeza
puede inclinarse, rebotar o cambiar de cara mientras el cuerpo hace otra cosa, como en los dibujos animados.
Todas las capas usan el mismo lienzo (600 x 860), así que encajan solas una encima de otra.

En técnico: capas PNG con transparencia, alineadas en el mismo sistema de coordenadas; la cara se arma con piezas
(ojos, cejas, boca) que se combinan por expresión. Lion es un personaje original de Johan.

Uso: python3 tools/dibujarLionExpresiones.py [carpeta]   (por defecto remotion/public/lion/)
Necesita Pillow y numpy. Los PNG ya están en el repo; esto solo sirve para cambiarlos o agregar expresiones.
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

S = 3                      # se dibuja 3 veces más grande y se reduce: bordes suaves
W, H = 600, 860
OUT = (64, 32, 14)
CX, CABEZA_Y, CUERPO_Y = 300, 330, 470
FUENTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

MIEL = (255, 206, 110); MIEL_OSC = (236, 160, 62)
MELENA1 = (214, 104, 30); MELENA2 = (245, 150, 45); ORO = (255, 214, 120)
HOCICO = (255, 241, 210)
TRAJE, TRAJE_OSC, PANTALON = (36, 60, 110), (18, 30, 62), (74, 74, 86)

# Cada expresión es una mezcla de piezas: ojos, cejas, boca y hacia dónde mira (pupilas).
EXPRESIONES = {
    'neutral':     dict(ojos='normal', cejas='normal', boca='sonrisa'),
    'hablando':    dict(ojos='normal', cejas='normal', boca='abierta'),
    'parpadeo':    dict(ojos='cerrados', cejas='normal', boca='sonrisa'),
    'feliz':       dict(ojos='feliz', cejas='arriba', boca='grande'),
    'sorprendido': dict(ojos='grandes', cejas='muy_arriba', boca='o'),
    'preocupado':  dict(ojos='normal', cejas='preocupadas', boca='ondulada', mira=(0, 4)),
    'cansado':     dict(ojos='cansados', cejas='caidas', boca='plana', mira=(0, 4)),
    'pensando':    dict(ojos='normal', cejas='una_arriba', boca='lado', mira=(5, -5)),
    'celebrando':  dict(ojos='estrella', cejas='arriba', boca='grande'),
    'decidido':    dict(ojos='decididos', cejas='bravas', boca='lado'),
    'picaro':      dict(ojos='guino', cejas='normal', boca='lado'),
}
POSES = {
    'abajo': ('abajo', 'abajo'),
    'saludo': ('abajo', 'saludo'),
    'telefono': ('abajo', 'telefono'),
    'arriba': ('saludo', 'saludo'),
}


def P(v):
    return v * S


class Lienzo:
    def __init__(self):
        self.img = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))

    def mascara(self, dibujar):
        m = Image.new('L', (W * S, H * S), 0)
        dibujar(ImageDraw.Draw(m))
        return m

    def pintar(self, m, pintura, borde=OUT, grosor=3.2, sombra=None):
        if sombra:
            dx, dy, a = sombra
            sm = m.filter(ImageFilter.GaussianBlur(P(6))).point(lambda v: int(v * a))
            capa = Image.new('RGBA', self.img.size, (40, 20, 10, 0)); capa.putalpha(sm)
            self.img.alpha_composite(capa, (int(P(dx)), int(P(dy))))
        if borde:
            dm = m.filter(ImageFilter.MaxFilter(int(P(grosor)) * 2 + 1))
            capa = Image.new('RGBA', self.img.size, borde + (255,)); capa.putalpha(dm)
            self.img.alpha_composite(capa)
        capa = pintura() if callable(pintura) else Image.new('RGBA', self.img.size, pintura + (255,))
        capa = capa.copy(); capa.putalpha(m)
        self.img.alpha_composite(capa)

    def luz(self, m, cx, cy, r, color=(255, 255, 255), fuerza=0.35):
        yy, xx = np.mgrid[0:H * S, 0:W * S]
        d = np.sqrt((xx - P(cx)) ** 2 + (yy - P(cy)) ** 2) / P(r)
        a = np.clip(1 - d, 0, 1) ** 1.6 * fuerza * 255
        a = np.minimum(a.astype(np.uint8), np.array(m))
        capa = Image.new('RGBA', self.img.size, color + (255,)); capa.putalpha(Image.fromarray(a.astype(np.uint8)))
        self.img.alpha_composite(capa)

    def guardar(self, ruta):
        self.img.resize((W, H), Image.LANCZOS).save(ruta)


def lineal(c1, c2, y0, y1):
    def f():
        t = np.clip((np.arange(H * S) - P(y0)) / max(1, P(y1 - y0)), 0, 1)[:, None]
        arr = np.array(c1)[None, None, :] * (1 - t[..., None]) + np.array(c2)[None, None, :] * t[..., None]
        return Image.fromarray(np.repeat(arr, W * S, axis=1).astype(np.uint8), 'RGB').convert('RGBA')
    return f


def radial(c1, c2, cx, cy, r):
    def f():
        yy, xx = np.mgrid[0:H * S, 0:W * S]
        t = np.clip(np.sqrt((xx - P(cx)) ** 2 + (yy - P(cy)) ** 2) / P(r), 0, 1)[..., None]
        return Image.fromarray((np.array(c1) * (1 - t) + np.array(c2) * t).astype(np.uint8), 'RGB').convert('RGBA')
    return f


def elipse(cx, cy, rx, ry):
    return lambda d: d.ellipse([P(cx - rx), P(cy - ry), P(cx + rx), P(cy + ry)], fill=255)


def redondo(x0, y0, x1, y1, r):
    return lambda d: d.rounded_rectangle([P(x0), P(y0), P(x1), P(y1)], radius=P(r), fill=255)


def poligono(pts):
    return lambda d: d.polygon([(P(x), P(y)) for x, y in pts], fill=255)


def trazo(pts, ancho):
    """Línea gruesa con puntas redondas (cejas, bocas planas)."""
    def f(d):
        q = [(P(x), P(y)) for x, y in pts]
        d.line(q, fill=255, width=int(P(ancho)), joint='curve')
        for x, y in (q[0], q[-1]):
            d.ellipse([x - P(ancho) / 2, y - P(ancho) / 2, x + P(ancho) / 2, y + P(ancho) / 2], fill=255)
    return f


def arco(caja, a0, a1, ancho):
    return lambda d: d.arc([P(v) for v in caja], a0, a1, fill=255, width=int(P(ancho)))


def mechon(cx, cy, ang, r0, largo, ancho, curva=0.35):
    lado = []
    for signo in (1, -1):
        rango = range(41) if signo == 1 else range(40, -1, -1)
        for i in rango:
            t = i / 40
            w = ancho * math.sin(math.pi * t) ** 0.8 * (1 - 0.55 * t)
            rr = r0 + largo * t; a = ang + curva * t * t
            x = cx + math.cos(a) * rr; y = cy + math.sin(a) * rr
            lado.append((x - signo * math.sin(a) * w, y + signo * math.cos(a) * w))
    return poligono(lado)


def unir(*fs):
    return lambda d: [f(d) for f in fs]


def estrella(cx, cy, r):
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.45
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    return poligono(pts)


def piel(cx, cy):
    """La misma pintura de la cara: así los párpados no se notan como parche."""
    return radial((255, 222, 140), MIEL_OSC, cx - 25, cy - 30, 150)


def ojo(L, sx, cx, cy, tipo, mira):
    ex, ey = cx + sx * 32, cy - 2
    mx, my = mira
    if tipo == 'cerrados' or (tipo == 'guino' and sx == 1):
        L.pintar(L.mascara(arco((ex - 15, ey - 2, ex + 15, ey + 16), 200, 340, 5)), OUT, borde=None)
        return
    if tipo == 'feliz':
        L.pintar(L.mascara(arco((ex - 16, ey - 4, ex + 16, ey + 22), 200, 340, 6)), OUT, borde=None)
        return
    if tipo == 'estrella':
        L.pintar(L.mascara(estrella(ex, ey + 2, 19)), (255, 214, 40), borde=OUT, grosor=2.2)
        L.pintar(L.mascara(elipse(ex - 4, ey - 3, 3, 3)), (255, 255, 255), borde=None)
        return
    grande = tipo == 'grandes'
    rx, ry = (18, 22) if grande else (15, 18)
    L.pintar(L.mascara(elipse(ex, ey, rx, ry)), (255, 255, 255), grosor=2.4)
    ir = (7, 8) if grande else (10, 12)
    L.pintar(L.mascara(elipse(ex + 1 + mx, ey + 3 + my, *ir)), radial((140, 80, 30), (60, 30, 10), ex, ey + 8, 14), borde=None)
    L.pintar(L.mascara(elipse(ex + 1 + mx, ey + 4 + my, 4 if grande else 5, 5 if grande else 6)), (25, 12, 5), borde=None)
    L.pintar(L.mascara(elipse(ex + 5 + mx, ey - 3 + my, 4, 4)), (255, 255, 255), borde=None)
    L.pintar(L.mascara(elipse(ex - 3 + mx, ey + 9 + my, 2, 2)), (255, 255, 255), borde=None)
    if tipo == 'cansados':      # párpado a media asta
        L.pintar(L.mascara(redondo(ex - 18, ey - 22, ex + 18, ey + 1, 6)), piel(cx, cy), borde=None)
        L.pintar(L.mascara(trazo([(ex - 15, ey + 1), (ex + 15, ey + 1)], 4)), OUT, borde=None)
    if tipo == 'decididos':     # párpado inclinado hacia el centro
        adentro = -sx
        pts = [(ex - 19, ey - 24), (ex + 19, ey - 24), (ex + 19, ey - 4 + (6 if adentro > 0 else -6)),
               (ex - 19, ey - 4 + (-6 if adentro > 0 else 6))]
        L.pintar(L.mascara(poligono(pts)), piel(cx, cy), borde=None)


def ceja(L, sx, cx, cy, tipo):
    ex = cx + sx * 32
    if tipo == 'normal':
        a0, a1 = (205, 335) if sx < 0 else (200, 340)
        L.pintar(L.mascara(arco((ex - 16, cy - 42, ex + 16, cy - 20), a0, a1, 5)), MELENA1, borde=None)
        return
    adentro = ex - sx * 14   # punta hacia el centro de la cara
    afuera = ex + sx * 14
    y = {'arriba': (-40, -40), 'muy_arriba': (-50, -50), 'preocupadas': (-44, -32), 'caidas': (-30, -32),
         'bravas': (-26, -38), 'una_arriba': (-48, -46) if sx > 0 else (-34, -34)}[tipo]
    L.pintar(L.mascara(trazo([(adentro, cy + y[0]), (afuera, cy + y[1])], 6)), MELENA1, borde=None)


def boca(L, cx, cy, tipo):
    if tipo == 'sonrisa':
        L.pintar(L.mascara(arco((cx - 26, cy + 22, cx, cy + 52), 20, 150, 4)), OUT, borde=None)
        L.pintar(L.mascara(arco((cx, cy + 22, cx + 26, cy + 52), 30, 160, 4)), OUT, borde=None)
    elif tipo == 'abierta':
        L.pintar(L.mascara(lambda d: d.chord([P(cx - 24), P(cy + 30), P(cx + 24), P(cy + 72)], 0, 180, fill=255)), (130, 25, 35), grosor=2.5)
        L.pintar(L.mascara(elipse(cx, cy + 64, 13, 7)), (240, 110, 120), borde=None)
    elif tipo == 'grande':
        L.pintar(L.mascara(lambda d: d.chord([P(cx - 34), P(cy + 24), P(cx + 34), P(cy + 84)], 0, 180, fill=255)), (130, 25, 35), grosor=2.5)
        L.pintar(L.mascara(redondo(cx - 26, cy + 54, cx + 26, cy + 62, 3)), (255, 255, 255), borde=None)
        L.pintar(L.mascara(elipse(cx, cy + 75, 16, 8)), (240, 110, 120), borde=None)
    elif tipo == 'o':
        L.pintar(L.mascara(elipse(cx, cy + 56, 12, 15)), (130, 25, 35), grosor=2.5)
    elif tipo == 'plana':
        L.pintar(L.mascara(trazo([(cx - 16, cy + 50), (cx + 16, cy + 50)], 4)), OUT, borde=None)
    elif tipo == 'ondulada':
        pts = [(cx - 22 + i * 4, cy + 50 + 4 * math.sin(i * 1.3)) for i in range(12)]
        L.pintar(L.mascara(trazo(pts, 4)), OUT, borde=None)
    elif tipo == 'lado':
        L.pintar(L.mascara(arco((cx - 20, cy + 24, cx + 24, cy + 54), 20, 120, 4)), OUT, borde=None)
    else:
        raise ValueError(f'Boca desconocida: {tipo}')


def cabeza(L, expresion):
    e = EXPRESIONES[expresion]
    cx, cy = CX, CABEZA_Y
    n = 18
    for capa, (r0, largo, ancho, color) in enumerate([(70, 70, 34, MELENA1), (62, 56, 28, MELENA2)]):
        m = L.mascara(unir(*[mechon(cx, cy + 6, 2 * math.pi * i / n + capa * 0.17, r0, largo, ancho) for i in range(n)],
                           elipse(cx, cy + 6, r0 + 18, r0 + 14)))
        L.pintar(m, radial(color, tuple(int(c * 0.82) for c in color), cx, cy - 40, 170), sombra=(0, 6, 0.35) if capa == 0 else None, grosor=3)
        L.luz(m, cx - 40, cy - 60, 110, ORO, 0.45)
    for sx in (-1, 1):
        L.pintar(L.mascara(elipse(cx + sx * 64, cy - 66, 24, 22)), MIEL)
        L.pintar(L.mascara(elipse(cx + sx * 64, cy - 64, 12, 11)), MELENA2, borde=None)
    cara = L.mascara(elipse(cx, cy + 8, 88, 82))
    L.pintar(cara, piel(cx, cy), sombra=(0, 4, 0.25))
    L.luz(cara, cx - 30, cy - 30, 70, (255, 255, 255), 0.25)
    for sx in (-1, 1):
        L.luz(cara, cx + sx * 52, cy + 30, 20, (255, 120, 90), 0.45)
    L.pintar(L.mascara(unir(elipse(cx - 22, cy + 40, 30, 24), elipse(cx + 22, cy + 40, 30, 24))), HOCICO, borde=None)
    for sx in (-1, 1):
        ojo(L, sx, cx, cy, e['ojos'], e.get('mira', (0, 0)))
        ceja(L, sx, cx, cy, e['cejas'])
    L.pintar(L.mascara(poligono([(cx - 13, cy + 22), (cx + 13, cy + 22), (cx + 4, cy + 34), (cx - 4, cy + 34)])),
             radial((150, 70, 50), (70, 30, 20), cx, cy + 24, 20), grosor=1.5)
    L.pintar(L.mascara(elipse(cx - 4, cy + 25, 4, 2)), (255, 255, 255), borde=None)
    boca(L, cx, cy, e['boca'])
    for sx in (-1, 1):   # gafas de sol sobre la melena
        lente = L.mascara(redondo(cx + sx * 36 - 28, cy - 104, cx + sx * 36 + 28, cy - 74, 13))
        L.pintar(lente, lineal((40, 50, 70), (15, 15, 25), cy - 104, cy - 74), grosor=2.6)
        L.luz(lente, cx + sx * 36 - 12, cy - 98, 22, (180, 210, 255), 0.6)
    L.pintar(L.mascara(redondo(cx - 10, cy - 94, cx + 10, cy - 88, 3)), (30, 30, 40), grosor=1.5)


def telefono(L, x, y):
    L.pintar(L.mascara(redondo(x - 17, y - 32, x + 17, y + 28, 7)), lineal((60, 60, 75), (20, 20, 30), y - 32, y + 28), grosor=2.4)
    L.pintar(L.mascara(redondo(x - 12, y - 26, x + 12, y + 20, 4)), lineal((80, 200, 140), (30, 140, 100), y - 26, y + 20), borde=None)


def cuerpo(L, pose):
    izq, der = POSES[pose]
    cx, top = CX, CUERPO_Y
    L.pintar(L.mascara(arco((cx + 50, top + 150, cx + 170, top + 330), 250, 30, 11)), MELENA1, grosor=2.5)
    L.pintar(L.mascara(unir(*[mechon(cx + 160, top + 175, a, 2, 22, 11, 0.1) for a in (-2.4, -1.6, -0.8, 0)])), MELENA2, grosor=2.5)
    for sx in (-1, 1):
        L.pintar(L.mascara(redondo(cx + sx * 30 - 24, top + 160, cx + sx * 30 + 24, top + 320, 16)),
                 lineal(PANTALON, tuple(int(c * 0.75) for c in PANTALON), top + 160, top + 320), sombra=(0, 4, 0.2))
        z = L.mascara(unir(elipse(cx + sx * 36, top + 322, 36, 17), redondo(cx + sx * 36 - 30, top + 304, cx + sx * 36 + 30, top + 326, 10)))
        L.pintar(z, lineal((90, 55, 35), (54, 33, 21), top + 300, top + 340))
        L.luz(z, cx + sx * 30, top + 310, 18, (255, 255, 255), 0.35)
    torso = L.mascara(redondo(cx - 82, top, cx + 82, top + 190, 46))
    L.pintar(torso, lineal(TRAJE, TRAJE_OSC, top, top + 190), sombra=(0, 6, 0.3))
    L.luz(torso, cx - 40, top + 40, 90, (255, 255, 255), 0.18)
    L.pintar(L.mascara(poligono([(cx - 34, top + 2), (cx, top + 46), (cx + 34, top + 2)])), (255, 255, 255), grosor=2.4)
    manos = []
    for sx, modo in ((-1, izq), (1, der)):
        hx, hy = cx + sx * 84, top + 34
        mx, my = {'saludo': (cx + sx * 150, top - 60), 'telefono': (cx + sx * 140, top + 70)}.get(modo, (cx + sx * 104, top + 168))
        b = L.mascara(lambda d, hx=hx, hy=hy, mx=mx, my=my: (
            d.line([P(hx), P(hy), P(mx), P(my)], fill=255, width=P(46)),
            d.ellipse([P(hx - 23), P(hy - 23), P(hx + 23), P(hy + 23)], fill=255),
            d.ellipse([P(mx - 23), P(my - 23), P(mx + 23), P(my + 23)], fill=255)))
        L.pintar(b, lineal(TRAJE, TRAJE_OSC, top - 60, top + 170))
        manos.append((mx, my, modo))
    for mx, my, modo in manos:
        if modo == 'telefono':
            telefono(L, mx + 4, my - 24)
        L.pintar(L.mascara(elipse(mx, my, 22, 21)), radial((255, 222, 140), MIEL_OSC, mx - 6, my - 8, 30))
    x, y = cx - 40, top + 50   # insignia con la L
    L.pintar(L.mascara(elipse(x, y, 17, 17)), radial((255, 190, 80), (220, 110, 25), x - 5, y - 6, 24), borde=(255, 255, 255), grosor=2.2)
    capa = Image.new('RGBA', L.img.size, (0, 0, 0, 0))
    ImageDraw.Draw(capa).text((P(x - 7), P(y - 13)), 'L', fill=(255, 255, 255, 255), font=ImageFont.truetype(FUENTE, P(22)))
    L.img.alpha_composite(capa)


def main(carpeta):
    os.makedirs(carpeta, exist_ok=True)
    for nombre in EXPRESIONES:
        L = Lienzo(); cabeza(L, nombre); L.guardar(os.path.join(carpeta, f'cabeza-{nombre}.png'))
    for nombre in POSES:
        L = Lienzo(); cuerpo(L, nombre); L.guardar(os.path.join(carpeta, f'cuerpo-{nombre}.png'))
    print(f'{len(EXPRESIONES)} cabezas y {len(POSES)} cuerpos en {carpeta}')


if __name__ == '__main__':
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(raiz, 'remotion', 'public', 'lion'))
