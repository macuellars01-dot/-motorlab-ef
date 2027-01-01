import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import video_ai as video

BOUNCE = "Bota el balón con la mano"
FOOT = "Conduce la pelota con el pie"


class Video3D(unittest.TestCase):
    def run_case(self, action, certainty="observado", **changes):
        source = dict(kind="youtube", url="https://www.youtube.com/watch?v=abcdefghijk", start=0, end=12)
        plan = dict(layout="rows", movement="relay", lanes=1, materials={"ball": 1})
        plan.update(changes)
        result = dict(game=dict.fromkeys(video.FIELDS, "Actividad de prueba"), plan=plan,
                      pedagogical={"secuencia": [dict(paso=1, accion=action, certeza=certainty)]})
        with patch.object(video, "source", return_value=(source, None)), patch("providers.generate", return_value=result):
            return video.analyze({"students": 4}, b"test", [])

    def test_save(self):
        for action, skill in [(BOUNCE, "bounce"), (FOOT, "dribble")]:
            proposal = self.run_case(action)
            rows = []
            video.commit(dict(proposal, reviewed=True), b"test", [],
                         lambda records, insert_only: rows.extend(records))
            objects = rows[1]["data"]["objects"]
            self.assertEqual(objects, proposal["objects"])
            self.assertEqual([c["action"] for o in objects for c in o.get("motionCues", [])], [skill])

    def test_pass(self):
        result = self.run_case("Pase aéreo al compañero", movement="pass", layout="pairs")
        self.assertEqual(sum("passLink" in obj for obj in result["objects"]), 1)

    def test_hoop(self):
        for action, expected in [("Corre", False), ("Gira el aro en la cintura", True)]:
            result = self.run_case(action, materials={"hoop": 1})
            self.assertEqual(any("motionCues" in obj for obj in result["objects"]), expected)

    def test_uncertain(self):
        for action, certainty in [(BOUNCE, "inferido"), ("No "+BOUNCE, "observado"),
                                  (FOOT, "no_determinable"), (BOUNCE+" y "+FOOT, "observado")]:
            self.assertEqual(self.run_case(action, certainty)["plan"]["skill"], "none")

    def test_incompatible(self):
        self.assertEqual(self.run_case(FOOT, materials={})["plan"]["skill"], "none")
        self.assertEqual(self.run_case(FOOT, skill="bounce")["plan"]["skill"], "bounce")
        self.assertEqual(self.run_case(BOUNCE, movement="none")["plan"]["skill"], "none")


if __name__ == "__main__":
    unittest.main()
