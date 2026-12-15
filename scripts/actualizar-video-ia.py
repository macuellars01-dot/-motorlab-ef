#!/usr/bin/env python3
"""Guarded update for the existing private LUDOMUNDO NAS installation."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile
import urllib.request

REPO = "macuellars01-dot/-motorlab-ef"
RELEASE = "4d15cbdabd300034d9fd97a8886c1e12e49b24da"
RUNS = (49594804388, 49594803870, 49594803877)
FILES = {
    "backend/server.py": "98bc4c7f0c577c2ad2c99120100ad85b734a38d0",
    "backend/ludo_ai.py": "dbb16fd9179141c4870a59b87e9a897aec2a366e",
    "backend/video_ai.py": "1ef41bb6e7231f0ff0a278493d964adcd29afa7a",
    "app.js": "87f41fdcf695f9571e7c6f018a372f453e5591e0",
    "index.html": "1640bf2deface216ea752bf7d04affef5a175cb0",
    "sw.js": "f193f74accf8fb1aa7ac564e47013ad0103459f9",
    "studio-theme.css": "30d5ad71fa97e2c959575e3a856ceeb377428146",
    "video-card.js": "80c1a0d3362c6edc4bd8b9a81dde47db12cecc2b",
    "video-ai.js": "a98d74b7b564c250af0b81d5a89740e6bb415cd7",
    "compose.video-ai.yaml": "788086ca4680c2cae628a88fb80b3f026501f88c",
}

def download(url):
    with urllib.request.urlopen(url,timeout=45) as response:
        return response.read(10*1024*1024+1)

def docker(*args, **kwargs):
    return subprocess.run(["docker","compose",*args],check=True,**kwargs)

def main():
    if os.geteuid()!=0:
        raise SystemExit("Ejecuta como administrador del NAS.")
    if any(k.startswith("COMPOSE_") or k in ("DOCKER_HOST","DOCKER_CONTEXT") for k in os.environ):
        raise SystemExit("Hay variables Docker externas; abre una sesión limpia.")
    os.umask(0o077)
    os.chdir("/volume1/docker/ludomundo-final/ludomundo")
    env=Path(".env")
    if not env.is_file() or env.is_symlink() or env.stat().st_mode & 0o077:
        raise SystemExit("No se encontró la configuración privada esperada.")
    original=env.read_text()
    def setting(key):
        matches=re.findall(r"^"+key+r"=(.*)$",original,re.M)
        if len(matches)!=1:
            raise SystemExit("Configuración no esperada: "+key)
        return matches[0].strip().strip('"').strip("'")
    compose=setting("COMPOSE_FILE")
    if compose not in ("compose.yaml:compose.media.yaml","compose.yaml:compose.media.yaml:compose.video-ai.yaml"):
        raise SystemExit("Se conserva la configuración Compose no reconocida.")
    media=Path(setting("LUDO_MEDIA_DIR"))
    if not media.is_absolute() or media.resolve()!=Path("/volume1/docker/ludomundo-final/medios"):
        raise SystemExit("No coincide la carpeta multimedia privada prevista.")
    for run in RUNS:
        info=json.loads(download("https://api.github.com/repos/"+REPO+"/actions/runs/"+str(run)))
        if info.get("head_sha")!=RELEASE or info.get("conclusion")!="success":
            raise SystemExit("Pruebas pendientes o no superadas. No se ha modificado nada.")
    print("PRUEBAS AUTOMÁTICAS SUPERADAS",flush=True)
    data={}
    for name,digest in FILES.items():
        raw=download("https://raw.githubusercontent.com/"+REPO+"/"+RELEASE+"/"+name)
        actual=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
        if actual!=digest:
            raise SystemExit("Archivo no verificado: "+name)
        if name.endswith(".py"):
            compile(raw,name,"exec")
        p=Path(name)
        if p.is_symlink() or (p.exists() and not p.is_file()):
            raise SystemExit("Ruta inesperada: "+name)
        data[name]=raw
    docker("config","--quiet",stdout=subprocess.DEVNULL)
    backup=Path(tempfile.mkdtemp(prefix="respaldo-video-ia-",dir="..")).resolve()
    shutil.copy2(env,backup/".env")
    existed=set()
    for name in FILES:
        p=Path(name)
        if p.exists():
            dest=backup/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            shutil.copy2(p,dest)
            existed.add(name)
    with (backup/"base-datos.dump").open("wb") as stream:
        docker("exec","-T","db","pg_dump","-U","postgres","-d","ludo","-Fc",stdout=stream)
    with (backup/"base-datos.dump").open("rb") as stream:
        docker("exec","-T","db","pg_restore","-l",stdin=stream,stdout=subprocess.DEVNULL)
    print("RESPALDO CREADO Y ARCHIVOS VERIFICADOS",flush=True)
    # Only new subdirectories become writable. Never change legacy ownership.
    for kind in ("videos","images"):
        parent=media/kind
        if not parent.is_dir() or parent.is_symlink():
            raise SystemExit("Carpeta original no válida: "+kind)
        target=parent/"ludo-importados"
        if target.is_symlink():
            raise SystemExit("La carpeta de importación no puede ser un enlace.")
        if target.exists():
            info=target.stat()
            if not stat.S_ISDIR(info.st_mode) or info.st_uid!=65534 or info.st_gid!=65534 or info.st_mode&0o022:
                raise SystemExit("Permisos inesperados en la carpeta de importación existente.")
        else:
            target.mkdir(mode=0o750)
            os.chown(target,65534,65534)
            target.chmod(0o750)
    def restart():
        docker("build","app")
        docker("up","-d","--no-deps","--force-recreate","--wait","--wait-timeout","180","app")
    try:
        for name,raw in data.items():
            Path(name).write_bytes(raw)
        if not compose.endswith(":compose.video-ai.yaml"):
            new=re.sub(r"^COMPOSE_FILE=.*$", "COMPOSE_FILE="+compose+":compose.video-ai.yaml",original,flags=re.M)
            env.write_text(new)
            env.chmod(0o600)
        docker("config","--quiet",stdout=subprocess.DEVNULL)
        restart()
        check="""import tempfile
from video_ai import archive_paths,scene
for path in archive_paths():
    with tempfile.NamedTemporaryFile(dir=path): pass
assert len(scene(dict(layout='pairs',movement='short',materials=dict(ball=6,hoop=12)),24))==42
print('CARPETAS Y MOTOR DE REPRESENTACIÓN VERIFICADOS')
"""
        docker("exec","-T","app","python","-",input=check.encode())
    except BaseException:
        print("Error de instalación. Se restauran los archivos y la configuración anteriores.",flush=True)
        for name in FILES:
            if name in existed:
                shutil.copy2(backup/name,name)
            else:
                Path(name).unlink(missing_ok=True)
        shutil.copy2(backup/".env",env)
        restart()
        raise
    print("LUDO VÍDEO IA INSTALADO CORRECTAMENTE",flush=True)
    print("Respaldo:",backup)
    docker("ps")

if __name__=="__main__":
    main()
