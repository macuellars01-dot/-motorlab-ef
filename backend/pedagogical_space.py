"""Compilador ludomundo.pedagogical.v1 → ludomundo.space.v1 (fase P2).

Construye un programa espacial universal (nodos, calles, conexiones,
intersecciones, zonas transitables/restringidas/obstáculos y límites) a
partir de la topología y los recorridos permitidos del modelo pedagógico.
Es genérico: clasifica por TIPO de topología (línea/estaciones, círculo con
una o varias calles, rejilla, zigzag) y puede combinarlas en una misma red.
No contiene identificadores ni plantillas de juegos concretos y no usa red
ni Gemini. La geometría canónica es determinista y queda anotada en `notas`
para poder ajustarla en Studio sin inventar datos ausentes.
"""
import re

from pedagogical import limpiar_modelo

SCHEMA = "ludomundo.space.v1"
WIDTH = 24
BOUNDS = {"x": 0, "y": 0, "width": 800, "height": 480}


def _norm(texto):
    t = str(texto or "").lower()
    for a, b in (("á", "a"), ("é", "e"), ("í", "i"), ("ó", "o"), ("ú", "u"), ("ü", "u")):
        t = t.replace(a, b)
    return t


def _r(v):
    return round(float(v), 2)


def _num(dato, defecto):
    try:
        n = int(dato)
        return n if n > 0 else defecto
    except (TypeError, ValueError):
        return defecto


def _palabra_numero(texto, defecto=1):
    for palabra, n in (("una", 1), ("un ", 1), ("dos", 2), ("tres", 3), ("cuatro", 4),
                       ("cinco", 5), ("seis", 6)):
        if palabra in texto:
            return n
    m = re.search(r"\b(\d+)\b", texto)
    return int(m.group(1)) if m else defecto


def _campo(modelo, clave):
    seccion = modelo.get(clave) or {}
    return _norm(seccion.get("valor", "")) if isinstance(seccion, dict) else ""


class _Red:
    def __init__(self):
        self.nodes = []
        self.edges = []
        self.zones = []
        self._ids = set()

    def node(self, nid, x, y):
        if nid in self._ids:
            return nid
        self._ids.add(nid)
        self.nodes.append({"id": nid, "x": _r(x), "y": _r(y)})
        return nid

    def edge(self, eid, a, b, width=WIDTH, allowed=True, bidirectional=True,
             points=None, kind="lane"):
        self.edges.append({
            "id": eid, "from": a, "to": b, **({"points": points} if points else {}),
            "width": width, "allowed": bool(allowed),
            "bidirectional": bool(bidirectional), "kind": kind})

    def zone(self, zid, kind, shape, **geom):
        self.zones.append({"id": zid, "kind": kind, "shape": shape, **geom})


# ── primitivas de topología (universales, combinables) ──

def _linea(red, pid, puntos, width=WIDTH, allowed=True, bidirectional=True,
           estaciones=False, etiqueta="line"):
    nids = []
    for i, (x, y) in enumerate(puntos):
        nids.append(red.node("%s:n%d" % (pid, i), x, y))
    for i in range(len(puntos) - 1):
        red.edge("%s:e%d" % (pid, i), nids[i], nids[i + 1], width=width,
                 allowed=allowed, bidirectional=bidirectional,
                 kind="station_lane" if estaciones else etiqueta)
    return nids


def _rejilla(red, pid, x0, y0, cols, rows, cell_w, cell_h, width=WIDTH,
             allowed=True):
    def nid(c, r):
        return "%s:n%d_%d" % (pid, c, r)
    for r in range(rows + 1):
        for c in range(cols + 1):
            red.node(nid(c, r), x0 + c * cell_w, y0 + r * cell_h)
    for r in range(rows + 1):
        for c in range(cols):
            red.edge("%s:h%d_%d" % (pid, c, r), nid(c, r), nid(c + 1, r),
                     width=width, allowed=allowed, kind="grid_lane")
    for c in range(cols + 1):
        for r in range(rows):
            red.edge("%s:v%d_%d" % (pid, c, r), nid(c, r), nid(c, r + 1),
                     width=width, allowed=allowed, kind="grid_lane")
    return [nid(c, r) for r in range(rows + 1) for c in range(cols + 1)]


def _circulo(red, pid, cx, cy, radios, segments=24, width=WIDTH,
             permitidas=None, conectores=True, angulos=(0, 90, 180, 270),
             restringir_interior=True):
    """Circuito circular con una o varias calles concéntricas (interior y
    exterior) unidas por conexiones radiales en intersecciones."""
    permitidas = permitidas if permitidas is not None else list(range(len(radios)))
    import math
    for li, radio in enumerate(radios):
        allowed = li in permitidas
        for s in range(segments):
            a = s * 2 * math.pi / segments - math.pi / 2
            red.node("%s:l%d:s%d" % (pid, li, s),
                     cx + radio * math.cos(a), cy + radio * math.sin(a))
        for s in range(segments):
            s2 = (s + 1) % segments
            a = s * 2 * math.pi / segments - math.pi / 2
            b = s2 * 2 * math.pi / segments - math.pi / 2
            pts = []
            for k in (1, 2):
                t = a + (b - a) * k / 3
                pts.append({"x": _r(cx + radio * math.cos(t)),
                            "y": _r(cy + radio * math.sin(t))})
            red.edge("%s:l%d:e%d" % (pid, li, s), "%s:l%d:s%d" % (pid, li, s),
                     "%s:l%d:s%d" % (pid, li, s2), width=width, allowed=allowed,
                     points=pts, kind="circle_lane")
    if conectores and len(radios) > 1:
        for i in range(len(radios)):
            for j in range(i + 1, len(radios)):
                for deg in angulos:
                    s = int(round((deg * math.pi / 180) / (2 * math.pi) * segments))
                    idx = s % segments
                    a = "%s:l%d:s%d" % (pid, i, idx)
                    b = "%s:l%d:s%d" % (pid, j, idx)
                    red.edge("%s:c%d_%d_%d" % (pid, i, j, deg), a, b,
                             width=width, allowed=True, kind="connector")
    # El interior del anillo más pequeño no es zona transitable.
    if radios and restringir_interior:
        interior = radios[0] - width / 2 - 2
        if interior > 8:
            red.zone("%s:interior" % pid, "restricted", "circle",
                     cx=_r(cx), cy=_r(cy), r=_r(interior))
    return ["%s:l%d:s0" % (pid, li) for li in range(len(radios))]


def _conectar_cercanos(red, pid, nodos_a, nodos_b, width=WIDTH,
                       kind="connector"):
    pos = {n["id"]: (n["x"], n["y"]) for n in red.nodes}
    mejor = None
    for a in nodos_a:
        if a not in pos:
            continue
        for b in nodos_b:
            if b not in pos:
                continue
            d = math_dist(pos[a], pos[b])
            if mejor is None or d < mejor[0]:
                mejor = (d, a, b)
    if mejor:
        _, a, b = mejor
        red.edge("%s:link" % pid, a, b, width=width, allowed=True, kind=kind)
        return True
    return False


def math_dist(a, b):
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5


def compilar(modelo):
    """Compila un modelo pedagógico (dict o ya normalizado) a
    ludomundo.space.v1. Siempre devuelve un programa válido y determinista."""
    m = limpiar_modelo(modelo)
    esp = m.get("organizacion_espacial") or {}
    topo = _norm((esp.get("topologia") or {}).get("valor", ""))
    rec = _norm((esp.get("recorridos_permitidos") or {}).get("valor", ""))
    restricciones = " ".join(_norm(r.get("descripcion", ""))
                             for r in (m.get("restricciones") or []))
    part = m.get("participantes") or {}
    org = _norm((part.get("organizacion") or {}).get("valor", ""))
    materiales_txt = " ".join(
        _norm((x.get("funcion") or {}).get("valor", "")) + " " +
        " ".join(_norm(r) for r in (x.get("relaciones") or []))
        for x in (m.get("materiales") or []))
    texto = " ".join((topo, rec, restricciones, org, materiales_txt))

    es_circulo = any(k in topo or k in rec for k in ("circular", "anillo", "circuito", "ronda"))
    es_rejilla = any(k in topo for k in ("rejilla", "cuadricula", "cuadrícula"))
    es_zigzag = any(k in topo for k in ("zigzag", "slalom"))
    es_linea = any(k in topo for k in ("linea", "línea", "estacion", "estación", "fila",
                                       "ida y vuelta", "trayecto")) or es_zigzag
    # Si solo se describe una rejilla no se añade línea salvo que se pida.
    if es_rejilla and "estacion" not in topo and "estación" not in topo:
        es_linea = False
    estaciones = any(k in texto for k in ("estacion", "estación", "sostiene", "descansa_en"))
    notas = []
    red = _Red()
    primitivas = []

    # ── Parámetros por tipo de topología ──
    cols, rows = 3, 3
    m_grid = re.search(r"(\d+)\s*[x×]\s*(\d+)", topo)
    if m_grid:
        cols = max(2, min(6, int(m_grid.group(2)) if "columna" in topo else int(m_grid.group(1))))
        rows = max(2, min(4, int(m_grid.group(2)) if "fila" in topo or "columna" not in topo else int(m_grid.group(1))))
    elif es_rejilla:
        cols, rows = 3, 3

    # Calles permitidas en un círculo: exterior/central/interior.
    permitidas = None
    diametro = es_circulo and any(k in topo for k in (
        "divide el circulo", "divide el circuito", "atraviesa el centro",
        "atraviesa el circulo", "diametro", "diametral"))
    if es_circulo:
        dos_calles = any(k in topo or k in rec for k in
                         ("calle central", "calle interior", "varias calles",
                          "dos calles", "multicalle"))
        calles = 2 if dos_calles else 1
        if diametro:
            radios = [150]
            permitidas = [0, 1]
            if ("solo" in rec or "unicamente" in rec) and "exterior" in rec and "central" not in rec:
                permitidas = [0]
            elif ("solo" in rec or "unicamente" in rec) and "central" in rec and "exterior" not in rec:
                permitidas = [1]
        elif calles == 1:
            radios = [140]
            permitidas = [0]
        else:
            radios = [85, 150]
            permitidas = [0, 1]
            solo_exterior = ("solo" in rec or "unicamente" in rec or "únicamente" in rec) and \
                "exterior" in rec and "central" not in rec and "interior" not in rec
            solo_central = ("solo" in rec or "unicamente" in rec or "únicamente" in rec) and \
                ("central" in rec or "interior" in rec) and "exterior" not in rec
            if solo_exterior:
                permitidas = [1]
            elif solo_central:
                permitidas = [0]
            else:
                # Si se enumeran las permitidas, respetar las mencionadas.
                if "calle exterior" in rec and "calle central" not in rec and "varias" not in rec and "ambas" not in rec and not solo_exterior and not solo_central:
                    permitidas = [1]
        primitivas.append({"tipo": "circulo", "calles": 2 if diametro else calles,
                           "radios": radios, "segmentos": 24,
                           **({"calle_central": "diametro"} if diametro else {})})

    # Número de líneas/equipos en fila.
    n_lineas = 1
    if es_linea:
        if ("equipo" in org or "equipo" in topo) and any(
                k in org or k in topo for k in ("dos", "2", "equipos")):
            n_lineas = 2 if ("dos" in org or "2" in org or "equipos" in org) else 1
            if "tres equipos" in org or "tres equipos" in topo:
                n_lineas = 3
        elif "pareja" in org:
            n_lineas = 2
        n_est = 5
        if estaciones:
            # Intentar deducir cuántas estaciones hay por jugador/equipo.
            n_est = 5
        primitivas.append({"tipo": "linea", "lineas": n_lineas,
                           "estaciones": bool(estaciones), "zigzag": bool(es_zigzag)})
    if es_rejilla:
        primitivas.append({"tipo": "rejilla", "columnas": cols, "filas": rows})

    # ── Generación con una o varias primitivas (combinadas por conectores) ──
    multiples = len(primitivas) > 1
    piezas = []
    if es_linea:
        piezas.append("linea")
    if es_rejilla:
        piezas.append("rejilla")
    if es_circulo:
        piezas.append("circulo")

    lineas_ref = None
    if es_linea:
        if not multiples:
            y = 240
            x0, x1 = 120, 680
            if n_lineas == 1:
                ys = [y]
            else:
                paso = 140
                ys = [y - paso * (n_lineas - 1) / 2 + i * paso for i in range(n_lineas)]
            lineas_ref = []
            for li, yy in enumerate(ys):
                if es_zigzag:
                    pts = [{"x": 120 + i * 110, "y": yy + (55 if i % 2 else -55)}
                           for i in range(5)]
                else:
                    pts = [{"x": x0 + i * (x1 - x0) / (n_est - 1), "y": yy}
                           for i in range(n_est)]
                lineas_ref.append(_linea(
                    red, "linea%d" % li, [(p["x"], p["y"]) for p in pts],
                    width=26, allowed=True, bidirectional=True,
                    estaciones=estaciones, etiqueta="zigzag" if es_zigzag else "line"))
            notas.append("geometría canónica de línea%s con %d estaciones" %
                         ("s" if n_lineas > 1 else "", n_est))
        else:
            # Franja superior para la línea/estaciones.
            pts = [{"x": 95 + i * 95, "y": 95 + (28 if es_zigzag and i % 2 else -28 if es_zigzag else 0)}
                   for i in range(5)]
            lineas_ref = [_linea(
                red, "linea0", [(p["x"], p["y"]) for p in pts], width=22,
                allowed=True, bidirectional=True, estaciones=estaciones,
                etiqueta="zigzag" if es_zigzag else "line")]
    grid_ref = None
    if es_rejilla:
        if not multiples:
            cw = min(110, 560 / cols)
            ch = min(90, 300 / rows)
            x0 = (800 - cols * cw) / 2
            y0 = (480 - rows * ch) / 2
        else:
            cw, ch = 68, 56
            x0, y0 = 75, 265
        grid_ref = _rejilla(red, "rejilla", x0, y0, cols, rows, cw, ch, width=22)
        notas.append("geometría canónica de rejilla %dx%d" % (cols, rows))
    circle_ref = None
    if es_circulo:
        if not multiples:
            cx, cy = 400, 240
            radios = [150] if diametro else ([85, 150] if len(radios) > 1 else [140])
        else:
            cx, cy = 600, 235
            radios = [48, 88] if len(radios) > 1 else [78]
        segmentos = 24 if not multiples else 20
        circle_ref = _circulo(red, "circulo", cx, cy, radios, segments=segmentos,
                              width=24 if not multiples else 20,
                              permitidas=([0] if 0 in permitidas else []) if diametro else (permitidas if not multiples else [0, 1]),
                              conectores=True,
                              angulos=(0, 90, 180, 270), restringir_interior=not diametro)
        if diametro:
            centro = red.node("circulo:centro", cx, cy)
            for idx in (0, segmentos // 2):
                red.edge("circulo:diametro%d" % idx, "circulo:l0:s%d" % idx,
                         centro, width=24 if not multiples else 20,
                         allowed=1 in permitidas, kind="diameter_lane")
            notas.append("geometría canónica: calle central diametral; orientación ilustrativa")
        else:
            notas.append("geometría canónica de circuito circular con %d calle(s)%s" %
                         (len(radios), " y conexiones radiales" if len(radios) > 1 else ""))
    # Conectar primitivas combinadas en cadena mediante intersecciones.
    if multiples:
        refs = []
        if lineas_ref:
            refs.append(("linea", lineas_ref[0]))
        if grid_ref:
            refs.append(("rejilla", grid_ref))
        if circle_ref:
            refs.append(("circulo", circle_ref))
        for i in range(len(refs) - 1):
            if _conectar_cercanos(red, "union%d" % i, refs[i][1], refs[i + 1][1],
                                  width=22, kind="connector"):
                notas.append("conector explícito entre %s y %s" % (refs[i][0], refs[i + 1][0]))

    if not primitivas:
        # Sin topología determinable: no se inventa una disposición; se
        # ofrece una zona transitable genérica limitada por los bordes.
        red.zone("zona_transitable", "passable", "rect",
                 x=20, y=20, w=760, h=440)
        notas.append("topología no determinable: zona transitable genérica sin calles inventadas")
    return {
        "schema": SCHEMA,
        "source": m.get("schema", "ludomundo.pedagogical.v1"),
        "bounds": dict(BOUNDS),
        "nodes": red.nodes,
        "edges": red.edges,
        "zones": red.zones,
        "primitivas": primitivas,
        "permitidos": {"recorridos": rec or None,
                       "calles": permitidas if es_circulo else None},
        "notas": notas,
    }
