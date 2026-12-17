#!/bin/sh
# Read from the old PostgreSQL container. All output stays in a new private folder.
set -eu
umask 077
db=${1:?Indica el contenedor PostgreSQL original}
dest=${2:?Indica una carpeta nueva fuera del proyecto}
database=${3:-}
case "$db" in -*|*[!a-zA-Z0-9_.-]*) exit 1;; esac
case "$database" in -*|*[!a-zA-Z0-9_.-]*) exit 1;; esac
case "$dest" in /*) ;; *) echo 'Usa una ruta absoluta.' >&2; exit 1;; esac
mkdir -m 700 "$dest"
query=$(dirname "$0")/export-motorlab.sql
docker exec -i "$db" sh -ec '
 user=${POSTGRES_USER:-postgres}
 name=${1:-${POSTGRES_DB:-$user}}
 exec psql -XqAt -w -v ON_ERROR_STOP=1 -U "$user" -d "$name"
' sh "$database" < "$query" > "$dest/items.json.partial"
test -s "$dest/items.json.partial"
docker exec "$db" sh -ec '
 user=${POSTGRES_USER:-postgres}
 name=${1:-${POSTGRES_DB:-$user}}
 exec pg_dump -w -Fc -U "$user" -d "$name"
' sh "$database" > "$dest/original.dump.partial"
docker exec -i "$db" pg_restore -l < "$dest/original.dump.partial" >/dev/null
(
 cd "$dest"
 mv items.json.partial items.json
 mv original.dump.partial original.dump
 sha256sum items.json original.dump > SHA256SUMS
 sha256sum -c SHA256SUMS
)
