"""Valida y resume escenas exportadas por LUDO Studio para el motor v0.8.

El contrato de intercambio es `ludumundo.motion.v1` con el bloque `studio`
(el mismo que produce `studio-engine-adapter.js`). No ejecuta Blender ni toca
el NAS: solo comprueba estructura, catálogo, intervalos y conflictos de canales.
El render Blender sigue siendo opcional y separado de la reproducción Three.js.
"""
import json
from pathlib import Path

SCHEMA = "ludumundo.motion.v1"
ROOT = Path(__file__).resolve().parent
CATALOG_PATH = ROOT.parent / "catalog-studio.json"


class BridgeError(ValueError):
    pass


def load_catalog(path=CATALOG_PATH):
    with open(path, encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict) or not isinstance(data.get("actions"), list):
        raise BridgeError("Catálogo central no válido.")
    return data


def catalog_index(catalog):
    materials = {m["id"]: m for m in catalog.get("materials", []) if isinstance(m, dict) and "id" in m}
    actions = {a["id"]: a for a in catalog.get("actions", []) if isinstance(a, dict) and "id" in a}
    return materials, actions


def _channels(actions, action_id):
    definition = actions.get(action_id)
    channels = definition.get("channels") if definition else None
    if not isinstance(channels, list) or not channels:
        return None
    return list(channels)


def validate_scene(data, catalog=None):
    catalog = catalog or load_catalog()
    materials, actions = catalog_index(catalog)
    if not isinstance(data, dict) or data.get("schema") != SCHEMA:
        raise BridgeError("La escena no declara ludumundo.motion.v1.")
    duration = data.get("duration")
    if type(duration) not in (int, float) or not 1 <= duration <= 180:
        raise BridgeError("Duración fuera de rango.")
    fps = data.get("fps")
    if type(fps) is not int or not 1 <= fps <= 60:
        raise BridgeError("FPS no válido.")
    if not isinstance(data.get("players"), list) or not isinstance(data.get("props"), list):
        raise BridgeError("Faltan alumnos o materiales.")
    if not isinstance(data.get("timeline"), list):
        raise BridgeError("Falta la línea de tiempo.")
    players = {}
    for player in data["players"]:
        if not isinstance(player, dict) or not isinstance(player.get("id"), str) or not player["id"].startswith("p"):
            raise BridgeError("Identificador de alumno no válido.")
        if player["id"] in players:
            raise BridgeError("Alumno duplicado.")
        players[player["id"]] = player
    props = {}
    for prop in data["props"]:
        if not isinstance(prop, dict) or not isinstance(prop.get("id"), str) or not prop["id"].startswith("o"):
            raise BridgeError("Identificador de material no válido.")
        if prop["id"] in props:
            raise BridgeError("Material duplicado.")
        kind = prop.get("kind")
        if kind not in materials:
            raise BridgeError("Material no disponible en el catálogo: %s" % kind)
        props[prop["id"]] = prop
    occupied = {}
    for event in data["timeline"]:
        if not isinstance(event, dict):
            raise BridgeError("Evento no válido.")
        actor = event.get("actor")
        if actor not in players and actor not in props:
            raise BridgeError("Evento de actor desconocido: %s" % actor)
        start, end = event.get("start"), event.get("end")
        if type(start) not in (int, float) or type(end) not in (int, float):
            raise BridgeError("Intervalo de evento no numérico.")
        if not 0 <= start < end <= duration:
            raise BridgeError("Intervalo de evento fuera de la escena.")
        channels = event.get("channels")
        if not isinstance(channels, list) or not channels or not all(isinstance(c, str) and c for c in channels):
            raise BridgeError("Canales de evento no válidos.")
        source = event.get("source_action")
        if event.get("kind") == "player" and source:
            declared = _channels(actions, source)
            if declared is None:
                raise BridgeError("Acción no disponible en el catálogo: %s" % source)
            if not set(channels) <= set(declared):
                raise BridgeError("Canales no coinciden con la acción %s." % source)
        for other in occupied.setdefault(actor, []):
            if start < other["end"] and other["start"] < end and set(channels) & set(other["channels"]):
                raise BridgeError("Conflicto de canales para %s." % actor)
        occupied[actor].append(event)
    # Los transportes deben referenciar alumnos existentes y caber en la escena.
    for prop in props.values():
        previous = 0
        for carry in prop.get("carry", []):
            if not isinstance(carry, dict) or carry.get("by") not in players:
                raise BridgeError("Transporte con alumno desconocido.")
            if "with" in carry and carry["with"] not in players:
                raise BridgeError("Transporte en grupo con alumno desconocido.")
            if carry.get("with") == carry.get("by"):
                raise BridgeError("Transporte en grupo con el mismo alumno.")
            start, end = carry.get("start"), carry.get("end")
            if type(start) not in (int, float) or type(end) not in (int, float) or not previous <= start < end <= duration:
                raise BridgeError("Intervalo de transporte no válido.")
            previous = end
    return {
        "schema": SCHEMA,
        "players": len(data["players"]),
        "props": len(data["props"]),
        "events": len(data["timeline"]),
        "duration": duration,
        "materials": sorted(props[p]["kind"] for p in props),
        "interactive": "three-js-browser",
        "blender_optional": True,
    }


def main(argv=None):
    import argparse
    parser = argparse.ArgumentParser(description="Valida una escena LUDO Studio exportada.")
    parser.add_argument("path")
    args = parser.parse_args(argv)
    with open(args.path, encoding="utf-8") as handle:
        data = json.load(handle)
    print(json.dumps(validate_scene(data), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
