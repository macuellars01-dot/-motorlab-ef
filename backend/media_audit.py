"""Read-only comparison of referenced media in two private directories."""
import hashlib
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit
from private_media import TYPES, canonical_filename


def digest(root, parts):
    path = Path(root)
    for name in parts:
        path = path / name
        if path.is_symlink():
            raise ValueError("Enlace simbólico en los medios.")
    try:
        path.lstat()
    except FileNotFoundError:
        try:
            path = path.parent / canonical_filename(path.parent, path.name)
        except FileNotFoundError:
            return None
        if path.is_symlink():
            raise ValueError("Enlace simbólico en los medios.")
    if not path.is_file() or not path.stat().st_size:
        return None
    with path.open("rb") as stream:
        before = os.fstat(stream.fileno())
        checksum = hashlib.file_digest(stream, "sha256").digest()
        for after in (os.fstat(stream.fileno()), path.stat()):
            if (not os.path.samestat(before, after) or before.st_size != after.st_size
                    or before.st_mtime_ns != after.st_mtime_ns):
                raise ValueError("Archivo modificado durante la comprobación.")
        return checksum, before


def audit(rows, origin, source, copy):
    bases = []
    for value in origin.split():
        base = urlsplit(value)
        if (base.scheme not in ("http", "https") or not base.hostname or
                base.username is not None or base.query or base.fragment or
                base.port == 0 or chr(92) in value):
            raise ValueError("Origen de medios no válido.")
        bases.append((base.scheme, base.netloc.lower(), base.path.rstrip("/") + "/"))
    if not bases:
        raise ValueError("Falta el origen de medios.")
    bases.sort(key=lambda entry: len(entry[2]), reverse=True)
    if Path(source).samefile(copy):
        raise ValueError("Se requieren dos directorios distintos.")
    counts = dict(checked=0, missing_source=0, missing_copy=0, changed=0, unsupported=0, other=0)
    seen = set()
    counts["issues"] = []
    for position, row in enumerate(rows, 1):
        if row["type"] != "game" or row.get("deleted"):
            continue
        data = row["data"]
        for index, value in enumerate([data.get("videoUrl"), *data.get("imageUrls", [])]):
            if not value:
                continue
            url = urlsplit(value)
            def issue(reason):
                counts[reason] += 1
                if len(counts["issues"]) < 20:
                    field = f"imageUrls[{index-1}]" if index else "videoUrl"
                    counts["issues"].append(dict(record=position, field=field, reason=reason))

            if url.scheme or url.netloc:
                prefix = next((p for scheme, host, p in bases
                               if (url.scheme, url.netloc.lower()) == (scheme, host)
                               and url.path.startswith(p)), None)
                if prefix is None:
                    issue("other")
                    continue
                path = url.path[len(prefix):]
            else:
                path = url.path.removeprefix("./").removeprefix("/")
                path = path.removeprefix("motorlab/media/").removeprefix("media/")
                for _, _, prefix in bases:
                    folder = prefix.lstrip("/")
                    if folder and path.startswith(folder):
                        path = path[len(folder):]
                        break
                if not path.startswith(("images/", "videos/")):
                    issue("other")
                    continue
            parts = tuple(unquote(s, errors="strict") for s in path.split("/"))
            if (len(parts) < 2 or parts[0] not in ("images", "videos")
                    or any(s in ("", ".", "..") or "/" in s or chr(92) in s or chr(0) in s for s in parts)):
                raise ValueError("Ruta multimedia no admitida.")
            mime = TYPES.get(Path(parts[-1]).suffix.lower(), "")
            if not mime.startswith("image/" if index else "video/"):
                issue("unsupported")
            if parts in seen:
                continue
            seen.add(parts)
            a, b = digest(source, parts), digest(copy, parts)
            if a is None:
                issue("missing_source")
            if b is None:
                issue("missing_copy")
            if a and b:
                if os.path.samestat(a[1], b[1]):
                    raise ValueError("Origen y copia comparten un archivo. Usa una copia independiente.")
                if a[0] == b[0]:
                    counts["checked"] += 1
                else:
                    issue("changed")
    return counts
