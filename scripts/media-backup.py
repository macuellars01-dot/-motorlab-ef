"""Optional private media copy. Only two named trees, never overwrite a target."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import sys


def inventory(root):
    digest = hashlib.sha256()

    def visit(path):
        mode = path.lstat().st_mode
        entry = [path.relative_to(root).as_posix()]
        if stat.S_ISREG(mode):
            content = hashlib.sha256()
            with path.open("rb") as stream:
                for block in iter(lambda: stream.read(1024 * 1024), b""):
                    content.update(block)
            entry.append(content.hexdigest())
        elif not stat.S_ISDIR(mode):
            raise ValueError
        digest.update(json.dumps(entry).encode() + b"\n")
        if stat.S_ISDIR(mode):
            for child in sorted(path.iterdir()):
                visit(child)

    if root.is_symlink() or not root.is_dir():
        raise ValueError
    for name in ("images", "videos"):
        if not (root / name).is_dir():
            raise ValueError
        visit(root / name)
    return digest.hexdigest()


def duplicate(source, target, expected, mounted=False):
    if source.resolve() in target.resolve().parents:
        raise ValueError
    if mounted:
        if any(target.iterdir()):
            raise ValueError
    else:
        target.mkdir(mode=0o700)
    for name in ("images", "videos"):
        shutil.copytree(source / name, target / name, symlinks=True, copy_function=shutil.copyfile)
    if inventory(target) != expected or inventory(source) != expected:
        raise ValueError


if __name__ == "__main__":
    os.umask(0o077)
    try:
        source = Path(sys.argv[1])
        checksum = inventory(source)
        if sys.argv[0] == "-" and os.getenv("LUDO_MEDIA_DEST") == "/output":
            duplicate(source, Path("/output"), checksum, mounted=True)
        elif len(sys.argv) == 3:
            duplicate(source, Path(sys.argv[2]), checksum)
        print(checksum)
    except (OSError, ValueError, shutil.Error, RecursionError, IndexError):
        sys.exit("Medios sin verificar. Comprueba directorios, permisos, enlaces y espacio libre.")
