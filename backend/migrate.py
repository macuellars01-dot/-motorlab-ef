"""One-way import of a private /sync snapshot. Only inserts and exact replays."""
import argparse
import json
import sys


def load_snapshot(stream):
    def checked_object(pairs):
        obj = dict(pairs)
        if len(obj) != len(pairs):
            raise ValueError("Hay claves repetidas en la copia.")
        return obj

    return json.load(stream, object_pairs_hook=checked_object)


def equivalent(left, right):
    # Python considera True == 1, pero en JSON representan valores distintos.
    return json.dumps(left, sort_keys=True, allow_nan=False) == json.dumps(
        right, sort_keys=True, allow_nan=False)


def prepare(snapshot):
    if not isinstance(snapshot, dict) or not isinstance(snapshot.get("items"), list):
        raise ValueError("Se requiere una instantánea con items.")
    unique = {}
    for item in snapshot["items"]:
        if not isinstance(item, dict):
            raise ValueError("Registro inválido.")
        if set(item) - {"id","type","updatedAt","data","deleted","version"}:
            raise ValueError("Hay campos de origen sin correspondencia.")
        if not isinstance(item.get("id"),str) or not isinstance(item.get("type"),str):
            raise ValueError("Falta identificador o tipo.")
        key = item["type"], item["id"]
        row = dict(item, version=0)
        if key in unique and not equivalent(unique[key], row):
            raise ValueError("Versiones distintas para el mismo identificador. Revisión necesaria.")
        unique[key] = row
    if not 0 < len(unique) <= 5000:
        raise ValueError("Cantidad de registros no admitida.")
    return list(unique.values())


def run():
    from server import sync, validate
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--media", nargs=3, metavar=("URL", "SOURCE", "COPY"))
    args = parser.parse_args()
    snapshot = load_snapshot(sys.stdin)
    batch = prepare(snapshot)
    for row in batch:
        validate(row)
    if args.media:
        from media_audit import audit
        report = audit(batch, *args.media)
        print(json.dumps(report), flush=True)
        if not report["checked"] or any(report[k] for k in ("missing_source", "missing_copy", "changed")):
            raise ValueError("Medios sin verificar.")
    remote = {(r["type"],r["id"]):r for r in sync([])["items"]}
    fresh = []
    for row in batch:
        old = remote.get((row["type"],row["id"]))
        if old is None:
            fresh.append(row)
        elif not equivalent(dict(old,version=0), row):
            raise ValueError("Conflicto con el destino.")
    if args.apply:
        sync(batch, insert_only=True)
        saved = {(r["type"], r["id"]): r for r in sync([])["items"]}
        for row in batch:
            if not equivalent(dict(saved[row["type"], row["id"]], version=0), row):
                raise ValueError("No se pudo confirmar la copia.")
    print(json.dumps({"input":len(snapshot["items"]), "unique":len(batch),
                      "new":len(fresh), "applied":args.apply}))


if __name__=="__main__":
    try:
        run()
    except Exception:
        sys.exit("Migración no confirmada. Comprueba formato, conflictos y conexión.")
