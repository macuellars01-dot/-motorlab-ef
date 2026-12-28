"""Equivalencia Python ⇄ JavaScript de las primitivas del motor.

Compara backend/engine_primitives.py con los fixtures dorados generados por
tests/engine/primitive-fixtures.cjs desde studio-engine/planner.js. Si un
cambio rompe la equivalencia, hay que actualizar AMBAS implementaciones:
son la misma capacidad universal.
"""
import json
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
import engine_primitives as ep

FIXTURES = json.loads((ROOT / "tests/engine/primitive-fixtures.json").read_text())


def close(a, b, tol=1e-6):
    if isinstance(a, dict) and isinstance(b, dict):
        return set(a) == set(b) and all(close(a[k], b[k], tol) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(close(x, y, tol) for x, y in zip(a, b))
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(a, b, abs_tol=tol)
    return a == b


class EquivalenceTests(unittest.TestCase):
    def _case(self, name, fn, kwargs=None):
        expected = FIXTURES[name]
        got = fn(**kwargs) if kwargs is not None else fn()
        self.assertTrue(close(got, expected), f"{name}: JS={expected!r} Python={got!r}")

    def test_circle_center(self):
        self._case("circle_8", ep.circle, {"count": 8, "cx": 400, "cy": 240, "radius": 130})

    def test_circle_out(self):
        self._case("circle_7_out", ep.circle, {"count": 7, "cx": 300, "cy": 220, "radius": 95, "facing": "out"})

    def test_rows(self):
        self._case("rows_2x12", ep.rows, {"lanes": 2, "per_lane": 12})
        self._case("rows_3x8", ep.rows, {"lanes": 3, "per_lane": 8, "front": 280, "spacing": 30})

    def test_pairs(self):
        self._case("pairs_4", ep.pairs, {"count": 4})

    def test_sides(self):
        self._case("sides_12", ep.sides, {"count": 12})
        self._case("sides_6", ep.sides, {"count": 6})

    def test_barrier(self):
        self._case("barrier_3", ep.barrier, {"kind": "banco", "cx": 400, "cy": 240, "count": 3})
        self._case("barrier_x", ep.barrier, {"kind": "pica", "cx": 300, "cy": 200, "count": 4, "piece_length": 90, "gap": 10, "axis": "x"})

    def test_timed_path(self):
        anchors = [{"x": 100, "y": 100, "at": 0}, {"x": 100, "y": 100, "at": 10},
                   {"x": 500, "y": 100, "at": 45}, {"x": 500, "y": 100, "at": 70},
                   {"x": 100, "y": 100, "at": 100}]
        got = ep.timed_path(anchors)
        self.assertTrue(close(got, FIXTURES["timedPath"]), "timedPath: JS=%r Python=%r" % (FIXTURES["timedPath"], got))

    def test_path_state_timed(self):
        for t, expected in zip([0, .05, .1, .25, .36, .5, .7, .85, 1], FIXTURES["pathState_timed"]):
            got = ep.path_state({"x": 100, "y": 100, "path": FIXTURES["timedPath"], "start": 0, "end": 100}, t)
            self.assertTrue(close(got, expected), f"t={t}: JS={expected!r} Python={got!r}")

    def test_path_state_uniform_and_static(self):
        for t, expected in zip([0, .25, .5, .75, 1], FIXTURES["pathState_uniform"]):
            got = ep.path_state({"x": 20, "y": 30, "path": [{"x": 300, "y": 60}, {"x": 700, "y": 400}]}, t)
            self.assertTrue(close(got, expected), f"t={t}: JS={expected!r} Python={got!r}")
        got = ep.path_state({"x": 50, "y": 50, "path": []}, .5)
        self.assertTrue(close(got, FIXTURES["pathState_static"][0]))


if __name__ == "__main__":
    unittest.main()
