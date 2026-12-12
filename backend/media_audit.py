"""Read-only comparison of referenced media in two private directories."""
import hashlib
from pathlib import Path
from urllib.parse import unquote, urlsplit


def digest(root, parts):
    path = Path(root)
    for name in parts:
        path = path / name
        if path.is_symlink():
            raise ValueError("Enlace simbólico en los medios.")
    if not path.is_file() or not path.stat().st_size:
        return None
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").digest()


def audit(rows, origin, source, copy):
    base = urlsplit(origin)
    if (base.scheme not in ("http", "https") or not base.hostname or
            base.username is not None or base.query or base.fragment):
        raise ValueError("Origen de medios no válido.")
    if Path(source).samefile(copy):
        raise ValueError("Se requieren dos directorios distintos.")
    prefix = base.path.rstrip("/") + "/"
    counts = dict(checked=0, missing_source=0, missing_copy=0, changed=0, other=0)
    seen = set()
    for row in rows:
        if row["type"] != "game" or row.get("deleted"):
            continue
        data = row["data"]
        for value in [data.get("videoUrl"), *data.get("imageUrls", [])]:
            if not value:
                continue
            url = urlsplit(value)
            if ((url.scheme, url.netloc) != (base.scheme, base.netloc)
                    or not url.path.startswith(prefix)):
                counts["other"] += 1
                continue
            parts = tuple(unquote(s, errors="strict") for s in url.path[len(prefix):].split("/"))
            if (len(parts) < 2 or parts[0] not in ("images", "videos")
                    or any(s in ("", ".", "..") or "/" in s or chr(92) in s or chr(0) in s for s in parts)):
                raise ValueError("Ruta multimedia no admitida.")
            if parts in seen:
                continue
            seen.add(parts)
            a, b = digest(source, parts), digest(copy, parts)
            if a is None:
                counts["missing_source"] += 1
            if b is None:
                counts["missing_copy"] += 1
            if a and b:
                counts["checked" if a == b else "changed"] += 1
    return counts
