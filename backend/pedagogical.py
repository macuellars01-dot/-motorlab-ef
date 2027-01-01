"""Modelo de datos pedagógico universal de LUDOMUNDO (v1).

Contrato común de entrada para LUDO Vídeo IA y LUDO Studio: describe
CUALQUIER juego de Educación Física con estructura verificable —
participantes, roles, materiales y sus FUNCIONES, organización espacial
(topología y recorridos permitidos), acciones motrices, interacciones,
secuencias temporales, cambios de estado, restricciones, condiciones de
victoria y de finalización.

Cada dato lleva una marca de certeza:
  observado      — visible en el vídeo (con segundos citados)
  inferido       — deducido de lo observado (mínimo necesario)
  confirmado     — verificado por el docente (no lo genera la IA)
  no_determinable — el vídeo no permite determinarlo; se pregunta al docente

El modelo NUNCA se rellena inventando: lo esencial no determinable se
convierte en preguntas de aclaración concretas (preguntas_aclaracion).
La evaluación objetiva (evaluar) puntúa un análisis contra una referencia
pedagógica verificada, penalizando sobre todo reglas inventadas, errores
de organización espacial y dinámica equivocada.
"""
import re
from copy import deepcopy

SCHEMA = "ludomundo.pedagogical.v1"
CERTEZA = ("observado", "inferido", "confirmado", "no_determinable")

SECCIONES = ("participantes", "roles", "materiales", "organizacion_espacial",
             "acciones", "interacciones", "secuencia", "cambios_estado",
             "restricciones", "victoria", "finalizacion")


def _certeza(valor):
    v = str(valor or "").strip().lower()
    return v if v in CERTEZA else "no_determinable"


def _campo(dato):
    """Normaliza un dato {valor, certeza, nota} tolerante."""
    if isinstance(dato, dict):
        return {"valor": dato.get("valor", dato.get("value")),
                "certeza": _certeza(dato.get("certeza")),
                **({"nota": str(dato["nota"])[:300]} if dato.get("nota") else {})}
    return {"valor": dato, "certeza": "no_determinable"}


def limpiar_modelo(data):
    """Valida y normaliza el modelo devuelto por la IA (tolerante: lo que
    falte o no encaje queda como no_determinable, nunca se inventa)."""
    if not isinstance(data, dict):
        data = {}
    m = {"schema": SCHEMA}
    # Participantes: {numero, organizacion}
    part = data.get("participantes") if isinstance(data.get("participantes"), dict) else {}
    m["participantes"] = {
        "numero": _campo(part.get("numero")),
        "organizacion": _campo(part.get("organizacion")),
    }
    # Roles: lista {id, numero, accion_principal}
    roles = []
    for r in data.get("roles") or []:
        if isinstance(r, dict) and r.get("id"):
            roles.append({"id": str(r["id"])[:60],
                          "numero": r.get("numero"),
                          "accion_principal": r.get("accion_principal"),
                          "certeza": _certeza(r.get("certeza"))})
    m["roles"] = roles
    # Materiales: {id, cantidad, funcion, relaciones}
    mats = []
    for x in data.get("materiales") or []:
        if isinstance(x, dict) and x.get("id"):
            mats.append({"id": str(x["id"])[:60],
                         "cantidad": x.get("cantidad"),
                         "funcion": _campo(x.get("funcion")),
                         "relaciones": [str(r)[:80] for r in (x.get("relaciones") or []) if r][:6],
                         "certeza": _certeza(x.get("certeza"))})
    m["materiales"] = mats
    # Organización espacial: {topologia, recorridos_permitidos}
    esp = data.get("organizacion_espacial") if isinstance(data.get("organizacion_espacial"), dict) else {}
    m["organizacion_espacial"] = {
        "topologia": _campo(esp.get("topologia")),
        "recorridos_permitidos": _campo(esp.get("recorridos_permitidos")),
    }
    # Acciones e interacciones: listas de {id, descripcion}
    for clave in ("acciones", "interacciones", "restricciones"):
        out = []
        for x in data.get(clave) or []:
            if isinstance(x, dict) and x.get("id"):
                out.append({"id": str(x["id"])[:60],
                            "descripcion": str(x.get("descripcion", ""))[:200],
                            "certeza": _certeza(x.get("certeza"))})
        m[clave] = out
    # Secuencia: pasos ordenados {paso, actor, accion, material, certeza}
    seq = []
    for x in data.get("secuencia") or []:
        if isinstance(x, dict) and x.get("accion"):
            try:
                order = int(str(x.get("paso")))
            except (TypeError, ValueError):
                order = len(seq)+1
            seq.append({"paso": order,
                        **({"nota": x["nota"].strip()[:180]} if isinstance(x.get("nota"), str) and x["nota"].strip() else {}),
                        "actor": x.get("actor"),
                        "accion": str(x["accion"])[:320],
                        "material": x.get("material"),
                        "certeza": _certeza(x.get("certeza"))})
    seq.sort(key=lambda s: s.get("paso") or 0)
    m["secuencia"] = seq[:30]
    # Cambios de estado: {evento, efecto}
    estados = []
    for x in data.get("cambios_estado") or []:
        if isinstance(x, dict) and x.get("evento"):
            estados.append({"evento": str(x["evento"])[:80],
                            "efecto": str(x.get("efecto", ""))[:120],
                            "certeza": _certeza(x.get("certeza"))})
    m["cambios_estado"] = estados
    # Victoria y finalización (distinguir fin de ronda de fin de juego).
    m["victoria"] = _campo(data.get("victoria"))
    m["finalizacion"] = _campo(data.get("finalizacion"))
    # Extensión opcional, deliberadamente opaca para los consumidores v1.
    # Su validación estricta corresponde al compilador de coordinación;
    # conservar también datos desconocidos evita inventar o perder reglas.
    if "coordinacion" in data:
        m["coordinacion"] = deepcopy(data["coordinacion"])
    return m


# ── Aclaraciones al docente: SOLO lo esencial no determinable ──

_PREGUNTAS = (
    ("participantes.organizacion",
     "¿Cómo se organizan los participantes (equipos, filas, círculo, dispersos)?"),
    ("organizacion_espacial.topologia",
     "¿Cuál es la disposición real del espacio (recorrido, calles, círculo, "
     "rejilla) y qué recorridos están permitidos?"),
    ("roles",
     "¿Hay roles distintos (perseguidor/perseguido, portador/corredor, "
     "posición especial en el turno)? ¿Qué hace cada uno?"),
    ("materiales.funcion",
     "¿Qué función cumple cada material (delimitar, sostener otro material, "
     "transportar, ser diana)? ¿Alguno cambia de función según el momento?"),
    ("victoria",
     "¿Cómo se gana el juego (condición de victoria)?"),
    ("finalizacion",
     "¿Cuándo termina una ronda y cuándo termina el juego? ¿Hay eliminación "
     "progresiva, cambio de turno o puntuación?"),
)


def preguntas_aclaracion(modelo):
    """Preguntas concretas al docente SOLO por lo esencial no determinable.
    El docente nunca tiene que reescribir la ficha: responde lo que falta."""
    m = modelo if isinstance(modelo, dict) and modelo.get("schema") == SCHEMA else limpiar_modelo(modelo)
    preguntas = []
    for clave, texto in _PREGUNTAS:
        if clave == "participantes.organizacion":
            if m["participantes"]["organizacion"]["certeza"] == "no_determinable":
                preguntas.append({"clave": clave, "pregunta": texto})
        elif clave == "organizacion_espacial.topologia":
            if m["organizacion_espacial"]["topologia"]["certeza"] == "no_determinable":
                preguntas.append({"clave": clave, "pregunta": texto})
        elif clave == "roles":
            # Una lista vacía es una observación válida («todos hacen lo
            # mismo»): solo se pregunta si hay roles marcados como no
            # determinables.
            if m["roles"] and all(r["certeza"] == "no_determinable" for r in m["roles"]):
                preguntas.append({"clave": clave, "pregunta": texto})
        elif clave == "materiales.funcion":
            if m["materiales"] and all(x["funcion"]["certeza"] == "no_determinable" for x in m["materiales"]):
                preguntas.append({"clave": clave, "pregunta": texto})
        elif clave in ("victoria", "finalizacion"):
            if m[clave]["certeza"] == "no_determinable":
                preguntas.append({"clave": clave, "pregunta": texto})
    return preguntas[:6]


# ── Evaluación objetiva contra referencias pedagógicas verificadas ──

_PESOS = {
    # Cada punto de control: acierto / error (los errores de espacio y
    # dinámica penalizan el DOBLE: son los que más dañan la representación).
    "organizacion": (15, -15),
    "relaciones_materiales": (15, -15),
    "orden_participantes": (10, -10),
    "roles": (15, -15),
    "recorrido": (20, -20),
    "acciones": (10, -10),
    "final_victoria": (20, -20),
}
_PENALIZACION_REGLA_INVENTADA = 15


def _norm(texto):
    t = str(texto or "").lower()
    t = re.sub(r"[áàä]", "a", t); t = re.sub(r"[éèë]", "e", t)
    t = re.sub(r"[íìï]", "i", t); t = re.sub(r"[óòö]", "o", t)
    t = re.sub(r"[úùü]", "u", t)
    return t


# Señales por punto de control: (patrones_correctos, patrones_erroneos).
# Se derivan del TIPO de afirmación (no de un juego concreto): cada
# referencia aporta sus valores esperados y estas señales clasifican la
# afirmación del análisis en correcta / erronea / no determinable.
_SEÑALES = {
    "82d0379e": {
        "organizacion": (["dos equipos", "equipos en fila", "fila"], ["circulo", "dispers"]),
        "relaciones_materiales": (["estacion", "sostiene", "soporte", "retira la pelota", "chino correspondiente", "sostienen pelota"],
                                  ["slalom entre", "zigzag entre conos", "obstaculo"]),
        "orden_participantes": (["retira", "correspondiente", "entrega la pica", "ultimo jugador", "turno"],
                                ["simultane", "todos a la vez"]),
        "roles": (["ultimo", "posicion final", "chuta", "con el pie", "distinto"],
                  ["todos hacen lo mismo", "sin roles"]),
        "recorrido": (["directa", "ida", "hacia la porteria", "portería de dos conos", "sin zigzag"],
                      ["slalom", "zigzag", "a traves de conos", "entre conos"]),
        "acciones": (["conduc", "pica", "marcar gol", "chutar", "entregar"],
                     ["botar", "conducir con el pie", "saltar"]),
        "final_victoria": (["relevo completo", "hasta el ultimo", "equipo completa"],
                           ["termina cuando", "primera", "eliminado"]),
    },
    "aae70fa3": {
        "organizacion": (["un perseguidor", "perseguidos", "roles", "persecutor"],
                         ["todos", "mutuamente", "entre compañeros"]),
        "relaciones_materiales": (["circuito circular", "calle exterior", "calle central", "delimita", "dividen"],
                                  ["cuadricula", "rejilla", "laberinto de pasillos", "3x6", "filas y columnas"]),
        "orden_participantes": (["elimina", "progresiv", "continua", "hasta el ultimo"],
                                ["termina en la primera", "una sola captura"]),
        "roles": (["perseguidor", "perseguido", "toca", "esquiva"],
                  ["mutuo", "se tocan entre", "todos intentan tocar"]),
        "recorrido": (["calle exterior", "calle central", "ambas calles", "circuito"],
                      ["cuadricula", "pasillos de la rejilla", "3x6"]),
        "acciones": (["perseguir", "tocar", "esquivar", "elimin"],
                     ["pases", "lanzar", "saltar"]),
        "final_victoria": (["ultimo", "gana el ultimo", "sin tocar", "eliminacion progresiva", "continua"],
                           ["termina cuando", "primera captura", "al ser tocado termina", "agotarse el tiempo"]),
    },
}


# Afirmaciones reguladoras (puntuación, tiempos, sanciones) que SOLO son
# válidas si la referencia verificada las menciona.
_PATRONES_REGULADORES = (
    "punto", "puntuacion", "anota", "marcador", "gana un punto",
    "minutos", "cronometra", "tiempo limite", "sancion", "eliminatoria por puntos",
)


def _descripcion_referencia(referencia_id):
    """Descripción verificada de la referencia (para contraste)."""
    try:
        import json as _json
        from pathlib import Path as _Path
        fixtures = _json.loads(
            (_Path(__file__).resolve().parent.parent / "tests"
             / "referencias-pedagogicas.json").read_text(encoding="utf-8"))
        for ref in fixtures.get("referencias", []):
            if ref.get("id") == f"ref-{referencia_id}":
                return ref.get("descripcion_verificada", "")
    except (OSError, ValueError):
        pass
    return ""


def evaluar(texto_analisis, referencia_id):
    """Puntúa un análisis (texto libre de la ficha/modelo) contra la
    referencia verificada. Escala 0-100; penaliza especialmente reglas
    inventadas, errores de organización espacial y dinámica equivocada.
    `no determinable` no puntúa ni penaliza (incertidumbre honesta)."""
    señales = _SEÑALES.get(referencia_id)
    if not señales:
        return {"puntuacion": None, "detalle": ["referencia sin señales de evaluación"]}
    texto = _norm(texto_analisis)
    referencia = _norm(_descripcion_referencia(referencia_id))
    no_det = "no determinable" in texto or "no se ve" in texto
    puntos, detalle = 0, []
    for clave, (acierto_p, error_p) in _PESOS.items():
        correctas, erroneas = señales[clave]
        if any(_norm(p) in texto for p in erroneas):
            puntos += error_p
            detalle.append(f"{clave}: ERROR ({error_p})")
        elif any(_norm(p) in texto for p in correctas):
            puntos += acierto_p
            detalle.append(f"{clave}: correcto (+{acierto_p})")
        elif no_det:
            detalle.append(f"{clave}: no determinable (0)")
        else:
            detalle.append(f"{clave}: sin información (0)")
    # Reglas inventadas: afirmaciones reguladoras del análisis (puntuación,
    # tiempos, sanciones) ausentes de la referencia verificada.
    for patron in _PATRONES_REGULADORES:
        if patron in texto and patron not in referencia:
            # Coartada honesta: «no determinable» no es regla inventada.
            contexto = texto[max(0, texto.find(patron) - 40): texto.find(patron) + 40]
            if "no determinable" in contexto or "no se ve" in contexto:
                continue
            puntos -= _PENALIZACION_REGLA_INVENTADA
            detalle.append(f"regla inventada: «{patron}» "
                           f"(-{_PENALIZACION_REGLA_INVENTADA})")
    return {"puntuacion": max(0, min(100, puntos)), "detalle": detalle}
