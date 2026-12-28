# Música y efectos sintetizados de la toma (sin archivos de afuera): acorde suave, golpe en cada corte y campanita al celebrar.
import numpy as np, wave, os
SR, DUR = 44100, 7; N = int(round(DUR * SR)); t = np.arange(N) / SR; a = np.zeros(N)
def put(x, t0): i = int(t0 * SR); a[i:i + len(x)] += x[:max(0, N - i)]
nota = lambda m, d, v=0.2: v * np.sin(2 * np.pi * 440 * 2 ** ((m - 69) / 12) * np.arange(int(d * SR)) / SR) * np.exp(-np.arange(int(d * SR)) / SR * 2.5)
for k, m in enumerate((57, 60, 64, 67, 57, 60, 64, 69, 53, 57, 60, 65, 55, 59, 62, 67)): put(nota(m, 0.9, 0.09), k * 0.43)
for c in (2.4, 4.6): put(0.5 * np.random.default_rng(3).normal(0, 1, int(0.25 * SR)) * np.linspace(1, 0, int(0.25 * SR)) ** 3, c - 0.05)
for k, m in enumerate((72, 76, 79, 84)): put(nota(m, 1.2, 0.18), 4.6 + 0.09 * k)
a = 0.9 * a / np.abs(a).max()
os.makedirs(os.path.dirname(os.path.abspath(__file__)) + '/build', exist_ok=True)
with wave.open(os.path.dirname(os.path.abspath(__file__)) + '/build/audio.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a * 32767).astype(np.int16).tobytes())
