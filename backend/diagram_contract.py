"""Contrato de datos común del formato ludomundo-diagram-v1.

Fuente única de verdad: catalog-studio.json (compartido con LUDO Studio,
LUDO IA, LUDO Vídeo IA y el motor JS studio-engine/contract.js). Este
módulo es la fachada Python del mismo contrato: límites, alias de pizarra,
canales por acción y validación de la secuencia 3D. Los validadores de
ludo_ai delegan aquí para eliminar la lógica duplicada manteniendo los
mensajes de error existentes.
"""
from studio_catalog import (
    ACTIONS, BOARD_ALIASES, ACTION_CHANNELS, REQUIRE_CARRY, REQUIRE_COPLAYER,
)

CONTRACT_VERSION = "ludomundo-diagram-v1"

# Límites compartidos (espejo de studio-engine/contract.js LIMITS).
MAX_ITEMS = 100
MAX_PATH = 12
MAX_PLAYER_ACTIONS = 60
MAX_SCENE_ACTIONS = 1800
MAX_TRANSPORTS = 200
MAX_MATERIAL_TRANSPORTS = 20
MAX_PASS_SEQUENCE = 20
X_MIN, X_MAX = 15, 585
Y_MIN, Y_MAX = 15, 345
SCALE_MIN, SCALE_MAX = 0.4, 5.0

BOARD_DEFAULT_COLORS = {
    "blue": "#38bdf8", "red": "#fb7185", "cone": "#fb923c", "disc": "#facc15",
    "hoop": "#fbbf24", "ball": "#ffffff", "stick": "#fef08a", "rope": "#fda4af",
    "bench": "#fed7aa", "mat": "#93c5fd", "racket": "#86efac", "goal": "#ffffff",
    "scarf": "#f43f5e", "peto": "#22c55e",
}


def channels(action):
    """Canales de una acción según el catálogo (None si no existe)."""
    definition = ACTIONS.get(action)
    return list(definition["channels"]) if definition else None


def requires_carry(action):
    definition = ACTIONS.get(action)
    value = definition.get("requiresCarry") if definition else None
    if not value:
        return None
    return [value] if isinstance(value, str) else list(value)


def requires_coplayer(action):
    return action in REQUIRE_COPLAYER


def action_conflict(a, b):
    """¿Dos acciones comparten canal y se solapan en el tiempo?"""
    if not (a["from"] < b["to"] and b["from"] < a["to"]):
        return False
    ca, cb = channels(a["action"]), channels(b["action"])
    if ca is None or cb is None:
        return True  # acción desconocida: conflicto conservador
    return bool(set(ca) & set(cb))


def capability_gap(proposal):
    """Acciones o dinámicas no soportadas → capacidad universal que falta.

    Nunca inventa representaciones: informa del hueco. Espejo de
    LudoEngine.contract.capabilityGap en JS.
    """
    gaps = []
    actions = proposal.get("actions") if isinstance(proposal, dict) else None
    if not isinstance(actions, list):
        actions = []
    for cue in actions:
        if not isinstance(cue, dict):
            continue
        action = cue.get("action")
        if action not in ACTIONS:
            gaps.append({
                "kind": "action", "action": action,
                "message": f"La acción «{action}» no existe en el catálogo: falta "
                           "definirla (canales y dependencias) como capacidad universal "
                           "antes de representarla.",
            })
    transports = proposal.get("transports") if isinstance(proposal, dict) else None
    for cue in transports or []:
        if isinstance(cue, dict) and cue.get("coPlayer") is not None \
                and cue.get("player") == cue.get("coPlayer"):
            gaps.append({
                "kind": "transport",
                "message": "Transporte cooperativo con el mismo alumno en ambos roles.",
            })
    return {"ok": not gaps, "gaps": gaps}


def clamp_interval(start, end):
    """Normaliza un intervalo al rango 0-100 (reparación temporal compartida)."""
    low = max(0, min(100, int(start)))
    high = max(0, min(100, int(end)))
    return min(low, 99), max(high, low + 1)
