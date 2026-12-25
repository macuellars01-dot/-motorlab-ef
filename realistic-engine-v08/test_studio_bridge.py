import copy
import json
import unittest
from studio_bridge import BridgeError, load_catalog, validate_scene


def fixture():
    return {
        "schema": "ludumundo.motion.v1",
        "name": "Escena de prueba",
        "duration": 8,
        "fps": 24,
        "players": [
            {"id": "p1", "source_id": 1, "shirt": "#38bdf8", "start": {"x": 100, "y": 100},
             "path": [{"x": 300, "y": 100}], "timing": {"start": 0, "end": 8}},
            {"id": "p2", "source_id": 2, "shirt": "#fb7185", "start": {"x": 200, "y": 130},
             "path": [], "timing": {"start": 0, "end": 8}}
        ],
        "props": [
            {"id": "o2", "kind": "valla", "type": "hurdle", "color": "#f97316",
             "dimensions": {"width": 1.1, "height": 0.5, "depth": 0.2},
             "start": {"x": 150, "y": 100}, "path": [], "carry": []},
            {"id": "o3", "kind": "banco", "type": "bench", "color": "#fed7aa",
             "start": {"x": 150, "y": 130}, "path": [],
             "carry": [{"by": "p1", "with": "p2", "start": 0, "end": 4}]},
            {"id": "o4", "kind": "cuerda", "type": "rope", "color": "#fda4af",
             "start": {"x": 100, "y": 150}, "path": [],
             "carry": [{"by": "p1", "start": 4, "end": 8}]}
        ],
        "timeline": [
            {"actor": "p1", "kind": "player", "action": "move", "source_action": "run",
             "start": 0, "end": 3, "channels": ["displacement", "legs"]},
            {"actor": "p1", "kind": "player", "action": "jump", "source_action": "hurdle",
             "start": 3, "end": 4, "channels": ["displacement", "legs", "arms", "trunk"]},
            {"actor": "p1", "kind": "player", "action": "hold_both", "source_action": "jump_rope",
             "start": 4, "end": 8, "channels": ["displacement", "legs", "arms", "trunk"]},
            {"actor": "o4", "kind": "prop", "action": "attach", "source_action": "carry",
             "start": 4, "end": 8, "channels": ["prop_transform", "carry_attach"],
             "payload": {"player": "p1"}}
        ],
        "catalog": [{"id": "valla"}, {"id": "banco"}, {"id": "cuerda"}]
    }


class StudioBridgeTests(unittest.TestCase):
    def setUp(self):
        self.catalog = load_catalog()

    def test_valid_scene_and_summary(self):
        summary = validate_scene(fixture(), self.catalog)
        self.assertEqual(summary["players"], 2)
        self.assertEqual(summary["props"], 3)
        self.assertEqual(summary["events"], 4)
        self.assertEqual(summary["materials"], ["banco", "cuerda", "valla"])
        self.assertTrue(summary["blender_optional"])

    def test_rejects_unknown_material_and_channel_conflict(self):
        bad = fixture()
        bad["props"][0]["kind"] = "material_inexistente"
        with self.assertRaises(BridgeError):
            validate_scene(bad, self.catalog)
        conflict = fixture()
        conflict["timeline"].append({
            "actor": "p1", "kind": "player", "action": "move", "source_action": "walk",
            "start": 1, "end": 2, "channels": ["displacement", "legs"]
        })
        with self.assertRaises(BridgeError):
            validate_scene(conflict, self.catalog)
        outside = fixture()
        outside["timeline"][0]["end"] = 99
        with self.assertRaises(BridgeError):
            validate_scene(outside, self.catalog)


if __name__ == "__main__":
    unittest.main()
