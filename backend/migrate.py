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
        if (row.get("deleted") is False and row["type"] in ("game", "session", "unit")
                and "updatedAt" not in row and isinstance(row.get("data"), dict)):
            row["updatedAt"] = row["data"].get("updatedAt", "1970-01-01T00:00:00.000Z")
        if key in unique and not equivalent(unique[key], row):
            raise ValueError("Versiones distintas para el mismo identificador. Revisión necesaria.")
        unique[key] = row
    if not 0 < len(unique) <= 5000:
        raise ValueError("Cantidad de registros no admitida.")
    return list(unique.values())


def rc45_display_match(base, card):
    """Recognize the original frontend export without discarding edited fields."""
    import re
    defaults = dict(manual=False, videoUrl="", videoFilename="", imageUrls=[], needsReview=False)
    if not defaults.keys() <= card.keys() or not {"title", "description"} <= card.keys():
        return False
    expected = {**defaults, **base}
    if not card.keys() <= expected.keys():
        return False
    # Match the final j6a12 transcription cleanup in app.js, including line breaks.
    text = expected.get("description")
    if (isinstance(text, str) and base["id"].startswith("j6a12-")
            and re.search("Desarrollo:", text, re.I) and text != card["description"]):
        parts = []
        for label, pattern in (
            ("Desarrollo", r"Desarrollo:\s*(.*?)(?=\nReglas?:|\nVariantes:|$)"),
            ("Reglas", r"Reglas?:\s*(.*?)(?=\nVariantes:|$)"),
            ("Variantes", r"Variantes:\s*(.*)$"),
        ):
            match = re.search(pattern, text, re.I | re.S)
            if match:
                parts.append(label + ": " + " ".join(match[1].split()))
        if parts:
            expected["description"] = " ".join(parts)
    return equivalent({key: expected[key] for key in card}, card)


def rc45(source, folder):
    """Adapt the three collections read by the Alpha frontend, without publishing them."""
    from catalog_bridge import full_catalog
    if not isinstance(source, dict) or not all(isinstance(source.get(k), list) for k in ("games","sessions","units")):
        raise ValueError("Instantánea Alpha no válida.")
    base = full_catalog(folder)
    seen, changes, items = set(), [], []
    counts = dict(same=0, display_match=0, additional=0, changed=0)
    for section, kind in (("games","game"),("sessions","session"),("units","unit")):
        for i, data in enumerate(source[section], 1):
            key = data["id"]
            if not isinstance(key, str) or not key or (kind,key) in seen:
                raise ValueError("Identificador duplicado o ausente")
            seen.add((kind,key))
            if kind == "game":
                if key not in base:
                    counts["additional"] += 1
                elif equivalent(base[key], data):
                    counts["same"] += 1
                    continue
                elif rc45_display_match(base[key], data):
                    counts["display_match"] += 1
                    continue
                else:
                    counts["changed"] += 1
                    if len(changes)<20:
                        changes.append(i)
            items.append(dict(type=kind,id=key,data=data,deleted=False))
    counts.update(base_only=sum(("game", k) not in seen for k in base),
                  sessions=len(source["sessions"]),units=len(source["units"]),review_positions=changes)
    return counts, {"items":items}


def motorlab(snapshot):
    """Adapt only the explicit original /sync contract. Keep both timestamps."""
    from datetime import datetime
    rows = []
    for item in snapshot["items"]:
        row = dict(item)
        stamp = row["updatedAt"]
        if datetime.fromisoformat(stamp).tzinfo is None:
            raise ValueError("Fecha original sin zona.")
        data = row["data"]
        if row["deleted"] is True:
            if data == {}:
                row["data"] = None
        elif isinstance(data, dict):
            field = "updated" if row["type"] == "studio-representation" else "updatedAt"
            if field in data and data[field] != stamp:
                if "motorlabUpdatedAt" in data:
                    raise ValueError("Metadatos de origen ya ocupados.")
                row["data"] = dict(data, motorlabUpdatedAt=stamp)
                row["updatedAt"] = data[field]
        rows.append(row)
    return {"items": rows}


def combine(sources):
    """Compare two exports without exposing record contents in diagnostics."""
    if not isinstance(sources, list) or len(sources) != 2:
        raise ValueError("Se requieren dos instantáneas.")
    alpha, beta = map(prepare, sources)
    def positions(source):
        result = {}
        for pos, row in enumerate(source["items"], 1):
            result.setdefault((row["type"], row["id"]), pos)
        return result

    first, second = map(positions, sources)
    by_key = {(r["type"], r["id"]): r for r in alpha}
    conflicts, shared = [], 0
    for row in beta:
        key = row["type"], row["id"]
        if key not in by_key:
            continue
        if equivalent(by_key[key], row):
            shared += 1
        else:
            conflicts.append(dict(alpha=first[key], beta=second[key]))
    report = dict(alpha_unique=len(alpha), beta_unique=len(beta), shared=shared,
                  conflicts=len(conflicts), issues=conflicts[:20])
    return report, {"items": sources[0]["items"] + sources[1]["items"]}


def catalog_ids(folder):
    def read(name):
        with (folder / name).open(encoding="utf-8") as stream:
            return json.load(stream)
    ids = {game["id"] for game in read("games.json")}
    for name in ("catalog_patch_v60.json", "catalog_patch_v61_additions.json",
                 "catalog_patch_v62_verified_141.json"):
        ids.update(p["data"]["id"] for p in read(name) if p["op"] == "add")
    return ids


class MissingReferences(ValueError):
    pass


def check_references(batch, destination, catalog):
    active = {kind: set() for kind in ("game", "unit", "session")}
    active["game"].update(catalog)
    for rows in (destination, batch):
        for row in rows:
            keys = active.get(row["type"])
            if keys is not None:
                if row["deleted"]:
                    keys.discard(row["id"])
                else:
                    keys.add(row["id"])
    missing = 0
    issues = []
    for position, row in enumerate(batch, 1):
        if row["deleted"]:
            continue
        data = row["data"]

        def require(kind, key, field):
            nonlocal missing
            if not isinstance(key, str) or key not in active[kind]:
                missing += 1
                if len(issues) < 20:
                    issues.append(dict(record=position, field=field, missing=kind))

        if row["type"] == "session":
            if data.get("unitId"):
                require("unit", data["unitId"], "unitId")
            for index, game in enumerate(data["games"]):
                require("game", game if isinstance(game, str) else game["id"], f"games[{index}]")
        elif row["type"] == "unit":
            for index, session in enumerate(data.get("sessionOrder", [])):
                require("session", session, f"sessionOrder[{index}]")
        elif row["type"] in ("diagram", "studio-representation") and data.get("gameId"):
            require("game", data["gameId"], "gameId")
    if missing:
        print(json.dumps(dict(missing_references=missing, issues=issues)), flush=True)
        raise MissingReferences("Referencias incompletas.")


def run():
    from server import sync, validate, ROOT
    parser = argparse.ArgumentParser()
    parser.add_argument("--games", action="store_true")
    parser.add_argument("--rc45", action="store_true")
    parser.add_argument("--reviewed-variants", action="store_true")
    parser.add_argument("--motorlab", action="store_true")
    parser.add_argument("--pair", action="store_true")
    parser.add_argument("--joint", action="store_true",
                        help="Alpha + MotorLab + Beta; solo altas históricas inequívocas")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--media", nargs=3, metavar=("URL", "SOURCE", "COPY"))
    args = parser.parse_args()
    snapshot = load_snapshot(sys.stdin)
    supplement = []
    if args.joint:
        if args.games or args.rc45 or args.motorlab or args.pair or args.media:
            raise ValueError("El cotejo conjunto requiere tres fuentes y una auditoría multimedia aparte.")
        if not isinstance(snapshot, list) or len(snapshot) != 3:
            raise ValueError("Se requieren Alpha, MotorLab y Beta, en ese orden.")
        from compare_sources import select_supplement
        report, supplement = select_supplement(*snapshot)
        print(json.dumps(report), flush=True)
        snapshot = snapshot[0]
        args.rc45 = True
    if args.games:
        if args.rc45 or args.reviewed_variants or not isinstance(snapshot, list) or not snapshot:
            raise ValueError("Se requiere una lista de juegos original.")
        args.rc45 = True
        snapshot = dict(games=snapshot, sessions=[], units=[])
    if args.rc45:
        if args.motorlab or args.pair:
            raise ValueError("Un solo formato por operación")
        original_games = snapshot["games"]
        stats, snapshot = rc45(snapshot, ROOT / "data")
        print(json.dumps(stats), flush=True)
        if args.joint:
            if stats["base_only"]:
                raise ValueError("Alpha no cubre el catálogo integrado.")
            snapshot["items"].extend(supplement)
        if args.games and args.apply and (stats["base_only"] or
                any(row["data"].get("manual") is not True for row in snapshot["items"])):
            raise ValueError("Catálogo incompleto o alta no manual.")
        if args.apply and stats["changed"] and not args.reviewed_variants:
            raise ValueError("Revisa las variantes de Alpha.")
        if not snapshot["items"] and not args.media:
            print(json.dumps(dict(new=0,applied=False)))
            return
    if args.motorlab:
        snapshot = [motorlab(s) for s in snapshot] if args.pair else motorlab(snapshot)
    if args.pair:
        report, snapshot = combine(snapshot)
        print(json.dumps(report), flush=True)
        if report["conflicts"]:
            raise ValueError("Conflicto entre perfiles.")
    batch = prepare(snapshot) if snapshot["items"] or not args.rc45 else []
    for row in batch:
        validate(row)
    if args.media:
        from media_audit import audit
        media_rows = [dict(type="game",data=g) for g in original_games] if args.rc45 else batch
        report = audit(media_rows, *args.media)
        print(json.dumps(report), flush=True)
        if not report["checked"] or any(report[k] for k in ("missing_source", "missing_copy", "changed", "unsupported")):
            raise ValueError("Medios sin verificar.")
    remote = {(r["type"],r["id"]):r for r in sync([])["items"]}
    check_references(batch, remote.values(), catalog_ids(ROOT / "data"))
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
