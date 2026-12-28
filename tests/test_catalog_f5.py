"""Fase 5 · Catálogo general de materiales de EF completo y verificado.

Cada material del inventario docente existe con dimensiones realistas,
modelo 3D diferenciado, propiedades físicas y puntos de interacción
(grips). Incluye las acciones universales de persecución y evasión.
"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from studio_catalog import MATERIALS, ACTIONS, validate_catalog

# Inventario docente exigido: id presente o sinónimo cubierto.
REQUIRED = {
    "frisbee": .27, "pelota_gigante": .75, "churro": .14, "banco": 3.0,
    "balon_baloncesto": .24, "balon_futbol": .22, "balon_voleibol": .21,
    "balon_balonmano": .19, "pelota_foam": .10, "pelota_tenis": .067,
    "colchoneta_grande": 2.0, "colchoneta_pequena": 1.0, "colchoneta": 1.2,
    "cuerda_grande": 5.0, "cuerda_pequena": 1.5, "cuerda": 2.4,
    "raqueta_tenis": .28, "raqueta_badminton": .22, "raqueta": .22, "pala": .24,
    "aro_grande": .95, "aro_pequeno": .50, "aro": .7, "indiaca": .16,
    "peto": .38, "zueco": .35, "valla": .8, "pica": .06, "red": 1.6,
    "canasta": .55, "porteria": 1.8, "cono": .24, "chino": .22,
}


class CatalogF5Tests(unittest.TestCase):
    def test_catalogo_valido(self):
        self.assertEqual(validate_catalog(), [])

    def test_inventario_completo_con_dimensiones(self):
        for kind, width in REQUIRED.items():
            self.assertIn(kind, MATERIALS, f"falta el material {kind}")
            dims = MATERIALS[kind]["dimensions"]
            self.assertAlmostEqual(dims["width"], width, delta=0.11,
                                   msg=f"{kind}: ancho {dims['width']} ≠ {width}")
            self.assertGreater(dims["height"], 0)
            self.assertGreater(dims["depth"], 0)
            self.assertEqual(dims["unit"], "m")

    def test_propiedades_fisicas_y_agarres(self):
        for kind in REQUIRED:
            m = MATERIALS[kind]
            self.assertIsInstance(m["weightKg"], (int, float))
            self.assertGreater(m["weightKg"], 0)
            physics = m["physics"]
            for key in ("friction", "restitution"):
                self.assertTrue(0 <= physics[key] <= 1, f"{kind}: {key}")
            self.assertIsInstance(physics["rigid"], bool)
            self.assertTrue(m["grips"], f"{kind}: sin puntos de interacción")
            self.assertTrue(m["colors"])
            self.assertTrue(m["compatibleActions"], f"{kind}: sin acciones compatibles")

    def test_modelo_3d_diferenciado(self):
        models = {m["model"] for m in MATERIALS.values()}
        for expected in ("disc", "sphere", "torus", "mat", "rope", "racket",
                         "paddle", "shuttle", "block", "bench", "basket"):
            self.assertIn(expected, models, f"falta el modelo {expected}")
        # Los balones específicos comparten esfera pero difieren en
        # dimensiones, peso y colores (diferenciados en el render).
        balls = {k: MATERIALS[k]["dimensions"]["width"]
                 for k in ("balon_baloncesto", "balon_futbol", "balon_voleibol", "balon_balonmano")}
        self.assertEqual(len(set(balls.values())), 4, "balones sin diferenciar")

    def test_acciones_universales_ampliadas(self):
        for action in ("bounce", "throw", "catch", "strike", "dribble", "jump",
                       "chase", "evade", "group_carry", "grab", "pick"):
            self.assertIn(action, ACTIONS, f"falta la acción {action}")
        self.assertEqual(set(ACTIONS["chase"]["channels"]), {"displacement", "legs", "orientation"})
        self.assertEqual(set(ACTIONS["evade"]["channels"]), {"displacement", "legs", "arms"})
        # Manipulación colectiva disponible y con dependencia de compañero.
        self.assertTrue(ACTIONS["group_carry"].get("requiresCoPlayer"))

    def test_churro_y_pica_reales(self):
        self.assertAlmostEqual(MATERIALS["churro"]["dimensions"]["height"], 0.9, delta=0.05)
        self.assertAlmostEqual(MATERIALS["pica"]["dimensions"]["height"], 1.1, delta=0.05)

    def test_banco_sueco_real(self):
        banco = MATERIALS["banco"]
        self.assertAlmostEqual(banco["dimensions"]["width"], 3.0, delta=0.05)
        self.assertAlmostEqual(banco["dimensions"]["height"], 0.35, delta=0.05)
        self.assertIn("banco sueco", [s.lower() for s in banco["synonyms"]])

    def test_sinonimos_es_cubren_variantes(self):
        cases = {
            "comba": "cuerda_grande", "cesta": None, "volante de indiaca": "indiaca",
            "disco volador": "frisbee", "balón de basket": "balon_baloncesto",
            "bádminton": "raqueta_badminton", "zuecos": "zueco",
        }
        text = " ".join(s.lower() for m in MATERIALS.values() for s in m["synonyms"])
        for synonym, expected in cases.items():
            if expected is None:
                continue
            self.assertIn(synonym, text, f"falta el sinónimo «{synonym}»")


if __name__ == "__main__":
    unittest.main()
