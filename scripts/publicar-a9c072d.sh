#!/bin/bash
set -euo pipefail
umask 077
cd "$HOME/Documents/Desarrollo/-motorlab-ef"
nas=miacusa@ugreen-tailscale.tailfc6c36.ts.net
base=/volume1/docker/ludomundo-video-prueba
branch=ludomundo-integracion-pedagogica
initial=a9c072d6a2aea83a26eebfaf876be9210d80e222
fail(){ echo "Detenido. $*" >&2; exit 1; }
trap 'echo "Revisa el último mensaje. Paso interrumpido en la línea $LINENO." >&2' ERR
[[ $(git branch --show-current) == "$branch" ]] || fail "Rama distinta."
case "$(git remote get-url --push origin)" in
 https://github.com/macuellars01-dot/-motorlab-ef|https://github.com/macuellars01-dot/-motorlab-ef.git|git@github.com:macuellars01-dot/-motorlab-ef.git|git@github.com:macuellars01-dot/-motorlab-ef) ;;
 *) fail "El destino de GitHub no coincide.";;
esac
verify(){
 [[ "$(git rev-parse HEAD)" == "$initial" ]] || fail "Se esperaba a9c072d"
 [[ "$(git ls-remote origin "refs/heads/$branch" | cut -f1)" == "$initial" ]] || fail "GitHub no coincide"
 git diff --quiet HEAD || fail "Cambios locales"
 git diff --cached --quiet || fail "Cambios preparados"
}
verify
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git diff --check
node --check app.js
node --check studio-editor.js
python3 tests/studio-catalog-check.py
node tests/studio-auto-motion.cjs
for name in pass-contact pair-contact floor-ball pedagogy; do node "tests/studio-$name.cjs"; done
node tests/studio-pedagogy.cjs --tablet
python3 -B -m unittest discover -s tests -p 'test_pedagogical*.py'
verify
rev=$initial
short=${rev:0:7}
git archive --format=tar.gz -o "$work/source.tar.gz" "$rev"
echo "GitHub verificado: $rev"
hash=$(shasum -a 256 "$work/source.tar.gz" | awk '{print $1}')
stage="$base/studio-cierre-$(date +%Y%m%d-%H%M%S)-$$"
cat > "$work/install.sh" <<'NAS'
#!/bin/bash
set -euo pipefail
umask 077
stage=$(pwd -P)
short=$2
[[ "$short" =~ ^[0-9a-f]{7}$ ]]
base=/volume1/docker/ludomundo-video-prueba
[[ "$stage" == "$base"/studio-cierre-* ]]
echo "$1  source.tar.gz" | sha256sum -c -
mkdir src
tar xzf source.tar.gz -C src
cd "$base/ludomundo"
sudo -v
project=ludomundo-video-prueba
app=$project-app-1
db=$project-db-1
previous=$(sudo docker inspect -f '{{.Config.Image}}' "$app")
if [[ "$previous" == "$project:$short" ]]; then
 test "$(sudo docker port "$app" 8090/tcp)" = 127.0.0.1:18768
 test "$(sudo docker inspect -f '{{.State.Health.Status}}' "$app")" = healthy
 sudo docker exec "$app" cat /app/local_generator.py | cmp - "$stage/src/backend/local_generator.py"
 exit 0
fi
[[ "$previous" =~ ^ludomundo-video-prueba:[0-9a-f]{7,40}$ ]] || { echo "Versión inesperada. Sin cambios."; exit 1; }
old="$stage/rollback.yaml"
printf 'services:\n  app:\n    image: %s\n' "$previous" > "$old"
test "$(sudo docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$app")" = "$project"
test "$(sudo docker inspect -f '{{.State.Health.Status}}' "$app")" = healthy
new=compose.$short.yaml
image=$project:$short
compose_app(){
 sudo docker compose -p "$project" -f compose.yaml -f compose.media.yaml -f compose.video-ai.yaml -f "$@"
}
test -s "$old"
test "$(sudo docker inspect -f '{{.Config.Image}}' "$app")" = "$previous"
test "$(sudo docker inspect -f '{{.Image}}' "$app")" = "$(sudo docker image inspect -f '{{.Id}}' "$previous")"
test "$(sudo docker port "$app" 8090/tcp)" = 127.0.0.1:18768
test "$(sudo docker inspect -f '{{.State.Health.Status}}' "$db")" = healthy
printf 'services:\n  app:\n    image: %s\n' "$image" > "$stage/override.yaml"
if test -e "$new"; then cmp "$stage/override.yaml" "$new"; else cp "$stage/override.yaml" "$new"; fi
compose_app "$new" config --format json | python3 -c '
import sys,json
a=json.load(sys.stdin)["services"]["app"]
p=a["ports"]
if len(p)!=1 or (p[0]["host_ip"],str(p[0]["published"]),str(p[0]["target"]))!=("127.0.0.1","18768","8090"): sys.exit("Puerto inesperado")
if a["image"]!=sys.argv[1] or not all(v["source"].startswith("/volume1/docker/ludomundo-video-prueba/") for v in a["volumes"]): sys.exit("Configuración inesperada")
' "$image"
sudo docker build -f "$stage/src/backend/Dockerfile.final" -t "$image" "$stage/src"
echo "Validando filas y recogidas antes de activar..."
sudo docker run --rm -i --network none --entrypoint python "$image" - < "$stage/src/tests/test_studio_layout.py"
echo "Comprobando voz local antes de activar..."
sudo docker run --rm -i --network none --entrypoint python "$image" -c 'from studio_voice import build; import io,wave; audio=build({"duration":6,"cues":[{"at":0,"text":"Comienza el juego"},{"at":50,"text":"Entrega el material"}]}); w=wave.open(io.BytesIO(audio)); assert w.getnframes()==132300 and any(w.readframes(132300))'
sudo docker exec "$db" pg_dump -U postgres -d ludo -Fc > "$stage/antes.dump"
sudo docker exec -i "$db" pg_restore -f /dev/null < "$stage/antes.dump"
change_app(){
 compose_app "$1" up -d --no-deps --no-build --pull never --force-recreate app || return 1
 for i in {1..35}; do
  if [[ "$(sudo docker inspect -f '{{.State.Health.Status}}' "$app")" == healthy ]]; then
   test "$(sudo docker inspect -f '{{.Image}}' "$app")" = "$(sudo docker image inspect -f '{{.Id}}' "$2")" && return 0
  fi
  sleep 3
 done
 return 1
}
verify_editor(){
 for f in video_ai.py server.py; do
   sudo docker exec "$app" cat "/app/$f" | cmp - "$stage/src/backend/$f" || return 1
 done
  sudo docker exec "$app" cat /app/public/app.js | cmp - "$stage/src/app.js" || return 1
  sudo docker exec "$app" cat /app/local_generator.py | cmp - "$stage/src/backend/local_generator.py" || return 1
 python3 - "$stage/src/studio-editor.js" <<'PY'
import sys,pathlib,urllib.request
with urllib.request.urlopen("http://127.0.0.1:18768/studio-editor.js",timeout=10) as r:
 if r.read()!=pathlib.Path(sys.argv[1]).read_bytes():sys.exit("El editor servido no coincide")
PY
}
test "$(sudo docker inspect -f '{{.Config.Image}}' "$app")" = "$previous"
if change_app "$new" "$image" && verify_editor; then
 echo "STUDIO 3D ACTIVO · $short · versión de Studio verificada en 18768"
else
 echo "Fallo de activación. Intentando recuperar la imagen anterior..."
 if change_app "$old" "$previous"; then echo "Imagen anterior recuperada"; else echo "Revisar el contenedor experimental"; fi
 exit 1
fi
NAS
echo "Transfiriendo al NAS experimental..."
tar -C "$work" -cf - source.tar.gz install.sh | ssh "$nas" "umask 077 && mkdir '$stage' && cd '$stage' && tar xf -"
ssh -t "$nas" "cd '$stage' && bash install.sh '$hash' '$short'"

curl -fsS --max-time 25 "https://ugreen-tailscale.tailfc6c36.ts.net:8448/studio-editor.js?v=$rev" -o "$work/editor.js" || fail "No se pudo confirmar el acceso externo por 8448. Revisa Tailscale."
cmp "$work/editor.js" studio-editor.js || fail "8448 no devuelve la versión esperada."
curl -fsS --max-time 25 "https://ugreen-tailscale.tailfc6c36.ts.net:8448/app.js?v=$rev" -o "$work/app.js"
cmp "$work/app.js" app.js
for f in video-ai.js ludo-ai.js catalog-client.js; do
 curl -fsS --max-time 25 "https://ugreen-tailscale.tailfc6c36.ts.net:8448/$f?v=$rev" -o "$work/$f"
 cmp "$work/$f" "$f"
done
echo "VERIFICADO · GitHub y NAS experimental 8448 · $short"
