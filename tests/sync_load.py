"""Authenticated loopback load check. Run via stdin in the isolated Compose app."""
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from threading import Thread
from time import perf_counter
from uuid import uuid4
import gzip
import json
import os
import random
import statistics
import psycopg
import server

schema = "perf_" + uuid4().hex
os.environ["PGOPTIONS"] = "-c search_path=" + schema
with psycopg.connect() as db:
    db.execute("CREATE SCHEMA " + schema)
    for name in ("records", "record_history"):
        db.execute(f"CREATE TABLE {name} (LIKE public.{name} INCLUDING ALL)")

http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
thread = Thread(target=http.serve_forever, daemon=True)
thread.start()
count = 2724
stamp = "2026-01-01T00:00:00Z"
rng = random.Random(37)
words = "pista corro saltar conos balón relevo lanzar derecha izquierda grupo pareja cuerda círculo arco movimiento pasos avanzar detener cambiar volver aro".split()
entries = []
for i in range(count):
    key = f"synthetic-{i}"
    data = dict(id=key, title=f"Juego {i}", manual=True, updatedAt=stamp,
                description=" ".join(rng.choices(words,k=65)))
    entries.append(dict(id=key,type="game",version=0,deleted=False,updatedAt=stamp,data=data))


def request(encoding, items=()):
    start = perf_counter()
    client = HTTPConnection(*http.server_address, timeout=30)
    try:
        client.request("POST","/api/sync",json.dumps({"items":items}),headers={
            "X-MotorLab-Token":os.environ["MOTORLAB_TOKEN"],
            "Content-Type":"application/json","Accept-Encoding":encoding})
        response = client.getresponse()
        raw = response.read()
        assert response.status == 200 and len(raw)==int(response.getheader("Content-Length"))
        compressed = response.getheader("Content-Encoding")=="gzip"
        decoded = gzip.decompress(raw) if compressed else raw
        rows = json.loads(decoded)["items"]
        assert len(rows)==count
        assert {r["id"]:r for r in rows} == expected
        return len(raw), round((perf_counter()-start)*1000), compressed
    finally:
        client.close()


try:
    expected={r["id"]:dict(r,version=1) for r in entries}
    original,seed_ms,_ = request("identity",entries)
    for encoding in ("gzip;q=0, identity", "gzip;q=0.000", "br", "gzip;q=bogus"):
        assert not request(encoding)[2]
    assert request("br, GZip; q=0.5")[2]
    with ThreadPoolExecutor(4) as pool:
        plain=list(pool.map(request, ["identity"]*16))
    assert all(not r[2] and r[0]==original for r in plain)
    with ThreadPoolExecutor(4) as pool:
        results=list(pool.map(request, ["gzip"]*16))
    delays=sorted(r[1] for r in results)
    print(json.dumps(dict(records=count, clients=4, reads=len(results), initial_ms=seed_ms,
                          identity_bytes=original, response_bytes=results[0][0],
                          identity_median_ms=statistics.median(r[1] for r in plain),
                          identity_max_ms=max(r[1] for r in plain),
                          gzip_median_ms=statistics.median(delays), gzip_max_ms=max(delays))), flush=True)
    assert all(r[2] and r[0]<original for r in results)
finally:
    http.shutdown()
    http.server_close()
    thread.join()
    with psycopg.connect() as db:
        db.execute("DROP SCHEMA "+schema+" CASCADE")
