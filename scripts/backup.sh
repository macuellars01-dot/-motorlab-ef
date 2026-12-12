#!/bin/sh
set -eu
umask 077
dir=${1:?Indica un directorio privado fuera del repositorio}
mkdir -p "$dir"
out=$(mktemp "$dir/ludo-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")
docker compose exec -T db pg_dump -Fc -U postgres ludo > "$out"
docker compose exec -T db pg_restore -l < "$out" >/dev/null
mv "$out" "$out.dump"
sha256sum "$out.dump" > "$out.dump.sha256"
echo "$out.dump"
