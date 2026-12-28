"""Las escenas de "Sip, ahí estaré" (serie IA para tu negocio de citas, episodio 1).

En fácil: una clienta confirma su clase como habla la gente ("sip, ahí estaré"), el bot de botones no lo entiende y la cita
queda sin confirmar. Lion le enseña a la IA a entender, y ahora la cita queda anotada. Cada escena es una función del
tiempo: con el mismo segundo sale siempre el mismo cuadro. Usa el motor de tools/oveja y los dibujos de tools/dos-horas.
"""
import os, sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dos-horas'))
from montaje import *
from hilo import copito, burbuja, sello, visto, prado
SIP = 'sip, ahí estaré'
ROJO = (0xFF9A8A, 0xD62A2A); VERDE = (0x9CF5A8, 0x1F9A54)

def chispa(c, x, y, t, t0, col=0xFFD27A, n=22, seed=3, R=700):
    """rayitas que salen de un golpe"""
    d = t - t0
    if not 0 <= d < .6: return
    r = random.Random(seed); q = d / .6
    for k in range(n):
        a = r.uniform(0, 6.28); s = r.uniform(.4, 1) * R * eo(q); px, py = x + math.cos(a) * s, y + math.sin(a) * s
        c.drawLine(px, py, px - math.cos(a) * 50 * (1 - q), py - math.sin(a) * 50 * (1 - q), P(C(col if k % 2 else 0xFFFFFF), stroke=11 * (1 - q) + 1))

def chat(msgs, tam=19, nombre='Nube', sep=14):
    """pantalla de WhatsApp: msgs = [(t_aparece, mio, texto, color opcional)]"""
    def f(t):
        def g(c, w, h):
            barra(c, w, nombre, tam=18); y = 64
            for a, mio, s, col in msgs:
                y += globo(c, s, w - 12 if mio else 12, y, tam, mio, pr(t, a, a + .22), maxw=w * .7, col=col) + sep
        return g
    return f

# ---------- 1. el gancho (regla 1 del kit, ADR-055): desde el primer cuadro todo se mueve, Lion grande y 4 palabras
def s1(c, t):
    tn = cuando('no entendió') - .05
    q = pr(t, tn, tn + .5); ax, ay = shake(t, 18 * math.exp(-(t - tn) * 7) if t > tn else 0)
    with cam(c, 540 + ax, 960 + ay, lerp(1.16, 1.0, eo(pr(t, 0, .9))) + .04 * pr(t, .9, 5), rot=lerp(-4, -1.5, eo(pr(t, 0, .9))) + 1.2 * math.sin(t * 1.3)):
        salon(c, 15 * math.sin(t * .5)); polvo(c, t)
        # la clienta contesta en el cuadro 0 y el sí se ve como un sí
        msgs = [(-.15, False, SIP, None), (tn, True, 'No entendí. Escribe 1 para confirmar.', C(0xFFB3A8))]
        tel(c, 690, 790, 1.72, 4 + 1.5 * math.sin(t * 1.2) + 6 * math.exp(-t * 4), chat(msgs, 29, sep=20)(t), brillo=.45 * (1 - q), w=270, h=380)
        if t < tn: visto(c, 900, 580, 60, back(pr(t, .35, .65)) * (1 - pr(t, tn - .2, tn)))
        if t > tn + .25: visto(c, 930, 1000, 70, back(pr(t, tn + .25, tn + .5)), False)
        chispa(c, 860, 900, t, tn + .2, 0xFF7A6A)
        # Lion grande, ya en pantalla en el cuadro 0, mirando el celular
        cara = 'cel_feliz' if t < tn else ('susto' if t < tn + .8 else 'pena2')
        lion(c, 330, 1330 - 40 * eo(pr(t, 0, .6)), 1.95, parpadea(t, cara, fase=1), 5 * math.sin(t * 2), izq=None, der=None)
    vineta(c, .45)

# ---------- 2. el bot de botones espera un "sí" exacto o el 1
def s2(c, t):
    ts = cuando('sí'); t1 = cuando('número 1')
    c.drawRect(skia.Rect.MakeWH(W, H), P(0xFFFFFFFF, shader=lin(0, 0, 0, H, [C(0x2A1B5C), C(0x4B2C7C), C(0x1A1036)])))
    for k in range(12): c.drawLine(0, 300 + k * 140 + (t * 60) % 140, W, 300 + k * 140 + (t * 60) % 140, P(C(0xFFFFFF, .05), stroke=3))
    u = t - 4.95
    with cam(c, 540, 980, lerp(1.15, 1.0, eo(pr(u, 0, .5))) + .04 * u, rot=1.2 * math.sin(t * 1.4)):
        # el bot de botones: una cajita con dos botones rígidos
        b = rr(150, 640, 930, 1380, 70); sh(c, b, lin(0, 640, 0, 1380, [C(0xC9D2E2), C(0x7F8AA0)]), w=10, shadow=(0, 26, 40, .5))
        sh(c, rr(150, 640, 930, 770, 70), lin(0, 640, 0, 770, [C(0x5E6880), C(0x3A4258)]), w=10); text(c, 'Bot de botones', 540, 728, 56)
        for i, (n_, s) in enumerate((('1', 'Confirmar'), ('2', 'Cancelar'))):
            y = 860 + i * 220; sh(c, rr(230, y, 850, y + 170, 40), lin(0, y, 0, y + 170, [C(0xFFFFFF), C(0xE3E8F0)]), w=6)
            sh(c, el(330, y + 85, 58, 58), lin(0, y + 27, 0, y + 143, [C(0x7F9BE8), C(0x3A4AA0)]), w=5); text(c, n_, 330, y + 112, 74)
            text(c, s, 420, y + 108, 62, C(0x2A2440), al='l')
        # ojitos del bot que buscan
        for sx in (-1, 1): sh(c, el(540 + sx * 70, 1300, 26, 26), C(0xFFFFFF), w=5); c.drawCircle(540 + sx * 70 + 9 * math.sin(t * 3), 1300, 11, P(C(0x15122A)))
    insignia(c, 'SÍ', 300, 1620, 170, 0xC8FFD8, 0x3FD07E, esc=back(pr(t, ts - .05, ts + .25)), rot=-6, gl=0x3FD07E)
    insignia(c, '1', 780, 1620, 170, 0xC8E0FF, 0x5A7FE8, esc=back(pr(t, t1 - .05, t1 + .25)), rot=6, gl=0x5A7FE8)
    with capa(c, pr(t, ts + .3, ts + .6)): text(c, 'solo esto', 540, 1830, 46, stroke=10, scol=C(0x1C1130))
    vineta(c, .4)

# ---------- 3. la gente escribe sip, listo, dale, de una
FORMAS = [('sip', -1, 760), ('listo', 1, 960), ('dale', -1, 1160), ('de una', 1, 1360)]
def s3(c, t):
    u = t - 8.95
    with cam(c, 540, 960, lerp(1.12, 1.0, eo(pr(u, 0, .5))) + .035 * u, rot=-1 + 1.2 * math.sin(t * 1.1)):
        prado(c, -25 * u)
        copito(c, 880, 1660, .5, t, 1, (-.6, -.2), 1 if t % 2.2 < .1 else 0, 'sonrisa', rot=4 * math.sin(t * 3),
               brazo_=[((-100, 230), (-170, 170 + 14 * math.sin(t * 9))), ((100, 230), (150, 280))])
        for i, (k, lado, y) in enumerate(FORMAS):
            a = cuando(k, 1 if k == 'sip' else 0)   # el primer 'sip' es el del gancho
            e = pr(t, a - .05, a + .25)
            if e <= 0: continue
            x = 540 + lado * 170
            burbuja(c, k, x, y - 20, 88, lado, e, rot=lado * 3 + 2 * math.sin(t * 3 + i), maxw=600)
            sello(c, 'NO ENTENDÍ', x + lado * 30, y + 105, 40, pr(t, a + .3, a + .5), rot=-6 * lado)
            chispa(c, x, y, t, a + .32, 0xFF7A6A, n=12, seed=i, R=260)
    vineta(c, .35, 0x0A2030)

# ---------- 4. la clienta no repite y la cita queda sin confirmar
def s4(c, t):
    u = t - 12.95; tr_ = cuando('repite'); ts = cuando('sin confirmar') - .03
    c.drawRect(skia.Rect.MakeWH(W, H), P(0xFFFFFFFF, shader=lin(0, 0, W, H, [C(0x5A2A80), C(0x8A2F70), C(0xC9521A)])))
    for k in range(14): c.save(); c.translate(540, 1000); c.rotate(k * 360 / 14 + t * 8); c.drawPath(poly([(0, 0), (1700, -170), (1700, 170)]), P(C(0xFFFFFF, .05))); c.restore()
    ax, ay = shake(t, 14 * math.exp(-(t - ts) * 7) if t > ts else 0)
    with cam(c, 540 + ax, 960 + ay, lerp(1.12, 1.0, eo(pr(u, 0, .6))) + .04 * u, rot=1.2 * math.sin(t * 1.2)):
        k = rr(110, 520, 970, 1440, 56); sh(c, k, lin(0, 520, 0, 1440, [C(0xFFFBF2), C(0xF2E2C8)]), w=8, shadow=(0, 24, 40, .45))
        sh(c, rr(110, 520, 970, 650, 56), lin(0, 520, 0, 650, [C(0x3FC1B0), C(0x15787A)]), w=8); text(c, 'Agenda de mañana', 540, 607, 54)
        for i, (h, q, co) in enumerate((('5:00', 'Motas', (0xF2A03E, 0xB0501A)), ('6:00', 'Nube', None), ('7:00', 'Pelusa', (0x7F9BE8, 0x3A4AA0)))):
            y = 700 + i * 230; text(c, h, 225, y + 115, 46, C(0x5B3420)); b = rr(330, y, 920, y + 190, 30)
            if co: sh(c, b, lin(0, y, 0, y + 190, [C(co[0]), C(co[1])]), w=5); text(c, q, 380, y + 112, 56, al='l'); visto(c, 860, y + 95, 34, 1)
            else:
                p = P(C(0xB08A62), stroke=6); p.setPathEffect(skia.DashPathEffect.Make([22, 16], 0)); c.drawPath(b, P(C(0xEDE3F2))); c.drawPath(b, p)
                text(c, 'Nube', 380, y + 92, 56, C(0x6E6786), al='l'); text(c, '¿viene o no?', 380, y + 152, 38, C(0x8A6244), n='poppins-600', al='l')
                insignia(c, '?', 850, y + 95, 90, 0xFFE3B0, 0xF0801F, esc=1 + .08 * math.sin(t * 6), rot=8)
        sello(c, 'SIN CONFIRMAR', 560, 1010, 80, pr(t, ts, ts + .2))
        chispa(c, 560, 1010, t, ts + .15, 0xFF7A6A)
        # Lion se rasca la cabeza
        lion(c, 250, 1600, 1.0, parpadea(t, 'pena' if t > tr_ else 'neutral'), 3 * math.sin(t * 2), izq=(-120, 220), der=(40, -60 + 10 * math.sin(t * 8)))
    vineta(c, .45)

# ---------- 5. la prueba real: nos pasó con un estudio de pilates
def s5(c, t):
    u = t - 17.25; tp = cuando('pilates')
    c.drawRect(skia.Rect.MakeWH(W, H), P(0xFFFFFFFF, shader=lin(0, 0, 0, H, [C(0x15122A), C(0x2C2648), C(0x15122A)])))
    polvo(c, t, 30, seed=5, col=0xFFE3A0, al=.4)
    with cam(c, 540, 960, lerp(1.1, 1.0, eo(pr(u, 0, .5))) + .04 * u, rot=-.8 + .8 * math.sin(t * 1.5)):
        e = back(pr(u, .05, .4))
        with tr(c, 540, 1000, e, rot=-2):
            b = rr(-430, -560, 430, 560, 60); sh(c, b, lin(0, -560, 0, 560, [C(0xFFFFFF), C(0xF3E6F0)]), w=8, shadow=(0, 26, 44, .55))
            sh(c, rr(-430, -560, 430, -420, 60), lin(0, -560, 0, -420, [C(0xFFB04A), C(0xF0741F)]), w=8); text(c, 'CASO REAL', 0, -468, 66)
            text(c, 'Agente de citas', 0, -330, 58, C(0x2A1630)); text(c, 'de un estudio de pilates', 0, -258, 46, C(0x6E5470), n='poppins-600')
            # el chat de verdad, dibujado igual que en el teléfono de la dueña
            msgs = [(-1, True, 'Te espero mañana a las 6. ¿Vienes?', None), (17.6, False, SIP, None), (18.3, True, 'No entendí. Escribe 1 para confirmar.', C(0xFFB3A8))]
            with tr(c, 0, 120, 1):
                c.translate(-340, -180)
                sh(c, rr(0, 0, 680, 470, 34), lin(0, 0, 0, 470, [C(0xEAF6EF), C(0xCFE9DC)]), w=4)
                y = 30
                for a, mio, s, col in msgs: y += globo(c, s, 660 if mio else 20, y, 32, mio, pr(t, a, a + .22), maxw=470, col=col) + 22
            sello(c, 'ASÍ LE PASÓ', 0, 470, 58, pr(t, tp - .1, tp + .1), rot=-6)
    fuente(c, t, ['Chat real de un agente de citas de Lion, dic. 2026.', 'Sin nombres de la clienta ni del estudio.'], 17.5, 20.75, 1720, 30)
    vineta(c, .4)

# ---------- 6. no le pusimos otro botón: le enseñamos a la IA a entender
APRENDE = ['sip', 'listo', 'dale', 'de una', 'ahí estaré', 'cuenta conmigo']
def s6(c, t):
    u = t - 20.75; tb = cuando('otro botón'); te = cuando('enseñamos'); tn = cuando('entender')
    salon(c, -20 * math.sin(t * .4), 6); polvo(c, t, seed=6)
    with cam(c, 540, 960, lerp(1.1, 1.0, eo(pr(u, 0, .5))) + .04 * u, rot=1 * math.sin(t * 1.1)):
        # el botón que NO pusimos
        g = 1 - pr(t, te - .3, te)
        if g > 0:
            with capa(c, g):
                with tr(c, 540, 780, back(pr(t, tb - .2, tb + .1)), rot=-4):
                    sh(c, rr(-330, -100, 330, 100, 50), lin(0, -100, 0, 100, [C(0xC9D2E2), C(0x7F8AA0)]), w=8, shadow=(0, 14, 22, .45)); text(c, 'Botón nuevo', 0, 24, 68, C(0x2A2440))
                    k = eo(pr(t, tb + .25, tb + .45)); q = P(C(0xE02E2E), stroke=40); w_ = P(C(0xFFFFFF), stroke=58)
                    for pp in (w_, q): c.drawLine(-360, 120, lerp(-360, 360, k), lerp(120, -120, k), pp)
        # el tablero: lo que la IA aprende a entender
        h = eo(pr(t, te - .25, te + .2))
        if h > 0:
            with tr(c, 600, lerp(-300, 800, h), 1, rot=1.5):
                b = rr(-420, -330, 420, 330, 40); sh(c, b, lin(0, -330, 0, 330, [C(0x2F5A4A), C(0x1A3A30)]), w=14, out=C(0x8A4B34), shadow=(0, 20, 30, .5))
                text(c, 'Todo esto es un SÍ', 0, -240, 52, C(0xFFF6E6))
                for i, s in enumerate(APRENDE):
                    a = te + .35 + i * .42; k = pr(t, a, a + .25)
                    if k <= 0: continue
                    col, row = i % 2, i // 2; x, y = -200 + col * 400, -120 + row * 140
                    with capa(c, k): text(c, s, x, y + 22, 50, C(0xFFFFFF), n='poppins-600'); visto(c, x + font(50, 'poppins-600').measureText(s) / 2 + 40, y + 5, 26, back(k))
        cara = 'decidido' if t < tn else 'celebrando'
        lion(c, 250, 1460, 1.15, parpadea(t, cara), 3 * math.sin(t * 2.2), izq=(-110, 260), der=(170, -40 + 30 * math.sin(t * 5)) if t > te else (110, 260))
    insignia(c, 'IA', 790, 1560, 190, 0xC8FFD8, 0x3FD07E, esc=back(pr(t, tn - .1, tn + .2)) * (1 + .03 * math.sin(t * 9)), rot=6, gl=0x3FD07E)
    chispa(c, 790, 1560, t, tn + .1, 0x9CF5A8)
    vineta(c, .4)

# ---------- 7. ahora "sip, ahí estaré" es un sí y la cita queda anotada
def s7(c, t):
    u = t - 26.0; ta = cuando('anotada') - .03; ts = cuando('sí,')
    c.drawRect(skia.Rect.MakeWH(W, H), P(0xFFFFFFFF, shader=lin(0, 0, W, H, [C(0x1F8A6A), C(0x0C4A48), C(0x15302A)])))
    for k in range(16): c.save(); c.translate(540, 900); c.rotate(k * 360 / 16 - t * 9); c.drawPath(poly([(0, 0), (1700, -150), (1700, 150)]), P(C(0xFFFFFF, .05))); c.restore()
    with cam(c, 540, 960, lerp(1.12, 1.0, eo(pr(u, 0, .5))) + .04 * u, rot=-1 + 1 * math.sin(t * 1.3)):
        msgs = [(-1, True, 'Te espero mañana a las 6. ¿Vienes?', None), (26.3, False, SIP, None), (ts + .1, True, '¡Listo, Nube! Te espero mañana a las 6.', None)]
        tel(c, 540, 860, 1.95, 3 + 1.2 * math.sin(t * 1.4), chat(msgs, 21)(t), brillo=.45, w=250, h=380)
        if t > ta:
            z = spring(t - ta, 2.4, 8)
            with tr(c, 490, 1560, z, rot=-3):
                b = rr(-330, -80, 330, 80, 40); sh(c, b, lin(0, -80, 0, 80, [C(0xFFFBF2), C(0xF2E2C8)]), w=7, shadow=(0, 14, 20, .45)); text(c, 'Cita anotada', 40, 24, 64, C(0x3A2416)); visto(c, -260, 0, 52, 1)
            r = random.Random(5); d = t - ta
            for k in range(40):
                vx, vy = r.uniform(-560, 560), r.uniform(-1500, -600); x, y = 540 + vx * d, 1500 + vy * d + 1500 * d * d
                with tr(c, x, y, 1, rot=d * r.uniform(-500, 500)): c.drawRect(skia.Rect.MakeLTRB(-13, -7, 13, 7), P(C(r.choice([0xFFB04A, 0x9CF5A8, 0xFFFFFF, 0xFF9FAE, 0x7F9BE8]))))
        copito(c, 930, 1640, .42, t, 1, (-.5, -.4), 1 if t % 2.3 < .1 else 0, 'sonrisa', rot=4 * math.sin(t * 3), brazo_=[((-100, 230), (-150, 300)), ((100, 230), (170, 140 + 20 * math.sin(t * 8)))])
    vineta(c, .35)

# ---------- 8. la prueba para hoy: escríbele a tu bot como escribe tu clienta
def s8(c, t):
    u = t - 31.5; tp = cuando('Pruébalo'); te = cuando('escríbele'); tc = cuando('como')
    c.drawRect(skia.Rect.MakeWH(W, H), P(0xFFFFFFFF, shader=lin(0, 0, W, H, [C(0xFFB04A), C(0xF0741F), C(0xC9421A)])))
    for k in range(9):
        for j in range(16): c.drawPath(poly([(k * 140 - 60 + (j % 2) * 70, j * 130 - (t * 40) % 260), (k * 140 - 26 + (j % 2) * 70, j * 130 + 44 - (t * 40) % 260), (k * 140 + 8 + (j % 2) * 70, j * 130 - (t * 40) % 260)], False), P(C(0xFFFFFF, .11), stroke=13))
    with cam(c, 540, 960, lerp(1.15, 1.0, back(pr(u, 0, .4))) + .03 * u, rot=-1.5 + 1 * math.sin(t * 2)):
        b = rr(80, 560, 1000, 1360, 60); sh(c, b, lin(0, 560, 0, 1360, [C(0xFFFFFF), C(0xFFF1DE)]), w=10, shadow=(0, 30, 44, .5))
        text(c, 'La prueba de hoy:', 150, 670, 54, C(0x8A6244), n='poppins-600', al='l')
        pasos = [('1', 'Escríbele a tu bot', te), ('2', '"sip, ahí estaré"', te + .6), ('3', '¿Te entendió?', tc + .3)]
        for i, (n_, s, a) in enumerate(pasos):
            k = pr(t, a, a + .25)
            if k <= 0: continue
            y = 800 + i * 170
            with tr(c, 160 + 60 * (1 - eo(k)), y, 1):
                with capa(c, k):
                    sh(c, el(40, 0, 46, 46), lin(0, -46, 0, 46, [C(0xFFB04A), C(0xF0741F)]), w=5); text(c, n_, 40, 20, 54)
                    text(c, s, 120, 22, 62, C(0xC9480A) if i == 1 else C(0x12382A), al='l')
        if t > tc + .9:
            for j, (bien, x) in enumerate(((True, 400), (False, 680))): visto(c, x, 1260, 56, back(pr(t, tc + .9 + j * .2, tc + 1.15 + j * .2)), bien)
    lion(c, 830, 1640, .9, parpadea(t, 'cel_feliz' if t > tc else 'cel'), 3 * math.sin(t * 2), izq=(-60, 250), der=(110, 260))
    tel(c, 760, 1830, .55, -12, None, espalda=True)
    vineta(c, .35, 0x5A1A08)

# ---------- 9. cierre: comenta GUÍA y los tres mensajes para que no te dejen plantado
REG = ["Apenas pide la cita", "El día antes", "Si no llegó"]
def s9(c, t):
    u = t - 36.2; tg = cuando('GUÍA'); tm = cuando('tres mensajes') - .05; tp = cuando('plantado')
    salon(c, 20, 6)
    for k in range(18): a = k * math.pi / 9 + t * .2; c.drawPath(poly([(540, 1050), (540 + 1700 * math.cos(a), 1050 + 1700 * math.sin(a)), (540 + 1700 * math.cos(a + .17), 1050 + 1700 * math.sin(a + .17))]), P(C(0xFFE0A0, .12)))
    ax, ay = shake(t, 12 * math.exp(-(t - tp) * 7) if t > tp else 0)
    with cam(c, 540 + ax, 960 + ay, lerp(1.1, 1.0, eo(pr(u, 0, .6))) + .03 * pr(t, 37, DUR), rot=.8 * math.sin(t * 1.2)):
        polvo(c, t, 40, seed=11)
        cara = 'celebrando' if t > tp + .4 else ('guino_h' if tg < t < tg + .5 else ('hablando' if int(t * 7) % 2 else 'neutral'))
        lion(c, 300, 1150 + 6 * math.sin(t * 3), 1.3, parpadea(t, cara), 4 * math.sin(t * 2.6), izq=(-140, 190 + 14 * math.sin(t * 4)), der=(150, 70 + 20 * math.sin(t * 9)), t=t)
        copito(c, 800, 1190 + 7 * math.sin(t * 2.6) - 50 * abs(math.sin(t * 7)) * (t > tp + .4), .74, t, 1, (-.6, 0), 1 if t % 2.3 < .12 else 0, 'sonrisa', rot=4 * math.sin(t * 3),
               brazo_=[((-100, 230), (-150, 310)), ((100, 230), (168, 150 + 22 * math.sin(t * 8)))])
        for i, s in enumerate(REG):
            a = tm + i * .26; e = pr(t, a, a + .28)
            if e > 0:
                y = 535 + i * 108; X = 540 + (-1 if i % 2 else 1) * 26
                with tr(c, X, y - 260 * (1 - eo(e)), back(e), rot=(-1.6, 1.4, -1)[i] + math.sin(t * 2 + i)):
                    b = rr(-370, -48, 370, 48, 48); sh(c, b, lin(0, -52, 0, 52, [C(0xFFFFFF), C(0xF3E6F0)]), w=6, shadow=(0, 10, 16, .4)); sh(c, el(-316, 0, 40, 40), lin(0, -40, 0, 40, [C(0xFFB04A), C(0xF0741F)]), w=5); text(c, str(i + 1), -316, 17, 48); text(c, s, -256, 17, 46, C(0x2A1630), al='l')
        s = back(pr(t, tg - .25, tg + .05))
        if s > 0:
            glow(c, 540, 1672, 560, 0xFF9A3A, .45)
            with tr(c, 540, 1672, s * (1 + .015 * math.sin(t * 6)), rot=-1.5):
                b = rr(-400, -84, 400, 84, 84); sh(c, b, lin(0, -84, 0, 84, [C(0xFFFFFF), C(0xF6E8D8)]), w=8, shadow=(0, 18, 30, .5)); c.save(); c.clipPath(el(-312, 0, 58, 58), doAntiAlias=True); c.drawCircle(-312, 0, 58, P(C(0x3FC1B0))); dimg(c, img(A + 'feliz.png'), -372, -66, -252, 56); c.restore()
                f = font(78); n = int(cl((t - tg + .1) * 12, 0, 4)); c.drawString('GUÍA'[:n], -226, 28, f, P(C(0xE0661A))); w = f.measureText('GUÍA'[:n])
                if int(t * 2.6) % 2: c.drawRect(skia.Rect.MakeLTRB(-226 + w + 8, -40, -226 + w + 15, 38), P(C(0xE0661A)))
                k = pr(t, tg + .45, tg + .65)
                if k > 0: visto(c, 312, 0, 46, back(k))
    vineta(c, .35)

ESC = [(0, 4.95, s1), (4.95, 8.95, s2), (8.95, 12.95, s3), (12.95, 17.25, s4), (17.25, 20.75, s5), (20.75, 26.0, s6), (26.0, 31.5, s7), (31.5, 36.2, s8), (36.2, DUR + 1, s9)]
TRANS = {1: 'whip', 2: 'whipv', 3: 'zoom', 4: 'whip', 5: 'zoom', 6: 'whipv', 7: 'whip', 8: 'zoom'}
cuadro = montar(ESC, TRANS)
