"""Fondos de la marca para los videos de Lion (20 dic 2026).

En fácil: cuando el equipo donde se arma el video (por ejemplo el servidor de Oracle) no tiene tus fotos de viaje,
Lion sale sobre uno de estos fondos con los colores de su ficha (miel, naranja y café). Son dibujos propios, sin
fotos de nadie. Solo hay que correrlo para cambiarlos:

    python3 tools/dibujarFondos.py assets/fondos

Técnico: degradado vertical de 1080x1920 con dos círculos suaves; Pillow; PNG con paleta de 64 colores para que
pesen poco en el repo.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ANCHO, ALTO = 1080, 1920
# (arriba, abajo, color de los círculos): colores de la ficha de Lion.
FONDOS = [
    ("miel", (240, 184, 96), (201, 120, 46), (255, 224, 160)),
    ("naranja", (224, 122, 46), (140, 62, 24), (250, 170, 90)),
    ("cafe", (107, 62, 31), (40, 24, 14), (190, 120, 60)),
    ("noche", (30, 40, 70), (12, 14, 28), (224, 122, 46)),
]


def degradado(arriba, abajo):
    img = Image.new("RGB", (ANCHO, ALTO))
    d = ImageDraw.Draw(img)
    for y in range(ALTO):
        t = y / (ALTO - 1)
        d.line([(0, y), (ANCHO, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(arriba, abajo)))
    return img


def dibujar(nombre, arriba, abajo, circulo, salida):
    img = degradado(arriba, abajo)
    capa = Image.new("RGBA", (ANCHO, ALTO), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    d.ellipse([-260, 180, 520, 960], fill=circulo + (70,))
    d.ellipse([620, 1180, 1340, 1900], fill=circulo + (55,))
    capa = capa.filter(ImageFilter.GaussianBlur(60))
    img = Image.alpha_composite(img.convert("RGBA"), capa).convert("RGB")
    img.quantize(colors=64).save(salida / f"fondo-{nombre}.png", optimize=True)


def main():
    salida = Path(sys.argv[1] if len(sys.argv) > 1 else "assets/fondos")
    salida.mkdir(parents=True, exist_ok=True)
    for f in FONDOS:
        dibujar(*f, salida)


if __name__ == "__main__":
    main()
