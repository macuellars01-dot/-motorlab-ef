#!/bin/sh
set -eu
umask 077
dir=$(mktemp -d)
original=$(scripts/backup.sh "$dir")
mkdir "$dir/otra carpeta"
file="$dir/otra carpeta/prueba.dump"
cp "$original" "$file"
cp "$original.sha256" "$file.sha256"
cp "$original.inventory" "$file.inventory"
scripts/verify-restore.sh "$file" > "$dir/report"
grep -Fx 'Inventario verificado' "$dir/report"
grep -E '^(records|record_history|ai_usage|gemini_quota)\|' "$dir/report" > "$dir/rows"
cmp "$file.inventory" "$dir/rows"
target=$(awk '/^Base independiente creada / {print $NF}' "$dir/report")
if scripts/check-restored.sh ludo; then exit 1; fi
scripts/check-restored.sh "$target" | grep "Lectura y referencias verificadas"

# Only alter the disposable rehearsal database, leaving row counts unchanged.
test "$COMPOSE_PROJECT_NAME" = ludomundo-ci
docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres -d "$target" -c   "UPDATE records SET body=jsonb_set(body,'{id}',to_jsonb('inconsistent-test-id'::text)) WHERE ctid=(SELECT ctid FROM records LIMIT 1)"
if scripts/check-restored.sh "$target" > "$dir/report" 2>&1; then exit 1; fi
grep -F 'Restauración incompatible' "$dir/report"

reject(){
  if scripts/verify-restore.sh "$file" > "$dir/report" 2>&1; then
    echo 'Se aceptó una copia incompatible.' >&2
    exit 1
  fi
  grep -F "$1" "$dir/report"
}
# Missing metadata, then same counts and wrong history digest.
mv "$file.inventory" "$file.original"
if scripts/verify-restore.sh "$file" > "$dir/report" 2>&1; then exit 1; fi
sed '/^record_history|/s/|[0-9a-f]\{64\}$/|0000000000000000000000000000000000000000000000000000000000000000/' "$file.original" > "$file.inventory"
reject 'Suma SHA-256 incorrecta'
sha256sum "$file" "$file.inventory" > "$file.sha256"
reject 'Inventario distinto'
printf 'x' >> "$file"
reject 'Suma SHA-256 incorrecta'
# Legacy single checksum containing the old absolute path.
cp "$original" "$file"
mv "$file.inventory" "$file.changed"
sha256sum "$original" > "$file.sha256"
scripts/verify-restore.sh "$file" > "$dir/report" 2>&1
grep -F 'Copia antigua sin inventario' "$dir/report"

mkdir -p "$dir/source/images/álbum" "$dir/source/videos"
printf sample > "$dir/source/images/álbum/foto 1.jpg"
printf movie > "$dir/source/videos/test.mp4"
export LUDO_MEDIA_ENGINE=docker
file=$(scripts/backup.sh "$dir" "$dir/source")
scripts/verify-restore.sh "$file" > "$dir/report"
grep -Fx 'Medios verificados' "$dir/report"
grep -Fx 'Inventario verificado' "$dir/report"
sh scripts/media-backup.sh "$file.media" "$dir/restored" >/dev/null
diff -r "$dir/source" "$dir/restored"
if sh scripts/media-backup.sh "$file.media" "$dir/restored"; then exit 1; fi
printf changed > "$file.media/videos/test.mp4"
reject 'Inventario multimedia distinto'
mv "$file.media" "$dir/missing"
reject 'Medios sin verificar'
ln -s "$dir/source" "$dir/missing/images/link"
mv "$dir/missing" "$file.media"
reject 'Medios sin verificar'
