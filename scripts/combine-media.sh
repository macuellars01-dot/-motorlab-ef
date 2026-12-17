#!/bin/sh
set -eu
umask 077
fail(){
  echo 'No se ha confirmado la combinación. Revisa permisos, rutas y espacio.' >&2
  exit 1
}
test "$#" -eq 2 || test "$#" -eq 3 || fail
script=$(dirname "$0")/media-backup.py
if [ "${LUDO_MEDIA_ENGINE:-auto}" != docker ] && python3 -c 'import sys; sys.exit(sys.version_info < (3,8))' 2>/dev/null; then
  exec python3 "$script" --combine "$@"
fi
source_dir(){
  test -d "$1" && test ! -L "$1" || fail
  path=$(cd "$1" && pwd -P) || fail
  case "$path" in /|*,*) fail;; esac
  printf '%s\n' "$path"
}
alpha=$(source_dir "$1")
beta=$(source_dir "$2")
test "$alpha" != "$beta" || fail
image=$(docker compose images -q app) || fail
test -n "$image" || fail
run(){
  docker run --rm -i --pull=never --network none --read-only --cap-drop ALL \
    --security-opt no-new-privileges --user "$(id -u):$(id -g)" \
    --mount "type=bind,src=$alpha,dst=/alpha,readonly" \
    --mount "type=bind,src=$beta,dst=/beta,readonly" "$@" < "$script" || fail
}
if [ "$#" -eq 2 ]; then
  run "$image" python -IB - --combine /alpha /beta
else
  parent=$(source_dir "$(dirname "$3")")
  dest="$parent/$(basename "$3")"
  case "$dest" in "$alpha"/*|"$beta"/*|*,*) fail;; esac
  mkdir -m 700 "$dest" 2>/dev/null || fail
  run --mount "type=bind,src=$dest,dst=/output" "$image" python -IB - --combine /alpha /beta /output
fi
