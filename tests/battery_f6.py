"""Fase 6 · Batería de pruebas por familias de juegos con el motor local.

Genera representaciones con el proveedor simulado (sin cuota) para juegos
del catálogo de cada familia y clasifica los fallos por origen:
interpretación, planificación, acciones, manipulación. Persistencia y
renderizado se verifican en el navegador (tests/engine/f6-scenes.cjs).
"""
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
import ludo_ai

FAMILIES = {
    "persecución": (r"persecu\w*|pillar|cazar|atrap\w*|pilla\w*",),
    "relevos": (r"relevo\w*",),
    "cooperación": (r"cooperaci\w*|cooperativ\w*|ayud\w* entre",),
    "oposición": (r"oposici\w*|adversari\w*|defensor\w*|contrario|invadir|robar",),
    "precisión": (r"precisi\w*|punter\w*|diana|blanco|canasta|aros?\s+en\s+el\s+suelo|bizcocho",),
    "deportes": (r"baloncesto|f[uú]tbol|voleibol|balonmano|tenis|b[áa]dminton|basket",),
    "circuitos motrices": (r"circuito\w*|estaciones|recorrido\s+por|itinerario",),
    "expresión corporal": (r"expresi\w*\s+corporal|imitaci\w*|mimo|dramatizaci\w*|danza|ritmo|coreograf",),
}
USED = {"manual-1795643793063-ehf87d", "manual-1795643793063-uvedap",
        "video-fd8ea5113b5f080a4d237d59b814d27dac8936db125b5a3f79ff9efca47b71e5",
        "120j-003", "120j-034", "ext-juega-037", "1213-0047", "1213-0051", "1213-0147"}

CLASSIFIERS = [
    ("interpretación", re.compile(r"capacidades universales|Falta la ficha")),
    ("planificación", re.compile(r"No se pudo componer|Se esperaba una representación|Cantidades|respeta las cantidades")),
    ("acciones", re.compile(r"acci[óo]n|comparten|intervalo|conflicto|canales|secuencia 3D|equilibrio|recorrido del alumno|salto de obst[áa]culo|giro de aro")),
    ("manipulación", re.compile(r"transporte|recoger|material|bal[óo]n vinculado|lejos del material|sostiene")),
]


def _norm(text):
    text = unicodedata.normalize("NFD", str(text or ""))
    return "".join(c for c in text if unicodedata.category(c) != "Mn").lower()


def classify(error):
    for origin, pattern in CLASSIFIERS:
        if pattern.search(_norm(error)):
            return origin
    return "sin clasificar"


def run(family, game, students):
    payload = {"operation": "generate_diagram", "provider": "simulated",
               "students": students, "counts": {}, "animated": True,
               "choreography": True, "catalog": [game]}
    try:
        out = ludo_ai.chat(payload)
    except Exception as exc:  # AIValidationError u otras
        return {"status": "error", "origin": classify(str(exc)), "detail": str(exc)[:120]}
    if out.get("capabilityGaps"):
        return {"status": "gaps", "origin": "interpretación",
                "detail": out["capabilityGaps"][0]["message"][:120]}
    proposal = out.get("proposal")
    if not proposal:
        return {"status": "error", "origin": "planificación", "detail": "propuesta nula"}
    pupils = sum(1 for i in proposal["items"] if i["kind"] in ("blue", "red"))
    return {"status": "ok", "origin": None,
            "objects": len(proposal["items"]), "actions": len(proposal.get("actions", [])),
            "transports": len(proposal.get("transports", [])), "pupils": pupils}


def main():
    games = json_games()
    report = {}
    for family, (pattern,) in FAMILIES.items():
        picks = [g for g in games
                 if str(g.get("id")) not in USED
                 and not ["page-review", "fragment-review"].__contains__(g.get("kind"))
                 and g.get("visibility") not in ("review", "reference")
                 and re.search(pattern, _norm(" ".join(str(g.get(k, "")) for k in
                     ("title", "description", "organization", "material", "development"))))][:3]
        results = []
        for g in picks:
            results.append((str(g.get("id")), (g.get("title") or "")[:30], run(family, g, 10)))
        report[family] = results
    ok = fails = gaps = 0
    for family, results in report.items():
        print("== " + family)
        for gid, title, res in results:
            if res["status"] == "ok":
                ok += 1
                print(f"  OK   {gid} {title} · {res['objects']} objetos, {res['actions']} acciones, {res['transports']} transportes")
            else:
                if res["status"] == "gaps":
                    gaps += 1
                else:
                    fails += 1
                print(f"  {res['status'].upper():5} {gid} {title} · [{res['origin']}] {res['detail']}")
    print(f"\nResumen: {ok} OK, {gaps} capacidades faltantes, {fails} errores")
    return report, ok, gaps, fails


def json_games():
    data = json_load(ROOT / "data" / "games.json")
    return data if isinstance(data, list) else data.get("games", [])


def json_load(path):
    import json
    return json.loads(path.read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
