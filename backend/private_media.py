"""Authenticated, read-only media for the dedicated HTTPS host."""
import hmac
from http.cookies import SimpleCookie, CookieError
import os
from pathlib import Path
import re
import stat
import unicodedata
from threading import BoundedSemaphore
_renderer = BoundedSemaphore(1)
import time
from urllib.parse import unquote

ROOT = Path("/srv/media")
TYPES = {".avi":"video/x-msvideo", ".mkv":"video/x-matroska", ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".png":"image/png",
         ".webp":"image/webp", ".gif":"image/gif", ".avif":"image/avif",
         ".webm":"video/webm", ".mp4":"video/mp4", ".m4v":"video/mp4", ".mov":"video/quicktime"}
NAME = os.getenv("LUDO_MEDIA_COOKIE_NAME", "__Host-LudoMedia")
if not re.fullmatch(r"__Host-LudoMedia(?:-[A-Za-z0-9_-]{1,48})?", NAME):
    raise ValueError("Nombre de cookie multimedia no válido.")


def signature(key, expires):
    return hmac.digest(key, f"media:{expires}".encode(), "sha256").hex()


def grant(handler, key):
    if ROOT.is_dir():
        expires = int(time.time()) + 3600
        handler.send_header("Set-Cookie", f"{NAME}={expires}.{signature(key, expires)}; "
                            "Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600")


def allowed(headers, key):
    try:
        cookie = SimpleCookie(headers.get("Cookie", ""))
        stamp, mac = cookie[NAME].value.split(".")
        return int(stamp) > time.time() and hmac.compare_digest(mac, signature(key, stamp))
    except (CookieError, KeyError, ValueError, TypeError):
        return False


def interval(header, size):
    if header is None:
        return 0, size - 1
    match = re.fullmatch(r"bytes=([0-9]{0,18})-([0-9]{0,18})", header)
    if not match:
        raise ValueError
    left, right = match.groups()
    if not left:
        start, end = max(0, size - int(right)), size - 1
    else:
        start, end = int(left), min(int(right), size-1) if right else size-1
    if start > end:
        raise ValueError
    return start, end


def canonical_filename(directory, name):
    """Only after an exact miss. Never guess between distinct directory entries."""
    key = unicodedata.normalize("NFC", name)
    matches = [entry for entry in os.listdir(directory)
               if unicodedata.normalize("NFC", entry) == key]
    if len(matches) > 1:
        raise ValueError("Nombre multimedia ambiguo.")
    if not matches:
        raise FileNotFoundError
    return matches[0]


def open_media(path):
    parts = path.removeprefix("/motorlab/media").removeprefix("/media").lstrip("/").split("/")
    if len(parts) < 2 or parts[0] not in ("images", "videos"):
        raise ValueError
    fd = os.open(ROOT, os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for i, raw in enumerate(parts):
            name = unquote(raw, errors="strict")
            if not name or name.startswith(".") or "/" in name or "\\" in name:
                raise ValueError
            flags = os.O_NOFOLLOW | os.O_NONBLOCK
            if i < len(parts)-1:
                flags |= os.O_DIRECTORY
            try:
                child = os.open(name, flags, dir_fd=fd)
            except FileNotFoundError:
                if i != len(parts)-1:
                    raise
                name = canonical_filename(fd, name)
                child = os.open(name, flags, dir_fd=fd)
            os.close(fd)
            fd = child
        info = os.fstat(fd)
        mime = TYPES.get(Path(name).suffix.lower())
        if not mime or not mime.startswith("image/" if parts[0]=="images" else "video/") or not stat.S_ISREG(info.st_mode) or not info.st_size:
            raise ValueError
        return os.fdopen(os.dup(fd), "rb"), info.st_size, mime
    finally:
        os.close(fd)


def serve(handler, path, key):
    def empty(status, size=None):
        handler.send_response(status)
        if size is not None:
            handler.send_header("Content-Range", f"bytes */{size}")
        handler.send_header("Cache-Control", "private, no-store")
        handler.send_header("Content-Length", "0")
        handler.end_headers()

    if not allowed(handler.headers, key):
        return empty(401)
    try:
        stream, size, mime = open_media(path)
    except (ValueError, OSError):
        return empty(404)
    with stream:
        requested = handler.headers.get("Range")
        try:
            start, end = interval(requested, size)
        except ValueError:
            return empty(416, size)
        remaining = end - start + 1
        handler.send_response(206 if requested else 200)
        if requested:
            handler.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        handler.send_header("Content-Length", str(remaining))
        handler.send_header("Accept-Ranges", "bytes")
        handler.send_header("Content-Type", mime)
        handler.send_header("X-Content-Type-Options", "nosniff")
        handler.send_header("Cross-Origin-Resource-Policy", "same-origin")
        handler.send_header("Cache-Control", "private, no-store")
        handler.end_headers()
        if handler.command == "HEAD":
            return
        stream.seek(start)
        try:
            while remaining:
                block = stream.read(min(remaining, 65536))
                if not block:
                    break
                handler.wfile.write(block)
                remaining -= len(block)
        except ConnectionError:
            pass


def legacy_bases():
    """Only share explicitly configured, credential-free bases after authentication."""
    from urllib.parse import urlsplit
    bases = []
    for value in os.getenv("LUDO_LEGACY_MEDIA", "").split():
        url = urlsplit(value)
        if (url.scheme not in ("http", "https") or not url.hostname or url.username is not None
                or url.query or url.fragment or "\\" in value or url.port == 0):
            raise ValueError("Revisa LUDO_LEGACY_MEDIA")
        bases.append(value.rstrip("/") + "/")
    return bases


def thumbnail(handler, key):
    """Serve the existing poster or render a frame without writing to the original mounts."""
    from urllib.parse import parse_qs, urlsplit, quote
    import subprocess
    if not allowed(handler.headers, key):
        return handler.send(401, {})
    try:
        params = parse_qs(urlsplit(handler.path).query, errors="strict", max_num_fields=4)
        values = params.get("file") or params.get("filename") or []
        name, = values
        if name.startswith(".") or any(c in name for c in ("/", "\\", "\0")):
            raise ValueError
        ext = Path(name).suffix.lower()
        fmt = {".mp4":"mov",".m4v":"mov",".mov":"mov",".avi":"avi",
               ".mkv":"matroska",".webm":"matroska"}[ext]
    except (ValueError, KeyError):
        return handler.send(400, {})
    try:
        stream, _, _ = open_media("/videos/" + quote(name, safe=""))
    except (ValueError, OSError):
        return handler.send(404, {})
    with stream:
        poster = "/images/" + quote(Path(name).stem + "-poster.jpg", safe="")
        try:
            existing, _, _ = open_media(poster)
        except (ValueError, OSError):
            pass
        else:
            existing.close()
            return serve(handler, poster, key)
        if not _renderer.acquire(blocking=False):
            return handler.send(503, {})
        try:
            from imageio_ffmpeg import get_ffmpeg_exe
            fd = stream.fileno()
            result = subprocess.run([get_ffmpeg_exe(), "-nostdin", "-v", "error",
                "-protocol_whitelist", "file", "-threads", "1", "-f", fmt,
                "-i", f"/proc/self/fd/{fd}", "-frames:v", "1", "-an",
                "-vf", "scale=640:360:force_original_aspect_ratio=decrease",
                "-threads", "1", "-c:v", "mjpeg", "-f", "image2pipe", "pipe:1"],
                pass_fds=(fd,), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                timeout=12, check=True, env={"PATH":os.defpath})
            image = result.stdout
            if not image.startswith(b"\xff\xd8") or not image.endswith(b"\xff\xd9"):
                raise ValueError
        except (ImportError, OSError, ValueError, RuntimeError, subprocess.SubprocessError):
            return handler.send(422, {})
        finally:
            _renderer.release()
    handler.send_response(200)
    handler.send_header("Content-Type","image/jpeg")
    handler.send_header("Content-Length",str(len(image)))
    handler.send_header("Cache-Control","private, no-store")
    handler.send_header("Cross-Origin-Resource-Policy","same-origin")
    handler.send_header("X-Content-Type-Options","nosniff")
    handler.end_headers()
    if handler.command != "HEAD":
        handler.wfile.write(image)
