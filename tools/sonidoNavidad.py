"""Música y efectos del reel de Navidad con movimiento (ADR-037).

En fácil: arma el sonido del video con matemáticas, sin bajar canciones ni efectos de nadie: acordes suaves de
fondo, campanitas, un "pop" cuando entra cada mensaje, tecleo mientras el agente escribe, campana cuando queda la
cita, barridos entre escenas y un "boing" cuando Lion cae. Los tiempos los saca del mismo guion del video
(remotion/src/navidad/guionNavidad.js), así el sonido y la imagen nunca se descuadran.

Técnico: síntesis aditiva y ruido filtrado con numpy, WAV mono 44,1 kHz de 16 bits. Lee el guion con `node -p`.
Truco para recordarlo: "el sonido sale del mismo reloj que la imagen".

Uso (desde la raíz del repo): python3 tools/sonidoNavidad.py [salida.wav]
"""
import json, os, subprocess, sys, wave
import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'remotion', 'public', 'navidad', 'sonido-navidad.wav')
SR = 44100

def leer_guion():
    ruta = os.path.join(RAIZ, 'remotion', 'src', 'navidad', 'guionNavidad.js')
    salida = subprocess.run(['node', '-p', f'JSON.stringify(require({json.dumps(ruta)}))'], capture_output=True, text=True, check=True)
    return json.loads(salida.stdout)

def envolvente(n, ataque=0.005, caida=0.1):
    t = np.arange(n) / SR
    return np.minimum(1, t / ataque) * np.exp(-t / caida)

def pop(f0=900, f1=300, dur=0.09, vol=0.5):
    n = int(SR * dur); f = np.linspace(f0, f1, n)
    return vol * np.sin(2 * np.pi * np.cumsum(f) / SR) * envolvente(n, 0.002, dur / 3)

def tono(f, dur, vol=0.3, caida=0.25, armonicos=(1, 2.01, 3.02), pesos=(1, 0.4, 0.15)):
    n = int(SR * dur); t = np.arange(n) / SR
    return vol * sum(w * np.sin(2 * np.pi * f * h * t) for h, w in zip(armonicos, pesos)) * envolvente(n, 0.003, caida)

def barrido(dur=0.35, vol=0.35, semilla=3):
    n = int(SR * dur); r = np.random.default_rng(semilla).normal(0, 1, n)
    cs = np.linspace(0.02, 0.4, n); out = np.zeros(n); y = 0.0
    for i in range(n):
        y += cs[i] * (r[i] - y); out[i] = y
    return vol * out * np.sin(np.pi * np.arange(n) / n) ** 2 / (np.abs(out).max() + 1e-9)

def tecleo(dur, vol=0.18, semilla=5):
    n = int(SR * dur); out = np.zeros(n); rng = np.random.default_rng(semilla); t = 0.0
    while t < dur - 0.03:
        i = int(t * SR); m = int(SR * 0.012)
        out[i:i + m] += vol * rng.normal(0, 1, m) * envolvente(m, 0.0005, 0.003)
        t += rng.uniform(0.06, 0.13)
    return out

def boing(dur=0.4, vol=0.35):
    n = int(SR * dur); t = np.arange(n) / SR
    f = 340 + 260 * np.exp(-t * 8) * np.cos(t * 40)
    return vol * np.sin(2 * np.pi * np.cumsum(f) / SR) * envolvente(n, 0.003, 0.15)

def armar(g):
    dur = g['DURACION_S']; total = np.zeros(int(SR * (dur + 1)))
    def mezclar(x, seg):
        i = max(0, int(seg * SR)); x = x[:len(total) - i]; total[i:i + len(x)] += x
    # Música de fondo: Do - La menor - Fa - Sol, un acorde cada 2 s, con campanitas cada medio segundo.
    acordes = [(261.6, 329.6, 392.0), (220.0, 261.6, 329.6), (174.6, 220.0, 261.6), (196.0, 246.9, 293.7)]
    for c in range(int(dur // 2) + 1):
        for f in acordes[c % 4]:
            mezclar(tono(f, 2.2, 0.05, caida=1.2, armonicos=(1, 2), pesos=(1, 0.2)), c * 2.0)
            mezclar(tono(f / 2, 2.2, 0.04, caida=1.0, armonicos=(1,), pesos=(1,)), c * 2.0)
        for b in range(4):
            mezclar(tono(acordes[c % 4][b % 3] * 4, 0.4, 0.035, caida=0.12), c * 2.0 + b * 0.5 + 0.25)
    # Efectos pegados al guion.
    mezclar(tono(1318, 0.25, 0.25, caida=0.08), 0.0); mezclar(tono(1760, 0.2, 0.2, caida=0.08), 0.08)   # notificación
    for m in g['CHAT']:
        mezclar(barrido(0.18, 0.18) if m['mio'] else tono(1046, 0.18, 0.18, caida=0.06), m['seg'] - (0.08 if m['mio'] else 0))
        mezclar(pop(1000 if m['mio'] else 700, 350, 0.08, 0.4), m['seg'])
    for a, b in g['ESCRIBIENDO']:
        mezclar(tecleo(b - a), a)
    mezclar(tono(880, 1.0, 0.25, caida=0.4) + tono(1320, 1.0, 0.15, caida=0.4), g['SELLO_SEG'])          # cita agendada
    escenas = {e['id']: e for e in g['ESCENAS']}
    for e in g['ESCENAS'][1:]:
        mezclar(barrido(0.4, 0.45), e['desde'] - 0.2)
    fam = escenas['familia']['desde']
    mezclar(boing(), fam + 0.3)
    mezclar(pop(1500, 500, 0.12, 0.35), fam + 1.5)
    for i in range(14):
        mezclar(pop(2000 + 120 * i, 900, 0.05, 0.12), fam + 2.2 + i * 0.03)                           # confeti
    rec = escenas['recordatorio']['desde']
    for i in range(len(escenas['recordatorio']['tarjetas'])):
        mezclar(pop(900, 400, 0.08, 0.3), rec + 0.35 + i * 0.55); mezclar(tono(1568, 0.3, 0.15, caida=0.1), rec + 0.7 + i * 0.55)
    gui = escenas['guia']['desde']
    mezclar(boing(), gui + 0.4); mezclar(tono(1046, 0.6, 0.2, caida=0.3) + tono(1568, 0.6, 0.12, caida=0.3), gui + 0.6)
    total = total[:int(SR * dur)]
    return total / max(1e-9, np.abs(total).max()) * 0.85

def guardar(senal, ruta):
    os.makedirs(os.path.dirname(os.path.abspath(ruta)), exist_ok=True)
    with wave.open(ruta, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((senal * 32767).astype('<i2').tobytes())

if __name__ == '__main__':
    guardar(armar(leer_guion()), SALIDA)
    print('listo', SALIDA)
