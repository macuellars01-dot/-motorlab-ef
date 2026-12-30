"""Sincronización HTTP real y conflictos entre dispositivos sin PostgreSQL.

Sustituye psycopg por una base en memoria con transacciones serializables
para ejercitar el Handler y sync() reales de backend/server.py mediante
peticiones HTTP autenticadas. No accede al NAS, a producción ni a proveedores.
"""
import copy
import gzip
import http.client
import json
import os
import sys
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))


class MemoryDatabase:
    def __init__(self):
        self.lock = threading.RLock()
        self.records = {}
        self.history = {}

    def reset(self):
        with self.lock:
            self.records.clear()
            self.history.clear()


STORE = MemoryDatabase()


class FakeCursor:
    def __init__(self, rows):
        self.rows = rows
        self.index = 0

    def __iter__(self):
        return iter(self.rows)

    def fetchone(self):
        if self.index >= len(self.rows):
            return None
        row = self.rows[self.index]
        self.index += 1
        return row

    def fetchall(self):
        rows = self.rows[self.index:]
        self.index = len(self.rows)
        return rows


def _copy(value):
    return json.loads(json.dumps(value, allow_nan=False))


class FakeConnection:
    def __init__(self, *args, **kwargs):
        self.snapshot = None

    def __enter__(self):
        STORE.lock.acquire()
        self.snapshot = (copy.deepcopy(STORE.records), copy.deepcopy(STORE.history))
        return self

    def __exit__(self, exc_type, exc, tb):
        try:
            if exc_type is not None:
                STORE.records, STORE.history = self.snapshot
        finally:
            STORE.lock.release()
        return False

    def commit(self):
        self.snapshot = None

    def rollback(self):
        if self.snapshot:
            STORE.records, STORE.history = self.snapshot

    def execute(self, query, params=None):
        sql = " ".join(str(query).split())
        params = tuple(params or ())
        if sql == "SELECT 1 FROM records LIMIT 1":
            row = next(iter(STORE.records), None)
            return FakeCursor([(1,)] if row else [])
        if sql.startswith("LOCK TABLE records"):
            return FakeCursor([])
        if sql == "SELECT kind,id,rev FROM records":
            return FakeCursor(sorted((k[0], k[1], v[0]) for k, v in STORE.records.items()))
        if sql == "SELECT rev, body FROM records WHERE kind=%s AND id=%s":
            key = (params[0], params[1])
            row = STORE.records.get(key)
            return FakeCursor([(row[0], _copy(row[1]))] if row else [])
        if sql == "SELECT rev,body FROM records":
            return FakeCursor([(v[0], _copy(v[1])) for v in STORE.records.values()])
        if sql == "INSERT INTO record_history VALUES (%s,%s,%s,%s)":
            kind, key, rev, body = params
            STORE.history[(kind, key, rev)] = _copy(body)
            return FakeCursor([])
        if sql.startswith("INSERT INTO records VALUES (%s,%s,%s,%s)"):
            kind, key, rev, body = params
            STORE.records[(kind, key)] = (rev, _copy(body))
            return FakeCursor([])
        if sql == "SELECT body FROM record_history WHERE kind=%s AND id=%s AND rev=%s":
            body = STORE.history.get((params[0], params[1], params[2]))
            return FakeCursor([(_copy(body),)] if body is not None else [])
        if sql == "SELECT body FROM records WHERE kind IN ('game','unit')":
            return FakeCursor([(_copy(v[1]),) for k, v in STORE.records.items()
                               if k[0] in ("game", "unit")])
        if sql == "UPDATE records SET rev=rev+1,body=%s WHERE kind=%s AND id=%s":
            body, kind, key = params
            rev, _ = STORE.records[(kind, key)]
            STORE.records[(kind, key)] = (rev + 1, _copy(body))
            return FakeCursor([])
        raise AssertionError("Consulta no simulada: " + sql)


def install_fake_psycopg():
    import types
    fake = types.ModuleType("psycopg")
    class FakeOperationalError(Exception):
        pass

    fake.connect = lambda *a, **k: FakeConnection(*a, **k)
    fake.Error = Exception
    fake.OperationalError = FakeOperationalError
    fake.ProgrammingError = Exception
    types_mod = types.ModuleType("psycopg.types")
    json_mod = types.ModuleType("psycopg.types.json")
    json_mod.Jsonb = lambda value: value
    sys.modules["psycopg"] = fake
    sys.modules["psycopg.types"] = types_mod
    sys.modules["psycopg.types.json"] = json_mod


install_fake_psycopg()
os.environ.setdefault("MOTORLAB_TOKEN", "h" * 43)
import server  # noqa: E402

# Si otro módulo de pruebas ya importó server con su propio psycopg falso,
# enlazamos el módulo al almacén en memoria de esta suite.
server.psycopg = sys.modules["psycopg"]
from tests.test_pedagogical_persistence import model, scene  # noqa: E402

TOKEN = os.environ["MOTORLAB_TOKEN"]


class HTTPClient:
    def __init__(self, port):
        self.port = port

    def request(self, method, path, payload=None, token=TOKEN, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        try:
            body = None if payload is None else json.dumps(payload)
            request_headers = {"Content-Type": "application/json", "Accept-Encoding": "identity"}
            if token is not None:
                request_headers["X-MotorLab-Token"] = token
            if headers:
                request_headers.update(headers)
            connection.request(method, path, body=body, headers=request_headers)
            response = connection.getresponse()
            raw = response.read()
            if response.getheader("Content-Encoding") == "gzip":
                raw = gzip.decompress(raw)
            return response.status, json.loads(raw) if raw else None
        finally:
            connection.close()

    def sync(self, items, known=(), token=TOKEN):
        return self.request("POST", "/api/sync", {"items": items, "known": list(known)}, token=token)


def game(item_id, title="Juego", stamp="2026-12-29T12:00:00+00:00", **extra):
    data = {"id": item_id, "title": title, "description": "Desc", "updatedAt": stamp, **extra}
    return {"type": "game", "id": item_id, "version": 0, "deleted": False,
            "data": data, "updatedAt": stamp}


def stamp_at(second):
    return f"2026-12-29T12:00:{second:02d}+00:00"


class SyncHTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()
        cls.client = HTTPClient(cls.port)

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join(timeout=5)

    def setUp(self):
        STORE.reset()

    def test_autenticacion_y_ruta_legacy(self):
        status, body = self.client.sync([], token="incorrecto")
        self.assertEqual(status, 401)
        status, _ = self.client.request("POST", "/sync", {"items": []})
        self.assertEqual(status, 409)
        status, _ = self.client.request("GET", "/.env")
        self.assertEqual(status, 404)

    def test_conflicto_entre_dos_dispositivos_conservar_y_aceptar(self):
        key = "game-" + uuid4().hex
        a = game(key, "Versión A", stamp_at(1))
        status, payload = self.client.sync([a])
        self.assertEqual(status, 200)
        remote_a = payload["items"][0]
        self.assertEqual(remote_a["version"], 1)

        # B editó sin conocer la escritura de A (revisión 0): conflicto con
        # el registro completo del servidor y sin sobrescribir nada.
        b = game(key, "Versión B", stamp_at(2))
        status, payload = self.client.sync([b])
        self.assertEqual(status, 409)
        self.assertEqual(payload["remote"]["version"], 1)
        self.assertEqual(payload["remote"]["data"]["title"], "Versión A")
        stored = STORE.records[("game", key)]
        self.assertEqual(stored[0], 1)
        self.assertEqual(stored[1]["data"]["title"], "Versión A")

        # B conserva su copia local: reenvía con la revisión confirmada.
        b["version"] = payload["remote"]["version"]
        status, payload = self.client.sync([b])
        self.assertEqual(status, 200)
        remote_b = payload["items"][0]
        self.assertEqual(remote_b["version"], 2)
        self.assertEqual(remote_b["data"]["title"], "Versión B")

        # A, desactualizado en revisión 1, también recibe conflicto.
        status, payload = self.client.sync([a])
        self.assertEqual(status, 409)
        self.assertEqual(payload["remote"]["version"], 2)
        self.assertEqual(payload["remote"]["data"]["title"], "Versión B")
        self.assertEqual(STORE.records[("game", key)][0], 2)
        self.assertEqual([rev for (k, i, rev) in STORE.history if i == key], [1])

    def test_reintento_idempotente_y_solo_cambia_marca_temporal(self):
        key = "retry-" + uuid4().hex
        original = game(key, stamp=stamp_at(3))
        status, first = self.client.sync([original])
        self.assertEqual(status, 200)
        repeat = dict(original, data=dict(original["data"]), updatedAt=stamp_at(3))
        status, second = self.client.sync([repeat])
        self.assertEqual(status, 200)
        self.assertEqual(second["items"][0]["version"], 1)

        # Otro dispositivo commitea el mismo contenido con su reloj: el
        # servidor no crea una revisión nueva ni devuelve conflicto.
        same = dict(original, data=dict(original["data"], updatedAt=stamp_at(9)),
                    updatedAt=stamp_at(9))
        status, third = self.client.sync([same])
        self.assertEqual(status, 200)
        self.assertEqual(third["items"][0]["version"], 1)
        self.assertEqual(third["items"][0]["updatedAt"], stamp_at(3))
        self.assertEqual(STORE.records[("game", key)][0], 1)

    def test_lote_atomico_ante_registro_invalido(self):
        key = "atomic-" + uuid4().hex
        valid = game(key)
        broken = game("broken-" + uuid4().hex, title="")
        status, _ = self.client.sync([valid, broken])
        self.assertEqual(status, 400)
        self.assertNotIn(("game", key), STORE.records)

    def test_instantanea_conocida_ausente_en_servidor_rechaza_412(self):
        key = "known-" + uuid4().hex
        status, _ = self.client.sync([game(key)])
        self.assertEqual(status, 200)
        other = game("other-" + uuid4().hex)
        status, payload = self.client.sync([other], known=[["game", "missing-" + uuid4().hex, 2]])
        self.assertEqual(status, 412)
        self.assertNotIn(("game", other["id"]), STORE.records)
        status, _ = self.client.sync([other], known=[["game", key, 1]])
        self.assertEqual(status, 200)

    def test_dos_dispositivos_concurrentes_solo_uno_gana(self):
        key = "race-" + uuid4().hex
        barrier = threading.Barrier(2)
        results = {}

        def writer(index):
            item = game(key, f"Versión {index}", stamp=stamp_at(index + 1))
            barrier.wait(timeout=5)
            results[index] = self.client.sync([item])

        threads = [threading.Thread(target=writer, args=(i,)) for i in (1, 2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=10)
        statuses = sorted(results[i][0] for i in (1, 2))
        self.assertEqual(statuses, [200, 409])
        winner = 1 if results[1][0] == 200 else 2
        loser = 3 - winner
        self.assertEqual(results[loser][1]["remote"]["version"], 1)
        stored = STORE.records[("game", key)]
        self.assertEqual(stored[0], 1)
        self.assertEqual(stored[1]["data"]["title"], f"Versión {winner}")

    def test_eliminacion_y_conflicto_con_edicion_antigua(self):
        key = "delete-" + uuid4().hex
        first = game(key, "Original", stamp_at(1))
        self.assertEqual(self.client.sync([first])[0], 200)
        tombstone = {"type": "game", "id": key, "version": 1, "deleted": True,
                     "data": None, "updatedAt": stamp_at(4)}
        status, payload = self.client.sync([tombstone])
        self.assertEqual(status, 200)
        self.assertEqual(payload["items"][0]["version"], 2)
        self.assertTrue(payload["items"][0]["deleted"])

        # Otro dispositivo con la revisión 1 intenta editar: conflicto con
        # el registro eliminado y el datos locales no se pierden.
        old_edit = game(key, "Edición tardía", stamp_at(2))
        old_edit["version"] = 1
        status, payload = self.client.sync([old_edit])
        self.assertEqual(status, 409)
        self.assertTrue(payload["remote"]["deleted"])
        self.assertEqual(payload["remote"]["version"], 2)
        stored = STORE.records[("game", key)]
        self.assertEqual(stored[0], 2)
        self.assertTrue(stored[1]["deleted"])
        self.assertIsNone(stored[1]["data"])

        # Reintento de la baja: idempotente, sin revisión nueva.
        status, payload = self.client.sync([tombstone])
        self.assertEqual(status, 200)
        self.assertEqual(payload["items"][0]["version"], 2)

    def test_representacion_pedagogica_sincroniza_y_resuelve_conflicto(self):
        record = scene()
        item_id = "studio:" + record["id"]
        item = {"type": "studio-representation", "id": item_id, "version": 0,
                "deleted": False, "data": record, "updatedAt": record["updated"]}
        status, payload = self.client.sync([item])
        self.assertEqual(status, 200)
        remote = payload["items"][0]
        self.assertEqual(remote["version"], 1)
        self.assertEqual(remote["data"]["pedagogy"]["plan"], record["pedagogy"]["plan"])
        server.validate_scene(remote["data"])

        stale = copy.deepcopy(item)
        stale["data"]["name"] = "Cambiada desde otro dispositivo"
        stale["data"]["updated"] = "2026-12-29T13:00:00+01:00"
        stale["updatedAt"] = stale["data"]["updated"]
        status, payload = self.client.sync([stale])
        self.assertEqual(status, 409)
        self.assertEqual(payload["remote"]["data"]["pedagogy"]["model"], record["pedagogy"]["model"])

        stale["version"] = payload["remote"]["version"]
        status, payload = self.client.sync([stale])
        self.assertEqual(status, 200)
        updated = payload["items"][0]
        self.assertEqual(updated["version"], 2)
        self.assertEqual(updated["data"]["name"], "Cambiada desde otro dispositivo")
        self.assertEqual(updated["data"]["pedagogy"], record["pedagogy"])

        invalid = copy.deepcopy(stale)
        invalid["version"] = 2
        invalid["data"]["pedagogy"]["plan"]["steps"][0]["to"] = 9
        status, _ = self.client.sync([invalid])
        self.assertEqual(status, 400)
        self.assertEqual(STORE.records[("studio-representation", item_id)][0], 2)


if __name__ == "__main__":
    unittest.main()
