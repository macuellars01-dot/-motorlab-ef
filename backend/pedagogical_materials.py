"""Compilador ludomundo.pedagogical.v1 → ludomundo.materials.v1 (fase P3).

Traduce el modelo pedagógico universal a un programa de relaciones e
interacciones universales entre materiales y participantes:

  - materiales con rol funcional (estación/soporte, obstáculo, delimitador,
    meta, diana, herramienta, móvil, objeto) y relaciones estructurales
    (sostiene, descansa_en, delimita, entregable...);
  - eventos temporizados de colocación, recogida, transporte, depósito,
    conducción (con herramienta o con el pie), entrega, transporte
    cooperativo, lanzamiento, golpeo, recepción, impacto y soporte;
  - cambios de estado (posesión, posición, soporte, impacto y estado del
    participante) transcritos como transiciones verificables;
  - enlace con P1 (stateEvent que dispara reglas de estado) y con P2
    (destinos espaciales que el runtime valida sobre la red de recorridos).

Es genérico: clasifica por TIPO de acción, relación y función, y consulta el
catálogo común (catalog-studio.json) para resolver materiales y comprobar la
compatibilidad de cada interacción. No contiene identificadores ni plantillas
de juegos concretos, no usa red ni Gemini. La temporización se reparte de
forma canónica entre los pasos de `secuencia` y se anota como tal: no se
inventan segundos.
"""
import re

from pedagogical import limpiar_modelo
from studio_catalog import MATERIALS

SCHEMA = "ludomundo.materials.v1"
ROLES = ("station", "obstacle", "delimiter", "goal", "target", "tool", "ball", "object", "marker")
EVENT_TYPES = ("place", "pick", "carry", "deposit", "conduct", "deliver", "co_carry",
               "throw", "strike", "receive", "hit", "support", "release", "move")
RELATION_TYPES = ("supports", "rests_on", "delimits", "deliverable", "conducted_with",
                  "throws_to", "strikes", "obstacle", "other")
TRANSITION_KINDS = ("possession", "position", "support", "participant_state", "impact", "other")
SPECIAL_TARGETS = ("circuito", "zona", "pista", "equipo", "jugadores", "companero",
                   "companera", "siguiente", "suelo", "ground", "meta", "porteria", "diana")


def _valor(dato):
    if isinstance(dato, dict):
        return str(dato.get("valor") or "")
    return str(dato or "")


def _norm(texto):
    t = str(texto or "").lower()
    for a, b in (("á", "a"), ("é", "e"), ("í", "i"), ("ó", "o"), ("ú", "u"), ("ü", "u"),
                 ("ñ", "n")):
        t = t.replace(a, b)
    return t


def _plano(texto):
    """Normaliza texto de acción para clasificar por palabras."""
    return _norm(texto).replace("_", " ")


def _has(texto, *claves):
    """Coincidencia por palabra completa para claves cortas y por subcadena
    para claves largas (evita falsos positivos como «gol» en «golpear»)."""
    t = _plano(texto)
    for k in claves:
        k = _plano(k)
        if not k:
            continue
        if len(k) <= 4:
            if re.search(r"(?<![a-z0-9])" + re.escape(k) + r"(?![a-z0-9])", t):
                return True
        elif k in t:
            return True
    return False


# ── resolución de materiales contra el catálogo existente ──

def _resolver_kind(token):
    """Resuelve un token libre al id de material del catálogo (o None)."""
    raw = str(token or "").strip()
    if not raw:
        return None
    low = _norm(raw)
    if low in MATERIALS:
        return low
    for mid, m in MATERIALS.items():
        nombres = [_norm(mid), _norm(m.get("label"))] + [_norm(s) for s in (m.get("synonyms") or [])]
        if low in nombres:
            return mid
    # Id de catálogo contenido en el token (p. ej. una variante con prefijo).
    candidatos = [mid for mid in MATERIALS if mid in low]
    if candidatos:
        return max(candidatos, key=len)
    # Etiqueta/sinónimo como palabra completa dentro del texto.
    hits = []
    for mid, m in MATERIALS.items():
        for w in [_norm(m.get("label"))] + [_norm(s) for s in (m.get("synonyms") or [])]:
            if len(w) >= 3 and re.search(r"(?<![a-z0-9])" + re.escape(w) + r"(?![a-z0-9])", low):
                hits.append((len(w), mid))
    return max(hits)[1] if hits else None


def _tokens_material(texto, ids_modelo, kinds_modelo):
    """Separa un campo `material` (texto o lista) en referencias al modelo o
    al catálogo, sin inventar materiales ausentes."""
    if texto is None:
        return []
    if isinstance(texto, (list, tuple)):
        partes = [str(x) for x in texto]
    else:
        partes = re.split(r"[+,;/]|\s+y\s+", str(texto))
    out = []
    for p in partes:
        raw = p.strip()
        if not raw:
            continue
        low = _norm(raw)
        ref = None
        if raw in ids_modelo:
            ref = raw
        else:
            for pid in ids_modelo:
                if _norm(pid) == low:
                    ref = pid
                    break
        if ref is None:
            kind = _resolver_kind(raw)
            if kind:
                for pid in ids_modelo:
                    if kinds_modelo.get(pid) == kind:
                        ref = pid
                        break
                if ref is None and kind in MATERIALS:
                    ref = kind
        out.append(ref if ref else raw)
    return list(dict.fromkeys(out))


def _resolver_actor(texto, actor_roles, default):
    t = _norm(texto)
    if not t:
        return default
    best, pos = None, -1
    for rid in actor_roles:
        r = _norm(rid)
        for cand in (r, r.replace("_", " ")):
            p = t.rfind(cand)
            if cand and p > pos:
                best, pos = rid, p
    return best or (str(texto) if texto else default)


def _tipo_relacion(tipo_raw):
    t = _norm(tipo_raw).replace(" ", "_")
    if t in ("sostiene", "soporta", "supports", "sostiene_a", "soporte"):
        return "supports"
    if t in ("descansa_en", "apoyada_en", "apoyado_en", "rests_on", "sobre"):
        return "rests_on"
    if t in ("delimita", "delimits", "marca", "limita"):
        return "delimits"
    if t in ("entregada_entre", "entregado_entre", "transferible", "deliverable",
             "se_entrega", "compartida", "entregable"):
        return "deliverable"
    if t in ("conducida_con", "conducido_con", "conducted_with"):
        return "conducted_with"
    if t in ("lanzada_a", "lanzado_a", "throws_to"):
        return "throws_to"
    if t in ("golpeada_con", "golpeado_con", "strikes"):
        return "strikes"
    if t in ("obstaculiza", "obstacle"):
        return "obstacle"
    return "other"


def _rol_material(kind, funcion, relations):
    """Rol funcional universal derivado de la función declarada, las
    relaciones estructurales y las capacidades reales del catálogo."""
    f = _norm(funcion)
    rel = {r.get("type") for r in relations}
    cat = MATERIALS.get(kind or "", {})
    acts = set(cat.get("compatibleActions") or [])
    ballish = ((("throw" in acts and "catch" in acts) and not ("racket_strike" in acts))
               or bool(acts & {"dribble", "bounce", "kick"}))
    goalish = ("interact_net_goal" in acts and not ballish
               and "throw" not in acts and "strike" not in acts)
    toolish = ("racket_strike" in acts and not ballish) or (
        "strike" in acts and "carry_walk" in acts and not ballish)
    sostiene_activo = _has(f, "sostiene") and not _has(f, "se sostiene", "sostenido")
    if "supports" in rel or sostiene_activo or _has(f, "soporta", "estacion", "soporte", "sujeta"):
        return "station"
    if "delimits" in rel or _has(f, "delimita", "barrera", "senaliza", "circuito", "limite"):
        return "delimiter"
    if "obstacle" in rel or _has(f, "obstaculo", "valla", "salvar", "saltar"):
        return "obstacle"
    if goalish or _has(f, "porteria", "meta", "canasta"):
        return "goal"
    if _has(f, "diana", "blanco", "objetivo"):
        return "target"
    if _has(f, "movil", "pelota", "balon") or ballish:
        return "ball"
    if _has(f, "implemento", "conducir", "conduccion", "golpear", "herramienta",
            "baston", "mazo") or toolish:
        return "tool"
    return "object"


# ── clasificación universal de acciones ──

def _tipo_accion(texto):
    """Clasifica una acción/interacción por TIPO (nunca por juego)."""
    t = _plano(texto)
    if _has(t, "transportar entre", "transporte cooperativo", "entre varios", "entre dos",
            "entre companeros", "cooperativo", "cooperativa", "grupal", "en grupo"):
        return "co_carry", None
    if _has(t, "entregar", "entrega", "pasar", "pase", "pases", "relevo", "devolver", "ceder"):
        return "deliver", None
    if _has(t, "recibir", "recepcion", "recepciona", "atrapar", "capturar",
            "controlar el balon", "parar el balon"):
        return "receive", None
    if _has(t, "retirar", "coger", "recoger", "tomar", "sacar"):
        return "pick", None
    if _has(t, "colocar", "situar", "disponer", "ubicar"):
        return "place", None
    if _has(t, "depositar", "soltar", "dejar en", "dejar la", "dejar el", "dejar sobre"):
        return "deposit", None
    if _has(t, "conducir", "conduce", "conduccion", "botar", "driblar", "driblear",
            "llevar con"):
        return "conduct", None
    if _has(t, "tocar", "toque", "toques", "eliminar", "elimina", "impactar", "impacto"):
        return "hit", None
    if _has(t, "chutar", "chuta", "patear", "patea", "disparar con el pie", "con el pie",
            "taconear"):
        return "throw", "kick"
    if _has(t, "lanzar", "lanzamiento", "tirar", "disparar", "marcar gol", "encestar",
            "enceste", "meter en", "introducir en", "gol", "goles", "saque"):
        return "throw", "throw"
    if _has(t, "golpear", "golpeo", "batear", "bateo", "impulsar con"):
        return "strike", None
    if _has(t, "sostener", "sostiene", "soportar", "sujetar", "mantener vertical",
            "aguantar"):
        return "support", None
    if _has(t, "llevar", "portar", "transportar", "cargar"):
        return "carry", None
    if _has(t, "perseg", "persecucion", "esquivar", "correr", "desplazar", "caminar",
            "moverse", "evitar", "cambio de direccion", "huir"):
        return "motion", None
    return None, None


def _estilo_golpe(texto, kind_tool=None):
    t = _plano(texto)
    if _has(t, "pie", "patear", "chutar"):
        return "kick"
    if kind_tool and "racket_strike" in (MATERIALS.get(kind_tool, {}).get("compatibleActions") or []):
        return "racket_strike"
    if _has(t, "raqueta", "pala", "pica", "baston", "mazo", "bate"):
        return "racket_strike"
    if _has(t, "mano", "palma", "golpeo con la mano"):
        return "hand"
    return "strike"


def _accion_coincide(evento, accion, descripcion=""):
    """¿La acción describe el evento declarado en cambios_estado?"""
    ev = _plano(evento)
    aid = _plano(accion)
    desc = _plano(descripcion)
    if not ev:
        return False
    if ev == aid or (aid and (ev in aid or aid in ev)):
        return True
    for token in re.split(r"[^a-z0-9]+", ev):
        if len(token) >= 3 and token in (desc + " " + aid):
            return True
    return False


def _clasificar_transicion(evento, efecto):
    e = _norm(evento)
    f = _norm(efecto)
    if any(k in f for k in ("elimin", "fuera del juego", "queda fuera", "pierde", "tocado")):
        return "participant_state"
    if any(k in f for k in ("posesion", "pasa al", "pasa del", "pasa a", "al jugador",
                            "al siguiente", "a la mano", "queda en el jugador")):
        return "possession"
    if any(k in f for k in ("queda en", "colocad", "deposit", "en la porteria", "en la meta",
                            "en la diana", "en el suelo", "apoyad", "descansa")):
        return "position"
    if any(k in f for k in ("sostiene", "sostenid", "apoyad", "descansa", "sujet")):
        return "support"
    if any(k in f for k in ("impact", "golpe")):
        return "impact"
    return "other"


def compilar(modelo):
    """Compila ludomundo.pedagogical.v1 → ludomundo.materials.v1."""
    m = limpiar_modelo(modelo)
    notas = []
    acciones = m.get("acciones") or []
    roles = m.get("roles") or []
    seq = m.get("secuencia") or []
    interacciones = m.get("interacciones") or []
    cambios = m.get("cambios_estado") or []

    actor_roles = [str(r.get("id")) for r in roles if r.get("id")]
    actors = list(actor_roles) or ["participante"]
    default_actor = actors[0]

    # ── Materiales: resolución de kind y relaciones (dos pasadas) ──
    decl = m.get("materiales") or []
    ids_modelo = [str(x.get("id")) for x in decl if x.get("id")]
    kinds_modelo = {}
    for x in decl:
        pid = str(x.get("id"))
        funcion = _valor(x.get("funcion"))
        kind = _resolver_kind(pid)
        if kind is None:
            kind = _resolver_kind(funcion + " " + " ".join(str(r) for r in (x.get("relaciones") or [])))
        kinds_modelo[pid] = kind

    materiales = []
    por_id = {}
    for x in decl:
        pid = str(x.get("id"))
        if pid in por_id:
            continue
        funcion = _valor(x.get("funcion"))
        kind = kinds_modelo.get(pid)
        rels = []
        for raw in (x.get("relaciones") or []):
            raw = str(raw)
            if ":" in raw:
                izq, der = raw.split(":", 1)
                tipo = _tipo_relacion(izq)
                target = der.strip()
                low = _norm(target)
                if target in por_id or target in ids_modelo:
                    target = target if target in ids_modelo else target
                elif low in [_norm(i) for i in ids_modelo]:
                    target = next(i for i in ids_modelo if _norm(i) == low)
                else:
                    k = _resolver_kind(target)
                    if k:
                        por_kind = [i for i in ids_modelo if kinds_modelo.get(i) == k]
                        target = por_kind[0] if por_kind else k
                rel = {"type": tipo, "target": target}
                if tipo == "other":
                    rel["raw"] = raw
                rels.append(rel)
            else:
                rels.append({"type": "other", "target": raw, "raw": raw})
        rol = _rol_material(kind, funcion, rels)
        inicial = {}
        if rol in ("station", "delimiter", "obstacle", "goal", "target", "object", "marker"):
            inicial["status"] = "placed"
        elif rol == "tool":
            inicial["status"] = "available"
        elif rol == "ball":
            rests = [r["target"] for r in rels if r["type"] == "rests_on" and r["target"] in ids_modelo]
            if rests:
                inicial["status"] = "supported"
                inicial["restsOn"] = rests[0]
            else:
                inicial["status"] = "available"
        if kind is None:
            notas.append("material «%s» sin correspondencia en catalog-studio.json" % pid)
        item = {
            "id": pid,
            "kind": kind,
            "role": rol,
            "function": funcion or None,
            "relations": rels,
            "initial": inicial,
            "inCatalog": kind in MATERIALS,
        }
        materiales.append(item)
        por_id[pid] = item

    # Enlazar soportes recíprocos (estación.supports ↔ móvil.rests_on).
    for mat in materiales:
        for r in list(mat["relations"]):
            if r["type"] == "supports" and r["target"] in por_id:
                obj = por_id[r["target"]]
                if not obj["initial"].get("restsOn"):
                    obj["initial"]["restsOn"] = mat["id"]
                    obj["initial"]["status"] = "supported"
            if r["type"] == "rests_on" and r["target"] in por_id:
                est = por_id[r["target"]]
                if est["role"] == "station":
                    if not any(x["type"] == "supports" and x["target"] == mat["id"]
                               for x in est["relations"]):
                        est["relations"].append({"type": "supports", "target": mat["id"]})

    def _rol_de(ref):
        if ref in por_id:
            return por_id[ref]["role"]
        if ref in MATERIALS:
            return _rol_material(ref, "", [])
        return None

    def _kind_de(ref):
        if ref in por_id:
            return por_id[ref]["kind"]
        if ref in MATERIALS:
            return ref
        return None

    # ── Secuencia → eventos temporizados ──
    n = len(seq)
    eventos = []
    motions = []
    actor_por_paso = {}
    for i, s in enumerate(seq):
        actor_por_paso[i] = _resolver_actor(s.get("actor"), actor_roles, default_actor)
    otros_roles = [a for a in actors if a != default_actor]

    def _ventana(idx):
        if n:
            frm = int(round(idx * 100 / n))
            to = int(round((idx + 1) * 100 / n))
            if to <= frm:
                to = min(100, frm + 1)
            return frm, to
        return 0, 100

    def _asegurar_actor(ref):
        if ref and ref not in actors:
            actors.append(ref)
        return ref

    def _roles_distintos(actor):
        return [r for r in actor_roles if _norm(r) != _norm(actor)] or \
               [a for a in actors if _norm(a) != _norm(actor)]

    def _match_cambio(accion, desc):
        elegido = None
        for c in cambios:
            evento = str(c.get("evento") or "")
            if not evento:
                continue
            if _norm(evento) == _norm(accion):
                return evento
            if elegido is None and _accion_coincide(evento, accion, desc):
                elegido = evento
        return elegido

    def _objetivo_mencionado(texto, tokens):
        t = _plano(texto)
        # 1) material de meta/diana mencionado por id, kind o etiqueta
        for pid, mat in por_id.items():
            if mat["role"] not in ("goal", "target"):
                continue
            nombres = {_norm(pid)}
            if mat["kind"]:
                nombres.add(_norm(mat["kind"]))
                etiqueta = MATERIALS.get(mat["kind"], {}).get("label")
                if etiqueta:
                    nombres.add(_norm(etiqueta))
            if any(n and _has(t, n) for n in nombres):
                return pid
        # 2) token del propietario que sea meta/diana
        for tok in tokens:
            if _rol_de(tok) in ("goal", "target"):
                return tok
        return None

    def _destino_participante(texto, actor):
        t = _plano(texto)
        for r in _roles_distintos(actor):
            if _norm(r) and _norm(r) in t:
                return r
        if _has(t, "siguiente", "relevo"):
            return "siguiente"
        if _has(t, "companer"):
            return "companero"
        return None

    for i, s in enumerate(seq):
        accion = str(s.get("accion") or "")
        desc = ""
        for a in acciones:
            if str(a.get("id")) == accion:
                desc = str(a.get("descripcion") or "")
                break
        texto = (accion + " " + desc).strip()
        actor = actor_por_paso.get(i, default_actor)
        tokens = _tokens_material(s.get("material"), ids_modelo, kinds_modelo)
        frm, to = _ventana(i)
        # El identificador de la acción manda; la descripción solo decide
        # cuando el identificador es genérico (evita falsos positivos como
        # «esquivar ... evitando el toque» clasificado como impacto).
        tipo, estilo = _tipo_accion(accion)
        if tipo is None:
            tipo, estilo = _tipo_accion(texto)
        if tipo is None:
            notas.append("acción «%s» (paso %s) sin interacción material reconocible"
                         % (accion, s.get("paso", i + 1)))
            continue
        if tipo == "motion":
            motions.append({"id": "m%d" % (i + 1), "action": accion, "actor": actor,
                            "from": frm, "to": to})
            continue

        ev = {"id": "e%d_%s" % (i + 1, tipo), "type": tipo, "actor": actor,
              "material": None, "from": frm, "to": to, "source": "secuencia",
              "action": accion}

        if tipo == "conduct":
            pelota, herr = None, None
            for tok in tokens:
                if _rol_de(tok) == "tool":
                    herr = herr or tok
                elif pelota is None:
                    pelota = tok
            if pelota is None and tokens:
                pelota = tokens[0]
            if herr is None:
                for pid, mat in por_id.items():
                    if mat["role"] == "tool" and _has(_plano(texto), _norm(pid), _norm(mat["kind"] or "")):
                        herr = pid
                        break
            if herr is not None:
                kind_h = _kind_de(herr)
                acts_h = set(MATERIALS.get(kind_h or "", {}).get("compatibleActions") or [])
                style = "racket_strike" if "racket_strike" in acts_h else "strike"
            else:
                style = "foot"
                if not _has(texto, "pie", "botar", "driblar", "driblear"):
                    notas.append("conducción sin herramienta explícita (paso %s): se valida como "
                                 "conducción con el pie" % s.get("paso", i + 1))
            ev.update({"material": pelota, "tool": herr, "style": style})

        elif tipo == "deliver":
            mat = tokens[0] if tokens else None
            destino = _destino_participante(texto, actor) or _destino_participante(
                " ".join(str(r) for r in (s.get("material") or [])), actor)
            if not destino or destino == "companero" and not _roles_distintos(actor):
                destino = "siguiente"
            if not _roles_distintos(actor):
                _asegurar_actor("companero")
                notas.append("entrega sin segundo rol declarado (paso %s): se usa el actor "
                             "genérico «companero»" % s.get("paso", i + 1))
            ev.update({"material": mat, "toActor": destino})

        elif tipo == "co_carry":
            mat = tokens[0] if tokens else None
            co = _destino_participante(texto, actor)
            otros = _roles_distintos(actor)
            if not co or co == "siguiente" or _norm(co) == _norm(actor):
                co = otros[0] if otros else "companero"
            if not otros:
                _asegurar_actor("companero")
                notas.append("transporte cooperativo sin segundo rol declarado (paso %s): se "
                             "usa el actor genérico «companero»" % s.get("paso", i + 1))
            ev.update({"material": mat, "coActor": co})

        elif tipo in ("throw", "strike"):
            pelota, herr = None, None
            for tok in tokens:
                if _rol_de(tok) == "tool":
                    herr = herr or tok
                elif pelota is None:
                    pelota = tok
            if tipo == "strike" and herr is None:
                for pid, mat in por_id.items():
                    if mat["role"] != "tool":
                        continue
                    kind_t = mat["kind"]
                    acts_t = set(MATERIALS.get(kind_t or "", {}).get("compatibleActions") or [])
                    nombres = {_norm(pid), _norm(kind_t or "")}
                    nombres.add(_norm(MATERIALS.get(kind_t or "", {}).get("label") or ""))
                    if any(n and _has(_plano(texto), n) for n in nombres) and \
                            ({"racket_strike", "strike"} & acts_t):
                        herr = pid
                        break
            if tipo == "strike" and herr is None and pelota is not None and _rol_de(pelota) == "tool":
                herr, pelota = pelota, None
            if tipo == "strike" and herr is None and not _has(texto, "mano", "palma", "pie"):
                # Sin herramienta ni mano/pie explícitos: golpeo directo.
                pass
            if tipo == "throw":
                style = estilo or "throw"
                if _has(texto, "pie", "chutar", "patear", "patea", "taconear"):
                    style = "kick"
            else:
                style = _estilo_golpe(texto, _kind_de(herr) if herr else None)
            objetivo = _objetivo_mencionado(texto, tokens)
            if objetivo is None:
                for tok in tokens:
                    if _rol_de(tok) in ("goal", "target"):
                        objetivo = tok
                        break
            if objetivo is None:
                # Destino participante explícito (p. ej. lanzar a un compañero).
                if not tokens or _rol_de(tokens[0]) != "tool":
                    dest_p = _destino_participante(texto, actor)
                    if dest_p:
                        objetivo = dest_p
            if objetivo is None:
                orden = ("goal", "target") if tipo == "throw" else ("target", "goal")
                for rb in orden:
                    for pid, mat in por_id.items():
                        if mat["role"] == rb:
                            objetivo = pid
                            break
                    if objetivo:
                        break
            if pelota is None and herr is None and tokens:
                pelota = tokens[0]
            ev.update({"material": pelota, "tool": herr, "target": objetivo, "style": style})

        elif tipo == "hit":
            otros = _roles_distintos(actor) or ["companero"]
            objetivo = None
            t = _plano(texto)
            for r in otros:
                if _norm(r) in t:
                    objetivo = r
                    break
            if objetivo is None:
                objetivo = otros[0]
            mat = tokens[0] if tokens else None
            tmat = None
            if mat is not None and _rol_de(mat) in ("goal", "target"):
                tmat, mat = mat, None
            ev.update({"material": mat, "target": objetivo, "targetMaterial": tmat})

        elif tipo == "support":
            mat = tokens[0] if tokens else None
            base = None
            for r in (por_id.get(mat, {}).get("relations") or []):
                if r["type"] == "rests_on":
                    base = r["target"]
            if base is None:
                for tok in tokens[1:]:
                    if tok in por_id:
                        base = tok
                        break
            ev.update({"material": mat, "target": base})

        elif tipo in ("place", "deposit"):
            mat = tokens[0] if tokens else None
            destino = None
            for pid, m2 in por_id.items():
                if pid == mat:
                    continue
                nombres = {_norm(pid), _norm(m2["kind"] or "")}
                nombres.add(_norm(MATERIALS.get(m2["kind"] or "", {}).get("label") or ""))
                if any(n and _has(_plano(texto), n) for n in nombres):
                    destino = pid
                    break
            if destino is None and tipo == "deposit" and mat:
                rests = [r["target"] for r in (por_id.get(mat, {}).get("relations") or [])
                         if r["type"] == "rests_on" and r["target"] in por_id]
                if rests:
                    destino = rests[0]
            if destino is not None:
                ev["target"] = destino
            if tipo == "deposit" and mat is None:
                notas.append("depósito sin material reconocible (paso %s)" % s.get("paso", i + 1))
            ev["material"] = mat

        elif tipo == "receive":
            mat = tokens[0] if tokens else None
            origen = _destino_participante(texto, actor)
            ev.update({"material": mat, "fromActor": origen})
            # El origen puede mencionar a otro rol; se registra solo si procede.

        else:  # pick, carry, release, move
            mat = tokens[0] if tokens else None
            ev["material"] = mat
            if tipo == "move" and tokens[1:2]:
                ev["target"] = tokens[1]

        coincidencia = _match_cambio(accion, desc)
        if coincidencia:
            ev["stateEvent"] = coincidencia
        elif tipo == "hit":
            ev["stateEvent"] = accion
        eventos.append(ev)

    # ── Interacciones: metadatos y eventos si no hay secuencia ──
    interacciones_out = []
    for i, it in enumerate(interacciones):
        desc = str(it.get("descripcion") or "")
        iid = str(it.get("id") or "")
        tipo, _ = _tipo_accion(iid)
        if tipo is None:
            tipo, _ = _tipo_accion(iid + " " + desc)
        tokens = _tokens_material(desc, ids_modelo, kinds_modelo)
        material = None
        for tok in tokens:
            if tok in por_id or tok in MATERIALS:
                material = tok
                break
        vinculado = None
        if tipo in ("motion", None):
            if tipo == "motion" and motions:
                vinculado = motions[0]["id"]
            if tipo is None and tokens and material:
                pass
            interacciones_out.append({"id": iid, "description": desc,
                                      "type": tipo or "other",
                                      "material": material,
                                      "linkedEvent": vinculado})
            continue
        # Enlazar con un evento ya compilado del mismo tipo (y material si lo hay).
        for ev in eventos:
            if ev["type"] != tipo:
                continue
            if material is not None and ev.get("material") not in (None, material) \
                    and ev.get("target") != material and ev.get("targetMaterial") != material:
                continue
            vinculado = ev["id"]
            if not ev.get("stateEvent"):
                coincidencia = _match_cambio(str(it.get("id") or ""), desc)
                if coincidencia:
                    ev["stateEvent"] = coincidencia
            break
        registro = {"id": iid, "description": desc, "type": tipo,
                    "material": material, "linkedEvent": vinculado}
        interacciones_out.append(registro)
        if vinculado is None and not seq and tipo in (
                "deliver", "co_carry", "receive", "hit", "support", "throw", "strike",
                "conduct"):
            extra = {}
            actor = default_actor
            if tipo == "deliver":
                extra["toActor"] = _destino_participante(desc, actor) or "siguiente"
            elif tipo == "co_carry":
                extra["coActor"] = _destino_participante(desc, actor) or "companero"
            elif tipo in ("throw", "strike", "conduct"):
                extra["target"] = _objetivo_mencionado(desc, tokens)
            ev = {"id": "i%d_%s" % (i + 1, tipo), "type": tipo, "actor": actor,
                  "material": material, "from": 0, "to": 100,
                  "source": "interaccion", "action": iid, **extra}
            coincidencia = _match_cambio(iid, desc)
            if coincidencia:
                ev["stateEvent"] = coincidencia
            elif tipo == "hit":
                ev["stateEvent"] = iid or "hit"
            eventos.append(ev)
            registro["linkedEvent"] = ev["id"]

    # Orden estable por inicio; IDs únicos.
    eventos.sort(key=lambda e: (e["from"], e["id"]))
    vistos = set()
    for ev in eventos:
        base = ev["id"]
        k = 1
        while ev["id"] in vistos:
            ev["id"] = "%s_%d" % (base, k)
            k += 1
        vistos.add(ev["id"])
    for mo in motions:
        while mo["id"] in vistos:
            mo["id"] = mo["id"] + "_m"
        vistos.add(mo["id"])

    # ── Cambios de estado → transiciones verificables ──
    transiciones = []
    for i, c in enumerate(cambios):
        evento = str(c.get("evento") or "")
        efecto = str(c.get("efecto") or "")
        f_norm = _norm(efecto)
        tipo_t = _clasificar_transicion(evento, efecto)
        linked = None
        for ev in eventos:
            if _norm(evento) and (
                    (ev.get("stateEvent") and _norm(ev["stateEvent"]) == _norm(evento))
                    or _accion_coincide(evento, ev.get("action") or "", "")):
                linked = ev["id"]
                if _norm(ev.get("action") or "") == _norm(evento):
                    break
        tmat = None
        if tipo_t in ("position", "support", "impact"):
            # El destino del cambio es el material mencionado como lugar
            # (meta/diana/estación/obstáculo...), no el móvil que se mueve.
            preferentes = ("goal", "target", "station", "delimiter", "obstacle", "object", "marker")
            orden = [pid for pid, mat in por_id.items() if mat["role"] in preferentes]
            orden += [pid for pid in por_id if pid not in orden]
            for pid in orden:
                mat = por_id[pid]
                nombres = [_norm(pid), _norm(mat["kind"] or "")]
                etiqueta = MATERIALS.get(mat["kind"] or "", {}).get("label")
                if etiqueta:
                    nombres.append(_norm(etiqueta))
                if any(n and _has(f_norm, n) for n in nombres):
                    tmat = pid
                    break
        destino = None
        if tipo_t == "possession" or tipo_t == "participant_state":
            if _has(f_norm, "siguiente", "companer"):
                destino = "siguiente"
            elif _has(f_norm, "jugador", "mano", "actor"):
                destino = "actor"
        elif tmat:
            destino = "material"
        transiciones.append({
            "id": "t%d" % (i + 1),
            "event": evento,
            "kind": tipo_t,
            "effect": efecto,
            "linkedEvent": linked,
            "destination": destino,
            "targetMaterial": tmat,
            "delegatedToState": tipo_t == "participant_state",
            "certainty": c.get("certeza"),
        })

    if not seq:
        notas.append("sin secuencia: los eventos solo pueden provenir de interacciones "
                     "y no hay reparto temporal canónico")
    else:
        notas.append("temporización canónica repartida entre los %d pasos de la secuencia "
                     "(0–100%%), no son segundos reales" % n)

    return {
        "schema": SCHEMA,
        "source": "ludomundo.pedagogical.v1",
        "actors": actors,
        "roles": [{"id": str(r.get("id")),
                   "principal": r.get("accion_principal")} for r in roles],
        "materials": materiales,
        "events": eventos,
        "motions": motions,
        "interactions": interacciones_out,
        "transitions": transiciones,
        "timing": "canonico_por_pasos" if seq else "sin_secuencia",
        "notes": notas,
    }
