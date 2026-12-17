"""Offline cross-check of Alpha and two read-only MotorLab exports."""
import json
import sys
from migrate import equivalent, load_snapshot, motorlab, prepare


def compare(alpha, original, beta):
    def index(rows):
        result = {}
        for row in rows:
            key = row["type"], row["id"]
            if (not all(isinstance(s, str) and s.strip() for s in key)
                    or key in result or type(row["deleted"]) is not bool):
                raise ValueError
            result[key] = row
        return result

    base = index(dict(type=kind, id=entry["id"], data=entry, deleted=False)
                 for kind in ("game", "session", "unit")
                 for entry in alpha[kind+"s"])
    first, second = index(original["items"]), index(beta["items"])
    report = {"Alpha": len(base), "MotorLab": len(first), "Beta": len(second),
              "soloAlpha": 0, "soloMotorLab": 0, "soloBeta": 0,
              "adicionalCompartido": 0, "coincidencias": 0,
              "variantes": 0, "bajasSinActivo": 0, "bajasEnConflicto": 0}
    for key in base.keys() | first.keys() | second.keys():
        records = [source[key] for source in (base, first, second) if key in source]
        live = [r["data"] for r in records if not r["deleted"]]
        if not live:
            category = "bajasSinActivo"
        elif len(live) != len(records):
            category = "bajasEnConflicto"
        elif any(not equivalent(live[0], data) for data in live[1:]):
            category = "variantes"
        elif key in base:
            category = "soloAlpha" if len(records)==1 else "coincidencias"
        elif len(records)==2:
            category = "adicionalCompartido"
        else:
            category = "soloMotorLab" if key in first else "soloBeta"
        report[category] += 1
    report["pendientes"] = sum(report[k] for k in (
        "soloMotorLab", "soloBeta", "adicionalCompartido", "variantes", "bajasEnConflicto", "bajasSinActivo"))
    return report


def select_supplement(alpha, original, beta):
    """Select active, unambiguous records not present in Alpha; never resolve conflicts."""
    comparison = compare(alpha, original, beta)
    alpha_keys = {(kind, entry["id"]) for kind in ("game", "session", "unit")
                  for entry in alpha[kind+"s"]}
    sources = []
    for source in (original, beta):
        # Normalize the historical envelope before comparing the two copies.
        rows = motorlab(source)["items"]
        normalized = prepare({"items": rows}) if rows else []
        sources.append({(r["type"], r["id"]): r for r in normalized})
    first, second = sources
    selected = []
    different_envelopes = 0
    original_data = [{(r["type"], r["id"]): r["data"] for r in source["items"]}
                     for source in (original, beta)]
    for key in sorted((first.keys() | second.keys()) - alpha_keys):
        rows = [source[key] for source in sources if key in source]
        if any(row["deleted"] for row in rows):
            continue
        if len(rows) == 2 and not equivalent(rows[0], rows[1]):
            # Different source timestamps are not grounds for selecting a winner.
            if equivalent(original_data[0][key], original_data[1][key]):
                different_envelopes += 1
            continue
        selected.append(rows[0])
    report = dict(historicosSeleccionados=len(selected),
                  fechasOMetadatosDistintos=different_envelopes,
                  pendientesRevision=comparison["pendientes"] - len(selected))
    return report, selected


if __name__ == "__main__":
    try:
        sources = load_snapshot(sys.stdin)
        if not isinstance(sources, list) or len(sources) != 3:
            raise ValueError
        print(json.dumps(compare(*sources), allow_nan=False))
    except (ValueError, KeyError, TypeError, RecursionError):
        sys.exit("Comparación incompleta. Revisa las copias privadas y los identificadores.")
