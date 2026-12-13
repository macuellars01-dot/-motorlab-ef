#!/bin/sh
set -eu
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
folder=$(mktemp -d)
mkdir -p "$folder/private" "$folder/media/videos" "$folder/media/images"
printf content > "$folder/media/videos/sample.mp4"
for db in motorlab-postgres ludomundo-ia-beta-db-beta-1; do
  docker run -d --name "$db" --network none -e POSTGRES_PASSWORD="$(openssl rand -hex 32)" postgres:16-alpine
  for i in $(seq 1 60); do
    if docker exec "$db" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
    sleep 1
  done
  docker exec -i "$db" psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE items (id text PRIMARY KEY, type text NOT NULL, data jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(), deleted boolean NOT NULL DEFAULT false);
INSERT INTO items(id,type,data) VALUES ('keep','game','{"id":"keep","title":"Fichas"}');
SQL
done
python3 -B - <<'PY' > "$folder/private/migration-snapshot.json"
import sys,json
from pathlib import Path
sys.path.insert(0,"backend")
from catalog_bridge import full_catalog
rows=list(full_catalog(Path("data")).values())
for i in range(152):
    rows.append(dict(id=f"test-{i}",title=f"Ficha {i}",manual=True,videoUrl="https://nas.invalid/motorlab/media/videos/sample.mp4"))
sessions=[dict(id=f"s{i}",name=f"Sesión {i}",games=[rows[i]["id"],"test-4","test-3"]+([] if i else ["test-9"])) for i in range(4)]
json.dump(dict(games=rows,sessions=sessions,units=[]),sys.stdout)
PY
sh scripts/instalar.sh "$folder/private" "$folder/media"
grep -q '"adicionalCompartido": 1' "$folder"/private/respaldo-*/comparacion.json
grep -q 'https://nas.invalid/motorlab/media/' .env
docker compose exec -T app python -IB -c 'import os; assert "https://nas.invalid/motorlab/media/" in os.environ["LUDO_LEGACY_MEDIA"]'
docker compose exec -T db psql -U postgres -d ludo -Atc 'SELECT count(*) FROM records' | grep -x 156
for db in motorlab-postgres ludomundo-ia-beta-db-beta-1; do
  docker exec "$db" psql -U postgres -Atc 'SELECT count(*) FROM items' | grep -x 1
done
before=$(sha256sum .env)
if sh scripts/instalar.sh "$folder/private" "$folder/media"; then exit 1; fi
test "$before" = "$(sha256sum .env)"
echo 'OK first install, originals intact, restore, read-only media and second launch blocked'
