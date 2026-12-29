"""Pruebas del modelo pedagógico universal, las aclaraciones al docente y
la evaluación objetiva contra las referencias verificadas (fase 41).

La evaluación de referencia (baseline) demuestra que el evaluador penaliza
los errores reales cometidos por Gemini — sin consumir cuota.
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from pedagogical import (SCHEMA, CERTEZA, limpiar_modelo,
                          preguntas_aclaracion, evaluar)

REFERENCIAS = json.loads((ROOT / "tests" / "referencias-pedagogicas.json").read_text(encoding="utf-8"))


class ModeloTests(unittest.TestCase):
    def test_schema_y_certeza(self):
        self.assertEqual(SCHEMA, "ludomundo.pedagogical.v1")
        self.assertEqual(CERTEZA, ("observado", "inferido", "confirmado", "no_determinable"))

    def test_limpiar_modelo_tolerante(self):
        # Datos parciales → lo que falta queda no_determinable (nunca se inventa).
        m = limpiar_modelo({"participantes": {"numero": {"valor": 12, "certeza": "observado"}}})
        self.assertEqual(m["schema"], SCHEMA)
        self.assertEqual(m["participantes"]["numero"]["valor"], 12)
        self.assertEqual(m["participantes"]["organizacion"]["certeza"], "no_determinable")
        self.assertEqual(m["victoria"]["certeza"], "no_determinable")

    def test_limpiar_modelo_entrada_invalida(self):
        m = limpiar_modelo(None)
        self.assertEqual(m["schema"], SCHEMA)
        self.assertEqual(m["organizacion_espacial"]["topologia"]["certeza"], "no_determinable")


class AclaracionesTests(unittest.TestCase):
    def test_sin_aclaraciones_cuando_todo_determinable(self):
        m = limpiar_modelo({
            "participantes": {"numero": {"valor": 10, "certeza": "observado"},
                              "organizacion": {"valor": "dos equipos", "certeza": "observado"}},
            "roles": [],
            "materiales": [{"id": "cono", "cantidad": 4, "funcion": {"valor": "delimitar", "certeza": "observado"}, "relaciones": [], "certeza": "observado"}],
            "organizacion_espacial": {"topologia": {"valor": "circuito", "certeza": "inferido"},
                                      "recorridos_permitidos": {"valor": "por el circuito", "certeza": "observado"}},
            "victoria": {"valor": "el último sin tocar", "certeza": "inferido"},
            "finalizacion": {"valor": "eliminación progresiva", "certeza": "observado"}})
        self.assertEqual(preguntas_aclaracion(m), [])

    def test_aclaraciones_solo_por_lo_esencial(self):
        m = limpiar_modelo({})  # todo no determinable
        preguntas = preguntas_aclaracion(m)
        claves = [q["clave"] for q in preguntas]
        self.assertIn("organizacion_espacial.topologia", claves)
        self.assertIn("victoria", claves)
        self.assertIn("finalizacion", claves)
        # Máximo 6 preguntas: el docente nunca reescribe toda la ficha.
        self.assertLessEqual(len(preguntas), 6)

    def test_roles_vacios_no_preguntan(self):
        m = limpiar_modelo({"roles": []})
        claves = [q["clave"] for q in preguntas_aclaracion(m)]
        self.assertNotIn("roles", claves)


class EvaluacionTests(unittest.TestCase):
    def test_referencia_verificada_puntua_maximo(self):
        for ref in REFERENCIAS["referencias"]:
            texto = ref["descripcion_verificada"]
            r = evaluar(texto, ref["id"].replace("ref-", ""))
            self.assertGreaterEqual(r["puntuacion"], 70,
                f"{ref['id']}: la referencia real debe puntuar alto: {r}")

    def test_baseline_analisis_nuevo_relevos_penaliza_slalom(self):
        # El análisis nuevo de Gemini (82d0379e) llamó slalom a un relevo
        # de estaciones: el evaluador debe penalizarlo.
        texto = ("Circuito de relevos donde cada participante conduce una pelota "
                 "con un stick a través de conos y finaliza golpeando un balón "
                 "hacia una meta.")
        r = evaluar(texto, "82d0379e")
        self.assertLess(r["puntuacion"], 40, "el slalom inventado debe penalizar: " + str(r))
        self.assertTrue(any("recorrido: ERROR" in d for d in r["detalle"]))

    def test_baseline_analisis_nuevo_pacman_penaliza_cuadricula_y_fin(self):
        # El análisis nuevo de Gemini (aae70fa3) interpretó cuadrícula y fin
        # en la primera captura: doble penalización (espacial + dinámica).
        texto = ("Actividad de persecución donde un grupo reducido se desplaza "
                 "dentro de una cuadrícula formada por conos, intentando tocar "
                 "a sus compañeros mientras evitan el contacto físico. "
                 "el juego termina cuando un participante es tocado por otro.")
        r = evaluar(texto, "aae70fa3")
        self.assertLess(r["puntuacion"], 35, "cuadrícula + fin en primera captura deben penalizar: " + str(r))
        self.assertTrue(any("organizacion_espacial" in d or "relaciones_materiales: ERROR" in d for d in r["detalle"]))

    def test_baseline_ficha_original_pacman(self):
        # La ficha ORIGINAL también contiene «finaliza al ser capturado o al
        # agotarse el tiempo» (tiempo no observable): penalización de dinámica.
        texto = ("Solo está permitido desplazarse por los pasillos entre conos; "
                 "no se pueden saltar o atajar por encima de los conos; "
                 "el juego finaliza al ser capturado o al agotarse el tiempo.")
        r = evaluar(texto, "aae70fa3")
        self.assertLess(r["puntuacion"], 45, str(r))

    def test_no_determinable_no_penaliza(self):
        # La incertidumbre honesta no puntúa ni penaliza.
        texto = "El vídeo no permite determinar la organización exacta del espacio: no determinable."
        r = evaluar(texto, "aae70fa3")
        self.assertEqual(r["puntuacion"], 0)
        self.assertTrue(any("no determinable (0)" in d for d in r["detalle"]))

    def test_reglas_inventadas_penalizan(self):
        # Puntuación y tiempo límite ausentes de la referencia verificada.
        texto = "Reglas: cada 3 pases se anota un punto; el juego dura 5 minutos."
        r = evaluar(texto, "aae70fa3")
        self.assertTrue(any("regla inventada" in d for d in r["detalle"]), str(r["detalle"]))
        self.assertEqual(r["puntuacion"], 0)


if __name__ == "__main__":
    unittest.main()
