#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v blender >/dev/null
command -v ffmpeg >/dev/null
test -f assets/teen-rigged.glb
python3 test_motion.py
python3 test_locomotion.py
python3 test_avatars.py
mkdir -p frames
# Refuse to reuse output from another render.
if compgen -G 'frames/[0-9][0-9][0-9][0-9].png' >/dev/null; then
  echo 'Ya hay fotogramas. Mueve la carpeta frames antes de iniciar otro render.' >&2; exit 1
fi
./run-blender.sh -P render.py | tee render.log
fps=$(python3 -c 'import json;print(json.load(open("scene.json"))["fps"])')
ffmpeg -v error -framerate "$fps" -i frames/%04d.png -c:v libx264 -pix_fmt yuv420p -crf 18 -movflags +faststart preview.mp4
