"""Pruebas de P2: compilación ludomundo.pedagogical.v1 → ludomundo.space.v1
(recorridos universales, zonas transitables/restringidas, conexiones,
intersecciones y límites) y ejecución en el módulo puro navigation.js.

Modelos sintéticos neutrales más las dos referencias confirmadas como
entradas fiables. Sin Gemini y sin plantillas de juegos concretos.
"""
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from pedagogical_space import BOUNDS, SCHEMA, compilar  # noqa: E402

MODELOS = json.loads((ROOT / "tests" / "pedagogical-referencias-modelos.json")
                     .read_text(encoding="utf-8"))["modelos"]
POR_ORIGEN = {m["origen"].split(" · ")[0]: m for m in MODELOS}
NAV_JS = ROOT / "studio-engine" / "navigation.js"


def _run_nav(payload):
    node = shutil.which("node")
    if not node:
        raise unittest.SkipTest("node no disponible para el runtime espacial")
    script = """
const fs=require("node:fs");
const nav=require(process.argv[1]);
const data=JSON.parse(fs.readFileSync(0,"utf8"));
const out={};
for(const [name,item] of Object.entries(data.cases)){
 out[name]=nav.validate(item.program);
 if(item.from&&item.to){
  const r=nav.route(item.program,item.from,item.to,{radius:item.radius||4,
   maxSnap:item.maxSnap});
  out[name].route={ok:r.ok,error:r.error||null,edges:r.edges||[],
   pathOk:r.ok?nav.validatePath(item.program,r.path,{radius:item.radius||4}).ok:false,
   points:(r.path||[]).length};
 }
 if(item.shortcut)out[name].shortcutOk=nav.validatePath(item.program,item.shortcut,
  {radius:item.radius||4}).ok;
}
out.__usable=Object.fromEntries(Object.entries(data.cases).map(([n,i])=>
 [n,nav.usableEdges(i.program).length]));
process.stdout.write(JSON.stringify(out));
"""
    proc = subprocess.run(
        [node, "-e", script, str(NAV_JS)],
        input=json.dumps(payload), text=True, capture_output=True,
        timeout=30, check=True)
    return json.loads(proc.stdout)


def _modelo(topologia, recorridos="", organizacion="un equipo",
            materiales=None, restricciones=None, acciones=None, secuencia=None):
    return {
        "participantes": {
            "numero": {"valor": 8, "certeza": "observado"},
            "organizacion": {"valor": organizacion, "certeza": "observado"}},
        "roles": [],
        "materiales": materiales or [],
        "organizacion_espacial": {
            "topologia": {"valor": topologia, "certeza": "confirmado"},
            "recorridos_permitidos": {"valor": recorridos,
                                      "certeza": "confirmado"}},
        "acciones": acciones or [],
        "interacciones": [],
        "secuencia": secuencia or [],
        "cambios_estado": [],
        "restricciones": restricciones or [],
        "victoria": {"valor": "", "certeza": "no_determinable"},
        "finalizacion": {"valor": "", "certeza": "no_determinable"},
    }


class ContratoYGenericoTests(unittest.TestCase):
    def test_compila_contrato_valido_y_determinista(self):
        m = _modelo("rejilla 3x2", "por las calles de la rejilla")
        a, b = compilar(m), compilar(m)
        self.assertEqual(a["schema"], SCHEMA)
        self.assertEqual(a, b)
        self.assertEqual(a["bounds"], BOUNDS)
        self.assertTrue(a["nodes"] and a["edges"])

    def test_sin_topologia_no_inventa_calles_solo_zona_transitable(self):
        p = compilar(_modelo("no determinable", ""))
        self.assertEqual(p["edges"], [])
        self.assertEqual(p["nodes"], [])
        self.assertEqual([z["kind"] for z in p["zones"]], ["passable"])
        self.assertTrue(any("no determinable" in n for n in p["notas"]))
        p2 = compilar({})
        self.assertEqual(p2["edges"], [])
        self.assertEqual([z["kind"] for z in p2["zones"]], ["passable"])

    def test_sin_logica_de_juegos_concretos_en_fuentes(self):
        fuentes = []
        for rel in ("backend/pedagogical_space.py", "studio-engine/navigation.js"):
            fuentes.append((ROOT / rel).read_text(encoding="utf-8").lower())
        texto = "\n".join(fuentes)
        for prohibido in ("82d0379e", "aae70fa3", "pac-man", "pacman",
                          "perseguidor", "perseguido", "relevos de conducción",
                          "pica"):
            self.assertNotIn(prohibido, texto)


class ReferenciasTests(unittest.TestCase):
    def test_relevos_linea_de_estaciones_por_equipo(self):
        p = compilar(POR_ORIGEN["ref-82d0379e"])
        prim = {x["tipo"]: x for x in p["primitivas"]}
        self.assertIn("linea", prim)
        self.assertEqual(prim["linea"]["lineas"], 2)
        self.assertTrue(prim["linea"]["estaciones"])
        kinds = {e["kind"] for e in p["edges"]}
        self.assertIn("station_lane", kinds)

    def test_circuito_con_calle_central_diametral(self):
        p = compilar(POR_ORIGEN["ref-aae70fa3"])
        prim = {x["tipo"]: x for x in p["primitivas"]}
        self.assertIn("circulo", prim)
        self.assertEqual(prim["circulo"]["calles"], 2)
        self.assertEqual(p["permitidos"]["calles"], [0, 1])
        kinds = {e["kind"] for e in p["edges"]}
        self.assertTrue({"circle_lane", "diameter_lane"} <= kinds)
        self.assertEqual(prim["circulo"]["calle_central"], "diametro")
        self.assertFalse(any(z["kind"] == "restricted" for z in p["zones"]))
        self.assertTrue(all(e["allowed"] for e in p["edges"]))

    def test_diametro_y_circulos_concentricos_son_distintos(self):
        p = compilar(_modelo("circuito circular con calle exterior y calle central que divide el círculo",
                            "calle exterior y calle central"))
        q = compilar(_modelo("circuito circular con dos calles concéntricas",
                            "ambas calles"))
        self.assertEqual(sum(e["kind"] == "diameter_lane" for e in p["edges"]), 2)
        self.assertFalse(any(e["kind"] == "diameter_lane" for e in q["edges"]))
        self.assertTrue(any(z["kind"] == "restricted" for z in q["zones"]))

    def test_diametro_respecta_solo_exterior(self):
        p = compilar(_modelo("circuito circular con calle central que divide el círculo",
                            "solo calle exterior"))
        self.assertEqual(p["permitidos"]["calles"], [0])
        self.assertTrue(all(not e["allowed"] for e in p["edges"] if e["kind"] == "diameter_lane"))

    def test_circuito_solo_calle_exterior_restringe_la_central(self):
        m = _modelo("circuito circular con calle exterior y calle central",
                    "solo calle exterior")
        p = compilar(m)
        lanes = [e for e in p["edges"] if e["kind"] == "circle_lane"]
        self.assertTrue(lanes)
        self.assertTrue(any(e["allowed"] for e in lanes))
        self.assertTrue(any(not e["allowed"] for e in lanes))
        self.assertEqual(p["permitidos"]["calles"], [1])


class ComposicionTests(unittest.TestCase):
    def test_combina_circulo_linea_estaciones_y_rejilla_con_conectores(self):
        m = _modelo(
            "circuito circular con calle exterior y calle central conectado "
            "a una rejilla 2x2 y una línea de estaciones",
            "calle exterior y calle central",
            materiales=[{"id": "cono", "funcion": {
                "valor": "estación que sostiene una pelota",
                "certeza": "confirmado"}, "relaciones": [], "certeza": "confirmado"}])
        p = compilar(m)
        tipos = {x["tipo"] for x in p["primitivas"]}
        self.assertEqual(tipos, {"circulo", "linea", "rejilla"})
        kinds = {e["kind"] for e in p["edges"]}
        self.assertIn("connector", kinds)
        self.assertTrue(any("conector explícito" in n for n in p["notas"]))

    def test_ejecucion_en_motor_navegacion_respeta_red_y_obstaculos(self):
        p = compilar(POR_ORIGEN["ref-aae70fa3"])
        centro = {"x": 400, "y": 240}
        ext = {"x": 550, "y": 240}
        inte = {"x": 400, "y": 325}
        res = _run_nav({"cases": {
            "pacman": {"program": p, "from": ext, "to": inte, "radius": 4},
            "atajo": {"program": p, "from": ext, "to": inte, "radius": 4,
                      "shortcut": [ext, centro, inte]},
            "diametro": {"program": p, "from": {"x": 400, "y": 90},
                         "to": {"x": 400, "y": 390}, "radius": 4,
                         "shortcut": [{"x": 400, "y": 90}, centro, {"x": 400, "y": 390}]},
            "linea": {"program": compilar(POR_ORIGEN["ref-82d0379e"])},
            "vacio": {"program": compilar(_modelo("no determinable"))},
        }})
        self.assertTrue(res["pacman"]["ok"])
        self.assertTrue(res["pacman"]["route"]["ok"])
        self.assertTrue(res["pacman"]["route"]["pathOk"])
        self.assertTrue(res["pacman"]["route"]["edges"])
        self.assertFalse(res["atajo"]["shortcutOk"])
        self.assertTrue(res["diametro"]["shortcutOk"])
        self.assertTrue(res["diametro"]["route"]["pathOk"])
        self.assertTrue(res["linea"]["ok"])
        self.assertEqual(res["linea"]["errors"], [])
        self.assertTrue(res["vacio"]["ok"])
        self.assertGreater(res["__usable"]["linea"], 0)
        self.assertEqual(res["__usable"]["vacio"], 0)


if __name__ == "__main__":
    unittest.main()
