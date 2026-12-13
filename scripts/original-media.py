"""Private inventory. Send stdout to a local file, never into Git."""
from pathlib import Path
import hashlib
import json
import sys


def describe(root):
    if not root.is_dir() or root.is_symlink():
        raise ValueError
    entries = []
    for path in sorted(root.rglob("*")):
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


if __name__=="__main__":
    try:
        images, videos = sys.argv[1:] or ["/motorlab-images","/motorlab-videos"]
        result = dict(images=describe(Path(images)), videos=describe(Path(videos)))
        print(json.dumps(result,ensure_ascii=True))
        print("Imágenes",len(result["images"]),"Vídeos",len(result["videos"]),
              "Vacíos",sum(not f["size"] for rows in result.values() for f in rows),file=sys.stderr)
    except (OSError,ValueError):
        sys.exit("Inventario no confirmado. Revisa rutas, enlaces y permisos.")
