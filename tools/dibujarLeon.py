"""Dibuja el león de Lion (personaje original) en dos poses: boca cerrada y boca abierta.

En fácil: son dos dibujos iguales que solo cambian la boca. El armado de video los alterna rápido mientras
"habla" y así parece que el león está hablando.

Uso: python3 tools/dibujarLeon.py  (deja los PNG en assets/personajes/leon/)
Necesita Pillow. Los PNG ya están en el repo; esto solo sirve para cambiarlos.
"""
import math
import os
from PIL import Image, ImageDraw

S = 600  # tamaño final
K = 4    # se dibuja 4 veces más grande y se reduce, para bordes suaves
N = S * K
MELENA = (196, 98, 24, 255)
MELENA_CLARA = (232, 140, 40, 255)
CARA = (252, 200, 92, 255)
HOCICO = (255, 236, 190, 255)
OSCURO = (60, 30, 10, 255)
BOCA = (120, 20, 30, 255)
LENGUA = (240, 110, 120, 255)
BLANCO = (255, 255, 255, 255)


def c(x):
    return int(x * K)


def circulo(d, cx, cy, r, color, borde=None, ancho=0):
    d.ellipse([c(cx - r), c(cy - r), c(cx + r), c(cy + r)], fill=color, outline=borde, width=c(ancho) if ancho else 0)


def dibujar(boca_abierta):
    img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx, cy = 300, 300
    # Melena: pétalos alrededor
    for i in range(16):
        a = 2 * math.pi * i / 16
        circulo(d, cx + 205 * math.cos(a), cy + 205 * math.sin(a), 78, MELENA if i % 2 else MELENA_CLARA)
    circulo(d, cx, cy, 225, MELENA)
    # Orejas
    for lado in (-1, 1):
        circulo(d, cx + lado * 140, cy - 140, 52, CARA, OSCURO, 4)
        circulo(d, cx + lado * 140, cy - 140, 26, MELENA_CLARA)
    # Cara
    circulo(d, cx, cy + 10, 170, CARA, OSCURO, 5)
    # Ojos
    for lado in (-1, 1):
        circulo(d, cx + lado * 62, cy - 30, 30, BLANCO, OSCURO, 4)
        circulo(d, cx + lado * 58, cy - 26, 15, OSCURO)
        circulo(d, cx + lado * 53, cy - 32, 5, BLANCO)
        # cejas: arcos hacia arriba (cara amable)
        d.arc([c(cx + lado * 62 - 34), c(cy - 92), c(cx + lado * 62 + 34), c(cy - 52)], 200, 340, fill=OSCURO, width=c(7))
    # Hocico
    circulo(d, cx - 40, cy + 60, 52, HOCICO)
    circulo(d, cx + 40, cy + 60, 52, HOCICO)
    # Nariz
    d.polygon([(c(cx - 30), c(cy + 20)), (c(cx + 30), c(cy + 20)), (c(cx), c(cy + 52))], fill=OSCURO)
    if boca_abierta:
        d.ellipse([c(cx - 48), c(cy + 70), c(cx + 48), c(cy + 150)], fill=BOCA, outline=OSCURO, width=c(5))
        d.ellipse([c(cx - 30), c(cy + 112), c(cx + 30), c(cy + 146)], fill=LENGUA)
    else:
        d.arc([c(cx - 50), c(cy + 40), c(cx), c(cy + 95)], 20, 160, fill=OSCURO, width=c(6))
        d.arc([c(cx), c(cy + 40), c(cx + 50), c(cy + 95)], 20, 160, fill=OSCURO, width=c(6))
    return img.resize((S, S), Image.LANCZOS)


if __name__ == '__main__':
    dest = os.path.join(os.path.dirname(__file__), '..', 'assets', 'personajes', 'leon')
    os.makedirs(dest, exist_ok=True)
    dibujar(False).save(os.path.join(dest, 'cerrada.png'))
    dibujar(True).save(os.path.join(dest, 'abierta.png'))
    print('Listo:', os.path.abspath(dest))
