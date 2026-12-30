"""Persistencia versionada de ficha pedagógica y plan compilado (fase 52)."""
import copy
import json
import os
import sys
import types
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from pedagogical_sequence import compilar  # noqa: E402
from pedagogical_persistence import (  # noqa: E402
    SCHEMA, VERSION, PedagogyError, empaquetar, validar,
)

# El servidor importa psycopg para sus endpoints de base; aquí solo se valida
# el contrato de escena, sin conexión ni acceso a PostgreSQL.
if "psycopg" not in sys.modules:
    fake = types.ModuleType("psycopg")
    fake.connect = lambda *a, **k: (_ for _ in ()).throw(fake.Error("sin base de datos en pruebas"))
    fake.Error = Exception
    pgtypes = types.ModuleType("psycopg.types")
    pgjson = types.ModuleType("psycopg.types.json")
    pgjson.Jsonb = lambda value: value
    sys.modules["psycopg"] = fake
    sys.modules["psycopg.types"] = pgtypes
    sys.modules["psycopg.types.json"] = pgjson
os.environ.setdefault("MOTORLAB_TOKEN", "x" * 43)
import server  # noqa: E402


def model():
    return {
        "schema": "ludomundo.pedagogical.v1",
        "participantes": {"numero": {"valor": 2, "certeza": "confirmado"},
                          "organizacion": {"valor": "pareja", "certeza": "confirmado"}},
        "roles": [{"id": "corredor", "numero": 2, "accion_principal": "correr", "certeza": "confirmado"}],
        "materiales": [{"id": "balon", "cantidad": 1, "funcion": {"valor": "transportar", "certeza": "confirmado"},
                        "relaciones": [], "certeza": "confirmado"}],
        "nota_docente": {"texto": "dato adicional que no debe perderse"},
        "coordinacion": {
            "schema": "ludomundo.coordination.v1",
            "participants": [{"id": "a", "role": "corredor", "sceneId": 1},
                             {"id": "b", "role": "corredor", "sceneId": 2}],
            "materials": [{"id": "ball", "kind": "balon", "role": "ball", "initial": {"status": "placed"}}],
            "steps": [
                {"id": "pick", "kind": "material", "type": "pick", "actor": "a", "material": "ball",
                 "from": 0, "to": 10, "certainty": "confirmado"},
                {"id": "carry", "kind": "material", "type": "carry", "actor": "a", "material": "ball",
                 "from": 10, "to": 20, "after": ["pick"], "certainty": "confirmado"},
                {"id": "run", "kind": "motion", "action": "run", "actor": "a",
                 "from": 10, "to": 20, "certainty": "confirmado"},
            ],
        },
    }


def scene(pedagogy=None, with_pedagogy=True):
    record = {
        "id": "r1", "gameId": "120j-001", "name": "Prueba", "title": "Juego",
        "updated": "2026-12-29T12:00:00+01:00",
        "objects": [
            {"id": 1, "kind": "alumno", "color": "#38bdf8", "x": 120, "y": 240, "path": []},
            {"id": 2, "kind": "alumno", "color": "#f97316", "x": 260, "y": 240, "path": []},
            {"id": 3, "kind": "balon", "color": "#e11d48", "x": 300, "y": 240, "path": [],
             "carryCues": [{"player": 1, "from": 10, "to": 20}]},
        ],
    }
    if with_pedagogy:
        record["pedagogy"] = empaquetar(model())
    return record


class PedagogicalPersistenceTests(unittest.TestCase):
    def test_empaquetar_conserva_modelo_crudo_y_plan_exacto(self):
        m = model()
        envelope = empaquetar(m)
        self.assertEqual(envelope["schema"], SCHEMA)
        self.assertEqual(envelope["version"], VERSION)
        self.assertEqual(envelope["model"], m)
        self.assertEqual(envelope["model"]["nota_docente"], m["nota_docente"])
        self.assertEqual(envelope["plan"], compilar(m))
        self.assertTrue(envelope["plan"]["ready"])
        copy_out = validar(json.loads(json.dumps(envelope)))
        self.assertEqual(copy_out, envelope)
        self.assertIsNot(copy_out, envelope)
        self.assertIsNot(copy_out["model"], envelope["model"])

    def test_servidor_acepta_pedagogia_y_representacion_antigua(self):
        current = scene()
        legacy = scene(with_pedagogy=False)
        server.validate_scene(current)
        server.validate_scene(legacy)
        for record in (current, legacy):
            item = {"type": "studio-representation", "id": "studio:" + record["id"],
                    "version": 0, "deleted": False, "data": record, "updatedAt": record["updated"]}
            self.assertEqual(server.validate(item)["data"], record)

    def test_version_schema_y_campos_desconocidos_se_rechazan(self):
        base = empaquetar(model())
        bad = copy.deepcopy(base); bad["version"] = 2
        with self.assertRaises(PedagogyError): validar(bad)
        bad = copy.deepcopy(base); bad["schema"] = "ludomundo.studio-pedagogy.v99"
        with self.assertRaises(PedagogyError): validar(bad)
        bad = copy.deepcopy(base); bad["extra"] = True
        with self.assertRaises(PedagogyError): validar(bad)
        bad = copy.deepcopy(base); bad["model"]["schema"] = "ludomundo.otro.v1"
        with self.assertRaises(PedagogyError): validar(bad)

    def test_plan_alterado_o_de_otra_ficha_se_rechaza(self):
        envelope = empaquetar(model())
        bad = copy.deepcopy(envelope)
        bad["plan"]["steps"][0]["to"] = 9
        with self.assertRaises(PedagogyError): validar(bad)
        bad = copy.deepcopy(envelope)
        bad["plan"]["unresolved"] = ["regla inventada"]
        with self.assertRaises(PedagogyError): validar(bad)
        other = model()
        other["coordinacion"]["steps"][1]["to"] = 25
        bad = copy.deepcopy(envelope)
        bad["plan"] = compilar(other)
        with self.assertRaises(PedagogyError): validar(bad)
        bad = copy.deepcopy(envelope)
        bad["model"]["coordinacion"]["steps"][0]["to"] = 8
        with self.assertRaises(PedagogyError): validar(bad)

    def test_modelo_invalido_legacy_o_gigante_no_se_empaqueta(self):
        no_coordination = {"schema": "ludomundo.pedagogical.v1",
                           "organizacion_espacial": {"topologia": {"valor": "línea", "certeza": "confirmado"}}}
        self.assertTrue(compilar(no_coordination)["legacy"])
        with self.assertRaises(PedagogyError): empaquetar(no_coordination)
        with self.assertRaises(PedagogyError): empaquetar({"schema": "otro"})
        huge = model(); huge["relleno"] = "x" * 250001
        with self.assertRaises(PedagogyError): empaquetar(huge)
        broken = model(); broken["coordinacion"]["steps"][0]["certainty"] = "inventada"
        with self.assertRaises(PedagogyError): empaquetar(broken)

    def test_servidor_rechaza_pedagogia_invalida_en_escena(self):
        record = scene()
        server.validate_scene(record)
        record["pedagogy"]["plan"]["steps"][0]["to"] = 9
        with self.assertRaises(ValueError): server.validate_scene(record)
        record = scene()
        record["pedagogy"]["version"] = 2
        with self.assertRaises(ValueError): server.validate_scene(record)
        record = scene()
        record["pedagogy"] = None
        with self.assertRaises(ValueError): server.validate_scene(record)


    def test_modulo_incluido_en_paquete_y_la_imagen(self):
        package = (ROOT / "scripts" / "package.sh").read_text(encoding="utf-8")
        self.assertIn("backend/pedagogical_persistence.py", package)
        dockerfile = (ROOT / "backend" / "Dockerfile.final").read_text(encoding="utf-8")
        self.assertIn("COPY backend/*.py ./", dockerfile)

    def test_ready_numerico_no_equivale_a_booleano(self):
        value = empaquetar(model())
        value["plan"]["ready"] = 1
        with self.assertRaises(PedagogyError):
            validar(value)

    def test_tamano_con_mensaje_especifico(self):
        data = model()
        data["nota"] = "x" * 250001
        with self.assertRaisesRegex(PedagogyError, "tamaño"):
            empaquetar(data)


if __name__ == "__main__":
    unittest.main()
