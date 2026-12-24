#!/usr/bin/env bash
# Ejecuta Blender en segundo plano y con --factory-startup para que los nodos
# (Principled BSDF, Background) no dependan del idioma del perfil local.
set -euo pipefail
cd "$(dirname "$0")"
BLENDER="${LUDO_BLENDER:-}"
if [ -z "$BLENDER" ]; then
  BLENDER="$(command -v blender || true)"
fi
if [ -z "$BLENDER" ] && [ -x /Applications/Blender.app/Contents/MacOS/Blender ]; then
  BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
fi
if [ -z "$BLENDER" ]; then
  echo "No se encontró Blender. Define LUDO_BLENDER=/ruta/a/blender." >&2
  exit 127
fi
exec "$BLENDER" -b --factory-startup -t "${LUDO_THREADS:-4}" "$@"
