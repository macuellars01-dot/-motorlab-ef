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
RELEASE = "18d2859bf972ce7347b848c786fc925924674dda"
RUNS = (49670777601, 49670777869, 49670777551)
FILES = {
    "app.js": "7b9d9193a3115c824eecc4b155b5356b185bc8a2",
    "index.html": "1a2872a15bf32b3954195e1cd436178d15f6fd1a",
    "sw.js": "c8c8ba01c948e0113e49cd089f1763e50de18155",
    "backend/server.py": "4834bdea4780d8d04c248cfd12314161a22f665a",
    "backend/video_ai.py": "ee2046c327663b0ce0e9cbeee1f3543bc3c8c296",
    "studio-editor.js": "1ecea1290629764b8d02fa55c8eb5ef8d8f4d71d",
    "studio-local-planner.js": "c1423c1cebec194a5de3fa7f41f91815b2c8abc7",
    "video-ai.js": "16e60d5a3cc218f07b42b7adc4877893ff72aeeb",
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
print('CARPETAS, CIRCUITOS Y MOTOR DE REPRESENTACION VERIFICADOS')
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
    print("LUDO STUDIO Y CLASIFICACION ACTUALIZADOS CORRECTAMENTE",flush=True)
    print("Respaldo:",backup)
    docker("ps")

if __name__=="__main__":
    main()
