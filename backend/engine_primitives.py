"""Primitivas universales del motor LUDO Engine (gemelas de studio-engine/planner.js).

Formaciones, distribución espacial y planificación temporal. La equivalencia
Python ⇄ JavaScript se verifica con fixtures dorados (tests/test_engine_primitives.py
generados por tests/engine/primitive-fixtures.cjs desde el planner real del
navegador/Node). Coordenadas de pizarra 800×480.
"""
import math


def _r2(value):
    return round(value * 100) / 100.0


def circle(cx=400, cy=240, radius=140, count=8, facing="center"):
    """Círculo: posiciones equi-angulares orientadas al centro (o hacia fuera)."""
    points = []
    for k in range(count):
        t = k * 2 * math.pi / count - math.pi / 2
        x = cx + radius * math.cos(t)
        y = cy + radius * math.sin(t)
        if facing == "center":
            angle = (math.atan2(cx - x, cy - y) * 180 / math.pi + 360) % 360
        else:
            angle = (math.atan2(x - cx, y - cy) * 180 / math.pi + 360) % 360
        points.append({"x": _r2(x), "y": _r2(y), "angle": _r2(angle)})
    return points


def rows(lanes=2, per_lane=12, front=290, spacing=24, lane_height=200, top=40):
    """Filas individuales: n calles de alumnos en columna, corredor en cabeza."""
    out = []
    for i in range(lanes):
        y = top + (i + .5) * lane_height
        for j in range(per_lane):
            out.append({"x": _r2(front - spacing * j), "y": _r2(y),
                        "angle": None if j == 0 else 270})
    return out


def pairs(count=4, x0=200, y0=60, gap_x=60, dx=90, dy=110):
    """Parejas enfrentadas (imitación, diálogos, pases cortos)."""
    out = []
    for k in range(count):
        x = x0 + (k % 2) * dx
        y = y0 + (k // 2) * dy
        out.append({"x": _r2(x), "y": _r2(y), "angle": 90})
        out.append({"x": _r2(x + gap_x), "y": _r2(y), "angle": 270})
    return out


def sides(count=6, x_left=130, x_right=470, y0=140, spread=100, back=55, depth=2):
    """Equipos en dos campos enfrentados (red, relevos cruzados)."""
    out = []
    half = math.ceil(count / 2)

    def place(x0, side):
        per_row = math.ceil(half / depth) if half else 0
        for d in range(depth):
            for c in range(per_row):
                if sum(1 for o in out if o.get("side") == side) >= half:
                    break
                step = (spread / (per_row - 1)) if per_row > 1 else 0
                out.append({"x": _r2(x0 + side * back * d),
                            "y": _r2(y0 - spread / 2 + c * step), "side": side})
    place(x_left, -1)
    place(x_right, 1)
    return out


def barrier(kind=None, cx=None, cy=None, count=3, axis="y", piece_length=118, gap=0):
    """Barrera alineada: n piezas longitudinales formando una línea continua."""
    total = count * piece_length + (count - 1) * gap
    step = total / count
    out = []
    for i in range(count):
        along = cy - total / 2 + step * (i + .5)
        if axis == "y":
            out.append({"kind": kind, "x": _r2(cx), "y": _r2(along), "angle": 90})
        else:
            out.append({"kind": kind, "x": _r2(cx - total / 2 + step * (i + .5)),
                        "y": _r2(cy), "angle": 0})
    return out


def timed_path(anchors):
    """Trayectoria temporizada: anclas con instante («at», % 0-100)."""
    if not anchors:
        return []
    out = []
    for a in anchors:
        point = {"x": _r2(a["x"]), "y": _r2(a["y"])}
        if a.get("at") is not None:
            point["at"] = a["at"]
        out.append(point)
    return out


def _segment_length(points, i, j):
    total = 0.0
    for k in range(i, j):
        total += math.hypot(points[k + 1]["x"] - points[k]["x"],
                            points[k + 1]["y"] - points[k]["y"])
    return total


def _walk(points, i, j, distance):
    acc = 0.0
    for k in range(i, j):
        length = math.hypot(points[k + 1]["x"] - points[k]["x"],
                            points[k + 1]["y"] - points[k]["y"])
        if acc + length >= distance and length > 0:
            ratio = (distance - acc) / length
            return {"x": points[k]["x"] + (points[k + 1]["x"] - points[k]["x"]) * ratio,
                    "y": points[k]["y"] + (points[k + 1]["y"] - points[k]["y"]) * ratio}
        acc += length
    return {"x": points[j]["x"], "y": points[j]["y"]}


def path_state(obj, t):
    """Posición y distancia recorrida en una trayectoria temporizada."""
    points = [ {"x": obj["x"], "y": obj["y"]}, *(obj.get("path") or []) ]
    start = obj.get("start", 0)
    end = obj.get("end", 100)
    span = max(.0001, end - start)
    f = max(0.0, min(1.0, (t * 100 - start) / span))
    if len(points) < 2:
        return {"x": obj["x"], "y": obj["y"], "d": 0}
    anchors = [{"f": 0.0, "i": 0}]
    for i in range(1, len(points)):
        at = points[i].get("at")
        if isinstance(at, int) and start <= at <= end:
            af = (at - start) / (end - start)
            if af > anchors[-1]["f"] + 1e-9:
                anchors.append({"f": af, "i": i})
    if len(anchors) < 2:
        length = _segment_length(points, 0, len(points) - 1)
        walked = _walk(points, 0, len(points) - 1, length * f)
        return {"x": walked["x"], "y": walked["y"], "d": length * f}
    cum = [0.0]
    for k in range(1, len(anchors)):
        cum.append(cum[k - 1] + _segment_length(points, anchors[k - 1]["i"], anchors[k]["i"]))
    a = 0
    for k in range(len(anchors) - 1):
        if f <= anchors[k + 1]["f"]:
            a = k
            break
        a = k
    b = min(a + 1, len(anchors) - 1)
    local = max(0.0, min(1.0, (f - anchors[a]["f"]) / max(1e-9, anchors[b]["f"] - anchors[a]["f"])))
    length = _segment_length(points, anchors[a]["i"], anchors[b]["i"])
    walked = _walk(points, anchors[a]["i"], anchors[b]["i"], length * local)
    return {"x": walked["x"], "y": walked["y"], "d": cum[a] + length * local}
