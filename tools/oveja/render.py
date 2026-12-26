"""Arma el reel completo: python3 render.py salida.mp4 [--historia ../dos-horas]   (unos 2 minutos en 4 núcleos)

En fácil: reparte los cuadros entre los núcleos, une los pedazos y les pone la música.
También deja al lado salida.voz.json con las frases para la voz de Lion.
"""
import json, os, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
from historia import HISTORIA, AQUI_MOTOR
from escenas import *
import numpy as np
TOTAL = int(round(DUR * FPS)); PARTES = 8

def pedazo(arg):
    i, ruta = arg
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W}x{H}', '-r', str(FPS),
                          '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-threads', '1', ruta],
                         stdin=subprocess.PIPE)
    arr = np.zeros((H, W, 4), np.uint8); s = skia.Surface(arr, colorType=skia.kRGBA_8888_ColorType)
    with s as c:
        for k in range(i * TOTAL // PARTES, (i + 1) * TOTAL // PARTES):
            cuadro(c, k / FPS); p.stdin.write(arr.tobytes())
    p.stdin.close()
    if p.wait(): raise RuntimeError(f'FFmpeg falló en el pedazo {i}')
    return ruta

def frases():
    return [{'inicio': a, 'fin': b, 'voz': voz(s)} for a, b, s in FRASES]

if __name__ == '__main__':
    salida = os.path.abspath(sys.argv[1])
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([sys.executable, os.path.join(HISTORIA, 'audio.py'), os.path.join(tmp, 'audio.wav')], check=True, cwd=HISTORIA,
                       env={**os.environ, 'PYTHONPATH': os.pathsep.join([HISTORIA, AQUI_MOTOR])})
        with ProcessPoolExecutor(os.cpu_count() or 2) as ex:
            rutas = list(ex.map(pedazo, [(i, os.path.join(tmp, f'{i}.mp4')) for i in range(PARTES)]))
        lista = os.path.join(tmp, 'lista.txt'); open(lista, 'w').write(''.join(f"file '{r}'\n" for r in rutas))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-i', os.path.join(tmp, 'audio.wav'),
                        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', salida], check=True)
    with open(os.path.splitext(salida)[0] + '.voz.json', 'w') as f:
        f.write('[\n' + ',\n'.join('  ' + json.dumps(x, ensure_ascii=False) for x in frases()) + '\n]\n')
    print('Listo:', salida)
