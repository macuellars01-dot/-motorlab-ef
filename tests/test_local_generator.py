"""Pruebas del generador local determinista (proveedor simulado).

Compone con las primitivas universales y valida con el contrato; si la
dinámica no está soportada informa la capacidad faltante en lugar de
inventar una representación.
"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
import local_generator as lg
import diagram_contract

GAME = {"id": "test-1", "title": "Juego de prueba",
        "description": "En círculo se pasan la pelota entre ellos.",
        "material": "1 pelota", "organization": "Todo el grupo en círculo"}


class GeneratorTests(unittest.TestCase):
    def _valid_proposal(self, proposal):
        self.assertEqual(proposal["format"], "ludomundo-diagram-v1")
        self.assertLessEqual(len(proposal["items"]), 100)
        for item in proposal["items"]:
            self.assertIn(item["kind"], ("blue", "red", "ball", "cone", "bench", "hoop"))
            for key in ("x", "y"):
                self.assertTrue(15 <= item[key] <= 585, f"{key} fuera de rango")
        for cue in proposal["actions"]:
            self.assertIn(cue["action"], diagram_contract.ACTION_CHANNELS)
            self.assertTrue(0 <= cue["from"] < cue["to"] <= 100)
        # Sin conflictos de canales (contrato común).
        per = {}
        for cue in proposal["actions"]:
            per.setdefault(cue["player"], []).append(cue)
        for cues in per.values():
            for i, a in enumerate(cues):
                for b in cues[i + 1:]:
                    self.assertFalse(diagram_contract.action_conflict(a, b),
                                     f"conflicto: {a} vs {b}")

    def test_circulo_con_pases(self):
        result = lg.generate_diagram(GAME, 8)
        self.assertFalse(result["gaps"], result["gaps"])
        proposal = result["proposal"]
        self._valid_proposal(proposal)
        self.assertEqual(sum(1 for o in proposal["items"] if o["kind"] in ("blue", "red")), 8)
        ball = [o for o in proposal["items"] if o["kind"] == "ball"]
        self.assertEqual(len(ball), 1)
        self.assertGreaterEqual(len(ball[0]["passSequence"]), 1)
        self.assertTrue(any(c["action"] == "throw" for c in proposal["actions"]))
        self.assertTrue(any(c["action"] == "catch" for c in proposal["actions"]))

    def test_fila_relevos_con_trayectoria_temporizada(self):
        game = {**GAME, "description": "Por relevos en filas corren hasta el final y vuelven.",
                "organization": "Grupos en filas", "material": "conos"}
        result = lg.generate_diagram(game, 12)
        self.assertFalse(result["gaps"], result["gaps"])
        proposal = result["proposal"]
        self._valid_proposal(proposal)
        self.assertEqual([sum(o["kind"] == color for o in proposal["items"]) for color in ("blue", "red")], [6, 6])
        runners = [o for o in proposal["items"] if o.get("path")]
        self.assertGreaterEqual(len(runners), 2)
        self.assertTrue(all("at" in p for p in runners[0]["path"]))
        self.assertTrue(any(c["action"] == "run" for c in proposal["actions"]))

    def test_parejas_con_gestos_simetricos(self):
        game = {**GAME, "description": "Por parejas enfrentadas imitan gestos.",
                "organization": "Parejas", "material": "—"}
        result = lg.generate_diagram(game, 10)
        proposal = result["proposal"]
        self._valid_proposal(proposal)
        self.assertEqual(sum(1 for o in proposal["items"] if o["kind"] in ("blue", "red")), 10)
        self.assertTrue(any(c["action"].startswith("reach_") for c in proposal["actions"]))

    def test_campos_con_red_de_bancos(self):
        game = {**GAME, "description": "Dos equipos a ambos lados se pasan el balón por encima del banco.",
                "organization": "Dos campos", "material": "balón y bancos"}
        result = lg.generate_diagram(game, 12)
        self.assertFalse(result["gaps"], result["gaps"])
        proposal = result["proposal"]
        self._valid_proposal(proposal)
        self.assertEqual(sum(1 for o in proposal["items"] if o["kind"] == "bench"), 3)
        ball = [o for o in proposal["items"] if o["kind"] == "ball"]
        self.assertEqual(len(ball), 1)

    def test_aro_vertical_recuperado_de_las_plantillas(self):
        game = {**GAME, "description": "Un compañero sostiene el aro vertical y los demás lo atraviesan agachados.",
                "material": "aros", "organization": "Dos filas"}
        result = lg.generate_diagram(game, 8)
        self.assertFalse(result["gaps"], result["gaps"])
        proposal = result["proposal"]
        self._valid_proposal(proposal)
        actions = [c["action"] for c in proposal["actions"]]
        self.assertIn("hold_hoop_vertical", actions)
        self.assertIn("pass_through_hoop", actions)
        # Los aros se sostienen: un transporte por aro hacia su sostenedor.
        hoops = [i for i, o in enumerate(proposal["items"]) if o["kind"] == "hoop"]
        carried = {t["item"] for t in proposal["transports"]}
        self.assertTrue(set(hoops) <= carried, "aros sin sostenedor")

    def test_bote_recuperado_de_las_plantillas(self):
        game = {**GAME, "description": "Botando un balón recorren la calle y vuelven.",
                "material": "balones", "organization": "Filas"}
        result = lg.generate_diagram(game, 8)
        self.assertFalse(result["gaps"], result["gaps"])
        proposal = result["proposal"]
        self._valid_proposal(proposal)
        self.assertTrue(any(c["action"] == "bounce" for c in proposal["actions"]))
        balls = [i for i, o in enumerate(proposal["items"]) if o["kind"] == "ball"]
        carried = {t["item"] for t in proposal["transports"]}
        self.assertTrue(set(balls) <= carried, "balones sin transporte (bote)")

    def test_sin_ficha(self):
        result = lg.generate_diagram({}, 8)
        self.assertIsNone(result["proposal"])
        self.assertEqual(result["gaps"][0]["kind"], "game")


if __name__ == "__main__":
    unittest.main()
