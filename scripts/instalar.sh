#!/bin/sh
# Fresh, private project only. Never stop or reconfigure an existing service.
set -eu
umask 077
fail(){ echo "$1" >&2; exit 1; }
test "$#" = 2 || fail 'Uso: sh scripts/instalar.sh CARPETA_PRIVADA CARPETA_MULTIMEDIA'
test ! -e .env && test ! -L .env || fail 'Ya existe configuración. Se conserva sin cambios.'
private=$(cd "$1" && pwd -P)
media=$(cd "$2" && pwd -P)
root=$(pwd -P)
case "$media" in /|*[!a-zA-Z0-9_./-]*) fail 'Utiliza una ruta multimedia absoluta sin espacios ni caracteres especiales.';; esac
case "$private/" in "$root/"*|"$media/"*|//) fail 'Las copias deben estar fuera del proyecto y de los medios.';; esac
case "$root/" in "$private/"*|"$media/"*) fail 'Se requieren carpetas independientes.';; esac
test -d "$media/images" && test -d "$media/videos" || fail 'Faltan images o videos.'
snapshot="$private/migration-snapshot.json"
test -s "$snapshot" && test ! -L "$snapshot" || fail 'Falta migration-snapshot.json en la carpeta privada.'
if env | cut -d= -f1 | grep -Eq '^(COMPOSE_.*|DOCKER_.*|LUDO_.*|DB_PASSWORD|MOTORLAB_TOKEN|GEMINI_.*|OPENAI_.*)$'; then
  fail 'Abre una terminal limpia sin variables externas.'
fi
echo '1/5 · Proyecto nuevo y comprobación de puerto'
sh scripts/prepare.sh
sed -i 's/^LUDO_PORT=.*/LUDO_PORT=18766/' .env
sh scripts/preflight.sh
dest=$(mktemp -d "$private/respaldo-XXXXXXXX")
echo "Destino privado de las copias: $dest"
cp "$snapshot" "$dest/alpha.json"
cmp "$snapshot" "$dest/alpha.json"
echo '2/5 · Copias independientes y simulacros de restauración'
docker image inspect postgres:16-alpine >/dev/null 2>&1 || docker pull postgres:16-alpine
for db in motorlab-postgres ludomundo-ia-beta-db-beta-1; do
  sh scripts/original-db.sh "$db" "$dest/$db"
  sh scripts/verify-original.sh "$dest/$db"
done
echo '3/5 · Construcción y copia de imágenes y vídeos'
docker compose build app
image=$(docker compose config --images | grep '^ludomundo-final-app$')
echo 'Comparación privada de Alpha, MotorLab y Beta'
{
  printf '['
  cat "$dest/alpha.json"
  printf ','
  cat "$dest/motorlab-postgres/items.json"
  printf ','
  cat "$dest/ludomundo-ia-beta-db-beta-1/items.json"
  printf ']'
} > "$dest/fuentes.json"
docker run --rm -i --network none --read-only --cap-drop ALL "$image" python -B compare_sources.py < "$dest/fuentes.json" > "$dest/comparacion.json"
cat "$dest/comparacion.json"
if ! grep -q '"pendientes": 0}' "$dest/comparacion.json"; then
  echo 'Hay diferencias. Se conservan las tres fuentes. Revisa comparacion.json antes de retirar instalaciones antiguas.'
fi
docker run --network none --rm --read-only --cap-drop ALL -i --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$media,dst=/input,readonly" \
  --mount "type=bind,src=$dest,dst=/backup" \
  "$image" python -IB - /input /backup/medios < scripts/media-backup.py > "$dest/medios.sha256"
test -s "$dest/medios.sha256"
bases=$(docker run --rm -i --network none --read-only --cap-drop ALL "$image" python -IB -c '
import json,re,sys
from urllib.parse import urlsplit
data=json.load(sys.stdin)
bases=set()
for game in data["games"]:
    for raw in [game.get("videoUrl"),*game.get("imageUrls",[])]:
        if not raw: continue
        u=urlsplit(raw)
        if u.scheme not in ("https","http") or not re.fullmatch(r"[a-zA-Z0-9.-]+(:[0-9]+)?",u.netloc): continue
        prefix,sep,tail=u.path.rpartition("/")
        if prefix in ("/videos","/images","/motorlab/media/videos","/motorlab/media/images") and tail:
            bases.add(u.scheme+"://"+u.netloc+prefix.rsplit("/",1)[0]+"/")
print(" ".join(sorted(bases)))
' < "$dest/alpha.json")
printf '\nCOMPOSE_FILE=compose.yaml:compose.media.yaml\nLUDO_MEDIA_DIR=%s\nLUDO_LEGACY_MEDIA="%s"\n' "$media" "$bases" >>.env
cp .env "$dest/configuracion.env"
echo '4/5 · Inicio independiente e importación conjunta sin sobrescrituras'
docker compose up -d --no-build --wait --wait-timeout 180
docker compose exec -T app python -IB -c 'import os
for path in ("/srv/media/images","/srv/media/videos"):
    if not os.access(path,os.R_OK|os.X_OK) or os.access(path,os.W_OK): raise SystemExit("Revisa el montaje de solo lectura.")'
migrate_joint(){
 docker compose exec -T app python -B migrate.py --joint "$@" < "$dest/fuentes.json"
}
migrate_joint > "$dest/previo.txt"
cat "$dest/previo.txt"
grep -q '"base_only": 0,' "$dest/previo.txt" || fail 'La instantánea no cubre el catálogo base.'
migrate_joint --apply
migrate_joint > "$dest/posterior.txt"
grep -q '"new": 0,' "$dest/posterior.txt" || fail 'Quedan registros seleccionados sin importar.'
echo '5/5 · Copia del proyecto nuevo y verificación de lectura'
dump=$(sh scripts/backup.sh "$dest")
sh scripts/verify-restore.sh "$dump" > "$dest/restauracion.txt"
target=$(awk '/^Base independiente creada /{print $NF}' "$dest/restauracion.txt")
sh scripts/check-restored.sh "$target"
docker compose exec -T app python -B healthcheck.py
echo 'Alpha y altas históricas inequívocas importadas en el proyecto independiente. Acceso local en 127.0.0.1:18766.'
if ! grep -q '"pendientesRevision": 0}' "$dest/posterior.txt"; then
  echo 'Migración parcial: quedan variantes, bajas o metadatos históricos por revisar. No retirar los originales.'
fi
echo 'Falta validar medios históricos, acceso privado y dispositivos. No se ha aprobado el cambio definitivo.'
