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
