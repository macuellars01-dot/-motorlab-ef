#!/bin/sh
# Arranca un servidor estático exclusivo en 8765, ejecuta una prueba de
# navegador de Studio y lo detiene siempre. Uso: sh tests/run-studio-browser.sh tests/studio-smoke.cjs
# Si falla, publica el final de la salida como anotaciones de CI para
# identificar la aserción sin depender de descargar el registro completo.
set -eu
test_file=${1:?Indica la prueba de navegador}
log=$(mktemp)
python3 -m http.server 8765 > /tmp/ludostudio-http.log 2>&1 &
server=$!
cleanup() {
  kill "$server" 2>/dev/null || true
  wait "$server" 2>/dev/null || true
  rm -f "$log"
}
trap cleanup EXIT
i=0
while [ "$i" -lt 30 ]; do
  if curl -fsS http://127.0.0.1:8765/ >/dev/null 2>&1; then break; fi
  i=$((i+1))
  sleep 1
done
curl -fsS http://127.0.0.1:8765/ >/dev/null
if node "$test_file" >"$log" 2>&1; then
  cat "$log"
  exit 0
else
  code=$?
  cat "$log"
  tail -n 25 "$log" | sed 's/%/%25/g' | while IFS= read -r line; do
    printf '::error file=%s,line=1,col=1,title=%s::%s\n' "$test_file" "$test_file" "$line"
  done
  exit "$code"
fi
