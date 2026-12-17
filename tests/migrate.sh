#!/bin/sh
set -eu
id="fixture-$(date +%s)-$$"
snapshot(){
 printf '{"items":[{"type":"game","id":"%s","data":{"id":"%s","manual":true,"title":"%s","description":"Prueba","videoUrl":"https://example.org/video","updatedAt":"2026-01-01T00:00:00.000Z"},"deleted":false,"updatedAt":"2026-01-01T00:00:00.000Z"}]}' "$id" "$id" "$1"
}
migrate(){
 docker compose exec -T app python -B migrate.py "$@"
}
snapshot EF | migrate | grep '"new": 1'
snapshot EF | migrate --apply | grep '"new": 1'
snapshot EF | migrate --apply | grep '"new": 0'
if snapshot VARIANTE | migrate --apply; then exit 1; fi
snapshot EF | migrate | grep '"new": 0'

# A MotorLab export may carry the timestamp only outside data.
id="outer-$id"
legacy_snapshot(){
 snapshot EF | sed 's/,"updatedAt":"2026-01-01T00:00:00.000Z"}/}/'
}
legacy_snapshot | migrate | grep '"new": 1'
legacy_snapshot | migrate --apply | grep '"new": 1'
legacy_snapshot | migrate --apply | grep '"new": 0'
curl -fsS -H "X-MotorLab-Token: $MOTORLAB_TOKEN" "http://127.0.0.1:$LUDO_PORT/api/sync" |
 python -c 'import json,sys
row,=[r for r in json.load(sys.stdin)["items"] if r["id"]==sys.argv[1]]
assert row["version"]==1 and row["updatedAt"]=="2026-01-01T00:00:00.000Z"
assert "updatedAt" not in row["data"]' "$id"

# Active legacy game without either timestamp. Never infer a deletion date.
id="undated-$id"
undated_snapshot(){
 snapshot EF | sed 's/,"updatedAt":"2026-01-01T00:00:00.000Z"//g'
}
undated_snapshot | migrate --apply | grep '"new": 1'
undated_snapshot | migrate --apply | grep '"new": 0'
undated_snapshot | sed 's/"deleted":false/"updatedAt":null,"deleted":false/' | migrate --apply && exit 1

# Synthetic media only. Use private temporary directories inside the CI app.
id="media-$id"
root=$(docker compose exec -T app mktemp -d)
docker compose exec -T app sh -ec '
 for dir in source copy; do
   mkdir -p "$1/$dir/videos" "$1/$dir/images"
   printf video > "$1/$dir/videos/a.mp4"
   printf image > "$1/$dir/images/a b.jpg"
   printf photo > "$1/$dir/images/foto.heic"
 done
 printf other > "$1/copy/videos/a.mp4"
' sh "$root"
media_snapshot(){
 snapshot EF | sed 's@"https://example.org/video"@"https://example.org/media/videos/a.mp4","imageUrls":["https://example.org/media/images/a%20b.jpg","/images/segunda.jpg?v=2"]@'
}
audit_copy(){
 media_snapshot | migrate --media https://example.org/media "$root/source" "$root/copy" --apply
}
if audit_copy; then exit 1; fi
media_snapshot | migrate | grep '"new": 1'
docker compose exec -T app sh -ec 'printf video > "$1/copy/videos/a.mp4"' sh "$root"
docker compose exec -T app sh -ec 'printf segunda > "$1/source/images/segunda.jpg"' sh "$root"
if audit_copy; then exit 1; fi
media_snapshot | migrate | grep '"new": 1'
docker compose exec -T app sh -ec 'printf segunda > "$1/copy/images/segunda.jpg"' sh "$root"
if result=$(media_snapshot | sed 's/segunda.jpg/foto.heic/' | migrate --media https://example.org/media "$root/source" "$root/copy" --apply); then exit 1; fi
printf '%s\n' "$result" | grep '"unsupported": 1'
media_snapshot | migrate | grep '"new": 1'
audit_copy | grep '"new": 1'
audit_copy | grep '"new": 0'
curl -fsS -H "X-MotorLab-Token: $MOTORLAB_TOKEN" "http://127.0.0.1:$LUDO_PORT/api/sync" |
 python -c 'import json,sys
rows=[r for r in json.load(sys.stdin)["items"] if r["id"]==sys.argv[1]]
assert len(rows)==1 and rows[0]["version"]==1
game=rows[0]["data"]
assert game["videoUrl"]=="https://example.org/media/videos/a.mp4"
assert game["imageUrls"]==["https://example.org/media/images/a%20b.jpg","/images/segunda.jpg?v=2"]' "$id"
docker compose exec -T app python -B - "$id" <<'PY'
import sys
from server import sync, Conflict
key = sys.argv[1]
def read():
    return [r for r in sync([])["items"] if r["id"] in (key, key+"-extra")]
old, = read()
new = dict(old, data=dict(old["data"], title="Edición posterior"))
sync([new])
extra = dict(old, id=key+"-extra", version=0, data=dict(old["data"], id=key+"-extra"))
try:
    sync([extra, dict(old, version=0)], insert_only=True)
except Conflict:
    pass
else:
    raise AssertionError("Falta conflicto")
assert read() == [dict(new, version=2)]
print("OK rollback and stale migration")
PY

docker compose exec -T app python -B - "$id" <<'PY'
import sys
from server import sync
key = sys.argv[1]
stamp = "2026-01-01T00:00:00.000Z"
def make(kind, suffix, **fields):
    ident = key + suffix
    return dict(type=kind, id=ident, version=0, updatedAt=stamp, deleted=False,
                data=dict(id=ident, name="Test", updatedAt=stamp, **fields))
unit = make("unit", "-unit", sessionOrder=[key+"-session"])
session = make("session", "-session", unitId=unit["id"], games=["120j-001", {"id":key}])
ids = {unit["id"], session["id"]}
try:
    sync([unit, dict(session, data=dict(session["data"], games=[key+"-absent"]))], insert_only=True)
except ValueError:
    pass
else:
    raise AssertionError("Falta bloqueo de referencia ausente")
assert not any(r["id"] in ids for r in sync([])["items"])
for _ in range(2):
    rows = sync([unit, session], insert_only=True)["items"]
    assert {r["id"]:r["version"] for r in rows if r["id"] in ids} == dict.fromkeys(ids, 1)
print("OK reference rollback, catalog, destination, forward references and replay")
PY

docker compose exec -T app python -B - "$id" <<'PY'
from server import sync, undelete, trash
from migrate import MissingReferences
import sys
stamp="2026-01-01T00:00:00Z"
for valid in (True,False):
    key=sys.argv[1]+str(valid)
    data=dict(id=key,updated=stamp,gameId="120j-001" if valid else key,title="Test",name="Scene",
              duration=10,objects=[dict(id=1,kind="alumno",color="#abcdef",x=70,y=80,
                                        path=[dict(x=100,y=120)],start=10,end=80)])
    row=dict(type="studio-representation",id="studio:"+key,data=data,deleted=False,version=0,updatedAt=stamp)
    sync([row])
    sync([dict(row,data=None,deleted=True,version=1)])
    item=next(r for r in trash()["items"] if r["id"]==row["id"])
    if valid:
        assert undelete(item)["version"]==3
        assert undelete(item)["version"]==3
    else:
        try:
            undelete(item)
        except MissingReferences:
            pass
        else:
            raise AssertionError("Falta bloqueo de escena sin ficha")
    saved=next(r for r in sync([])["items"] if r["id"]==row["id"])
    if valid:
        assert saved["data"]==dict(data,updated=saved["updatedAt"])
    else:
        assert saved["deleted"] and saved["version"]==2
print("OK Studio recovery and missing game rollback")
PY

# Both exports must be reviewed together before either one can be inserted.
id="pair-$id"
pair(){
 printf '['
 snapshot EF
 printf ',{"items":['
 snapshot "$1" | sed 's/^{"items":\[//;s/\]}$//'
 printf ','
 (id="beta-$id"; snapshot Beta) | sed 's/^{"items":\[//;s/\]}$//'
 printf ']}]'
}
if result=$(pair Variante | migrate --pair --apply); then exit 1; fi
printf '%s\n' "$result" | grep '"conflicts": 1'
pair EF | migrate --pair | grep '"new": 2'
pair EF | migrate --pair --apply | grep '"new": 2'
pair EF | migrate --pair --apply | grep '"new": 0'

# Recreate the original items contract in a separate disposable PostgreSQL database.
test "$COMPOSE_PROJECT_NAME" = ludomundo-ci
legacy_db="legacy_$$"
docker compose exec -T db createdb -U postgres "$legacy_db"
legacy_sql(){
 docker compose exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U postgres -d "$legacy_db"
}
legacy_sql <<'SQL'
CREATE TABLE items (id text PRIMARY KEY, type text NOT NULL, data jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(), deleted boolean NOT NULL DEFAULT false);
CREATE INDEX idx_items_type ON items(type);
INSERT INTO items VALUES
 ('old-01','game','{"id":"old-01","title":"Lanzamientos","manual":true,"favorite":true,"updatedAt":"2025-01-01T10:00:00Z","imageUrls":["/media/images/test.jpg"]}','2025-02-01T12:00:00Z',false),
 ('old-02','session','{"id":"old-02","name":"Sesión","games":["old-01"]}','2025-02-02T12:00:00Z',false),
 ('old-03','unit','{}','2025-02-03T12:00:00Z',true);
SQL
legacy_sql < scripts/export-motorlab.sql | migrate --motorlab | grep '"new": 3'
legacy_sql < scripts/export-motorlab.sql | migrate --motorlab --apply | grep '"new": 3'
legacy_sql < scripts/export-motorlab.sql | migrate --motorlab --apply | grep '"new": 0'
curl -fsS -H "X-MotorLab-Token: $MOTORLAB_TOKEN" "http://127.0.0.1:$LUDO_PORT/sync" |
 python -c 'import json,sys
rows={r["id"]:r for r in json.load(sys.stdin)["items"]}
g=rows["old-01"]
assert g["data"]["favorite"] and g["version"]==1
assert g["data"]["motorlabUpdatedAt"].startswith("2025-02-01") and g["updatedAt"].startswith("2025-01-01")
assert rows["old-02"]["data"]["games"]==["old-01"] and rows["old-03"]["deleted"]'

alpha45(){
 printf '%s' '{"games":[{"id":"rc45-test","title":"Ficha de Alpha","favorite":true}],"sessions":[{"id":"rc45-test-s","name":"Prueba","games":["rc45-test"]}],"units":[]}'
}
alpha45 | migrate --rc45 | grep '"additional": 1'
alpha45 | migrate --rc45 --apply | grep '"new": 2'
alpha45 | migrate --rc45 --apply | grep '"new": 0'
private=$(mktemp -d)
# A private games.json must only insert missing manual records, once.
python - <<'PYTHON' > "$private/games.json"
import json,sys
from pathlib import Path
sys.path.insert(0,"backend")
from catalog_bridge import full_catalog
rows = list(full_catalog(Path("data")).values())
for i in range(152):
    rows.append(dict(id=f"rc45-manual-test-{i}",title=f"Manual {i}",manual=True,
                     needsReview=i<136,videoUrl="videos/avance.mp4" if i<148 else ""))
json.dump(rows,sys.stdout)
PYTHON
# A full Alpha snapshot also carries planning. Cover both supported game references.
python - "$private" <<'PYTHON'
import json,sys
from pathlib import Path
folder=Path(sys.argv[1])
rows=json.loads((folder/"games.json").read_text())
sessions=[]
for i in range(4):
    games=[rows[i]["id"],{"id":rows[-1-i]["id"],"minutes":10},rows[i+10]["id"]]
    if i==0:
        games.append(rows[-5]["id"])
    sessions.append(dict(id=f"alpha-plan-{i}",name=f"Plan {i}",games=games))
snapshot=dict(games=rows,sessions=sessions,units=[])
(folder/"alpha.json").write_text(json.dumps(snapshot))
sessions[-1]["games"].append("missing-alpha-fixture")
(folder/"broken-alpha.json").write_text(json.dumps(snapshot))
PYTHON
migrate --rc45 < "$private/alpha.json" | grep '"new": 156,'
if migrate --rc45 --apply < "$private/broken-alpha.json"; then exit 1; fi
migrate --rc45 < "$private/alpha.json" | grep '"new": 156,'
migrate --games < "$private/games.json" | grep '"new": 152'
migrate --games --apply < "$private/games.json" | grep '"new": 152'
migrate --games --apply < "$private/games.json" | grep '"new": 0'
migrate --rc45 --apply < "$private/alpha.json" | grep '"input": 156, "unique": 156, "new": 4,'
migrate --rc45 --apply < "$private/alpha.json" | grep '"input": 156, "unique": 156, "new": 0,'
if printf '%s' '[{"id":"incomplete","title":"Test","manual":true}]' | migrate --games --apply; then exit 1; fi
sh scripts/original-db.sh "$(docker compose ps -q db)" "$private/export" "$legacy_db"
migrate --motorlab < "$private/export/items.json" | grep '"new": 0'
if sh scripts/original-db.sh "$(docker compose ps -q db)" "$private/export" "$legacy_db"; then exit 1; fi
docker compose exec -T app python -IB - /srv/media/images /srv/media/videos < scripts/original-media.py > "$private/media.json"
docker compose exec -T app python -IB - "$root/independent" <<'PYTHON'
import shutil,sys
from pathlib import Path
src, dst = Path("/srv/media"), Path(sys.argv[1])
for kind in ("images","videos"):
    shutil.copytree(src/kind, dst/kind, copy_function=shutil.copyfile)
    for path in (src/kind).rglob("*"):
        if path.is_file():
            assert not path.samefile(dst/path.relative_to(src))
PYTHON
verify_inventory(){
 docker compose exec -T app python -IB -c "$(cat scripts/original-media.py)" --verify "$root/independent/images" "$root/independent/videos" < "$private/media.json"
}
verify_inventory
docker compose exec -T app sh -ec 'printf x >> "$1/independent/videos/avance.mp4"' sh "$root"
if result=$(verify_inventory); then exit 1; fi
printf '%s\n' "$result" | grep '"changed": 1'
docker compose exec -T app python -IB -c "$(cat scripts/original-media.py)" --verify /srv/media/images /srv/media/videos < "$private/media.json"
python - "$private/media.json" <<'PY'
import json,sys
data=json.load(open(sys.argv[1]))
assert any(f["path"]=="avance.mp4" and len(f["sha256"])==64 for f in data["videos"])
assert any(f["path"]=="pista azul.jpg" for f in data["images"])
PY

sh scripts/verify-original.sh "$private/export" | grep 'Restauración MotorLab verificada'
# Preserve the row count, alter one title, then regenerate the manifest.
mkdir "$private/different"
cp "$private/export/original.dump" "$private/different/"
sed 's/Lanzamientos/Otra ficha/' "$private/export/items.json" > "$private/different/items.json"
if sh scripts/verify-original.sh "$private/different" 2>"$private/reject"; then exit 1; fi
grep -F 'Copia incompleta' "$private/reject"
(cd "$private/different" && sha256sum items.json original.dump > SHA256SUMS)
if sh scripts/verify-original.sh "$private/different" 2>"$private/reject"; then exit 1; fi
grep -F 'El contenido restaurado no coincide' "$private/reject"
