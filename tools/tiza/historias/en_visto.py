"""¿Cuántos dejaste en visto?: las etiquetas de WhatsApp Business para no perder chats (29 dic 2026)."""
from historias._comun import *

def e_lluvia(u):
    s = []
    for k in range(4):                                       # caen chats en visto
        y = 520 + 250 * suave((u + .2 - k * .35) / 1.1) + k * 260; x = 150 + (k % 2) * 330
        s += globo(x, y, 430, 150) + checks(x + 330, y + 110)
    return s
def e_enterrado(u):
    s = leon(540, 1180, 1.05, 1 if int(u * 3) % 2 else -1, -1, 1)
    for k in range(5):                                       # se le amontonan alrededor
        a = math.radians(200 + k * 35); r = 520 - 140 * suave(u / 1.6)
        x, y = 540 + r * math.cos(a) - 130, 1180 + r * math.sin(a) * .8 - 50
        s += globo(x, y, 260, 100, AZUL)
    return s
def e_etiqueta(u):
    s = globo(200, 900, 620, 200) + checks(700, 1060)
    k = suave((u - .5) / .6); x = 260 + 420 * (1 - k)              # la etiqueta entra y se pega
    s += [T([(x, 1230), (x + 420, 1230), (x + 500, 1300), (x + 420, 1370), (x, 1370), (x, 1230)], AMAR, 12), T(arco(x + 445, 1300, 14), AMAR, 9)]
    return s
def e_pasos(u): return telefono()
def e_noche(u):
    s = luna(830, 760) + leon(480, 1180, 1.0, 0, 1, 0)
    s += [T([(700, 1330), (900, 1330), (960, 1390), (900, 1450), (700, 1450), (700, 1330)], AMAR, 11)]
    for k in range(3): s.append(T(arco(150 + k * 60, 700 + 40 * math.sin(u * 3 + k), 6), BLANCO, 7))
    return s

ESCENAS = [
 (e_lluvia, [("¿Cuántos dejaste", 240, 124, BLANCO, -0.6, 0.6, 1), ("en visto?", 390, 180, ROSA, 0.0, 0.4, 1)]),
 (e_enterrado, [("No es mala gente:", 240, 116, BLANCO, 0.3, 0.5, 1), ("se te perdieron", 390, 132, AMAR, 0.85, 0.5, 1)]),
 (e_etiqueta, [("Truco:", 240, 150, BLANCO, 0.25, 0.3, 1), ("ponle una etiqueta", 400, 112, AMAR, 0.6, 0.55, 1), ("Por responder", 1268, 70, AMAR, 1.2, 0.5, 0)]),
 (e_pasos, [("En WhatsApp Business:", 330, 104, BLANCO, 0.25, 0.6, 1), ("Mantén presionado", 870, 74, BLANCO, 1.1, 0.5, 0), ("el chat.", 960, 74, BLANCO, 1.7, 0.3, 0), ("Toca Etiquetar", 1080, 84, AMAR, 2.4, 0.45, 0), ("y elige", 1175, 74, BLANCO, 3.1, 0.3, 0), ("Por responder.", 1260, 84, AMAR, 3.5, 0.45, 0)]),
 (e_noche, [("En la noche abres", 240, 120, BLANCO, 0.25, 0.5, 1), ("esa etiqueta", 390, 140, AMAR, 0.8, 0.4, 1), ("y no se te escapa nadie", 1600, 84, BLANCO, 1.4, 0.6, 1)]),
 (fin, TEXTO_FIN),
]
LARGOS = [2.6, 2.8, 3.4, 5.4, 3.6, 3.6]
SONIDOS = [(0, .2 + k * .35, 'pop') for k in range(4)] + [(2, 1.05, 'tic'), (3, 2.4, 'pop'), (3, 3.5, 'pop'), (4, .4, 'tic')]
