#!/usr/bin/env python3
"""Guarded update for the existing private LUDOMUNDO NAS installation."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import sys
import subprocess
import tempfile
import time
import urllib.request

REPO = "macuellars01-dot/-motorlab-ef"
RELEASE = "85828ae7ba7b8cd1011774f8c933814473caf3c8"
RUNS = (49664989073, 49664989086, 49664989159)
FILES = {
    "backend/server.py": "145e4ecd21f8fbaeb30f7183705b3b42e04030a2",
    "backend/Dockerfile.final": "c0b129c3ee72532af437551c8aea1df5a52b5173",
    "backend/media_engine.py": "e97ab74467f1ec08c31d39be2615c906f6adb6b2",
    "backend/video_ai.py": "ce2c2813326465e8feca606b5585a6c6347b2439",
    "video-ai.js": "22320d9fef23a0fbd036101b33a1fc394c14a1e2",
    "app.js": "29d30dea97bbed6b6ed1c8a882b54f3aa49c3f7c",
    "index.html": "855f3eb3d27990de1d56fb5c72077efbf5776a57",
    "sw.js": "b3400ff9c40ee6f67b80e9bed283023d8ace2236",
    "compose.video-ai.yaml": "94f1af3135f9274e2a2ef7d946e012f378c4d194",
}

def download(url):
    with urllib.request.urlopen(url,timeout=45) as response:
        return response.read(10*1024*1024+1)

def docker(*args, **kwargs):
    return subprocess.run(["docker","compose",*args],check=True,**kwargs)

def main():
    if len(sys.argv)!=2:
        raise SystemExit("Indica el enlace de Facebook autorizado para la prueba de instalación.")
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
        url="https://api.github.com/repos/"+REPO+"/actions/runs/"+str(run)+"?ludo_check="+str(time.time_ns())
        request=urllib.request.Request(url,headers={"Cache-Control":"no-cache, no-store, max-age=0","Pragma":"no-cache","Accept":"application/vnd.github+json","User-Agent":"LUDOMUNDO-Update/2.0"})
        with urllib.request.urlopen(request,timeout=45) as response:
            info=json.load(response)
        print("CI",run,"estado:",info.get("status"),"resultado:",info.get("conclusion"),"version:",info.get("head_sha"),flush=True)
        if info.get("head_sha")!=RELEASE or info.get("status")!="completed" or info.get("conclusion")!="success":
            raise SystemExit("La respuesta de GitHub no confirma esta prueba. No se ha modificado nada.")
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
        check += "\nfrom video_ai import social_link\nfrom media_engine import fetch\nlink=social_link("+repr(sys.argv[1])+")\nassert link and link[0]=='facebook'\ndata,author=fetch(*link)\nassert 16<=len(data)<=8388608\nprint('OBTENCION AUTOMATICA Y COMPRESION DE FACEBOOK VERIFICADAS',len(data),'bytes')\n"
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
    print("LUDO MEDIA ENGINE INSTALADO Y FACEBOOK VERIFICADO",flush=True)
    print("Respaldo:",backup)
    docker("ps")

if __name__=="__main__":
    main()
