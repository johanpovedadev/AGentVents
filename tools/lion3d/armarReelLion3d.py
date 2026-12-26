"""Une los cuadros 3D de Blender en el reel final, siguiendo el mismo plan que actuó Lion.

    python3 tools/lion3d/armarReelLion3d.py <plan.json> <carpeta_cuadros> <salida.mp4>

En fácil: agranda cada cuadro a tamaño de reel (1080x1920), le pone el subtítulo grande abajo (letra con serifa,
como los videos de referencia), las tarjetas con los pasos del truco arriba a la derecha (Lion las señala con la
mano) y la música. Sin voz: la voz de Lion se pone en el PC con poner-voz-mi-historia.py y lineas-voz.json.

En técnico: Pillow dibuja texto y tarjetas por cuadro (entrada con resorte, interruptor que se prende, texto que se
escribe), numpy sintetiza la música y un "pop" en cada tarjeta, y FFmpeg une todo (hqdn3d para limpiar el grano de
Cycles, H.264 a 30 fps). Truco para recordarlo: "cuadros + letras + tarjetas + música = reel".
"""
import json, math, os, subprocess, sys, tempfile, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
FUENTES = os.path.join(AQUI, '..', '..', 'remotion', 'public', 'fuentes')
W, H = 1080, 1920
SERIFA = '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf'
VERDE = (37, 211, 102)


def fuente(nombre, tam):
    return ImageFont.truetype(os.path.join(FUENTES, nombre), tam)


def resorte(x):
    """0 → 1 con un rebote corto (entrada de las tarjetas)."""
    if x <= 0: return 0.0
    if x >= 1: return 1.0
    return 1 - math.exp(-6 * x) * math.cos(9 * x)


def partir(texto, f, ancho, d):
    lineas, actual = [], ''
    for p in texto.split():
        prueba = (actual + ' ' + p).strip()
        if d.textlength(prueba, font=f) <= ancho: actual = prueba
        else: lineas.append(actual); actual = p
    if actual: lineas.append(actual)
    return lineas


def subtitulo(capa, plan, t):
    f_actual = next((f for f in plan['frases'] if f['inicio'] - 0.05 <= t <= f['fin'] + 0.25), None)
    if not f_actual: return
    d = ImageDraw.Draw(capa)
    k = min(1, (t - f_actual['inicio'] + 0.05) / 0.18)
    f = ImageFont.truetype(SERIFA, int(66 * (0.88 + 0.12 * k)))
    lineas = partir(f_actual['subtitulo'], f, W - 140, d)
    y = 1500 - (len(lineas) - 1) * 40
    for linea in lineas:
        w = d.textlength(linea, font=f); x = (W - w) / 2
        for dx, dy in ((4, 5), (-2, 2), (2, -2)):
            d.text((x + dx, y + dy), linea, font=f, fill=(0, 0, 0, int(190 * k)))
        d.text((x, y), linea, font=f, fill=(255, 255, 255, int(255 * k)))
        y += 80
    if f_actual is plan['frases'][-1]:  # flecha que late hacia el botón de seguir
        ax = W / 2 + d.textlength(lineas[-1], font=f) / 2 + 28 + 10 * math.sin(t * 9); ay = y - 46
        d.polygon([(ax, ay - 22), (ax + 40, ay), (ax, ay + 22)], fill=(255, 205, 90, int(255 * k)))


def tarjeta(capa, frase, t):
    tj = frase['tarjeta']; edad = t - (frase['inicio'] - 0.15)
    if edad < 0 or t > frase['fin'] + 0.2: return
    salida = max(0.0, (t - frase['fin']) / 0.2)
    k = resorte(edad / 0.45) * (1 - salida)
    x0 = 470 + (1 - k) * 640; y0 = 250; ancho, alto = 560, 330
    caja = Image.new('RGBA', (ancho + 40, alto + 40), (0, 0, 0, 0)); d = ImageDraw.Draw(caja)
    d.rounded_rectangle((24, 28, ancho + 24, alto + 28), 36, fill=(0, 0, 0, 90))  # sombra
    d.rounded_rectangle((16, 16, ancho + 16, alto + 16), 36, fill=(255, 255, 255, 250))
    d.ellipse((46, 46, 126, 126), fill=VERDE)
    n = str(tj.get('paso', ''))
    fn = fuente('InterDisplay-ExtraBold.otf', 48)
    d.text((86 - d.textlength(n, font=fn) / 2, 56), n, font=fn, fill=(255, 255, 255))
    ft = fuente('Inter-Bold.otf', 40)
    y = 52
    for linea in partir(tj['titulo'], ft, ancho - 150, d)[:2]:
        d.text((150, y), linea, font=ft, fill=(20, 24, 32)); y += 50
    fd = fuente('Inter-Regular.otf', 32)
    detalle = tj.get('detalle', '')
    if tj.get('paso') == 3:  # el mensaje se va escribiendo, dentro de una burbuja de chat
        letras = int(len(detalle) * min(1, max(0, (edad - 0.4) / 1.4)))
        d.rounded_rectangle((46, 180, ancho - 14, 300), 22, fill=(217, 253, 211))
        yy = 196
        for linea in partir(detalle[:letras] + ('|' if letras < len(detalle) else ''), fd, ancho - 110, d)[:2]:
            d.text((68, yy), linea, font=fd, fill=(20, 24, 32)); yy += 42
    else:
        yy = max(y + 18, 160)
        for linea in partir(detalle, fd, ancho - 80, d)[:2]:
            d.text((46, yy), linea, font=fd, fill=(90, 96, 110)); yy += 42
        if tj.get('paso') == 2:  # interruptor que se prende
            on = min(1, max(0, (edad - 0.7) / 0.25))
            fondo = tuple(int(a + (b - a) * on) for a, b in zip((200, 200, 205), VERDE))
            d.rounded_rectangle((ancho - 140, 250, ancho - 20, 310), 30, fill=fondo)
            cx = ancho - 110 + 60 * on
            d.ellipse((cx - 24, 256, cx + 24, 304), fill=(255, 255, 255))
    capa.alpha_composite(caja, (int(x0), y0))


def sonido(plan, ruta):
    sr = 44100; dur = plan['duracion']; t = np.arange(int(sr * dur)) / sr; total = np.zeros_like(t)
    acordes = [(261.6, 329.6, 392.0), (196.0, 246.9, 293.7), (220.0, 261.6, 329.6), (174.6, 220.0, 261.6)]
    for c in range(int(dur // 2) + 1):
        for f0 in acordes[c % 4]:
            i = int(c * 2 * sr); n = min(len(t) - i, int(2.2 * sr))
            if n <= 0: continue
            tt = np.arange(n) / sr
            total[i:i + n] += 0.045 * (np.sin(2 * np.pi * f0 * tt) + 0.2 * np.sin(4 * np.pi * f0 * tt)) * np.minimum(1, tt / 0.02) * np.exp(-tt / 1.2)
        for b in range(4):
            i = int((c * 2 + b * 0.5) * sr); n = min(len(t) - i, int(0.25 * sr))
            if n <= 0: continue
            tt = np.arange(n) / sr
            total[i:i + n] += 0.07 * np.sin(2 * np.pi * acordes[c % 4][0] / 2 * tt) * np.exp(-tt / 0.08)
    for f in plan['frases']:  # "pop" cuando entra cada tarjeta
        if not f.get('tarjeta'): continue
        i = int(max(0, f['inicio'] - 0.15) * sr); n = min(len(t) - i, int(0.18 * sr)); tt = np.arange(n) / sr
        total[i:i + n] += 0.25 * np.sin(2 * np.pi * (600 + 900 * tt / 0.18) * tt) * np.exp(-tt / 0.04)
    total = total / (np.abs(total).max() + 1e-9) * 0.7
    with wave.open(ruta, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((total * 32767).astype('<i2').tobytes())


def cuadro(img, plan, t):
    capa = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for f in plan['frases']:
        if f.get('tarjeta'): tarjeta(capa, f, t)
    subtitulo(capa, plan, t)
    return Image.alpha_composite(img.convert('RGBA'), capa).convert('RGB')


def main(plan_ruta, cuadros, salida):
    plan = json.load(open(plan_ruta, encoding='utf-8')); fps = plan['fps']
    archivos = sorted(f for f in os.listdir(cuadros) if f.endswith('.png'))
    tmp = tempfile.mkdtemp()
    for i, f in enumerate(archivos):
        img = Image.open(os.path.join(cuadros, f)).convert('RGB').resize((W, H), Image.LANCZOS)
        cuadro(img, plan, i / fps).save(os.path.join(tmp, f'c{i:04d}.png'))
    sonido(plan, os.path.join(tmp, 'musica.wav'))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(fps), '-i', os.path.join(tmp, 'c%04d.png'),
                    '-i', os.path.join(tmp, 'musica.wav'), '-vf', 'hqdn3d=2:1.5:4:3', '-c:v', 'libx264', '-crf', '19',
                    '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', salida], check=True)
    print('listo', salida)


if __name__ == '__main__':
    main(*sys.argv[1:4])
