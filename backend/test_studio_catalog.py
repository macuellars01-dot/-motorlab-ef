import os
import sys
import types
import unittest
import io
import json
from email.message import Message
import studio_catalog as sc
from ludo_ai import validate_action_timeline, validate_choreography, AIValidationError

# El servidor importa psycopg solo para sus endpoints de base de datos; estas
# pruebas validan contrato de catálogo/escena sin conexión a PostgreSQL.
if "psycopg" not in sys.modules:
    fake = types.ModuleType("psycopg")
    fake.connect = lambda *a, **k: (_ for _ in ()).throw(fake.Error("sin base de datos en pruebas"))
    fake.Error = Exception
    pgtypes = types.ModuleType("psycopg.types")
    pgjson = types.ModuleType("psycopg.types.json")
    pgjson.Jsonb = lambda value: value
    sys.modules["psycopg"] = fake
    sys.modules["psycopg.types"] = pgtypes
    sys.modules["psycopg.types.json"] = pgjson
os.environ.setdefault("MOTORLAB_TOKEN", "x" * 43)
import server

class StudioCatalogTests(unittest.TestCase):
    def test_pedagogical_endpoint_requires_token_and_compiles_without_database(self):
        def request(payload, token):
            data = json.dumps(payload).encode()
            handler = object.__new__(server.Handler)
            handler.command = "POST"
            handler.headers = Message()
            handler.headers["Content-Type"] = "application/json"
            handler.headers["Content-Length"] = str(len(data))
            handler.headers["X-MotorLab-Token"] = token
            handler.rfile = io.BytesIO(data)
            sent = []
            handler.send = lambda code, body: sent.append((code, body))
            handler.api("/api/studio/compile-pedagogical")
            return sent[0]

        self.assertEqual(request({"model": {}}, "incorrecto")[0], 401)
        self.assertEqual(request({"model": {}}, server.TOKEN.decode())[0], 400)
        code, result = request({"model": {"schema": "ludomundo.pedagogical.v1"}}, server.TOKEN.decode())
        self.assertEqual(code, 200)
        self.assertTrue(result["plan"]["legacy"])
        self.assertFalse(result["plan"]["ready"])

    def test_catalog_valid_and_complete(self):
        self.assertEqual(sc.validate_catalog(), [])
        self.assertGreaterEqual(len(sc.MATERIALS), 33)
        self.assertGreaterEqual(len(sc.ACTIONS), 37)
        for material in sc.MATERIALS.values():
            for key in ("id","label","synonyms","model","dimensions","scale","weightKg",
                        "physics","colors","grips","contacts","compatibleActions",
                        "compatibility","editable","license","optimized"):
                self.assertIn(key, material, material["id"])
            self.assertTrue(material["synonyms"])
            self.assertTrue(set(material["compatibility"]) == {"board2d","threeD","realisticEngine"})
            for action in material["compatibleActions"]:
                self.assertIn(action, sc.ACTIONS, material["id"])
        self.assertIn("valla", sc.MATERIALS)
        self.assertIn("peto", sc.MATERIALS)
        self.assertIn("churro", sc.MATERIALS)
        self.assertEqual(sc.find_material("Se usan 4 vallas"), "valla")
        self.assertEqual(sc.find_material("Se usan cuerdas"), "cuerda")

    def test_scene_accepts_new_materials_props_and_actions(self):
        data = dict(name="Prueba", gameId="g", title="T", duration=8, objects=[
            dict(id=1, kind="alumno", color="#38bdf8", x=100, y=100, path=[dict(x=300,y=100)],
                 start=0, end=100, motionCues=[dict(action="run",**{"from":0,"to":30}),dict(action="hurdle",**{"from":30,"to":70}),dict(action="run",**{"from":70,"to":100})]),
            dict(id=2, kind="valla", color="#f97316", x=200, y=100, path=[],
                 props=dict(width=1.1,height=.5,depth=.2,weightKg=2.5,friction=.8,restitution=.1,soft=False)),
            dict(id=3, kind="cuerda", color="#fda4af", x=100, y=150, path=[],
                 carryCues=[dict(player=1,**{"from":0,"to":100})]),
        ])
        server.validate_scene(data)
        self.assertIn("valla", sc.STUDIO_KINDS)
        self.assertIn("cuerda", sc.CARRYABLE_KINDS)
        validate_action_timeline(data["objects"][0]["motionCues"], 1)
        bad = {**data, "objects": [*data["objects"][:2], {**data["objects"][1], "id": 4, "props": {"width": 99}}]}
        with self.assertRaises(ValueError):
            server.validate_scene(bad)

    def test_generic_action_requirements(self):
        items=[dict(kind="blue",x=100,y=100,path=[]),dict(kind="cuerda",x=100,y=100,path=[])]
        proposal=dict(items=items,actions=[dict(player=0,action="jump_rope",**{"from":0,"to":100})],transports=[])
        with self.assertRaises(AIValidationError):
            validate_choreography(proposal, True)
        proposal["transports"]=[dict(item=1,player=0,**{"from":0,"to":100})]
        self.assertTrue(validate_choreography(proposal, True))
        # New catalog action and material identifiers flow through the shared validator.
        items=[dict(kind="blue",x=100,y=100,path=[dict(x=200,y=100)]),dict(kind="valla",x=150,y=100,path=[])]
        proposal=dict(items=items,actions=[dict(player=0,action="hurdle",**{"from":20,"to":80})],transports=[])
        self.assertTrue(validate_choreography(proposal, True))

    def test_video_catalog_shared(self):
        import video_ai
        self.assertIn("valla", video_ai.MATERIALS)
        self.assertIn("peto", video_ai.MATERIALS)
        plan = dict(layout="spread", movement="none", materials={"valla": 2, "churro": 1})
        objects = video_ai.scene(plan, 4)
        self.assertEqual(sum(o["kind"] == "valla" for o in objects), 2)
        self.assertEqual(sum(o["kind"] == "churro" for o in objects), 1)
        self.assertIn("valla", video_ai.catalog_reference().lower())

if __name__ == "__main__":
    unittest.main()
