"""Catálogo central modular de materiales y acciones de LUDOMUNDO.

Fuente única: catalog-studio.json en la raíz del repositorio (en la imagen
Docker se copia a /app/public/catalog-studio.json). Studio 3D, LUDO IA,
LUDO Vídeo IA y el módulo realista v0.8 consultan las mismas definiciones.
"""
from copy import deepcopy
import json
from pathlib import Path


def _load():
    here = Path(__file__).resolve().parent
    for path in (here.parent / "catalog-studio.json", here / "public" / "catalog-studio.json"):
        if path.is_file():
            return json.loads(path.read_text(encoding="utf-8"))
    raise RuntimeError("Falta catalog-studio.json")


CATALOG = _load()
MATERIALS = {m["id"]: m for m in CATALOG["materials"]}
ACTIONS = {a["id"]: a for a in CATALOG["actions"]}
MATERIAL_IDS = tuple(MATERIALS)
ACTION_IDS = tuple(ACTIONS)
# Códigos históricos de la pizarra 2D y del plan de vídeo.
BOARD_ALIASES = {
    "blue": "alumno", "red": "alumno", "ball": "balon", "hoop": "aro",
    "cone": "cono", "disc": "chino", "stick": "pica", "rope": "cuerda",
    "bench": "banco", "mat": "colchoneta", "racket": "raqueta",
    "goal": "porteria", "scarf": "panuelo", "peto": "peto",
}
MATERIAL_BY_BOARD_KIND = {k: MATERIALS[v] for k, v in BOARD_ALIASES.items() if v in MATERIALS}
CARRYABLE_KINDS = tuple(m["id"] for m in CATALOG["materials"] if m.get("carryable"))
ACTION_CHANNELS = {a["id"]: tuple(a["channels"]) for a in CATALOG["actions"]}
REQUIRE_COPLAYER = {a["id"] for a in CATALOG["actions"] if a.get("requiresCoPlayer")}
STUDIO_KINDS = tuple(dict.fromkeys([*MATERIAL_IDS, "alumno"]))


def _requirements():
    req = {}
    for action in CATALOG["actions"]:
        value = action.get("requiresCarry")
        if not value:
            continue
        req[action["id"]] = (value,) if isinstance(value, str) else tuple(value)
    return req


REQUIRE_CARRY = _requirements()


def material(kind):
    return MATERIALS[kind]


def find_material(text):
    """Devuelve el material cuyo sinónimo español aparece en el texto."""
    norm = str(text or "").lower()
    hits = []
    for m in CATALOG["materials"]:
        for word in [m["label"], *m["synonyms"]]:
            w = word.lower()
            if w and w in norm:
                hits.append((len(w), m["id"]))
    return max(hits)[1] if hits else None


def carryable_actions(kind):
    m = MATERIALS.get(kind)
    return list(m["compatibleActions"]) if m else []


def validate_catalog(catalog=None):
    data = catalog or CATALOG
    errors = []
    ids = set()
    actions = {a.get("id") for a in data.get("actions", [])}
    actions.discard(None)
    for m in data.get("materials", []):
        mid = m.get("id")
        if not isinstance(mid, str) or not mid or mid in ids:
            errors.append("material id duplicado o inválido")
        ids.add(mid)
        for key in ("label", "synonyms", "model", "dimensions", "scale", "weightKg",
                    "physics", "colors", "grips", "compatibleActions", "compatibility",
                    "editable", "license", "optimized"):
            if key not in m:
                errors.append(f"{mid}: falta {key}")
        if not isinstance(m.get("synonyms"), list) or not m["synonyms"]:
            errors.append(f"{mid}: sin sinónimos")
        if set(m.get("editable") or []) < {"dimensions", "scale", "weightKg", "physics", "colors"}:
            errors.append(f"{mid}: propiedades no editables")
        if set((m.get("compatibility") or {}).keys()) != {"board2d", "threeD", "realisticEngine"}:
            errors.append(f"{mid}: compatibilidad incompleta")
        if any(a not in actions for a in m.get("compatibleActions", [])):
            errors.append(f"{mid}: acción desconocida")
    seen = set()
    for a in data.get("actions", []):
        aid = a.get("id")
        if not isinstance(aid, str) or not aid or aid in seen:
            errors.append("acción duplicada o inválida")
        seen.add(aid)
        if not isinstance(a.get("channels"), list) or not a["channels"]:
            errors.append(f"{aid}: canales vacíos")
        if any(c not in ("displacement","orientation","legs","arms","trunk","interaction") for c in a.get("channels", [])):
            errors.append(f"{aid}: canal desconocido")
        for kind in a.get("requiresCarry") or []:
            if kind not in ids:
                errors.append(f"{aid}: requiere material desconocido {kind}")
    if not ids or not actions:
        errors.append("catálogo vacío")
    return errors


def public_catalog():
    return deepcopy(CATALOG)
