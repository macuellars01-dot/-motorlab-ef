"""Puente universal ludomundo.pedagogical.v1 → LUDO Studio (diseño, fase 42).

Evalúa qué capacidades del motor 3D ACTUAL pueden traducir cada sección del
modelo pedagógico y diseña el mecanismo general de traducción:

  participantes/organización → formaciones existentes
  roles                      → plantillas de acciones por jugador
  materiales+función         → colocación (estaciones, dianas, delimitadores)
  topología                  → primitivas de recorrido
  secuencia                  → compilación a línea de tiempo (posesión,
                              pases, lanzamientos, turnos)
  cambios de estado          → posesión (existe) / eliminación (falta)
  victoria/finalización      → terminación por acontecimiento (falta)

No reconstruye el motor: reutiliza los compositores, el contrato, las
cadenas de posesión (carry/pass/shot), chase/evade y los objetivos de
lanzamiento. Las capacidades ausentes se INFORMAN (capacidades(modelo)),
no se inventan representaciones.
"""
import re

# Capacidad de cada sección del motor actual (verificado contra el código
# real: local_generator compositores, planner, actions, cadenas de posesión).
_CAPACIDADES_MOTOR = {
    "formaciones": {
        "soportadas": ("dos equipos en fila", "círculo", "parejas", "campos",
                       "persecución", "círculo con objetivo central", "filas"),
        "parcial": ("estaciones (solo en círculo-con-objetivo)",),
        "ausente": (),
    },
    "roles": {
        # El motor permite acciones DISTINTAS por jugador (contrato por
        # índice), pero no abstrae el rol: cada compositor lo repite a mano.
        "soportadas": ("acciones distintas por jugador",),
        "parcial": ("rol como abstracción reutilizable (los compositores lo duplican)",),
        "ausente": (),
    },
    "materiales_funcion": {
        "soportadas": ("diana (shotLink a cono/diana/canasta/porteria/red)",
                       "delimitar (conos/chinos/bancos en barreras y calles)",
                       "transportar (carryCues, agarre cooperativo)"),
        "parcial": ("estación que SOSTIENE otro material (solo ring_target coloca balones en aros por coincidencia de posición)",),
        "ausente": ("relación material-sobre-material genérica (descansa_en/sostiene)",),
    },
    "topologia": {
        "soportadas": ("línea con ida y vuelta (relevos)", "círculo simple",
                       "rejilla de calles (rows/sides)", "zigzag (slalom)"),
        "parcial": ("círculo con objetivo central (ring_target)",),
        "ausente": ("circuito circular con VARIAS calles (exterior + central)",
                    "restricción de recorrido a corredores permitidos"),
    },
    "secuencia": {
        "soportadas": ("orden de turnos con trayectorias temporizadas",
                       "posesión encadenada (recoger → llevar → pasar → recibir)",
                       "lanzamientos encadenados con agarre (shotSequence)",
                       "relevos con entrega de material"),
        "parcial": ("compilador general secuencia→línea de tiempo (solo compositores fijos)",),
        "ausente": (),
    },
    "cambios_estado": {
        "soportadas": ("posesión de material (carryCues/held/passSequence)",
                       "cambio de turno (anclas temporizadas)",
                       "impacto que derriba el objetivo (derribe por proximidad)"),
        "parcial": (),
        "ausente": ("eliminación de participante (tocado → fuera, el juego continúa)",
                    "estado por participante con efecto en la continuación"),
    },
    "finalizacion": {
        "soportadas": (),
        "parcial": ("derribe del objetivo termina la escena (solo en ring_target, no general)",),
        "ausente": ("terminación por acontecimiento general (todos eliminados, último en pie, relevo completado)",
                    "condición de victoria explícita"),
    },
}

# Primitivas de traducción sección → comportamiento 3D (el mecanismo general).
_TRADUCCION = {
    "participantes.organizacion": "formación del planner (circle/rows/pairs/sides) + reparto de jugadores",
    "roles": "plantilla de acciones por rol: cada rol aporta su cadena (retirar→conducir→gol / perseguir→tocar) que el compilador instancia por jugador",
    "materiales.funcion": "diana → item objetivo con shotLink/shotSequence · delimitar → barrera/calle · sostener → estación (material B en la posición de A) · transportar → carryCues con ventana de agarre",
    "organizacion_espacial.topologia": "primitiva de recorrido: línea (ida-vuelta), anillo (calles parametrizables), rejilla; genera los caminos por jugador con anclas temporizadas",
    "organizacion_espacial.recorridos_permitidos": "los caminos solo atraviesan corredores permitidos (restricción del generador de primitivas)",
    "secuencia": "compilador de pasos → cues: acción motriz → motionCues · retirar/entregar → carryCues con held · pase → passSequence · gol/chutar → shotSequence/shotLink · turno → ancla temporal",
    "cambios_estado": "posesión → cadenas existentes · eliminación → estado de participante (pendiente) · derribe → shotSequence con landing de impacto",
    "victoria": "condición evaluada al final de la escena (pendiente)",
    "finalizacion": "acontecimiento que corta la escena (pendiente)",
}


def _norm(t):
    t = str(t or "").lower()
    for a, b in (("á", "a"), ("é", "e"), ("í", "i"), ("ó", "o"), ("ú", "u")):
        t = t.replace(a, b)
    return t


# ── Clasificadores generales (por tipo de afirmación, no por juego) ──

def _formacion(org):
    """Organización de participantes → formación del planner existente."""
    if any(k in org for k in ("perseguidor", "perseguido", "persecucion")):
        return "chase", "soportado"
    if any(k in org for k in ("equipo", "fila", "columna", "relevo")):
        return "rows", "soportado"
    if any(k in org for k in ("pareja", "duo", "dos a dos")):
        return "pairs", "soportado"
    if any(k in org for k in ("campo", "lado", "enfrentad")):
        return "sides", "soportado"
    if "circulo" in org or "ronda" in org:
        return "circle", "soportado"
    return "circle", "parcial"


def _funcion_material(texto):
    """Función de un material → primitiva del motor (general)."""
    if any(k in texto for k in ("sostiene", "estacion", "estación", "soporte", "descansa")):
        return "estacion", "parcial"
    if any(k in texto for k in ("diana", "porteria", "portería", "canasta", "meta")):
        return "diana", "soportado"
    if any(k in texto for k in ("delimita", "barrera", "circuito", "linea", "línea")):
        return "delimitador", "soportado"
    if any(k in texto for k in ("transport", "conduc", "movil", "móvil", "implemento", "llevar")):
        return "transportable", "soportado"
    return "generico", "parcial"


def _topologia(topo):
    """Topología del espacio → primitiva de recorrido (general)."""
    if "circular" in topo or "anillo" in topo:
        if any(k in topo for k in ("calle central", "dos calles", "varias calles", "multicalle")):
            return "anillo_multicalle", "ausente"
        return "anillo", "soportado"
    if "estacion" in topo and ("linea" in topo or "línea" in topo):
        return "linea_estaciones", "parcial"
    if any(k in topo for k in ("zigzag", "slalom")):
        return "zigzag", "soportado"
    if any(k in topo for k in ("rejilla", "cuadricula", "cuadrícula")):
        return "rejilla", "soportado"
    if "linea" in topo or "línea" in topo or "ida" in topo or "vuelta" in topo:
        return "linea_ida_vuelta", "soportado"
    return "no_determinable", "parcial"


def _mapa_accion(accion):
    """Acción descrita → recurso del contrato de escena existente."""
    a = _norm(accion)
    if any(k in a for k in ("retirar", "coger", "recoger")):
        return "carryCues:recogida"
    if any(k in a for k in ("entregar", "pasar", "entrega")):
        return "passSequence/carryCues:transferencia"
    if any(k in a for k in ("chutar", "lanzar", "gol", "marcar", "disparar")):
        return "shotSequence/shotLink:lanzamiento"
    if any(k in a for k in ("conducir", "llevar", "transportar")):
        return "carryCues:held"
    if "esquivar" in a:
        return "motionCues:evade"
    if "perseguir" in a:
        return "motionCues:chase"
    if any(k in a for k in ("correr", "desplazar", "caminar")):
        return "motionCues:desplazamiento"
    if "tocar" in a:
        return "interaccion:toque"
    return "motionCues:generico"


def _tipo_final(texto):
    """Condición de victoria o finalización → tipo de predicado de escena."""
    t = _norm(texto)
    if not t or "no determinable" in t:
        return None
    if "ultimo" in t and any(k in t for k in ("tocar", "elimin", "pie", "continua")):
        return "ultimo_en_pie"
    if "elimina" in t or "tocados" in t:
        return "eliminacion_progresiva"
    if "equipo" in t and any(k in t for k in ("relevo", "completa", "todos")):
        return "equipo_completa_relevo"
    if "gol" in t and any(k in t for k in ("marca", "chuta", "termina", "finaliza", "acaba")):
        return "gol_final"
    return "condicion_explicita"


def _valor(dato):
    """(valor_normalizado, certeza) de un campo {valor, certeza}."""
    if not isinstance(dato, dict):
        return "", "no_determinable"
    v = _norm(dato.get("valor", ""))
    c = str(dato.get("certeza") or "").strip().lower()
    if not v or c == "no_determinable":
        return v, "no_determinable"
    return v, c or "observado"


def capacidades(modelo):
    """Evalúa un modelo pedagógico contra las capacidades REALES del motor
    actual. Devuelve {informe, carencias} con estado en
    'soportado' | 'parcial' | 'ausente' | 'no_determinable'. No inventa:
    lo ausente se declara y lo no determinable no se da por soportado."""
    m = modelo if isinstance(modelo, dict) else {}
    informe, carencias = {}, []

    # Formación.
    org, c_org = _valor((m.get("participantes") or {}).get("organizacion"))
    if c_org == "no_determinable":
        informe["formacion"] = "no_determinable"
    else:
        _, estado = _formacion(org)
        informe["formacion"] = estado
        if estado != "soportado":
            carencias.append("formación no directa: «%s» (mapear a la más cercana)" % org)

    # Roles.
    roles = m.get("roles") or []
    if not roles:
        informe["roles"] = "soportado"
    elif all(str(r.get("certeza") or "").lower() == "no_determinable" for r in roles):
        informe["roles"] = "no_determinable"
    else:
        # Acciones distintas por jugador: el contrato lo permite, pero no
        # existe abstracción de rol reutilizable.
        informe["roles"] = "parcial"
        carencias.append(
            "roles (%d) instanciables como acciones por jugador, pero sin "
            "abstracción de rol reutilizable" % len(roles))

    # Función de materiales.
    mats = m.get("materiales") or []
    estados_m = []
    if not mats:
        informe["materiales_funcion"] = "no_determinable"
    else:
        for x in mats:
            f, c_f = _valor(x.get("funcion"))
            if c_f == "no_determinable":
                estados_m.append("no_determinable")
                continue
            _, est = _funcion_material(f)
            # Un material que delimita un circuito multicalle no puede generarse:
            # depende de la topología ausente, no de la función en sí.
            if est == "soportado" and "delimita" in f and "circular" in f:
                est = "parcial"
                carencias.append("delimitador de circuito multicalle: topología no soportada")
            if est == "parcial":
                carencias.append("relación material-sobre-material genérica («%s»): solo ring_target" % f)
            estados_m.append(est)
        if all(e == "soportado" for e in estados_m):
            informe["materiales_funcion"] = "soportado"
        elif all(e == "no_determinable" for e in estados_m):
            informe["materiales_funcion"] = "no_determinable"
        elif any(e == "ausente" for e in estados_m) and not any(e in ("parcial", "soportado") for e in estados_m):
            informe["materiales_funcion"] = "ausente"
        elif any(e == "ausente" for e in estados_m) and not any(e == "parcial" for e in estados_m):
            informe["materiales_funcion"] = "ausente"
        else:
            informe["materiales_funcion"] = "parcial"

    # Topología.
    topo, c_topo = _valor((m.get("organizacion_espacial") or {}).get("topologia"))
    if c_topo == "no_determinable":
        informe["topologia"] = "no_determinable"
        prim = "no_determinable"
    else:
        prim, estado = _topologia(topo)
        informe["topologia"] = estado
        if estado == "ausente":
            carencias.append("topología no soportada: circuito circular con varias calles («%s»)" % topo)
        elif prim == "linea_estaciones":
            carencias.append("línea de estaciones: solo ring_target la compone (no general)")

    # Recorridos permitidos.
    rec, c_rec = _valor((m.get("organizacion_espacial") or {}).get("recorridos_permitidos"))
    if c_rec == "no_determinable":
        informe["recorridos_permitidos"] = "no_determinable"
    elif any(k in rec for k in ("ambas", "calle exterior", "calle central")):
        informe["recorridos_permitidos"] = "ausente"
        carencias.append("restricción de corredores permitidos no soportada («%s»)" % rec)
    elif any(k in rec for k in ("ida", "vuelta", "directa")):
        informe["recorridos_permitidos"] = "soportado"
    else:
        informe["recorridos_permitidos"] = "parcial"
        carencias.append("restricción de recorrido genérica no soportada («%s»)" % rec)

    # Secuencia → posesión y turnos.
    seq = m.get("secuencia") or []
    if not seq:
        informe["secuencia"] = "no_determinable"
    elif any(s.get("material") for s in seq):
        informe["secuencia"] = "parcial"
        carencias.append("compilador general secuencia→línea de tiempo (existen cadenas de posesión pero por compositor fijo)")
    else:
        informe["secuencia"] = "soportado"

    # Cambios de estado.
    estados = m.get("cambios_estado") or []
    if not estados:
        informe["cambios_estado"] = "no_determinable"
    else:
        informe["cambios_estado"] = "soportado"
        for e in estados:
            ef = _norm(e.get("efecto", ""))
            if "elimina" in ef:
                informe["cambios_estado"] = "ausente"
                carencias.append("eliminación de participante no soportada («%s»)" % e.get("efecto"))

    # Victoria / finalización.
    victoria, c_vic = _valor(m.get("victoria"))
    if c_vic == "no_determinable":
        informe["victoria"] = "no_determinable"
    else:
        informe["victoria"] = "ausente"
        carencias.append("condición de victoria sin mecanismo de escena («%s»)" % m.get("victoria", {}).get("valor"))
    fin, c_fin = _valor(m.get("finalizacion"))
    if c_fin == "no_determinable":
        informe["finalizacion"] = "no_determinable"
    else:
        informe["finalizacion"] = "ausente"
        carencias.append("terminación por acontecimiento no general («%s»)" % m.get("finalizacion", {}).get("valor"))

    return {"informe": informe, "carencias": carencias,
            "resumen": {estado: sum(1 for v in informe.values() if v == estado)
                        for estado in ("soportado", "parcial", "ausente", "no_determinable")}}


# ── Mecanismo general de traducción a comportamientos 3D ──

def traducir(modelo, estudiantes=None):
    """Traduce un modelo pedagógico a una SOLICITUD DE ESCENA abstracta,
    reutilizando las piezas existentes del motor (planner, compositores,
    carryCues/passSequence/shotSequence, chase/evade). NO construye props
    ni reconstruye el motor: separa lo traducible de lo que requiere
    capacidades nuevas (no_soportado) para que LUDO Studio nunca simule de
    más ni invente comportamientos.

    Devuelve un dict determinista (sin dependencias de red ni de Gemini).
    """
    informe = capacidades(modelo)
    m = modelo if isinstance(modelo, dict) else {}
    org, _ = _valor((m.get("participantes") or {}).get("organizacion"))
    formacion, _ = _formacion(org)
    topo, _ = _valor((m.get("organizacion_espacial") or {}).get("topologia"))
    prim_topologia, _ = _topologia(topo)
    rec, _ = _valor((m.get("organizacion_espacial") or {}).get("recorridos_permitidos"))

    # Roles → acciones por jugador (instanciables con el contrato actual).
    roles = [{"id": r.get("id"), "numero": r.get("numero"),
              "accion_principal": r.get("accion_principal")}
             for r in (m.get("roles") or [])]

    # Materiales → papel espacial + primitiva de movimiento.
    materiales = []
    for x in (m.get("materiales") or []):
        f = _norm((x.get("funcion") or {}).get("valor", ""))
        papel, est = _funcion_material(f)
        materiales.append({
            "id": x.get("id"),
            "funcion_original": (x.get("funcion") or {}).get("valor"),
            "papel_escena": papel,
            "relaciones": x.get("relaciones") or [],
            "estado": est,
        })

    # Secuencia → pasos con recurso del contrato de escena.
    pasos = []
    for s in sorted((m.get("secuencia") or []), key=lambda s: s.get("paso") or 0):
        pasos.append({
            "paso": s.get("paso"),
            "actor_rol": s.get("actor"),
            "accion": s.get("accion"),
            "material": s.get("material"),
            "recurso": _mapa_accion(s.get("accion", "")),
        })

    # Cambios de estado → mecanismo de estado.
    estados = []
    for e in (m.get("cambios_estado") or []):
        ef = _norm(e.get("efecto", ""))
        if "elimina" in ef:
            tipo, soportado = "eliminacion_participante", False
        elif any(k in ef for k in ("posesion", "pasa al", "queda en")):
            tipo, soportado = "posesion", True
        elif any(k in ef for k in ("derrib", "cae")):
            tipo, soportado = "derribe", True
        else:
            tipo, soportado = "otro", False
        estados.append({"evento": e.get("evento"), "tipo": tipo,
                        "soportado": soportado,
                        "efecto": e.get("efecto")})

    victoria_txt = (m.get("victoria") or {}).get("valor", "")
    fin_txt = (m.get("finalizacion") or {}).get("valor", "")
    victoria_tipo = _tipo_final(victoria_txt)
    final_tipo = _tipo_final(fin_txt)

    # Requisitos de motor que el diseño necesita (para priorización).
    requisitos = []
    if informe["informe"]["roles"] == "parcial":
        requisitos.append("roles_como_plantilla_de_acciones")
    if any(x["papel_escena"] == "estacion" for x in materiales):
        requisitos.append("relacion_material_sobre_material")
    if informe["informe"]["topologia"] in ("ausente", "parcial"):
        requisitos.append("primitiva_topologia_" + prim_topologia)
    if informe["informe"]["recorridos_permitidos"] == "ausente":
        requisitos.append("corredores_permitidos")
    if informe["informe"]["secuencia"] == "parcial":
        requisitos.append("compilador_secuencia_a_timeline")
    if any(not e["soportado"] and e["tipo"] == "eliminacion_participante" for e in estados):
        requisitos.append("estado_eliminacion_continuacion")
    if victoria_tipo:
        requisitos.append("predicado_victoria")
    if final_tipo:
        requisitos.append("terminacion_por_evento")

    return {
        "schema": "ludomundo.scene-request.v1",
        "modelo": m.get("schema", "ludomundo.pedagogical.v1"),
        "estudiantes": estudiantes,
        "formacion": {"tipo": formacion, "origen": org},
        "roles": roles,
        "materiales": materiales,
        "topologia": {"primitiva": prim_topologia, "origen": topo,
                      "soportada": informe["informe"]["topologia"] == "soportado"},
        "recorridos_permitidos": {"texto": rec,
                                  "soportado": informe["informe"]["recorridos_permitidos"] == "soportado"},
        "pasos": pasos,
        "estados": estados,
        "victoria": {"tipo": victoria_tipo, "texto": victoria_txt, "soportado": False} if victoria_tipo else None,
        "finalizacion": {"tipo": final_tipo, "texto": fin_txt, "soportado": False} if final_tipo else None,
        "requisitos_motor": requisitos,
        "no_soportado": [c for c in informe["carencias"]],
        "capacidades": informe["informe"],
        "resumen_capacidades": informe["resumen"],
    }
