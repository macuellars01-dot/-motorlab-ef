#!/usr/bin/env python3
"""Update ONLY the existing isolated LUDO Studio 3D installation.
Usage (root on the NAS): python3 actualizar-studio3d-prueba.py ZIP SHA256
The archive must come from the verified integration package. Never reads or
prints .env contents, never changes Compose, never restarts the database.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile
import zipfile

PROJECT = "ludomundo-studio3d-prueba"
APP = PROJECT + "-app-1"
DB = PROJECT + "-db-1"
ROOT_PREFIX = "/volume1/docker/studio3d-prueba."
FILES = (
    "app.js", "studio-editor.js", "studio-theme.css", "ludo-ai.js", "video-ai.js",
    "sw.js", "video-poster.js", "backend/ludo_ai.py", "backend/server.py", "backend/video_ai.py", "backend/providers.py",
)
def run(*args, capture=False):
    return subprocess.run(args, check=True, text=True, stdout=subprocess.PIPE if capture else None).stdout
def inspect(name):
    return json.loads(run("docker","inspect",name,capture=True))[0]
def require(test, message):
    if not test:
        raise RuntimeError(message)
def main():
    require(len(sys.argv)==3,"Uso: python3 actualizar-studio3d-prueba.py ZIP SHA256")
    archive=Path(sys.argv[1]).resolve(strict=True)
    require(hashlib.sha256(archive.read_bytes()).hexdigest()==sys.argv[2].lower(),"SHA256 incorrecto.")
    require(not any(k.startswith("COMPOSE_") or k in ("DOCKER_HOST","DOCKER_CONTEXT","DB_PASSWORD","MOTORLAB_TOKEN","LUDO_PORT","LUDOMUNDO_READ_TOKEN") or k.startswith(("GEMINI_","OPENAI_","ALLOW_GPT_","VERIFIED_PRICE_","DEDICATED_HARD_CAP_","MODEL_CONTEXT_","MAX_USD_","EUR_PER_USD_")) for k in os.environ),"Usa una sesión Docker local sin variables Compose.")
    require(run("docker","context","inspect","--format","{{.Endpoints.docker.Host}}",capture=True).strip().startswith("unix://"),"Docker no es local.")
    app,db=inspect(APP),inspect(DB)
    labels=app["Config"]["Labels"]
    require(labels.get("com.docker.compose.project")==PROJECT and labels.get("com.docker.compose.service")=="app","Proyecto no autorizado.")
    require(db["Config"]["Labels"].get("com.docker.compose.project")==PROJECT and db["Config"]["Labels"].get("com.docker.compose.service")=="db","Base de pruebas no confirmada.")
    require(app["State"]["Health"]["Status"]==db["State"]["Health"]["Status"]=="healthy","Comprueba los servicios antes de actualizar.")
    require(app["HostConfig"]["PortBindings"].get("8090/tcp")==[{"HostIp":"127.0.0.1","HostPort":"18767"}],"El puerto de pruebas no coincide.")
    root=Path(labels["com.docker.compose.project.working_dir"]).resolve(strict=True)
    require(root.name==PROJECT and str(root).startswith(ROOT_PREFIX),"Directorio de pruebas no autorizado.")
    require(labels.get("com.docker.compose.project.config_files")==str(root/"compose.yaml"),"Configuración Compose inesperada.")
    env=root/".env"
    require(env.is_file() and not env.is_symlink() and stat.S_IMODE(env.stat().st_mode) in (0o400,0o600),"Configuración privada no válida.")
    for name in FILES:
        path=root/name
        require(path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(root),"Archivo de origen no válido: "+name)
    compose=("docker","compose","-p",PROJECT,"--project-directory",str(root),"--env-file",str(env),"-f",str(root/"compose.yaml"))
    old_image=app["Image"]
    old_db=db["Id"]
    image_tag=app["Config"]["Image"]
    require(image_tag in (PROJECT+"-app",PROJECT+"-app:latest"),"Imagen inesperada.")
    backup=Path(tempfile.mkdtemp(prefix="respaldo-studio3d-",dir=root.parent))
    backup.chmod(0o700)
    changed=[]
    try:
        with zipfile.ZipFile(archive) as z:
            require(z.testzip() is None,"ZIP dañado.")
            payload={}
            for name in FILES:
                info=z.getinfo("ludomundo/"+name)
                require(0<info.file_size<=2000000,"Tamaño de archivo inesperado: "+name)
                payload[name]=z.read(info)
        for name in FILES:
            target=root/name
            dest=backup/name;dest.parent.mkdir(parents=True,exist_ok=True)
            shutil.copy2(target,dest)
            changed.append(name)
            with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as tmp:
                tmp.write(payload[name]);temp=Path(tmp.name)
            temp.chmod(stat.S_IMODE(target.stat().st_mode))
            os.replace(temp,target)
        run(*compose,"build","app")
        run(*compose,"up","-d","--no-deps","--no-build","--wait","--wait-timeout","180","app")
        run(*compose,"exec","-T","app","python","-B","healthcheck.py")
        require(inspect(DB)["Id"]==old_db,"La base de pruebas cambió inesperadamente.")
        print("ACTUALIZACIÓN STUDIO 3D CONFIRMADA. Respaldo:",backup)
    except BaseException:
        if not changed:
            raise
        for name in changed:
            shutil.copy2(backup/name,root/name)
        try:
            run("docker","image","tag",old_image,image_tag)
            run(*compose,"up","-d","--no-deps","--no-build","--wait","--wait-timeout","180","app")
            run(*compose,"exec","-T","app","python","-B","healthcheck.py")
            print("Actualización fallida. Aplicación anterior restaurada. Respaldo:",backup,file=sys.stderr)
        except Exception:
            print("No se pudo confirmar la restauración. Conserva el respaldo:",backup,file=sys.stderr)
        raise
if __name__=="__main__":
    try: main()
    except Exception as e:
        print("ERROR:",e,file=sys.stderr)
        sys.exit(1)
