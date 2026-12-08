def validate_proposal(payload, records):
    if not isinstance(payload,dict) or payload.get("format")!="ludomundo-chat-import-v1":
        raise ValueError("Formato no reconocido")
    sessions,units=payload.get("sessions"),payload.get("units")
    if not isinstance(sessions,list) or not isinstance(units,list) or len(sessions)>500 or len(units)>200:
        raise ValueError("Listas o límites no válidos")
    ids={str(g["id"]) for g in records if isinstance(g,dict) and g.get("id") is not None}
    review_ids={str(g["id"]) for g in records if isinstance(g,dict) and g.get("id") is not None and g.get("needsReview") is True}
    unit_ids=set()
    for u in units:
        if not isinstance(u,dict) or not isinstance(u.get("name"),str) or not u["name"].strip():
            raise ValueError("Unidad sin nombre")
        if u.get("id"):
            if not isinstance(u["id"],str) or u["id"] in unit_ids:
                raise ValueError("Identificador de unidad no válido o repetido")
            unit_ids.add(u["id"])
    warnings=[]
    for s in sessions:
        if not isinstance(s,dict) or not isinstance(s.get("name"),str) or not s["name"].strip() or not isinstance(s.get("games"),list):
            raise ValueError("Sesión no válida")
        if s.get("unitId") and s["unitId"] not in unit_ids:
            warnings.append("Unidad externa no comprobada: "+str(s["unitId"]))
        if not s["games"]:
            warnings.append("Sesión sin juegos: "+s["name"])
        for entry in s["games"]:
            gid=entry if isinstance(entry,str) else entry.get("id") if isinstance(entry,dict) else None
            if type(gid) not in (str,int) or str(gid) not in ids:
                raise ValueError("Juego desconocido en "+s["name"]+": "+str(gid))
            if str(gid) in review_ids:
                warnings.append("Juego pendiente de revisión: "+str(gid))
    return {"valid":True,"sessions":len(sessions),"units":len(units),"warnings":warnings,"proposal":payload,"saved":False}
