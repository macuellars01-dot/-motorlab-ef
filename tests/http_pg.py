"""Validación HTTP real sobre PostgreSQL real, con dos dispositivos y reinicio.

Uso (con PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE apuntando a una base de
pruebas aislada y psycopg instalado):

    python3 -B tests/http_pg.py

Arranca backend/server.py como subproceso, ejecuta peticiones HTTP reales,
comprueba conflictos/atomicidad/persistencia y reinicia el servidor para
confirmar que las revisiones sobreviven. No usa NAS, producción ni proveedores.
"""
import gzip
import http.client
import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))
PORT = int(os.environ.get("LUDO_HTTP_TEST_PORT", "8090"))
TOKEN = os.environ.setdefault("MOTORLAB_TOKEN", "ci-synthetic-motorlab-token-0123456789abcdef")


def request(method, path, payload=None, token=TOKEN):
    connection = http.client.HTTPConnection("127.0.0.1", PORT, timeout=15)
    try:
        body = None if payload is None else json.dumps(payload)
        headers = {"Content-Type": "application/json", "Accept-Encoding": "identity"}
        if token is not None:
            headers["X-MotorLab-Token"] = token
        connection.request(method, path, body=body, headers=headers)
        response = connection.getresponse()
        raw = response.read()
        if response.getheader("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        return response.status, json.loads(raw) if raw else None
    finally:
        connection.close()


def sync(items, known=(), token=TOKEN):
    return request("POST", "/api/sync", {"items": items, "known": list(known)}, token=token)


def item_of(payload, key):
    return next(row for row in payload["items"] if row["id"] == key)


def game(key, title, second):
    stamp = f"2026-12-30T10:00:{second:02d}+00:00"
    return {"type": "game", "id": key, "version": 0, "deleted": False,
            "data": {"id": key, "title": title, "description": "Prueba sintética",
                     "updatedAt": stamp},
            "updatedAt": stamp}


def start_server():
    env = dict(os.environ)
    env["MOTORLAB_TOKEN"] = TOKEN
    process = subprocess.Popen(
        [sys.executable, "-B", str(ROOT / "backend" / "server.py")],
        cwd=str(ROOT), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True)
    deadline = time.time() + 30
    while time.time() < deadline:
        if process.poll() is not None:
            output = process.stdout.read() if process.stdout else ""
            raise RuntimeError("El servidor terminó antes de tiempo:\n" + output)
        try:
            status, payload = request("GET", "/health", token=None)
            if status == 200 and payload.get("ok"):
                return process
        except OSError:
            pass
        time.sleep(0.2)
    process.terminate()
    raise RuntimeError("El servidor no respondió a /health a tiempo")


def stop_server(process):
    process.terminate()
    try:
        process.wait(timeout=8)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=5)
    if process.stdout:
        process.stdout.close()


def main():
    process = start_server()
    created_game = "pg-game-" + uuid4().hex
    deleted_game = "pg-delete-" + uuid4().hex
    atomic_game = "pg-atomic-" + uuid4().hex
    pedagogy_record_id = "pg-" + uuid4().hex
    pedagogy_id = "studio:" + pedagogy_record_id
    try:
        assert sync([], token="incorrecto")[0] == 401
        assert request("POST", "/sync", {"items": []})[0] == 409
        assert request("GET", "/.env")[0] == 404

        # Dos dispositivos: A crea, B intenta editar con revisión obsoleta.
        status, first = sync([game(created_game, "Versión A", 1)])
        assert status == 200, (status, first)
        remote_a = item_of(first, created_game)
        assert remote_a["version"] == 1 and remote_a["data"]["title"] == "Versión A"
        stale = game(created_game, "Versión B", 2)
        status, conflict = sync([stale])
        assert status == 409 and conflict["remote"]["version"] == 1
        assert conflict["remote"]["data"]["title"] == "Versión A"
        stale["version"] = conflict["remote"]["version"]
        status, second = sync([stale])
        assert status == 200 and item_of(second, created_game)["version"] == 2, (status, second)
        assert item_of(second, created_game)["data"]["title"] == "Versión B"
        status, conflict = sync([remote_a])
        assert status == 409 and conflict["remote"]["version"] == 2

        # Reintento idempotente y misma información con otra marca temporal.
        status, retry = sync([game(created_game, "Versión B", 2) | {"version": 1}])
        assert status == 200 and item_of(retry, created_game)["version"] == 2
        status, same = sync([game(created_game, "Versión B", 9) | {"version": 2}])
        assert status == 200 and item_of(same, created_game)["version"] == 2

        # Dos escrituras concurrentes con la misma revisión base: una gana.
        race = "pg-race-" + uuid4().hex
        barrier = threading.Barrier(2)
        results = {}

        def writer(index):
            barrier.wait(timeout=5)
            results[index] = sync([game(race, f"Carrera {index}", index + 1)])

        threads = [threading.Thread(target=writer, args=(i,)) for i in (1, 2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=20)
        statuses = sorted(results[i][0] for i in (1, 2))
        assert statuses == [200, 409], results
        winner = 1 if results[1][0] == 200 else 2
        loser = 3 - winner
        assert results[loser][1]["remote"]["version"] == 1

        # Instantánea conocida ausente en el servidor: 412 sin escribir.
        status, _ = sync([game(atomic_game, "No debe existir", 1)],
                         known=[["game", "pg-missing-" + uuid4().hex, 3]])
        assert status == 412
        # Lote inválido: rollback completo del primer registro válido.
        broken = game("pg-broken-" + uuid4().hex, "", 1)
        status, _ = sync([game(atomic_game, "Tampoco", 1), broken])
        assert status == 400

        # Baja lógica y conflicto con una edición antigua.
        status, created = sync([game(deleted_game, "Original", 1)])
        assert status == 200 and item_of(created, deleted_game)["version"] == 1
        tombstone = {"type": "game", "id": deleted_game, "version": 1, "deleted": True,
                     "data": None, "updatedAt": "2026-12-30T10:00:05+00:00"}
        status, deleted = sync([tombstone])
        assert status == 200 and item_of(deleted, deleted_game)["version"] == 2
        assert item_of(deleted, deleted_game)["deleted"] is True
        late = game(deleted_game, "Tarde", 2) | {"version": 1}
        status, conflict = sync([late])
        assert status == 409 and conflict["remote"]["deleted"] is True
        status, repeat = sync([tombstone])
        assert status == 200 and item_of(repeat, deleted_game)["version"] == 2

        # Representación con ficha pedagógica: sincroniza, valida y conserva
        # el plan aunque otro dispositivo actualice con la revisión correcta.
        from tests.test_pedagogical_persistence import model, scene
        record = scene()
        record.update(id=pedagogy_record_id, gameId="128p-001",
                      updated="2026-12-30T10:00:00+00:00")
        item = {"type": "studio-representation", "id": pedagogy_id, "version": 0,
                "deleted": False, "data": record, "updatedAt": record["updated"]}
        status, created = sync([item])
        assert status == 200, (status, created)
        assert item_of(created, pedagogy_id)["version"] == 1
        assert item_of(created, pedagogy_id)["data"]["pedagogy"]["plan"] == record["pedagogy"]["plan"]
        stale_record = json.loads(json.dumps(item))
        stale_record["data"]["name"] = "Cambiada"
        stale_record["data"]["updated"] = "2026-12-30T11:00:00+00:00"
        stale_record["updatedAt"] = stale_record["data"]["updated"]
        status, conflict = sync([stale_record])
        assert status == 409 and conflict["remote"]["data"]["name"] == record["name"]
        stale_record["version"] = conflict["remote"]["version"]
        status, updated = sync([stale_record])
        assert status == 200 and item_of(updated, pedagogy_id)["version"] == 2
        assert item_of(updated, pedagogy_id)["data"]["pedagogy"]["model"] == model()
        invalid = json.loads(json.dumps(stale_record))
        invalid["version"] = 2
        invalid["data"]["pedagogy"]["plan"]["steps"][0]["to"] = 9
        status, _ = sync([invalid])
        assert status == 400
    finally:
        stop_server(process)

    # Reinicio real del proceso: las revisiones y contenidos persisten.
    process = start_server()
    try:
        status, payload = sync([])
        assert status == 200, (status, payload)
        rows = {row["id"]: row for row in payload["items"]}
        assert rows[created_game]["version"] == 2
        assert rows[created_game]["data"]["title"] == "Versión B"
        assert rows[deleted_game]["deleted"] is True
        assert atomic_game not in rows
        assert rows[pedagogy_id]["version"] == 2
        assert rows[pedagogy_id]["data"]["pedagogy"]["plan"] == record["pedagogy"]["plan"]
        assert rows[race]["version"] == 1
    finally:
        stop_server(process)
    print("OK HTTP real + PostgreSQL: autenticación, dos dispositivos, conflictos, "
          "escritura concurrente, atomicidad, baja lógica, pedagogía y reinicio.")


if __name__ == "__main__":
    main()
