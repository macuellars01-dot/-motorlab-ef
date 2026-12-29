"""Pruebas de P1: compilación ludomundo.pedagogical.v1 → ludomundo.state.v1
y ejecución genérica en el motor de estados (sin Gemini ni navegador).

Modelos sintéticos neutrales (no juegos concretos) más las dos referencias
confirmadas como entradas fiables de compilación. Las pruebas de runtime
invocan studio-engine/state.js con Node cuando está disponible.
"""
import ast
import copy
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from pedagogical_state import SCHEMA, compilar  # noqa: E402
from pedagogical import SCHEMA as PED_SCHEMA  # noqa: E402

REFERENCIAS = json.loads((ROOT / "tests" / "referencias-pedagogicas.json")
                        .read_text(encoding="utf-8"))["referencias"]
MODELOS = json.loads((ROOT / "tests" / "pedagogical-referencias-modelos.json")
                     .read_text(encoding="utf-8"))["modelos"]
STATE_JS = ROOT / "studio-engine" / "state.js"


def _payload(program, participants, ops):
    return {"program": program, "participants": participants, "ops": ops}


def _run_state(payload):
    node = shutil.which("node")
    if not node:
        raise unittest.SkipTest("node no disponible para el runtime de estados")
    script = """
const fs=require("node:fs");
const state=require(process.argv[1]);
const data=JSON.parse(fs.readFileSync(0,"utf8"));
const m=state.create(data.program,data.participants);
const out=[];
for(const step of data.ops){
 if(step.op==="emit")out.push(m.emit(step.event,step.at));
 else if(step.op==="advanceTo")out.push(m.advanceTo(step.at));
 else if(step.op==="filterActions")out.push(m.filterActions(step.cues,step.opts||{}));
 else if(step.op==="status")out.push(m.status(step.id));
 else if(step.op==="role")out.push(m.role(step.id));
 else if(step.op==="canAct")out.push(m.canAct(step.id,step.action));
 else throw Error("op no soportada: "+step.op);
}
process.stdout.write(JSON.stringify({out,snapshot:m.snapshot(),
 history:m.history(),ended:m.isEnded(),winners:m.winners()}));
"""
    proc = subprocess.run(
        [node, "-e", script, str(STATE_JS)],
        input=json.dumps(payload), text=True, capture_output=True,
        timeout=30, check=True)
    return json.loads(proc.stdout)


def _modelo_sintetico(roles, cambios, victoria="", finalizacion="",
                      acciones=(), secuencia=()):
    return {
        "participantes": {
            "numero": {"valor": 4, "certeza": "observado"},
            "organizacion": {"valor": "dispersos", "certeza": "observado"}},
        "roles": [{"id": r, "numero": 1, "accion_principal": "actuar",
                   "certeza": "confirmado"} for r in roles],
        "materiales": [],
        "organizacion_espacial": {
            "topologia": {"valor": "no determinable", "certeza": "no_determinable"},
            "recorridos_permitidos": {"valor": "", "certeza": "no_determinable"}},
        "acciones": [{"id": a, "descripcion": d, "certeza": "observado"}
                     for a, d in acciones],
        "interacciones": [],
        "secuencia": [{"paso": i + 1, "actor": "actor", "accion": a,
                       "material": None, "certeza": "observado"}
                      for i, a in enumerate(secuencia)],
        "cambios_estado": [{"evento": e, "efecto": f, "certeza": "observado"}
                           for e, f in cambios],
        "restricciones": [],
        "victoria": {"valor": victoria, "certeza": "confirmado" if victoria else "no_determinable"},
        "finalizacion": {"valor": finalizacion,
                         "certeza": "confirmado" if finalizacion else "no_determinable"},
    }


class CompilacionTests(unittest.TestCase):
    def test_programa_valido_y_estructura(self):
        m = _modelo_sintetico(
            ["jugador", "eliminador"],
            [("tocar", "el jugador tocado queda eliminado y el juego continúa")],
            victoria="gana el último jugador sin ser tocado",
            finalizacion="cuando todos los jugadores menos uno han sido tocados",
            acciones=[("tocar", "tocar a un jugador")])
        p = compilar(m)
        self.assertEqual(p["schema"], SCHEMA)
        self.assertEqual(p["source"], PED_SCHEMA)
        self.assertEqual(p["roles"], ["jugador", "eliminador"])
        rule = next(r for r in p["rules"] if r["on"] == "tocar")
        self.assertEqual(rule["targetRole"], "jugador")
        self.assertIn({"type": "eliminate", "target": "target"}, rule["effects"])
        self.assertIn({"action": "tocar", "event": "tocar"}, p["actionEvents"])
        self.assertEqual(p["victory"][0]["type"], "last_active")
        self.assertEqual(p["victory"][0]["roles"], ["jugador"])
        self.assertEqual(p["end"]["type"], "victory")
        self.assertFalse(p["allowReinstatement"])

    def test_no_muta_el_modelo_y_acepta_entrada_vacia(self):
        m = _modelo_sintetico([], [], victoria="", finalizacion="")
        antes = copy.deepcopy(m)
        p = compilar(m)
        self.assertEqual(m, antes)
        self.assertEqual(p["schema"], SCHEMA)
        self.assertEqual(p["roles"], ["participante"])
        self.assertIsInstance(p["rules"], list)
        self.assertEqual(p["end"]["type"], "victory")
        # Entrada inválida: sigue devolviendo un programa válido.
        p2 = compilar(None)
        self.assertEqual(p2["schema"], SCHEMA)
        self.assertEqual(p2["rules"], [])

    def test_referencias_confirmadas_como_entrada(self):
        for modelo in MODELOS:
            p = compilar(modelo)
            self.assertEqual(p["schema"], SCHEMA)
            self.assertIsInstance(p["rules"], list)
            self.assertIn(p["end"]["type"], ("victory", "time", "manual"))
            for rule in p["rules"]:
                for eff in rule["effects"]:
                    self.assertIn(eff["type"], (
                        "eliminate", "wait", "reinstate", "activate",
                        "set_role", "achieve", "end", "noop"))
            for ae in p["actionEvents"]:
                self.assertIn("action", ae)
                self.assertIn("event", ae)
            self.assertTrue(p["victory"] or p["end"]["type"] == "manual" or
                            p["end"].get("requiere_duracion"))
        por_origen = {m["origen"].split(" · ")[0]: compilar(m) for m in MODELOS}
        elim = next(r for r in por_origen["ref-aae70fa3"]["rules"]
                    if r["on"] == "tocar")
        self.assertIn({"type": "eliminate", "target": "target"}, elim["effects"])
        self.assertEqual(por_origen["ref-aae70fa3"]["victory"][0]["type"], "last_active")
        self.assertEqual(por_origen["ref-82d0379e"]["victory"][0]["type"], "objective")
        self.assertEqual(por_origen["ref-82d0379e"]["victory"][0]["objective"], "gol")
        self.assertIn({"action": "marcar_gol", "event": "gol"},
                      por_origen["ref-82d0379e"]["actionEvents"])

    def test_finalizacion_por_tiempo_no_inventa_duracion(self):
        m = _modelo_sintetico([], [], victoria="", finalizacion="cuando se agota el tiempo")
        p = compilar(m)
        self.assertEqual(p["end"], {"type": "time", "requiere_duracion": True})
        self.assertNotIn("at", p["end"])
        self.assertTrue(any("duración" in n for n in p["notas"]))

    def test_cambio_de_rol_espera_y_reintegro_en_programa(self):
        m = _modelo_sintetico(
            ["corredor", "capitan"],
            [("ascender", "cambia de rol a capitan"),
             ("descansar", "queda en espera"),
             ("reincorporar", "se reintegra al juego"),
             ("capturar", "elimina al rival")],
            victoria="", finalizacion="")
        p = compilar(m)
        asc = next(r for r in p["rules"] if r["on"] == "ascender")
        self.assertEqual(asc["effects"][0]["type"], "set_role")
        self.assertEqual(asc["effects"][0]["role"], "capitan")
        self.assertEqual(asc["effects"][0]["target"], "actor")
        self.assertTrue(p["allowReinstatement"])
        self.assertTrue(any(r["on"] == "reincorporar" and
                            r["effects"][0]["type"] == "reinstate" for r in p["rules"]))

    def test_compilador_generico_sin_juegos_ni_red(self):
        fuente = (ROOT / "backend" / "pedagogical_state.py").read_text(encoding="utf-8").lower()
        for prohibido in ("82d0379e", "aae70fa3", "pac-man", "pacman",
                          "pica", "perseguidor", "perseguido"):
            self.assertNotIn(prohibido, fuente)
        arbol = ast.parse(fuente)
        importados = set()
        for nodo in ast.walk(arbol):
            if isinstance(nodo, ast.Import):
                importados.update(a.name.split(".")[0] for a in nodo.names)
            elif isinstance(nodo, ast.ImportFrom) and nodo.module:
                importados.add(nodo.module.split(".")[0])
        for red in ("gemini", "providers", "requests", "urllib", "http", "socket"):
            self.assertNotIn(red, importados)


class RuntimeIntegracionTests(unittest.TestCase):
    def test_eliminacion_progresiva_desde_pedagogical_v1(self):
        m = _modelo_sintetico(
            ["jugador", "eliminador"],
            [("tocar", "el jugador tocado queda eliminado y el juego continúa")],
            victoria="gana el último jugador sin ser tocado",
            finalizacion="cuando todos los jugadores menos uno han sido tocados",
            acciones=[("tocar", "tocar a un jugador")])
        p = compilar(m)
        participants = [{"id": 1, "role": "eliminador"},
                        {"id": 2, "role": "jugador"},
                        {"id": 3, "role": "jugador"},
                        {"id": 4, "role": "jugador"}]
        cues = [
            {"player": 1, "action": "tocar", "from": 0, "to": 10, "target": 2},
            {"player": 2, "action": "correr", "from": 5, "to": 15},
            {"player": 2, "action": "correr", "from": 12, "to": 20},
            {"player": 1, "action": "tocar", "from": 20, "to": 30, "target": 3},
            {"player": 1, "action": "tocar", "from": 40, "to": 50, "target": 4},
        ]
        res = _run_state(_payload(p, participants, [
            {"op": "filterActions", "cues": cues},
            {"op": "advanceTo", "at": 90},
            {"op": "status", "id": 2},
            {"op": "status", "id": 3},
            {"op": "status", "id": 4},
            {"op": "canAct", "id": 2, "action": "correr"},
        ]))
        filtrado = res["out"][0]
        acciones = filtrado["actions"]
        # La acción de 2 en curso al ser eliminado se recorta en t=10.
        en_curso = next(c for c in acciones if c["player"] == 2 and c["from"] == 5)
        self.assertEqual(en_curso["to"], 10)
        # 2 no vuelve a actuar tras ser eliminado.
        self.assertFalse(any(c["player"] == 2 and c["from"] == 12 for c in acciones))
        self.assertTrue(any(s["cue"]["player"] == 2 and s["cue"]["from"] == 12
                            for s in filtrado["skipped"]))
        # Al eliminar a 3 queda 4 como último jugador: fin en t=30.
        self.assertEqual(res["winners"], [4])
        self.assertTrue(res["ended"])
        self.assertEqual(acciones[-1]["from"], 20)
        self.assertLessEqual(acciones[-1]["to"], 30)
        self.assertFalse(any(c["from"] >= 30 for c in acciones))
        # Estado final: eliminaciones persistentes incluso tras avanzar a 90.
        self.assertEqual(res["out"][2], "eliminated")
        self.assertEqual(res["out"][3], "eliminated")
        self.assertEqual(res["out"][4], "active")
        self.assertFalse(res["out"][5])

    def test_rol_espera_reintegro_desde_pedagogical_v1(self):
        m = _modelo_sintetico(
            ["corredor", "capitan"],
            [("ascender", "cambia de rol a capitan"),
             ("descansar", "queda en espera"),
             ("reincorporar", "se reintegra al juego"),
             ("capturar", "elimina al jugador")],
            victoria="", finalizacion="")
        p = compilar(m)
        participants = [{"id": 1, "role": "corredor"},
                        {"id": 2, "role": "corredor"}]
        res = _run_state(_payload(p, participants, [
            {"op": "emit", "event": {"type": "descansar", "actor": 1, "target": 2}, "at": 5},
            {"op": "status", "id": 2},
            {"op": "canAct", "id": 2, "action": "correr"},
            {"op": "emit", "event": {"type": "reincorporar", "actor": 1, "target": 2}, "at": 10},
            {"op": "status", "id": 2},
            {"op": "canAct", "id": 2, "action": "correr"},
            {"op": "emit", "event": {"type": "ascender", "actor": 1}, "at": 15},
            {"op": "role", "id": 1},
            {"op": "advanceTo", "at": 40},
            {"op": "role", "id": 1},
        ]))
        out = res["out"]
        self.assertEqual(out[1], "waiting")
        self.assertFalse(out[2])
        self.assertEqual(out[4], "reinstated")
        self.assertTrue(out[5])
        self.assertEqual(out[7], "capitan")
        self.assertEqual(out[9], "capitan")

    def test_objetivo_y_finalizacion_condicionada_desde_pedagogical_v1(self):
        m = _modelo_sintetico(
            ["jugador"], [("gol", "consigue un gol")],
            victoria="gana quien marca un gol",
            finalizacion="cuando se marca un gol",
            acciones=[("marcar_gol", "marcar gol")])
        p = compilar(m)
        self.assertEqual(p["victory"][0], {"id": "victoria", "type": "objective",
                                           "objective": "gol"})
        self.assertEqual(p["end"]["type"], "victory")
        participants = [{"id": 1, "role": "jugador"},
                        {"id": 2, "role": "jugador"}]
        res = _run_state(_payload(p, participants, [
            {"op": "filterActions", "cues": [
                {"player": 1, "action": "marcar_gol", "from": 10, "to": 20},
                {"player": 2, "action": "correr", "from": 15, "to": 35},
                {"player": 2, "action": "correr", "from": 30, "to": 45},
            ]},
        ]))
        filtrado = res["out"][0]
        self.assertTrue(res["ended"])
        self.assertEqual(res["snapshot"]["endedAt"], 20)
        self.assertEqual(res["snapshot"]["achieved"], ["gol"])
        self.assertEqual(res["winners"], [1])
        # La acción en curso al marcar el gol se recorta en t=20; ninguna
        # acción empieza ni continúa después.
        en_curso = next(c for c in filtrado["actions"] if c["from"] == 15)
        self.assertEqual(en_curso["to"], 20)
        self.assertFalse(any(c["from"] >= 20 or c["to"] > 20 for c in filtrado["actions"]))
        self.assertTrue(any(s["cue"]["from"] == 30 and s["reason"] == "game_ended"
                            for s in filtrado["skipped"]))

    def test_tiempo_tras_concretar_duracion_sin_inventarla(self):
        m = _modelo_sintetico([], [], victoria="", finalizacion="cuando se agota el tiempo")
        p = compilar(m)
        self.assertNotIn("at", p["end"])
        # La duración la concreta el docente/la ficha; aquí 50 como ejemplo.
        p["end"]["at"] = 50
        res = _run_state(_payload(p, [{"id": 1, "role": "participante"}], [
            {"op": "filterActions", "cues": [
                {"player": 1, "action": "correr", "from": 40, "to": 70},
                {"player": 1, "action": "correr", "from": 60, "to": 80},
            ]},
        ]))
        filtrado = res["out"][0]
        self.assertTrue(res["ended"])
        self.assertEqual(res["snapshot"]["endReason"], "time")
        self.assertEqual(res["snapshot"]["endedAt"], 50)
        self.assertEqual(len(filtrado["actions"]), 1)
        self.assertEqual(filtrado["actions"][0]["to"], 50)
        self.assertTrue(any(s["reason"] == "game_ended" for s in filtrado["skipped"]))


if __name__ == "__main__":
    unittest.main()
