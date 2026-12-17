"""Read-only search over supplied catalog records; no network or database writes."""
import unicodedata
import re

def normalize(value):
    return "".join(c for c in unicodedata.normalize("NFD",str(value).lower()) if unicodedata.category(c)!="Mn")

def visible(game):
    return game.get("visibility") not in ("review","reference") and game.get("kind") not in ("page-review","fragment-review")


def search_catalog(records, query="", filters=None, limit=20):
    if not isinstance(query,str) or len(query)>300:
        raise ValueError("Consulta no válida")
    if type(limit) is not int or not 1<=limit<=50:
        raise ValueError("Límite no válido")
    filters=filters or {}
    fields=("age","course","material","space","intensity","type","source","description","objectives","groupings")
    if not isinstance(filters,dict) or any(k not in fields or not isinstance(v,str) or len(v)>200 for k,v in filters.items()):
        raise ValueError("Filtros no válidos")
    terms=re.findall(r"\w+",normalize(query))
    results=[]
    for g in records:
        if not isinstance(g,dict) or not g.get("id") or not g.get("title"):
            continue
        if not visible(g):
            continue
        if any(normalize(v) not in normalize(g.get(k,"")) for k,v in filters.items()):
            continue
        title=normalize(g["title"])
        hay=normalize(" ".join(str(g.get(k,"")) for k in ("id","title",*fields)))
        if not all(t in hay for t in terms):
            continue
        score=sum(3 if t in title else 1 for t in terms)
        results.append((score,{k:g[k] for k in ("id","title","needsReview",*fields) if k in g}))
    results.sort(key=lambda pair:(-pair[0],normalize(pair[1]["title"])))
    return [g for _,g in results[:limit]]


FIELDS = frozenset(("id", "title", "description", "age", "course", "material", "space",
                    "intensity", "type", "objectives", "groupings", "organization", "development",
                    "rules", "variants", "adaptations", "safety", "needsReview", "source",
                    "kind", "visibility"))


def public_card(game):
    return {k:v for k,v in game.items() if k in FIELDS and
            (type(v) in (str,bool,int,float) or
             isinstance(v,list) and all(isinstance(item,str) for item in v))}


from functools import lru_cache
import json


@lru_cache(maxsize=1)
def full_catalog(folder):
    def read(name):
        return json.loads((folder/name).read_text(encoding="utf-8"))
    index={g["id"]:g for g in read("games.json")}
    for name in read("catalog-read-order.json"):
        for patch in read(name):
            key=patch["id"]
            if patch["op"]=="add":
                index[key]=patch["data"]
            elif patch["op"]=="update" and key in index:
                index[key].update(patch["data"])
    return {str(k):g for k,g in index.items()}


@lru_cache(maxsize=1)
def packaged_catalog(folder):
    return {k:public_card(g) for k,g in full_catalog(folder).items()}


def current_catalog(folder, overrides):
    index=packaged_catalog(folder).copy()
    for row in overrides:
        if not row["deleted"]:
            index[row["id"]]=public_card(row["data"])
    return {k:g for k,g in index.items() if visible(g)}


class CatalogMismatch(ValueError):
    pass


def ai_catalog(payload, index):
    """Use the synchronized catalog, never client-supplied descriptions or metadata.

    The browser still computes estimated equipment counts; these are checked
    against stock in ludo_ai and rechecked against local rules before saving.
    """
    operation = payload.get("operation")
    if operation in ("read_reference", "search_games"):
        return payload
    requested = payload.get("catalog", [])
    if not isinstance(requested, list) or len(requested) > 48:
        raise CatalogMismatch("La consulta admite hasta 48 fichas. Reduce la selección.")
    structured = operation == "generate_session"
    diagram = operation == "generate_diagram"
    selected, seen = [], set()
    for supplied in requested:
        if not isinstance(supplied, dict) or type(supplied.get("id")) not in (str,int):
            raise CatalogMismatch("Referencia de juego no válida.")
        gid = str(supplied["id"])
        card = index.get(gid)
        if not card or gid in seen:
            raise CatalogMismatch("Hay fichas no sincronizadas, ocultas o repetidas. Sincroniza el catálogo y repite la consulta.")
        seen.add(gid)
        if structured and card.get("needsReview"):
            raise CatalogMismatch("Una ficha aún necesita revisión. Sincroniza y revisa la selección.")
        # Detect stale inputs that affect the client's calculation before using it.
        if structured and any(supplied.get(k) != card.get(k) for k in ("age","material","space","intensity")):
            raise CatalogMismatch("Han cambiado fichas del catálogo. Sincroniza y genera de nuevo.")
        compact = {"id":gid}
        caps = {"title":240,"description":2000 if diagram else 900,"age":120,
                "course":120,"material":220,"space":120,"intensity":120,
                "type":120,"objectives":180,"groupings":180,"organization":300,
                "rules":700 if diagram else 320,"development":700 if diagram else 240,
                "variants":180,"adaptations":180,"safety":180,"source":160}
        for field, cap in caps.items():
            value = card.get(field)
            if isinstance(value, list):
                value = "; ".join(value)
            if isinstance(value, str):
                compact[field] = value[:cap]
        if card.get("needsReview"):
            compact["needsReview"] = True
        if structured:
            compact["equipment"] = supplied.get("equipment")
            # Derive the same classifications used by the browser from stored fields.
            intensity = normalize(card.get("intensity",""))
            level = ("Baja" if re.search(r"muy\s*baja|baja|suave|ligera",intensity)
                     else "Alta" if re.search(r"muy\s*alta|alta|intensa|elevada",intensity)
                     else "Media" if re.search(r"media|moderada",intensity) else "No especificada")
            compact["intensityLevel"] = level
            rules = normalize(" ".join(str(card.get(k,"")) for k in ("description","rules","organization")))
            compact["participationRisk"] = bool(re.search(
                r"\belimin(?:a(?:do[as]?|cion|r|n)?|e[n]?)\b|\bqueda(?:n)? fuera\b|\bse sienta(?:n)?\b|\bcastigos?\b|\b(?:tien(?:e|en|es)|hay) que sentar(?:se|te)\b|\bdeb(?:e|en|es|era|eran|eras) sentar(?:se|te)\b|\b(?:queda(?:n)?|quedara(?:n)?) sentad[oa]s?\b|\b(?:pierde|perdido|perdedores?)\b.{0,60}\b(?:sale[n]? del (?:juego|camino)|se sienta[n]?)\b",rules))
            if payload.get("pedagogy") is not None and (
                    supplied.get("intensityLevel") != level or
                    supplied.get("participationRisk") != compact["participationRisk"]):
                raise CatalogMismatch("Han cambiado las reglas o la intensidad. Sincroniza y genera de nuevo.")
        selected.append(compact)
    return dict(payload, catalog=selected)


def read_operation(payload, folder, overrides):
    index=current_catalog(folder, overrides)
    action=payload["operation"]
    if action=="get":
        return index.get(payload["id"],{"error":"Juego no encontrado"})
    if action=="search":
        return search_catalog(index.values(),payload["query"],payload["filters"],payload["limit"])
    if action=="validate":
        return validate_mcp(payload["proposal"],index.values())
    raise ValueError


def validate_mcp(payload, records):
    """Keep identifier-only imports, but require complete RC45 structured plans."""
    from proposal_validation import validate_proposal
    records = [g for g in records if visible(g)]
    result = validate_proposal(payload, records)
    plans = payload["sessions"]
    if not any(s["games"] for s in plans) or any(not s["games"] for s in plans):
        raise ValueError("Faltan actividades")
    if all(isinstance(e,str) for s in plans for e in s["games"]) and all(
            "duration" not in s and "id" not in s and "unitId" not in s for s in plans) and not payload["units"]:
        result["warnings"].append("Solo se han comprobado las referencias, sin fases ni duración.")
        return result
    phases = ["Calentamiento","Parte principal","Vuelta a la calma"]
    for rows in (plans, payload["units"]):
        keys = [r.get("id") for r in rows]
        if any(not isinstance(k,str) or not k.strip() for k in keys) or len(set(keys)) != len(keys):
            raise ValueError("Se requieren identificadores únicos")
    units = {u["id"] for u in payload["units"]}
    for session in plans:
        if session.get("unitId") and session["unitId"] not in units:
            raise ValueError("Unidad no incluida")
        if len(session["games"])>100:
            raise ValueError("Demasiadas actividades")
        total, previous, seen = 0, -1, set()
        for activity in session["games"]:
            if not isinstance(activity,dict) or activity.get("phase") not in phases:
                raise ValueError("Fase incorrecta")
            rank = phases.index(activity["phase"])
            minutes = activity.get("minutes")
            if rank<previous or type(minutes) is not int or not 1<=minutes<=180:
                raise ValueError("Orden o minutos incorrectos")
            previous = rank
            total += minutes
            if str(activity["id"]) in seen:
                result["warnings"].append("Juego repetido")
            seen.add(str(activity["id"]))
        if type(session.get("duration")) is not int or session["duration"]!=total:
            raise ValueError("Duración incoherente")
    return result
