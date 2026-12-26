"""Las pantallas del celular, cuadro por cuadro (chat genérico, sin logos de nadie).

    python3 pantallas.py <plan.json> <carpeta>   →  <carpeta>/<toma>/0000.png, 0001.png…

En técnico: Pillow dibuja un PNG por cuadro y Blender lo usa como textura que emite luz. Todo sale del tiempo t.
"""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
FUENTES = os.path.join(AQUI, '..', '..', '..', 'remotion', 'public', 'fuentes')
W, H = 640, 1290
f = lambda n, t: ImageFont.truetype(os.path.join(FUENTES, n), t)
NEGRA, BOLD, REG = 'InterDisplay-ExtraBold.otf', 'Inter-Bold.otf', 'Inter-SemiBold.otf'
FONDO, VERDE, MIA, SUYA, TINTA = (236, 229, 219), (18, 116, 98), (214, 250, 206), (255, 255, 255), (24, 28, 36)


def rebote(x):
    if x <= 0: return 0.0
    return 1.0 if x >= 1 else 1 - math.exp(-6 * x) * math.cos(9 * x)


def lineas(d, texto, fu, ancho):
    r = []
    for parte in texto.split('\n'):
        a = ''
        for p in parte.split():
            q = (a + ' ' + p).strip()
            if d.textlength(q, font=fu) <= ancho: a = q
            else: r.append(a); a = p
        r.append(a)
    return r


def globo(img, y, texto, mia, k, tam=50, hora='', chulos=0, resalta=False):
    """Un mensaje que entra con rebote. chulos: 0 nada, 1 gris, 2 azul. Devuelve la y de abajo."""
    fu = f(REG, tam); d = ImageDraw.Draw(img); ls = lineas(d, texto, fu, 440)
    an = max(d.textlength(l, font=fu) for l in ls) + 60; al = len(ls) * (tam + 12) + 70; an = max(an, 210)
    if k <= 0: return y + al + 26
    capa = Image.new('RGBA', (int(an) + 20, int(al) + 20), (0, 0, 0, 0)); c = ImageDraw.Draw(capa)
    c.rounded_rectangle((6, 10, an + 8, al + 10), 34, fill=(0, 0, 0, 40))
    c.rounded_rectangle((4, 4, an + 4, al + 4), 34, fill=(255, 226, 130, 255) if resalta else (MIA if mia else SUYA) + (255,))
    for i, l in enumerate(ls): c.text((32, 22 + i * (tam + 12)), l, font=fu, fill=TINTA)
    ft = f(REG, 26); c.text((an - 36 - (54 if mia else 0) - c.textlength(hora, font=ft), al - 40), hora, font=ft, fill=(120, 126, 132))
    if mia and chulos:
        col = (52, 152, 235) if chulos == 2 else (150, 155, 160)
        for dx in (0, 12): c.line([(an - 74 + 24 + dx, al - 24), (an - 66 + 24 + dx, al - 16), (an - 50 + 24 + dx, al - 36)], fill=col, width=4)
    e = max(0.02, k); q = capa.resize((max(1, int(capa.width * e)), max(1, int(capa.height * e))), Image.LANCZOS)
    x = W - 24 - q.width if mia else 24
    img.alpha_composite(q, (int(x), int(y + (1 - e) * al * 0.5)))
    return y + al + 26


def chat(nombre, estado, inicial, color):
    img = Image.new('RGBA', (W, H), FONDO + (255,)); d = ImageDraw.Draw(img)
    for i in range(0, W, 90):
        for j in range(170, H, 90): d.ellipse((i + (j // 90 % 2) * 45, j, i + 8 + (j // 90 % 2) * 45, j + 8), fill=(224, 216, 204))
    d.rectangle((0, 0, W, 168), fill=VERDE); d.ellipse((34, 62, 124, 152), fill=color)
    fi = f(NEGRA, 48); d.text((79 - d.textlength(inicial, font=fi) / 2, 76), inicial, font=fi, fill='white')
    d.text((146, 62), nombre, font=f(BOLD, 44), fill='white'); d.text((146, 116), estado, font=f(REG, 28), fill=(205, 235, 226))
    d.rounded_rectangle((24, H - 118, W - 130, H - 34), 42, fill='white'); d.ellipse((W - 112, H - 120, W - 24, H - 32), fill=VERDE)
    d.polygon([(W - 82, H - 98), (W - 46, H - 76), (W - 82, H - 54)], fill='white')
    return img


def escribiendo(img, y, t):
    d = ImageDraw.Draw(img); d.rounded_rectangle((24, y, 184, y + 84), 38, fill=SUYA)
    for i in range(3):
        b = 10 * max(0, math.sin(t * 9 - i * 0.9)); d.ellipse((56 + i * 36, y + 34 - b, 74 + i * 36, y + 52 - b), fill=(150, 155, 160))


def paso_1(t):
    img = chat('Caro', 'en línea', 'C', (150, 120, 190))
    y = globo(img, 215, 'Quiero el jueves a la 1:00', False, 1, hora='9:14 a. m.')
    if 0.2 < t < 0.6: escribiendo(img, y, t)
    y = globo(img, y, 'Listo, Caro. Te espero el jueves a la 1:00 p. m.', True, rebote((t - 0.6) / 0.4), hora='9:15 a. m.', chulos=2 if t > 1.5 else 1, resalta=True)
    globo(img, y, '¡Gracias!', False, rebote((t - 1.7) / 0.35), hora='9:15 a. m.')
    return img


def noche(t):
    img = chat('Caro', 'mañana 1:00 p. m.', 'C', (150, 120, 190))
    texto = 'Hola, Caro. Mañana te espero a la 1:00 p. m. ¿Te la dejo lista o la cambiamos?'; k = min(1, max(0, (t - 0.1) / 0.75)); n = int(len(texto) * k)
    if t < 1.0:
        d = ImageDraw.Draw(img); fu = f(REG, 34)
        d.text((52, H - 98), texto[:n][-24:] + ('|' if int(t * 6) % 2 else ''), font=fu, fill=TINTA)
    globo(img, 230, texto, True, rebote((t - 1.0) / 0.35), hora='7:00 p. m.', chulos=1)
    return img


PANTALLAS = {'paso-1': paso_1, 'noche': noche}


def main(plan_ruta, carpeta):
    plan = json.load(open(plan_ruta, encoding='utf-8'))
    for t in plan['tomas']:
        fn = PANTALLAS.get(t['id'])
        if not fn: continue
        d = os.path.join(carpeta, t['id']); os.makedirs(d, exist_ok=True)
        for i in range(t['cuadros']): fn(i / plan['fps']).convert('RGB').save(os.path.join(d, f'{i:04d}.png'))


if __name__ == '__main__': main(*sys.argv[1:3])
