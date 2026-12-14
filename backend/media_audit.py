"""Read-only comparison of referenced media in two private directories."""
import hashlib
import os
import re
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


def audit(rows, origin, source, copy, *, relative_only=False):
    bases = []
    for value in origin.split():
        base = urlsplit(value)
        if (base.scheme not in ("http", "https") or not base.hostname or
                base.username is not None or base.query or base.fragment or
                base.port == 0 or chr(92) in value):
            raise ValueError("Origen de medios no válido.")
        bases.append((base.scheme, base.netloc.lower(), base.path.rstrip("/") + "/"))
    if not bases and not relative_only:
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


def discover_base(value):
    """Recognize candidate private media roots, never fetch a URL."""
    if not isinstance(value, str) or not value:
        return None
    url = urlsplit(value)
    if (url.scheme not in ("http", "https")
            or not re.fullmatch(r"[a-zA-Z0-9.-]+(?::[0-9]+)?", url.netloc)
            or not url.hostname or url.port == 0):
        return None
    match = re.fullmatch(r"((?:/[A-Za-z0-9._-]+)*?)/(?:images|videos)/(.+)", url.path)
    if not match or any(p in (".", "..") for p in match[1].split("/")):
        return None
    return url.scheme + "://" + url.netloc.lower() + match[1] + "/"


def joint_media(sources, source, copy, approved=()):
    """Audit the selected records against the supplied local media tree and backup.

    Historical roots not already used by Alpha require explicit private approval.
    Byte equality here proves the copy of the supplied tree, not ownership of
    files on another historical server.
    """
    from compare_sources import select_supplement
    alpha, original, beta = sources
    _, extra = select_supplement(alpha, original, beta)
    alpha_rows = [dict(type="game", data=g) for g in alpha["games"]]
    historical_rows = [r for r in extra if r["type"] == "game"]
    def by_base(rows):
        result = {}
        for row in rows:
            game = row["data"]
            for field, value in [("videoUrl", game.get("videoUrl")),
                                 *(("imageUrls", v) for v in game.get("imageUrls", []))]:
                base = discover_base(value)
                if base:
                    data = {field: [value] if field == "imageUrls" else value}
                    result.setdefault(base, []).append(dict(type="game", data=data))
        return result

    alpha_refs, historical_refs = by_base(alpha_rows), by_base(historical_rows)
    # Preserve the established automatic Alpha aliases only.
    alpha_bases = {b for b in alpha_refs if urlsplit(b).path in ("/", "/motorlab/media/")}
    candidates = (historical_refs.keys() | alpha_refs.keys()) - alpha_bases
    approved = set(approved)
    if not approved <= candidates:
        raise ValueError("Hay bases aprobadas que no corresponden a las fichas seleccionadas.")
    bases = sorted(alpha_bases | approved)
    combined = " ".join(bases)
    checks = {}
    for base in sorted(candidates):
        rows = alpha_refs.get(base, []) + historical_refs.get(base, [])
        try:
            result = audit(rows, base, source, copy)
        except (ValueError, OSError):
            result = {"invalid": True}
        checks[base] = result
        if base in approved and (result.get("invalid") or not result["checked"] or any(result[k] for k in
                ("missing_source", "missing_copy", "changed", "unsupported", "other"))):
            raise ValueError("Una base aprobada tiene referencias sin verificar.")
    return dict(bases=bases,
                alpha=audit(alpha_rows, combined, source, copy, relative_only=True),
                historicos=audit(historical_rows, combined, source, copy, relative_only=True),
                candidatosSinAutorizar=sorted(candidates - approved),
                comprobacionesCandidatos=checks)


if __name__ == "__main__":
    import argparse
    import json
    import sys
    from migrate import load_snapshot
    parser = argparse.ArgumentParser()
    parser.add_argument("--joint", action="store_true", required=True)
    parser.add_argument("source")
    parser.add_argument("copy")
    parser.add_argument("--approved", type=Path)
    args = parser.parse_args()
    try:
        approved = []
        if args.approved and args.approved.exists():
            if args.approved.is_symlink() or args.approved.stat().st_size > 65536:
                raise ValueError
            approved = args.approved.read_text(encoding="utf-8").split()
        print(json.dumps(joint_media(load_snapshot(sys.stdin), args.source, args.copy, approved),
                         allow_nan=False))
    except (OSError, ValueError, TypeError, KeyError, RecursionError):
        sys.exit("Auditoría multimedia conjunta incompleta. Revisa las copias y bases privadas.")
