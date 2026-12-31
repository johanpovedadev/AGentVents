"""Reels de Lion en tiza. Uso:
  python3 tools/tiza/tiza.py <historia> salida.mp4        (video completo)
  python3 tools/tiza/tiza.py <historia> salida.png 1.2    (un solo cuadro, en segundos)
Las historias son los archivos de historias/ (llego_tarde, nosotros, plantada, en_visto, once_noche, pausa, por_escrito, diez_minutos)."""
import importlib, os, sys
from PIL import Image
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import motor

if __name__ == '__main__':
    historias = sorted(f[:-3] for f in os.listdir(f'{AQUI}/historias') if f.endswith('.py') and not f.startswith('_'))
    if len(sys.argv) < 3 or sys.argv[1] not in historias: raise SystemExit(f"{__doc__}\nHistorias: {', '.join(historias)}")
    motor.usar(importlib.import_module(f'historias.{sys.argv[1]}')); sal = sys.argv[2]
    if sal.endswith('.png'): Image.frombytes('RGB', (motor.W, motor.H), motor.cuadro(int(float(sys.argv[3]) * motor.FPS))).save(sal)
    else: motor.video(sal)
