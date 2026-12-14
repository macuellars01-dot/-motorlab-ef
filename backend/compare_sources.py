"""Offline cross-check of Alpha and two read-only MotorLab exports."""
import json
import sys
from migrate import equivalent, load_snapshot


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


if __name__ == "__main__":
    try:
        sources = load_snapshot(sys.stdin)
        if not isinstance(sources, list) or len(sources) != 3:
            raise ValueError
        print(json.dumps(compare(*sources), allow_nan=False))
    except (ValueError, KeyError, TypeError, RecursionError):
        sys.exit("Comparación incompleta. Revisa las copias privadas y los identificadores.")
