#!/bin/sh
set -eu
umask 077
dir=${1:?Indica un directorio privado fuera del repositorio}
mkdir -p "$dir"
out=$(mktemp -d "$dir/ludo-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")
sql=$(dirname "$0")/inventory.sql
test -s "$sql"
# psql and pg_dump read exactly the same committed rows, even during edits.
tmp=$(docker compose exec -T db mktemp -d /tmp/ludo-inventory.XXXXXXXX)
cleanup(){
  docker compose exec -T db sh -c 'rm -f "$1/rows"; rmdir "$1"' sh "$tmp" >/dev/null
}
trap cleanup EXIT
{
  cat <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT pg_export_snapshot() AS snap \gset
\setenv LUDO_SNAPSHOT :snap
\o :inventory
SQL
  cat "$sql"
  cat <<'SQL'
\o
\! pg_dump -Fc -U postgres --snapshot="$LUDO_SNAPSHOT" ludo
\if :SHELL_ERROR
  SELECT 1/0;
\endif
COMMIT;
SQL
} | docker compose exec -T db psql -XqAt -v ON_ERROR_STOP=1 -v inventory="$tmp/rows" -U postgres -d ludo > "$out.partial"
docker compose exec -T db pg_restore -l < "$out.partial" >/dev/null
docker compose exec -T db cat "$tmp/rows" > "$out.dump.inventory"
test "$(wc -l < "$out.dump.inventory")" -eq 4
mv "$out.partial" "$out.dump"
rmdir "$out"
(cd "$dir" && sha256sum "$(basename "$out").dump" "$(basename "$out").dump.inventory") > "$out.dump.sha256.partial"
if [ "$#" -gt 1 ]; then
  media=$(python3 "$(dirname "$0")/media-backup.py" "${2:?Falta el origen multimedia}" "$out.dump.media")
  printf '%s  media\n' "$media" >> "$out.dump.sha256.partial"
fi
mv "$out.dump.sha256.partial" "$out.dump.sha256"
echo "$out.dump"
