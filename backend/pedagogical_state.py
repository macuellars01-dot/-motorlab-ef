"""Compilador ludomundo.pedagogical.v1 → ludomundo.state.v1 (fase P1).

Traduce un modelo pedagógico universal a un programa declarativo de estados,
reglas, eventos, transiciones, victoria y finalización que consume
studio-engine/state.js. El compilador es genérico: interpreta el TIPO de
afirmación (eliminar, esperar, reintegrar, cambiar de rol, conseguir un
objetivo) y no contiene reglas de ningún juego concreto. Las capacidades
espaciales (topología/corredores) siguen pendientes de P2 y no se tocan.

Contrato producido:
{
  "schema": "ludomundo.state.v1",
  "roles": [ids...],
  "rules": [{id, on, actorRole?, targetRole?, effects:[...]}],
  "actionEvents": [{action, event}],
  "victory": [{id, type, ...}],
  "end": {type:"victory"|"time"|"manual", at?, requiere_duracion?},
  "allowReinstatement": bool,
  "notas": [...]
}
"""
import re

from pedagogical import limpiar_modelo

SCHEMA = "ludomundo.state.v1"


def _norm(texto):
    t = str(texto or "").lower()
    for a, b in (("á", "a"), ("é", "e"), ("í", "i"), ("ó", "o"), ("ú", "u")):
        t = t.replace(a, b)
    return t


def _slug(texto):
    t = _norm(texto)
    t = re.sub(r"[^a-z0-9]+", "_", t).strip("_")
    return t


def _rol_mencionado(texto, role_ids):
    """Rol cuyo id aparece en el texto (coincidencia de palabra/token)."""
    t = _norm(texto)
    for rid in role_ids:
        r = _norm(rid)
        if r and (r in t or r.replace("_", " ") in t):
            return rid
        for token in r.split("_"):
            if len(token) >= 4 and re.search(r"(?:^|[^a-z])%s(?:[^a-z]|$)" % re.escape(token), t):
                return rid
    return None


def _ultimo_rol_mencionado(texto, role_ids):
    """Rol mencionado más a la derecha (destino típico de un cambio de rol)."""
    t = _norm(texto)
    best, best_pos = None, -1
    for rid in role_ids:
        r = _norm(rid)
        for cand in (r, r.replace("_", " ")):
            pos = t.rfind(cand)
            if cand and pos > best_pos:
                best, best_pos = rid, pos
    return best


def _accion_coincide(evento, accion_id, descripcion):
    """¿La acción del modelo representa el evento (coincidencia genérica)?"""
    ev = _norm(evento)
    if not ev:
        return False
    aid = _norm(accion_id)
    if ev == aid or ev in aid or aid in ev:
        return True
    for token in re.split(r"[^a-z0-9]+", ev):
        if len(token) >= 3 and token in _norm(descripcion + " " + aid):
            return True
    return False


def compilar(modelo):
    """Compila un modelo pedagógico (dict o ya normalizado) al contrato de
    estados. Devuelve siempre un programa válido, aunque el modelo tenga
    secciones vacías o no determinables."""
    m = limpiar_modelo(modelo)
    notas = []
    roles = [str(r.get("id")) for r in (m.get("roles") or []) if r.get("id")]
    if not roles:
        roles = ["participante"]

    rules = []
    action_events = []
    objectives = set()

    def ensure_objective_rule(obj):
        if not obj:
            return
        objectives.add(obj)
        if not any(r["on"] == _slug(obj) for r in rules):
            rules.append({"id": "objetivo_%d" % (len(rules) + 1),
                          "on": _slug(obj), "effects": [{"type": "achieve", "objective": obj}]})
        for aid, desc in acciones:
            if aid and _accion_coincide(obj, aid, desc):
                item = {"action": aid, "event": _slug(obj)}
                if item not in action_events:
                    action_events.append(item)

    # ── Reglas derivadas de cambios_estado ──
    # Acciones disponibles en el modelo (ids y descripciones).
    acciones = [(a.get("id"), a.get("descripcion", ""))
                for a in (m.get("acciones") or []) if a.get("id")]
    for paso in (m.get("secuencia") or []):
        if paso.get("accion"):
            acciones.append((paso.get("accion"), paso.get("accion")))

    for cambio in (m.get("cambios_estado") or []):
        evento_txt = cambio.get("evento") or ""
        efecto_txt = cambio.get("efecto") or ""
        evento = _slug(evento_txt)
        ef = _norm(efecto_txt)
        if not evento:
            continue
        effects = []
        rule = {"id": "regla_%d" % (len(rules) + 1), "on": evento, "effects": effects}
        target_role = _rol_mencionado(efecto_txt, roles)
        actor_role = _rol_mencionado(evento_txt, roles)
        if any(k in ef for k in ("elimina", "eliminad", "fuera del juego")):
            effects.append({"type": "eliminate", "target": "target"})
            if target_role:
                rule["targetRole"] = target_role
            if actor_role:
                rule["actorRole"] = actor_role
        elif any(k in ef for k in ("reintegr", "reincorpor", "vuelve al juego")):
            effects.append({"type": "reinstate", "target": "target"})
            if target_role:
                rule["targetRole"] = target_role
        elif any(k in ef for k in ("espera", "en espera")):
            effects.append({"type": "wait", "target": "target"})
            if target_role:
                rule["targetRole"] = target_role
        elif "rol" in ef and any(k in ef for k in ("cambia", "nuevo", "pasa a")):
            nuevo = _ultimo_rol_mencionado(efecto_txt, roles) or roles[0]
            # El cambio de rol suele aplicarse a quien realiza la acción
            # (p. ej. quien captura pasa a otro rol); no se restringe por
            # targetRole porque el texto menciona el rol DESTINO.
            effects.append({"type": "set_role", "target": "actor", "role": nuevo})
        elif "activ" in ef and any(k in ef for k in ("vuelve", "regresa", "turno")):
            effects.append({"type": "activate", "target": "target"})
        elif any(k in ef for k in ("gol", "punto", "objetivo", "meta", "canasta", "diana")):
            obj = _slug(evento_txt) or "objetivo"
            effects.append({"type": "achieve", "objective": obj})
            objectives.add(obj)
        elif any(k in ef for k in ("posesion", "pasa al", "queda en", "descansa")):
            # La posesión se mantiene en el subsistema existente de caryCues;
            # no cambia el estado del participante.
            continue
        else:
            notas.append("cambio no mapeado a estado: %s" % evento_txt)
            continue
        if effects:
            rules.append(rule)
            # Mapear acciones del modelo que representan el mismo evento.
            if not any(ae["action"] == evento for ae in action_events):
                for aid, desc in acciones:
                    if aid and _accion_coincide(evento_txt, aid, desc):
                        item = {"action": aid, "event": evento}
                        if item not in action_events:
                            action_events.append(item)

    # ── Victoria y finalización ──
    victoria_txt = (m.get("victoria") or {}).get("valor", "")
    fin_txt = (m.get("finalizacion") or {}).get("valor", "")
    v = _norm(victoria_txt)
    f = _norm(fin_txt)
    victory = None
    fin_determinada = bool(v and "no determinable" not in v)
    fin_fin = bool(f and "no determinable" not in f)

    goal_terms = ("gol", "canasta", "punto", "diana", "meta", "objetivo")
    goal_match = next((g for g in goal_terms if g in v or g in f), None)
    if fin_determinada:
        if "ultimo" in v and any(k in v for k in ("tocar", "elimin", "sin", "pie", "continua", "queda")):
            cond = {"id": "victoria", "type": "last_active"}
            rol_v = _rol_mencionado(victoria_txt, roles)
            if rol_v:
                cond["roles"] = [rol_v]
            victory = cond
        elif "elimina" in v or "tocados" in v:
            victory = {"id": "victoria", "type": "last_active"}
        elif "equipo" in v and any(k in v for k in ("relevo", "completa", "todos")):
            obj = _slug(goal_match) if goal_match else _slug(fin_txt) or "completar"
            # Objetivo derivado de la finalización (p. ej. gol final del equipo).
            objetivo_fin = None
            if goal_match:
                objetivo_fin = _slug(goal_match)
            elif "gol" in f:
                objetivo_fin = "gol"
            else:
                objetivo_fin = obj
            ensure_objective_rule(objetivo_fin)
            victory = {"id": "victoria", "type": "objective", "objective": objetivo_fin}
        elif goal_match:
            obj = _slug(goal_match)
            ensure_objective_rule(obj)
            victory = {"id": "victoria", "type": "objective", "objective": obj}
        elif "todos" in v and "elimina" in v:
            victory = {"id": "victoria", "type": "all_eliminated"}
        else:
            obj = _slug(v) or "meta"
            ensure_objective_rule(obj)
            victory = {"id": "victoria", "type": "objective", "objective": obj}
            notas.append("victoria mapeada a objetivo genérico: %s" % victoria_txt)

    # End: preferir victoria si la finalización describe un acontecimiento;
    # tiempo solo si se menciona explícitamente y no hay victoria de evento.
    if any(k in f for k in ("tiempo", "minuto", "cronometr", "duracion", "duración")) and not goal_match \
            and not any(k in f for k in ("elimina", "ultimo", "todos", "gol")):
        end = {"type": "time", "requiere_duracion": True}
        notas.append("finalización por tiempo: duración a concretar por el docente")
    elif victory is not None:
        end = {"type": "victory"}
    elif fin_fin:
        end = {"type": "manual"}
        notas.append("finalización sin condición reconocible; se requiere evento explícito")
    else:
        end = {"type": "victory"}
        notas.append("finalización no determinable: pendiente de aclaración del docente")

    allow_reinstatement = any(
        e.get("type") == "reinstate" for r in rules for e in r.get("effects", []))

    return {
        "schema": SCHEMA,
        "source": m.get("schema", "ludomundo.pedagogical.v1"),
        "roles": roles,
        "rules": rules,
        "actionEvents": action_events,
        "victory": [victory] if victory else [],
        "end": end,
        "allowReinstatement": allow_reinstatement,
        "notas": notas,
    }
