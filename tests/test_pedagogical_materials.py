"""Pruebas de P3: compilación ludomundo.pedagogical.v1 → ludomundo.materials.v1
(relaciones e interacciones universales entre materiales y participantes) y
ejecución en el módulo puro materials.js.

Modelo sintético neutral con todas las interacciones pedidas más las dos
referencias confirmadas como entradas fiables. Sin Gemini y sin plantillas
de juegos concretos en el código fuente.
"""
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from pedagogical_materials import (  # noqa: E402
    EVENT_TYPES, RELATION_TYPES, ROLES, SCHEMA, TRANSITION_KINDS, compilar)

MODELOS = json.loads((ROOT / "tests" / "pedagogical-referencias-modelos.json")
                     .read_text(encoding="utf-8"))["modelos"]
POR_ORIGEN = {m["origen"].split(" · ")[0]: m for m in MODELOS}
MAT_JS = ROOT / "studio-engine" / "materials.js"


def modelo_sintetico():
    return {
        "participantes": {
            "numero": {"valor": 6, "certeza": "observado"},
            "organizacion": {"valor": "dos equipos", "certeza": "observado"}},
        "roles": [
            {"id": "jugador", "numero": 4,
             "accion_principal": "interactúa con los materiales", "certeza": "confirmado"},
            {"id": "companero", "numero": 1,
             "accion_principal": "recibe y ayuda", "certeza": "confirmado"},
            {"id": "rival", "numero": 1,
             "accion_principal": "es tocado", "certeza": "confirmado"}],
        "materiales": [
            {"id": "chino", "cantidad": 2,
             "funcion": {"valor": "estación que sostiene un balón", "certeza": "confirmado"},
             "relaciones": ["sostiene:balon"], "certeza": "confirmado"},
            {"id": "balon", "cantidad": 1,
             "funcion": {"valor": "móvil para conducir, lanzar y golpear", "certeza": "confirmado"},
             "relaciones": ["descansa_en:chino"], "certeza": "confirmado"},
            {"id": "pica", "cantidad": 1,
             "funcion": {"valor": "implemento de conducción que se entrega entre compañeros",
                         "certeza": "confirmado"},
             "relaciones": ["entregada_entre:jugadores"], "certeza": "confirmado"},
            {"id": "raqueta", "cantidad": 1,
             "funcion": {"valor": "implemento para golpear", "certeza": "confirmado"},
             "relaciones": [], "certeza": "confirmado"},
            {"id": "porteria", "cantidad": 1,
             "funcion": {"valor": "portería meta", "certeza": "confirmado"},
             "relaciones": [], "certeza": "confirmado"},
            {"id": "diana", "cantidad": 1,
             "funcion": {"valor": "diana de lanzamiento", "certeza": "confirmado"},
             "relaciones": [], "certeza": "confirmado"},
            {"id": "cono", "cantidad": 4,
             "funcion": {"valor": "delimita el circuito", "certeza": "confirmado"},
             "relaciones": ["delimita:circuito"], "certeza": "confirmado"},
            {"id": "valla", "cantidad": 1,
             "funcion": {"valor": "obstáculo a superar", "certeza": "confirmado"},
             "relaciones": [], "certeza": "confirmado"},
            {"id": "colchoneta", "cantidad": 2,
             "funcion": {"valor": "material para transporte cooperativo", "certeza": "confirmado"},
             "relaciones": [], "certeza": "confirmado"},
            {"id": "aro", "cantidad": 1,
             "funcion": {"valor": "aro que se sostiene vertical", "certeza": "confirmado"},
             "relaciones": [], "certeza": "confirmado"}],
        "organizacion_espacial": {
            "topologia": {"valor": "rejilla", "certeza": "confirmado"},
            "recorridos_permitidos": {"valor": "por las calles", "certeza": "confirmado"}},
        "acciones": [
            {"id": "colocar", "descripcion": "colocar la colchoneta en el suelo", "certeza": "confirmado"},
            {"id": "recoger", "descripcion": "recoger el balón del chino", "certeza": "confirmado"},
            {"id": "transportar", "descripcion": "transportar el balón", "certeza": "confirmado"},
            {"id": "conducir", "descripcion": "conducir el balón con la pica", "certeza": "confirmado"},
            {"id": "entregar", "descripcion": "entregar la pica al siguiente compañero", "certeza": "confirmado"},
            {"id": "lanzar_companero", "descripcion": "lanzar el balón al compañero", "certeza": "confirmado"},
            {"id": "recibir", "descripcion": "recibir el balón del compañero", "certeza": "confirmado"},
            {"id": "entregar_balon", "descripcion": "entregar el balón al jugador", "certeza": "confirmado"},
            {"id": "conducir_pie", "descripcion": "conducir el balón con el pie", "certeza": "confirmado"},
            {"id": "depositar", "descripcion": "depositar el balón en el chino", "certeza": "confirmado"},
            {"id": "recoger_diana", "descripcion": "recoger el balón de la diana", "certeza": "confirmado"},
            {"id": "golpear", "descripcion": "golpear el balón con la raqueta hacia la diana",
             "certeza": "confirmado"},
            {"id": "chutar", "descripcion": "chutar el balón a la portería con el pie", "certeza": "confirmado"},
            {"id": "transportar_entre", "descripcion": "transportar la colchoneta entre dos compañeros",
             "certeza": "confirmado"},
            {"id": "sostener", "descripcion": "sostener el aro vertical", "certeza": "confirmado"},
            {"id": "tocar", "descripcion": "tocar al rival para eliminarlo", "certeza": "confirmado"}],
        "interacciones": [
            {"id": "transporte_cooperativo",
             "descripcion": "transporte cooperativo de la colchoneta entre dos compañeros",
             "certeza": "confirmado"},
            {"id": "relevo", "descripcion": "entrega de la pica al siguiente compañero",
             "certeza": "confirmado"},
            {"id": "recepcion", "descripcion": "recepción del balón lanzado", "certeza": "confirmado"},
            {"id": "toque", "descripcion": "el toque elimina al rival", "certeza": "confirmado"}],
        "secuencia": [
            {"paso": 1, "actor": "jugador", "accion": "colocar", "material": "colchoneta",
             "certeza": "confirmado"},
            {"paso": 2, "actor": "jugador", "accion": "recoger", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 3, "actor": "jugador", "accion": "transportar", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 4, "actor": "jugador", "accion": "conducir", "material": "pica+balon",
             "certeza": "confirmado"},
            {"paso": 5, "actor": "jugador", "accion": "entregar", "material": "pica",
             "certeza": "confirmado"},
            {"paso": 6, "actor": "jugador", "accion": "lanzar_companero", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 7, "actor": "companero", "accion": "recibir", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 8, "actor": "companero", "accion": "entregar_balon", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 9, "actor": "jugador", "accion": "conducir_pie", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 10, "actor": "jugador", "accion": "depositar", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 11, "actor": "jugador", "accion": "recoger_diana", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 12, "actor": "jugador", "accion": "golpear", "material": "balon+raqueta",
             "certeza": "confirmado"},
            {"paso": 13, "actor": "jugador", "accion": "recoger_diana", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 14, "actor": "jugador", "accion": "chutar", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 15, "actor": "companero", "accion": "transportar_entre", "material": "colchoneta",
             "certeza": "confirmado"},
            {"paso": 16, "actor": "jugador", "accion": "sostener", "material": "aro",
             "certeza": "confirmado"},
            {"paso": 17, "actor": "companero", "accion": "tocar", "material": None,
             "certeza": "confirmado"}],
        "cambios_estado": [
            {"evento": "recoger", "efecto": "el balón pasa del chino al jugador (posesión)",
             "certeza": "confirmado"},
            {"evento": "entregar", "efecto": "la pica pasa al siguiente compañero (posesión)",
             "certeza": "confirmado"},
            {"evento": "chutar", "efecto": "el balón queda en la portería", "certeza": "confirmado"},
            {"evento": "golpear", "efecto": "el balón queda en la diana", "certeza": "confirmado"},
            {"evento": "depositar", "efecto": "el balón descansa en el chino", "certeza": "confirmado"},
            {"evento": "tocar", "efecto": "el rival tocado queda eliminado", "certeza": "confirmado"},
            {"evento": "sostener", "efecto": "el aro es sostenido verticalmente", "certeza": "confirmado"}],
        "restricciones": [],
        "victoria": {"valor": "", "certeza": "no_determinable"},
        "finalizacion": {"valor": "", "certeza": "no_determinable"},
    }


def _run_materials(payload):
    node = shutil.which("node")
    if not node:
        raise unittest.SkipTest("node no disponible para el runtime de materiales")
    script = """
const fs=require("node:fs");
const path=require("node:path");
const dir=process.argv[1];
require(path.join(dir,"state.js"));
require(path.join(dir,"navigation.js"));
const M=require(path.join(dir,"materials.js"));
const data=JSON.parse(fs.readFileSync(0,"utf8"));
const out={};
for(const [name,item] of Object.entries(data.cases)){
 const p=item.program;
 const r={valid:M.validate(p),compat:M.compatibility(p)};
 const sim=M.simulate(p,{until:item.until});
 r.sim={ok:sim.ok,issues:sim.issues,events:sim.events.map(e=>({id:e.id,type:e.type,
  from:e.from,to:e.to,applied:e.applied,reason:e.reason,
  changes:(e.changes||[]).map(c=>c.kind+":"+c.from+"->"+c.to)})),
  states:Object.fromEntries(Object.entries(sim.states).map(([id,s])=>[id,{status:s.status,
   holder:s.holder,coHolders:s.coHolders,restsOn:s.restsOn,site:s.site}])),
  segments:sim.segments,delegated:sim.delegated};
 if(item.scene){
  const res=M.applyToScene(item.scene,p,{stateProgram:item.stateProgram,
   stateEvents:item.stateEvents,until:item.until,space:item.space,
   materialStateEvents:item.materialStateEvents});
  r.scene={mutated:JSON.stringify(item.scene)!==item.sceneBefore||false,
   matched:res.matched,unmatched:res.unmatched,cues:res.cues,derivedCues:res.derivedCues,
   notices:res.notices,issues:res.issues,states:res.states,delegated:res.delegated,
   state:res.state,events:res.events.map(e=>({id:e.id,applied:e.applied,reason:e.reason})),
   materialStateEvents:res.materialStateEvents,objects:res.objects,
   routes:res.routes};
 }
 out[name]=r;
}
process.stdout.write(JSON.stringify(out));
"""
    proc = subprocess.run(
        [node, "-e", script, str(ROOT / "studio-engine")],
        input=json.dumps(payload), text=True, capture_output=True,
        timeout=40, check=True)
    return json.loads(proc.stdout)


def _escena_sintetica():
    return [
        {"kind": "alumno", "id": 0, "role": "jugador", "x": 100, "y": 100,
         "path": [{"x": 500, "y": 100}], "motionCues": []},
        {"kind": "alumno", "id": 1, "role": "companero", "x": 100, "y": 200,
         "path": [{"x": 400, "y": 200}], "motionCues": []},
        {"kind": "alumno", "id": 2, "role": "rival", "x": 100, "y": 300,
         "path": [{"x": 400, "y": 300}], "motionCues": []},
        {"kind": "chino", "x": 150, "y": 100},
        {"kind": "balon", "x": 150, "y": 90},
        {"kind": "pica", "x": 180, "y": 100},
        {"kind": "raqueta", "x": 300, "y": 100},
        {"kind": "porteria", "x": 500, "y": 100},
        {"kind": "diana", "x": 400, "y": 100},
        {"kind": "cono", "x": 50, "y": 50},
        {"kind": "valla", "x": 60, "y": 60},
        {"kind": "colchoneta", "x": 70, "y": 70},
        {"kind": "aro", "x": 80, "y": 80},
    ]


class ContratoYGenericoTests(unittest.TestCase):
    def test_compila_contrato_valido_y_determinista(self):
        m = modelo_sintetico()
        a, b = compilar(m), compilar(m)
        self.assertEqual(a["schema"], SCHEMA)
        self.assertEqual(a, b)
        self.assertEqual(a["source"], "ludomundo.pedagogical.v1")
        self.assertEqual(a["timing"], "canonico_por_pasos")
        self.assertTrue(a["events"])
        self.assertTrue(a["materials"])

    def test_entrada_vacia_o_invalida_tolera_sin_inventar(self):
        for m in ({}, {"materiales": [], "secuencia": [], "acciones": []}):
            p = compilar(m)
            self.assertEqual(p["schema"], SCHEMA)
            self.assertEqual(p["events"], [])
            self.assertTrue(any("sin secuencia" in n for n in p["notes"]))

    def test_constantes_del_contrato(self):
        self.assertEqual(set(ROLES), {"station", "obstacle", "delimiter", "goal",
                                      "target", "tool", "ball", "object", "marker"})
        for t in ("place", "pick", "carry", "deposit", "conduct", "deliver",
                  "co_carry", "throw", "strike", "receive", "hit", "support"):
            self.assertIn(t, EVENT_TYPES)
        for t in ("supports", "rests_on", "delimits", "deliverable"):
            self.assertIn(t, RELATION_TYPES)
        for t in ("possession", "position", "support", "participant_state"):
            self.assertIn(t, TRANSITION_KINDS)

    def test_sin_logica_de_juegos_concretos_en_fuentes(self):
        fuentes = []
        for rel in ("backend/pedagogical_materials.py", "studio-engine/materials.js"):
            fuentes.append((ROOT / rel).read_text(encoding="utf-8").lower())
        texto = "\n".join(fuentes)
        for prohibido in ("82d0379e", "aae70fa3", "pac-man", "pacman",
                          "perseguidor", "perseguido", "relevos de conducción",
                          "último jugador", "ultimo jugador"):
            self.assertNotIn(prohibido, texto)

    def test_clasificacion_por_tipo_sin_confundir_gol_con_golpear(self):
        m = modelo_sintetico()
        m["acciones"].extend([
            {"id": "marcar_gol", "descripcion": "meter el balón en la portería", "certeza": "confirmado"},
            {"id": "golpear_suave", "descripcion": "golpear el balón con la raqueta",
             "certeza": "confirmado"},
        ])
        m["secuencia"] = [
            {"paso": 1, "actor": "jugador", "accion": "recoger", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 2, "actor": "jugador", "accion": "marcar_gol", "material": "balon",
             "certeza": "confirmado"},
            {"paso": 3, "actor": "jugador", "accion": "golpear_suave", "material": "balon",
             "certeza": "confirmado"},
        ]
        p = compilar(m)
        tipos = [e["type"] for e in p["events"]]
        self.assertEqual(tipos, ["pick", "throw", "strike"])
        self.assertEqual(p["events"][1]["style"], "throw")

    def test_todo_material_resuelto_contra_catalogo_comun(self):
        p = compilar(modelo_sintetico())
        self.assertTrue(all(m["inCatalog"] for m in p["materials"]))
        self.assertEqual({m["id"]: m["role"] for m in p["materials"]}, {
            "chino": "station", "balon": "ball", "pica": "tool", "raqueta": "tool",
            "porteria": "goal", "diana": "target", "cono": "delimiter",
            "valla": "obstacle", "colchoneta": "object", "aro": "object"})
        chino = next(m for m in p["materials"] if m["id"] == "chino")
        self.assertEqual({r["target"] for r in chino["relations"] if r["type"] == "supports"},
                         {"balon"})
        balon = next(m for m in p["materials"] if m["id"] == "balon")
        self.assertEqual(balon["initial"], {"status": "supported", "restsOn": "chino"})
        pica = next(m for m in p["materials"] if m["id"] == "pica")
        self.assertIn({"type": "deliverable", "target": "jugadores"}, pica["relations"])


class InteraccionesSinteticasTests(unittest.TestCase):
    def setUp(self):
        self.p = compilar(modelo_sintetico())
        self.ev = {e["id"]: e for e in self.p["events"]}

    def test_tipos_de_evento_cubren_todas_las_interacciones_pedidas(self):
        tipos = {e["type"] for e in self.p["events"]}
        self.assertEqual(tipos, {"place", "pick", "carry", "conduct", "deliver",
                                 "co_carry", "throw", "receive", "deposit",
                                 "strike", "support", "hit"})

    def test_conduccion_con_herramienta_y_con_el_pie(self):
        self.assertEqual(self.ev["e4_conduct"]["tool"], "pica")
        self.assertEqual(self.ev["e4_conduct"]["style"], "racket_strike")
        self.assertIsNone(self.ev["e9_conduct"]["tool"])
        self.assertEqual(self.ev["e9_conduct"]["style"], "foot")

    def test_lanzar_golpear_recibir_y_transporte_cooperativo(self):
        self.assertEqual(self.ev["e6_throw"]["target"], "companero")
        self.assertEqual(self.ev["e12_strike"]["tool"], "raqueta")
        self.assertEqual(self.ev["e12_strike"]["target"], "diana")
        self.assertEqual(self.ev["e12_strike"]["style"], "racket_strike")
        self.assertEqual(self.ev["e14_throw"]["target"], "porteria")
        self.assertEqual(self.ev["e14_throw"]["style"], "kick")
        self.assertEqual(self.ev["e7_receive"]["material"], "balon")
        self.assertEqual(self.ev["e15_co_carry"]["coActor"], "jugador")
        self.assertEqual(self.ev["e15_co_carry"]["actor"], "companero")

    def test_entregas_posesion_y_soporte(self):
        self.assertEqual(self.ev["e5_deliver"]["material"], "pica")
        self.assertEqual(self.ev["e5_deliver"]["toActor"], "companero")
        self.assertEqual(self.ev["e8_deliver"]["toActor"], "jugador")
        self.assertEqual(self.ev["e16_support"]["material"], "aro")
        self.assertEqual(self.ev["e17_hit"]["stateEvent"], "tocar")
        self.assertEqual(self.ev["e17_hit"]["target"], "rival")

    def test_cambios_de_estado_y_enlaces_con_p1(self):
        trans = {t["event"]: t for t in self.p["transitions"]}
        self.assertEqual(trans["recoger"]["kind"], "possession")
        self.assertEqual(trans["recoger"]["linkedEvent"], "e2_pick")
        self.assertEqual(trans["chutar"]["targetMaterial"], "porteria")
        self.assertEqual(trans["chutar"]["linkedEvent"], "e14_throw")
        self.assertEqual(trans["golpear"]["targetMaterial"], "diana")
        self.assertEqual(trans["depositar"]["targetMaterial"], "chino")
        self.assertEqual(trans["tocar"]["kind"], "participant_state")
        self.assertTrue(trans["tocar"]["delegatedToState"])
        self.assertEqual(trans["sostener"]["kind"], "support")
        self.assertEqual(trans["sostener"]["targetMaterial"], "aro")

    def test_interacciones_enlazan_con_eventos_o_movimientos(self):
        inter = {i["id"]: i for i in self.p["interactions"]}
        self.assertEqual(inter["relevo"]["type"], "deliver")
        self.assertEqual(inter["relevo"]["linkedEvent"], "e5_deliver")
        self.assertEqual(inter["recepcion"]["linkedEvent"], "e7_receive")
        self.assertEqual(inter["toque"]["linkedEvent"], "e17_hit")
        self.assertEqual(inter["transporte_cooperativo"]["type"], "co_carry")
        self.assertEqual(inter["transporte_cooperativo"]["linkedEvent"], "e15_co_carry")


class ReferenciasTests(unittest.TestCase):
    def test_relevos_estacion_soporte_herramienta_entregable_y_meta(self):
        p = compilar(POR_ORIGEN["ref-82d0379e"])
        mats = {m["id"]: m for m in p["materials"]}
        self.assertEqual(mats["chino"]["role"], "station")
        self.assertEqual(mats["pelota_tenis"]["role"], "ball")
        self.assertEqual(mats["pelota_tenis"]["initial"]["restsOn"], "chino")
        self.assertEqual(mats["balon_baloncesto"]["initial"]["restsOn"], "chino")
        self.assertEqual(mats["pica"]["role"], "tool")
        self.assertEqual(mats["porteria"]["role"], "goal")
        ev = {e["id"]: e for e in p["events"]}
        self.assertEqual(ev["e1_pick"]["type"], "pick")
        self.assertEqual(ev["e2_conduct"]["tool"], "pica")
        self.assertEqual(ev["e2_conduct"]["style"], "racket_strike")
        self.assertEqual(ev["e3_throw"]["target"], "porteria")
        self.assertEqual(ev["e3_throw"]["stateEvent"], "gol")
        self.assertEqual(ev["e4_deliver"]["toActor"], "siguiente")
        self.assertEqual(ev["e5_throw"]["style"], "kick")
        kinds = {t["event"]: t["kind"] for t in p["transitions"]}
        self.assertEqual(kinds["retirar"], "possession")
        self.assertEqual(kinds["entregar"], "possession")
        self.assertEqual(kinds["gol"], "position")

    def test_pacman_delimitador_y_toque_de_eliminacion(self):
        p = compilar(POR_ORIGEN["ref-aae70fa3"])
        self.assertEqual(len(p["materials"]), 1)
        cono = p["materials"][0]
        self.assertEqual(cono["role"], "delimiter")
        self.assertIn({"type": "delimits", "target": "circuito"}, cono["relations"])
        ev = [e for e in p["events"] if e["type"] == "hit"]
        self.assertEqual(len(ev), 1)
        self.assertEqual(ev[0]["stateEvent"], "tocar")
        self.assertEqual(ev[0]["target"], "perseguido")
        self.assertEqual(len(p["motions"]), 2)
        self.assertEqual(p["transitions"][0]["kind"], "participant_state")
        self.assertTrue(p["transitions"][0]["delegatedToState"])


class EjecucionEnMotorTests(unittest.TestCase):
    def test_ejecucion_sintetica_en_node_valida_compatible_y_simula(self):
        p = compilar(modelo_sintetico())
        scene = _escena_sintetica()
        res = _run_materials({"cases": {"sint": {
            "program": p, "scene": scene, "sceneBefore": json.dumps(scene, ensure_ascii=False)}}})
        r = res["sint"]
        self.assertTrue(r["valid"]["ok"], r["valid"]["errors"])
        self.assertTrue(r["compat"]["ok"], r["compat"]["gaps"])
        self.assertTrue(r["sim"]["ok"], r["sim"]["issues"])
        self.assertTrue(all(e["applied"] for e in r["sim"]["events"]))
        st = r["sim"]["states"]
        self.assertEqual(st["balon"]["status"], "at_target")
        self.assertEqual(st["balon"]["restsOn"], "porteria")
        self.assertEqual(st["pica"]["holder"], "companero")
        self.assertEqual(st["colchoneta"]["status"], "carried")
        self.assertEqual(st["colchoneta"]["coHolders"], ["jugador"])
        self.assertEqual(st["aro"]["status"], "held")
        self.assertEqual(st["aro"]["holder"], "jugador")
        self.assertTrue(any(d["stateEvent"] == "tocar" for d in r["sim"]["delegated"]))
        sc = r["scene"]
        self.assertEqual(sc["unmatched"], [])
        self.assertFalse(any(k not in sc["matched"] for k in st))
        self.assertTrue(sc["cues"]["colchoneta"][0]["coPlayer"] is not None)
        self.assertNotEqual(sc["cues"]["colchoneta"][0]["coPlayer"],
                            sc["cues"]["colchoneta"][0]["player"])
        # Todas las ventanas de transporte son enteras, no vacías y en 0..100.
        for cues in sc["cues"].values():
            for cue in cues:
                self.assertIsInstance(cue["from"], int)
                self.assertIsInstance(cue["to"], int)
                self.assertLess(cue["from"], cue["to"])
                self.assertGreaterEqual(cue["from"], 0)
                self.assertLessEqual(cue["to"], 100)

    def test_ejecucion_relevos_mini_escena_transfiere_pica_y_marca_gol(self):
        p = compilar(POR_ORIGEN["ref-82d0379e"])
        scene = [
            {"kind": "alumno", "id": 0, "role": "jugador_corriente", "x": 100, "y": 100,
             "path": [], "motionCues": []},
            {"kind": "alumno", "id": 1, "role": "ultimo_jugador", "x": 100, "y": 200,
             "path": [], "motionCues": []},
            {"kind": "chino", "x": 150, "y": 100},
            {"kind": "pelota_tenis", "x": 150, "y": 90},
            {"kind": "balon_baloncesto", "x": 170, "y": 100},
            {"kind": "pica", "x": 180, "y": 100},
            {"kind": "porteria", "x": 500, "y": 100},
        ]
        res = _run_materials({"cases": {"rel": {
            "program": p, "scene": scene, "sceneBefore": json.dumps(scene, ensure_ascii=False)}}})
        r = res["rel"]
        self.assertTrue(r["valid"]["ok"], r["valid"]["errors"])
        self.assertTrue(r["compat"]["ok"], r["compat"]["gaps"])
        self.assertTrue(r["sim"]["ok"], r["sim"]["issues"])
        self.assertEqual(r["sim"]["states"]["pelota_tenis"]["status"], "at_target")
        self.assertEqual(r["sim"]["states"]["balon_baloncesto"]["status"], "at_target")
        self.assertEqual(r["sim"]["states"]["pica"]["holder"], "ultimo_jugador")
        segs = r["sim"]["segments"]["pica"]
        self.assertEqual(segs[-1]["holder"], "ultimo_jugador")
        self.assertGreaterEqual(segs[-1]["from"], 80)
        cues = r["scene"]["cues"]
        self.assertTrue(cues["pica"])
        self.assertTrue(any(c["player"] == 1 for c in cues["pica"]))
        self.assertTrue(cues["pelota_tenis"])
        self.assertEqual(cues["pelota_tenis"][0]["player"], 0)

    def test_ejecucion_pacman_toque_queda_delegado_a_p1(self):
        p = compilar(POR_ORIGEN["ref-aae70fa3"])
        scene = [
            {"kind": "alumno", "id": 0, "role": "perseguidor", "x": 100, "y": 100,
             "path": [], "motionCues": []},
            {"kind": "alumno", "id": 1, "role": "perseguido", "x": 100, "y": 200,
             "path": [], "motionCues": []},
            {"kind": "cono", "x": 50, "y": 50},
        ]
        res = _run_materials({"cases": {"pac": {
            "program": p, "scene": scene, "sceneBefore": json.dumps(scene, ensure_ascii=False)}}})
        r = res["pac"]
        self.assertTrue(r["valid"]["ok"], r["valid"]["errors"])
        self.assertTrue(r["compat"]["ok"], r["compat"]["gaps"])
        self.assertTrue(r["sim"]["ok"], r["sim"]["issues"])
        hit = next(e for e in r["sim"]["events"] if e["type"] == "hit")
        self.assertTrue(hit["applied"])
        self.assertEqual(hit["stateEvent"] if "stateEvent" in hit else r["sim"]["delegated"][0]["stateEvent"],
                         "tocar")
        self.assertEqual(r["sim"]["delegated"][0]["target"], "perseguido")
        self.assertEqual(r["scene"]["states"]["cono"]["status"], "placed")

    def test_horizonte_opcional_detiene_eventos_posteriores(self):
        p = compilar(modelo_sintetico())
        res = _run_materials({"cases": {"sint": {"program": p, "until": 30}}})
        r = res["sint"]["sim"]
        self.assertFalse(r["ok"])
        self.assertTrue(any(i["reason"] == "after_horizon" for i in r["issues"]))
        later = [e for e in r["events"] if e["from"] >= 30 or e["reason"] == "after_horizon"]
        self.assertTrue(later)
        self.assertTrue(all(e["applied"] is False for e in later))


if __name__ == "__main__":
    unittest.main()
