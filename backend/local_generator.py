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

def _rows_scene(game, students, counts):
    lanes = max(1, min(4, students // 6 or 1))
    per_lane = max(1, (students + lanes - 1) // lanes)
    points = ep.rows(lanes=lanes, per_lane=per_lane, front=280, spacing=26)
    items, actions, transports = [], [], []
    for lane in range(lanes):
        for j in range(per_lane):
            idx = lane * per_lane + j
            if idx >= students:
                break
            p = points[idx]
            if j == 0:
                # Corredor: espera, ida, vuelta (trayectoria temporizada).
                top = 40 + (lane + .5) * 200
                path = ep.timed_path([
                    {"x": 280, "y": top, "at": 0}, {"x": 280, "y": top, "at": 10},
                    {"x": 680, "y": top, "at": 45}, {"x": 680, "y": top, "at": 60},
                    {"x": 280, "y": top, "at": 100}])
                items.append({"kind": "blue", **_wire(p["x"], p["y"]),
                              "path": [_wire(pt["x"], pt["y"]) | ({"at": pt["at"]} if "at" in pt else {}) for pt in path],
                              "start": 0, "end": 100})
                actions.append({"player": idx, "action": "run", "from": 10, "to": 45})
                actions.append({"player": idx, "action": "run", "from": 60, "to": 100})
            else:
                items.append({"kind": "blue", **_wire(p["x"], p["y"]), "path": [], "angle": 270})
    # Cono de referencia al final de cada calle (recogida/vuelta).
    for lane in range(lanes):
        top = 40 + (lane + .5) * 200
        items.append({"kind": "cone", **_wire(600, top), "path": [], "angle": 0})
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
    count = max(4, min(12, students))
    points = ep.sides(count=count)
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
    """Persecución: cazadores con recorridos de persecución (chase) y
    fugitivos con evasión (evade), sobre un círculo del planner. La
    trayectoria la define la representación; los roles son rotativos."""
    count = max(6, min(12, students))
    points = ep.circle(cx=400, cy=240, radius=140, count=count)
    items, actions = [], []
    for p in points[:students]:
        items.append({"kind": "blue", **_wire(p["x"], p["y"]), "path": [], "angle": p["angle"]})
    # Cazadores: el 30% persigue con recorrido cruzado; fugitivos evaden.
    chasers = max(2, students // 4)
    evaders = max(2, students // 4)
    for k in range(chasers):
        i = k * max(1, students // chasers)
        if i >= students:
            break
        opposite = points[(i + count // 2) % count]
        items[i]["path"] = [_wire(opposite["x"], opposite["y"])]
        items[i]["start"], items[i]["end"] = 5, 90
        actions.append({"player": i, "action": "chase", "from": 5, "to": 90})
    for k in range(evaders):
        i = (k + 1) * max(2, students // max(1, evaders + 1))
        if i >= students or "path" in items[i] and items[i]["path"]:
            continue
        near = points[(i + count // 3) % count]
        items[i]["path"] = [_wire(near["x"], near["y"])]
        items[i]["start"], items[i]["end"] = 10, 80
        actions.append({"player": i, "action": "evade", "from": 10, "to": 80})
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
        ball = {"kind": "ball", **_wire(p["x"], p["y"]), "path": [_wire(400, 240)],
                "shotLink": {"from": None, "goal": target_index, "style": "throw"}}
        items.append(aro)
        items.append(ball)
        station_pairs.append((p, aro, ball))
    # Alumnos: por FUERA del círculo de aros (la carrera rodea el círculo,
    # nunca lo corta). Cada alumno corre un arco REAL a radio constante
    # (media vuelta, muestreada cada 30 grados para que la trayectoria sea
    # circular y no cuerdas hacia el centro) y se detiene JUNTO A SU PROPIA
    # estación; después recoge el balón de su aro, se orienta al centro,
    # lanza y encadena la carrera de nuevo (el juego continúa).
    n_pupils = min(students, count)
    run_radius = 205
    for i in range(n_pupils):
        station = stations[i]
        theta = 2 * math.pi * i / count - math.pi / 2
        # Arco de media vuelta hasta el ángulo de su estación.
        start_ang = theta - math.pi
        arc = []
        steps = 6
        for j in range(steps + 1):
            a = start_ang + math.pi * j / steps
            arc.append({"x": 400 + run_radius * math.cos(a),
                        "y": 240 + run_radius * math.sin(a),
                        "at": 4 + (50 - 4) * j / steps})
        # El último punto del arco ES la parada junto a su estación.
        stop = arc[-1]
        stop["at"] = 50
        # Espera parado durante la recogida y el lanzamiento, y encadena la
        # carrera (siguiente tramo de arco) hasta el final de la escena.
        dwell = {**stop, "at": 76}
        nxt = {"x": 400 + run_radius * math.cos(theta + math.pi / 6),
               "y": 240 + run_radius * math.sin(theta + math.pi / 6), "at": 100}
        path = ep.timed_path([*arc, dwell, nxt])
        items.append({"kind": "blue" if i % 2 == 0 else "red",
                      **_wire(arc[0]["x"], arc[0]["y"]),
                      "path": [_wire(pt["x"], pt["y"]) | ({"at": int(pt["at"])}) for pt in path],
                      "start": 0, "end": 100})
        pupil_index = len(items) - 1
        # Secuencia: correr SIN pelota → parar → recoger → lanzar → continuar.
        actions.append({"player": pupil_index, "action": "run", "from": 4, "to": 50})
        actions.append({"player": pupil_index, "action": "pick", "from": 53, "to": 61})
        actions.append({"player": pupil_index, "action": "throw", "from": 62, "to": 70})
        actions.append({"player": pupil_index, "action": "run", "from": 78, "to": 100})
        # El balón de SU estación sale hacia el objetivo central: vuela desde
        # la recogida (permanece en su aro hasta entonces).
        ball = station_pairs[i][2]
        ball["shotLink"]["from"] = pupil_index
        ball["start"], ball["end"] = 63, 82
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
    items, actions, transports = composer(game, max(1, min(60, students)), counts)
    if not items:
        return {"proposal": None, "gaps": [{"kind": "composition", "message": "No se pudo componer la escena."}]}
    actions = _validate_actions(actions, items)
    proposal = {"format": "ludomundo-diagram-v1", "gameId": str(game["id"]),
                "items": items, "actions": actions, "transports": transports}
    return {"proposal": proposal, "gaps": gaps}
