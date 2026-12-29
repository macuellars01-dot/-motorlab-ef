"""Persistencia versionada de la ficha pedagógica y su plan compilado.

El campo opcional ``pedagogy`` de una representación Studio guarda, sin
reinterpretar el modelo, el contrato ``ludomundo.pedagogical.v1`` y el plan
``ludomundo.sequence.v1`` que produjo el compilador explícito. Las
representaciones antiguas sin este campo siguen siendo válidas. Este módulo
no ejecuta planes, no toca el motor 3D y no utiliza proveedores externos.
"""
import json
from copy import deepcopy

from pedagogical import SCHEMA as MODEL_SCHEMA
from pedagogical_sequence import CoordinationError, compilar

SCHEMA = "ludomundo.studio-pedagogy.v1"
VERSION = 1
MAX_MODEL_JSON = 250000
MAX_ENVELOPE_JSON = 750000
_KEYS = {"schema", "version", "model", "plan"}


class PedagogyError(ValueError):
    """Ficha o plan pedagógico no válidos para persistir."""


def _json_len(value):
    return len(json.dumps(value, ensure_ascii=False, allow_nan=False))


def empaquetar(model):
    """Valida el modelo con el compilador existente y crea el sobre versionado."""
    if not isinstance(model, dict) or model.get("schema") != MODEL_SCHEMA:
        raise PedagogyError("Se esperaba " + MODEL_SCHEMA + ".")
    try:
        if _json_len(model) > MAX_MODEL_JSON:
            raise PedagogyError("La ficha pedagógica supera el tamaño permitido.")
        plan = compilar(model)
    except PedagogyError:
        raise
    except CoordinationError as exc:
        raise PedagogyError(str(exc)) from exc
    except (TypeError, ValueError) as exc:
        raise PedagogyError("La ficha pedagógica no es JSON válido.") from exc
    if not isinstance(plan, dict) or not plan.get("ready"):
        raise PedagogyError("La ficha no tiene un plan de coordinación listo para guardar.")
    return {"schema": SCHEMA, "version": VERSION,
            "model": deepcopy(model), "plan": deepcopy(plan)}


def validar(value):
    """Comprueba versión, tamaños y correspondencia exacta ficha → plan.

    Devuelve una copia para que el llamador no comparta estructuras mutables.
    """
    if not isinstance(value, dict) or set(value) != _KEYS:
        raise PedagogyError("La pedagogía guardada necesita schema, version, model y plan.")
    if value["schema"] != SCHEMA:
        raise PedagogyError("Versión de pedagogía no admitida: " + str(value["schema"]))
    if type(value["version"]) is not int or value["version"] != VERSION:
        raise PedagogyError("Versión numérica de pedagogía no admitida.")
    model, plan = value["model"], value["plan"]
    if not isinstance(model, dict) or model.get("schema") != MODEL_SCHEMA:
        raise PedagogyError("El modelo no pertenece a " + MODEL_SCHEMA + ".")
    if not isinstance(plan, dict):
        raise PedagogyError("El plan compilado debe ser un objeto.")
    try:
        if _json_len(model) > MAX_MODEL_JSON:
            raise PedagogyError("La ficha pedagógica supera el tamaño permitido.")
        if _json_len(value) > MAX_ENVELOPE_JSON:
            raise PedagogyError("La pedagogía guardada supera el tamaño permitido.")
        expected = compilar(model)
    except PedagogyError:
        raise
    except CoordinationError as exc:
        raise PedagogyError(str(exc)) from exc
    except (TypeError, ValueError) as exc:
        raise PedagogyError("La pedagogía guardada no es JSON válido.") from exc
    if not isinstance(expected, dict) or not expected.get("ready"):
        raise PedagogyError("La ficha no tiene un plan de coordinación listo para guardar.")
    def same(a, b):
        if isinstance(b, dict):
            return isinstance(a, dict) and a.keys() == b.keys() and all(same(a[k], v) for k, v in b.items())
        if isinstance(b, list):
            return isinstance(a, list) and len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
        if isinstance(a, bool) or isinstance(b, bool):
            return a is b
        return a == b
    if not same(plan, expected):
        raise PedagogyError("El plan guardado no corresponde a la ficha pedagógica.")
    return deepcopy(value)
