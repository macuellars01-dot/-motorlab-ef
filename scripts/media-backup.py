"""Optional private media copy. Only two named trees, never overwrite a target."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import sys


def inventory(root, entries=None):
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
        if entries is not None:
            entries[entry[0]] = entry[1] if len(entry) == 2 else None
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


def combine(alpha, beta, target=None, mounted=False):
    if alpha.samefile(beta):
        raise ValueError
    a, b = {}, {}
    original = inventory(alpha, a), inventory(beta, b)
    shared = a.keys() & b.keys()
    conflicts = {key for key in shared if a[key] != b[key]}
    merged = {**a, **b}
    files = sum(value is not None for value in merged.values())
    empty = sum(value == hashlib.sha256().hexdigest() for value in merged.values())
    print(json.dumps(dict(paths=len(merged), files=files, empty=empty,
                          identical=sum(a[k] is not None and a[k] == b[k] for k in shared),
                          conflicts=len(conflicts),
                          conflict_positions=[i for i, key in enumerate(sorted(merged), 1)
                                              if key in conflicts][:20])), flush=True)
    if conflicts or empty or not files:
        sys.exit("Combinación bloqueada. Revisa los originales.")
    if target is None:
        return
    if any(root.resolve() in target.resolve().parents for root in (alpha, beta)):
        raise ValueError
    if mounted:
        if any(target.iterdir()):
            raise ValueError
    else:
        target.mkdir(mode=0o700)
    for key, value in sorted(merged.items()):
        if value is None:
            (target/key).mkdir()
        else:
            source = (alpha if key in a else beta)/key
            with source.open("rb") as src, (target/key).open("xb") as dst:
                shutil.copyfileobj(src, dst, 1024*1024)
    verified = {}
    checksum = inventory(target, verified)
    if verified != merged or original != (inventory(alpha), inventory(beta)):
        raise ValueError
    print("Copia combinada verificada", checksum)


if __name__ == "__main__":
    os.umask(0o077)
    try:
        if sys.argv[1] == "--combine":
            combine(Path(sys.argv[2]), Path(sys.argv[3]),
                    Path(sys.argv[4]) if len(sys.argv) == 5 else None,
                    mounted=sys.argv[0] == "-" and sys.argv[-1] == "/output")
            sys.exit(0)
        source = Path(sys.argv[1])
        checksum = inventory(source)
        if sys.argv[0] == "-" and os.getenv("LUDO_MEDIA_DEST") == "/output":
            duplicate(source, Path("/output"), checksum, mounted=True)
        elif len(sys.argv) == 3:
            duplicate(source, Path(sys.argv[2]), checksum)
        print(checksum)
    except (OSError, ValueError, shutil.Error, RecursionError, IndexError):
        sys.exit("Medios sin verificar. Comprueba directorios, permisos, enlaces y espacio libre.")
