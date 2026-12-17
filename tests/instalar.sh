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
INSERT INTO items(id,type,data,updated_at) VALUES ('keep','game','{"id":"keep","title":"Fichas","manual":true,"videoUrl":"https://beta.invalid/media/videos/sample.mp4"}','2026-01-01T00:00:00Z');
SQL
done
docker exec -i ludomundo-ia-beta-db-beta-1 psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO items(id,type,data,updated_at) VALUES
 ('historical-session','session','{"id":"historical-session","name":"Beta","games":["keep"]}','2026-01-01T00:00:00Z'),
 ('historical-unit','unit','{"id":"historical-unit","name":"Beta","sessionOrder":["s0"]}','2026-01-01T00:00:00Z');
SQL
docker exec -i motorlab-postgres psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO items(id,type,data,updated_at,deleted) VALUES
 ('old-deleted','session','{}','2026-01-01T00:00:00Z',true);
SQL
python3 -B - <<'PY' > "$folder/private/migration-snapshot.json"
import sys,json
from pathlib import Path
sys.path.insert(0,"backend")
from catalog_bridge import full_catalog
rows=list(full_catalog(Path("data")).values())
for i in range(152):
    rows.append(dict(id=f"test-{i}",title=f"Ficha {i}",manual=True,videoUrl="https://nas.invalid/motorlab/media/videos/sample.mp4"))
sessions=[dict(id=f"s{i}",name=f"Sesión {i}",games=[rows[i]["id"],"test-4","test-3"]+([] if i else ["test-9"])) for i in range(4)]
sessions[0]["unitId"]="historical-unit"
sessions[0]["games"].append("keep")
json.dump(dict(games=rows,sessions=sessions,units=[]),sys.stdout)
PY
printf '%s\n' 'https://beta.invalid/media/' > "$folder/private/media-bases-aprobadas.txt"
sh scripts/instalar.sh "$folder/private" "$folder/media"
grep -q '"adicionalCompartido": 1' "$folder"/private/respaldo-*/comparacion.json
grep -q 'https://nas.invalid/motorlab/media/' .env
docker compose exec -T app python -IB -c 'import os; assert {"https://nas.invalid/motorlab/media/", "https://beta.invalid/media/"} <= set(os.environ["LUDO_LEGACY_MEDIA"].split())'
python3 - "$folder"/private/respaldo-*/medios-referencias.json <<'PY'
import json,sys
report=json.load(open(sys.argv[1]))
assert report["historicos"]["checked"]==1
assert report["historicos"]["missing_copy"]==0
assert report["historicos"]["other"]==0
assert "https://beta.invalid/media/" in report["bases"]
assert "https://beta.invalid/media/" not in report["candidatosSinAutorizar"]
PY
grep -q '"historicosSeleccionados": 3' "$folder"/private/respaldo-*/posterior.txt
grep -q '"pendientesRevision": 1' "$folder"/private/respaldo-*/posterior.txt
grep -q '"new": 0' "$folder"/private/respaldo-*/posterior.txt
docker compose exec -T db psql -U postgres -d ludo -Atc 'SELECT count(*) FROM records' | grep -x 159
docker compose exec -T db psql -U postgres -d ludo -Atc "SELECT count(*) FROM records WHERE id IN ('keep','historical-session','historical-unit') AND rev=1" | grep -x 3
docker compose exec -T db psql -U postgres -d ludo -Atc "SELECT count(*) FROM records WHERE id='old-deleted'" | grep -x 0
docker exec motorlab-postgres psql -U postgres -Atc 'SELECT count(*) FROM items' | grep -x 2
docker exec ludomundo-ia-beta-db-beta-1 psql -U postgres -Atc 'SELECT count(*) FROM items' | grep -x 3
before=$(sha256sum .env)
if sh scripts/instalar.sh "$folder/private" "$folder/media"; then exit 1; fi
test "$before" = "$(sha256sum .env)"
echo 'OK first install, originals intact, restore, read-only media and second launch blocked'
