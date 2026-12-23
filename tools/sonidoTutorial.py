"""Música y efectos del reel "3 cosas que tu WhatsApp hace solo" (ADR-037).

En fácil: igual que el de Navidad: el sonido se arma con matemáticas y toma los tiempos del guion del video
(remotion/src/tutorial/guionTutorial.js): un "pop" por cada mensaje que llega, un toque cuando el dedo toca la
pantalla, un clic cuando se prende el interruptor, tecleo mientras se escribe, barridos entre escenas y una campana
con "boing" en el cierre. Sin campanitas de Navidad: este video sirve todo el año.

Técnico: reutiliza las funciones de tools/sonidoNavidad.py; lee guion.momentos() con `node -p`.
Uso (desde la raíz del repo): python3 tools/sonidoTutorial.py [salida.wav]
"""
import json, os, subprocess, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sonidoNavidad import SR, RAIZ, pop, tono, barrido, tecleo, boing, guardar  # noqa: E402

SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'remotion', 'public', 'tutorial', 'sonido-tutorial.wav')

def leer():
    ruta = os.path.join(RAIZ, 'remotion', 'src', 'tutorial', 'guionTutorial.js')
    js = f'const g = require({json.dumps(ruta)}); JSON.stringify({{ dur: g.DURACION_S, m: g.momentos() }})'
    return json.loads(subprocess.run(['node', '-p', js], capture_output=True, text=True, check=True).stdout)

def armar(datos):
    dur, m = datos['dur'], datos['m']
    total = np.zeros(int(SR * (dur + 1)))
    def mezclar(x, seg):
        i = max(0, int(seg * SR)); x = x[:len(total) - i]; total[i:i + len(x)] += x
    # Fondo alegre y sencillo: Fa - Do - Sol - La menor, un acorde cada 2 s, con pulso suave.
    acordes = [(174.6, 220.0, 261.6), (261.6, 329.6, 392.0), (196.0, 246.9, 293.7), (220.0, 261.6, 329.6)]
    for c in range(int(dur // 2) + 1):
        for f in acordes[c % 4]:
            mezclar(tono(f, 2.2, 0.05, caida=1.2, armonicos=(1, 2), pesos=(1, 0.2)), c * 2.0)
        for b in range(4):
            mezclar(tono(acordes[c % 4][0] / 2, 0.3, 0.08, caida=0.12, armonicos=(1,), pesos=(1,)), c * 2.0 + b * 0.5)
    for s in m['entrantes']: mezclar(tono(1046, 0.18, 0.2, caida=0.06), s); mezclar(pop(700, 350, 0.08, 0.35), s)
    for s in m['toques']: mezclar(pop(1300, 600, 0.06, 0.4), s)
    for s in m['interruptores']: mezclar(pop(2200, 1400, 0.03, 0.35), s); mezclar(tono(1568, 0.15, 0.12, caida=0.05), s + 0.04)
    for a, b in m['escritura']: mezclar(tecleo(max(0.1, b - a)), a)
    for s in m['enviados']: mezclar(barrido(0.18, 0.18), s - 0.08); mezclar(pop(1000, 350, 0.08, 0.4), s)
    for s in m['cortes']: mezclar(barrido(0.4, 0.45), s - 0.2)
    mezclar(boing(), m['cierre'] + 0.3); mezclar(tono(1046, 0.6, 0.2, caida=0.3) + tono(1568, 0.6, 0.12, caida=0.3), m['cierre'] + 0.5)
    for i in range(14): mezclar(pop(2000 + 120 * i, 900, 0.05, 0.12), m['cierre'] + 1.0 + i * 0.03)
    total = total[:int(SR * dur)]
    return total / max(1e-9, np.abs(total).max()) * 0.85

if __name__ == '__main__':
    guardar(armar(leer()), SALIDA)
    print('listo', SALIDA)
