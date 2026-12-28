"""Une las tomas (3D y tiza) en el reel final 1080x1920: subtítulo palabra por palabra, letrerito de la hora y sonido.

    python3 armarHistoria.py <plan.json> <carpeta_tomas> <salida.mp4> [carpeta_de_la_historia]

La carpeta de la historia trae su propio `sonido_*.py` con banda(plan, ruta); sin ella suena "La silla vacía".

En fácil: pega las fotos en orden, escribe lo que va diciendo Lion y le pone los sonidos.
En técnico: Pillow por cuadro → rawvideo por tubería a FFmpeg (H.264, 30 fps); el color se aviva con `eq`.
"""
import glob, importlib.util, json, math, os, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
from sonido import banda

FUENTES = os.path.join(AQUI, '..', '..', '..', 'remotion', 'public', 'fuentes'); W, H = 1080, 1920
letra = lambda n, t: ImageFont.truetype(os.path.join(FUENTES, n), t)
F_SUB, F_SELLO = letra('InterDisplay-ExtraBold.otf', 86), letra('Inter-Bold.otf', 44)
Y_SUB, ANCHO = 1452, 900  # encima de los botones de TikTok e Instagram, sin tapar la cara


def rebote(x): return 0.0 if x <= 0 else 1.0 if x >= 1.2 else 1 - math.exp(-7 * x) * math.cos(9 * x)


def renglones(pals, d, ancho=ANCHO):
    esp = d.textlength(' ', font=F_SUB); total = sum(d.textlength(p['texto'], font=F_SUB) for p in pals) + esp * (len(pals) - 1)
    n = max(1, math.ceil(total / ancho)); meta = total / n; r, a, an = [], [], 0
    for p in pals:
        w = d.textlength(p['texto'], font=F_SUB)
        if a and (an + w > ancho or (an + w / 2 > meta and len(r) < n - 1)): r.append((a, an - esp)); a, an = [], 0
        a.append((p, w)); an += w + esp
    r.append((a, an - esp)); return r, esp


def subtitulo(img, toma, t):
    d = ImageDraw.Draw(img); rs, esp = renglones(toma['palabras'], d, 1030 if toma.get('baja') else 1000 if toma.get('estilo') == '2d' else ANCHO); y = Y_SUB + toma.get('baja', 0) - (len(rs) - 1) * 50
    for ps, an in rs:
        x = (W - an) / 2
        for p, w in ps:
            k = rebote((t - p['inicio'] + 0.08) / 0.2)
            if k > 0:
                color = (255, 205, 60) if p['fuerte'] else (255, 255, 255); dy = 26 * (1 - k)
                d.text((x + 4, y + dy + 7), p['texto'], font=F_SUB, fill=(0, 0, 0), stroke_width=9, stroke_fill=(0, 0, 0))
                d.text((x, y + dy), p['texto'], font=F_SUB, fill=color, stroke_width=8, stroke_fill=(20, 22, 32))
            x += w + esp
        y += 100


def sello(img, texto, edad):
    k = rebote(edad / 0.3); d = ImageDraw.Draw(img); w = d.textlength(texto, font=F_SELLO); y = 168 - 120 * (1 - k)
    d.rounded_rectangle((W / 2 - w / 2 - 34, y - 8, W / 2 + w / 2 + 34, y + 70), 38, fill=(20, 22, 32)); d.text((W / 2 - w / 2, y + 4), texto, font=F_SELLO, fill=(255, 244, 224))


def titular(img, toma, t):
    """El gancho en grande arriba, completo desde el primer cuadro (máximo 4 palabras); se prende la palabra que suena."""
    d = ImageDraw.Draw(img); pals = [p['texto'].upper() for p in toma['palabras']]; n = max(1, len(pals) // 2); y = 236
    k = 1 - 0.12 * math.exp(-9 * (t - toma['desde'])) * math.cos(16 * (t - toma['desde']))
    for a, fila in ((0, pals[:n]), (n, pals[n:])):
        tam = 132
        while d.textlength(' '.join(fila), font=letra('InterDisplay-ExtraBold.otf', tam)) > 960: tam -= 4
        fu = letra('InterDisplay-ExtraBold.otf', int(tam * k)); esp = d.textlength(' ', font=fu); x = (W - d.textlength(' '.join(fila), font=fu)) / 2
        for i, w in enumerate(fila):
            p = toma['palabras'][a + i]; color = (255, 205, 60) if p['fuerte'] or p['inicio'] - 0.05 <= t < p['fin'] else (255, 255, 255)
            d.text((x + 5, y + 9), w, font=fu, fill=(0, 0, 0), stroke_width=12, stroke_fill=(0, 0, 0)); d.text((x, y), w, font=fu, fill=color, stroke_width=11, stroke_fill=(20, 22, 32)); x += d.textlength(w, font=fu) + esp
        y += int(tam * 1.14)


def banda_de(carpeta):
    if not carpeta: return banda
    ruta = glob.glob(os.path.join(carpeta, 'sonido_*.py'))[0]; m = importlib.util.spec_from_file_location('sonido_historia', ruta); mod = importlib.util.module_from_spec(m); m.loader.exec_module(mod); return mod.banda


def main(plan_ruta, tomas, salida, historia=None):
    plan = json.load(open(plan_ruta, encoding='utf-8')); fps = plan['fps']; wav = os.path.join(tempfile.mkdtemp(), 'banda.wav'); banda_de(historia)(plan, wav)
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-i', wav, '-c:v', 'libx264', '-preset', 'medium', '-crf', '21',
                           '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', salida], stdin=subprocess.PIPE)
    from PIL import ImageEnhance
    for toma in plan['tomas']:
        d = os.path.join(tomas, toma['id']); listos = sorted(f for f in os.listdir(d) if f.endswith('.png'))
        for i in range(toma['cuadros']):
            f = f'{i:04d}.png'
            if f not in listos: f = max((x for x in listos if x <= f), default=listos[0])  # borrador a menos cuadros
            img = Image.open(os.path.join(d, f)).convert('RGB')
            if not toma['id'].startswith('tiza') and toma.get('estilo') != '2d':
                img = ImageEnhance.Color(img).enhance(1.16); img = ImageEnhance.Contrast(img).enhance(1.05); img = ImageEnhance.Brightness(img).enhance(1.05)
            if img.size != (W, H): img = img.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 55, 2))
            t = toma['desde'] + i / fps; (titular if toma.get('titular') else subtitulo)(img, toma, t)
            if toma['sello']: sello(img, toma['sello'], i / fps + 0.05)
            ff.stdin.write(img.tobytes())
    ff.stdin.close(); assert ff.wait() == 0; print('listo', salida)


if __name__ == '__main__': main(*sys.argv[1:5])
