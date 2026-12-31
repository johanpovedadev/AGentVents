"""Arma el reel "La escena" (modelo del reel de las decisiones).

Uso:  python3 armar_la_escena.py --foto FOTO.jpg --video VIDEO.mp4 --salida la-escena.mp4
Sin --foto/--video arma una vista previa con fondos de muestra.
Sin voz: la voz de Lion se pone después, solo si Johan lo pide.
"""
import argparse, os, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1080, 1920, 30
AQUI = os.path.dirname(os.path.abspath(__file__))
FUENTE = "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf"
LION = os.environ.get("LION_PNG", os.path.join(AQUI, "..", "recortes-lion", "lion-saludo-abierta.png"))
TITULO = "TU NEGOCIO CAMBIA\nCUANDO ENTIENDES ESTO"
# (inicio, fin, texto) a ~4 sílabas por segundo
LINEAS = [
    (0.0, 4.5, "Una clienta te escribió\na las 9:40 de la noche.", "Una clienta te escribió a las nueve y cuarenta de la noche."),
    (4.5, 6.1, "No le contestaste.", "No le contestaste."),
    (6.1, 8.1, "Ya tomó la decisión.", "Ya tomó la decisión."),
    (8.1, 10.6, "Se fue con el que\nsí respondió.", "Se fue con el que sí respondió."),
    (10.6, 12.7, "No perdiste por precio.", "No perdiste por precio."),
    (12.7, 14.9, "Perdiste por silencio.", "Perdiste por silencio."),
    (14.9, 21.0, "Comenta GUÍA y te mando\nlos 3 mensajes para\nque no te pase.", "Comenta GUÍA y te mando los tres mensajes para que no te pase."),
]
DUR = 21.0
# (inicio, fin, fuente, recorte): cambio de escena cada 2,2 a 3 s
ESCENAS = [
    (0.0, 2.4, "video", 0.0), (2.4, 4.5, "video", 6.0), (4.5, 6.1, "video", 10.0), (6.1, 8.1, "foto", 1.00),
    (8.1, 10.6, "video", 14.0), (10.6, 12.7, "foto", 1.15), (12.7, 14.9, "foto", 1.30),
    (14.9, 18.0, "video", 20.0), (18.0, 21.0, "foto", 1.05),
]

def run(c):
    subprocess.run(c, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

def texto_png(ruta, texto, tam, y_frac, caja=True, color=(255, 255, 255)):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FUENTE, tam)
    bb = d.multiline_textbbox((0, 0), texto, font=f, align="center", spacing=14)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    x, y = (W - tw) // 2, int(H * y_frac) - th // 2
    if caja:
        d.rounded_rectangle((x - 36, y - 28, x + tw + 36, y + th + 40), 28, fill=(0, 0, 0, 170))
    d.multiline_text((x, y - bb[1]), texto, font=f, fill=color, align="center", spacing=14,
                     stroke_width=0 if caja else 6, stroke_fill=(0, 0, 0))
    im.save(ruta)

def _cielo(d, w, h, horizonte):
    for yy in range(horizonte):
        t = yy / horizonte
        d.line([(0, yy), (w, yy)], fill=(int(40 + 215 * t), int(30 + 120 * t), int(90 - 30 * t)))

def muestras(tmp):
    """Fondos dibujados (sin fotos reales): mar al atardecer y silueta con los brazos abiertos."""
    w, h = W * 2, H * 2
    hz = int(h * .62)
    # A: el mar al atardecer, con sol y brillos en el agua
    a = Image.new("RGB", (w, h)); d = ImageDraw.Draw(a); _cielo(d, w, h, hz)
    d.ellipse((w // 2 - 260, hz - 330, w // 2 + 260, hz + 190), fill=(255, 196, 92))
    for yy in range(hz, h):
        t = (yy - hz) / (h - hz)
        d.line([(0, yy), (w, yy)], fill=(int(200 - 170 * t), int(110 - 80 * t), int(80 - 20 * t)))
    import random; random.seed(7)
    for _ in range(420):
        y = random.randint(hz + 10, h); x = random.randint(0, w); L = random.randint(30, 160)
        k = 1 - (y - hz) / (h - hz)
        d.line([(x, y), (x + L, y)], fill=(255, int(170 + 60 * k), int(90 + 40 * k)), width=random.randint(3, 7))
    video = os.path.join(tmp, "mar.png"); a.save(video)
    # B: silueta en el acantilado con los brazos abiertos
    b = a.copy(); d = ImageDraw.Draw(b); neg = (14, 10, 20)
    d.polygon([(0, int(h * .70)), (int(w * .30), int(h * .66)), (int(w * .62), int(h * .69)), (w, int(h * .75)), (w, h), (0, h)], fill=neg)
    cx, cy = int(w * .5), int(h * .66)
    d.ellipse((cx - 48, cy - 520, cx + 48, cy - 420), fill=neg)                      # cabeza
    d.polygon([(cx - 70, cy - 420), (cx + 70, cy - 420), (cx + 55, cy - 170), (cx - 55, cy - 170)], fill=neg)  # torso
    d.line([(cx - 60, cy - 400), (cx - 300, cy - 640)], fill=neg, width=42)        # brazos abiertos
    d.line([(cx + 60, cy - 400), (cx + 300, cy - 640)], fill=neg, width=42)
    d.line([(cx - 30, cy - 180), (cx - 70, cy + 10)], fill=neg, width=50)          # piernas
    d.line([(cx + 30, cy - 180), (cx + 70, cy + 10)], fill=neg, width=50)
    foto = os.path.join(tmp, "silueta.png"); b.save(foto)
    return foto, video

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--foto"); ap.add_argument("--video")
    ap.add_argument("--salida", default=os.path.join(AQUI, "la-escena-muestra.mp4"))
    a = ap.parse_args()
    tmp = tempfile.mkdtemp()
    foto, video = (a.foto, a.video) if a.foto and a.video else muestras(tmp)
    # 1. Escenas de fondo
    partes = []
    for i, (t0, t1, fuente, p) in enumerate(ESCENAS):
        out = os.path.join(tmp, f"esc{i}.mp4"); n = int(round((t1 - t0) * FPS))
        if fuente == "foto":  # acercamiento lento: la foto se mueve
            vf = (f"scale={W*2}:{H*2}:force_original_aspect_ratio=increase,crop={W*2}:{H*2},"
                  f"zoompan=z='{p}+0.0015*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{H}:fps={FPS}")
            run(["ffmpeg", "-y", "-loop", "1", "-i", foto, "-vf", vf, "-frames:v", str(n), "-pix_fmt", "yuv420p", out])
        elif video.endswith(".png"):
            vf = (f"scale={W*2}:{H*2}:force_original_aspect_ratio=increase,crop={W*2}:{H*2},"
                  f"zoompan=z='1.1':x='{int(p*20)}+on*1.2':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{H}:fps={FPS}")
            run(["ffmpeg", "-y", "-loop", "1", "-i", video, "-vf", vf, "-frames:v", str(n), "-pix_fmt", "yuv420p", out])
        else:
            vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS}"
            run(["ffmpeg", "-y", "-stream_loop", "-1", "-ss", str(p), "-i", video, "-an", "-vf", vf,
                 "-frames:v", str(n), "-pix_fmt", "yuv420p", out])
        partes.append(out)
    lista = os.path.join(tmp, "lista.txt")
    open(lista, "w").write("".join(f"file '{x}'\n" for x in partes))
    fondo = os.path.join(tmp, "fondo.mp4")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", fondo])
    # 2. Textos: título fijo arriba todo el video, subtítulo abajo, "Comenta GUÍA" desde el segundo 4
    titulo = os.path.join(tmp, "titulo.png"); texto_png(titulo, TITULO, 66, 0.13)
    pide = os.path.join(tmp, "pide.png"); texto_png(pide, "Comenta GUÍA 👇".replace(" 👇", ""), 46, 0.24, color=(255, 214, 10))
    ins = ["-i", fondo, "-i", titulo, "-i", pide]
    filt = "[0][1]overlay=0:0[v0];[v0][2]overlay=0:0:enable='between(t,4,21)'[v1]"
    k = 3; ultimo = "v1"
    for j, (t0, t1, tx, _voz) in enumerate(LINEAS):
        png = os.path.join(tmp, f"l{j}.png"); texto_png(png, tx, 62, 0.70)
        ins += ["-i", png]
        filt += f";[{ultimo}][{k}]overlay=0:0:enable='between(t,{t0},{t1})'[v{k}]"; ultimo = f"v{k}"; k += 1
    # 3. Lion solo como firma: pequeño, abajo a la derecha, en el cierre
    ins += ["-i", LION]
    filt += f";[{k}]scale=-1:300[lion];[{ultimo}][lion]overlay=W-w-30:H-h-40:enable='between(t,14.9,21)'[out]"
    run(["ffmpeg", "-y", *ins, "-filter_complex", filt, "-map", "[out]", "-t", str(DUR),
         "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", a.salida])
    import json
    voz = [{"inicio": round(t0 + 0.1, 2), "fin": round(t0 + 0.1 + len(v.split()) * 0.42, 2) if j < len(LINEAS) - 1 else round(t1 - 0.6, 2), "voz": v}
           for j, (t0, t1, _t, v) in enumerate(LINEAS)]
    for j in range(len(voz) - 1):
        voz[j]["fin"] = min(voz[j]["fin"], round(LINEAS[j + 1][0] - 0.1, 2))
    open(os.path.splitext(a.salida)[0] + ".voz.json", "w").write(json.dumps(voz, ensure_ascii=False, indent=1))
    print(a.salida)

if __name__ == "__main__":
    main()
