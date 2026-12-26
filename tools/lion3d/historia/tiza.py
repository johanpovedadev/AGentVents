"""Las tomas de tiza: un tablero verde donde la mano de Lion va dibujando (sin Blender).

    python3 tiza.py <plan.json> <carpeta_salida> [toma] [cuadros sueltos]

En fácil: cada dibujo es una lista de rayas; se van trazando poquito a poco y la mano sigue la punta de la tiza, para
que uno se quede mirando qué va a salir.
En técnico: trazos como polilíneas con temblor y grano de tiza (ruido multiplicativo), revelados por longitud de arco.
Todo original, dibujado con Pillow y numpy. Truco para recordarlo: "la mano siempre va adelante de la raya".
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__)); W, H = 1080, 1920
MANO = os.path.join(AQUI, 'mano-tiza.png'); PUNTA = (52, 48)  # dónde queda la punta de la tiza en la imagen de la mano
BLANCO, AMAR, ROJO, VERDE = (244, 243, 232), (255, 214, 92), (255, 122, 108), (150, 232, 160)
rng = np.random.default_rng(5)
suave = lambda x: (lambda k: k * k * (3 - 2 * k))(max(0.0, min(1.0, x)))


def tablero():
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    luz = 1.12 - 0.42 * (((x - W / 2) / W) ** 2 + ((y - H * 0.42) / H) ** 2) * 2.2
    base = np.stack([32 * luz, 74 * luz, 62 * luz], -1)
    borron = np.asarray(Image.fromarray((rng.random((60, 34)) * 255).astype('uint8')).resize((W, H), Image.BICUBIC), np.float32) / 255
    rayas = np.asarray(Image.fromarray((rng.random((240, 12)) * 255).astype('uint8')).resize((W, H), Image.BICUBIC).rotate(18, Image.BICUBIC), np.float32) / 255
    base += (borron[..., None] - 0.4) * 16 + (rayas[..., None] - 0.5) * 7 + rng.normal(0, 1.6, (H, W, 1))
    img = Image.fromarray(np.clip(base, 0, 255).astype('uint8')); d = ImageDraw.Draw(img)
    for c, m in (((120, 74, 40), 0), ((152, 98, 56), 12), ((96, 58, 30), 30)): d.rectangle((m, m, W - m - 1, H - m - 1), outline=c, width=20)
    return img


GRANO = np.clip(rng.normal(0.86, 0.2, (H, W)), 0.25, 1).astype(np.float32)
GRANO *= np.where(np.asarray(Image.fromarray((rng.random((H // 3, W // 3)) * 255).astype('uint8')).resize((W, H), Image.BILINEAR)) < 58, 0.35, 1.0)


def arco(cx, cy, rx, ry, a0, a1, n=40): return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def tembloroso(pts, semilla, amp=2.2):
    r = np.random.default_rng(semilla); denso = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(1, int(math.hypot(x1 - x0, y1 - y0) / 9)); denso += [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n)]
    denso.append(pts[-1]); a = np.array(denso); k = np.ones(7) / 7
    for e in (0, 1): a[:, e] += np.convolve(np.pad(r.normal(0, amp * 2.2, len(a)), 3, 'edge'), k, 'valid')
    return [tuple(p) for p in a]


class Raya:
    def __init__(self, pts, color=BLANCO, ancho=9, peso=None):
        self.pts = tembloroso(pts, len(pts) * 7 + int(pts[0][0])); self.color, self.ancho = color, ancho
        self.largo = sum(math.dist(a, b) for a, b in zip(self.pts, self.pts[1:])); self.peso = peso or self.largo ** 0.6 + 6

    def parte(self, k):
        n = max(2, int(len(self.pts) * k)); return self.pts[:n]


def silla(cx, cy, e=1.0, color=BLANCO):
    q = lambda x, y: (cx + x * e, cy + y * e)
    return [Raya([q(-62, -150), q(-70, 10), q(66, 10), q(58, -150), q(40, -172), q(-44, -172), q(-62, -150)], color), Raya([q(-88, 14), q(86, 14), q(80, 58), q(-82, 58), q(-88, 14)], color),
            Raya([q(-70, -40), q(-112, -40), q(-108, 14)], color), Raya([q(66, -40), q(110, -40), q(104, 14)], color), Raya([q(0, 58), q(0, 128)], color, 13), Raya([q(-66, 146), q(0, 126), q(66, 146), q(-66, 146)], color)]


def dibujar(img, rayas, avance, fuera=1.0):
    """Traza las rayas hasta `avance` (0..1 por peso). Devuelve la punta actual o None si ya terminó."""
    termino = avance >= 0.999; total = sum(r.peso for r in rayas); va = avance * total; punta = None; capa = {}
    for r in rayas:
        if va <= 0: break
        k = 1 if termino else min(1, va / r.peso); p = r.parte(k); m = capa.setdefault(r.color, Image.new('L', (W, H), 0)); d = ImageDraw.Draw(m)
        d.line(p, fill=255, width=r.ancho, joint='curve')
        for q in (p[0], p[-1]): d.ellipse((q[0] - r.ancho / 2, q[1] - r.ancho / 2, q[0] + r.ancho / 2, q[1] + r.ancho / 2), fill=255)
        if k < 1: punta = p[-1]
        va -= r.peso
    for color, m in capa.items(): pintar(img, m, color, fuera)
    return punta


def pintar(img, mascara, color, fuerza=1.0):
    m = np.asarray(mascara.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255; halo = np.asarray(mascara.filter(ImageFilter.GaussianBlur(7)), np.float32) / 255
    a = np.clip(m * GRANO * 0.97 + halo * 0.10, 0, 1)[..., None] * fuerza; base = np.asarray(img, np.float32)
    img.paste(Image.fromarray((base * (1 - a) + np.array(color, np.float32) * a).astype('uint8')))


def letrero(img, texto, cx, cy, tam, color, k=1.0, fuerza=1.0):
    """Texto de tiza que aparece de izquierda a derecha. Devuelve la punta mientras se escribe."""
    fu = ImageFont.truetype(os.path.join(AQUI, 'ComicNeue-Bold.otf'), tam)
    m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m); an = d.textlength(texto, font=fu); x0 = cx - an / 2
    d.text((x0, cy - tam * 0.6), texto, font=fu, fill=255)
    if k < 1: ImageDraw.Draw(m).rectangle((x0 + an * k, 0, W, H), fill=0)
    if k > 0: pintar(img, m, color, fuerza)
    return (x0 + an * k, cy + 18 * math.sin(k * 40)) if 0 < k < 1 else None


def mano(img, punta, t):
    if not punta or not os.path.exists(MANO): return
    m = Image.open(MANO).convert('RGBA'); img.paste(m, (int(punta[0] - PUNTA[0] + 3 * math.sin(t * 40)), int(punta[1] - PUNTA[1])), m)


CENTROS = ((330, 560), (750, 560), (330, 1010), (750, 1010))


def cuatro_sillas(img, t, dur):
    """Se dibujan cuatro sillas vacías: la gente que faltaba."""
    rayas = [r for c in CENTROS for r in silla(*c)]; av = min(1, 0.05 + t / (dur - 0.12))
    return dibujar(img, rayas, av)


def dato(img, t, dur):
    """Un trapo borra una silla y en su lugar queda la clienta sentada. −25 % de faltas."""
    b = suave((t - 0.15) / 0.5)
    for i, c in enumerate(CENTROS[:3]): dibujar(img, silla(*c), 1)
    cx, cy = CENTROS[3]
    if b < 1: dibujar(img, silla(cx, cy), 1, 1 - 0.92 * b)
    polvo = Image.new('L', (W, H), 0); ImageDraw.Draw(polvo).ellipse((cx - 150, cy - 200, cx + 150, cy + 170), fill=int(46 * min(1, b * 1.4) * (1 - 0.5 * suave((t - 0.8) / 0.8)))); pintar(img, polvo.filter(ImageFilter.GaussianBlur(26)), BLANCO, 0.6)
    caraf = [Raya(arco(cx, cy - 95, 66, 62, -200, 170), AMAR), Raya([(cx - 52, cy - 134), (cx - 56, cy - 192), (cx - 14, cy - 156)], AMAR), Raya([(cx + 52, cy - 134), (cx + 56, cy - 192), (cx + 14, cy - 156)], AMAR),
             Raya(arco(cx - 24, cy - 104, 7, 10, 0, 360, 10), AMAR, 8), Raya(arco(cx + 24, cy - 104, 7, 10, 0, 360, 10), AMAR, 8), Raya(arco(cx, cy - 86, 24, 18, 15, 165, 14), AMAR, 8),
             Raya([(cx - 34, cy - 32), (cx - 96, cy + 92), (cx + 96, cy + 92), (cx + 34, cy - 32)], AMAR), Raya([(cx, cy + 92), (cx, cy + 136)], AMAR, 13), Raya([(cx - 60, cy + 150), (cx, cy + 134), (cx + 60, cy + 150), (cx - 60, cy + 150)], AMAR)]
    punta = dibujar(img, caraf, suave((t - 0.62) / 0.75) if t > 0.62 else 0)
    k = min(1, max(0, (t - 1.35) / 0.4)); p2 = letrero(img, '−25 % de faltas', W / 2, 262, 132, AMAR, k)
    p3 = dibujar(img, [Raya([(170, 345), (540, 358), (915, 340)], ROJO, 13)], min(1, max(0, (t - 1.78) / 0.2))) if t > 1.78 else None
    letrero(img, 'Citas médicas con recordatorio · BMJ Open, 2016', W / 2, 1250, 42, BLANCO, 1, 0.85 * suave((t - 1.2) / 0.3))
    if b > 0 and t < 0.66:  # el borrador
        d = ImageDraw.Draw(img); x = cx + 110 * math.sin(t * 26); y = cy - 150 + 300 * b
        d.rounded_rectangle((x - 95, y - 38, x + 95, y + 38), 14, fill=(66, 74, 92)); d.rounded_rectangle((x - 95, y - 60, x + 95, y - 8), 14, fill=(214, 160, 92))
    return punta or p2 or p3


TOMAS = {'tiza-sillas': cuatro_sillas, 'tiza-dato': dato}


def main(plan_ruta, salida, solo=None, sueltos=None):
    plan = json.load(open(plan_ruta, encoding='utf-8')); fondo = tablero()
    for tm in plan['tomas']:
        if tm['id'] not in TOMAS or (solo and tm['id'] != solo): continue
        d = os.path.join(salida, tm['id']); os.makedirs(d, exist_ok=True)
        for i in ([int(x) for x in sueltos.split(',')] if sueltos else range(tm['cuadros'])):
            t = i / plan['fps']; img = fondo.copy(); p = TOMAS[tm['id']](img, t, tm['cuadros'] / plan['fps']); mano(img, p, t); img.save(os.path.join(d, f'{i:04d}.png'))


if __name__ == '__main__': main(*sys.argv[1:5])
