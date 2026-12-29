"""No respondas así: día, hora y dirección por escrito, no en un audio largo (29 dic 2026)."""
from historias._comun import *

def onda(x, y, w, u, n=22):
    return [T([(x + i * w / n, y - (20 + 50 * abs(math.sin(i * 1.7 + u * 6))) * (i % 2 * 2 - 1) * .5) for i in range(n + 1)], AZUL, 8)]
def e_audio(u):
    s = globo(150, 900, 780, 200) + [T([(210, 950), (210, 1050), (290, 1000), (210, 950)], BLANCO, 11)] + onda(330, 1000, 520, u)
    k = suave((u - .6) / .35)                                 # la X roja tacha el audio
    s += [T([(160, 820), (160 + 760 * k + 1, 820 + 380 * k + 1)], ROSA, 22), T([(920, 820), (920 - 760 * k - 1, 820 + 380 * k + 1)], ROSA, 22)]
    return s + leon(540, 1440, .78, (1 if int(u * 4) % 2 else -1) if u > .6 else 0, -1, 1)
def e_bus(u):
    x = 540 + 12 * math.sin(u * 8); s = [T(caja(150, 1000, 930, 1450, 50), AMAR, 13), T(arco(320, 1480, 60), BLANCO, 11), T(arco(760, 1480, 60), BLANCO, 11)]
    for k in range(3): s.append(T(caja(210 + k * 240, 1060, 400 + k * 240, 1200, 20), BLANCO, 9))
    s += persona(x - 60, 1110, .45, boca=-1)
    return s
def e_datos(u): return telefono()
def e_busca(u):
    s = persona(420, 1050, 1.05, boca=1)
    s += [T(caja(700, 1150, 860, 1430, 30), AZUL, 11), T(arco(780, 1290, 40), AMAR, 9)]
    return s

ESCENAS = [
 (e_audio, [("No respondas", 240, 150, BLANCO, -0.6, 0.45, 1), ("ASÍ", 390, 190, ROSA, -0.1, 0.3, 1), ("2:14", 1150, 80, BLANCO, 0.0, 0.3, 'd')]),
 (e_bus, [("Un audio de 2 minutos", 240, 112, BLANCO, 0.3, 0.6, 1), ("y ella va en el bus", 390, 116, ROSA, 0.95, 0.55, 1)]),
 (e_datos, [("Los datos, por escrito:", 330, 108, BLANCO, 0.25, 0.6, 1), ("Martes 3:00 p. m.", 880, 80, AMAR, 1.1, 0.5, 0), ("Calle 45 # 12-30,", 990, 70, BLANCO, 1.9, 0.5, 0), ("local 2.", 1075, 70, BLANCO, 2.5, 0.3, 0), ("Te espero.", 1190, 84, AMAR, 3.0, 0.35, 0)]),
 (e_busca, [("Así lo encuentra", 240, 128, BLANCO, 0.25, 0.5, 1), ("cuando lo busque", 390, 128, AMAR, 0.8, 0.5, 1), ("sin oír 2 minutos de audio", 1620, 80, BLANCO, 1.5, 0.6, 1)]),
 (fin, TEXTO_FIN),
]
LARGOS = [3.0, 3.4, 5.6, 4.0, 3.8]
SONIDOS = [(0, .6, 'pop'), (0, .78, 'pop'), (0, 1.2, 'tic'), (0, 1.45, 'tic'), (2, 1.1, 'pop'), (2, 3.0, 'pop'), (3, .5, 'tic')]
