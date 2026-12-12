#!/bin/sh
set -eu
umask 077
test -f .env.example || { echo "Abre primero la carpeta del paquete."; exit 1; }
if [ -e .env ]; then echo "Ya hay configuración. Se conserva."; exit 1; fi
command -v openssl >/dev/null
command -v docker >/dev/null
docker compose version >/dev/null
db=$(openssl rand -hex 32)
token=$(openssl rand -hex 32)
set -C
while IFS= read -r line; do
 case "$line" in
 DB_PASSWORD=) printf 'DB_PASSWORD=%s\n' "$db" ;;
 MOTORLAB_TOKEN=) printf 'MOTORLAB_TOKEN=%s\n' "$token" ;;
 *) printf '%s\n' "$line" ;;
 esac
done < .env.example > .env
docker compose config -q
echo 'Configuración privada creada. Los proveedores de IA siguen desactivados.'
