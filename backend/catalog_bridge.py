"""Read-only search over supplied catalog records; no network or database writes."""
import unicodedata
import re

def normalize(value):
    return "".join(c for c in unicodedata.normalize("NFD",str(value).lower()) if unicodedata.category(c)!="Mn")

def search_catalog(records, query="", filters=None, limit=20):
    if not isinstance(query,str) or len(query)>300:
        raise ValueError("Consulta no válida")
    if type(limit) is not int or not 1<=limit<=50:
        raise ValueError("Límite no válido")
    filters=filters or {}
    fields=("age","material","space","intensity","type","source")
    if not isinstance(filters,dict) or any(k not in fields or not isinstance(v,str) or len(v)>200 for k,v in filters.items()):
        raise ValueError("Filtros no válidos")
    terms=re.findall(r"\w+",normalize(query))
    results=[]
    for g in records:
        if not isinstance(g,dict) or not g.get("id") or not g.get("title"):
            continue
        if g.get("visibility") in ("review","reference") or g.get("kind") in ("page-review","fragment-review"):
            continue
        if any(normalize(v) not in normalize(g.get(k,"")) for k,v in filters.items()):
            continue
        title=normalize(g["title"])
        hay=normalize(" ".join(str(g.get(k,"")) for k in ("title","description",*fields)))
        if not all(t in hay for t in terms):
            continue
        score=sum(3 if t in title else 1 for t in terms)
        results.append((score,{k:g[k] for k in ("id","title","description","needsReview",*fields) if k in g}))
    results.sort(key=lambda pair:(-pair[0],normalize(pair[1]["title"])))
    return [g for _,g in results[:limit]]
