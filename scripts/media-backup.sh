#!/bin/sh
set -eu
umask 077
script=$(dirname "$0")/media-backup.py
test "$#" -eq 1 || test "$#" -eq 2 || exit 1
if [ "${LUDO_MEDIA_ENGINE:-auto}" != docker ] && python3 -c 'import sys; sys.exit(sys.version_info < (3,8))' 2>/dev/null; then
  exec python3 "$script" "$@"
fi
fail(){
  echo 'Medios sin verificar. Revisa las carpetas, los permisos y la disponibilidad de Docker local.' >&2
  exit 1
}
test -d "$1" && test ! -L "$1" || fail
src=$(cd "$1" && pwd -P) || fail
case "$src" in /|*,*) fail;; esac
image=$(docker compose images -q app) || fail
test -n "$image" || fail
if [ "$#" -eq 2 ]; then
  parent=$(cd "$(dirname "$2")" && pwd -P) || fail
  dest="$parent/$(basename "$2")"
  case "$dest" in "$src"/*|*,*) fail;; esac
  mkdir -m 700 "$dest" 2>/dev/null || fail
  set -- --mount "type=bind,src=$dest,dst=/output" --env LUDO_MEDIA_DEST=/output
else
  set --
fi
docker run --rm -i --pull=never --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$src,dst=/input,readonly" "$@" \
  "$image" python -IB - /input < "$script" || fail
