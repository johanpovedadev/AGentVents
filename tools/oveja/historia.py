"""Permite usar el mismo motor con otra historia: --historia ../dos-horas pone primero su guion.py, escenas.py y audio.py."""
import os, sys
AQUI_MOTOR=os.path.dirname(os.path.abspath(__file__)); HISTORIA=AQUI_MOTOR
if '--historia' in sys.argv:
    i=sys.argv.index('--historia'); HISTORIA=os.path.abspath(sys.argv[i+1]); del sys.argv[i:i+2]
    sys.path.insert(0,HISTORIA)
