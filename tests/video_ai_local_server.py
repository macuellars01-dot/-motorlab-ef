"""Offline functional test server for LUDO Vídeo IA.

Uses the real backend/video_ai.py flow (analysis ticket, review commit, archive and
duplicate detection) with an in-memory record store and simulated media/provider
services. No network calls, no real AI quota and no production NAS data.
"""
import atexit
import base64
import json
import mimetypes
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import traceback
import types
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
TOKEN = b"x" * 40
os.environ["MOTORLAB_TOKEN"] = TOKEN.decode()
os.environ["LUDO_SOCIAL_AUTO"] = "yes"
os.environ["LUDO_VIDEO_ARCHIVE"] = "yes"
os.environ["GEMINI_API_KEY"] = "simulated"
os.environ["GEMINI_MODEL"] = "simulated"

# Reuse the real server.validate() without a PostgreSQL driver.
fake_psycopg = types.ModuleType("psycopg")
fake_types = types.ModuleType("psycopg.types")
fake_json = types.ModuleType("psycopg.types.json")


class Jsonb:
    def __init__(self, value):
        self.value = value


fake_json.Jsonb = Jsonb
fake_psycopg.types = fake_types
sys.modules["psycopg"] = fake_psycopg
sys.modules["psycopg.types"] = fake_types
sys.modules["psycopg.types.json"] = fake_json

import media_engine  # noqa: E402
import providers  # noqa: E402
import server  # noqa: E402
import video_ai  # noqa: E402

TMP = Path(tempfile.mkdtemp(prefix="ludo-video-local-"))
atexit.register(shutil.rmtree, TMP, True)
VIDEOS = TMP / "videos"
IMAGES = TMP / "images"
VIDEOS.mkdir()
IMAGES.mkdir()
video_ai.archive_paths = lambda: (VIDEOS, IMAGES)

from imageio_ffmpeg import get_ffmpeg_exe  # noqa: E402

FIXTURE = TMP / "fixture.mp4"
subprocess.run(
    [
        get_ffmpeg_exe(), "-hide_banner", "-v", "error", "-f", "lavfi", "-i",
        "color=c=red:s=160x120:d=1:r=12", "-c:v", "libx264", "-pix_fmt", "yuv420p",
        str(FIXTURE),
    ],
    check=True,
    timeout=20,
)
MP4 = FIXTURE.read_bytes()
fetch_calls = []
generate_calls = []


def fake_fetch(platform, url):
    assert platform == "facebook"
    assert url == "https://www.facebook.com/share/r/1dVigQa3VJ"
    fetch_calls.append([platform, url])
    return MP4, "Docente Demo"


media_engine.fetch = fake_fetch

GAME = {key: "Contenido observado o propuesto" for key in video_ai.FIELDS}
GAME.update(
    title="Juego de Facebook simulado",
    description="Pase y recepción en parejas.",
    age="10-11 años",
    course="5.º de Primaria",
    material="6 pelotas y 12 aros",
    space="Gimnasio",
    intensity="Media",
    objectives="Coordinación; Cooperación",
    groupings="Parejas",
    type="Juego",
    organization="Parejas",
    development="Pase y recepción",
    rules="No salir del área",
    variants="Aumentar distancia",
    adaptations="Pelota más blanda",
    safety="Mantener distancia",
)
PLAN = {"layout": "pairs", "movement": "short", "materials": {"ball": 6, "hoop": 12}}


def fake_generate(provider, body, model="", key=None):
    generate_calls.append(provider)
    return {
        "reply": "Juego observado en el vídeo simulado.",
        "game": dict(GAME),
        "plan": dict(PLAN),
    }


providers.generate = fake_generate

RECORDS = {}
LOCK = threading.Lock()


def record_list():
    return [dict(record, version=record["version"]) for record in RECORDS.values()]


def sync_impl(batch, *, insert_only=False, known=()):
    if not isinstance(batch, list) or len(batch) > 5000:
        raise ValueError
    with LOCK:
        if known and batch:
            for kind, key, revision in known:
                if type(revision) is not int or revision < 1:
                    raise ValueError
        seen = set()
        for item in batch:
            record = server.validate(item)
            key = (record["type"], record["id"])
            if key in seen:
                raise ValueError
            seen.add(key)
            existing = RECORDS.get(key)
            rev = existing["version"] if existing else 0
            if insert_only and existing is not None:
                from migrate import equivalent
                if equivalent(existing, record):
                    continue
                raise server.Conflict(dict(existing, version=rev))
            if existing is not None and item["version"] in (rev, rev - 1):
                from migrate import equivalent

                def normalized(body):
                    if body["deleted"]:
                        return body
                    field = "updated" if body["type"] == "studio-representation" else "updatedAt"
                    return dict(body, data={field: body["updatedAt"], **body["data"]})

                if equivalent(normalized(existing), normalized(record)):
                    continue
            if rev != item["version"] or (existing and existing["deleted"] and not record["deleted"]):
                raise server.Conflict(dict(existing, version=rev) if existing else None)
            RECORDS[key] = dict(record, version=rev + 1)
        if insert_only:
            from migrate import catalog_ids, check_references
            check_references(batch, RECORDS.values(), catalog_ids(ROOT / "data"))
        return {"protocol": 2, "items": record_list()}


def existing_games():
    return [
        record["data"] for record in RECORDS.values()
        if record["type"] == "game" and not record["deleted"]
    ]


class Handler(BaseHTTPRequestHandler):
    def send_json(self, code, payload):
        body = json.dumps(payload, allow_nan=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, target):
        if not target.is_file() or target.is_symlink():
            return self.send_json(404, {})
        data = target.read_bytes()
        ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/__test__/state":
            if self.headers.get("X-MotorLab-Token") != TOKEN.decode():
                return self.send_json(401, {})
            with LOCK:
                records = [dict(record) for record in RECORDS.values()]
            return self.send_json(200, {
                "records": records,
                "fetchCalls": fetch_calls,
                "generateCalls": generate_calls,
                "videos": sorted(p.name for p in VIDEOS.iterdir()),
                "images": sorted(p.name for p in IMAGES.iterdir()),
            })
        if path.startswith("/api/"):
            if path == "/api/sync":
                return self.send_json(200, {"protocol": 2, "items": record_list()})
            return self.send_json(404, {})
        if path.startswith("/media/videos/ludo-importados/"):
            return self.send_file(VIDEOS / Path(path).name)
        if path.startswith("/media/images/ludo-importados/"):
            return self.send_file(IMAGES / Path(path).name)
        relative = path.lstrip("/") or "index.html"
        target = ROOT / relative
        if target.is_dir():
            target = target / "index.html"
        return self.send_file(target)

    def do_POST(self):
        path = urlsplit(self.path).path
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 16000000:
                return self.send_json(400, {})
            if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
                return self.send_json(400, {})
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError
            if self.headers.get("X-MotorLab-Token") != TOKEN.decode():
                return self.send_json(401, {"error": "No autorizado"})
            if path == "/api/sync":
                result = sync_impl(payload["items"], known=payload.get("known", []))
            elif path == "/api/video-ai/metadata":
                with video_ai.LOCK:
                    result = video_ai.metadata(payload)
            elif path == "/api/video-ai/circuit":
                plan = payload.get("plan")
                if not isinstance(plan, dict) or plan.get("movement") not in ("slalom", "relay"):
                    raise video_ai.AIValidationError("Selecciona slalom o relevos.")
                result = {"objects": video_ai.scene(plan, payload.get("students")), "duration": 12}
            elif path in ("/api/video-ai/analyze", "/api/video-ai/commit", "/api/video-ai/preview"):
                with video_ai.LOCK:
                    if path.endswith("/preview"):
                        ticket = video_ai.verify(payload.get("ticket"), TOKEN)
                        result = {"objects": video_ai.scene(payload.get("plan"), ticket["students"])}
                    elif path.endswith("/analyze"):
                        result = video_ai.analyze(payload, TOKEN, existing_games())
                    else:
                        result = video_ai.commit(payload, TOKEN, existing_games(), sync_impl)
            else:
                return self.send_json(404, {})
        except server.Conflict as exc:
            return self.send_json(409, {"error": "Conflicto de versiones", "remote": exc.args[0]})
        except server.MissingReferences:
            return self.send_json(422, {"error": "Faltan registros vinculados."})
        except (providers.ProviderNotice, video_ai.AIValidationError) as exc:
            return self.send_json(400, {"error": str(exc)})
        except (ValueError, KeyError, TypeError, AttributeError):
            traceback.print_exc()
            return self.send_json(400, {"error": "Datos inválidos o proveedor no disponible"})
        except Exception:
            traceback.print_exc()
            return self.send_json(503, {"error": "Servicio no disponible"})
        return self.send_json(200, result)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(json.dumps({"url": f"http://127.0.0.1:{httpd.server_address[1]}", "token": TOKEN.decode()}), flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
