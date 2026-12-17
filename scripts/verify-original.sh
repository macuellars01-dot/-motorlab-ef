#!/bin/sh
# Rehearse a trusted, locally produced MotorLab dump in a disposable, offline cluster.
set -eu
umask 077
dir=${1:?Indica la carpeta privada que contiene original.dump e items.json}
sql=$(cat "$(dirname "$0")/export-motorlab.sql")
fail(){
  echo "$1" >&2
  exit 1
}
test -d "$dir" && test ! -L "$dir" || fail 'Carpeta no válida.'
for name in items.json original.dump SHA256SUMS; do
  test -f "$dir/$name" && test -s "$dir/$name" && test ! -L "$dir/$name" || fail 'Copia incompleta.'
done
# Only ever open the two fixed names, even if a manifest is damaged.
expected=$(cd "$dir" && sha256sum items.json original.dump)
test "$expected" = "$(cat "$dir/SHA256SUMS")" || fail 'Sumas incorrectas. No se ha iniciado la restauración.'
digest=$(docker run --rm --pull=never -i --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --user postgres --pids-limit 96 --memory 1g \
  --tmpfs /tmp:rw,nosuid,nodev,noexec,size=640m,mode=1777 \
  --entrypoint sh postgres:16-alpine -ec '
    set -o pipefail
    umask 077
    dir=$(mktemp -d)
    export PGHOST="$dir" PGDATA="$dir/data" PGDATABASE=postgres PGUSER=postgres LC_ALL=C
    initdb -D "$PGDATA" --encoding=UTF8 --auth-local=trust --auth-host=reject >/dev/null
    pg_ctl -D "$PGDATA" -o "-h \"\" -k $dir -c shared_buffers=32MB -c max_connections=12" \
      -l "$dir/server.log" -w start >/dev/null
    pg_restore --no-owner --no-privileges --exit-on-error --single-transaction -d postgres
    printf "%s\\n" "$1" | psql -XqAt -v ON_ERROR_STOP=1 | sha256sum
    pg_ctl -D "$PGDATA" -m fast -w stop >/dev/null
  ' sh "$sql" < "$dir/original.dump") || fail 'Restauración no confirmada. Revisa la versión de PostgreSQL, el espacio y el volcado.'
test "${digest%% *}" = "${expected%% *}" || fail 'El contenido restaurado no coincide con items.json.'
echo 'Restauración MotorLab verificada. La tabla items coincide con la exportación.'
