"""Simulated provider replies for catalogue-based scenes; never call Gemini."""
import json
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"backend"))
from ludo_ai import chat, validate_choreography, validate_action_timeline, AIValidationError

def item(kind,x,y,*points):
    return dict(kind=kind,x=x,y=y,path=[dict(x=a,y=b) for a,b in points])
def cue(player,action,a,b):
    return dict(player=player,action=action,**{"from":a,"to":b})
def carry(item,player,a,b):
    return dict(item=item,player=player,**{"from":a,"to":b})
def proposal(gid,items,actions,transports=()):
    return dict(format="ludomundo-diagram-v1",gameId=gid,items=items,actions=actions,transports=list(transports))

def fixtures():
    mirror=proposal("120j-007",[item("blue" if i%2==0 else "red",100+i*55,100) for i in range(8)],
                    [cue(i,a,j*20,(j+1)*20) for i in range(8) for j,a in enumerate(("arms","jump","crouch","reach_left","balance_right"))])
    scarf=proposal("120j-028",[
        item("blue",100,170,(285,170),(100,170)),item("red",470,185,(285,185),(135,185)),
        item("blue",80,120),item("blue",80,220),item("red",500,120),item("red",500,220),
        item("scarf",285,170)],
        [cue(0,"run",0,100),cue(1,"run",0,100),cue(0,"pick",45,55),cue(1,"arms",15,30)],
        [carry(6,0,50,100)])
    # Only the first pass, not ten flights with a falsely duplicated ball.
    ball=item("ball",100,100,(250,100));ball.update(start=30,end=50,passLink={"from":0,"to":1})
    passes=proposal("120j-025",[item("blue",100,100),item("blue",250,100),item("red",160,210,(200,210)),ball],
                    [cue(0,"throw",15,40),cue(1,"catch",45,60),cue(2,"run",0,100),cue(2,"arms",10,30)])
    grid=proposal("120j-034",[item("blue",100,100,(250,100)),item("red",500,250,(350,250)),item("scarf",100,100),item("scarf",500,250)]+
                   [item("hoop",x,y) for x in (250,300,350) for y in (100,175,250)],
                   [cue(0,"run",0,85),cue(1,"run",0,85)],[carry(2,0,0,100),carry(3,1,0,100)])
    # The current format cannot express a shared two-person physical attachment.
    # This fixture verifies concurrent movement of picas and a single ball path;
    # it is not acceptance of the full game's mechanics.
    move=proposal("120j-100",[item("blue",100,120,(430,120)),item("red",100,160,(430,160)),
                   item("stick",100,120),item("stick",100,160),item("ball",100,140,(430,140))],
                   [cue(0,"walk",0,100),cue(1,"walk",0,100)],[carry(2,0,0,100),carry(3,1,0,100)])
    return [mirror,scarf,passes,grid,move]

class ChannelTests(unittest.TestCase):
    def test_catalogue_proposals_once(self):
        games={g["id"]:g for g in json.loads((ROOT/"data/games.json").read_text())}
        for scene in fixtures():
            gid=scene["gameId"]
            with self.subTest(gid=gid),patch("providers.generate",return_value={"reply":"Prueba","proposal":deepcopy(scene)}) as generate:
                request=dict(operation="generate_diagram",students=sum(o["kind"] in ("blue","red") for o in scene["items"]),
                             animated=True,choreography=True,provider="auto",catalog=[games[gid]],prompt="Primera fase de demostración fiel a la ficha.")
                result=chat(request)
                generate.assert_called_once()
                self.assertEqual(generate.call_args.args[0],"gemini")
                self.assertEqual(result["proposal"]["gameId"],gid)
                self.assertTrue(validate_choreography(result["proposal"],True))
                if gid=="120j-028":
                    self.assertIn(cue(0,"run",55,100),result["proposal"]["actions"])
                    self.assertIn(cue(0,"run",0,45),result["proposal"]["actions"])
                    self.assertIn(cue(1,"run",0,100),result["proposal"]["actions"])
                    self.assertTrue(result["choreographyRepairs"])
                    self.assertEqual(result["proposal"]["transports"],scene["transports"])
    def test_limit_and_conflicts(self):
        cues=[{"action":"arms","from":i,"to":i+1} for i in range(40)]
        validate_action_timeline(cues,1)
        with self.assertRaisesRegex(AIValidationError,"máximo 60"):
            validate_action_timeline(cues*2,1)
        with self.assertRaisesRegex(AIValidationError,"Alumno 7.*run.*walk.*legs"):
            validate_action_timeline([{"action":"run","from":0,"to":30},{"action":"walk","from":10,"to":40}],7)
        validate_action_timeline([{"action":"run","from":0,"to":100},{"action":"arms","from":10,"to":40},{"action":"turn","from":15,"to":30}],1)

    def test_pass_sequence_shared_carry_and_peto(self):
        import types
        from ludo_ai import validate_diagram_items
        # Multi-pass sequence (e.g., 10 pases) validated in both server and AI layers.
        seq_ball = item("ball", 100, 100)
        seq_ball["passSequence"] = [
            {"from": 0, "to": 1, "start": 10, "end": 25},
            {"from": 1, "to": 2, "start": 30, "end": 45},
            {"from": 2, "to": 0, "start": 55, "end": 75},
        ]
        items = [item("blue", 100, 100), item("blue", 250, 100), item("red", 180, 220), seq_ball, item("peto", 90, 90)]
        validate_diagram_items(items)
        # Shared two-person carry (e.g., La Mudanza) validated in ludo_ai.
        shared = proposal("120j-100",
            [item("blue", 100, 120, (420, 120)), item("red", 100, 160, (420, 160)), item("ball", 100, 140)],
            [cue(0, "walk", 0, 100), cue(1, "walk", 0, 100)],
            [{"item": 2, "player": 0, "coPlayer": 1, "from": 0, "to": 100}])
        self.assertTrue(validate_choreography(shared, True))
        # Hoop spinning around the waist while running requires a linked hoop.
        hoop_run = proposal("120j-025",
            [item("blue",100,120,(420,120)),item("hoop",100,120)],
            [cue(0,"run",0,100),cue(0,"hoop_spin",0,100)],
            [carry(1,0,0,100)])
        self.assertTrue(validate_choreography(hoop_run, True))
        without_hoop = deepcopy(hoop_run)
        without_hoop["transports"] = []
        with self.assertRaisesRegex(AIValidationError, "giro de aro"):
            validate_choreography(without_hoop, True)
        # Reject self-partner shared carry.
        bad_shared = deepcopy(shared)
        bad_shared["transports"][0]["coPlayer"] = 0
        with self.assertRaises(AIValidationError):
            validate_choreography(bad_shared, True)
        # Reject overlapping passSequence flights.
        bad_seq = deepcopy(items)
        bad_seq[3]["passSequence"][1]["start"] = 20
        with self.assertRaises(AIValidationError):
            validate_diagram_items(bad_seq)
        # Server scene validation accepts valid passSequence, shared carry, and peto (and rejects conflicts).
        stubs = {}
        if "psycopg" not in sys.modules:
            pg = types.ModuleType("psycopg")
            pg_types = types.ModuleType("psycopg.types")
            pg_json = types.ModuleType("psycopg.types.json")
            pg_json.Jsonb = lambda x: x
            stubs = {"psycopg": pg, "psycopg.types": pg_types, "psycopg.types.json": pg_json}
        with patch.dict(sys.modules, stubs), patch.dict("os.environ", {"MOTORLAB_TOKEN": "t" * 40}):
            from server import validate_scene
            validate_scene({"name": "Test", "gameId": "120j-025", "title": "Pases", "duration": 10, "speed": 1, "loop": False, "objects": [
                {"id": 1, "kind": "alumno", "color": "#38bdf8", "x": 100, "y": 100, "path": []},
                {"id": 2, "kind": "alumno", "color": "#fb7185", "x": 260, "y": 100, "path": []},
                {"id": 3, "kind": "balon", "color": "#ffffff", "x": 100, "y": 100, "path": [],
                 "passSequence": [{"from": 1, "to": 2, "start": 10, "end": 40}, {"from": 2, "to": 1, "start": 50, "end": 80}]},
                {"id": 4, "kind": "peto", "color": "#22c55e", "x": 100, "y": 100, "path": [],
                 "carryCues": [{"player": 1, "coPlayer": 2, "from": 0, "to": 100}]},
            ]})
            with self.assertRaises(ValueError):
                validate_scene({"name": "Test", "gameId": "120j-025", "title": "Pases", "duration": 10, "speed": 1, "loop": False, "objects": [
                    {"id": 1, "kind": "alumno", "color": "#38bdf8", "x": 100, "y": 100, "path": []},
                    {"id": 2, "kind": "peto", "color": "#22c55e", "x": 100, "y": 100, "path": [],
                     "carryCues": [{"player": 1, "coPlayer": 1, "from": 0, "to": 100}]},
                ]})

if __name__=="__main__":
    unittest.main()
