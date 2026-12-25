#!/usr/bin/env bash
# Pruebas del motor realista histórico v0.8. Las pruebas Python no necesitan Blender.
# Con Blender disponible (o LUDO_WITH_BLENDER=1) ejecuta además la auditoría
# cinemática sin renderizar imágenes: valida carga del GLB, resolución de
# acciones walk/run, IK, escena y personajes. No toca datos ni servicios.
set -euo pipefail
cd "$(dirname "$0")/../realistic-engine-v08"
python3 test_motion.py
python3 test_locomotion.py
python3 test_studio_bridge.py
NP_PYTHON="${LUDO_NUMPY_PYTHON:-python3}"
if ! "$NP_PYTHON" -c 'import numpy' >/dev/null 2>&1; then
  for candidate in /Applications/Blender.app/Contents/Resources/*/python/bin/python3*; do
    if [ -x "$candidate" ] && "$candidate" -c 'import numpy' >/dev/null 2>&1; then NP_PYTHON="$candidate"; break; fi
  done
fi
"$NP_PYTHON" test_avatars.py
BLENDER="${LUDO_BLENDER:-}"
if [ -z "$BLENDER" ]; then
  BLENDER="$(command -v blender || true)"
fi
if [ -z "$BLENDER" ] && [ -x /Applications/Blender.app/Contents/MacOS/Blender ]; then
  BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
fi
if [ -z "$BLENDER" ] && [ "${LUDO_WITH_BLENDER:-0}" != "1" ]; then
  echo "SKIP auditoría Blender: no se encontró Blender (define LUDO_BLENDER o LUDO_WITH_BLENDER=1)."
  exit 0
fi
if [ -z "$BLENDER" ]; then
  echo "No se encontró Blender." >&2
  exit 127
fi
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
grep_out="$(LUDO_CAST=1 LUDO_AVATARS=1 LUDO_CINEMATIC=1 LUDO_CINEMATIC_DETAIL=1 LUDO_SAMPLES=audit LUDO_OUTPUT_DIR="$out" LUDO_BLENDER="$BLENDER" LUDO_THREADS="${LUDO_THREADS:-4}" ./run-blender.sh -P render.py 2>&1 | tee /dev/stderr)"
echo "$grep_out" | grep -q "AUDIT 0.0 hand_error"
echo "$grep_out" | grep -q "AUDIT 6.0 hand_error"
echo "OK motor realista v0.8: pruebas Python y auditoría Blender"
