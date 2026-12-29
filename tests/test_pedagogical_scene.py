"""Pruebas locales e independientes de Gemini del puente
ludomundo.pedagogical.v1 → LUDO Studio (fase 42).

Usan las referencias pedagógicas confirmadas por el docente como entradas
fiables para medir qué capacidades del motor actual cubren cada sección del
modelo y qué carencias estructurales quedan declaradas.
"""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from pedagogical import SCHEMA, limpiar_modelo, preguntas_aclaracion
from pedagogical_scene import capacidades, traducir

MODELOS = json.loads((ROOT / "tests" / "pedagogical-referencias-modelos.json")
                     .read_text(encoding="utf-8"))["modelos"]
POR_ORIGEN = {m["origen"].split(" · ")[0]: m for m in MODELOS}


def _certezas(node):
    out = []
    if isinstance(node, dict):
        if "certeza" in node:
            out.append(node["certeza"])
        for v in node.values():
            out.extend(_certezas(v))
    elif isinstance(node, list):
        for v in node:
            out.extend(_certezas(v))
    return out


class ModelosReferenciaTests(unittest.TestCase):
    def test_dos_referencias_completas_y_confirmadas(self):
        self.assertEqual(set(POR_ORIGEN), {"ref-82d0379e", "ref-aae70fa3"})
        for m in MODELOS:
            self.assertEqual(m["schema"], SCHEMA)
            self.assertEqual(m["origen"].split(" · ")[0].startswith("ref-"), True)
            certezas = _certezas(m)
            self.assertTrue(certezas)
            self.assertTrue(all(c == "confirmado" for c in certezas), m["origen"])

    def test_modelos_validos_para_el_contrato_comun(self):
        # limpiar_modelo acepta y conserva lo esencial; sin aclaraciones.
        for m in MODELOS:
            limpio = limpiar_modelo(m)
            self.assertEqual(limpio["schema"], SCHEMA)
            self.assertEqual(len(limpio["materiales"]), len(m["materiales"]))
            self.assertEqual(len(limpio["secuencia"]), len(m["secuencia"]))
            self.assertEqual(limpio["victoria"]["valor"], m["victoria"]["valor"])
            self.assertEqual(preguntas_aclaracion(limpio), [], m["origen"])


class CapacidadesTests(unittest.TestCase):
    def test_relevos_capacidades_y_carencias(self):
        c = capacidades(POR_ORIGEN["ref-82d0379e"])
        self.assertEqual(c["informe"], {
            "formacion": "soportado",
            "roles": "parcial",
            "materiales_funcion": "parcial",
            "topologia": "parcial",
            "recorridos_permitidos": "soportado",
            "secuencia": "parcial",
            "cambios_estado": "soportado",
            "victoria": "ausente",
            "finalizacion": "ausente",
        })
        carencias = "\n".join(c["carencias"])
        self.assertIn("relación material-sobre-material", carencias)
        self.assertIn("línea de estaciones", carencias)
        self.assertIn("compilador general secuencia", carencias)
        self.assertIn("condición de victoria", carencias)
        self.assertIn("terminación por acontecimiento", carencias)

    def test_pacman_capacidades_y_carencias(self):
        c = capacidades(POR_ORIGEN["ref-aae70fa3"])
        self.assertEqual(c["informe"], {
            "formacion": "soportado",
            "roles": "parcial",
            "materiales_funcion": "parcial",
            "topologia": "ausente",
            "recorridos_permitidos": "ausente",
            "secuencia": "soportado",
            "cambios_estado": "ausente",
            "victoria": "ausente",
            "finalizacion": "ausente",
        })
        carencias = "\n".join(c["carencias"])
        self.assertIn("circuito circular con varias calles", carencias)
        self.assertIn("corredores permitidos", carencias)
        self.assertIn("eliminación de participante", carencias)
        # La formación de persecución ya la cubre el compositor chase.
        self.assertEqual(c["informe"]["formacion"], "soportado")

    def test_modelo_vacio_no_se_da_por_soportado(self):
        # Lo no determinable no debe confundirse con capacidad soportada.
        c = capacidades({})
        self.assertEqual(c["informe"]["topologia"], "no_determinable")
        self.assertEqual(c["informe"]["victoria"], "no_determinable")
        self.assertEqual(c["informe"]["finalizacion"], "no_determinable")
        self.assertEqual(c["resumen"]["ausente"], 0)

    def test_sin_logica_especifica_de_juego_ni_red(self):
        import ast
        fuente = (ROOT / "backend" / "pedagogical_scene.py").read_text(encoding="utf-8").lower()
        for prohibido in ("82d0379e", "aae70fa3", "pac-man", "pacman", "pica"):
            self.assertNotIn(prohibido, fuente)
        # Sin importaciones de proveedores ni de red: módulo puro y local.
        arbol = ast.parse(fuente)
        importados = set()
        for nodo in ast.walk(arbol):
            if isinstance(nodo, ast.Import):
                importados.update(a.name.split(".")[0] for a in nodo.names)
            elif isinstance(nodo, ast.ImportFrom) and nodo.module:
                importados.add(nodo.module.split(".")[0])
        for red in ("gemini", "providers", "requests", "urllib", "http", "socket"):
            self.assertNotIn(red, importados)


class TraduccionTests(unittest.TestCase):
    def test_traduccion_determinista_y_contrato(self):
        for m in MODELOS:
            a = traducir(m, estudiantes=16)
            b = traducir(m, estudiantes=16)
            self.assertEqual(a, b)
            self.assertEqual(a["schema"], "ludomundo.scene-request.v1")
            self.assertEqual(a["modelo"], SCHEMA)
            self.assertEqual(a["estudiantes"], 16)

    def test_traduccion_relevos_mapea_a_piezas_existentes(self):
        m = POR_ORIGEN["ref-82d0379e"]
        antes = copy.deepcopy(m)
        t = traducir(m, 16)
        self.assertEqual(m, antes, "traducir no debe mutar el modelo")
        self.assertEqual(t["formacion"]["tipo"], "rows")
        self.assertEqual(t["topologia"]["primitiva"], "linea_estaciones")
        self.assertFalse(t["topologia"]["soportada"])
        papeles = {x["id"]: x["papel_escena"] for x in t["materiales"]}
        self.assertEqual(papeles["chino"], "estacion")
        self.assertEqual(papeles["pelota_tenis"], "transportable")
        self.assertEqual(papeles["balon_baloncesto"], "transportable")
        self.assertEqual(papeles["pica"], "transportable")
        self.assertEqual(papeles["porteria"], "diana")
        self.assertEqual([p["recurso"] for p in t["pasos"]], [
            "carryCues:recogida",
            "carryCues:held",
            "shotSequence/shotLink:lanzamiento",
            "passSequence/carryCues:transferencia",
            "shotSequence/shotLink:lanzamiento",
        ])
        self.assertTrue(all(e["soportado"] and e["tipo"] == "posesion" for e in t["estados"]))
        self.assertEqual(t["victoria"]["tipo"], "equipo_completa_relevo")
        self.assertEqual(t["finalizacion"]["tipo"], "gol_final")
        for req in ("roles_como_plantilla_de_acciones",
                    "relacion_material_sobre_material",
                    "primitiva_topologia_linea_estaciones",
                    "compilador_secuencia_a_timeline",
                    "predicado_victoria",
                    "terminacion_por_evento"):
            self.assertIn(req, t["requisitos_motor"])

    def test_traduccion_pacman_declara_lo_no_soportado(self):
        t = traducir(POR_ORIGEN["ref-aae70fa3"], 14)
        self.assertEqual(t["formacion"]["tipo"], "chase")
        self.assertEqual(t["topologia"]["primitiva"], "anillo_multicalle")
        self.assertFalse(t["topologia"]["soportada"])
        self.assertFalse(t["recorridos_permitidos"]["soportado"])
        self.assertEqual(t["materiales"][0]["papel_escena"], "delimitador")
        self.assertEqual([p["recurso"] for p in t["pasos"]], [
            "motionCues:chase", "motionCues:evade", "interaccion:toque"])
        self.assertEqual(t["estados"][0]["tipo"], "eliminacion_participante")
        self.assertFalse(t["estados"][0]["soportado"])
        self.assertEqual(t["victoria"]["tipo"], "ultimo_en_pie")
        self.assertEqual(t["finalizacion"]["tipo"], "eliminacion_progresiva")
        for req in ("primitiva_topologia_anillo_multicalle",
                    "corredores_permitidos",
                    "estado_eliminacion_continuacion",
                    "predicado_victoria",
                    "terminacion_por_evento"):
            self.assertIn(req, t["requisitos_motor"])

    def test_traduccion_general_para_modelo_sintetico(self):
        # Un modelo inventado (no referencia) se traduce con las mismas
        # reglas generales: parejas, lanzar, condición explícita.
        modelo = limpiar_modelo({
            "participantes": {"organizacion": {"valor": "parejas", "certeza": "observado"}},
            "roles": [],
            "materiales": [{"id": "balon", "funcion": {"valor": "transportar", "certeza": "observado"}}],
            "organizacion_espacial": {
                "topologia": {"valor": "linea", "certeza": "observado"},
                "recorridos_permitidos": {"valor": "ida y vuelta", "certeza": "observado"}},
            "secuencia": [{"paso": 1, "actor": "jugador", "accion": "lanzar", "material": "balon",
                           "certeza": "observado"}],
            "cambios_estado": [{"evento": "impacto", "efecto": "derriba el cono", "certeza": "observado"}],
            "victoria": {"valor": "gana quien derriba primero", "certeza": "observado"},
            "finalizacion": {"valor": "cuando se derriba la diana", "certeza": "observado"},
        })
        t = traducir(modelo, 12)
        self.assertEqual(t["formacion"]["tipo"], "pairs")
        self.assertEqual(t["topologia"]["primitiva"], "linea_ida_vuelta")
        self.assertEqual(t["pasos"][0]["recurso"], "shotSequence/shotLink:lanzamiento")
        self.assertEqual(t["estados"][0]["tipo"], "derribe")
        self.assertTrue(t["estados"][0]["soportado"])
        self.assertEqual(t["victoria"]["tipo"], "condicion_explicita")
        self.assertNotIn("primitiva_topologia_anillo_multicalle", t["requisitos_motor"])


if __name__ == "__main__":
    unittest.main()
