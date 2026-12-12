#!/bin/sh
set -eu
umask 077
file=${1:?Indica la copia .dump}
sql=$(dirname "$0")/inventory.sql
test -s "$sql"
# Always hash the supplied files, including after a move to a different NAS.
verify(){
  expected=$(awk -v line="$2" 'NR==line {print $1}' "$file.sha256")
  actual=$(sha256sum < "$1")
  test "${actual%% *}" = "$expected" || { echo 'Suma SHA-256 incorrecta.' >&2; exit 1; }
}
verify "$file" 1
if [ "$(wc -l < "$file.sha256")" -eq 2 ]; then
  verify "$file.inventory" 2
  compare=yes
else
  test "$(wc -l < "$file.sha256")" -eq 1 && test ! -e "$file.inventory" || exit 1
  compare=no
  echo 'Copia antigua sin inventario. Requiere comparación manual.' >&2
fi
target=restore_$(date -u +%Y%m%d%H%M%S)_$$
docker compose exec -T db createdb -U postgres "$target"
docker compose exec -T db pg_restore -U postgres --no-owner --exit-on-error --single-transaction -d "$target" < "$file"
rows=$(docker compose exec -T db psql -XqAt -1 -v ON_ERROR_STOP=1 -U postgres -d "$target" -f - < "$sql")
if [ "$compare" = yes ]; then
  test "$rows" = "$(cat "$file.inventory")" || { echo "Inventario distinto en $target." >&2; exit 1; }
  echo 'Inventario verificado'
fi
printf '%s\n' "$rows"
echo "Base independiente creada $target"
