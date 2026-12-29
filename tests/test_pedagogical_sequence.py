"""Contrato y ejecución P1/P2/P3 sin red ni proveedor."""
import copy
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from pedagogical import limpiar_modelo  # noqa: E402
from pedagogical_sequence import CoordinationError, compilar, compilar_solicitud  # noqa: E402


def model():
    state = {"schema": "ludomundo.state.v1", "rules": [
        {"id": "capture", "on": "touch", "actorRole": "opponent", "targetRole": "runner",
         "effects": [{"type": "eliminate", "target": "target"}]}],
        "victory": [{"id": "last", "type": "last_active", "roles": ["runner"]}],
        "end": {"type": "victory"}, "actionEvents": []}
    extension = {"schema": "ludomundo.coordination.v1",
        "participants": [{"id": "a", "role": "runner", "sceneId": 1},
                         {"id": "b", "role": "runner", "sceneId": 2},
                         {"id": "c", "role": "opponent", "sceneId": 3}],
        "materials": [{"id": "ball", "kind": "balon", "role": "ball",
                       "initial": {"status": "available"}, "relations": []}],
        "state": state, "compile_space": True,
        "steps": [
            {"id": "pick", "kind": "material", "type": "pick", "actor": "a", "material": "ball", "from": 0, "to": 5},
            {"id": "carry", "kind": "material", "type": "carry", "actor": "a", "material": "ball", "from": 5, "to": 15, "after": ["pick"]},
            {"id": "run_a", "kind": "motion", "action": "run", "actor": "a", "from": 5, "to": 15},
            {"id": "run_b", "kind": "motion", "action": "run", "actor": "b", "from": 5, "to": 15},
            {"id": "relay", "kind": "material", "type": "deliver", "actor": "$turn", "toActor": "$next", "material": "ball", "from": 15, "to": 20,
             "turns": [{"actor": "a", "next": "b", "offset": 0}], "after": ["carry"]},
            {"id": "cycle", "kind": "material", "type": "carry", "actor": "b", "material": "ball", "from": 20, "to": 25,
             "repeat": {"count": 2, "interval": 5}, "after": ["relay"],
             "conditions": [{"type": "role", "participant": "b", "role": "runner"}, {"type": "possession", "material": "ball", "participant": "b"}]},
            {"id": "capture", "kind": "state", "event": "touch", "actor": "c", "target": "a", "from": 31, "to": 32,
             "after": ["cycle"]},
            {"id": "late", "kind": "motion", "action": "run", "actor": "b", "from": 33, "to": 40},
        ]}
    for step in extension["steps"]:
        step["certainty"] = "confirmado"
    return {"schema": "ludomundo.pedagogical.v1", "participantes": {}, "roles": [],
            "materiales": [], "organizacion_espacial": {"topologia": {"valor": "línea", "certeza": "confirmado"},
            "recorridos_permitidos": {"valor": "línea", "certeza": "confirmado"}}, "coordinacion": extension}


def execute(plan, scene, signals=None):
    node = shutil.which("node")
    if not node:
        raise unittest.SkipTest("node no disponible")
    script = r'''
const fs=require('node:fs');
require('./studio-engine/contract.js');require('./studio-engine/state.js');require('./studio-engine/navigation.js');require('./studio-engine/materials.js');
const seq=require('./studio-engine/sequence.js');
const x=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(seq.execute(x.plan,x.scene,{signals:x.signals})));
'''
    proc = subprocess.run([node, "-e", script], cwd=ROOT, input=json.dumps({"plan": plan, "scene": scene, "signals": signals or []}),
                          text=True, capture_output=True, check=True, timeout=30)
    return json.loads(proc.stdout)


def scene():
    return [{"kind": "alumno", "id": 1, "x": 120, "y": 240, "path": [{"x": 260, "y": 240}], "motionCues": []},
            {"kind": "alumno", "id": 2, "x": 260, "y": 240, "path": [{"x": 400, "y": 240}], "motionCues": []},
            {"kind": "alumno", "id": 3, "x": 400, "y": 240, "path": [], "motionCues": []},
            {"kind": "balon", "id": 4, "materialId": "ball", "x": 120, "y": 240, "path": []}]


class SequenceTests(unittest.TestCase):
    def test_explicit_control_remains_distinct_from_hand_possession(self):
        m = model()
        c = m["coordinacion"]
        c["state"] = None
        c["compile_space"] = False
        c["materials"] = [{"id": "stick", "kind": "pica", "role": "tool", "initial": {"status": "available"}},
                          {"id": "tennis", "kind": "pelota_tenis", "role": "ball", "initial": {"status": "available"}}]
        c["steps"] = [
            {"id": "pick", "kind": "material", "type": "pick", "actor": "a", "material": "stick", "from": 0, "to": 5, "certainty": "confirmado"},
            {"id": "guide", "kind": "material", "type": "conduct", "actor": "a", "material": "tennis", "tool": "stick", "style": "strike", "contactMode": "control", "from": 5, "to": 15, "after": ["pick"], "certainty": "confirmado"}]
        board = scene()[:3] + [{"kind": "pica", "id": 4, "materialId": "stick", "x": 120, "y": 240, "path": []},
                                {"kind": "pelota_tenis", "id": 5, "materialId": "tennis", "x": 120, "y": 240, "path": []}]
        result = execute(compilar(m), board)
        self.assertTrue(all(s["applied"] for s in result["trace"]))
        self.assertEqual(result["materials"]["stick"]["holder"], "a")
        self.assertIsNone(result["materials"]["tennis"]["holder"])
        self.assertEqual(result["controls"][0]["tool"], "stick")
        self.assertTrue(any("3D" in n for n in result["notices"]))
        self.assertNotIn("carryCues", result["objects"][-1])
        c["steps"][0]["contactMode"] = None
        with self.assertRaises(CoordinationError):
            compilar(m)

    def test_solicitud_de_compilacion_local_y_limites(self):
        m = model()
        self.assertEqual(compilar_solicitud({"model": m})["plan"], compilar(m))
        for value in ({}, {"model": {}}, {"model": m, "other": True},
                      {"model": {"schema": "ludomundo.pedagogical.v1", "extra": "x" * 250001}}):
            with self.assertRaises(CoordinationError):
                compilar_solicitud(value)

    def test_legacy_and_extension_are_preserved(self):
        original = model()
        before = copy.deepcopy(original)
        self.assertEqual(limpiar_modelo(original)["coordinacion"], original["coordinacion"])
        plan = compilar(original)
        self.assertEqual(original, before)
        self.assertTrue(plan["ready"])
        self.assertEqual(compilar({})["legacy"], True)
        self.assertFalse(compilar({})["ready"])
        with self.assertRaises(CoordinationError):
            compilar({"coordinacion": None})

    def test_runtime_turns_cycles_possession_and_end(self):
        p = compilar(model())
        r = execute(p, scene())
        by = {x["id"]: x for x in r["trace"]}
        self.assertTrue(all(by[x]["applied"] for x in ["pick", "carry", "relay", "cycle#1.1", "cycle#1.2", "capture"]))
        self.assertEqual(by["late"]["reason"], "actor_no_disponible")
        self.assertEqual(r["materials"]["ball"]["holder"], "b")
        self.assertIn(2, [cue["player"] for cue in r["objects"][-1].get("carryCues", [])])
        self.assertEqual(r["state"]["endedAt"], 32)
        self.assertEqual(r["state"]["winners"], [2])
        self.assertEqual(next(p for p in r["state"]["participants"] if p["id"] == 1)["status"], "eliminated")
        self.assertTrue(r["routes"])
        self.assertEqual(r["objects"][0]["motionCues"][0]["from"], 5)
        self.assertEqual(r["objects"][1]["motionCues"][0]["from"], 5)

    def test_unknown_and_false_conditions_do_not_execute(self):
        m = model()
        m["coordinacion"]["steps"][0]["conditions"] = [{"type": "unknown", "description": "condición ausente"}]
        r = execute(compilar(m), scene())
        self.assertEqual(r["trace"][0]["reason"], "condicion_no_cumplida_o_desconocida")
        self.assertFalse(next(x for x in r["trace"] if x["id"] == "carry")["applied"])
        m["coordinacion"]["unknown"] = ["finalización sin confirmar"]
        self.assertFalse(compilar(m)["ready"])

    def test_reject_undefined_turns_cycles_and_dependencies(self):
        for change in (lambda c: c["steps"][5]["repeat"].update(count=None),
                       lambda c: c["steps"][4]["turns"][0].pop("next"),
                       lambda c: c["steps"][1].update(after=["late"]),
                       lambda c: c["steps"][0].pop("certainty"),
                       lambda c: c["steps"][4].update(toActor=None),
                       lambda c: c.update(state=None)):
            m = model()
            change(m["coordinacion"])
            with self.assertRaises(CoordinationError):
                compilar(m)

    def test_reference_fixtures_remain_independent_and_legacy(self):
        refs = json.loads((ROOT / "tests/pedagogical-referencias-modelos.json").read_text())["modelos"]
        for ref in refs:
            self.assertTrue(compilar(ref)["legacy"])
            self.assertFalse(compilar(ref)["ready"])
        source = (ROOT / "backend/pedagogical_sequence.py").read_text().lower()
        self.assertNotIn("82d0379e", source)
        self.assertNotIn("aae70fa3", source)

    def test_reference_with_progressive_opposition(self):
        refs = json.loads((ROOT / "tests/pedagogical-referencias-modelos.json").read_text())["modelos"]
        m = copy.deepcopy(refs[1])
        m["coordinacion"] = {"schema": "ludomundo.coordination.v1", "compile_space": True,
          "participants": [{"id": "chaser", "role": "perseguidor", "sceneId": 1},
                           {"id": "one", "role": "perseguido", "sceneId": 2},
                           {"id": "two", "role": "perseguido", "sceneId": 3},
                           {"id": "three", "role": "perseguido", "sceneId": 4}],
          "materials": [],
          "state": {"schema": "ludomundo.state.v1", "rules": [
              {"id": "touch", "on": "touch", "actorRole": "perseguidor", "targetRole": "perseguido",
               "effects": [{"type": "eliminate", "target": "target"}]}],
              "victory": [{"type": "last_active", "roles": ["perseguido"]}], "end": {"type": "victory"}},
          "steps": [
            {"id": "run1", "kind": "motion", "action": "run", "actor": "one", "from": 0, "to": 80},
            {"id": "run2", "kind": "motion", "action": "run", "actor": "two", "from": 0, "to": 80},
            {"id": "run3", "kind": "motion", "action": "run", "actor": "three", "from": 0, "to": 80},
            {"id": "touch1", "kind": "state", "event": "touch", "actor": "chaser", "target": "one", "from": 20, "to": 21},
            {"id": "touch2", "kind": "state", "event": "touch", "actor": "chaser", "target": "two", "from": 40, "to": 41},
          ]}
        for s in m["coordinacion"]["steps"]:
            s["certainty"] = "confirmado"
        pupils = [{"kind": "alumno", "id": i, "x": 400, "y": 90,
                   "path": [{"x": 400, "y": 390}], "motionCues": []} for i in range(1, 5)]
        p = compilar(m)
        self.assertTrue(any(e["kind"] == "diameter_lane" for e in p["space"]["edges"]))
        r = execute(p, pupils)
        self.assertEqual(r["state"]["winners"], [4])
        self.assertEqual(r["state"]["endedAt"], 41)
        self.assertEqual([x["to"] for x in r["objects"][1]["motionCues"]], [21])
        self.assertEqual([x["to"] for x in r["objects"][2]["motionCues"]], [41])

    def test_reference_with_turn_handoff_and_final_goal(self):
        refs = json.loads((ROOT / "tests/pedagogical-referencias-modelos.json").read_text())["modelos"]
        m = copy.deepcopy(refs[0])
        mats = [{"id": "station", "kind": "chino", "role": "station", "initial": {"status": "placed"}},
                {"id": "tennis", "kind": "pelota_tenis", "role": "ball", "initial": {"status": "supported", "restsOn": "station"}},
                {"id": "large", "kind": "balon_baloncesto", "role": "ball", "initial": {"status": "available"}},
                {"id": "stick", "kind": "pica", "role": "tool", "initial": {"status": "available"}},
                {"id": "goal", "kind": "porteria", "role": "goal", "initial": {"status": "placed"}}]
        for x in mats:
            x["relations"] = []
        steps = [
            {"id": "stick_pick", "kind": "material", "type": "pick", "actor": "first", "material": "stick", "from": 0, "to": 5},
            {"id": "ball_pick", "kind": "material", "type": "pick", "actor": "first", "material": "tennis", "from": 5, "to": 10, "after": ["stick_pick"]},
            {"id": "conduct", "kind": "material", "type": "conduct", "actor": "first", "material": "tennis", "tool": "stick", "style": "strike", "from": 10, "to": 20, "after": ["ball_pick"]},
            {"id": "strike", "kind": "material", "type": "strike", "actor": "first", "material": "tennis", "tool": "stick", "target": "goal", "from": 20, "to": 30, "after": ["conduct"]},
            {"id": "handoff", "kind": "material", "type": "deliver", "actor": "first", "toActor": "last", "material": "stick", "from": 30, "to": 40, "after": ["strike"]},
            {"id": "kick", "kind": "material", "type": "throw", "actor": "last", "material": "large", "target": "goal", "style": "kick", "stateEvent": "final_goal", "from": 40, "to": 50, "after": ["handoff"]},
        ]
        for s in steps:
            s["certainty"] = "confirmado"
        m["coordinacion"] = {"schema": "ludomundo.coordination.v1", "participants": [
            {"id": "first", "role": "jugador_corriente", "sceneId": 1},
            {"id": "last", "role": "ultimo_jugador", "sceneId": 2}], "materials": mats, "steps": steps,
            "state": {"schema": "ludomundo.state.v1", "rules": [
                {"id": "goal", "on": "final_goal", "effects": [{"type": "achieve", "objective": "end"}]}],
                "victory": [{"type": "objective", "objective": "end"}], "end": {"type": "victory"}}}
        board = [{"kind": "alumno", "id": 1, "x": 100, "y": 100, "path": [], "motionCues": []},
                 {"kind": "alumno", "id": 2, "x": 100, "y": 150, "path": [], "motionCues": []}]
        board += [{"kind": x["kind"], "id": i + 3, "materialId": x["id"], "x": 100 + 50 * i, "y": 100, "path": []} for i, x in enumerate(mats)]
        r = execute(compilar(m), board)
        self.assertTrue(all(s["applied"] for s in r["trace"]), r["trace"])
        self.assertEqual(r["materials"]["stick"]["holder"], "last")
        self.assertEqual(r["materials"]["large"]["restsOn"], "goal")
        self.assertEqual(r["state"]["endedAt"], 50)

    def test_cooperation_signals_and_unknown_rules(self):
        m = model()
        c = m["coordinacion"]
        c["materials"] = [{"id": "mat", "kind": "colchoneta", "role": "object", "initial": {"status": "placed"}}]
        c["state"] = None
        c["steps"] = [
            {"id": "joint", "kind": "material", "type": "co_carry", "actor": "a", "coActor": "b", "material": "mat", "from": 0, "to": 10, "certainty": "confirmado", "conditions": [{"type": "signal", "signal": "start"}]},
            {"id": "mystery", "kind": "motion", "action": "run", "actor": "c", "from": 20, "to": 30, "certainty": "no_determinable"}]
        board = scene()[:3] + [{"kind": "colchoneta", "id": 5, "materialId": "mat", "x": 120, "y": 240, "path": []}]
        r = execute(compilar(m), board, [{"id": "start", "at": 0}])
        self.assertTrue(r["trace"][0]["applied"])
        self.assertEqual(r["materials"]["mat"]["coHolders"], ["b"])
        self.assertEqual(r["trace"][1]["reason"], "regla_no_determinable")
        self.assertEqual(execute(compilar(m), board)["trace"][0]["reason"], "condicion_no_cumplida_o_desconocida")

    def test_role_changes_control_future_behaviour(self):
        m = model()
        c = m["coordinacion"]
        c["materials"] = []
        c["state"] = {"schema": "ludomundo.state.v1", "rules": [
            {"id": "change", "on": "change", "effects": [{"type": "set_role", "target": "target", "role": "guide"}]}],
            "victory": [], "end": {"type": "manual"}}
        c["steps"] = [
            {"id": "change", "kind": "state", "event": "change", "actor": "c", "target": "b", "from": 0, "to": 10, "certainty": "confirmado"},
            {"id": "guide", "kind": "motion", "action": "run", "actor": "b", "from": 10, "to": 20, "certainty": "confirmado", "after": ["change"],
             "conditions": [{"type": "role", "participant": "b", "role": "guide"}]},
            {"id": "old_role", "kind": "motion", "action": "run", "actor": "b", "from": 20, "to": 30, "certainty": "confirmado",
             "conditions": [{"type": "role", "participant": "b", "role": "runner"}]}]
        r = execute(compilar(m), scene()[:3])
        self.assertTrue(r["trace"][1]["applied"])
        self.assertFalse(r["trace"][2]["applied"])
        self.assertEqual(next(p for p in r["state"]["participants"] if p["id"] == 2)["role"], "guide")

    def test_unverified_overlaps_and_unknown_topology_fail_closed(self):
        m = model()
        c = m["coordinacion"]
        c["steps"][0]["to"] = 35
        c["steps"][1]["after"] = []
        c["steps"][5]["after"] = []
        c["steps"][6]["after"] = []
        r = execute(compilar(m), scene())
        self.assertEqual(r["trace"][0]["reason"], "transicion_de_estado_simultanea_no_verificada")
        m = model()
        m["organizacion_espacial"]["topologia"]["certeza"] = "no_determinable"
        p = compilar(m)
        self.assertFalse(p["ready"])
        self.assertIsNone(p["space"])


if __name__ == "__main__":
    unittest.main()
