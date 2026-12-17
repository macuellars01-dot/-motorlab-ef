#!/bin/sh
set -eu
umask 077
dir=$(mktemp -d)
mkdir "$dir/scripts"
cp compose.yaml .env.example "$dir"
cp scripts/prepare.sh scripts/preflight.sh "$dir/scripts"
cd "$dir"
unset LUDOMUNDO_READ_TOKEN DB_PASSWORD MOTORLAB_TOKEN LUDO_PORT COMPOSE_PROJECT_NAME COMPOSE_FILE
sh scripts/prepare.sh
cp .env original
check(){ sh scripts/preflight.sh; }
reject(){
  if check >message 2>&1; then exit 1; fi
  grep -F "$1" message
  if grep -Fqf original message; then exit 1; fi
}
check
if sh scripts/prepare.sh >/dev/null 2>&1; then exit 1; fi
cmp original .env
chmod 644 .env
reject 'chmod 600'
chmod 600 .env
sed 's/^OPENAI_ENABLED=$/OPENAI_ENABLED=yes/' original > .env
reject 'Configuración inicial'
cp original .env
(export COMPOSE_PROJECT_NAME=otro; reject 'variables externas')
python3 - <<'PY'
import socket, pathlib, subprocess
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0))
    sock.listen()
    p=pathlib.Path(".env")
    p.write_text(p.read_text().replace("LUDO_PORT=8096","LUDO_PORT="+str(sock.getsockname()[1])))
    result=subprocess.run(["sh","scripts/preflight.sh"],capture_output=True,text=True)
    assert result.returncode and "ocupado" in result.stderr, result.returncode
PY
cp original .env
real=$(command -v docker)
export real
cat > docker <<'MOCK'
#!/bin/sh
case "$1" in
  volume) echo ludomundo-final_datos ;;
  *) exec "$real" "$@" ;;
esac
MOCK
chmod 700 docker
(export PATH="$dir:$PATH"; reject 'volumen de datos ya existe')
check
echo 'OK preflight and existing configuration preserved'
