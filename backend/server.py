"""Private, same-origin installation. Each batch commits before acknowledgement."""
import gzip
import hmac
import json
import os
import re
import traceback
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import psycopg
from psycopg.types.json import Jsonb
import providers
import private_media
from migrate import MissingReferences, prepare
from ludo_ai import AIValidationError, chat, validate_diagram_items, validate_action_timeline
from catalog_bridge import CatalogMismatch, ai_catalog, current_catalog
from studio_catalog import STUDIO_KINDS, CARRYABLE_KINDS, MATERIALS, public_catalog

# Objetivos de lanzamiento en escenas guardadas: porterías y materiales
# que reciben lanzamientos (throw sin recepción en el catálogo: cono,
# diana, canasta, red). Misma familia que el editor y ludo_ai.
SHOT_TARGET_KINDS = {"porteria"} | {
    mid for mid, m in MATERIALS.items()
    if "throw" in (m.get("compatibleActions") or [])
    and "catch" not in (m.get("compatibleActions") or [])
}

ROOT = Path(__file__).parent / "public"
TOKEN = os.environ["MOTORLAB_TOKEN"].encode()
MEDIA_BASES = private_media.legacy_bases()
if len(TOKEN) < 32:
    raise RuntimeError("Usa un token aleatorio de al menos 32 caracteres")


class Conflict(Exception):
    pass


def bounded(n, lo, hi):
    return type(n) in (float,int) and lo <= n <= hi


def by_id(obj_id, objects):
    for o in objects:
        if o.get("id")==obj_id:
            return o
    return {}


def validate_scene(data):
    objects = data["objects"]
    if not isinstance(objects,list) or not 1 <= len(objects) <= 500:
        raise ValueError
    if not all(isinstance(data[k],str) and data[k] for k in ("name","gameId","title")):
        raise ValueError
    if not bounded(data.get("duration",6),1,180):
        raise ValueError
    if type(data.get("speed",1)) not in (int,float) or data.get("speed",1) not in (.5,1,2) or type(data.get("loop",False)) is not bool:
        raise ValueError
    if "presentation" in data:
        p = data["presentation"]
        if (not isinstance(p,dict) or set(p)!={"title","cues"} or not isinstance(p["title"],str)
                or len(p["title"])>100 or not isinstance(p["cues"],list) or len(p["cues"])>30):
            raise ValueError
        previous = -1
        for cue in p["cues"]:
            if (not isinstance(cue,dict) or set(cue)!={"at","text","blue","red"}
                    or type(cue["at"]) is not int or not previous < cue["at"] <= 100
                    or not isinstance(cue["text"],str) or len(cue["text"])>150
                    or (cue["blue"] is None)!=(cue["red"] is None)
                    or any(v is not None and (type(v) is not int or not 0<=v<=999) for v in (cue["blue"],cue["red"]))):
                raise ValueError
            previous = cue["at"]
    if "pedagogy" in data:
        from pedagogical_persistence import PedagogyError, validar as validar_pedagogia
        try:
            validar_pedagogia(data["pedagogy"])
        except PedagogyError as exc:
            raise ValueError from exc
    ids = set()
    players = {o["id"] for o in objects if o["kind"] == "alumno"}
    carry_busy = {}
    carry_by_player = {}
    for obj in objects:
        if type(obj["id"]) != int or obj["id"] in ids:
            raise ValueError
        ids.add(obj["id"])
        if obj["kind"] not in STUDIO_KINDS:
            raise ValueError
        if not re.fullmatch("#[0-9a-fA-F]{6}",obj["color"]):
            raise ValueError
        if not bounded(obj.get("angle",0),0,360) or not bounded(obj.get("scale",1),.4,5):
            raise ValueError
        a,b = obj.get("start",0),obj.get("end",100)
        if not bounded(a,0,100) or not bounded(b,0,100) or a>=b:
            raise ValueError
        if not isinstance(obj["path"],list) or len(obj["path"])>500:
            raise ValueError
        if "props" in obj:
            props = obj["props"]
            if not isinstance(props, dict) or not props or set(props) - {"width","height","depth","weightKg","friction","restitution","soft"}:
                raise ValueError
            for key, lo, hi in (("width",.05,5),("height",.05,5),("depth",.05,5),("weightKg",0,100),("friction",0,1),("restitution",0,1)):
                if key in props and not bounded(props[key], lo, hi):
                    raise ValueError
            if "soft" in props and type(props["soft"]) is not bool:
                raise ValueError
        if "motionCues" in obj:
            cues = obj["motionCues"]
            if obj["kind"] != "alumno":
                raise ValueError
            validate_action_timeline(cues,obj["id"])
        if "carryCues" in obj:
            cues = obj["carryCues"]
            # Cadena de posesión: un balón puede combinar pases aéreos
            # (passSequence) y posesión en las manos (carryCues) si se
            # intercalan sin solapes y cada pase sale del portador anterior
            # y llega al receptor que toma la posesión.
            possession_ok = False
            if isinstance(obj.get("passSequence"), list) and isinstance(cues, list):
                carries = sorted(cues, key=lambda c: c.get("from", 0))
                passes = sorted(obj["passSequence"], key=lambda x: x.get("start", 0))
                possession_ok = all(
                    not (c["from"] < p2["end"] and p2["start"] < c["to"])
                    for c in carries for p2 in passes) and all(
                    (not [c for c in carries if c["to"] <= p2["start"]] or
                     [c for c in carries if c["to"] <= p2["start"]][-1]["player"] == p2["from"]) and
                    (not [c for c in carries if c["from"] >= p2["end"]] or
                     [c for c in carries if c["from"] >= p2["end"]][0]["player"] == p2["to"])
                    for p2 in passes)
            if (obj["kind"] not in set(CARRYABLE_KINDS)
                    or obj["path"] or "passLink" in obj or "shotLink" in obj
                    or ("passSequence" in obj and not possession_ok)
                    or not isinstance(cues, list) or len(cues) > 20):
                raise ValueError
            previous = 0
            for cue in cues:
                has_co = isinstance(cue, dict) and "coPlayer" in cue
                expected_keys = {"player","from","to","coPlayer"} if has_co else {"player","from","to"}
                if (not isinstance(cue, dict) or set(cue) != expected_keys
                        or type(cue["player"]) is not int or cue["player"] not in players
                        or (has_co and (type(cue["coPlayer"]) is not int or cue["coPlayer"] not in players or cue["coPlayer"] == cue["player"]))
                        or type(cue["from"]) is not int or type(cue["to"]) is not int
                        or not previous <= cue["from"] < cue["to"] <= 100):
                    raise ValueError
                for pid in ((cue["player"], cue["coPlayer"]) if has_co else (cue["player"],)):
                    used = carry_busy.setdefault(pid, [])
                    own = carry_by_player.setdefault(pid, [])
                    # Un material personal puede coexistir con un transporte
                    # cooperativo: la carga compartida va sobre el material
                    # propio (p. ej. el balón entre las dos picas de la pareja).
                    # Dos materiales personales simultáneos no son válidos.
                    if not has_co and any("coPlayer" not in prev and a < cue["to"] and cue["from"] < b
                                          for prev,(a,b) in zip(own,used)):
                        raise ValueError
                    used.append((cue["from"],cue["to"]))
                    own.append(cue)
                previous = cue["to"]
        if "passLink" in obj:
            link = obj["passLink"]
            if (obj["kind"] != "balon" or not obj["path"] or obj.get("closed") or "passSequence" in obj
                    or not isinstance(link, dict) or set(link) != {"from", "to"}
                    or any(type(i) is not int or i not in players for i in link.values())
                    or link["from"] == link["to"]):
                raise ValueError
        if "passSequence" in obj:
            seq = obj["passSequence"]
            if (obj["kind"] != "balon" or obj.get("closed") or "passLink" in obj or "shotLink" in obj
                    or not isinstance(seq, list) or not 1 <= len(seq) <= 20):
                raise ValueError
            prev_end = 0
            for seg in seq:
                if (not isinstance(seg, dict) or set(seg) != {"from", "to", "start", "end"}
                        or any(type(seg[k]) is not int for k in ("from", "to", "start", "end"))
                        or seg["from"] not in players or seg["to"] not in players
                        or seg["from"] == seg["to"]
                        or not prev_end <= seg["start"] < seg["end"] <= 100):
                    raise ValueError
                prev_end = seg["end"]
        if "shotLink" in obj:
            link=obj["shotLink"]
            goals={o["id"] for o in objects if o["kind"] in SHOT_TARGET_KINDS and not o["path"]}
            if (obj["kind"]!="balon" or not obj["path"] or obj.get("closed") or "passLink" in obj
                    or not isinstance(link,dict) or set(link)!={"from","goal","style"}
                    or type(link["from"]) is not int or link["from"] not in players
                    or type(link["goal"]) is not int or link["goal"] not in goals
                    or link["style"] not in ("kick","throw")):
                raise ValueError
        if "shotSequence" in obj:
            seq=obj["shotSequence"]
            goals={o["id"] for o in objects if o["kind"] in SHOT_TARGET_KINDS and not o["path"]}
            if (obj["kind"]!="balon" or obj.get("closed") or "passLink" in obj or "shotLink" in obj
                    or "passSequence" in obj or "carryCues" in obj
                    or not isinstance(seq,list) or not 1<=len(seq)<=6):
                raise ValueError
            prev=0
            for seg in seq:
                if (not isinstance(seg,dict)
                        or set(seg)!={"from","goal","style","start","end","heldFrom","heldTo","landing"}
                        or type(seg["from"]) is not int or seg["from"] not in players
                        or type(seg["goal"]) is not int or seg["goal"] not in goals
                        or seg["style"] not in ("kick","throw")
                        or any(type(seg[k]) is not int for k in ("start","end","heldFrom","heldTo"))
                        or not prev<=seg["heldFrom"]<=seg["heldTo"]<=seg["start"]<seg["end"]<=100
                        or not isinstance(seg["landing"],list) or len(seg["landing"])!=2
                        or any(type(v) not in (int,float) or abs(v)>3 for v in seg["landing"])
                        or not any(c["action"]==seg["style"] and c["from"]<seg["start"]<c["to"]
                                   for c in (by_id(seg["from"],objects).get("motionCues") or []))):
                    raise ValueError
                prev=seg["end"]
        for point in [obj,*obj["path"]]:
            if not bounded(point["x"],20,780) or not bounded(point["y"],20,460):
                raise ValueError


def validate_payload(kind,data,stamp):
    if data.get("updated" if kind=="studio-representation" else "updatedAt",stamp)!=stamp:
        raise ValueError
    if kind=="studio-representation":
        validate_scene(data)
    if kind=="unit" and "sessionOrder" in data:
        order=data["sessionOrder"]
        if (not isinstance(order,list) or any(not isinstance(k,str) or not k.strip() for k in order)
                or len(set(order))!=len(order)):
            raise ValueError
    if kind=="session":
        if not isinstance(data["games"],list) or len(data["games"])>500:
            raise ValueError
        for entry in data["games"]:
            game = entry if isinstance(entry,str) else entry["id"]
            if not isinstance(game,str) or not game.strip():
                raise ValueError
    if kind=="game":
        if not isinstance(data.get("description",""),str):
            raise ValueError
        if not isinstance(data.get("imageUrls",[]),list):
            raise ValueError
        for url in [data.get("videoUrl",""),*data.get("imageUrls",[])]:
            if not isinstance(url,str) or urlsplit(url).scheme not in ("","https","http"):
                raise ValueError
    json.dumps(data,allow_nan=False)


def validate(item):
    if not isinstance(item, dict):
        raise ValueError
    kind, key, revision, deleted, data, stamp = (item[k] for k in
        ("type", "id", "version", "deleted", "data", "updatedAt"))
    if kind not in ("game", "session", "unit", "studio-representation", "diagram"):
        raise ValueError
    if not re.fullmatch(r"[\w:.-]{1,180}", key) or key in ("__proto__", "prototype", "constructor"):
        raise ValueError
    if type(revision) != int or revision < 0 or type(deleted) != bool:
        raise ValueError
    if datetime.fromisoformat(stamp).tzinfo is None:
        raise ValueError
    if deleted:
        if data is not None or kind not in ("unit", "session", "game", "studio-representation"):
            raise ValueError
    else:
        if not isinstance(data, dict):
            raise ValueError
        validate_payload(kind,data,stamp)
        if kind == "diagram":
            validate_diagram_items(data["items"])
            if key != "diagram:" + data["gameId"]:
                raise ValueError
        elif kind == "studio-representation":
            if key != "studio:" + data["id"] or not isinstance(data["objects"], list):
                raise ValueError
        elif key != data["id"]:
            raise ValueError
        if kind in ("session", "unit", "game"):
            name = data["title" if kind == "game" else "name"]
            if not isinstance(name, str) or not name.strip():
                raise ValueError
    return dict(type=kind, id=key, data=data, deleted=deleted, updatedAt=stamp)


class OlderSnapshot(Exception):
    pass


def sync(batch, *, insert_only=False, known=()):
    if not isinstance(batch, list) or len(batch) > 5000:
        raise ValueError
    with psycopg.connect() as db:
        if batch:
            db.execute("LOCK TABLE records IN SHARE ROW EXCLUSIVE MODE")
        if not isinstance(known, (list, tuple)):
            raise ValueError
        if known and batch:
            # The write lock keeps this check and the complete batch atomic.
            current = {(k,i):v for k,i,v in db.execute("SELECT kind,id,rev FROM records")}
            for kind,key,revision in known:
                if type(revision) is not int or revision < 1:
                    raise ValueError
                if current.get((kind,key), 0) < revision:
                    raise OlderSnapshot
        seen = set()
        for item in batch:
            record = validate(item)
            key = record["type"], record["id"]
            if key in seen:
                raise ValueError
            seen.add(key)
            row = db.execute("SELECT rev, body FROM records WHERE kind=%s AND id=%s", key).fetchone()
            rev, old = row or (0, None)
            if insert_only and old is not None:
                from migrate import equivalent
                if equivalent(old, record):
                    continue
                raise Conflict(dict(old, version=rev))
            if old is not None and item["version"] in (rev, rev-1):
                from migrate import equivalent
                # A browser materializes a missing legacy date from the envelope.
                # A replay of that same record is not an edit or a new revision.
                def normalized(body):
                    if body["deleted"]:
                        return body
                    field = "updated" if body["type"] == "studio-representation" else "updatedAt"
                    return dict(body, data={field: body["updatedAt"], **body["data"]})
                if equivalent(normalized(old), normalized(record)):
                    continue
                # Reconciliación por contenido: si solo difieren las marcas
                # temporales (relojes de dispositivos), el registro no es un
                # cambio real; se conserva la versión del servidor sin crear
                # una revisión nueva.
                def content_of(body):
                    if body["deleted"]:
                        return {"deleted": True}
                    field = "updated" if body["type"] == "studio-representation" else "updatedAt"
                    data = dict(body["data"])
                    data.pop(field, None)
                    return {"deleted": False, "data": data}
                if equivalent(content_of(old), content_of(record)):
                    continue
            if rev != item["version"] or (old and old["deleted"] and not record["deleted"]):
                raise Conflict(dict(old,version=rev) if old else None)
            if old:
                db.execute("INSERT INTO record_history VALUES (%s,%s,%s,%s)",(*key,rev,Jsonb(old)))
            db.execute("""INSERT INTO records VALUES (%s,%s,%s,%s)
                ON CONFLICT(kind,id) DO UPDATE SET rev=excluded.rev,body=excluded.body""",
                       (*key, rev+1, Jsonb(record)))
        rows = db.execute("SELECT rev,body FROM records").fetchall()
        if insert_only:
            from migrate import check_references, catalog_ids
            check_references(batch, (body for _, body in rows), catalog_ids(ROOT / "data"))
    return {"protocol": 2, "items": [dict(body, version=v) for v, body in rows]}


def trash():
    with psycopg.connect() as db:
        rows = db.execute("""SELECT r.kind,r.id,r.rev,r.body->>'updatedAt',h.body->'data'->>'name'
            FROM records r JOIN record_history h
            ON (h.kind,h.id,h.rev)=(r.kind,r.id,r.rev-1)
            WHERE r.kind IN ('session','unit','game','studio-representation') AND r.body->>'deleted'='true'
            AND h.body->>'deleted'='false' ORDER BY r.body->>'updatedAt' DESC,r.id""")
        return {"items":[dict(type=k,id=i,version=v,deletedAt=t,name=n) for k,i,v,t,n in rows]}


def undelete(payload):
    kind, key, revision = (payload[k] for k in ("type","id","version"))
    if kind not in ("session","unit","game","studio-representation") or not isinstance(key,str) or type(revision) != int or revision < 2:
        raise ValueError
    with psycopg.connect() as db:
        db.execute("LOCK TABLE records IN SHARE ROW EXCLUSIVE MODE")
        current = db.execute("SELECT rev,body FROM records WHERE kind=%s AND id=%s",
                             (kind,key)).fetchone()
        if not current:
            raise Conflict(None)
        rev, body = current
        if rev == revision+1 and not body["deleted"]:
            tomb = db.execute("SELECT body FROM record_history WHERE kind=%s AND id=%s AND rev=%s",
                              (kind,key,revision)).fetchone()
            if tomb and tomb[0]["deleted"]:
                return dict(type=kind,id=key,version=rev)
        if rev != revision or not body["deleted"]:
            raise Conflict(None)
        previous = db.execute("SELECT body FROM record_history WHERE kind=%s AND id=%s AND rev=%s",
                              (kind,key,revision-1)).fetchone()
        if not previous or previous[0]["deleted"]:
            raise Conflict(None)
        stamp = datetime.now().astimezone().isoformat()
        data = dict(previous[0]["data"])
        data["updated" if kind == "studio-representation" else "updatedAt"] = stamp
        if kind == "unit":
            data["sessionOrder"] = []
        elif kind == "session" and data.get("unitId"):
            linked = db.execute("SELECT body FROM records WHERE kind='unit' AND id=%s",
                                (data["unitId"],)).fetchone()
            if not linked or linked[0]["deleted"]:
                data["unitId"] = ""
        restored = validate(dict(type=kind,id=key,data=data,updatedAt=stamp,deleted=False,version=rev))
        from migrate import check_references, catalog_ids
        rows = db.execute("SELECT body FROM records WHERE kind IN ('game','unit')")
        check_references([restored], (row[0] for row in rows), catalog_ids(ROOT / "data"))
        db.execute("INSERT INTO record_history VALUES (%s,%s,%s,%s)",(kind,key,rev,Jsonb(body)))
        db.execute("UPDATE records SET rev=rev+1,body=%s WHERE kind=%s AND id=%s",
                   (Jsonb(restored),kind,key))
    return dict(type=kind,id=key,version=rev+1)


def supports_gzip(header):
    for entry in header.lower().split(","):
        coding, *params = entry.strip().split(";")
        if coding.strip() != "gzip":
            continue
        if not params:
            return True
        match = re.fullmatch(r"q=(0(?:[.]\d{0,3})?|1(?:[.]0{0,3})?)", params[0].strip())
        return len(params) == 1 and bool(match) and float(match[1]) > 0
    return False


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, code, payload):
        body = json.dumps(payload, allow_nan=False).encode()
        self.send_response(code)
        if code == 200 and urlsplit(self.path).path in ("/api/sync", "/api/recover"):
            private_media.grant(self, TOKEN)
            self.send_header("Vary", "Accept-Encoding")
            if len(body) >= 4096 and supports_gzip(self.headers.get("Accept-Encoding", "")):
                compressed = gzip.compress(body, compresslevel=1)
                if len(compressed) < len(body):
                    body = compressed
                    self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_HEAD(self):
        path = urlsplit(self.path).path
        if path in ("/thumbnail", "/api/thumbnail", "/motorlab/thumbnail"):
            return private_media.thumbnail(self, TOKEN)
        if path.startswith(("/motorlab/media/", "/media/images/", "/media/videos/", "/images/", "/videos/")):
            return private_media.serve(self, path, TOKEN)
        self.send_response(404)
        self.end_headers()

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ("/thumbnail", "/api/thumbnail", "/motorlab/thumbnail"):
            return private_media.thumbnail(self, TOKEN)
        if path.startswith(("/motorlab/media/", "/media/images/", "/media/videos/", "/images/", "/videos/")):
            return private_media.serve(self, path, TOKEN)
        if path in ("/health", "/api/health"):
            try:
                with psycopg.connect(connect_timeout=3) as db:
                    db.execute("SELECT 1 FROM records LIMIT 1")
                return self.send(200, {"ok": True, "service": "motorlab-api"})
            except psycopg.Error:
                return self.send(503, {"ok": False})
        if path == "/sync":
            return self.api("/api/sync")
        if path in ("/api/sync","/api/usage","/api/trash"):
            return self.api(path)
        if path == "/api/catalog/studio":
            return self.send(200, public_catalog())
        # Only serve packaged web assets, never the source tree or configuration.
        path = "index.html" if path == "/" else path.lstrip("/")
        if not re.fullmatch(r"(?:data/[\w.-]+\.json|realistic-engine-v08/assets/[\w.-]+\.glb|studio-engine/[\w.-]+\.js|catalog-studio\.json|[\w.-]+\.(?:html|css|js|png|jpg|webmanifest))", path) or not (ROOT/path).is_file():
            return self.send(404, {})
        import mimetypes
        body = (ROOT/path).read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", (mimetypes.guess_type(path)[0] or "application/octet-stream"))
        # Los archivos estáticos deben revalidarse siempre: sin esta cabecera
        # el navegador puede servir copias caducadas del motor 3D.
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path == "/sync":
            return self.send(409, {"error":"Actualiza el cliente para guardar con revisiones."})
        self.api(self.path)

    def api(self, path):
        reading = path == "/api/catalog/read" and self.command == "POST"
        if reading:
            secret = os.getenv("LUDOMUNDO_READ_TOKEN","").encode()
            if len(secret)<32 or hmac.compare_digest(secret,TOKEN) or not hmac.compare_digest(secret,self.headers.get("X-Ludo-Read","").encode()):
                return self.send(401, {})
        elif not hmac.compare_digest(TOKEN, self.headers.get("X-MotorLab-Token", "").encode()):
            return self.send(401, {})
        try:
            payload = {"items": []}
            if self.command == "POST":
                n = int(self.headers.get("Content-Length", "0"))
                if not 0 < n <= (1000000 if reading else 16000000) or self.headers.get_content_type() != "application/json":
                    return self.send(400, {})
                payload = json.loads(self.rfile.read(n))
                if not isinstance(payload, dict):
                    raise ValueError
            if reading:
                from catalog_bridge import read_operation
                with psycopg.connect() as db:
                    db.execute("SET TRANSACTION READ ONLY")
                    overrides=db.execute("SELECT body FROM records WHERE kind='game'").fetchall()
                result=read_operation(payload,ROOT/"data",(r[0] for r in overrides))
            elif path == "/api/sync":
                result = sync(payload["items"], known=payload.get("known", []))
                if MEDIA_BASES and private_media.ROOT.is_dir():
                    result["legacyMedia"] = MEDIA_BASES
            elif path == "/api/trash" and self.command == "GET":
                result = trash()
            elif path == "/api/undelete" and self.command == "POST":
                result = undelete(payload)
            elif path == "/api/recover":
                result = sync(prepare(payload), insert_only=True)
            elif path == "/api/usage":
                result = providers.status()
            elif path == "/api/videos/search":
                from game_search import search_videos
                result = {"videos": search_videos(payload["query"])}
            elif path == "/api/studio/compile-pedagogical" and self.command == "POST":
                from pedagogical_sequence import compilar_solicitud, CoordinationError
                try:
                    result = compilar_solicitud(payload)
                except CoordinationError as exc:
                    return self.send(400, {"error": str(exc)})
            elif path == "/api/video-ai/circuit" and self.command == "POST":
                import video_ai
                from studio_catalog import BOARD_ALIASES
                plan=payload.get("plan")
                if isinstance(plan,dict) and isinstance(plan.get("materials"),dict):
                    # El circuito de Studio puede llegar con ids del catálogo
                    # (aro, cono…) o con códigos históricos (hoop, cone…);
                    # se unifican en el código que espera el planificador.
                    to_code={v:k for k,v in BOARD_ALIASES.items() if k not in ("blue","red")}
                    plan["materials"]={to_code.get(k,k):n for k,n in plan["materials"].items()}
                if not isinstance(plan,dict) or plan.get("movement") not in ("slalom","relay","pass"):
                    raise AIValidationError("Selecciona slalom, relevos o pases.")
                SCENE_DURATION=video_ai.SCENE_DURATIONS.get(plan.get("skill"),12) if isinstance(plan,dict) else 12
                result={"objects":video_ai.scene(plan,payload.get("students")),"duration":SCENE_DURATION}
            elif path == "/api/video-ai/metadata" and self.command == "POST":
                import video_ai
                if not video_ai.LOCK.acquire(blocking=False):
                    return self.send(409, {"error":"Hay otra consulta de vídeo en curso."})
                try:
                    result=video_ai.metadata(payload)
                finally:
                    video_ai.LOCK.release()
            elif path in ("/api/video-ai/analyze", "/api/video-ai/commit", "/api/video-ai/preview"):
                if self.command != "POST":
                    return self.send(405, {})
                import video_ai
                if not video_ai.LOCK.acquire(blocking=False):
                    return self.send(409, {"error":"Hay otra importación de vídeo en curso."})
                try:
                    if path.endswith("/preview"):
                        ticket=video_ai.verify(payload.get("ticket"),TOKEN)
                        plan=video_ai.review_plan(ticket,payload.get("plan"))
                        result={"objects":video_ai.scene(plan,ticket["students"])}
                    else:
                        from catalog_bridge import full_catalog
                        with psycopg.connect() as db:
                            db.execute("SET TRANSACTION READ ONLY")
                            rows=db.execute("SELECT body FROM records WHERE kind='game'").fetchall()
                        existing=full_catalog(ROOT/"data").copy()
                        for (row,) in rows:
                            if not row["deleted"]:
                                existing[row["id"]]=row["data"]
                        if path.endswith("/analyze"):
                            result=video_ai.analyze(payload,TOKEN,existing.values())
                        else:
                            result=video_ai.commit(payload,TOKEN,existing.values(),sync)
                finally:
                    video_ai.LOCK.release()
            elif path == "/api/studio/narration" and self.command == "POST":
                import studio_voice
                if not studio_voice.LOCK.acquire(blocking=False):
                    return self.send(409, {"error":"Hay otra narración en curso."})
                try:
                    audio = studio_voice.build(payload)
                except studio_voice.VoiceError as exc:
                    return self.send(400, {"error":str(exc)})
                finally:
                    studio_voice.LOCK.release()
                self.send_response(200)
                self.send_header("Content-Type","audio/wav")
                self.send_header("Cache-Control","no-store")
                self.send_header("Content-Length",str(len(audio)))
                self.end_headers()
                self.wfile.write(audio)
                return
            elif path == "/api/ai/chat":
                if self.command != "POST":
                    return self.send(405, {})
                if payload.get("operation") not in ("read_reference","search_games"):
                    with psycopg.connect() as db:
                        db.execute("SET TRANSACTION READ ONLY")
                        overrides=db.execute("SELECT body FROM records WHERE kind='game'").fetchall()
                        payload=ai_catalog(payload,current_catalog(ROOT/"data",(r[0] for r in overrides)))
                result = chat(payload)
            else:
                return self.send(404, {})
        except CatalogMismatch as exc:
            return self.send(409, {"error":str(exc)})
        except (providers.ProviderNotice, AIValidationError) as exc:
            return self.send(400, {"error":str(exc)})
        except MissingReferences:
            return self.send(422, {"error":"Faltan registros vinculados."})
        except OlderSnapshot:
            return self.send(412, {"error":"El destino no contiene las revisiones confirmadas."})
        except Conflict as exc:
            return self.send(409, {"error":"Conflicto de versiones","remote":exc.args[0]})
        except psycopg.OperationalError:
            # La base de datos está reiniciando o inaccesible: nada que
            # corregir en la solicitud; el cliente puede reintentar.
            traceback.print_exc()
            return self.send(503, {"error": "La base de datos no está disponible ahora mismo. Reintenta en unos segundos."})
        except (ValueError, KeyError, TypeError, AttributeError):
            # Traza completa en el registro del contenedor para diagnosticar la
            # causa concreta; el cliente recibe un mensaje genérico.
            traceback.print_exc()
            return self.send(400, {"error": "Datos inválidos o proveedor no disponible"})
        except Exception:
            return self.send(503, {"error": "Servicio no disponible"})
        self.send(200, result)


if __name__ == "__main__":
    with psycopg.connect() as db:
        providers.initialize(db)
        db.execute("""CREATE TABLE IF NOT EXISTS record_history(
            kind text,id text,rev bigint NOT NULL,body jsonb NOT NULL,PRIMARY KEY(kind,id,rev))""")
        db.execute("""CREATE TABLE IF NOT EXISTS records(
            kind text,id text,rev bigint NOT NULL,body jsonb NOT NULL,PRIMARY KEY(kind,id))""")
    ThreadingHTTPServer(("0.0.0.0", 8090), Handler).serve_forever()

