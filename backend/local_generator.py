"""Generador local determinista de representaciones (proveedor simulado).

Compone propuestas ludomundo-diagram-v1 con las primitivas universales del
motor (engine_primitives, gemelas de studio-engine/planner.js) interpretando
la ficha del juego (materiales, formación, dinámica) y validando acciones y
transportes con el contrato común (diagram_contract). No gasta cuota: es el
proveedor simulado del motor.

Si la dinámica descrita no está soportada, NO inventa la representación:
devuelve la propuesta nula y la capacidad universal que falta.
"""
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import engine_primitives as ep
import diagram_contract

# ── interpretación de la ficha (gemela de studio-engine/rules.js) ──

def _norm(text):
    text = unicodedata.normalize("NFD", str(text or ""))
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return text.lower()

_SKILLS = [
    ("hoop_cave", (r"sostien\w*\s+\w*\s*aro\s+vertical", r"cueva", r"atraves\w*\s+el\s+aro", r"agach\w*\s+y\s+atraves", r"aro\s+en\s+forma\s+vertical", r"aro[s]?\s+verticales")),
    ("giant_ball_net", (r"balon\s+gigante", r"pelota\s+gigante", r"banco\w*\s+como\s+red", r"por\s+encima\s+del\s+banco")),
    ("bounce", (r"\bbota\w*\b",)),
    ("chase", (r"persecu\w*", r"\bpillar\b", r"\bpilla\w*\b", r"atrap\w*", r"cazar", r"caza\w*mariposas", r"robar\w*\s+(el|la|los|las)", r"huye\w*")),
    # Circuito circular con objetivo central de lanzamiento: estaciones
    # (aros/conos) alrededor de un círculo, corrección alrededor y
    # lanzamiento al objeto central (cono, diana, canasta, balón sobre cono).
    ("ring_target", (r"derrib\w*", r"(cono|diana|canasta|balon|bolo)\w*\s+(situad\w*|colocad\w*|en)\w*\s*(en\s+)?el\s+centro", r"centro\s+del\s+circulo\s+.{0,40}(cono|diana|canasta|balon|bolo)", r"circulo\s+.{0,80}(cono|diana|canasta)")),
    ("air_pass", (r"pase\w*\s+(aereo|por\s+el\s+aire)", r"se\s+pasan\s+(el|un)\s+balon", r"pases?\s+de\s+balon")),
    ("relay", (r"relevo", r"por\s+turnos\s+cada\s+grupo", r"salida\s+y\s+vuelta", r"carrera\w*", r"corren\w*\s+(hasta|hacia)", r"salir\s+corriendo", r"correr\w*\s+(a|hasta|hacia)")),
]
_FORMATIONS = [
    ("circle", (r"en\s+circulo", r"formando\s+un\s+circulo", r"circulo")),
    ("pairs", (r"por\s+parejas", r"en\s+parejas")),
    ("sides", (r"dos\s+equipos", r"dos\s+campos", r"a\s+ambos\s+lados", r"campo\s+contrario")),
    ("rows", (r"en\s+fila", r"filas", r"grupos\s+en\s+filas")),
]
# Expresion corporal: imitacion, ritmo, estatuas... compor en parejas con
# gestos simetricos (sin desplazamientos inventados).
_EXPRESSION = (r"imita\w*", r"espejo", r"estatua\w*", r"ritmo", r"mimo", r"dramatiz\w*",
               r"coreograf\w*", r"expresi\w*\s+corporal", r"representaci\w*",
               r"teatro", r"canci\w*", r"bail\w*", r"hacerle\s+re\w*")

def interpret(game):
    text = _norm(" ".join(str(game.get(k, "")) for k in
                          ("description", "material", "organization", "development")))
    skill = "none"
    for sid, patterns in _SKILLS:
        if any(re.search(p, text) for p in patterns):
            skill = sid
            break
    formation = None
    for fid, patterns in _FORMATIONS:
        if any(re.search(p, text) for p in patterns):
            formation = fid
            break
    return {"skill": skill, "formation": formation}

# ── composición con las primitivas universales ──

def _wire(x, y):
    return {"x": round((x - 20) * 570 / 760 + 15, 2), "y": round((y - 20) * 330 / 440 + 15, 2)}

def _validate_actions(actions, items):
    """Acepta las acciones sin conflicto de canales (contrato común).

    Si dos acciones del mismo alumno comparten canal y se solapan, gana la
    primera en tiempo (orden estable) y la conflictiva se descarta: nunca
    se emite una secuencia que el contrato rechazaría.
    """
    per_player = {}
    for cue in actions:
        per_player.setdefault(cue["player"], []).append(cue)
    accepted = []
    for player in sorted(per_player):
        cues = sorted(per_player[player], key=lambda c: (c["from"], c["to"]))
        kept = []
        for cue in cues:
            if not any(diagram_contract.action_conflict(prev, cue) for prev in kept):
                kept.append(cue)
        accepted.extend(kept)
    return accepted

def _circle_scene(game, students, counts):
    count = max(3, min(12, students))
    points = ep.circle(cx=400, cy=240, radius=120 + 10 * (count // 6), count=count)
    items, actions = [], []
    for p in points:
        item = {"kind": "blue", **_wire(p["x"], p["y"]), "path": [], "angle": p["angle"]}
        items.append(item)
    # Resto de alumnos si hay más que posiciones del círculo: segundo anillo.
    extra = students - count
    if extra > 0:
        inner = ep.circle(cx=400, cy=240, radius=60, count=min(extra, 12))
        for p in inner[:extra]:
            items.append({"kind": "red", **_wire(p["x"], p["y"]), "path": [], "angle": p["angle"]})
    # Balón con secuencia de pases si la dinámica o el material lo justifican.
    info = interpret(game)
    text = _norm(str(game.get("material", "")) + " " + str(game.get("description", "")))
    has_ball = "balon" in text or "pelota" in text or info["skill"] in ("air_pass", "bounce", "giant_ball_net")
    if has_ball and len(items) >= 3:
        pupils = [i for i, o in enumerate(items) if o["kind"] in ("blue", "red")]
        seq, at = [], 20
        for k in range(min(3, len(pupils) - 1)):
            src, dst = pupils[k], pupils[k + 1]
            seq.append({"from": src, "to": dst, "start": at, "end": min(100, at + 16)})
            actions.append({"player": src, "action": "throw", "from": max(0, at - 5), "to": at})
            actions.append({"player": dst, "action": "catch", "from": min(99, at + 11), "to": min(100, at + 14)})
            at += 22
        if seq:
            ball = {"kind": "ball", **_wire(points[0]["x"], points[0]["y"]), "path": [], "passSequence": seq}
            items.append(ball)
    return items, actions, []

def _central_object(game, counts):
    """Disputa por número con retorno a la base, independiente del título."""
    text = _norm(" ".join(str(game.get(k, "")) for k in
                          ("description", "organization", "development", "rules")))
    if not all(re.search(pattern, text) for pattern in (
            r"\b(dos|2) equipos\b", r"\bnumer", r"\b(corr|sal)",
            r"\b(cog|recog|agarr|tom|captur)", r"\b(volv|vuelv|regres|retorn)")):
        return None
    for word, kind in (("panuelo", "scarf"), ("balon", "ball"), ("pelota", "ball"),
                       ("aro", "hoop"), ("peto", "peto")):
        if re.search(r"\b(?:coger|recoger|agarrar|tomar|capturar) (?:el|la|un|una) "
                     + word + r"\b", text) and counts.get(kind, 1) == 1:
            return kind
    return None


def _contest_scene(students, kind):
    # Dos líneas enfrentadas. Representar una ronda sin añadir al docente
    # al recuento: el objeto se recoge en el centro de la pista.
    items, actions = [], []
    scale = min(1, round(400 / (28 * ((students + 1) // 2)), 2))
    for side, size in enumerate(((students + 1) // 2, students // 2)):
        x = 96 if not side else 704
        step = min(52, 396 / max(1, size - 1))
        for i in range(size):
            y = 240 + (i - (size - 1) / 2) * step
            item = {"kind": "red" if side else "blue", **_wire(x, y), "path": [],
                    "angle": 90 if side else 270, "scale": scale}
            if i == size // 2:
                # Dos trayectos de igual longitud para el portador: el contacto
                # ocurre justo en el punto medio con ambos interpoladores.
                start, end = (14, 92) if side else (10, 90)
                item.update(start=start, end=end, path=(
                    [_wire(421, 256), _wire(152, 256)] if side else
                    [_wire(400, 240), _wire(x, y)]))
                actions.append({"player": len(items), "action": "run",
                                "from": start, "to": end})
            items.append(item)
    items.append({"kind": kind, **_wire(400, 240), "path": []})
    return items, actions, [{"item": students, "player": actions[0]["player"],
                             "from": 50, "to": 90}]


def _rows_scene(game, students, counts):
    lanes = max(1, min(4, students // 6 or 1))
    per_lane = max(1, (students + lanes - 1) // lanes)
    # Repartir el ancho y la profundidad útiles, también en clases grandes.
    spacing = min(32, 380 / max(1, per_lane - 1))
    front = max(280, round(48 + spacing * (per_lane - 1)))
    points = ep.rows(lanes=lanes, per_lane=per_lane, front=front,
                     spacing=spacing, lane_height=400 / lanes, top=40)
    items, actions, transports = [], [], []
    for lane in range(lanes):
        for j in range(per_lane):
            idx = lane * per_lane + j
            if idx >= students:
                break
            p = points[idx]
            if j == 0:
                # Corredor: espera, ida, vuelta (trayectoria temporizada).
                top = p["y"]
                path = ep.timed_path([
                    {"x": front, "y": top, "at": 0}, {"x": front, "y": top, "at": 10},
                    {"x": 680, "y": top, "at": 45}, {"x": 680, "y": top, "at": 60},
                    {"x": front, "y": top, "at": 100}])
                items.append({"kind": "red" if lane % 2 else "blue", **_wire(p["x"], p["y"]),
                              "path": [_wire(pt["x"], pt["y"]) | ({"at": pt["at"]} if "at" in pt else {}) for pt in path],
                              "start": 0, "end": 100})
                actions.append({"player": idx, "action": "run", "from": 10, "to": 45})
                actions.append({"player": idx, "action": "run", "from": 60, "to": 100})
            else:
                items.append({"kind": "red" if lane % 2 else "blue", **_wire(p["x"], p["y"]), "path": [], "angle": 270})
    # Cono de referencia al final de cada calle (recogida/vuelta).
    for lane in range(min(lanes, counts.get("cone", lanes))):
        top = points[lane * per_lane]["y"]
        items.append({"kind": "cone", **_wire(600, top + 32), "path": [], "angle": 0})
    return items, actions, transports

def _pairs_scene(game, students, counts):
    count = max(1, students // 2)
    points = ep.pairs(count=min(count, 6))
    items, actions = [], []
    for k, p in enumerate(points[:students]):
        items.append({"kind": "blue" if k % 2 == 0 else "red", **_wire(p["x"], p["y"]),
                      "path": [], "angle": p["angle"]})
    # Gestos simétricos alternos en parejas enfrentadas.
    for pair in range(min(count, 6)):
        a, b = 2 * pair, 2 * pair + 1
        if b >= len(items):
            break
        actions.append({"player": a, "action": "reach_right", "from": 20, "to": 40})
        actions.append({"player": b, "action": "reach_left", "from": 20, "to": 40})
        actions.append({"player": a, "action": "reach_left", "from": 55, "to": 75})
        actions.append({"player": b, "action": "reach_right", "from": 55, "to": 75})
    return items, actions, []

def _sides_scene(game, students, counts):
    count = students
    points = ep.sides(count=count, x_left=285, x_right=515, y0=240, spread=330, depth=max(1,(count+19)//20))
    items, actions = [], []
    lefts, rights = [], []
    for k, p in enumerate(points[:count]):
        kind = "blue" if p["side"] < 0 else "red"
        item = {"kind": kind, **_wire(p["x"], p["y"]), "path": [], "angle": 90 if p["side"] < 0 else 270}
        items.append(item)
        (lefts if p["side"] < 0 else rights).append(item)
    # Red de bancos alineados (barrera del planner).
    for b in ep.barrier(kind="bench", cx=400, cy=240, count=3):
        items.append({"kind": "bench", **_wire(b["x"], b["y"]), "path": [], "angle": b["angle"]})
    # Balón con pases cruzados si el material lo justifica.
    text = _norm(str(game.get("material", "")) + " " + str(game.get("description", "")))
    if ("balon" in text or "pelota" in text) and lefts and rights:
        seq, actions2, at = [], [], 20
        pairs = list(zip(lefts, rights))[:3]
        for src, dst in pairs:
            si, di = items.index(src), items.index(dst)
            seq.append({"from": si, "to": di, "start": at, "end": min(100, at + 16)})
            actions2.append({"player": si, "action": "throw", "from": max(0, at - 5), "to": at})
            actions2.append({"player": di, "action": "catch", "from": min(99, at + 11), "to": min(100, at + 14)})
            at += 22
        if seq:
            items.append({"kind": "ball", **_wire(250, 240), "path": [], "passSequence": seq})
            actions.extend(actions2)
    return items, actions, []

def _chase_scene(game, students, counts):
    """Simula una ronda de persecución con roles fijos."""
    items, actions = [{"kind":"blue","path":[]} for _ in range(students)], []
    text = _norm(" ".join(str(game.get(k) or "") for k in
                           ("description","rules","organization","development")))
    nums = {"un":1,"una":1,"dos":2,"tres":3,"cuatro":4,"cinco":5,"seis":6}
    matches = re.findall(r"\b(\d+|un|una|dos|tres|cuatro|cinco|seis)\s+(?:perseguidor(?:es|as|a)?|cazador(?:es|as|a)?)\b", text)
    values = {int(x) if x.isdigit() else nums[x] for x in matches}
    full = re.search(r"\b(?:el resto|los demas|las demas)\s+(?:huye[n]?|escapa[n]?)\b", text)
    chasers = min(max(2, students // 4), students // 2)
    if values:
        if len(values) != 1 or not 0 < min(values) < students:
            return [], [], []
        chasers = min(values)
    leaders = {k * (students // chasers) for k in range(chasers)}
    runners = set(range(students)) - leaders if full or values else {i+1 for i in leaders}
    # Una ronda simulada, sin cambios de rol ni capturas inventadas.
    from math import hypot, sin, cos, tau
    if students < 2:
        return [], [], []
    active = sorted(leaders | runners)
    pos = [(300+238*cos(tau*i/students),180+136*sin(tau*i/students)) for i in range(students)]
    velocity = [(0.,0.)]*students
    targets = {}
    for i,(x,y) in enumerate(pos):
        items[i].update(x=round(x,2), y=round(y,2))
        items[i].pop("angle",None)
        if i in active:
            items[i].update(kind="red" if i in leaders else "blue",start=5,end=95)
            actions.append(dict(player=i,action="chase" if i in leaders else "evade",**{"from":5,"to":95}))
    def unit(dx,dy):
        d=max(.001,hypot(dx,dy))
        return dx/d,dy/d
    for step in range(22):
        nxt=pos.copy()
        for i in active:
            x,y=pos[i]
            vx,vy=velocity[i]
            candidates=runners if i in leaders else leaders
            def score(j):
                d=hypot(pos[j][0]-x,pos[j][1]-y)
                return (d*(.8 if targets.get(i)==j else 1),j)
            j=min(candidates,key=score)
            targets[i]=j
            dx,dy=pos[j][0]-x,pos[j][1]-y
            d=hypot(dx,dy)
            if i in leaders:
                u,v=unit(dx+velocity[j][0]*.7,dy+velocity[j][1]*.7)
                speed=min(16,max(2,(d-12)*.7))
            else:
                u,v=unit(-dx,-dy)
                bend=(1 if i%2 else -1)*(.6+.42*sin(step*.45+i))
                u,v=unit(u-bend*v,v+bend*u)
                speed=12 if d<125 else 8
            u+=max(0,83-x)/26-max(0,x-517)/26
            v+=max(0,82-y)/26-max(0,y-278)/26
            for k,(a,b) in enumerate(pos):
                if i==k: continue
                gap=hypot(x-a,y-b)
                if gap<26:
                    rx,ry=unit(x-a,y-b)
                    u+=rx*(26-gap)/8
                    v+=ry*(26-gap)/8
            u,v=unit(u,v)
            vx,vy=.45*vx+.55*speed*u,.45*vy+.55*speed*v
            a,b=max(26,min(574,x+vx)),max(26,min(334,y+vy))
            nxt[i]=(a,b)
            items[i]["path"].append(dict(x=round(a,2),y=round(b,2)))
        velocity=[(a-x,b-y) for (a,b),(x,y) in zip(nxt,pos)]
        pos=nxt
    return items, actions, []


def _ring_target_scene(game, students, counts):
    """Circuito circular con objetivo central: estaciones alrededor de un
    círculo (p. ej. aros con un balón dentro), alumnos que corren alrededor,
    se detienen, recogen el balón de la estación más cercana y lo lanzan al
    objetivo del centro (cono, diana, canasta...). Composición universal de
    los juegos de precisión con objetivo central (derribar el cono, la
    diana central, el bolo...)."""
    import math
    text = _norm(" ".join(str(game.get(k, "")) for k in ("description", "material")))
    count = max(4, min(12, students))
    stations = ep.circle(cx=400, cy=240, radius=170, count=count)
    items, actions, transports = [], [], []
    # Objetivo central: el material mencionado (cono por defecto).
    target_kind = "cono"
    for kind in ("diana", "canasta", "bolo"):
        if kind in text:
            target_kind = "diana" if kind == "diana" else ("canasta" if kind == "canasta" else "cono")
            break
    items.append({"kind": target_kind, **_wire(400, 240), "path": [], "angle": 0})
    target_index = 0
    # Estaciones: aro + balón dentro de cada una.
    station_pairs = []
    for p in stations:
        aro = {"kind": "aro", **_wire(p["x"], p["y"]), "path": []}
        ball = {"kind": "ball", **_wire(p["x"], p["y"])}
        items.append(aro)
        items.append(ball)
        station_pairs.append((p, aro, ball))
    # ══ Simulación de la dinámica completa (capacidades universales) ══
    # 1) Vuelta completa alrededor del círculo a radio constante (la carrera
    #    nunca corta el centro), cada alumno con un pequeño desfase natural.
    # 2) Parada junto a su estación, recogida del balón de su aro (el balón
    #    pasa a sus manos: ventana held) y lanzamiento desde el EXTERIOR.
    # 3) Si nadie derriba (ronda 1 falla: caídas a 0,85-1,35 m del objetivo),
    #    cada alumno BUSCA la pelota disponible más cercana (reparto biyectivo:
    #    nadie recoje la misma), la recoge, regresa al exterior y lanza de
    #    nuevo (segmento 2 del mismo material: shotSequence).
    # 4) El primer impacto a menos de SHOT_HIT_RADIUS derriba el objetivo y
    #    el juego TERMINA de inmediato (el ganador celebra; el resto para).
    n_pupils = min(students, count)
    run_radius = 205
    # Desfase natural por alumno (pequeño): personaliza elTiming sin romper
    # la coherencia entre camino, acciones y segmentos del balón.
    stg = [round(i * 0.2, 1) for i in range(n_pupils)]
    to_board = lambda dx_m, dz_m: (400 + dx_m / 0.0246, 240 - dz_m / 0.0246)
    # Caída determinista de la ronda 1 (fallo: lejos del objetivo).
    def landing1(i):
        import math as _m
        ang = i * 2.399963
        d = 0.85 + ((i * 37) % 40) / 100 * 0.5
        return (d * _m.cos(ang), d * _m.sin(ang))
    # Reclamación: cada alumno toma la pelota disponible más cercana (greedy
    # determinista; reparto biyectivo, nadie repite pelota).
    claims = {}
    taken = set()
    for i in range(n_pupils):
        theta_i = 2 * math.pi * i / count - math.pi / 2
        sx, sy = 400 + run_radius * math.cos(theta_i), 240 + run_radius * math.sin(theta_i)
        best, best_d = None, None
        for j in range(n_pupils):
            if j in taken:
                continue
            l1 = landing1(j)
            bx, by = to_board(l1[0], l1[1])
            d = (bx - sx) ** 2 + (by - sy) ** 2
            if best_d is None or d < best_d:
                best, best_d = j, d
        if best is None:
            best = i % n_pupils
        claims[i] = best
        taken.add(best)
    winner = 0  # el alumno 0 derriba en la ronda 2 (determinista)
    round2_by_ball = {}
    for i in range(n_pupils):
        theta = 2 * math.pi * i / count - math.pi / 2
        stop = (400 + run_radius * math.cos(theta), 240 + run_radius * math.sin(theta))
        # Vuelta completa: arco de 360° muestreado en 12 puntos.
        arc = []
        steps = 12
        for j in range(1, steps + 1):
            a = theta + 2 * math.pi * j / steps
            arc.append({"x": 400 + run_radius * math.cos(a),
                        "y": 240 + run_radius * math.sin(a),
                        "at": 3 + stg[i] + (35 + stg[i] - (3 + stg[i])) * j / steps})
        # El último punto del arco ES la parada junto a su estación (vuelta
        # completa: termina donde empezó).
        ball_claim = claims[i]
        l1 = landing1(ball_claim)
        seek = to_board(l1[0], l1[1])
        outside = stop  # lanza desde el exterior, junto a su estación
        path = ep.timed_path([
            *arc,
            {"x": stop[0], "y": stop[1], "at": 75 + stg[i]},          # espera tras lanzar
            {"x": seek[0], "y": seek[1], "at": 84 + stg[i]},          # busca su pelota
            {"x": seek[0], "y": seek[1], "at": 88 + stg[i]},          # la recoge
            {"x": outside[0], "y": outside[1], "at": 93 + stg[i]},    # regresa al exterior
        ])
        items.append({"kind": "blue" if i % 2 == 0 else "red",
                      **_wire(stop[0], stop[1]),
                      "path": [_wire(pt["x"], pt["y"]) | {"at": int(pt["at"])} for pt in path],
                      "start": 0, "end": 100})
        pupil_index = len(items) - 1
        # Acciones: correr → recoger → lanzar (r1) → buscar → recoger →
        # regresar fuera → lanzar (r2); el ganador celebra el derribe.
        actions.extend([
            {"player": pupil_index, "action": "run", "from": int(3 + stg[i]), "to": int(35 + stg[i])},
            {"player": pupil_index, "action": "pick", "from": int(44 + stg[i]), "to": int(51 + stg[i])},
            {"player": pupil_index, "action": "throw", "from": int(56 + stg[i]), "to": int(62 + stg[i])},
            {"player": pupil_index, "action": "run", "from": int(75 + stg[i]), "to": int(84 + stg[i])},
            {"player": pupil_index, "action": "pick", "from": int(84 + stg[i]), "to": int(87 + stg[i])},
            {"player": pupil_index, "action": "run", "from": int(88 + stg[i]), "to": int(92 + stg[i])},
            {"player": pupil_index, "action": "throw", "from": int(92 + stg[i]), "to": int(96 + stg[i])},
        ])
        if i == winner:
            actions.append({"player": pupil_index, "action": "arms", "from": 97, "to": 100})
        # Su estación: segmento 1 del balón (vuelo desde el exterior, fallo).
        ball = station_pairs[i][2]
        ball.pop("shotLink", None)
        ball.pop("path", None)
        ball["shotSequence"] = [{
            "from": pupil_index, "goal": target_index, "style": "throw",
            "heldFrom": int(45 + stg[i]), "heldTo": int(55 + stg[i]),
            "start": int(58 + stg[i]), "end": int(68 + stg[i]),
            "landing": [round(l1[0], 3), round(l1[1], 3)],
        }]
        # Segmento 2 (ronda 2): la pelota que reclamó la lanza ESTE alumno
        # desde el exterior; el ganador derriba (caída a 0,12 m del objetivo).
        is_hit = (i == winner)
        ang2 = ball_claim * 1.7 + 0.9
        d2 = 0.12 if is_hit else 0.75 + ((ball_claim * 53) % 50) / 100 * 0.55
        round2_by_ball[ball_claim] = {
            "from": pupil_index,
            "goal": target_index, "style": "throw",
            "heldFrom": int(86 + stg[i]), "heldTo": int(91 + stg[i]),
            "start": int(93 + stg[i]), "end": int(97 + stg[i]),
            "landing": [round(d2 * math.cos(ang2), 3), round(d2 * math.sin(ang2), 3)],
        }
    # Ronda 2: adjuntar cada segmento a su pelota reclamada (orden por
    # índice de pelota; el orden cronológico real lo imponen los tiempos).
    for ball_index in sorted(round2_by_ball):
        station_pairs[ball_index][2].setdefault("shotSequence", []).append(round2_by_ball[ball_index])
    # Alumnos adicionales esperando su turno (estáticos, mirando al centro),
    # en un radio acotado dentro de la pista (la pizarra llega hasta y=460).
    def _clamp(x, y):
        return min(760, max(20, x)), min(440, max(30, y))
    for j in range(n_pupils, students):
        ang = 2 * math.pi * (j % count) / count - math.pi / 2 + .35
        px, py = _clamp(400 + 210 * math.cos(ang), 240 + 200 * math.sin(ang))
        items.append({"kind": "blue" if j % 2 == 0 else "red", **_wire(px, py),
                      "path": [], "angle": int((math.degrees(math.atan2(240 - py, 400 - px)) % 360))})
    return items, actions, transports


_COMPOSERS = {
    "circle": _circle_scene,
    "rows": _rows_scene,
    "pairs": _pairs_scene,
    "sides": _sides_scene,
    "chase": _chase_scene,
    "ring_target": _ring_target_scene,
}

# ── recuperación de capacidades ya desarrolladas (plantillas de vídeo) ──
# Las dinámicas específicas (bote, aros verticales, red de balón gigante,
# pases) ya existen como plantillas deterministas de LUDO Vídeo IA
# (video_ai). El generador local las REUTILIZA (sin duplicar lógica):
# compone la escena y la convierte al formato del contrato común; la
# coordinación la completa el reparador universal de ludo_ai.

_WIRE_KINDS = {"alumno": "blue", "balon": "ball", "aro": "hoop", "cono": "cone",
               "chino": "disc", "pica": "stick", "cuerda": "rope", "banco": "bench",
               "colchoneta": "mat", "raqueta": "racket", "porteria": "goal",
               "panuelo": "scarf", "peto": "peto"}

def _video_scene_proposal(game, students, info):
    import video_ai
    lanes = max(1, min(3, students // 4 or 1))
    skill = info["skill"]
    if skill in ("bounce", "dribble"):
        plan = {"layout": "rows", "movement": "relay", "lanes": lanes,
                "skill": skill, "materials": {"ball": lanes}}
    elif skill == "hoop_cave":
        lanes = max(1, min(2, students // 3 or 1))
        while students < 3 * lanes and lanes > 1:
            lanes -= 1
        plan = {"layout": "rows", "movement": "relay", "lanes": lanes,
                "skill": "hoop_cave", "materials": {"hoop": 2 * lanes}}
    elif skill == "hoop_spin":
        plan = {"layout": "rows", "movement": "slalom", "lanes": lanes,
                "skill": "hoop_spin", "materials": {"hoop": lanes}}
    elif skill == "giant_ball_net":
        plan = {"layout": "rows", "movement": "relay", "lanes": 1,
                "skill": "giant_ball_net", "materials": {"bench": 3, "ball": 1}}
    elif skill == "air_pass":
        plan = {"layout": "rows", "movement": "pass", "lanes": 1,
                "skill": "air_pass", "materials": {"ball": 1}}
    else:
        return None
    clean = video_ai.clean_plan(plan, students)
    scene_fn = {
        "hoop_cave": video_ai.hoop_cave_scene,
        "hoop_cave_relay": video_ai.hoop_cave_relay_scene,
        "giant_ball_net": video_ai.giant_ball_net_scene,
    }.get(clean["skill"], video_ai.circuit_scene)
    objects = scene_fn(clean, students)
    items, index_by_id = [], {}
    for o in objects:
        kind = _WIRE_KINDS.get(o["kind"], o["kind"])
        item = {"kind": kind, **_wire(o["x"], o["y"])}
        path = [_wire(p["x"], p["y"]) for p in (o.get("path") or [])]
        item["path"] = path
        if "start" in o:
            item["start"], item["end"] = o["start"], o["end"]
        for key in ("angle", "scale", "color"):
            if key in o:
                item[key] = o[key]
        if o.get("passSequence"):
            item["passSequence"] = o["passSequence"]
        index_by_id[o["id"]] = len(items)
        items.append(item)
    actions, transports = [], []
    for o in objects:
        index = index_by_id[o["id"]]
        for cue in o.get("motionCues") or []:
            actions.append({"player": index, "action": cue["action"],
                            "from": cue["from"], "to": cue["to"]})
        for cue in o.get("carryCues") or []:
            transports.append({"item": index, "player": index_by_id[cue["player"]],
                               "from": cue["from"], "to": cue["to"]})
    return items, actions, transports

# Acciones necesarias por dinámica (gemela de SKILL_ACTIONS de fidelity.js).
_SKILL_ACTIONS = {
    "hoop_cave": ("hold_hoop_vertical", "pass_through_hoop"),
    "giant_ball_net": ("throw", "catch"),
    "bounce": ("bounce",),
    "air_pass": ("throw", "catch"),
}

def _goal_passes(students, counts):
    # Primer ataque. El color de cada equipo representa el peto.
    items = []
    for i in range(students):
        col, row = divmod(i//2, 8)
        x = 340-65*col if i%2==0 else 460+65*col
        y = 240+(row-(min(8,(students+1-i%2)//2-8*col)-1)/2)*44
        items.append(dict(kind="red" if i%2 else "blue", **_wire(x,y),path=[]))
    for x,angle in [(48,90),(752,270)]:
        items.append(dict(kind="goal", **_wire(x,240),path=[],angle=angle))
    for i in range(counts.get("peto",0)):
        items.append(dict(kind="peto", **_wire(60+23*(i%30),30+420*(i//30)),path=[]))
    seq, actions = [], []
    middle = 2*(min(8,(students+1)//2)//2)
    last = 2*(min(8,(students+1)//2)-1)
    for a,b,t in [(middle,0,15),(0,last,43),(last,middle,71)]:
        seq.append({"from":a,"to":b,"start":t,"end":t+16})
        actions.extend([{"player":a,"action":"throw","from":t-5,"to":t},
                        {"player":b,"action":"catch","from":t+12,"to":t+17}])
    items.append(dict(kind="ball",x=items[middle]["x"],y=items[middle]["y"],path=[],passSequence=seq))
    return items, actions, []

def generate_diagram(game, students, counts=None):
    """Propuesta determinista desde la ficha. Devuelve {proposal, gaps}.

    gaps: capacidades universales no soportadas (nunca representaciones
    inventadas). El compositor actual cubre formaciones, trayectorias
    temporizadas, pases y gestos simétricos; dinámicas específicas como
    aros verticales o balón gigante requieren capacidades adicionales que
    se informan aquí.
    """
    counts = counts or {}
    if not isinstance(game, dict) or not str(game.get("id", "")).strip():
        return {"proposal": None, "gaps": [{"kind": "game", "message": "Falta la ficha del juego."}]}
    info = interpret(game)
    gaps = []
    # Dinámicas con plantilla determinista ya desarrollada (video_ai):
    # se reutilizan sin duplicar y pasan por el contrato común.
    recovered = _video_scene_proposal(game, students, info)
    if recovered is not None:
        items, actions, transports = recovered
        if items:
            actions = _validate_actions(actions, items)
            proposal = {"format": "ludomundo-diagram-v1", "gameId": str(game["id"]),
                        "items": items, "actions": actions, "transports": transports}
            return {"proposal": proposal, "gaps": gaps}
    # El relevo implica carreras por turnos: filas por equipo, aunque la
    # ficha mencione equipos o campos (regla universal de composicion).
    if info["skill"] == "relay":
        formation = "rows"
    elif info["skill"] == "chase":
        formation = "chase"
    elif info["skill"] == "ring_target":
        formation = "ring_target"
    else:
        formation = info["formation"]
    # El contenido motriz de expresion corporal (imitacion, ritmo, gestos)
    # manda sobre la formacion detectada: se compone en parejas con gestos
    # simetricos, sin desplazamientos inventados (representacion ilustrativa
    # y editable, como todas).
    text = " ".join(str(game.get(k, "")) for k in
                    ("description", "organization", "development"))
    if info["skill"] == "none" and any(re.search(p, _norm(text)) for p in _EXPRESSION):
        formation = "pairs"
    elif formation is None:
        formation = "circle"
    composer = _COMPOSERS.get(formation, _circle_scene)
    target = _central_object(game, counts)
    if (students >= 6 and counts.get("goal")==2 and counts.get("ball")==1
            and re.search(r"\b(?:3|tres) pases (?:con las manos |manuales )?antes de (?:tirar|lanzar|rematar)\b", _norm(text))
            and not re.search(r"\b(?:no|sin|pies?|futbol)\b", _norm(game.get("description","")))):
        items, actions, transports = _goal_passes(students, counts)
    elif target and 2 <= students <= 60:
        items, actions, transports = _contest_scene(students, target)
    else:
        items, actions, transports = composer(game, max(1, min(60, students)), counts)
    if not items:
        return {"proposal": None, "gaps": [{"kind": "composition", "message": "No se pudo componer la escena."}]}
    actions = _validate_actions(actions, items)
    proposal = {"format": "ludomundo-diagram-v1", "gameId": str(game["id"]),
                "items": items, "actions": actions, "transports": transports}
    return {"proposal": proposal, "gaps": gaps}
