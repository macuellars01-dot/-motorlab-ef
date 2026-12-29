"""Compilador explícito de coordinación pedagógica; no interpreta juegos.

La extensión opcional ``coordinacion`` se describe en docs/COORDINACION.md.
No inventa duración, participantes, destinatarios ni condiciones ausentes.
"""
from copy import deepcopy

from pedagogical import limpiar_modelo
from pedagogical_space import compilar as compilar_espacio
from pedagogical_materials import EVENT_TYPES, ROLES, SPECIAL_TARGETS
from studio_catalog import MATERIALS, ACTIONS

SCHEMA = "ludomundo.coordination.v1"
PROGRAM = "ludomundo.sequence.v1"
MAX_STEPS = 256
CONDITIONS = {"step_applied", "active", "role", "possession", "signal", "not_ended", "unknown"}


class CoordinationError(ValueError):
    """Contrato de coordinación incompleto o incoherente."""


def compilar_solicitud(payload):
    """Compila una ficha explícita sin consultar ni escribir en la base."""
    import json
    if not isinstance(payload, dict) or set(payload) != {"model"} or not isinstance(payload["model"], dict):
        raise CoordinationError("Se necesita una ficha pedagógica estructurada.")
    if len(json.dumps(payload["model"], ensure_ascii=False)) > 250000:
        raise CoordinationError("La ficha pedagógica supera el tamaño permitido.")
    if payload["model"].get("schema") != "ludomundo.pedagogical.v1":
        raise CoordinationError("Se esperaba ludomundo.pedagogical.v1.")
    return {"plan": compilar(payload["model"])}


def _id(value, name):
    if not isinstance(value, str) or not value.strip() or len(value) > 80:
        raise CoordinationError("%s necesita un identificador de texto" % name)
    if value in ("__proto__", "prototype", "constructor", "$turn", "$next", "$material"):
        raise CoordinationError("identificador reservado: " + value)
    return value


def _time(value, name):
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= 100:
        raise CoordinationError("%s debe ser entero entre 0 y 100" % name)
    return value


def compilar(modelo):
    """Compila coordinación explícita; una ficha anterior devuelve pendiente.

    El resultado es un plan declarativo para sequence.js y los motores P1–P3.
    La ejecución condicional y la validación del catálogo suceden en runtime.
    """
    m = limpiar_modelo(modelo)
    if "coordinacion" not in m:
        return {"schema": PROGRAM, "ready": False, "steps": [],
                "unresolved": ["La ficha no declara coordinación explícita."],
                "legacy": True}
    c = m["coordinacion"]
    if not isinstance(c, dict) or c.get("schema") != SCHEMA:
        raise CoordinationError("coordinacion requiere " + SCHEMA)
    people = c.get("participants")
    if not isinstance(people, list) or not people or len(people) > 100:
        raise CoordinationError("participants requiere entre 1 y 100 participantes")
    people = deepcopy(people)
    ids, scene_ids = set(), set()
    for p in people:
        if not isinstance(p, dict):
            raise CoordinationError("participante inválido")
        pid = _id(p.get("id"), "participante")
        _id(p.get("role"), "rol")
        if pid in ids:
            raise CoordinationError("participante duplicado: " + pid)
        ids.add(pid)
        scene_id = p.get("sceneId")
        if scene_id is not None and (isinstance(scene_id, bool) or not isinstance(scene_id, int) or not 0 <= scene_id <= 9007199254740991):
            raise CoordinationError("sceneId debe ser un entero seguro")
        if scene_id is not None:
            if scene_id in scene_ids:
                raise CoordinationError("sceneId duplicado")
            scene_ids.add(scene_id)
    materials = deepcopy(c.get("materials", []))
    if not isinstance(materials, list) or len(materials) > 100:
        raise CoordinationError("materials debe ser una lista de hasta 100 instancias")
    matids = set()
    for mat in materials:
        if not isinstance(mat, dict):
            raise CoordinationError("material inválido")
        mid = _id(mat.get("id"), "material")
        if mid in matids or mat.get("kind") not in MATERIALS or mat.get("role") not in ROLES:
            raise CoordinationError("material duplicado, desconocido o sin rol válido: " + mid)
        matids.add(mid)
        initial = mat.get("initial", {})
        if not isinstance(initial, dict) or initial.get("status", "available") not in ("available", "placed", "supported") or initial.get("holder") is not None:
            raise CoordinationError("estado inicial de material no soportado: " + mid)
    if ids & matids:
        raise CoordinationError("participantes y materiales necesitan identificadores distintos")
    for mat in materials:
        initial = mat.get("initial", {})
        if initial.get("restsOn") is not None and (initial["restsOn"] not in matids or initial["restsOn"] == mat["id"]):
            raise CoordinationError("soporte inicial desconocido: " + mat["id"])
        if initial.get("status") == "supported" and not initial.get("restsOn"):
            raise CoordinationError("soporte inicial no declarado: " + mat["id"])
    raw_steps = c.get("steps")
    if not isinstance(raw_steps, list) or len(raw_steps) > MAX_STEPS:
        raise CoordinationError("steps debe ser una lista de hasta 256 pasos")
    result, groups = [], {}
    for raw in raw_steps:
        if not isinstance(raw, dict):
            raise CoordinationError("paso inválido")
        sid = _id(raw.get("id"), "paso")
        if sid in groups:
            raise CoordinationError("paso duplicado: " + sid)
        kind = raw.get("kind")
        if raw.get("certainty") not in ("confirmado", "observado", "inferido", "no_determinable"):
            raise CoordinationError("certeza explícita requerida: " + sid)
        if kind not in ("material", "motion", "state"):
            raise CoordinationError("tipo de paso desconocido: " + sid)
        if kind == "material" and raw.get("type") not in EVENT_TYPES:
            raise CoordinationError("tipo de interacción desconocido: " + sid)
        if kind == "motion":
            if _id(raw.get("action"), "acción motriz") not in ACTIONS:
                raise CoordinationError("acción motriz fuera del catálogo: " + sid)
        if kind == "state":
            _id(raw.get("event"), "acontecimiento")
        frm, to = _time(raw.get("from"), "from"), _time(raw.get("to"), "to")
        if frm >= to:
            raise CoordinationError("intervalo vacío: " + sid)
        repeat = raw.get("repeat", {"count": 1, "interval": 0})
        if not isinstance(repeat, dict):
            raise CoordinationError("repeat inválido: " + sid)
        count, interval = repeat.get("count"), repeat.get("interval", 0)
        if isinstance(count, bool) or not isinstance(count, int) or not 1 <= count <= 20:
            raise CoordinationError("repeat.count debe ser conocido y estar entre 1 y 20")
        if isinstance(interval, bool) or not isinstance(interval, int) or interval < 0 or (count > 1 and interval < to - frm):
            raise CoordinationError("repeat.interval insuficiente o desconocido")
        turns = raw.get("turns", [None])
        if not isinstance(turns, list) or not turns or len(turns) > 100:
            raise CoordinationError("turns inválido: " + sid)
        if "turns" in raw and raw.get("actor") != "$turn":
            raise CoordinationError("turns necesita actor $turn: " + sid)
        generated = []
        for ti, turn in enumerate(turns):
            if turn is not None and (not isinstance(turn, dict) or turn.get("actor") not in ids):
                raise CoordinationError("turno sin participante conocido: " + sid)
            offset = 0 if turn is None else _time(turn.get("offset"), "turn.offset")
            next_actor = None if turn is None else turn.get("next")
            if next_actor is not None and next_actor not in ids:
                raise CoordinationError("destinatario de turno desconocido: " + sid)
            for ri in range(count):
                step = {k: deepcopy(v) for k, v in raw.items() if k not in ("repeat", "turns")}
                step["id"] = sid if len(turns) == 1 and count == 1 else "%s#%d.%d" % (sid, ti + 1, ri + 1)
                step["source"] = sid
                step["from"], step["to"] = frm + offset + ri * interval, to + offset + ri * interval
                if step["to"] > 100:
                    raise CoordinationError("paso fuera del horizonte: " + step["id"])
                if turn is not None:
                    for field in ("actor", "target", "coActor", "toActor"):
                        if step.get(field) == "$turn":
                            step[field] = turn["actor"]
                        elif step.get(field) == "$next":
                            if next_actor is None:
                                raise CoordinationError("turno sin siguiente explícito: " + sid)
                            step[field] = next_actor
                    if step.get("material") == "$material":
                        step["material"] = turn.get("material")
                if step.get("actor") not in ids:
                    raise CoordinationError("actor no resuelto: " + step["id"])
                if kind == "state" and step.get("target") is not None and step["target"] not in ids:
                    raise CoordinationError("destinatario de estado desconocido: " + step["id"])
                if kind == "material" and step.get("type") != "hit" and step.get("material") is None:
                    raise CoordinationError("interacción sin material explícito: " + step["id"])
                for field in ("coActor", "toActor"):
                    if step.get(field) is not None and step[field] not in ids:
                        raise CoordinationError("participante no resuelto: " + step["id"])
                    if step.get(field) == step["actor"]:
                        raise CoordinationError("el segundo participante debe ser distinto: " + step["id"])
                for field in ("material", "tool", "targetMaterial"):
                    if step.get(field) is not None and step[field] not in matids:
                        raise CoordinationError("material no resuelto: " + step["id"])
                if kind == "material":
                    typ = step["type"]
                    if "contactMode" in step and (typ != "conduct" or step["contactMode"] != "control"):
                        raise CoordinationError("modo de contacto desconocido: " + step["id"])
                    if typ == "deliver" and not step.get("toActor"):
                        raise CoordinationError("entrega sin destinatario explícito: " + step["id"])
                    if typ == "co_carry" and not step.get("coActor"):
                        raise CoordinationError("cooperación sin segundo participante: " + step["id"])
                    if typ == "conduct" and step.get("style") not in ("foot", "strike", "racket_strike"):
                        raise CoordinationError("conducción sin estilo explícito: " + step["id"])
                    if typ == "conduct" and step.get("style") != "foot" and not step.get("tool"):
                        raise CoordinationError("conducción sin herramienta explícita: " + step["id"])
                    if typ == "conduct" and step.get("style") == "foot" and step.get("tool"):
                        raise CoordinationError("conducción con pie y herramienta contradictoria: " + step["id"])
                    if typ == "throw" and step.get("style") not in ("kick", "throw"):
                        raise CoordinationError("lanzamiento sin estilo explícito: " + step["id"])
                    if typ in ("throw", "strike", "deposit", "place", "support") and not step.get("target"):
                        raise CoordinationError("interacción sin destino explícito: " + step["id"])
                    if typ == "hit" and not (step.get("target") or step.get("targetMaterial")):
                        raise CoordinationError("impacto sin destino explícito: " + step["id"])
                    target = step.get("target")
                    if target is not None and target not in ids and target not in matids and target not in SPECIAL_TARGETS:
                        raise CoordinationError("destino desconocido: " + step["id"])
                elif "contactMode" in step:
                    raise CoordinationError("contactMode requiere una interacción material: " + step["id"])
                after = step.get("after", [])
                conditions = step.get("conditions", [])
                if not isinstance(after, list) or not isinstance(conditions, list):
                    raise CoordinationError("dependencias o condiciones inválidas: " + sid)
                for cond in conditions:
                    if not isinstance(cond, dict) or cond.get("type") not in CONDITIONS:
                        raise CoordinationError("condición inválida: " + sid)
                    ct = cond["type"]
                    if ct in ("active", "role", "possession") and cond.get("participant") not in ids:
                        raise CoordinationError("participante de condición desconocido: " + sid)
                    if ct == "possession" and cond.get("material") not in matids:
                        raise CoordinationError("material de condición desconocido: " + sid)
                    for field in ({"step_applied": ("step",), "role": ("role",),
                                   "signal": ("signal",), "unknown": ("description",)}.get(ct, ())):
                        _id(cond.get(field), "condición " + ct)
                generated.append(step)
                result.append(step)
                if len(result) > MAX_STEPS:
                    raise CoordinationError("demasiados pasos expandidos")
        groups[sid] = generated
    if len({s["id"] for s in result}) != len(result):
        raise CoordinationError("identificadores de pasos expandidos duplicados")
    # Las dependencias apuntan a plantillas y actúan como barrera: todas sus
    # instancias deben haber finalizado y aplicarse antes del paso dependiente.
    for step in result:
        deps = []
        for dep in step.get("after", []):
            if not isinstance(dep, str) or dep not in groups or dep == step["source"]:
                raise CoordinationError("dependencia inexistente o cíclica: " + str(dep))
            for prev in groups[dep]:
                if prev["to"] > step["from"]:
                    raise CoordinationError("dependencia aún no finalizada: " + dep)
                deps.append(prev["id"])
        step["after"] = deps
    result.sort(key=lambda s: (s["from"], s["to"], s["id"]))
    state = deepcopy(c.get("state"))
    if state is not None and (not isinstance(state, dict) or state.get("schema") != "ludomundo.state.v1"):
        raise CoordinationError("state debe ser un programa P1 explícito")
    needs_state = any(s["kind"] == "state" or s.get("stateEvent") or any(
        condition.get("type") in ("active", "role", "not_ended") for condition in s.get("conditions", [])) for s in result)
    if needs_state and state is None:
        raise CoordinationError("las condiciones o eventos requieren un programa P1 explícito")
    if state is not None:
        if not isinstance(state.get("rules"), list) or not isinstance(state.get("victory", []), list):
            raise CoordinationError("state necesita reglas y victoria válidas")
        for rule in state["rules"]:
            if not isinstance(rule, dict) or not isinstance(rule.get("on"), str) or not rule["on"] or not isinstance(rule.get("effects"), list):
                raise CoordinationError("regla P1 inválida")
            for effect in rule["effects"]:
                if not isinstance(effect, dict) or effect.get("type") not in ("eliminate", "wait", "reinstate", "activate", "set_role", "achieve", "end", "noop"):
                    raise CoordinationError("efecto P1 inválido")
        if state.get("actionEvents"):
            raise CoordinationError("actionEvents automáticos no están coordinados; use eventos explícitos")
        end = state.get("end")
        if not isinstance(end, dict) or end.get("type") not in ("victory", "time", "manual", "none"):
            raise CoordinationError("finalización P1 explícita requerida")
        if end["type"] == "time":
            _time(end.get("at"), "state.end.at")
        for condition in state.get("victory", []):
            if not isinstance(condition, dict) or condition.get("type") not in ("last_active", "all_eliminated", "event", "objective", "status"):
                raise CoordinationError("condición de victoria P1 no soportada")
            required = {"event": "event", "objective": "objective", "status": "status"}.get(condition["type"])
            if required:
                _id(condition.get(required), "victoria " + required)
    space = deepcopy(c.get("space"))
    if space is not None and (not isinstance(space, dict) or space.get("schema") != "ludomundo.space.v1"):
        raise CoordinationError("space debe ser un programa P2 explícito")
    unresolved = deepcopy(c.get("unknown", []))
    if not isinstance(unresolved, list):
        raise CoordinationError("unknown debe ser una lista")
    if space is None and c.get("compile_space") is True:
        topology = m["organizacion_espacial"]["topologia"]
        if topology["certeza"] == "no_determinable" or not topology["valor"]:
            unresolved.append("Topología desconocida: no se compone una red espacial.")
        else:
            space = compilar_espacio(m)
    return {"schema": PROGRAM, "ready": not bool(unresolved), "legacy": False, "participants": people,
            "materials": materials, "steps": result, "state": state, "space": space,
            "unresolved": unresolved}
