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
RELEASE = "083a0e6f75af8853866065fb97f13883c28d1737"
RUNS = (49674673217, 49674673226, 49674673336)
FILES = {
    "studio-editor.js": "9b4fe7426a1bbea809e8ba3795434081244006a9",
    "backend/video_ai.py": "2353ef1c18dd36a50bce265e32e8c14b4d1f4a23",
    "video-ai.js": "4d806a166602a90a0e4cf34432169c688de96df2",
    "backend/server.py": "18480ca5809aa790c4f9ffcd5b1084f84fba4c50",
    "backend/ludo_ai.py": "2b1284e064871cf69776bfa1bffed198ace5669f",
    "app.js": "21c6c9ebef48f1746a6937f905d409363b55db05",
    "participation.js": "64f3cca01c5bc3f1a550805b6d46f02c7a04af20",
    "studio-local-planner.js": "a535508686ce0fcfb6d468aa67baa46c658149ef",
    "ludo-ai.js": "232ab0becefb19357c26504e1d28c218a764b918",
    "index.html": "d279c3c56915fc9247d9af118d26ba16a5c50f40",
    "sw.js": "0ed5d5e55de40fd0a668ee57f6443afccfc04a68",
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
circuit=scene(dict(layout='rows',movement='slalom',lanes=2,materials=dict(cone=10,ball=2,stick=2,goal=2)),24)
assert len(circuit)==40
assert sum(o['kind']=='alumno' and bool(o['path']) for o in circuit)==2
discs=scene(dict(layout='rows',movement='slalom',lanes=2,materials=dict(cone=4,disc=8)),24)
assert sum(o['kind']=='chino' for o in discs)==8
assert sum(o['kind']=='cono' for o in discs)==4
print('CONOS ALTOS Y CHINOS VERIFICADOS')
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
    print("LUDO STUDIO: CHINOS Y BORRADO EDITABLE ACTUALIZADOS",flush=True)
    print("Respaldo:",backup)
    docker("ps")

if __name__=="__main__":
    main()
