#!/bin/sh
# Arranca un servidor estático exclusivo en 8765, ejecuta una prueba de
# navegador de Studio y lo detiene siempre. Uso: sh tests/run-studio-browser.sh tests/studio-smoke.cjs
set -eu
test_file=${1:?Indica la prueba de navegador}
python3 -m http.server 8765 > /tmp/ludostudio-http.log 2>&1 &
server=$!
cleanup() {
  kill "$server" 2>/dev/null || true
  wait "$server" 2>/dev/null || true
}
trap cleanup EXIT
i=0
while [ "$i" -lt 30 ]; do
  if curl -fsS http://127.0.0.1:8765/ >/dev/null 2>&1; then break; fi
  i=$((i+1))
  sleep 1
done
curl -fsS http://127.0.0.1:8765/ >/dev/null
node "$test_file"
