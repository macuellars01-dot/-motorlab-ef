import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import ludo_ai


def generate(game, students, counts):
    return ludo_ai.chat(dict(operation="generate_diagram", students=students,
                             animated=True, choreography=True, presentation=True,
                             counts=counts, provider="simulated", prompt="Representa la ronda",
                             catalog=[game]))["proposal"]


class LayoutTest(unittest.TestCase):
    def test_rows(self):
        for n in range(1, 61):
            p = generate(dict(id="test", description="Relevos en filas"), n, {})
            players = p["items"][:n]
            self.assertEqual(len({(o["x"], o["y"]) for o in players}), n)
            for o in players:
                self.assertTrue(all(q["y"] == o["y"] for q in o["path"]))

    def test_contest(self):
        for word, kind in (("pañuelo", "scarf"), ("balón", "ball")):
            for n in range(2, 61):
                p = generate(dict(id="test", description="Dos equipos. Se dice un número, "
                             f"corren hacia el centro para coger el {word} y volver."), n, {kind: 1})
                items = p["items"]
                self.assertEqual(len(items), n+1)
                self.assertEqual(sum(bool(o["path"]) for o in items), 2)
                self.assertEqual(items[-1]["kind"], kind)
                cue, = p["transports"]
                self.assertEqual(ludo_ai.board_position(items[cue["player"]], cue["from"]),
                                 (items[-1]["x"], items[-1]["y"]))


if __name__ == "__main__":
    unittest.main()
