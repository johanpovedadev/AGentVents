"""Llegó 30 minutos tarde: la clienta tarde y la siguiente en la puerta (24 dic 2026)."""
from motor import *

# ---------- escenas: dibujo(u) con u = segundos dentro de la escena ----------
def e_reloj(u):
    cx, cy, r = 540, 1130, 330
    g = 180 * suave((u - 0.35) / 1.5)                      # el minutero recorre 30 minutos
    mano = lambda ang, l: [(cx, cy), (cx + l * math.sin(math.radians(ang)), cy - l * math.cos(math.radians(ang)))]
    s = [T(arco(cx, cy, r), BLANCO, 14), T(arco(cx, cy, r + 38), AMAR, 9), T(mano(g, 265), ROSA, 15), T(mano(30 + g / 12, 170), BLANCO, 17), T(arco(cx, cy, 14), BLANCO, 12)]
    for i in range(0, 12):
        a = math.radians(i * 30); s.append(T([(cx + 285 * math.sin(a), cy - 285 * math.cos(a)), (cx + 312 * math.sin(a), cy - 312 * math.cos(a))], BLANCO, 10))
    return s
def e_cafe(u):
    dy = 14 * abs(math.sin(u * 7)); s = persona(430, 960 - dy, 1.45, boca=1)
    x, y = 800, 1190 - dy
    s += [T([(x - 70, y - 90), (x - 50, y + 130), (x + 50, y + 130), (x + 70, y - 90), (x - 70, y - 90)], NAR, 11), T([(x - 82, y - 118), (x + 82, y - 118), (x + 74, y - 90), (x - 74, y - 90), (x - 82, y - 118)], BLANCO, 10),
          T([(700, 1350 - dy), (745, 1300 - dy), (x - 58, y + 40)], BLANCO, 11)]
    for j in (-1, 0, 1):
        s.append(T([(x + 30 * j + 12 * math.sin(t * 5 + u * 6 + j), y - 150 - t * 110) for t in np.linspace(0, 1, 20)], AZUL, 7))
    return s
def e_puerta(u):
    golpe = max(0, math.sin((u - 0.6) * 9)) if 0.6 < u < 2.3 else 0
    s = [T([(250, 1700), (250, 720), (830, 720), (830, 1700)], BLANCO, 13), T([(140, 1700), (940, 1700)], BLANCO, 11)]
    s += persona(540, 1130, 1.05, boca=-1, pelo=AZUL)
    m = 40 * golpe
    s += [T([(735, 1420), (790 - m, 1290), (775 - m, 1180)], BLANCO, 11), T(arco(775 - m, 1155, 28), BLANCO, 11)]
    for j in range(3):
        a = math.radians(-60 + j * 40); L = 20 + 60 * golpe; s.append(T([(870 + 40 * math.cos(a), 1120 + 40 * math.sin(a)), (870 + (40 + L) * math.cos(a), 1120 + (40 + L) * math.sin(a))], ROSA, 11))
    return s
def e_lion(u):
    mira = 1 if int(u * 2.4) % 2 else -1; s = leon(540, 1090, 1.18, mira, -1, 1)
    f = 26 * math.sin(u * 8)
    for sg, c in ((-1, ROSA), (1, AZUL)):
        x = 540 + sg * (455 + f); s += [T([(x, 1120), (x - sg * 0 + sg * -80, 1120)], c, 14), T([(x - sg * 45, 1085), (x - sg * 85, 1120), (x - sg * 45, 1155)], c, 14)]
    y = 900 + 90 * ((u * 1.3) % 1); s.append(T([(820, y), (800, y + 38), (820, y + 56), (840, y + 38), (820, y)], AZUL, 9))
    return s
def e_chat(u): return telefono()
def e_fin(u):
    s = leon(540, 1010 - 16 * abs(math.sin(u * 5)), 1.2, 0, 1, 0)
    for i in range(6):
        a = math.radians(i * 60 + u * 25); s.append(T([(540 + 390 * math.cos(a), 1010 + 390 * math.sin(a)), (540 + 440 * math.cos(a), 1010 + 440 * math.sin(a))], AMAR, 10))
    return s
# (dibujo, lineas de texto [(texto, y, tamano, color, inicio, segundos, titulo?)])
ESCENAS = [
 (e_reloj, [("Llegó 30 minutos", 250, 122, BLANCO, -0.4, 0.8, 1), ("TARDE", 390, 190, ROSA, 0.25, 0.4, 1)]),
 (e_cafe, [("…y venía", 270, 125, BLANCO, 0.35, 0.4, 1), ("con un café.", 410, 150, NAR, 0.8, 0.5, 1)]),
 (e_puerta, [("Y la siguiente", 270, 130, BLANCO, 0.35, 0.45, 1), ("ya está en la puerta", 410, 108, AZUL, 0.85, 0.6, 1)]),
 (e_lion, [("¿A cuál", 260, 150, BLANCO, 0.35, 0.35, 1), ("atiendes?", 410, 170, AMAR, 0.7, 0.45, 1)]),
 (e_chat, [("Escríbelo ANTES:", 330, 128, BLANCO, 0.3, 0.5, 1), ("Te guardo el cupo", 870, 74, BLANCO, 1.2, 0.5, 0), ("10 minutos.", 965, 92, AMAR, 2.0, 0.5, 0), ("Si se te hace tarde,", 1085, 70, BLANCO, 3.75, 0.55, 0), ("te busco otra hora", 1170, 70, BLANCO, 4.6, 0.55, 0), ("hoy mismo.", 1255, 70, BLANCO, 5.5, 0.4, 0)]),
 (e_fin, [("Guárdalo", 260, 170, AMAR, 0.3, 0.4, 1), ("y mándaselo a tu socia", 420, 96, BLANCO, 0.7, 0.6, 1), ("Comenta GUÍA", 1655, 104, NAR, 1.2, 0.4, 1)]),
]
LARGOS = [2.8, 2.8, 2.8, 2.5, 7.2, 3.6]                # el mensaje dura mas para que quepa la voz (25 dic: 7,2 s, sin montarse)
SONIDOS = [(0, .35 + k * .22, 'tic') for k in range(7)] + [(2, .72 + k * .698, 'puerta') for k in range(3)]
