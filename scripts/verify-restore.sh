#!/bin/sh
set -eu
file=${1:?Indica la copia .dump}
sha256sum -c "$file.sha256"
target=restore_$(date -u +%Y%m%d%H%M%S)_$$
docker compose exec -T db createdb -U postgres "$target"
docker compose exec -T db pg_restore -U postgres --no-owner --exit-on-error --single-transaction -d "$target" < "$file"
docker compose exec -T db psql -U postgres -d "$target" -Atc "select count(*),md5(string_agg(body::text||rev,',' order by kind,id)) from records"
echo "Base independiente creada $target"
