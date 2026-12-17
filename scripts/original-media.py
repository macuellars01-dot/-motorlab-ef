"""Private inventory. Send stdout to a local file, never into Git."""
from pathlib import Path
import hashlib
import os
import json
import sys


def walk(root):
    # scandir propagates read errors instead of silently omitting unreadable folders.
    with os.scandir(root) as folder:
        paths = sorted(Path(entry.path) for entry in folder)
    for path in paths:
        if path.is_symlink():
            raise ValueError
        if path.is_dir():
            yield from walk(path)
        else:
            yield path


def describe(root):
    if not root.is_dir() or root.is_symlink():
        raise ValueError
    entries = []
    for path in walk(root):
        if path.is_symlink():
            raise ValueError
        if path.is_dir():
            continue
        if not path.is_file():
            raise ValueError
        before = path.stat()
        digest = hashlib.sha256()
        with path.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                digest.update(chunk)
        after = path.stat()
        if (before.st_size,before.st_mtime_ns,before.st_ino)!=(after.st_size,after.st_mtime_ns,after.st_ino):
            raise ValueError
        entries.append(dict(path=path.relative_to(root).as_posix(),size=before.st_size,sha256=digest.hexdigest()))
    return entries


def index(rows):
    if not isinstance(rows, list):
        raise ValueError
    result = {}
    for entry in rows:
        if not isinstance(entry, dict) or set(entry) != {"path", "size", "sha256"}:
            raise ValueError
        path, size, checksum = entry["path"], entry["size"], entry["sha256"]
        if (not isinstance(path, str) or any(p in ("", ".", "..") for p in path.split("/"))
                or path in result or type(size) is not int or size < 0
                or not isinstance(checksum, str) or len(checksum) != 64
                or any(c not in "0123456789abcdef" for c in checksum)):
            raise ValueError
        result[path] = size, checksum
    return result


def compare(original, copy):
    if not isinstance(original, dict) or set(original) != {"images", "videos"}:
        raise ValueError
    report = {}
    for kind in ("images", "videos"):
        before, after = index(original[kind]), index(copy[kind])
        shared = before.keys() & after.keys()
        report[kind] = dict(expected=len(before), missing=len(before.keys()-after.keys()),
                            extra=len(after.keys()-before.keys()),
                            changed=sum(before[k] != after[k] for k in shared),
                            empty=sum(size == 0 for size, _ in after.values()))
    return report


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError
    return result


if __name__=="__main__":
    try:
        verify = sys.argv[1:2] == ["--verify"]
        if verify:
            original = json.load(sys.stdin, object_pairs_hook=unique)
        images, videos = sys.argv[2:] if verify else sys.argv[1:] or ["/motorlab-images","/motorlab-videos"]
        result = dict(images=describe(Path(images)), videos=describe(Path(videos)))
        if verify:
            report = compare(original, result)
            print(json.dumps(report))
            if any(row[key] for row in report.values() for key in ("missing","changed","extra","empty")):
                sys.exit("Revisa las diferencias antes de migrar.")
            if not any(row["expected"] for row in report.values()):
                sys.exit("Sin archivos. Comprueba los montajes.")
            sys.exit(0)
        print(json.dumps(result,ensure_ascii=True))
        print("Imágenes",len(result["images"]),"Vídeos",len(result["videos"]),
              "Vacíos",sum(not f["size"] for rows in result.values() for f in rows),file=sys.stderr)
    except (OSError,ValueError):
        sys.exit("Inventario no confirmado. Revisa rutas, enlaces y permisos.")
