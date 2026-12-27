"""Offline functional server for LUDO Studio AI transport planning.

Serves the real static app and the real backend ludo_ai.chat() pipeline with a
simulated provider that returns spatially incoherent proposals (materials far
from their carriers). No network calls, no AI quota, no NAS data.
"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import threading

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
TOKEN = "local-studio-transport-token"

import providers  # noqa: E402
import ludo_ai  # noqa: E402

received = {"catalog": [], "prompt": ""}
lock = threading.Lock()

# Escenarios con incoherencia espacial que el planificador debe reparar.
# «Conejos en la Cueva» según la ficha v4: cada fila corre al otro extremo a
# coger su aro y sostenerlo en vertical; después el siguiente corredor lo
# atraviesa. La propuesta llega con las incoherencias observadas en el NAS:
# sostener sin transporte vinculado, un transporte que no cubre el paso y un
# paso desplazado del punto de cruce.
CAVE_FETCH = [
    {"kind": "blue", "x": 60, "y": 120, "path": [{"x": 540, "y": 120}], "start": 0, "end": 55},
    {"kind": "blue", "x": 60, "y": 120, "path": [{"x": 540, "y": 120}, {"x": 60, "y": 120}], "start": 40, "end": 100},
]
SCENARIOS = {
    "video-cave-test": {
        "format": "ludomundo-diagram-v1", "gameId": "video-cave-test",
        "items": (
            CAVE_FETCH +
            [{"kind": "blue", "x": 40 + (i % 5) * 20, "y": 60 + (i // 5) * 16, "path": []} for i in range(10)] +
            [{**p, "kind": "red", "y": p["y"] + 140, "path": [{"x": q["x"], "y": q["y"] + 140} for q in p["path"]]}
             for p in CAVE_FETCH] +
            [{"kind": "red", "x": 40 + (i % 5) * 20, "y": 308 + (i // 5) * 14, "path": []} for i in range(10)] +
            [{"kind": "hoop", "x": 540, "y": 138, "path": []},
             {"kind": "hoop", "x": 540, "y": 278, "path": []}]
        ),
        "actions": [
            # Fila 1: el primero corre a coger el aro (sostener SIN transporte) y
            # el segundo lo atraviesa, pero con el paso desplazado del cruce.
            {"player": 0, "action": "run", "from": 0, "to": 55},
            {"player": 0, "action": "hold_hoop_vertical", "from": 55, "to": 100},
            {"player": 1, "action": "approach_hoop", "from": 40, "to": 83},
            {"player": 1, "action": "duck_hoop", "from": 84, "to": 94},
            {"player": 1, "action": "pass_through_hoop", "from": 85, "to": 89},
            {"player": 1, "action": "continue_after_hoop", "from": 95, "to": 100},
            # Fila 2: el transporte del aro no cubre todo el paso del corredor.
            {"player": 12, "action": "run", "from": 0, "to": 55},
            {"player": 12, "action": "hold_hoop_vertical", "from": 55, "to": 100},
            {"player": 13, "action": "approach_hoop", "from": 40, "to": 73},
            {"player": 13, "action": "duck_hoop", "from": 74, "to": 84},
            {"player": 13, "action": "pass_through_hoop", "from": 75, "to": 79},
            {"player": 13, "action": "continue_after_hoop", "from": 85, "to": 100},
        ],
        "transports": [
            {"item": 25, "player": 12, "from": 80, "to": 100},
        ],
    },
    # «El pañuelo»: el pañuelo queda lejos del recorrido del alumno que lo recoge.
    "panuelo-test": {
        "format": "ludomundo-diagram-v1", "gameId": "panuelo-test",
        "items": [
            {"kind": "blue", "x": 80, "y": 100, "path": [{"x": 420, "y": 100}], "start": 20, "end": 80},
            {"kind": "red", "x": 250, "y": 200, "path": [], "angle": 0},
            {"kind": "scarf", "x": 80, "y": 300, "path": []},
        ],
        "actions": [
            {"player": 0, "action": "walk", "from": 20, "to": 80},
            {"player": 0, "action": "pick", "from": 40, "to": 60},
            {"player": 1, "action": "idle", "from": 0, "to": 100},
        ],
        "transports": [{"item": 2, "player": 0, "from": 40, "to": 100}],
    },
    # «El espejo»: pareja enfrentada con gestos espejados, sin transportes.
    "espejo-test": {
        "format": "ludomundo-diagram-v1", "gameId": "espejo-test",
        "items": [
            {"kind": "blue", "x": 200, "y": 150, "path": [], "angle": 90},
            {"kind": "red", "x": 260, "y": 150, "path": [], "angle": 270},
        ],
        "actions": [
            {"player": 0, "action": "reach_left", "from": 0, "to": 30},
            {"player": 1, "action": "reach_right", "from": 0, "to": 30},
            {"player": 0, "action": "balance_right", "from": 31, "to": 60},
            {"player": 1, "action": "balance_left", "from": 31, "to": 60},
            {"player": 0, "action": "crouch", "from": 61, "to": 90},
            {"player": 1, "action": "crouch", "from": 61, "to": 90},
        ],
        "transports": [],
    },
}


def fake_generate(provider, body, model="", key=None):
    text = body["contents"][0]["parts"][0]["text"]
    request = json.loads(text)
    with lock:
        received["catalog"] = request.get("catalog", [])
        received["prompt"] = request.get("prompt", "")
    game_id = str(request["catalog"][0]["id"])
    return {"reply": "Propuesta con coherencia reparada localmente",
            "proposal": json.loads(json.dumps(SCENARIOS[game_id]))}


providers.generate = fake_generate


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _send(self, code, payload, content_type="application/json"):
        data = payload if isinstance(payload, bytes) else json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/api/status":
            with lock:
                return self._send(200, {"received": received})
        if path == "/":
            path = "/index.html"
        candidate = Path(ROOT / path.lstrip("/")).resolve()
        inside = str(candidate).startswith(str(ROOT))
        shared = inside and candidate.is_file() and (
            candidate.parent == ROOT or "data" in candidate.parts
            or "realistic-engine-v08" in candidate.parts)
        if shared:
            import mimetypes
            kind = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
            return self._send(200, candidate.read_bytes(), kind)
        return self._send(404, {"error": "not found"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(length) or b"{}")
        if self.headers.get("X-MotorLab-Token") != TOKEN:
            return self._send(401, {"error": "token"})
        path = self.path.split("?", 1)[0]
        if path == "/api/sync":
            return self._send(200, {"protocol": 2, "items": [], "legacyMedia": []})
        if path == "/api/video-ai/circuit":
            import video_ai
            from studio_catalog import BOARD_ALIASES
            plan = body.get("plan")
            if isinstance(plan, dict) and isinstance(plan.get("materials"), dict):
                to_code = {v: k for k, v in BOARD_ALIASES.items() if k not in ("blue", "red")}
                plan["materials"] = {to_code.get(k, k): n for k, n in plan["materials"].items()}
            if not isinstance(plan, dict) or plan.get("movement") not in ("slalom", "relay"):
                return self._send(400, {"error": "Selecciona slalom o relevos."})
            try:
                return self._send(200, {"objects": video_ai.scene(plan, body.get("students")), "duration": video_ai.SCENE_DURATIONS.get(plan.get("skill"), 12)})
            except ValueError as exc:
                return self._send(400, {"error": str(exc)})
        if path == "/api/ai/chat":
            try:
                return self._send(200, ludo_ai.chat(body))
            except ludo_ai.AIValidationError as exc:
                return self._send(400, {"error": str(exc)})
            except ValueError as exc:
                return self._send(400, {"error": str(exc)})
        return self._send(404, {"error": "not found"})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8799
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"READY {port}", flush=True)
    server.serve_forever()
