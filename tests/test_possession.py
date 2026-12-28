"""Pruebas de la coordinación universal pase/posesión (fase 36).

Un balón puede combinar passSequence (pases aéreos entre jugadores:
lanzamiento, recepción, interceptación, cambio de posesión) con carryCues
(posesión en las manos tras recoger del suelo). La reparación promociona
las entregas entre jugadores distintos a pases; las recogidas del suelo
siguen exigiendo proximidad. Válido para cualquier juego colectivo.
"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
import ludo_ai
from ludo_ai import AIValidationError


def repair(items, actions, transports):
    proposal = {"format": "ludomundo-diagram-v1", "gameId": "t",
                "items": items, "actions": actions, "transports": transports}
    ludo_ai.validate_diagram_items(items)
    notices = ludo_ai.plan_transport_geometry(proposal)
    ludo_ai.validate_choreography(proposal, True)
    return proposal, notices


class PossessionTests(unittest.TestCase):
    def test_entrega_entre_jugadores_se_convierte_en_pase(self):
        """Diez pases: la entrega de balón entre desmarques se promociona a
        pase aéreo y el validador la acepta (antes: rechazo por distancia)."""
        items = [
            {"kind": "ball", "x": 75, "y": 75, "path": []},
            {"kind": "blue", "x": 75, "y": 75, "path": [{"x": 120, "y": 110}], "start": 0, "end": 40, "angle": 90},
            {"kind": "blue", "x": 420, "y": 300, "path": [{"x": 380, "y": 260}], "start": 0, "end": 40, "angle": 270},
        ]
        transports = [{"item": 0, "player": 1, "from": 5, "to": 30},
                      {"item": 0, "player": 2, "from": 50, "to": 80}]
        actions = [{"player": 1, "action": "walk", "from": 0, "to": 40},
                   {"player": 2, "action": "walk", "from": 0, "to": 40}]
        proposal, notices = repair(items, actions, transports)
        seq = items[0]["passSequence"]
        self.assertEqual(len(seq), 1)
        self.assertEqual((seq[0]["from"], seq[0]["to"]), (1, 2))
        self.assertLessEqual(seq[0]["start"], transports[0]["to"])
        # El receptor toma la posesión justo al aterrizar el pase.
        self.assertEqual(transports[1]["from"], seq[0]["end"])
        self.assertTrue(any("convertida en pase" in n for n in notices))

    def test_cadena_de_pases_multiple(self):
        """Tres jugadores: balón recogido del suelo, pase 1→2, pase 2→3
        (interceptación/cambio de posesión en cadena)."""
        items = [
            {"kind": "ball", "x": 60, "y": 60, "path": []},
            {"kind": "blue", "x": 60, "y": 60, "path": [], "angle": 90},
            {"kind": "red", "x": 300, "y": 60, "path": [], "angle": 270},
            {"kind": "blue", "x": 540, "y": 60, "path": [], "angle": 180},
        ]
        transports = [
            {"item": 0, "player": 1, "from": 5, "to": 20},
            {"item": 0, "player": 2, "from": 40, "to": 55},
            {"item": 0, "player": 3, "from": 75, "to": 90},
        ]
        actions = [{"player": p, "action": "idle", "from": 0, "to": 100} for p in (1, 2, 3)]
        proposal, notices = repair(items, actions, transports)
        seq = items[0]["passSequence"]
        self.assertEqual([(s["from"], s["to"]) for s in seq], [(1, 2), (2, 3)])
        # Interposición coherente: cada pase aterriza donde empieza la posesión.
        self.assertEqual(transports[1]["from"], seq[0]["end"])
        self.assertEqual(transports[2]["from"], seq[1]["end"])
        # El primer jugador recogió del suelo (su posición inicial coincide).
        self.assertEqual(transports[0]["from"], 5)

    def test_recogida_inicial_del_suelo_se_reposiciona_ilustrativamente(self):
        """Un balón EN EL SUELO lejos del único alumno (sin entrega previa)
        se sitúa junto a él en la recogida (primera recogida ilustrativa);
        nunca queda incoherente: siempre se recoge al alcance."""
        items = [
            {"kind": "ball", "x": 60, "y": 60, "path": []},
            {"kind": "blue", "x": 500, "y": 300, "path": [], "angle": 90},
        ]
        transports = [{"item": 0, "player": 1, "from": 10, "to": 50}]
        actions = [{"player": 1, "action": "idle", "from": 0, "to": 100}]
        proposal, notices = repair(items, actions, transports)
        self.assertTrue(any("situado junto al alumno" in n for n in notices))
        # Y NO se convierte en pase: no hay entrega entre jugadores.
        self.assertNotIn("passSequence", items[0])

    def test_aros_y_picas_no_se_promocionan(self):
        """Los materiales no lanzables (aro, pica) no se convierten en pases:
        sus entregas siguen siendo de suelo y exigen proximidad (relevos)."""
        items = [
            {"kind": "hoop", "x": 60, "y": 60, "path": []},
            {"kind": "blue", "x": 60, "y": 60, "path": [{"x": 120, "y": 100}], "start": 0, "end": 40, "angle": 90},
            {"kind": "blue", "x": 420, "y": 300, "path": [{"x": 380, "y": 260}], "start": 0, "end": 40, "angle": 270},
        ]
        transports = [{"item": 0, "player": 1, "from": 5, "to": 30},
                      {"item": 0, "player": 2, "from": 50, "to": 80}]
        actions = [{"player": 1, "action": "walk", "from": 0, "to": 40},
                   {"player": 2, "action": "walk", "from": 0, "to": 40}]
        with self.assertRaisesRegex(AIValidationError, "unidades del aro"):
            repair(items, actions, transports)

    def test_pase_y_transporte_del_mismo_balon_no_se_solapan(self):
        """El validador rechaza un pase que solape la posesión del mismo
        balón (el material no puede volar y estar en manos a la vez)."""
        items = [
            {"kind": "ball", "x": 75, "y": 75, "path": [],
             "passSequence": [{"from": 1, "to": 2, "start": 10, "end": 30}]},
            {"kind": "blue", "x": 75, "y": 75, "path": [], "angle": 90},
            {"kind": "red", "x": 420, "y": 300, "path": [], "angle": 270},
        ]
        transports = [{"item": 0, "player": 2, "from": 20, "to": 50}]
        actions = [{"player": 1, "action": "idle", "from": 0, "to": 100},
                   {"player": 2, "action": "idle", "from": 0, "to": 100}]
        with self.assertRaisesRegex(AIValidationError, "incompatible"):
            repair(items, actions, transports)

    def test_juego_colectivo_real_diez_pases(self):
        """Ficha real de «Juego De Los 10 Pases» con propuesta estructural de
        Gemini (entregas encadenadas entre desmarques) → reparada a pases."""
        game = {"id": "120j-025", "title": "Juego De Los 10 Pases",
                "description": "Dos equipos de 6-7 jugadores cada uno. Tienen que conseguir dar 10 pases, sin que la toque o robe el equipo contrario.",
                "material": "1 balón", "organization": "Dos equipos"}
        # Equipo A y B intercalados (oposición): 4 alumnos + balón.
        items = [
            {"kind": "ball", "x": 100, "y": 100, "path": []},
            {"kind": "blue", "x": 100, "y": 100, "path": [{"x": 150, "y": 80}], "start": 0, "end": 100, "angle": 90},
            {"kind": "blue", "x": 260, "y": 300, "path": [{"x": 230, "y": 250}], "start": 0, "end": 100, "angle": 270},
            {"kind": "red", "x": 420, "y": 120, "path": [{"x": 390, "y": 170}], "start": 0, "end": 100, "angle": 180},
            {"kind": "blue", "x": 500, "y": 300, "path": [{"x": 460, "y": 260}], "start": 0, "end": 100, "angle": 270},
        ]
        transports = [
            {"item": 0, "player": 1, "from": 8, "to": 25},
            {"item": 0, "player": 2, "from": 45, "to": 60},
            {"item": 0, "player": 4, "from": 80, "to": 95},
        ]
        actions = [{"player": p, "action": "walk", "from": 0, "to": 30} for p in (1, 2, 3, 4)]
        proposal, notices = repair(items, actions, transports)
        seq = items[0]["passSequence"]
        self.assertEqual([(s["from"], s["to"]) for s in seq], [(1, 2), (2, 4)])
        # Interceptación posible: el rival (rojo) nunca obtuvo el balón aquí,
        # pero la cadena admite pases a cualquier jugador (cambio de posesión).
        self.assertTrue(any("convertida en pase" in n for n in notices))


if __name__ == "__main__":
    unittest.main()
