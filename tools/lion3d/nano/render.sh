#!/usr/bin/env bash
# Toma de Lion con la receta nano-code2video: audio.py → scene.py (Blender por Python, bpy) → FFmpeg a 1080x1920.
# PY es el Python que trae bpy (ver tools/lion3d/README.md). Sale en out/lion-nano.mp4.
set -euo pipefail
cd "$(dirname "$0")" && mkdir -p out build
PY=${PY:-$HOME/bpy/bin/python}
"$PY" audio.py
"$PY" scene.py
ffmpeg -y -loglevel error -framerate 24 -i build/f%04d.png -i build/audio.wav -vf scale=1080:1920:flags=lanczos \
  -r 30 -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k out/lion-nano.mp4
rm -r build
