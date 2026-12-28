"""Pruebas del contrato de datos común (fase 2): diagram_contract.py debe
reflejar studio-engine/contract.js sobre el mismo catalog-studio.json."""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
from diagram_contract import (
    action_conflict, capability_gap, channels, clamp_interval,
    MAX_SCENE_ACTIONS, MAX_TRANSPORTS, requires_carry, requires_coplayer,
)

CATALOG = json.loads((Path(__file__).resolve().parent.parent / "catalog-studio.json").read_text(encoding="utf-8"))


class ContractTests(unittest.TestCase):
    def test_canales_desde_el_catalogo(self):
        for definition in CATALOG["actions"]:
            self.assertEqual(channels(definition["id"]), definition["channels"])
        self.assertIsNone(channels("accion_inexistente"))

    def test_limites_espejo(self):
        self.assertEqual(MAX_SCENE_ACTIONS, 1800)
        self.assertEqual(MAX_TRANSPORTS, 200)

    def test_conflictos_por_canal(self):
        self.assertTrue(action_conflict({"action": "walk", "from": 0, "to": 40}, {"action": "crouch", "from": 30, "to": 60}))
        self.assertFalse(action_conflict({"action": "walk", "from": 0, "to": 20}, {"action": "crouch", "from": 30, "to": 60}))
        self.assertTrue(action_conflict({"action": "desconocida", "from": 0, "to": 10}, {"action": "walk", "from": 5, "to": 15}))

    def test_dependencias(self):
        self.assertEqual(requires_carry("hold_hoop_vertical"), ["aro"])
        self.assertTrue(requires_coplayer("group_carry"))
        self.assertFalse(requires_coplayer("walk"))

    def test_capability_gap_informa_la_capacidad_faltante(self):
        report = capability_gap({"actions": [{"player": 0, "action": "volar_kick", "from": 0, "to": 40}], "transports": []})
        self.assertFalse(report["ok"])
        self.assertEqual(report["gaps"][0]["kind"], "action")
        self.assertIn("capacidad universal", report["gaps"][0]["message"])

    def test_capability_gap_ok(self):
        report = capability_gap({"actions": [{"player": 0, "action": "walk", "from": 0, "to": 40}], "transports": []})
        self.assertTrue(report["ok"])

    def test_clamp_interval(self):
        self.assertEqual(clamp_interval(-5, 105), (0, 100))
        self.assertEqual(clamp_interval(98, 97), (98, 99))
        self.assertEqual(clamp_interval(20, 60), (20, 60))


if __name__ == "__main__":
    unittest.main()
